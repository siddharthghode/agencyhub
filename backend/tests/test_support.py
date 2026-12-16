"""Tests for IT support ticket lifecycle, history, and object-level permissions."""

import pytest
from django.urls import reverse

from apps.accounts.models import UserRole
from apps.support.models import TicketCategory, TicketPriority, TicketStatus
from conftest import auth_client_for as _auth_client_for

from .factories import ClientFactory, ServerFactory, TicketFactory, UserFactory

pytestmark = pytest.mark.django_db


def test_ticket_lifecycle_and_history(manager_client, support_client, support_user):
    client_obj = ClientFactory()
    server_obj = ServerFactory()

    # Support creates a ticket
    create_res = support_client.post(
        reverse("ticket-list"),
        {
            "title": "Nginx returning 502 on client site",
            "description": "Upstream Gunicorn socket timed out.",
            "category": TicketCategory.SERVER,
            "priority": TicketPriority.HIGH,
            "related_client": str(client_obj.id),
            "related_server": str(server_obj.id),
        },
        format="json",
    )
    assert create_res.status_code == 201
    ticket_id = create_res.data["id"]
    assert create_res.data["created_by"]["id"] == str(support_user.id)

    # Manager assigns ticket to support_user
    assign_res = manager_client.post(
        reverse("ticket-assign", args=[ticket_id]),
        {"assigned_to": str(support_user.id), "note": "Assigning to on-call support."},
        format="json",
    )
    assert assign_res.status_code == 200
    assert assign_res.data["assigned_to"] == support_user.id

    # Manager escalates priority
    prio_res = manager_client.post(
        reverse("ticket-update-priority", args=[ticket_id]),
        {"priority": TicketPriority.CRITICAL, "note": "Production outage."},
        format="json",
    )
    assert prio_res.status_code == 200
    assert prio_res.data["priority"] == TicketPriority.CRITICAL

    # Assigned support user resolves ticket -> sets resolved_at
    status_res = support_client.post(
        reverse("ticket-update-status", args=[ticket_id]),
        {"status": TicketStatus.RESOLVED, "note": "Restarted Gunicorn service."},
        format="json",
    )
    assert status_res.status_code == 200
    assert status_res.data["status"] == TicketStatus.RESOLVED
    assert status_res.data["resolved_at"] is not None

    # History contains created, assigned_to, priority, status entries
    history_res = support_client.get(reverse("ticket-history", args=[ticket_id]))
    assert history_res.status_code == 200
    fields_changed = {entry["field_name"] for entry in history_res.data["results"]}
    assert {"created", "assigned_to", "priority", "status"}.issubset(fields_changed)


def test_ticket_object_level_permissions(support_client, support_user, manager_client):
    other_user = UserFactory(email="other_dev@agencyhub.test", role=UserRole.DEVELOPER)
    other_client = _auth_client_for(other_user)

    # Ticket created by other_user and unassigned
    ticket = TicketFactory(created_by=other_user, assigned_to=None)

    # Support user can read it, but cannot update or delete someone else's unassigned ticket
    detail_url = reverse("ticket-detail", args=[ticket.id])
    assert support_client.get(detail_url).status_code == 200
    assert (
        support_client.patch(
            detail_url, {"status": TicketStatus.IN_PROGRESS}, format="json"
        ).status_code
        == 403
    )
    assert (
        support_client.post(
            reverse("ticket-assign", args=[ticket.id]),
            {"assigned_to": str(support_user.id)},
            format="json",
        ).status_code
        == 403
    )
    assert support_client.delete(detail_url).status_code == 403
    assert other_client.delete(detail_url).status_code == 403

    # Once manager assigns ticket to support_user, support_user CAN update status
    manager_client.post(
        reverse("ticket-assign", args=[ticket.id]),
        {"assigned_to": str(support_user.id)},
        format="json",
    )
    assert (
        support_client.post(
            reverse("ticket-update-status", args=[ticket.id]),
            {"status": TicketStatus.IN_PROGRESS},
            format="json",
        ).status_code
        == 200
    )

    # Support still cannot reassign via PATCH
    assert (
        support_client.patch(
            detail_url, {"assigned_to": str(other_user.id)}, format="json"
        ).status_code
        == 403
    )

    # Manager can delete
    assert manager_client.delete(detail_url).status_code == 204
