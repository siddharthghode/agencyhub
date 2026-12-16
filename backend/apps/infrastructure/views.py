"""ViewSets for Server and Service metadata."""

from django.db.models import Count
from drf_spectacular.utils import extend_schema
from rest_framework import viewsets

from common.permissions import (
    ALL_ROLES,
    ROLE_ADMIN,
    ROLE_DEVELOPER,
    ROLE_MANAGER,
    RolePermission,
)

from .models import Server, Service
from .serializers import ServerSerializer, ServiceSerializer


@extend_schema(tags=["Infrastructure — Servers"])
class ServerViewSet(viewsets.ModelViewSet):
    """CRUD endpoints for server infrastructure metadata."""

    serializer_class = ServerSerializer
    permission_classes = (RolePermission,)
    read_roles = ALL_ROLES
    write_roles = {ROLE_ADMIN, ROLE_MANAGER, ROLE_DEVELOPER}
    delete_roles = {ROLE_ADMIN, ROLE_MANAGER}
    filterset_fields = ("provider", "environment", "status", "region")
    search_fields = ("name", "public_ip", "private_ip", "operating_system", "instance_type")
    ordering_fields = ("name", "environment", "status", "created_at")

    def get_queryset(self):
        return (
            Server.objects.prefetch_related("services")
            .annotate(services_count=Count("services"))
            .order_by("name")
        )


@extend_schema(tags=["Infrastructure — Services"])
class ServiceViewSet(viewsets.ModelViewSet):
    """CRUD endpoints for services running on servers."""

    queryset = Service.objects.select_related("server").order_by("server__name", "name")
    serializer_class = ServiceSerializer
    permission_classes = (RolePermission,)
    read_roles = ALL_ROLES
    write_roles = {ROLE_ADMIN, ROLE_MANAGER, ROLE_DEVELOPER}
    delete_roles = {ROLE_ADMIN, ROLE_MANAGER}
    filterset_fields = ("server", "service_type", "status")
    search_fields = ("name", "container_name", "description", "server__name")
    ordering_fields = ("name", "port", "status", "created_at")
