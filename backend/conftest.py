"""Shared pytest fixtures for AgencyHub backend tests."""

import pytest
from cryptography.fernet import Fernet
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from apps.accounts.models import UserRole
from tests.factories import UserFactory

_TEST_FERNET_KEY = Fernet.generate_key().decode("utf-8")


@pytest.fixture(autouse=True)
def _configure_wordpress_encryption_key(settings):
    if not getattr(settings, "WORDPRESS_ENCRYPTION_KEY", ""):
        settings.WORDPRESS_ENCRYPTION_KEY = _TEST_FERNET_KEY


def auth_client_for(user) -> APIClient:
    client = APIClient()
    token = RefreshToken.for_user(user)
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {token.access_token}")
    return client


@pytest.fixture
def api_client() -> APIClient:
    return APIClient()


@pytest.fixture
def admin_user(db):
    return UserFactory(email="admin@agencyhub.test", role=UserRole.ADMIN)


@pytest.fixture
def manager_user(db):
    return UserFactory(email="manager@agencyhub.test", role=UserRole.MANAGER)


@pytest.fixture
def developer_user(db):
    return UserFactory(email="dev@agencyhub.test", role=UserRole.DEVELOPER)


@pytest.fixture
def support_user(db):
    return UserFactory(email="support@agencyhub.test", role=UserRole.SUPPORT)


@pytest.fixture
def admin_client(admin_user) -> APIClient:
    return auth_client_for(admin_user)


@pytest.fixture
def manager_client(manager_user) -> APIClient:
    return auth_client_for(manager_user)


@pytest.fixture
def developer_client(developer_user) -> APIClient:
    return auth_client_for(developer_user)


@pytest.fixture
def support_client(support_user) -> APIClient:
    return auth_client_for(support_user)
