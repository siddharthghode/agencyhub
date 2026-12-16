"""WordPress integration site connection metadata model."""

import uuid

from django.conf import settings
from django.db import models

from apps.websites.models import Website


class WordPressConnectionStatus(models.TextChoices):
    PENDING = "PENDING", "Pending"
    CONNECTED = "CONNECTED", "Connected"
    ERROR = "ERROR", "Error"
    DISCONNECTED = "DISCONNECTED", "Disconnected"


class WordPressSite(models.Model):
    """Stores WordPress REST API connection metadata and encrypted credentials."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    website = models.OneToOneField(
        Website,
        on_delete=models.CASCADE,
        related_name="wordpress_site",
    )
    site_url = models.URLField(max_length=500)
    username = models.CharField(max_length=150)
    encrypted_application_password = models.TextField()
    connection_status = models.CharField(
        max_length=20,
        choices=WordPressConnectionStatus.choices,
        default=WordPressConnectionStatus.PENDING,
        db_index=True,
    )
    site_title = models.CharField(max_length=255, blank=True)
    site_description = models.TextField(blank=True)
    wordpress_version = models.CharField(max_length=64, blank=True)
    last_verified_at = models.DateTimeField(null=True, blank=True)
    last_error = models.TextField(blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="wordpress_connections",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        verbose_name = "WordPress site"
        verbose_name_plural = "WordPress sites"

    def __str__(self) -> str:
        return f"{self.website.domain} ({self.connection_status})"
