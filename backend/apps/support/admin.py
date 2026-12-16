from django.contrib import admin

from .models import Ticket, TicketHistory


@admin.register(Ticket)
class TicketAdmin(admin.ModelAdmin):
    list_display = (
        "title",
        "category",
        "priority",
        "status",
        "created_by",
        "assigned_to",
        "created_at",
    )
    list_filter = ("category", "priority", "status")
    search_fields = ("title", "description")


@admin.register(TicketHistory)
class TicketHistoryAdmin(admin.ModelAdmin):
    list_display = ("ticket", "field_name", "old_value", "new_value", "changed_by", "created_at")
    list_filter = ("field_name",)
