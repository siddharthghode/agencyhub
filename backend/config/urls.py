"""Root URL configuration for CloudNotify API."""

from django.contrib import admin
from django.urls import include, path
from drf_spectacular.views import (
    SpectacularAPIView,
    SpectacularRedocView,
    SpectacularSwaggerView,
)

from apps.notifications.urls import (
    UnsubscribeView,
    event_urlpatterns,
    notification_urlpatterns,
    suppression_urlpatterns,
)

from .views import DashboardView, HealthCheckView

api_patterns = [
    path("health/", HealthCheckView.as_view(), name="health-check"),
    path("auth/", include("apps.accounts.urls")),
    path("applications/", include("apps.applications.urls")),
    path("events/", include(event_urlpatterns)),
    path("notifications/", include(notification_urlpatterns)),
    path("suppressions/", include(suppression_urlpatterns)),
    path("unsubscribe/", UnsubscribeView.as_view(), name="unsubscribe"),
    path("dashboard/", DashboardView.as_view(), name="dashboard"),
]

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/", include(api_patterns)),
    # Compatibility health alias
    path("api/v1/health/", HealthCheckView.as_view(), name="health-check-v1"),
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
