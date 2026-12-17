from django.contrib import admin

from .models import Backup


@admin.register(Backup)
class BackupAdmin(admin.ModelAdmin):
    list_display = (
        "name",
        "backup_type",
        "storage_provider",
        "status",
        "file_size",
        "created_at",
    )
    list_filter = ("backup_type", "storage_provider", "status")
    search_fields = ("name", "storage_location")
