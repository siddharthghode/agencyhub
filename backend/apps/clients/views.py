"""ViewSet for Client management."""

from django.db.models import Count
from drf_spectacular.utils import extend_schema
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from common.permissions import (
    ALL_ROLES,
    ROLE_ADMIN,
    ROLE_MANAGER,
    RolePermission,
)

from .models import Client, ClientStatus
from .serializers import ClientSerializer


@extend_schema(tags=["Clients"])
class ClientViewSet(viewsets.ModelViewSet):
    """CRUD and archival endpoints for agency clients."""

    serializer_class = ClientSerializer
    permission_classes = (RolePermission,)
    read_roles = ALL_ROLES
    write_roles = {ROLE_ADMIN, ROLE_MANAGER}
    delete_roles = {ROLE_ADMIN}
    filterset_fields = ("status", "industry")
    search_fields = ("company_name", "contact_person")
    ordering_fields = ("company_name", "created_at", "updated_at", "status")

    def get_queryset(self):
        return Client.objects.annotate(websites_count=Count("websites")).order_by("company_name")

    @extend_schema(summary="Archive a client account", request=None)
    @action(detail=True, methods=["post"], url_path="archive")
    def archive(self, request, pk=None) -> Response:
        client = self.get_object()
        client.status = ClientStatus.ARCHIVED
        client.save(update_fields=["status", "updated_at"])
        return Response(self.get_serializer(client).data, status=status.HTTP_200_OK)
