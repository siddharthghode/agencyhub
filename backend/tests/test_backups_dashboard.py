"""Tests for Backup metadata, Dashboard aggregation, Health check, and OpenAPI docs."""

import pytest
from django.urls import reverse

from apps.backups.models import BackupStatus, BackupType, StorageProvider
from apps.infrastructure.models import ResourceStatus
from apps.support.models import TicketPriority, TicketStatus
from apps.websites.models import CMSType, DeploymentStatus

from .factories import (
    BackupFactory,
    ClientFactory,
    ServerFactory,
    TicketFactory,
    WebsiteFactory,
)

pytestmark = pytest.mark.django_db


def test_backup_metadata_crud_and_validation(developer_client, support_client, admin_client):
    url = reverse("backup-list")
    website = WebsiteFactory()
    server = ServerFactory()

    # Support is read-only for backups
    assert (
        support_client.post(
            url,
            {
                "name": "blocked-backup",
                "backup_type": BackupType.DATABASE,
                "storage_location": "s3://bucket/a.dump",
            },
            format="json",
        ).status_code
        == 403
    )

    # Invalid timestamps (completed_at < started_at)
    bad_ts = developer_client.post(
        url,
        {
            "name": "bad-timestamps",
            "backup_type": BackupType.FULL,
            "storage_provider": StorageProvider.AWS_S3,
            "storage_location": "s3://agencyhub-backups/full.tar.gz",
            "started_at": "2026-12-16T12:00:00Z",
            "completed_at": "2026-12-16T11:00:00Z",
        },
        format="json",
    )
    assert bad_ts.status_code == 400

    # Valid backup metadata creation
    ok_res = developer_client.post(
        url,
        {
            "name": "prod-db-2026-12-16",
            "backup_type": BackupType.DATABASE,
            "storage_provider": StorageProvider.AWS_S3,
            "storage_location": "s3://agencyhub-backups/postgres/2026-12-16.dump",
            "file_size": 2048000,
            "status": BackupStatus.COMPLETED,
            "related_website": str(website.id),
            "related_server": str(server.id),
            "started_at": "2026-12-16T02:00:00Z",
            "completed_at": "2026-12-16T02:04:30Z",
        },
        format="json",
    )
    assert ok_res.status_code == 201
    backup_id = ok_res.data["id"]

    assert support_client.get(url, {"status": BackupStatus.COMPLETED}).data["count"] == 1
    assert developer_client.delete(reverse("backup-detail", args=[backup_id])).status_code == 403
    assert admin_client.delete(reverse("backup-detail", args=[backup_id])).status_code == 204


def test_dashboard_aggregation(support_client, admin_user):
    c1 = ClientFactory()
    c2 = ClientFactory()
    WebsiteFactory(client=c1, cms_type=CMSType.WORDPRESS, deployment_status=DeploymentStatus.ACTIVE)
    WebsiteFactory(
        client=c2, cms_type=CMSType.REACT, deployment_status=DeploymentStatus.MAINTENANCE
    )

    ServerFactory(status=ResourceStatus.RUNNING)
    ServerFactory(status=ResourceStatus.STOPPED)

    TicketFactory(created_by=admin_user, status=TicketStatus.OPEN, priority=TicketPriority.CRITICAL)
    TicketFactory(created_by=admin_user, status=TicketStatus.OPEN, priority=TicketPriority.LOW)
    TicketFactory(
        created_by=admin_user, status=TicketStatus.RESOLVED, priority=TicketPriority.CRITICAL
    )

    BackupFactory(status=BackupStatus.COMPLETED)
    BackupFactory(status=BackupStatus.COMPLETED)
    BackupFactory(status=BackupStatus.FAILED)

    res = support_client.get(reverse("dashboard"))
    assert res.status_code == 200
    summary = res.data["summary"]
    assert summary["total_clients"] == 2
    assert summary["total_websites"] == 2
    assert summary["active_websites"] == 1
    assert summary["total_servers"] == 2
    assert summary["running_servers"] == 1
    assert summary["open_tickets"] == 2
    assert summary["critical_tickets"] == 1
    assert summary["successful_backups"] == 2
    assert summary["failed_backups"] == 1
    assert "tickets_by_status" in res.data["charts"]
    assert "websites_by_status" in res.data["charts"]
    assert "websites_by_cms" in res.data["charts"]
    website_status_map = {
        row["label"]: row["count"] for row in res.data["charts"]["websites_by_status"]
    }
    assert website_status_map == {
        DeploymentStatus.ACTIVE: 1,
        DeploymentStatus.MAINTENANCE: 1,
    }


def test_health_and_openapi_docs(api_client):
    health_res = api_client.get(reverse("health-check"))
    assert health_res.status_code == 200
    assert health_res.data == {"status": "healthy", "database": "connected"}

    schema_res = api_client.get(reverse("schema"))
    assert schema_res.status_code == 200

    swagger_res = api_client.get(reverse("swagger-ui"))
    assert swagger_res.status_code == 200

    redoc_res = api_client.get(reverse("redoc"))
    assert redoc_res.status_code == 200
