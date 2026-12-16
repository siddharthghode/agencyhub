"""Aggregated dashboard and health check views."""

from django.db import DatabaseError, connection
from django.db.models import Count, Q
from drf_spectacular.utils import OpenApiExample, extend_schema
from rest_framework import permissions, serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.backups.models import Backup, BackupStatus
from apps.clients.models import Client
from apps.infrastructure.models import ResourceStatus, Server
from apps.support.models import Ticket, TicketPriority, TicketStatus
from apps.websites.models import DeploymentStatus, Website


class DashboardSummarySerializer(serializers.Serializer):
    total_clients = serializers.IntegerField()
    total_websites = serializers.IntegerField()
    active_websites = serializers.IntegerField()
    total_servers = serializers.IntegerField()
    running_servers = serializers.IntegerField()
    open_tickets = serializers.IntegerField()
    critical_tickets = serializers.IntegerField()
    successful_backups = serializers.IntegerField()
    failed_backups = serializers.IntegerField()


class DashboardResponseSerializer(serializers.Serializer):
    summary = DashboardSummarySerializer()
    charts = serializers.DictField()


class HealthCheckResponseSerializer(serializers.Serializer):
    status = serializers.CharField()
    database = serializers.CharField()


def _grouped_counts(queryset, field: str) -> list[dict]:
    """Return [{label, count}] chart series using a single GROUP BY query."""
    return [
        {"label": row[field], "count": row["count"]}
        for row in queryset.values(field).annotate(count=Count("id")).order_by(field)
    ]


class HealthCheckView(APIView):
    """Unauthenticated liveness and PostgreSQL readiness probe."""

    permission_classes = (permissions.AllowAny,)
    authentication_classes = ()

    @extend_schema(
        tags=["Health"],
        summary="Service and database health check",
        responses={200: HealthCheckResponseSerializer, 503: HealthCheckResponseSerializer},
    )
    def get(self, request) -> Response:
        try:
            with connection.cursor() as cursor:
                cursor.execute("SELECT 1")
            return Response(
                {"status": "healthy", "database": "connected"},
                status=status.HTTP_200_OK,
            )
        except DatabaseError:
            return Response(
                {"status": "unhealthy", "database": "disconnected"},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )


class DashboardView(APIView):
    """Aggregated operational KPIs and chart breakdowns for the React dashboard."""

    permission_classes = (permissions.IsAuthenticated,)

    @extend_schema(
        tags=["Dashboard"],
        summary="Get aggregated platform dashboard metrics",
        description=(
            "Returns KPI counts for dashboard cards (`summary`) and grouped breakdowns "
            "(`charts`). `critical_tickets` counts unresolved/non-closed CRITICAL tickets."
        ),
        responses={200: DashboardResponseSerializer},
        examples=[
            OpenApiExample(
                "Dashboard Response",
                value={
                    "summary": {
                        "total_clients": 12,
                        "total_websites": 28,
                        "active_websites": 25,
                        "total_servers": 4,
                        "running_servers": 3,
                        "open_tickets": 7,
                        "critical_tickets": 1,
                        "successful_backups": 42,
                        "failed_backups": 2,
                    },
                    "charts": {
                        "tickets_by_status": [{"label": "OPEN", "count": 7}],
                        "tickets_by_priority": [{"label": "CRITICAL", "count": 1}],
                        "websites_by_status": [{"label": "ACTIVE", "count": 25}],
                        "websites_by_cms": [{"label": "WORDPRESS", "count": 18}],
                        "servers_by_status": [{"label": "RUNNING", "count": 3}],
                        "backups_by_status": [{"label": "COMPLETED", "count": 42}],
                    },
                },
                response_only=True,
            )
        ],
    )
    def get(self, request) -> Response:
        total_clients = Client.objects.count()

        website_stats = Website.objects.aggregate(
            total_websites=Count("id"),
            active_websites=Count("id", filter=Q(deployment_status=DeploymentStatus.ACTIVE)),
        )
        server_stats = Server.objects.aggregate(
            total_servers=Count("id"),
            running_servers=Count("id", filter=Q(status=ResourceStatus.RUNNING)),
        )
        ticket_stats = Ticket.objects.aggregate(
            open_tickets=Count("id", filter=Q(status=TicketStatus.OPEN)),
            critical_tickets=Count(
                "id",
                filter=Q(priority=TicketPriority.CRITICAL)
                & ~Q(status__in=[TicketStatus.RESOLVED, TicketStatus.CLOSED]),
            ),
        )
        backup_stats = Backup.objects.aggregate(
            successful_backups=Count("id", filter=Q(status=BackupStatus.COMPLETED)),
            failed_backups=Count("id", filter=Q(status=BackupStatus.FAILED)),
        )

        payload = {
            "summary": {
                "total_clients": total_clients,
                "total_websites": website_stats["total_websites"],
                "active_websites": website_stats["active_websites"],
                "total_servers": server_stats["total_servers"],
                "running_servers": server_stats["running_servers"],
                "open_tickets": ticket_stats["open_tickets"],
                "critical_tickets": ticket_stats["critical_tickets"],
                "successful_backups": backup_stats["successful_backups"],
                "failed_backups": backup_stats["failed_backups"],
            },
            "charts": {
                "tickets_by_status": _grouped_counts(Ticket.objects, "status"),
                "tickets_by_priority": _grouped_counts(Ticket.objects, "priority"),
                "websites_by_status": _grouped_counts(Website.objects, "deployment_status"),
                "websites_by_cms": _grouped_counts(Website.objects, "cms_type"),
                "servers_by_status": _grouped_counts(Server.objects, "status"),
                "backups_by_status": _grouped_counts(Backup.objects, "status"),
            },
        }
        return Response(payload, status=status.HTTP_200_OK)
