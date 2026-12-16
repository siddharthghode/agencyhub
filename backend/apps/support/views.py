"""ViewSet for IT Support Tickets and lifecycle actions."""

from drf_spectacular.utils import extend_schema
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response

from common.permissions import ROLE_ADMIN, ROLE_MANAGER, TicketPermission

from .models import Ticket
from .serializers import (
    TicketAssignSerializer,
    TicketHistorySerializer,
    TicketPriorityUpdateSerializer,
    TicketSerializer,
    TicketStatusUpdateSerializer,
)
from .services import update_ticket


@extend_schema(tags=["Support Tickets"])
class TicketViewSet(viewsets.ModelViewSet):
    """CRUD, assignment, status/priority transitions, and audit history for tickets."""

    queryset = Ticket.objects.select_related(
        "created_by",
        "assigned_to",
        "related_client",
        "related_server",
    ).order_by("-created_at")
    serializer_class = TicketSerializer
    permission_classes = (TicketPermission,)
    filterset_fields = (
        "category",
        "priority",
        "status",
        "assigned_to",
        "created_by",
        "related_client",
        "related_server",
    )
    search_fields = (
        "title",
        "description",
        "related_client__company_name",
        "related_server__name",
    )
    ordering_fields = ("created_at", "updated_at", "priority", "status")

    @extend_schema(summary="Assign ticket to a user", request=TicketAssignSerializer)
    @action(detail=True, methods=["post"], url_path="assign")
    def assign(self, request, pk=None) -> Response:
        if request.user.role not in {ROLE_ADMIN, ROLE_MANAGER} and not request.user.is_superuser:
            raise PermissionDenied("Only managers or administrators can assign tickets.")
        ticket = self.get_object()
        serializer = TicketAssignSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        updated = update_ticket(
            ticket=ticket,
            changed_by=request.user,
            validated_data={"assigned_to": serializer.validated_data["assigned_to"]},
            note=serializer.validated_data.get("note", ""),
        )
        return Response(TicketSerializer(updated, context={"request": request}).data)

    @extend_schema(summary="Update ticket status", request=TicketStatusUpdateSerializer)
    @action(detail=True, methods=["post"], url_path="update-status")
    def update_status(self, request, pk=None) -> Response:
        ticket = self.get_object()
        serializer = TicketStatusUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        updated = update_ticket(
            ticket=ticket,
            changed_by=request.user,
            validated_data={"status": serializer.validated_data["status"]},
            note=serializer.validated_data.get("note", ""),
        )
        return Response(TicketSerializer(updated, context={"request": request}).data)

    @extend_schema(summary="Update ticket priority", request=TicketPriorityUpdateSerializer)
    @action(detail=True, methods=["post"], url_path="update-priority")
    def update_priority(self, request, pk=None) -> Response:
        if request.user.role not in {ROLE_ADMIN, ROLE_MANAGER} and not request.user.is_superuser:
            raise PermissionDenied("Only managers or administrators can escalate ticket priority.")
        ticket = self.get_object()
        serializer = TicketPriorityUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        updated = update_ticket(
            ticket=ticket,
            changed_by=request.user,
            validated_data={"priority": serializer.validated_data["priority"]},
            note=serializer.validated_data.get("note", ""),
        )
        return Response(TicketSerializer(updated, context={"request": request}).data)

    @extend_schema(
        summary="List ticket change history",
        responses=TicketHistorySerializer(many=True),
    )
    @action(detail=True, methods=["get"], url_path="history")
    def history(self, request, pk=None) -> Response:
        ticket = self.get_object()
        entries = ticket.history.select_related("changed_by").order_by("-created_at")
        page = self.paginate_queryset(entries)
        if page is not None:
            serializer = TicketHistorySerializer(page, many=True)
            return self.get_paginated_response(serializer.data)
        return Response(
            TicketHistorySerializer(entries, many=True).data,
            status=status.HTTP_200_OK,
        )
