"""Shared validators and utility helpers."""

import re

from django.core.exceptions import ValidationError

DOMAIN_REGEX = re.compile(r"^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$")


def normalize_domain_name(value: str) -> str:
    """Normalize a domain string to lowercase without trailing dots or whitespace."""
    return value.strip().rstrip(".").lower()


def validate_domain_name(value: str) -> None:
    """Validate that a string is a properly formatted FQDN without scheme or path."""
    normalized = normalize_domain_name(value)
    if "://" in normalized or "/" in normalized or " " in normalized:
        raise ValidationError(
            "Enter a bare domain name without protocol or path (e.g., example.com)."
        )
    if not DOMAIN_REGEX.match(normalized):
        raise ValidationError(
            "Enter a valid fully qualified domain name (e.g., cloudnotify.example.com)."
        )
