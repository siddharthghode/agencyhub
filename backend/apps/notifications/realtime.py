"""Real-time WebSocket broadcast helpers via Django Channels / Redis Pub/Sub."""

import logging

from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.utils import timezone

logger = logging.getLogger(__name__)

ADMIN_WS_GROUP = "cloudnotify_admin"


def app_ws_group(application_id: int) -> str:
    """Return the tenant-isolated WebSocket channel group name for an application."""
    return f"cloudnotify_app_{application_id}"


def broadcast_delivery_update(
    *,
    event_id: int,
    application_id: int,
    application_name: str,
    event_type: str,
    recipient_email: str,
    subject: str,
    status: str,
    attempt_count: int = 0,
    provider_message_id: str = "",
    error_code: str = "",
) -> None:
    """Push a real-time notification status update to subscribed WebSocket clients."""
    channel_layer = get_channel_layer()
    if channel_layer is None:
        return

    message = {
        "type": "delivery.update",
        "payload": {
            "type": "delivery.update",
            "event_id": event_id,
            "application_id": application_id,
            "application_name": application_name,
            "event_type": event_type,
            "recipient_email": recipient_email,
            "subject": subject,
            "status": status,
            "attempt_count": attempt_count,
            "provider_message_id": provider_message_id,
            "error_code": error_code,
            "updated_at": timezone.now().isoformat(),
        },
    }

    try:
        sender = async_to_sync(channel_layer.group_send)
        sender(ADMIN_WS_GROUP, message)
        sender(app_ws_group(application_id), message)
    except Exception as exc:
        logger.warning("WebSocket broadcast skipped (%s): %s", exc.__class__.__name__, exc)
