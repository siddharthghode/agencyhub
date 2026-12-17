"""Shared pytest fixtures for CloudNotify backend tests."""

import pytest
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from apps.accounts.models import UserRole
from tests.factories import UserFactory


def auth_client_for(user) -> APIClient:
    client = APIClient()
    token = RefreshToken.for_user(user)
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {token.access_token}")
    return client


@pytest.fixture(autouse=True)
def _isolated_test_settings(settings):
    """Use isolated LocMemCache and eager-safe defaults in unit tests."""
    settings.CACHES = {
        "default": {
            "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
            "LOCATION": "cloudnotify-test-cache",
        }
    }
    settings.CLOUDNOTIFY_HEALTHCHECK_REDIS = False


@pytest.fixture
def api_client() -> APIClient:
    return APIClient()


@pytest.fixture
def admin_user(db):
    return UserFactory(email="admin@cloudnotify.test", role=UserRole.ADMIN, is_staff=True)


@pytest.fixture
def developer_user(db):
    return UserFactory(email="dev@cloudnotify.test", role=UserRole.DEVELOPER)


@pytest.fixture
def admin_client(admin_user) -> APIClient:
    return auth_client_for(admin_user)


@pytest.fixture
def developer_client(developer_user) -> APIClient:
    return auth_client_for(developer_user)
