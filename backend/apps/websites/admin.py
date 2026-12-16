from django.contrib import admin

from .models import Website


@admin.register(Website)
class WebsiteAdmin(admin.ModelAdmin):
    list_display = (
        "name",
        "domain",
        "client",
        "website_type",
        "cms_type",
        "deployment_status",
        "ssl_enabled",
    )
    list_filter = ("website_type", "cms_type", "deployment_status", "ssl_enabled")
    search_fields = ("name", "domain", "client__company_name")
