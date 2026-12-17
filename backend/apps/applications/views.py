"""Views for Application registration and tenant-isolated retrieval."""

from django.db.models import Count, Q
from drf_spectacular.utils import extend_schema
from rest_framework import generics, permissions, status
from rest_framework.response import Response

from .authentication import ApplicationPrincipal
from .models import Application
from .permissions import IsApplicationOrAdmin
from .serializers import (
    ApplicationRegisterResponseSerializer,
    ApplicationRegisterSerializer,
    ApplicationSerializer,
)
from .throttling import ApplicationRegistrationThrottle


def _annotated_applications_queryset():
    return Application.objects.annotate(
        events_count=Count("events", distinct=True),
        sent_count=Count(
            "notifications",
            filter=Q(notifications__status="SENT"),
            distinct=True,
        ),
        failed_count=Count(
            "notifications",
            filter=Q(notifications__status__in=["FAILED", "SUPPRESSED"]),
            distinct=True,
        ),
    ).order_by("-created_at")


class ApplicationRegisterView(generics.CreateAPIView):
    """Register an application and return a one-time API key."""

    serializer_class = ApplicationRegisterSerializer
    permission_classes = (permissions.AllowAny,)
    throttle_classes = (ApplicationRegistrationThrottle,)

    @extend_schema(
        tags=["Applications"],
        summary="Register a new application",
        description=(
            "Registers a client application and issues a one-time API key. "
            "Only the SHA-256 hash is stored; the raw key cannot be retrieved again."
        ),
        responses={201: ApplicationRegisterResponseSerializer},
    )
    def create(self, request, *args, **kwargs) -> Response:
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        application, raw_key = serializer.save()
        payload = {
            "id": application.id,
            "name": application.name,
            "description": application.description,
            "owner": application.owner,
            "key_prefix": application.api_key_prefix,
            "api_key": raw_key,
            "is_active": application.is_active,
            "rate_limit_per_minute": application.rate_limit_per_minute,
            "created_at": application.created_at,
            "message": (
                "Application registered. Store this API key securely; it will not be shown again."
            ),
        }
        return Response(payload, status=status.HTTP_201_CREATED)


@extend_schema(
    tags=["Applications"],
    summary="List registered applications",
    description=(
        "API-key authenticated callers see only their own application. "
        "Admin dashboard users see all applications (without API keys)."
    ),
)
class ApplicationListView(generics.ListAPIView):
    """List applications with strict tenant isolation for API keys."""

    serializer_class = ApplicationSerializer
    permission_classes = (IsApplicationOrAdmin,)
    filterset_fields = ("is_active",)
    search_fields = ("name", "owner")
    ordering_fields = ("created_at", "name")

    def get_queryset(self):
        qs = _annotated_applications_queryset()
        if isinstance(self.request.user, ApplicationPrincipal):
            return qs.filter(id=self.request.user.application.id)
        return qs


@extend_schema(
    tags=["Applications"],
    summary="Retrieve a registered application by ID",
)
class ApplicationDetailView(generics.RetrieveAPIView):
    """Retrieve application metadata (tenant-isolated for API key callers)."""

    serializer_class = ApplicationSerializer
    permission_classes = (IsApplicationOrAdmin,)

    def get_queryset(self):
        qs = _annotated_applications_queryset()
        if isinstance(self.request.user, ApplicationPrincipal):
            return qs.filter(id=self.request.user.application.id)
        return qs
