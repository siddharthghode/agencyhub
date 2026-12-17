"""Tests for authentication, JWT lifecycle, and user management."""

import pytest
from django.urls import reverse

from apps.accounts.models import UserRole

pytestmark = pytest.mark.django_db


def test_login_success_and_profile(api_client, admin_user):
    response = api_client.post(
        reverse("auth-login"),
        {"email": admin_user.email, "password": "StrongTestPass123!"},
        format="json",
    )
    assert response.status_code == 200
    assert "access" in response.data
    assert "refresh" in response.data
    assert response.data["user"]["email"] == admin_user.email
    assert "password" not in response.data["user"]

    api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {response.data['access']}")
    me_res = api_client.get(reverse("auth-me"))
    assert me_res.status_code == 200
    assert me_res.data["role"] == UserRole.ADMIN


def test_login_rejects_invalid_credentials_and_inactive_user(api_client, developer_user):
    bad_res = api_client.post(
        reverse("auth-login"),
        {"email": developer_user.email, "password": "WrongPassword!"},
        format="json",
    )
    assert bad_res.status_code == 401

    developer_user.is_active = False
    developer_user.save(update_fields=["is_active"])
    inactive_res = api_client.post(
        reverse("auth-login"),
        {"email": developer_user.email, "password": "StrongTestPass123!"},
        format="json",
    )
    assert inactive_res.status_code == 401


def test_jwt_refresh_and_logout_blacklist(api_client, developer_user):
    login_res = api_client.post(
        reverse("auth-login"),
        {"email": developer_user.email, "password": "StrongTestPass123!"},
        format="json",
    )
    access = login_res.data["access"]
    refresh = login_res.data["refresh"]

    refresh_res = api_client.post(
        reverse("auth-refresh"),
        {"refresh": refresh},
        format="json",
    )
    assert refresh_res.status_code == 200
    rotated_refresh = refresh_res.data["refresh"]

    replay_res = api_client.post(
        reverse("auth-refresh"),
        {"refresh": refresh},
        format="json",
    )
    assert replay_res.status_code == 401

    api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
    logout_res = api_client.post(
        reverse("auth-logout"),
        {"refresh": rotated_refresh},
        format="json",
    )
    assert logout_res.status_code == 200

    post_logout_refresh = api_client.post(
        reverse("auth-refresh"),
        {"refresh": rotated_refresh},
        format="json",
    )
    assert post_logout_refresh.status_code == 401


def test_unauthenticated_requests_rejected(api_client):
    assert api_client.get(reverse("auth-me")).status_code == 401
    assert api_client.get(reverse("application-list")).status_code == 401
    assert api_client.get(reverse("event-list-create")).status_code == 401
    assert api_client.get(reverse("notification-list")).status_code == 401
    assert api_client.get(reverse("dashboard")).status_code == 401
