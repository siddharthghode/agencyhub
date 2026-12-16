"""Symmetric credential encryption and WordPress Basic Auth helpers."""

import base64
import hashlib

from cryptography.fernet import Fernet, InvalidToken
from django.conf import settings
from django.core.exceptions import ImproperlyConfigured


def _get_fernet() -> Fernet:
    raw_key = getattr(settings, "WORDPRESS_ENCRYPTION_KEY", "")
    if raw_key:
        try:
            return Fernet(raw_key.encode("utf-8"))
        except (ValueError, TypeError) as exc:
            raise ImproperlyConfigured(
                "WORDPRESS_ENCRYPTION_KEY must be a valid 32-byte URL-safe base64 Fernet key."
            ) from exc

    if not settings.DEBUG:
        raise ImproperlyConfigured(
            "WORDPRESS_ENCRYPTION_KEY must be configured when DEBUG is False."
        )

    # Local dev / test fallback derived deterministically from SECRET_KEY; never used in prod.
    digest = hashlib.sha256(settings.SECRET_KEY.encode("utf-8")).digest()
    dev_key = base64.urlsafe_b64encode(digest)
    return Fernet(dev_key)


def encrypt_application_password(plaintext: str) -> str:
    """Encrypt a WordPress Application Password using Fernet."""
    if not plaintext:
        raise ValueError("Application password cannot be empty.")
    token = _get_fernet().encrypt(plaintext.encode("utf-8"))
    return token.decode("utf-8")


def decrypt_application_password(ciphertext: str) -> str:
    """Decrypt a stored WordPress Application Password."""
    try:
        plain = _get_fernet().decrypt(ciphertext.encode("utf-8"))
    except InvalidToken as exc:
        raise ImproperlyConfigured(
            "Unable to decrypt stored WordPress credentials. Check WORDPRESS_ENCRYPTION_KEY."
        ) from exc
    return plain.decode("utf-8")


def build_basic_auth_header(username: str, application_password: str) -> str:
    """Construct HTTP Basic Authorization header value for WordPress Application Passwords."""
    raw = f"{username}:{application_password}".encode()
    encoded = base64.b64encode(raw).decode("ascii")
    return f"Basic {encoded}"
