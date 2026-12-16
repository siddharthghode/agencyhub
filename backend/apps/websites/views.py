"""ViewSet for Website management."""

from drf_spectacular.utils import extend_schema
from rest_framework import viewsets

from common.permissions import (
    ALL_ROLES,
    ROLE_ADMIN,
    ROLE_DEVELOPER,
    ROLE_MANAGER,
    RolePermission,
)

from .models import Website
from .serializers import WebsiteFilter, WebsiteSerializer


@extend_schema(tags=["Websites"])
class WebsiteViewSet(viewsets.ModelViewSet):
    """CRUD and expiry tracking endpoints for client websites."""

    queryset = Website.objects.select_related("client").order_by("name")
    serializer_class = WebsiteSerializer
    permission_classes = (RolePermission,)
    read_roles = ALL_ROLES
    write_roles = {ROLE_ADMIN, ROLE_MANAGER, ROLE_DEVELOPER}
    delete_roles = {ROLE_ADMIN, ROLE_MANAGER}
    filterset_class = WebsiteFilter
    search_fields = ("name", "domain", "hosting_provider", "client__company_name")
    ordering_fields = (
        "name",
        "domain",
        "ssl_expiry_date",
        "domain_expiry_date",
        "created_at",
    )
