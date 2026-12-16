"""Root URL configuration for AgencyHub API."""

from django.contrib import admin
from django.urls import include, path
from drf_spectacular.views import (
    SpectacularAPIView,
    SpectacularRedocView,
    SpectacularSwaggerView,
)

from apps.infrastructure.urls import servers_router, services_router

from .views import DashboardView, HealthCheckView

api_v1_patterns = [
    path("health/", HealthCheckView.as_view(), name="health-check"),
    path("auth/", include("apps.accounts.urls")),
    path("clients/", include("apps.clients.urls")),
    path("websites/", include("apps.websites.urls")),
    path("servers/", include(servers_router.urls)),
    path("services/", include(services_router.urls)),
    path("tickets/", include("apps.support.urls")),
    path("backups/", include("apps.backups.urls")),
    path("wordpress/", include("apps.wordpress.urls")),
    path("dashboard/", DashboardView.as_view(), name="dashboard"),
]

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/v1/", include(api_v1_patterns)),
    # OpenAPI Schema, Swagger UI, and ReDoc
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path(
        "api/docs/",
        SpectacularSwaggerView.as_view(url_name="schema"),
        name="swagger-ui",
    ),
    path(
        "api/redoc/",
        SpectacularRedocView.as_view(url_name="schema"),
        name="redoc",
    ),
]
