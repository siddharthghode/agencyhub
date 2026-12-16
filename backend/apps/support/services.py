"""Business logic for IT support ticket lifecycle and audit history."""

from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied

from common.permissions import ROLE_ADMIN, ROLE_MANAGER

from .models import Ticket, TicketHistory, TicketStatus

TERMINAL_STATUSES = {TicketStatus.RESOLVED, TicketStatus.CLOSED}


@transaction.atomic
def create_ticket(*, created_by, validated_data: dict) -> Ticket:
    """Create a ticket and record its initial creation history entry."""
    if validated_data.get("assigned_to") and created_by.role not in {ROLE_ADMIN, ROLE_MANAGER}:
        raise PermissionDenied("Only managers or administrators can assign tickets on creation.")

    ticket = Ticket.objects.create(created_by=created_by, **validated_data)
    if ticket.status in TERMINAL_STATUSES:
        ticket.resolved_at = timezone.now()
        ticket.save(update_fields=["resolved_at"])

    TicketHistory.objects.create(
        ticket=ticket,
        changed_by=created_by,
        field_name="created",
        old_value="",
        new_value=ticket.status,
        note="Ticket created.",
    )
    return ticket


@transaction.atomic
def update_ticket(*, ticket: Ticket, changed_by, validated_data: dict, note: str = "") -> Ticket:
    """Update a ticket, enforce assignment permissions, and write history records."""
    if "assigned_to" in validated_data:
        new_assignee = validated_data["assigned_to"]
        if new_assignee != ticket.assigned_to and changed_by.role not in {ROLE_ADMIN, ROLE_MANAGER}:
            raise PermissionDenied("Only managers or administrators can reassign tickets.")

    tracked_fields = ("title", "category", "priority", "status", "assigned_to")
    changes: list[tuple[str, str, str]] = []

    for field in tracked_fields:
        if field not in validated_data:
            continue
        old_val = getattr(ticket, field)
        new_val = validated_data[field]
        if old_val != new_val:
            old_str = str(old_val.email if field == "assigned_to" and old_val else old_val or "")
            new_str = str(new_val.email if field == "assigned_to" and new_val else new_val or "")
            changes.append((field, old_str, new_str))

    for attr, val in validated_data.items():
        setattr(ticket, attr, val)

    if "status" in validated_data:
        if ticket.status in TERMINAL_STATUSES and ticket.resolved_at is None:
            ticket.resolved_at = timezone.now()
        elif ticket.status not in TERMINAL_STATUSES and ticket.resolved_at is not None:
            ticket.resolved_at = None

    ticket.save()

    for field_name, old_value, new_value in changes:
        TicketHistory.objects.create(
            ticket=ticket,
            changed_by=changed_by,
            field_name=field_name,
            old_value=old_value,
            new_value=new_value,
            note=note,
        )

    return ticket
