"""API key authentication for external CloudNotify client applications."""

import hmac

from rest_framework.authentication import BaseAuthentication
from rest_framework.exceptions import AuthenticationFailed

from .models import API_KEY_PREFIX_TAG, Application, hash_api_key


class ApplicationPrincipal:
    """DRF user-compatible principal representing an authenticated Application."""

    is_authenticated = True
    is_anonymous = False
    is_staff = False
    is_superuser = False

    def __init__(self, application: Application) -> None:
        self.application = application
        self.id = application.id
        self.pk = application.pk
        self.is_active = application.is_active
        self.name = application.name

    def __str__(self) -> str:
        return f"ApplicationPrincipal({self.application.name})"


def extract_api_key(request) -> str | None:
    """Extract an API key from X-API-Key or Authorization header."""
    header_key = request.META.get("HTTP_X_API_KEY", "").strip()
    if header_key:
        return header_key

    auth_header = request.META.get("HTTP_AUTHORIZATION", "").strip()
    if not auth_header:
        return None

    parts = auth_header.split(None, 1)
    if len(parts) != 2:
        return None

    scheme, token = parts[0].lower(), parts[1].strip()
    if scheme in ("apikey", "api-key"):
        return token
    if scheme == "bearer" and token.startswith(API_KEY_PREFIX_TAG):
        return token
    return None


class ApplicationAPIKeyAuthentication(BaseAuthentication):
    """Authenticate requests via hashed Application API keys."""

    keyword = "ApiKey"

    def authenticate(self, request):
        raw_key = extract_api_key(request)
        if not raw_key:
            return None

        key_hash = hash_api_key(raw_key)
        try:
            application = Application.objects.get(api_key_hash=key_hash)
        except Application.DoesNotExist as exc:
            raise AuthenticationFailed("Invalid API key.") from exc

        if not hmac.compare_digest(application.api_key_hash, key_hash):
            raise AuthenticationFailed("Invalid API key.")

        if not application.is_active:
            raise AuthenticationFailed("Application is inactive.")

        request.application = application
        return (ApplicationPrincipal(application), application)

    def authenticate_header(self, request) -> str:
        return self.keyword
