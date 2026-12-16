from django.contrib import admin

from .models import Client


@admin.register(Client)
class ClientAdmin(admin.ModelAdmin):
    list_display = ("company_name", "contact_person", "email", "industry", "status", "created_at")
    list_filter = ("status", "industry")
    search_fields = ("company_name", "contact_person", "email")
