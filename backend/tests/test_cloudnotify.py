"""Tests for CloudNotify applications, events, isolation, Celery/SES delivery, and health."""

from unittest.mock import MagicMock, patch

import pytest
from asgiref.sync import async_to_sync
from botocore.exceptions import ClientError
from celery.exceptions import Retry
from channels.testing import WebsocketCommunicator
from django.core.cache import cache
from django.urls import reverse
from rest_framework_simplejwt.tokens import RefreshToken

from apps.applications.models import Application, SuppressedEmail, hash_api_key
from apps.notifications.consumers import NotificationStreamConsumer
from apps.notifications.models import Event, EventStatus, Notification, NotificationStatus
from apps.notifications.realtime import broadcast_delivery_update
from apps.notifications.services.ses import create_unsubscribe_token
from apps.notifications.tasks import send_notification_email
from tests.factories import create_application_with_key

pytestmark = pytest.mark.django_db


@pytest.fixture(autouse=True)
def _clear_throttle_cache():
    cache.clear()
    yield
    cache.clear()


def test_application_registration_stores_only_hash_and_never_exposes_key(api_client):
    res = api_client.post(
        reverse("application-register"),
        {
            "name": "BillingApp",
            "description": "Invoices & receipts",
            "owner": "billing@example.com",
            "rate_limit_per_minute": 100,
        },
        format="json",
    )
    assert res.status_code == 201
    raw_key = res.data["api_key"]
    assert raw_key.startswith("cn_live_")
    app_id = res.data["id"]

    app = Application.objects.get(id=app_id)
    assert app.api_key_hash == hash_api_key(raw_key)
    assert app.api_key_hash != raw_key

    # Retrieve with the issued API key; raw key and hash must never be exposed
    api_client.credentials(HTTP_X_API_KEY=raw_key)
    list_res = api_client.get(reverse("application-list"))
    assert list_res.status_code == 200
    assert list_res.data["count"] == 1
    item = list_res.data["results"][0]
    assert "api_key" not in item
    assert "api_key_hash" not in item
    assert item["key_prefix"] == raw_key[:14]

    detail_res = api_client.get(reverse("application-detail", args=[app_id]))
    assert detail_res.status_code == 200
    assert "api_key" not in detail_res.data
    assert "api_key_hash" not in detail_res.data


def test_api_key_authentication_rejects_invalid_and_inactive_keys(api_client):
    app, raw_key = create_application_with_key(name="AuthApp")

    # Missing key
    no_auth = api_client.post(
        reverse("event-list-create"),
        {
            "event_type": "USER_WELCOME",
            "recipient_email": "user@example.com",
            "subject": "Welcome",
            "message": "Hello!",
        },
        format="json",
    )
    assert no_auth.status_code == 401

    # Invalid key
    api_client.credentials(HTTP_X_API_KEY="cn_live_invalid_key_123")
    bad_auth = api_client.post(
        reverse("event-list-create"),
        {
            "event_type": "USER_WELCOME",
            "recipient_email": "user@example.com",
            "subject": "Welcome",
            "message": "Hello!",
        },
        format="json",
    )
    assert bad_auth.status_code == 401

    # Inactive application
    app.is_active = False
    app.save(update_fields=["is_active"])
    api_client.credentials(HTTP_X_API_KEY=raw_key)
    inactive_res = api_client.post(
        reverse("event-list-create"),
        {
            "event_type": "USER_WELCOME",
            "recipient_email": "user@example.com",
            "subject": "Welcome",
            "message": "Hello!",
        },
        format="json",
    )
    assert inactive_res.status_code == 401


def test_event_creation_queues_celery_task_and_validates_payload(
    api_client, django_capture_on_commit_callbacks
):
    app, raw_key = create_application_with_key(name="ShopApp")
    api_client.credentials(HTTP_X_API_KEY=raw_key)

    invalid_res = api_client.post(
        reverse("event-list-create"),
        {
            "event_type": "ORDER_SHIPPED",
            "recipient_email": "not-an-email",
            "subject": "Shipped",
            "message": "Body",
        },
        format="json",
    )
    assert invalid_res.status_code == 400

    with (
        patch("apps.notifications.views.send_notification_email.delay") as mock_delay,
        django_capture_on_commit_callbacks(execute=True),
    ):
        res = api_client.post(
            reverse("event-list-create"),
            {
                "event_type": "ORDER_SHIPPED",
                "recipient_email": "Customer@Example.com",
                "subject": "Your order has shipped",
                "message": "Your laptop is on its way.",
            },
            format="json",
        )
    assert res.status_code == 201
    assert res.data["status"] == EventStatus.PENDING
    assert res.data["message"] == "Notification queued successfully."
    event_id = res.data["event_id"]

    mock_delay.assert_called_once_with(event_id)
    event = Event.objects.get(id=event_id)
    assert event.application == app
    assert event.recipient_email == "customer@example.com"
    assert Notification.objects.filter(event=event, status=NotificationStatus.PENDING).exists()


def test_cross_application_data_isolation(api_client, django_capture_on_commit_callbacks):
    app_a, key_a = create_application_with_key(name="TenantA")
    app_b, key_b = create_application_with_key(name="TenantB")

    api_client.credentials(HTTP_X_API_KEY=key_a)
    with (
        patch("apps.notifications.views.send_notification_email.delay"),
        django_capture_on_commit_callbacks(execute=True),
    ):
        ev_res = api_client.post(
            reverse("event-list-create"),
            {
                "event_type": "PASSWORD_RESET",
                "recipient_email": "alice@example.com",
                "subject": "Reset",
                "message": "Reset code: 1234",
            },
            format="json",
        )
    event_id = ev_res.data["event_id"]
    notif_id = Notification.objects.get(event_id=event_id).id

    # Tenant B cannot see Tenant A's app, events, or notifications
    api_client.credentials(HTTP_X_API_KEY=key_b)
    assert api_client.get(reverse("application-detail", args=[app_a.id])).status_code == 404
    assert api_client.get(reverse("event-detail", args=[event_id])).status_code == 404
    assert api_client.get(reverse("notification-detail", args=[notif_id])).status_code == 404
    assert api_client.get(reverse("event-list-create")).data["count"] == 0
    assert api_client.get(reverse("notification-list")).data["count"] == 0
    assert api_client.get(reverse("application-detail", args=[app_b.id])).status_code == 200


def test_duplicate_event_idempotency_key_returns_existing_without_requeue(
    api_client, django_capture_on_commit_callbacks
):
    _, raw_key = create_application_with_key(name="IdemApp")
    api_client.credentials(HTTP_X_API_KEY=raw_key)

    payload = {
        "event_type": "ORDER_CONFIRMED",
        "recipient_email": "buyer@example.com",
        "subject": "Order confirmed",
        "message": "Thanks for your purchase.",
    }

    with (
        patch("apps.notifications.views.send_notification_email.delay") as mock_delay,
        django_capture_on_commit_callbacks(execute=True),
    ):
        first = api_client.post(
            reverse("event-list-create"),
            payload,
            format="json",
            HTTP_IDEMPOTENCY_KEY="order-1001",
        )
        second = api_client.post(
            reverse("event-list-create"),
            payload,
            format="json",
            HTTP_IDEMPOTENCY_KEY="order-1001",
        )

    assert first.status_code == 201
    assert second.status_code == 200
    assert first.data["event_id"] == second.data["event_id"]
    assert mock_delay.call_count == 1
    assert Event.objects.count() == 1


def test_application_event_rate_limiting(api_client, django_capture_on_commit_callbacks):
    _, raw_key = create_application_with_key(name="RateLimitedApp", rate_limit_per_minute=2)
    api_client.credentials(HTTP_X_API_KEY=raw_key)

    payload = {
        "event_type": "PING",
        "recipient_email": "dev@example.com",
        "subject": "Ping",
        "message": "Hello",
    }
    with (
        patch("apps.notifications.views.send_notification_email.delay"),
        django_capture_on_commit_callbacks(execute=True),
    ):
        r1 = api_client.post(reverse("event-list-create"), payload, format="json")
        r2 = api_client.post(reverse("event-list-create"), payload, format="json")
        r3 = api_client.post(reverse("event-list-create"), payload, format="json")

    assert r1.status_code == 201
    assert r2.status_code == 201
    assert r3.status_code == 429


def test_celery_task_sends_via_ses_and_is_idempotent():
    app, _ = create_application_with_key(name="WorkerApp")
    event = Event.objects.create(
        application=app,
        event_type="ALERT",
        recipient_email="ops@example.com",
        subject="Alert",
        message="Disk usage normal.",
    )
    Notification.objects.create(event=event, application=app, recipient_email="ops@example.com")

    mock_ses = MagicMock()
    mock_ses.send_email.return_value = {"MessageId": "ses-msg-001"}

    with patch("apps.notifications.services.ses._get_sesv2_client", return_value=mock_ses):
        res1 = send_notification_email(event.id)
        # Re-running the task for the same event must NOT invoke SES a second time
        res2 = send_notification_email(event.id)

    assert res1["status"] == NotificationStatus.SENT
    assert res2["status"] == NotificationStatus.SENT
    mock_ses.send_email.assert_called_once()

    event.refresh_from_db()
    notification = event.notification
    assert event.status == EventStatus.SENT
    assert notification.status == NotificationStatus.SENT
    assert notification.provider_message_id == "ses-msg-001"
    assert notification.attempt_count == 1
    assert notification.sent_at is not None


def test_celery_task_does_not_retry_permanent_ses_errors():
    app, _ = create_application_with_key(name="PermErrApp")
    event = Event.objects.create(
        application=app,
        event_type="ALERT",
        recipient_email="bounce@simulator.amazonses.com",
        subject="Test",
        message="Body",
    )
    Notification.objects.create(
        event=event,
        application=app,
        recipient_email="bounce@simulator.amazonses.com",
    )

    mock_ses = MagicMock()
    mock_ses.send_email.side_effect = ClientError(
        {"Error": {"Code": "MessageRejected", "Message": "Email address is not verified."}},
        "SendEmail",
    )

    with (
        patch("apps.notifications.services.ses._get_sesv2_client", return_value=mock_ses),
        patch.object(send_notification_email, "retry") as mock_retry,
    ):
        result = send_notification_email(event.id)

    assert result["status"] == NotificationStatus.FAILED
    assert result["error_code"] == "MessageRejected"
    mock_retry.assert_not_called()

    event.refresh_from_db()
    assert event.status == EventStatus.FAILED
    assert event.notification.status == NotificationStatus.FAILED


def test_celery_task_retries_transient_ses_errors():
    app, _ = create_application_with_key(name="RetryApp")
    event = Event.objects.create(
        application=app,
        event_type="ALERT",
        recipient_email="user@example.com",
        subject="Test",
        message="Body",
    )
    Notification.objects.create(event=event, application=app, recipient_email="user@example.com")

    mock_ses = MagicMock()
    mock_ses.send_email.side_effect = ClientError(
        {
            "Error": {"Code": "TooManyRequestsException", "Message": "Rate exceeded."},
            "ResponseMetadata": {"HTTPStatusCode": 429},
        },
        "SendEmail",
    )

    with (
        patch("apps.notifications.services.ses._get_sesv2_client", return_value=mock_ses),
        patch.object(send_notification_email, "retry", side_effect=Retry()) as mock_retry,
        pytest.raises(Retry),
    ):
        send_notification_email(event.id)

    mock_retry.assert_called_once()
    event.refresh_from_db()
    assert event.notification.error_code == "TooManyRequestsException"


def test_unsubscribe_suppresses_future_events(api_client):
    token = create_unsubscribe_token("optout@example.com")
    unsub_res = api_client.get(reverse("unsubscribe"), {"token": token})
    assert unsub_res.status_code == 200
    assert SuppressedEmail.objects.filter(email="optout@example.com").exists()

    _, raw_key = create_application_with_key(name="OptOutApp")
    api_client.credentials(HTTP_X_API_KEY=raw_key)
    ev_res = api_client.post(
        reverse("event-list-create"),
        {
            "event_type": "PROMO",
            "recipient_email": "optout@example.com",
            "subject": "Promo",
            "message": "Should be suppressed.",
        },
        format="json",
    )
    assert ev_res.status_code == 400


def test_health_endpoint_and_dashboard(api_client, admin_client):
    health_res = api_client.get(reverse("health-check"))
    assert health_res.status_code == 200
    assert health_res.data["status"] == "healthy"
    assert health_res.data["database"] == "connected"
    assert health_res.data["service"] == "cloudnotify"

    app, _ = create_application_with_key(name="DashApp")
    Event.objects.create(
        application=app,
        event_type="SIGNUP",
        recipient_email="u@example.com",
        subject="Hi",
        message="Welcome",
        status=EventStatus.SENT,
    )
    dash_res = admin_client.get(reverse("dashboard"))
    assert dash_res.status_code == 200
    assert dash_res.data["summary"]["total_applications"] == 1
    assert dash_res.data["summary"]["total_events"] == 1


def test_websocket_auth_isolation_and_live_delivery_updates(admin_user):
    app_a, key_a = create_application_with_key(name="WsAppA")
    app_b, key_b = create_application_with_key(name="WsAppB")
    admin_token = str(RefreshToken.for_user(admin_user).access_token)

    async def _exercise():
        # 1. Unauthenticated rejected
        anon_comm = WebsocketCommunicator(
            NotificationStreamConsumer.as_asgi(),
            "/ws/notifications/",
        )
        connected, _ = await anon_comm.connect()
        assert connected is False

        # 2. Tenant A & Tenant B connect with API keys
        comm_a = WebsocketCommunicator(
            NotificationStreamConsumer.as_asgi(),
            f"/ws/notifications/?api_key={key_a}",
        )
        comm_b = WebsocketCommunicator(
            NotificationStreamConsumer.as_asgi(),
            f"/ws/notifications/?api_key={key_b}",
        )
        comm_admin = WebsocketCommunicator(
            NotificationStreamConsumer.as_asgi(),
            f"/ws/notifications/?token={admin_token}",
        )

        ok_a, _ = await comm_a.connect()
        ok_b, _ = await comm_b.connect()
        ok_admin, _ = await comm_admin.connect()
        assert ok_a and ok_b and ok_admin

        ready_a = await comm_a.receive_json_from()
        ready_b = await comm_b.receive_json_from()
        ready_admin = await comm_admin.receive_json_from()
        assert ready_a == {"type": "connection.ready", "scope": f"application:{app_a.id}"}
        assert ready_b == {"type": "connection.ready", "scope": f"application:{app_b.id}"}
        assert ready_admin == {"type": "connection.ready", "scope": "admin"}

        # 3. Ping / Pong check
        await comm_a.send_json_to({"action": "ping"})
        assert await comm_a.receive_json_from() == {"type": "pong"}

        # 4. Broadcast delivery update for App A -> App A & Admin receive, App B does NOT
        from asgiref.sync import sync_to_async

        await sync_to_async(broadcast_delivery_update)(
            event_id=999,
            application_id=app_a.id,
            application_name=app_a.name,
            event_type="ORDER_SHIPPED",
            recipient_email="buyer@example.com",
            subject="Shipped",
            status="SENT",
            attempt_count=1,
            provider_message_id="ses-ws-001",
        )

        msg_a = await comm_a.receive_json_from()
        msg_admin = await comm_admin.receive_json_from()
        assert msg_a["event_id"] == 999
        assert msg_a["status"] == "SENT"
        assert msg_admin["event_id"] == 999
        assert await comm_b.receive_nothing(timeout=0.2) is True

        await comm_a.disconnect()
        await comm_b.disconnect()
        await comm_admin.disconnect()

    async_to_sync(_exercise)()
