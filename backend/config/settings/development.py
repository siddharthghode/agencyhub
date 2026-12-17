"""Development settings for CloudNotify."""

import os

from django.core.management.utils import get_random_secret_key

from .base import *  # noqa: F403

DEBUG = True

if not SECRET_KEY:  # noqa: F405
    # Dynamic ephemeral key when running locally without a .env file; never hardcoded.
    SECRET_KEY = get_random_secret_key()

CLOUDNOTIFY_HEALTHCHECK_REDIS = os.environ.get(
    "CLOUDNOTIFY_HEALTHCHECK_REDIS", "False"
).lower() in ("true", "1", "yes")

REST_FRAMEWORK["DEFAULT_RENDERER_CLASSES"] = (  # noqa: F405
    "rest_framework.renderers.JSONRenderer",
    "rest_framework.renderers.BrowsableAPIRenderer",
)
