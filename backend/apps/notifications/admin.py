"""Django Admin registrations for CloudNotify events and email deliveries."""

from django.contrib import admin

from .models import Event, Notification


@admin.register(Event)
class EventAdmin(admin.ModelAdmin):
    list_display = ("id", "application", "event_type", "recipient_email", "status", "created_at")
    list_filter = ("status", "event_type")
    search_fields = ("recipient_email", "subject", "event_type")
    readonly_fields = ("created_at", "updated_at")


@admin.register(Notification)
class NotificationAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "event",
        "application",
        "recipient_email",
        "status",
        "attempt_count",
        "provider_message_id",
        "sent_at",
    )
    list_filter = ("status", "provider")
    search_fields = ("recipient_email", "provider_message_id", "error_code")
    readonly_fields = ("created_at", "updated_at", "sent_at")
