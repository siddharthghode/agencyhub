"""Health check and developer dashboard views for CloudNotify."""

import logging

import redis
from django.conf import settings
from django.db import DatabaseError, connection
from django.db.models import Count, Q
from drf_spectacular.utils import extend_schema
from rest_framework import permissions, serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.applications.authentication import ApplicationPrincipal
from apps.applications.models import Application, SuppressedEmail
from apps.applications.permissions import IsApplicationOrAdmin
from apps.notifications.models import Event, EventStatus, Notification, NotificationStatus

logger = logging.getLogger(__name__)


class HealthCheckResponseSerializer(serializers.Serializer):
    status = serializers.CharField()
    service = serializers.CharField()
    database = serializers.CharField()
    redis = serializers.CharField()


class DashboardSummarySerializer(serializers.Serializer):
    total_applications = serializers.IntegerField()
    active_applications = serializers.IntegerField()
    total_events = serializers.IntegerField()
    pending_events = serializers.IntegerField()
    processing_events = serializers.IntegerField()
    successful_emails = serializers.IntegerField()
    failed_emails = serializers.IntegerField()
    suppressed_emails = serializers.IntegerField()


class DashboardResponseSerializer(serializers.Serializer):
    summary = DashboardSummarySerializer()
    charts = serializers.DictField()
    applications = serializers.ListField()
    recent_deliveries = serializers.ListField()


class HealthCheckView(APIView):
    """Unauthenticated liveness and PostgreSQL/Redis readiness probe."""

    permission_classes = (permissions.AllowAny,)
    authentication_classes = ()

    @extend_schema(
        tags=["Health"],
        summary="Service, PostgreSQL, and Redis health check",
        responses={200: HealthCheckResponseSerializer, 503: HealthCheckResponseSerializer},
    )
    def get(self, request) -> Response:
        db_status = "connected"
        redis_status = "skipped"
        healthy = True

        try:
            with connection.cursor() as cursor:
                cursor.execute("SELECT 1")
        except DatabaseError:
            db_status = "disconnected"
            healthy = False

        if getattr(settings, "CLOUDNOTIFY_HEALTHCHECK_REDIS", True):
            try:
                client = redis.Redis.from_url(
                    settings.CELERY_BROKER_URL,
                    socket_connect_timeout=2,
                    socket_timeout=2,
                )
                client.ping()
                redis_status = "connected"
            except Exception as exc:
                logger.warning("Redis health check failed: %s", exc.__class__.__name__)
                redis_status = "disconnected"
                healthy = False

        return Response(
            {
                "status": "healthy" if healthy else "unhealthy",
                "service": "cloudnotify",
                "database": db_status,
                "redis": redis_status,
            },
            status=status.HTTP_200_OK if healthy else status.HTTP_503_SERVICE_UNAVAILABLE,
        )


class DashboardView(APIView):
    """Aggregated CloudNotify metrics and recent delivery logs for the developer dashboard."""

    permission_classes = (IsApplicationOrAdmin,)

    @extend_schema(
        tags=["Dashboard"],
        summary="Get CloudNotify developer dashboard summary",
        responses={200: DashboardResponseSerializer},
    )
    def get(self, request) -> Response:
        app_qs = Application.objects.all()
        event_qs = Event.objects.all()
        notif_qs = Notification.objects.select_related("application", "event")
        suppression_qs = SuppressedEmail.objects.all()

        if isinstance(request.user, ApplicationPrincipal):
            app_id = request.user.application.id
            app_qs = app_qs.filter(id=app_id)
            event_qs = event_qs.filter(application_id=app_id)
            notif_qs = notif_qs.filter(application_id=app_id)
            suppression_qs = suppression_qs.filter(source_application_id=app_id)

        app_stats = app_qs.aggregate(
            total_applications=Count("id"),
            active_applications=Count("id", filter=Q(is_active=True)),
        )
        event_stats = event_qs.aggregate(
            total_events=Count("id"),
            pending_events=Count("id", filter=Q(status=EventStatus.PENDING)),
            processing_events=Count("id", filter=Q(status=EventStatus.PROCESSING)),
        )
        notif_stats = notif_qs.aggregate(
            successful_emails=Count("id", filter=Q(status=NotificationStatus.SENT)),
            failed_emails=Count("id", filter=Q(status=NotificationStatus.FAILED)),
        )

        applications = list(
            app_qs.annotate(
                events_count=Count("events", distinct=True),
                sent_count=Count(
                    "notifications",
                    filter=Q(notifications__status=NotificationStatus.SENT),
                    distinct=True,
                ),
                failed_count=Count(
                    "notifications",
                    filter=Q(
                        notifications__status__in=[
                            NotificationStatus.FAILED,
                            NotificationStatus.SUPPRESSED,
                        ]
                    ),
                    distinct=True,
                ),
            )
            .order_by("-created_at")
            .values(
                "id",
                "name",
                "owner",
                "api_key_prefix",
                "is_active",
                "rate_limit_per_minute",
                "events_count",
                "sent_count",
                "failed_count",
                "created_at",
            )[:25]
        )
        for item in applications:
            item["key_prefix"] = item.pop("api_key_prefix")

        recent_deliveries = [
            {
                "id": item.id,
                "event_id": item.event_id,
                "application_name": item.application.name,
                "event_type": item.event.event_type,
                "recipient_email": item.recipient_email,
                "subject": item.event.subject,
                "status": item.status,
                "attempt_count": item.attempt_count,
                "provider_message_id": item.provider_message_id,
                "error_code": item.error_code,
                "sent_at": item.sent_at,
                "created_at": item.created_at,
            }
            for item in notif_qs.order_by("-created_at")[:15]
        ]

        deliveries_by_status = [
            {"label": row["status"], "count": row["count"]}
            for row in notif_qs.values("status").annotate(count=Count("id")).order_by("status")
        ]
        events_by_type = [
            {"label": row["event_type"], "count": row["count"]}
            for row in event_qs.values("event_type")
            .annotate(count=Count("id"))
            .order_by("-count")[:8]
        ]

        return Response(
            {
                "summary": {
                    "total_applications": app_stats["total_applications"],
                    "active_applications": app_stats["active_applications"],
                    "total_events": event_stats["total_events"],
                    "pending_events": event_stats["pending_events"],
                    "processing_events": event_stats["processing_events"],
                    "successful_emails": notif_stats["successful_emails"],
                    "failed_emails": notif_stats["failed_emails"],
                    "suppressed_emails": suppression_qs.count(),
                },
                "charts": {
                    "deliveries_by_status": deliveries_by_status,
                    "events_by_type": events_by_type,
                },
                "applications": applications,
                "recent_deliveries": recent_deliveries,
            },
            status=status.HTTP_200_OK,
        )
