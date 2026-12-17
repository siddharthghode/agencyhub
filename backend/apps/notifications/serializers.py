"""Serializers for notification events, delivery records, and unsubscribes."""

import re

from rest_framework import serializers

from apps.applications.models import SuppressedEmail

from .models import Event, Notification

EVENT_TYPE_REGEX = re.compile(r"^[A-Za-z0-9_.-]{2,100}$")


class EventCreateSerializer(serializers.Serializer):
    """Validate inbound notification event payload."""

    event_type = serializers.CharField(max_length=100)
    recipient_email = serializers.EmailField(max_length=254)
    subject = serializers.CharField(max_length=255)
    message = serializers.CharField(max_length=50000)
    idempotency_key = serializers.CharField(
        max_length=128,
        required=False,
        allow_blank=True,
        allow_null=True,
    )

    def validate_event_type(self, value: str) -> str:
        cleaned = value.strip()
        if not EVENT_TYPE_REGEX.match(cleaned):
            raise serializers.ValidationError(
                "event_type must be 2-100 characters using letters, numbers, '_', '.', or '-'."
            )
        return cleaned

    def validate_recipient_email(self, value: str) -> str:
        normalized = value.strip().lower()
        if SuppressedEmail.objects.filter(email=normalized).exists():
            raise serializers.ValidationError(
                "Recipient email address has unsubscribed or is suppressed."
            )
        return normalized

    def validate_subject(self, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("Subject cannot be blank.")
        return cleaned

    def validate_message(self, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("Message body cannot be blank.")
        return cleaned

    def validate_idempotency_key(self, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class EventCreateResponseSerializer(serializers.Serializer):
    """Response payload returned after queuing a notification event."""

    event_id = serializers.IntegerField()
    status = serializers.CharField()
    message = serializers.CharField()


class NotificationSummarySerializer(serializers.ModelSerializer):
    """Compact delivery status summary nested inside Event responses."""

    class Meta:
        model = Notification
        fields = (
            "id",
            "status",
            "provider",
            "provider_message_id",
            "attempt_count",
            "error_code",
            "sent_at",
        )
        read_only_fields = fields


class EventSerializer(serializers.ModelSerializer):
    """Read-only serializer for Event records."""

    application_name = serializers.CharField(source="application.name", read_only=True)
    notification = NotificationSummarySerializer(read_only=True)

    class Meta:
        model = Event
        fields = (
            "id",
            "application",
            "application_name",
            "event_type",
            "recipient_email",
            "subject",
            "message",
            "status",
            "idempotency_key",
            "notification",
            "created_at",
            "updated_at",
        )
        read_only_fields = fields


class NotificationSerializer(serializers.ModelSerializer):
    """Read-only serializer for Notification delivery records."""

    application_name = serializers.CharField(source="application.name", read_only=True)
    event_type = serializers.CharField(source="event.event_type", read_only=True)
    subject = serializers.CharField(source="event.subject", read_only=True)

    class Meta:
        model = Notification
        fields = (
            "id",
            "event",
            "application",
            "application_name",
            "event_type",
            "subject",
            "recipient_email",
            "provider",
            "provider_message_id",
            "status",
            "attempt_count",
            "max_retries",
            "error_code",
            "error_message",
            "sent_at",
            "created_at",
            "updated_at",
        )
        read_only_fields = fields


class UnsubscribeSerializer(serializers.Serializer):
    """Validate signed unsubscribe token."""

    token = serializers.CharField()
