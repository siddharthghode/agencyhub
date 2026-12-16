from django.contrib import admin

from .models import WordPressSite


@admin.register(WordPressSite)
class WordPressSiteAdmin(admin.ModelAdmin):
    list_display = (
        "website",
        "site_url",
        "username",
        "connection_status",
        "site_title",
        "last_verified_at",
    )
    list_filter = ("connection_status",)
    search_fields = ("website__domain", "site_url", "site_title", "username")
    exclude = ("encrypted_application_password",)
