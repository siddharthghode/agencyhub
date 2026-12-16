"""Tests for Client and Website CRUD, validation, filtering, and RBAC."""

from datetime import timedelta

import pytest
from django.urls import reverse
from django.utils import timezone

from apps.clients.models import ClientStatus
from apps.websites.models import CMSType, DeploymentStatus, WebsiteType

from .factories import ClientFactory, WebsiteFactory

pytestmark = pytest.mark.django_db


def test_client_crud_search_filter_and_archive(admin_client, manager_client, support_client):
    url = reverse("client-list")

    # Support cannot create clients
    forbidden = support_client.post(
        url,
        {
            "company_name": "Blocked Corp",
            "contact_person": "Jane",
            "email": "jane@blocked.test",
        },
        format="json",
    )
    assert forbidden.status_code == 403

    # Manager creates client
    create_res = manager_client.post(
        url,
        {
            "company_name": "Northstar Branding",
            "contact_person": "Alice Carter",
            "email": "ALICE@NORTHSTAR.TEST",
            "industry": "Retail",
            "status": ClientStatus.ACTIVE,
        },
        format="json",
    )
    assert create_res.status_code == 201
    client_id = create_res.data["id"]
    assert create_res.data["email"] == "alice@northstar.test"

    ClientFactory(company_name="Beta Media", industry="Media", status=ClientStatus.INACTIVE)

    # Search and filter
    search_res = support_client.get(url, {"search": "Northstar"})
    assert search_res.status_code == 200
    assert search_res.data["count"] == 1

    filter_res = support_client.get(url, {"status": ClientStatus.ACTIVE, "industry": "Retail"})
    assert filter_res.status_code == 200
    assert filter_res.data["count"] == 1

    # Archive client
    archive_res = manager_client.post(reverse("client-archive", args=[client_id]))
    assert archive_res.status_code == 200
    assert archive_res.data["status"] == ClientStatus.ARCHIVED

    # Manager cannot hard-delete client, only Admin can
    assert manager_client.delete(reverse("client-detail", args=[client_id])).status_code == 403
    assert admin_client.delete(reverse("client-detail", args=[client_id])).status_code == 204


def test_website_crud_domain_validation_and_protected_client(
    admin_client, developer_client, support_client
):
    client_obj = ClientFactory(company_name="Pixel Studio")
    url = reverse("website-list")

    # Support cannot create websites
    assert (
        support_client.post(
            url,
            {"client": str(client_obj.id), "name": "Main", "domain": "pixel.example.com"},
            format="json",
        ).status_code
        == 403
    )

    # Invalid domain with protocol rejected
    invalid_res = developer_client.post(
        url,
        {
            "client": str(client_obj.id),
            "name": "Pixel Site",
            "domain": "https://pixel.example.com/path",
        },
        format="json",
    )
    assert invalid_res.status_code == 400

    # Valid website created with normalized uppercase domain
    today = timezone.now().date()
    create_res = developer_client.post(
        url,
        {
            "client": str(client_obj.id),
            "name": "Pixel Main",
            "domain": "Pixel.Example.COM",
            "website_type": WebsiteType.CORPORATE,
            "cms_type": CMSType.WORDPRESS,
            "deployment_status": DeploymentStatus.ACTIVE,
            "ssl_enabled": True,
            "ssl_expiry_date": str(today + timedelta(days=15)),
            "domain_expiry_date": str(today + timedelta(days=45)),
        },
        format="json",
    )
    assert create_res.status_code == 201
    assert create_res.data["domain"] == "pixel.example.com"
    assert create_res.data["ssl_days_remaining"] == 15
    assert create_res.data["domain_days_remaining"] == 45

    # Duplicate domain rejected (case-insensitive)
    dup_res = developer_client.post(
        url,
        {
            "client": str(client_obj.id),
            "name": "Pixel Duplicate",
            "domain": "PIXEL.example.com",
        },
        format="json",
    )
    assert dup_res.status_code == 400

    # Deleting client with protected website returns 409 Conflict
    del_client_res = admin_client.delete(reverse("client-detail", args=[client_obj.id]))
    assert del_client_res.status_code == 409

    # Expiry filtering
    WebsiteFactory(
        client=client_obj,
        domain="farfuture.example.com",
        ssl_expiry_date=today + timedelta(days=300),
    )
    expiring_res = support_client.get(url, {"ssl_expiring_before": str(today + timedelta(days=20))})
    assert expiring_res.status_code == 200
    assert expiring_res.data["count"] == 1
    assert expiring_res.data["results"][0]["domain"] == "pixel.example.com"
