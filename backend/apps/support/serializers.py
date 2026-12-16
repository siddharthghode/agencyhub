"""Serializers for IT Support Tickets and History."""

from django.contrib.auth import get_user_model
from rest_framework import serializers

from apps.accounts.serializers import UserSummarySerializer

from .models import Ticket, TicketHistory, TicketPriority, TicketStatus
from .services import create_ticket, update_ticket

User = get_user_model()


class TicketHistorySerializer(serializers.ModelSerializer):
    """Read-only serializer for ticket audit history entries."""

    changed_by = UserSummarySerializer(read_only=True)

    class Meta:
        model = TicketHistory
        fields = (
            "id",
            "ticket",
            "changed_by",
            "field_name",
            "old_value",
            "new_value",
            "note",
            "created_at",
        )
        read_only_fields = fields


class TicketSerializer(serializers.ModelSerializer):
    """Serializer for Ticket CRUD with nested user summaries."""

    created_by = UserSummarySerializer(read_only=True)
    assigned_to_detail = UserSummarySerializer(source="assigned_to", read_only=True)
    related_client_name = serializers.CharField(
        source="related_client.company_name", read_only=True, default=None
    )
    related_server_name = serializers.CharField(
        source="related_server.name", read_only=True, default=None
    )

    class Meta:
        model = Ticket
        fields = (
            "id",
            "title",
            "description",
            "category",
            "priority",
            "status",
            "created_by",
            "assigned_to",
            "assigned_to_detail",
            "related_client",
            "related_client_name",
            "related_server",
            "related_server_name",
            "created_at",
            "updated_at",
            "resolved_at",
        )
        read_only_fields = (
            "id",
            "created_by",
            "assigned_to_detail",
            "related_client_name",
            "related_server_name",
            "created_at",
            "updated_at",
            "resolved_at",
        )

    def validate_assigned_to(self, value):
        if value and not value.is_active:
            raise serializers.ValidationError("Cannot assign a ticket to an inactive user.")
        return value

    def create(self, validated_data: dict) -> Ticket:
        return create_ticket(
            created_by=self.context["request"].user,
            validated_data=validated_data,
        )

    def update(self, instance: Ticket, validated_data: dict) -> Ticket:
        return update_ticket(
            ticket=instance,
            changed_by=self.context["request"].user,
            validated_data=validated_data,
        )


class TicketAssignSerializer(serializers.Serializer):
    """Payload for assigning a ticket to an active staff user."""

    assigned_to = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.filter(is_active=True),
        allow_null=True,
    )
    note = serializers.CharField(required=False, allow_blank=True, default="")


class TicketStatusUpdateSerializer(serializers.Serializer):
    """Payload for updating ticket status."""

    status = serializers.ChoiceField(choices=TicketStatus.choices)
    note = serializers.CharField(required=False, allow_blank=True, default="")


class TicketPriorityUpdateSerializer(serializers.Serializer):
    """Payload for updating ticket priority."""

    priority = serializers.ChoiceField(choices=TicketPriority.choices)
    note = serializers.CharField(required=False, allow_blank=True, default="")
