"""Models for registered applications, hashed API keys, and email suppressions."""

import hashlib
import hmac
import secrets

from django.db import models

API_KEY_PREFIX_TAG = "cn_live_"


def hash_api_key(raw_key: str) -> str:
    """Return a SHA-256 hex digest for a raw application API key."""
    return hashlib.sha256(raw_key.encode("utf-8")).hexdigest()


def generate_api_key_pair() -> tuple[str, str, str]:
    """Generate (raw_key, key_prefix, key_hash) using CSPRNG entropy."""
    raw_key = f"{API_KEY_PREFIX_TAG}{secrets.token_urlsafe(32)}"
    key_prefix = raw_key[:14]
    return raw_key, key_prefix, hash_api_key(raw_key)


class SuppressionReason(models.TextChoices):
    UNSUBSCRIBED = "UNSUBSCRIBED", "Unsubscribed"
    BOUNCE = "BOUNCE", "Bounce"
    COMPLAINT = "COMPLAINT", "Complaint"
    MANUAL = "MANUAL", "Manual"


class Application(models.Model):
    """Registered external application authorized to send notification events."""

    name = models.CharField(max_length=150, unique=True)
    description = models.TextField(blank=True, default="")
    owner = models.CharField(max_length=255, db_index=True)
    api_key_prefix = models.CharField(max_length=16, db_index=True)
    api_key_hash = models.CharField(max_length=64, unique=True)
    is_active = models.BooleanField(default=True, db_index=True)
    rate_limit_per_minute = models.PositiveIntegerField(default=60)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"{self.name} ({self.owner})"

    def verify_api_key(self, raw_key: str) -> bool:
        """Verify raw API key against stored hash in constant time."""
        if not raw_key:
            return False
        return hmac.compare_digest(self.api_key_hash, hash_api_key(raw_key))


class SuppressedEmail(models.Model):
    """Email addresses suppressed from receiving further notifications."""

    email = models.EmailField(max_length=254, unique=True, db_index=True)
    reason = models.CharField(
        max_length=20,
        choices=SuppressionReason.choices,
        default=SuppressionReason.UNSUBSCRIBED,
        db_index=True,
    )
    note = models.CharField(max_length=255, blank=True, default="")
    source_application = models.ForeignKey(
        Application,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="suppressed_emails",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"{self.email} ({self.reason})"
