"""WordPress URL safety validation and connectivity verification service."""

import ipaddress
import socket
from dataclasses import dataclass
from urllib.parse import urlparse

from django.conf import settings
from django.core.exceptions import ValidationError
from django.utils import timezone

from .authentication import decrypt_application_password
from .client import WordPressAPIError, WordPressRestClient, WordPressRestDisabledError

UNSAFE_HOSTNAMES = {
    "localhost",
    "localhost.localdomain",
    "metadata.google.internal",
}


def _is_unsafe_ip(ip_obj: ipaddress.IPv4Address | ipaddress.IPv6Address) -> bool:
    return (
        ip_obj.is_private
        or ip_obj.is_loopback
        or ip_obj.is_link_local
        or ip_obj.is_multicast
        or ip_obj.is_reserved
        or ip_obj.is_unspecified
    )


def validate_wordpress_url(raw_url: str) -> str:
    """Validate and normalize a WordPress base URL, blocking unsafe SSRF destinations."""
    cleaned = raw_url.strip().rstrip("/")
    parsed = urlparse(cleaned)

    if parsed.scheme not in ("https", "http"):
        raise ValidationError("WordPress URL must use HTTPS (or HTTP in local development).")

    allow_http = getattr(settings, "WORDPRESS_ALLOW_HTTP", False)
    if parsed.scheme != "https" and not (settings.DEBUG and allow_http):
        raise ValidationError("HTTPS is required for WordPress connections.")

    if parsed.username or parsed.password:
        raise ValidationError("WordPress URL must not contain embedded credentials.")

    hostname = (parsed.hostname or "").lower()
    if not hostname:
        raise ValidationError("WordPress URL must include a valid hostname.")

    allow_local = getattr(settings, "WORDPRESS_ALLOW_LOCAL_URLS", False)
    if not (settings.DEBUG and allow_local):
        if (
            hostname in UNSAFE_HOSTNAMES
            or hostname.endswith(".local")
            or hostname.endswith(".internal")
        ):
            raise ValidationError("Local or internal hostnames are not permitted.")

        try:
            ip_obj = ipaddress.ip_address(hostname)
            if _is_unsafe_ip(ip_obj):
                raise ValidationError("Private or reserved IP addresses are not permitted.")
        except ValueError:
            try:
                addr_info = socket.getaddrinfo(
                    hostname, parsed.port or 443, type=socket.SOCK_STREAM
                )
                for item in addr_info:
                    resolved_ip = ipaddress.ip_address(item[4][0])
                    if _is_unsafe_ip(resolved_ip):
                        raise ValidationError(
                            "WordPress host resolves to a private or restricted IP address."
                        )
            except socket.gaierror:
                # Allow domain syntax offline; HTTP check verifies reachability.
                pass

    base_path = parsed.path.rstrip("/")
    return f"{parsed.scheme}://{parsed.netloc}{base_path}"


@dataclass
class VerificationResult:
    site_title: str
    site_description: str
    wordpress_version: str
    authenticated_user: dict


def verify_wordpress_connection(
    *,
    site_url: str,
    username: str,
    application_password: str,
) -> VerificationResult:
    """Verify REST API availability and Application Password credentials against WordPress."""
    client = WordPressRestClient(
        site_url=site_url,
        username=username,
        application_password=application_password,
    )

    root_payload, headers = client.request("GET", "/wp-json/", authenticated=False)
    if not isinstance(root_payload, dict) or "namespaces" not in root_payload:
        raise WordPressRestDisabledError(
            "Target site did not return a valid WordPress REST API index."
        )

    namespaces = root_payload.get("namespaces") or []
    if "wp/v2" not in namespaces:
        raise WordPressRestDisabledError(
            "WordPress wp/v2 REST namespace is not enabled on this installation."
        )

    user_payload, _ = client.request(
        "GET",
        "/wp-json/wp/v2/users/me",
        params={"context": "edit"},
        authenticated=True,
    )
    if not isinstance(user_payload, dict) or "id" not in user_payload:
        raise WordPressAPIError("Unexpected user response from WordPress REST API.")

    generator_header = headers.get("X-WP-Version") or ""
    return VerificationResult(
        site_title=str(root_payload.get("name") or "")[:255],
        site_description=str(root_payload.get("description") or ""),
        wordpress_version=str(generator_header)[:64],
        authenticated_user={
            "id": user_payload.get("id"),
            "name": user_payload.get("name"),
            "slug": user_payload.get("slug"),
            "roles": user_payload.get("roles", []),
        },
    )


def verify_and_update_site(wp_site) -> VerificationResult:
    """Verify an existing WordPressSite record and persist connection status/metadata."""
    from apps.wordpress.models import WordPressConnectionStatus

    plaintext_password = decrypt_application_password(wp_site.encrypted_application_password)
    try:
        result = verify_wordpress_connection(
            site_url=wp_site.site_url,
            username=wp_site.username,
            application_password=plaintext_password,
        )
    except WordPressAPIError as exc:
        wp_site.connection_status = WordPressConnectionStatus.ERROR
        wp_site.last_error = str(exc)
        wp_site.save(update_fields=["connection_status", "last_error", "updated_at"])
        raise

    wp_site.connection_status = WordPressConnectionStatus.CONNECTED
    wp_site.site_title = result.site_title
    wp_site.site_description = result.site_description
    wp_site.wordpress_version = result.wordpress_version
    wp_site.last_verified_at = timezone.now()
    wp_site.last_error = ""
    wp_site.save(
        update_fields=[
            "connection_status",
            "site_title",
            "site_description",
            "wordpress_version",
            "last_verified_at",
            "last_error",
            "updated_at",
        ]
    )
    return result
