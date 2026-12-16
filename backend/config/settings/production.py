"""Production settings for AgencyHub."""

import os

from django.core.exceptions import ImproperlyConfigured

from .base import *  # noqa: F403

DEBUG = False

if not SECRET_KEY:  # noqa: F405
    raise ImproperlyConfigured("DJANGO_SECRET_KEY environment variable must be set in production.")

if not os.environ.get("POSTGRES_PASSWORD"):
    raise ImproperlyConfigured("POSTGRES_PASSWORD environment variable must be set in production.")

if not ALLOWED_HOSTS or ALLOWED_HOSTS == ["*"]:  # noqa: F405
    raise ImproperlyConfigured("DJANGO_ALLOWED_HOSTS must be explicitly configured in production.")

if not WORDPRESS_ENCRYPTION_KEY:  # noqa: F405
    raise ImproperlyConfigured(
        "WORDPRESS_ENCRYPTION_KEY environment variable must be set in production."
    )

# WhiteNoise for serving collected static files (e.g. Swagger assets if served by Django)
MIDDLEWARE = [
    MIDDLEWARE[0],  # noqa: F405
    "whitenoise.middleware.WhiteNoiseMiddleware",
    *MIDDLEWARE[1:],  # noqa: F405
]

# Security headers & cookies (enable TLS flags once HTTPS certificates are configured)
TLS_ENABLED = os.environ.get("DJANGO_TLS_ENABLED", "False").lower() in ("true", "1", "yes")
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
SECURE_SSL_REDIRECT = (
    os.environ.get("DJANGO_SECURE_SSL_REDIRECT", str(TLS_ENABLED)).lower() == "true"
)
SESSION_COOKIE_SECURE = TLS_ENABLED
CSRF_COOKIE_SECURE = TLS_ENABLED
SESSION_COOKIE_HTTPONLY = True
CSRF_COOKIE_HTTPONLY = True
SECURE_BROWSER_XSS_FILTER = True
SECURE_CONTENT_TYPE_NOSNIFF = True
X_FRAME_OPTIONS = "DENY"
SECURE_HSTS_SECONDS = int(os.environ.get("DJANGO_HSTS_SECONDS", "31536000")) if TLS_ENABLED else 0
SECURE_HSTS_INCLUDE_SUBDOMAINS = TLS_ENABLED
SECURE_HSTS_PRELOAD = TLS_ENABLED
