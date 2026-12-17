"""ViewSet for Backup metadata management."""

from drf_spectacular.utils import extend_schema
from rest_framework import viewsets

from common.permissions import (
    ALL_ROLES,
    ROLE_ADMIN,
    ROLE_DEVELOPER,
    ROLE_MANAGER,
    RolePermission,
)

from .models import Backup
from .serializers import BackupSerializer


@extend_schema(tags=["Backups"])
class BackupViewSet(viewsets.ModelViewSet):
    """Metadata CRUD endpoints for database, website, and server backups."""

    queryset = (
        Backup.objects.select_related("related_website", "related_server")
        .order_by("-created_at")
    )
    serializer_class = BackupSerializer
    permission_classes = (RolePermission,)
    read_roles = ALL_ROLES
    write_roles = {ROLE_ADMIN, ROLE_MANAGER, ROLE_DEVELOPER}
    delete_roles = {ROLE_ADMIN}
    filterset_fields = (
        "backup_type",
        "storage_provider",
        "status",
        "related_website",
        "related_server",
    )
    search_fields = (
        "name",
        "storage_location",
        "related_website__domain",
        "related_server__name",
    )
    ordering_fields = ("created_at", "started_at", "completed_at", "file_size", "status")
