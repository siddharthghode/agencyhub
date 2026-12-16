"""Tests for authentication, JWT lifecycle, profile, and admin user management."""

import pytest
from django.urls import reverse

from apps.accounts.models import UserRole

from .factories import UserFactory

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


def test_login_rejects_invalid_credentials_and_inactive_user(api_client, support_user):
    bad_res = api_client.post(
        reverse("auth-login"),
        {"email": support_user.email, "password": "WrongPassword!"},
        format="json",
    )
    assert bad_res.status_code == 401

    support_user.is_active = False
    support_user.save(update_fields=["is_active"])
    inactive_res = api_client.post(
        reverse("auth-login"),
        {"email": support_user.email, "password": "StrongTestPass123!"},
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
    assert "access" in refresh_res.data

    # Old rotated refresh token is blacklisted
    replay_res = api_client.post(
        reverse("auth-refresh"),
        {"refresh": refresh},
        format="json",
    )
    assert replay_res.status_code == 401

    # Logout blacklists the current refresh token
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


def test_profile_update_cannot_escalate_role(support_client, support_user):
    res = support_client.patch(
        reverse("auth-me"),
        {"first_name": "Updated", "role": UserRole.ADMIN, "is_active": False},
        format="json",
    )
    assert res.status_code == 200
    support_user.refresh_from_db()
    assert support_user.first_name == "Updated"
    assert support_user.role == UserRole.SUPPORT
    assert support_user.is_active is True


def test_change_password(api_client, support_user):
    api_client.force_authenticate(user=support_user)
    bad_res = api_client.post(
        reverse("auth-change-password"),
        {
            "old_password": "WrongOldPassword!",
            "new_password": "NewStrongPassword999!",
            "confirm_password": "NewStrongPassword999!",
        },
        format="json",
    )
    assert bad_res.status_code == 400

    ok_res = api_client.post(
        reverse("auth-change-password"),
        {
            "old_password": "StrongTestPass123!",
            "new_password": "NewStrongPassword999!",
            "confirm_password": "NewStrongPassword999!",
        },
        format="json",
    )
    assert ok_res.status_code == 200
    support_user.refresh_from_db()
    assert support_user.check_password("NewStrongPassword999!")


def test_user_management_restricted_to_admin(admin_client, manager_client, support_client):
    users_url = reverse("user-list")
    assert manager_client.get(users_url).status_code == 403
    assert support_client.post(users_url, {}, format="json").status_code == 403

    create_res = admin_client.post(
        users_url,
        {
            "email": "newdev@agencyhub.test",
            "first_name": "New",
            "last_name": "Dev",
            "role": UserRole.DEVELOPER,
            "password": "ValidPassword123!",
        },
        format="json",
    )
    assert create_res.status_code == 201
    user_id = create_res.data["id"]

    deactivate_res = admin_client.post(reverse("user-deactivate", args=[user_id]))
    assert deactivate_res.status_code == 200
    assert deactivate_res.data["is_active"] is False

    activate_res = admin_client.post(reverse("user-activate", args=[user_id]))
    assert activate_res.status_code == 200
    assert activate_res.data["is_active"] is True


def test_unauthenticated_requests_rejected(api_client):
    assert api_client.get(reverse("auth-me")).status_code == 401
    assert api_client.get(reverse("client-list")).status_code == 401
    assert api_client.get(reverse("dashboard")).status_code == 401


def test_no_public_registration_endpoint(api_client):
    res = api_client.post(
        "/api/v1/auth/register/",
        {"email": "hacker@example.com", "password": "Password123!"},
        format="json",
    )
    assert res.status_code == 404
    assert UserFactory._meta.model.objects.filter(email="hacker@example.com").count() == 0


def test_staff_list_accessible_to_admin_and_manager_only(
    admin_client, manager_client, developer_client, support_client
):
    UserFactory(email="inactive@agencyhub.test", is_active=False)
    staff_url = reverse("auth-staff")

    assert developer_client.get(staff_url).status_code == 403
    assert support_client.get(staff_url).status_code == 403

    manager_res = manager_client.get(staff_url)
    assert manager_res.status_code == 200
    emails = {item["email"] for item in manager_res.data["results"]}
    assert "inactive@agencyhub.test" not in emails
    assert "password" not in manager_res.data["results"][0]

    admin_res = admin_client.get(staff_url)
    assert admin_res.status_code == 200
