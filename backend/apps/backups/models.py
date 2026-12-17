"""Backup metadata model (no direct S3/backup execution in Phase 2)."""

import uuid

from django.core.validators import MinValueValidator
from django.db import models

from apps.infrastructure.models import Server
from apps.websites.models import Website


class BackupType(models.TextChoices):
    DATABASE = "DATABASE", "Database"
    WEBSITE = "WEBSITE", "Website"
    FILES = "FILES", "Files"
    FULL = "FULL", "Full"


class StorageProvider(models.TextChoices):
    AWS_S3 = "AWS_S3", "AWS S3"
    LOCAL = "LOCAL", "Local"
    GCS = "GCS", "Google Cloud Storage"
    AZURE_BLOB = "AZURE_BLOB", "Azure Blob Storage"
    OTHER = "OTHER", "Other"


class BackupStatus(models.TextChoices):
    PENDING = "PENDING", "Pending"
    IN_PROGRESS = "IN_PROGRESS", "In Progress"
    COMPLETED = "COMPLETED", "Completed"
    FAILED = "FAILED", "Failed"


class Backup(models.Model):
    """Backup job metadata and storage audit record."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=255)
    backup_type = models.CharField(
        max_length=20,
        choices=BackupType.choices,
        default=BackupType.DATABASE,
        db_index=True,
    )
    storage_provider = models.CharField(
        max_length=20,
        choices=StorageProvider.choices,
        default=StorageProvider.AWS_S3,
        db_index=True,
    )
    storage_location = models.CharField(max_length=500)
    file_size = models.BigIntegerField(
        null=True,
        blank=True,
        validators=[MinValueValidator(0)],
        help_text="Backup archive size in bytes.",
    )
    status = models.CharField(
        max_length=20,
        choices=BackupStatus.choices,
        default=BackupStatus.PENDING,
        db_index=True,
    )
    related_website = models.ForeignKey(
        Website,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="backups",
    )
    related_server = models.ForeignKey(
        Server,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="backups",
    )
    started_at = models.DateTimeField(null=True, blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["status", "backup_type"]),
        ]

    def __str__(self) -> str:
        return f"{self.name} [{self.backup_type}] ({self.status})"
