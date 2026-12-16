"""Tests for Server and Service infrastructure metadata APIs."""

import pytest
from django.urls import reverse

from apps.infrastructure.models import ResourceStatus, ServerEnvironment, ServiceType

from .factories import ServerFactory

pytestmark = pytest.mark.django_db


def test_server_and_service_crud_and_permissions(developer_client, support_client, admin_client):
    server_url = reverse("server-list")
    service_url = reverse("service-list")

    # Support is read-only for infrastructure metadata
    assert support_client.get(server_url).status_code == 200
    assert (
        support_client.post(
            server_url,
            {
                "name": "blocked-node",
                "provider": "AWS",
                "operating_system": "Ubuntu 24.04 LTS",
                "cpu_cores": 2,
                "memory_gb": "2.00",
                "storage_gb": 20,
            },
            format="json",
        ).status_code
        == 403
    )

    # Developer creates Server
    server_res = developer_client.post(
        server_url,
        {
            "name": "agencyhub-prod-ec2",
            "provider": "AWS",
            "environment": ServerEnvironment.PRODUCTION,
            "public_ip": "198.51.100.25",
            "private_ip": "10.0.0.15",
            "operating_system": "Ubuntu 24.04 LTS",
            "instance_type": "t3.small",
            "region": "us-east-1",
            "status": ResourceStatus.RUNNING,
            "cpu_cores": 2,
            "memory_gb": "2.00",
            "storage_gb": 30,
        },
        format="json",
    )
    assert server_res.status_code == 201
    server_id = server_res.data["id"]

    # Developer registers Service on Server
    svc_res = developer_client.post(
        service_url,
        {
            "server": server_id,
            "name": "django-api",
            "service_type": ServiceType.API,
            "port": 8000,
            "status": ResourceStatus.RUNNING,
            "container_name": "agencyhub_backend",
            "description": "Django REST Framework API",
        },
        format="json",
    )
    assert svc_res.status_code == 201

    # Invalid port rejected
    bad_port = developer_client.post(
        service_url,
        {
            "server": server_id,
            "name": "bad-svc",
            "service_type": ServiceType.WEB,
            "port": 70000,
        },
        format="json",
    )
    assert bad_port.status_code == 400

    # Server detail embeds registered service
    detail_res = support_client.get(reverse("server-detail", args=[server_id]))
    assert detail_res.status_code == 200
    assert detail_res.data["services_count"] == 1
    assert detail_res.data["services"][0]["name"] == "django-api"

    # Developer cannot delete server; Admin can
    assert developer_client.delete(reverse("server-detail", args=[server_id])).status_code == 403
    assert admin_client.delete(reverse("server-detail", args=[server_id])).status_code == 204


def test_service_unique_name_per_server(developer_client):
    server = ServerFactory()
    service_url = reverse("service-list")
    payload = {
        "server": str(server.id),
        "name": "postgres",
        "service_type": ServiceType.DATABASE,
        "port": 5432,
        "status": ResourceStatus.RUNNING,
    }
    assert developer_client.post(service_url, payload, format="json").status_code == 201
    dup = developer_client.post(service_url, payload, format="json")
    assert dup.status_code == 400
