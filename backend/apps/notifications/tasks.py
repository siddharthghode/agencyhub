"""Celery asynchronous email delivery task with retries and idempotency."""

import logging
import random

from celery import shared_task
from django.conf import settings
from django.db import transaction
from django.utils import timezone

from apps.applications.models import SuppressedEmail

from .models import Event, EventStatus, Notification, NotificationStatus
from .realtime import broadcast_delivery_update
from .services.ses import PermanentEmailError, TransientEmailError, send_email_via_ses

logger = logging.getLogger(__name__)


def _compute_retry_countdown(retry_index: int) -> int:
    """Compute exponential backoff with small jitter, capped at 300 seconds."""
    base = int(getattr(settings, "CLOUDNOTIFY_RETRY_BASE_SECONDS", 15))
    delay = min(300, base * (2**retry_index))
    return delay + random.randint(0, 5)


@shared_task(bind=True, max_retries=3, acks_late=True)
def send_notification_email(self, event_id: int) -> dict:
    """Deliver a queued notification Event via Amazon SES with idempotency protection."""
    max_retries = int(getattr(settings, "CLOUDNOTIFY_MAX_RETRIES", 3))

    with transaction.atomic():
        try:
            event = Event.objects.select_for_update().select_related("application").get(id=event_id)
        except Event.DoesNotExist:
            logger.warning("Event %s does not exist; skipping delivery task.", event_id)
            return {"event_id": event_id, "status": "MISSING"}

        notification, _ = Notification.objects.select_for_update().get_or_create(
            event=event,
            defaults={
                "application": event.application,
                "recipient_email": event.recipient_email,
                "max_retries": max_retries,
            },
        )

        # Idempotency guard: never re-send already delivered or suppressed notifications.
        if (
            event.status == EventStatus.SENT
            or notification.status == NotificationStatus.SENT
            or notification.provider_message_id
        ):
            logger.info(
                "Event %s already sent (message_id=%s); skipping duplicate.",
                event.id,
                notification.provider_message_id,
            )
            return {"event_id": event.id, "status": NotificationStatus.SENT}

        if notification.status == NotificationStatus.SUPPRESSED:
            return {"event_id": event.id, "status": NotificationStatus.SUPPRESSED}

        if not event.application.is_active:
            event.status = EventStatus.FAILED
            notification.status = NotificationStatus.FAILED
            notification.error_code = "APPLICATION_INACTIVE"
            notification.error_message = "Application was deactivated before delivery."
            event.save(update_fields=["status", "updated_at"])
            notification.save(update_fields=["status", "error_code", "error_message", "updated_at"])
            return {"event_id": event.id, "status": NotificationStatus.FAILED}

        if SuppressedEmail.objects.filter(email=event.recipient_email.lower()).exists():
            event.status = EventStatus.FAILED
            notification.status = NotificationStatus.SUPPRESSED
            notification.error_code = "SUPPRESSED_RECIPIENT"
            notification.error_message = "Recipient email address is suppressed/unsubscribed."
            event.save(update_fields=["status", "updated_at"])
            notification.save(update_fields=["status", "error_code", "error_message", "updated_at"])
            logger.info("Suppressed delivery for event_id=%s.", event.id)
            return {"event_id": event.id, "status": NotificationStatus.SUPPRESSED}

        event.status = EventStatus.PROCESSING
        notification.status = NotificationStatus.PROCESSING
        notification.attempt_count += 1
        notification.max_retries = max_retries
        event.save(update_fields=["status", "updated_at"])
        notification.save(update_fields=["status", "attempt_count", "max_retries", "updated_at"])

        application_id = event.application_id
        attempt_count = notification.attempt_count
        recipient_email = event.recipient_email
        subject = event.subject
        message = event.message
        app_name = event.application.name
        event_type = event.event_type

    def _emit(delivery_status: str, *, message_id: str = "", error_code: str = "") -> None:
        broadcast_delivery_update(
            event_id=event_id,
            application_id=application_id,
            application_name=app_name,
            event_type=event_type,
            recipient_email=recipient_email,
            subject=subject,
            status=delivery_status,
            attempt_count=attempt_count,
            provider_message_id=message_id,
            error_code=error_code,
        )

    _emit(NotificationStatus.PROCESSING)

    try:
        message_id = send_email_via_ses(
            recipient_email=recipient_email,
            subject=subject,
            message=message,
            event_id=event_id,
            application_name=app_name,
            event_type=event_type,
        )
    except PermanentEmailError as exc:
        logger.warning(
            "Permanent email failure for event_id=%s code=%s: %s",
            event_id,
            exc.code,
            exc.message,
        )
        with transaction.atomic():
            now = timezone.now()
            Event.objects.filter(id=event_id).update(status=EventStatus.FAILED, updated_at=now)
            Notification.objects.filter(event_id=event_id).update(
                status=NotificationStatus.FAILED,
                error_code=exc.code[:100],
                error_message=exc.message[:1000],
                updated_at=now,
            )
        _emit(NotificationStatus.FAILED, error_code=exc.code[:100])
        return {"event_id": event_id, "status": NotificationStatus.FAILED, "error_code": exc.code}
    except (TransientEmailError, Exception) as exc:
        err_code = getattr(exc, "code", exc.__class__.__name__)[:100]
        err_msg = getattr(exc, "message", str(exc))[:1000]
        retry_num = int(getattr(self.request, "retries", 0))

        if retry_num < max_retries:
            countdown = _compute_retry_countdown(retry_num)
            logger.warning(
                "Transient error for event_id=%s (attempt %s/%s, code=%s). Retrying in %ss.",
                event_id,
                retry_num + 1,
                max_retries + 1,
                err_code,
                countdown,
            )
            Notification.objects.filter(event_id=event_id).update(
                error_code=err_code,
                error_message=err_msg,
                updated_at=timezone.now(),
            )
            raise self.retry(exc=exc, countdown=countdown, max_retries=max_retries) from exc

        logger.error(
            "Exhausted retries for event_id=%s (code=%s): %s",
            event_id,
            err_code,
            err_msg,
        )
        with transaction.atomic():
            now = timezone.now()
            Event.objects.filter(id=event_id).update(status=EventStatus.FAILED, updated_at=now)
            Notification.objects.filter(event_id=event_id).update(
                status=NotificationStatus.FAILED,
                error_code=err_code,
                error_message=err_msg,
                updated_at=now,
            )
        _emit(NotificationStatus.FAILED, error_code=err_code)
        return {"event_id": event_id, "status": NotificationStatus.FAILED, "error_code": err_code}

    with transaction.atomic():
        now = timezone.now()
        Event.objects.filter(id=event_id).update(status=EventStatus.SENT, updated_at=now)
        Notification.objects.filter(event_id=event_id).update(
            status=NotificationStatus.SENT,
            provider_message_id=message_id[:255],
            sent_at=now,
            error_code="",
            error_message="",
            updated_at=now,
        )
    _emit(NotificationStatus.SENT, message_id=message_id[:255])
    return {"event_id": event_id, "status": NotificationStatus.SENT, "message_id": message_id}
