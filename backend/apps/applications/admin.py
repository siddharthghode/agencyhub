"""Django Admin registrations for CloudNotify applications and suppressions."""

from django.contrib import admin

from .models import Application, SuppressedEmail


@admin.register(Application)
class ApplicationAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "name",
        "owner",
        "api_key_prefix",
        "is_active",
        "rate_limit_per_minute",
        "created_at",
    )
    list_filter = ("is_active",)
    search_fields = ("name", "owner", "api_key_prefix")
    readonly_fields = ("api_key_prefix", "api_key_hash", "created_at", "updated_at")
    exclude = ()


@admin.register(SuppressedEmail)
class SuppressedEmailAdmin(admin.ModelAdmin):
    list_display = ("id", "email", "reason", "source_application", "created_at")
    list_filter = ("reason",)
    search_fields = ("email", "note")
    readonly_fields = ("created_at",)
