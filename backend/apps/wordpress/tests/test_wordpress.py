"""Tests for WordPress CMS integration models, encryption, RBAC, and REST services."""

import json
from unittest.mock import MagicMock, patch

import pytest
import requests
from django.core.exceptions import ImproperlyConfigured, ValidationError
from django.test import override_settings
from django.urls import reverse

from apps.wordpress.models import WordPressConnectionStatus, WordPressSite
from apps.wordpress.services.authentication import (
    decrypt_application_password,
    encrypt_application_password,
)
from apps.wordpress.services.connection import validate_wordpress_url
from tests.factories import UserFactory, WebsiteFactory

pytestmark = pytest.mark.django_db


def _mock_response(status_code: int, payload=None, headers: dict | None = None):
    resp = MagicMock(spec=requests.Response)
    resp.status_code = status_code
    resp.headers = headers or {}
    resp.json.return_value = payload
    return resp


def test_encrypt_and_decrypt_application_password():
    secret = "abcd efgh ijkl mnop qrst uvwx"
    encrypted = encrypt_application_password(secret)
    assert encrypted != secret
    assert secret not in encrypted
    assert decrypt_application_password(encrypted) == secret


@override_settings(DEBUG=False, WORDPRESS_ENCRYPTION_KEY="")
def test_encryption_requires_key_in_production():
    with pytest.raises(ImproperlyConfigured):
        encrypt_application_password("secret-pass")


def test_validate_wordpress_url_blocks_unsafe_destinations():
    assert validate_wordpress_url("https://blog.example.com/") == "https://blog.example.com"

    for bad_url in (
        "http://blog.example.com",
        "https://user:pass@blog.example.com",
        "https://127.0.0.1/wp",
        "https://169.254.169.254/latest/meta-data",
        "https://10.0.0.5",
        "https://internal-wp.local",
        "ftp://blog.example.com",
    ):
        with pytest.raises(ValidationError):
            validate_wordpress_url(bad_url)


def test_connect_site_and_credentials_never_exposed(admin_client):
    website = WebsiteFactory(domain="wpclient.example.com")
    app_pw = "WpAppPass-Secret-9999"

    res = admin_client.post(
        reverse("wordpress-site-list"),
        {
            "website": str(website.id),
            "site_url": "https://wpclient.example.com/",
            "username": "agency_bot",
            "application_password": app_pw,
        },
        format="json",
    )
    assert res.status_code == 201
    serialized_json = res.content.decode("utf-8")
    assert app_pw not in serialized_json
    assert "encrypted_application_password" not in res.data
    assert "application_password" not in res.data
    assert res.data["has_credentials"] is True
    assert res.data["connection_status"] == WordPressConnectionStatus.PENDING

    wp_site = WordPressSite.objects.get(pk=res.data["id"])
    assert wp_site.encrypted_application_password != app_pw
    assert decrypt_application_password(wp_site.encrypted_application_password) == app_pw

    detail_res = admin_client.get(reverse("wordpress-site-detail", args=[wp_site.id]))
    assert detail_res.status_code == 200
    assert app_pw not in detail_res.content.decode("utf-8")


def test_wordpress_rbac_across_all_four_roles(
    admin_client, manager_client, developer_client, support_client, admin_user
):
    website = WebsiteFactory(domain="rbac-wp.example.com")
    wp_site = WordPressSite.objects.create(
        website=website,
        site_url="https://rbac-wp.example.com",
        username="bot",
        encrypted_application_password=encrypt_application_password("secret-token"),
        created_by=admin_user,
    )

    list_url = reverse("wordpress-site-list")
    detail_url = reverse("wordpress-site-detail", args=[wp_site.id])
    verify_url = reverse("wordpress-site-verify", args=[wp_site.id])
    posts_url = reverse("wordpress-post-list", args=[wp_site.id])

    # SUPPORT: zero access to WordPress integration or posts
    assert support_client.get(list_url).status_code == 403
    assert support_client.get(detail_url).status_code == 403
    assert support_client.get(posts_url).status_code == 403
    assert support_client.post(verify_url).status_code == 403

    # DEVELOPER: read-only metadata/posts, blocked from mutations
    assert developer_client.get(list_url).status_code == 200
    assert developer_client.get(detail_url).status_code == 200
    assert developer_client.post(verify_url).status_code == 403
    assert developer_client.post(posts_url, {"title": "Blocked"}, format="json").status_code == 403
    assert developer_client.delete(detail_url).status_code == 403

    # MANAGER & ADMIN: authorized to verify and manage
    with patch("apps.wordpress.services.client.requests.Session.request") as mock_req:
        mock_req.side_effect = [
            _mock_response(
                200,
                {"name": "RBAC WP", "description": "Agency", "namespaces": ["wp/v2"]},
                {"X-WP-Version": "6.7"},
            ),
            _mock_response(200, {"id": 1, "name": "Bot", "slug": "bot", "roles": ["editor"]}),
        ]
        mgr_res = manager_client.post(verify_url)
        assert mgr_res.status_code == 200
        assert mgr_res.data["connection_status"] == WordPressConnectionStatus.CONNECTED

    assert (
        admin_client.post(reverse("wordpress-site-disconnect", args=[wp_site.id])).status_code
        == 204
    )
    assert WordPressSite.objects.count() == 0


def test_verify_connection_handles_failures_gracefully(admin_client, admin_user):
    website = WebsiteFactory(domain="verify-fail.example.com")
    secret = "super-secret-wp-app-pass"
    wp_site = WordPressSite.objects.create(
        website=website,
        site_url="https://verify-fail.example.com",
        username="bot",
        encrypted_application_password=encrypt_application_password(secret),
        created_by=admin_user,
    )
    verify_url = reverse("wordpress-site-verify", args=[wp_site.id])

    # 1. Invalid credentials (401)
    with patch("apps.wordpress.services.client.requests.Session.request") as mock_req:
        mock_req.side_effect = [
            _mock_response(200, {"name": "Site", "namespaces": ["wp/v2"]}),
            _mock_response(401, {"message": "Incorrect password"}),
        ]
        res = admin_client.post(verify_url)
        assert res.status_code == 401
        assert secret not in json.dumps(res.data)
        wp_site.refresh_from_db()
        assert wp_site.connection_status == WordPressConnectionStatus.ERROR

    # 2. REST API disabled (missing wp/v2)
    with patch("apps.wordpress.services.client.requests.Session.request") as mock_req:
        mock_req.return_value = _mock_response(200, {"name": "Site", "namespaces": ["oembed/1.0"]})
        res = admin_client.post(verify_url)
        assert res.status_code == 422

    # 3. Timeout
    with patch("apps.wordpress.services.client.requests.Session.request") as mock_req:
        mock_req.side_effect = requests.exceptions.Timeout("Read timed out")
        res = admin_client.post(verify_url)
        assert res.status_code == 504

    # 4. SSL verification failure
    with patch("apps.wordpress.services.client.requests.Session.request") as mock_req:
        mock_req.side_effect = requests.exceptions.SSLError("Certificate verify failed")
        res = admin_client.post(verify_url)
        assert res.status_code == 502

    # 5. Site unavailable
    with patch("apps.wordpress.services.client.requests.Session.request") as mock_req:
        mock_req.side_effect = requests.exceptions.ConnectionError("Name resolution failure")
        res = admin_client.post(verify_url)
        assert res.status_code == 502


def test_posts_pages_categories_and_publish_permissions(manager_client, developer_client):
    website = WebsiteFactory(domain="content.example.com")
    owner = UserFactory(email="owner_wp@agencyhub.test")
    wp_site = WordPressSite.objects.create(
        website=website,
        site_url="https://content.example.com",
        username="editor_bot",
        encrypted_application_password=encrypt_application_password("editor-app-pass"),
        connection_status=WordPressConnectionStatus.CONNECTED,
        created_by=owner,
    )

    posts_url = reverse("wordpress-post-list", args=[wp_site.id])
    post_detail_url = reverse("wordpress-post-detail", args=[wp_site.id, 42])
    pages_url = reverse("wordpress-page-list", args=[wp_site.id])
    cats_url = reverse("wordpress-category-list", args=[wp_site.id])

    sample_wp_post = {
        "id": 42,
        "title": {"rendered": "Launch Announcement"},
        "slug": "launch-announcement",
        "status": "draft",
        "link": "https://content.example.com/?p=42",
        "excerpt": {"rendered": "<p>Summary</p>"},
        "content": {"rendered": "<p>Body text</p>"},
        "categories": [3],
        "author": 1,
        "date": "2026-12-16T10:00:00",
        "modified": "2026-12-16T10:00:00",
    }

    # List posts (Developer read-only allowed)
    with patch("apps.wordpress.services.client.requests.Session.request") as mock_req:
        mock_req.return_value = _mock_response(
            200, [sample_wp_post], {"X-WP-Total": "1", "X-WP-TotalPages": "1"}
        )
        list_res = developer_client.get(posts_url)
        assert list_res.status_code == 200
        assert list_res.data["count"] == 1
        assert list_res.data["results"][0]["title"] == "Launch Announcement"

    # Create post (Manager allowed)
    with patch("apps.wordpress.services.client.requests.Session.request") as mock_req:
        mock_req.return_value = _mock_response(201, sample_wp_post)
        create_res = manager_client.post(
            posts_url,
            {
                "title": "Launch Announcement",
                "content": "<p>Body text</p>",
                "status": "draft",
                "categories": [3],
            },
            format="json",
        )
        assert create_res.status_code == 201
        assert create_res.data["status"] == "draft"

    # Update & publish post
    with patch("apps.wordpress.services.client.requests.Session.request") as mock_req:
        mock_req.return_value = _mock_response(200, {**sample_wp_post, "status": "publish"})
        pub_res = manager_client.patch(
            post_detail_url,
            {"status": "publish"},
            format="json",
        )
        assert pub_res.status_code == 200
        assert pub_res.data["status"] == "publish"

    # WordPress returns 403 when connected WP account lacks publish_posts capability
    with patch("apps.wordpress.services.client.requests.Session.request") as mock_req:
        mock_req.return_value = _mock_response(
            403, {"message": "Sorry, you are not allowed to publish posts."}
        )
        denied_res = manager_client.patch(post_detail_url, {"status": "publish"}, format="json")
        assert denied_res.status_code == 403

    # Pages & Categories
    with patch("apps.wordpress.services.client.requests.Session.request") as mock_req:
        mock_req.return_value = _mock_response(
            200,
            [{"id": 10, "title": {"rendered": "About Us"}, "slug": "about", "status": "publish"}],
            {"X-WP-Total": "1"},
        )
        pages_res = developer_client.get(pages_url)
        assert pages_res.status_code == 200
        assert pages_res.data["results"][0]["title"] == "About Us"

    with patch("apps.wordpress.services.client.requests.Session.request") as mock_req:
        mock_req.return_value = _mock_response(
            200, [{"id": 3, "name": "News", "slug": "news", "count": 5}]
        )
        cats_res = developer_client.get(cats_url)
        assert cats_res.status_code == 200
        assert cats_res.data["results"][0]["name"] == "News"
