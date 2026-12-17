"""Views for notification events, delivery tracking, and suppression/unsubscribe."""

from django.conf import settings
from django.core import signing
from django.db import IntegrityError, transaction
from drf_spectacular.utils import OpenApiExample, OpenApiParameter, extend_schema
from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.applications.authentication import ApplicationPrincipal
from apps.applications.models import SuppressedEmail, SuppressionReason
from apps.applications.permissions import IsApplicationAuthenticated, IsApplicationOrAdmin
from apps.applications.serializers import SuppressedEmailSerializer
from apps.applications.throttling import ApplicationEventThrottle

from .models import Event, Notification
from .realtime import broadcast_delivery_update
from .serializers import (
    EventCreateResponseSerializer,
    EventCreateSerializer,
    EventSerializer,
    NotificationSerializer,
    UnsubscribeSerializer,
)
from .services.ses import verify_unsubscribe_token
from .tasks import send_notification_email


def _scoped_queryset(queryset, user):
    """Enforce strict application-level tenant isolation for API key principals."""
    if isinstance(user, ApplicationPrincipal):
        return queryset.filter(application_id=user.application.id)
    return queryset


class EventListCreateView(generics.ListCreateAPIView):
    """Create a notification event (API-key auth) or list tenant-isolated events."""

    filterset_fields = ("status", "event_type", "application")
    search_fields = ("event_type", "recipient_email", "subject")
    ordering_fields = ("created_at", "status")

    def get_permissions(self):
        if self.request.method == "POST":
            return [IsApplicationAuthenticated()]
        return [IsApplicationOrAdmin()]

    def get_throttles(self):
        if self.request.method == "POST":
            return [ApplicationEventThrottle()]
        return []

    def get_serializer_class(self):
        if self.request.method == "POST":
            return EventCreateSerializer
        return EventSerializer

    def get_queryset(self):
        qs = Event.objects.select_related("application", "notification").order_by("-created_at")
        return _scoped_queryset(qs, self.request.user)

    @extend_schema(
        tags=["Events"],
        summary="Queue a notification event",
        description=(
            "Authenticates the calling application via `X-API-Key`, validates the payload, "
            "persists the event in PostgreSQL, and queues asynchronous SES delivery via Celery. "
            "Supports optional `Idempotency-Key` header or `idempotency_key` field."
        ),
        request=EventCreateSerializer,
        responses={
            200: EventCreateResponseSerializer,
            201: EventCreateResponseSerializer,
        },
        examples=[
            OpenApiExample(
                "Order Shipped Event",
                value={
                    "event_type": "ORDER_SHIPPED",
                    "recipient_email": "customer@example.com",
                    "subject": "Your order has shipped",
                    "message": "Your laptop is on its way.",
                },
                request_only=True,
            ),
            OpenApiExample(
                "Queued Response",
                value={
                    "event_id": 101,
                    "status": "PENDING",
                    "message": "Notification queued successfully.",
                },
                response_only=True,
                status_codes=["201"],
            ),
        ],
    )
    def post(self, request, *args, **kwargs) -> Response:
        serializer = EventCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        application = request.user.application
        header_idem = request.META.get("HTTP_IDEMPOTENCY_KEY", "").strip() or None
        idempotency_key = header_idem or data.get("idempotency_key")

        if idempotency_key:
            existing = Event.objects.filter(
                application=application,
                idempotency_key=idempotency_key,
            ).first()
            if existing is not None:
                return Response(
                    {
                        "event_id": existing.id,
                        "status": existing.status,
                        "message": "Duplicate request ignored; returning existing event.",
                    },
                    status=status.HTTP_200_OK,
                )

        max_retries = int(getattr(settings, "CLOUDNOTIFY_MAX_RETRIES", 3))
        try:
            with transaction.atomic():
                event = Event.objects.create(
                    application=application,
                    event_type=data["event_type"],
                    recipient_email=data["recipient_email"],
                    subject=data["subject"],
                    message=data["message"],
                    idempotency_key=idempotency_key,
                )
                Notification.objects.create(
                    event=event,
                    application=application,
                    recipient_email=data["recipient_email"],
                    max_retries=max_retries,
                )

                def _after_commit(ev=event, app=application):
                    broadcast_delivery_update(
                        event_id=ev.id,
                        application_id=app.id,
                        application_name=app.name,
                        event_type=ev.event_type,
                        recipient_email=ev.recipient_email,
                        subject=ev.subject,
                        status=ev.status,
                    )
                    send_notification_email.delay(ev.id)

                transaction.on_commit(_after_commit)
        except IntegrityError:
            # Handle race condition when two identical Idempotency-Key requests arrive concurrently.
            existing = Event.objects.get(
                application=application,
                idempotency_key=idempotency_key,
            )
            return Response(
                {
                    "event_id": existing.id,
                    "status": existing.status,
                    "message": "Duplicate request ignored; returning existing event.",
                },
                status=status.HTTP_200_OK,
            )

        return Response(
            {
                "event_id": event.id,
                "status": event.status,
                "message": "Notification queued successfully.",
            },
            status=status.HTTP_201_CREATED,
        )

    @extend_schema(tags=["Events"], summary="List notification events")
    def get(self, request, *args, **kwargs):
        return super().get(request, *args, **kwargs)


@extend_schema(tags=["Events"], summary="Retrieve a notification event by ID")
class EventDetailView(generics.RetrieveAPIView):
    """Retrieve a single Event (tenant-isolated for API key callers)."""

    serializer_class = EventSerializer
    permission_classes = (IsApplicationOrAdmin,)

    def get_queryset(self):
        qs = Event.objects.select_related("application", "notification")
        return _scoped_queryset(qs, self.request.user)


@extend_schema(tags=["Notifications"], summary="List email delivery records")
class NotificationListView(generics.ListAPIView):
    """List Notification delivery records (tenant-isolated for API key callers)."""

    serializer_class = NotificationSerializer
    permission_classes = (IsApplicationOrAdmin,)
    filterset_fields = ("status", "application")
    search_fields = ("recipient_email", "provider_message_id", "event__event_type")
    ordering_fields = ("created_at", "sent_at", "status")

    def get_queryset(self):
        qs = Notification.objects.select_related("application", "event").order_by("-created_at")
        return _scoped_queryset(qs, self.request.user)


@extend_schema(tags=["Notifications"], summary="Retrieve an email delivery record by ID")
class NotificationDetailView(generics.RetrieveAPIView):
    """Retrieve a single Notification delivery record (tenant-isolated)."""

    serializer_class = NotificationSerializer
    permission_classes = (IsApplicationOrAdmin,)

    def get_queryset(self):
        qs = Notification.objects.select_related("application", "event")
        return _scoped_queryset(qs, self.request.user)


class UnsubscribeView(APIView):
    """Handle signed recipient unsubscribe links (GET or POST)."""

    permission_classes = (permissions.AllowAny,)
    authentication_classes = ()

    @extend_schema(
        tags=["Suppressions"],
        summary="Unsubscribe recipient via signed token (GET)",
        parameters=[OpenApiParameter(name="token", type=str, required=True)],
    )
    def get(self, request) -> Response:
        return self._process_token(request.query_params.get("token", ""))

    @extend_schema(
        tags=["Suppressions"],
        summary="Unsubscribe recipient via signed token (POST)",
        request=UnsubscribeSerializer,
    )
    def post(self, request) -> Response:
        serializer = UnsubscribeSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return self._process_token(serializer.validated_data["token"])

    @staticmethod
    def _process_token(token: str) -> Response:
        if not token:
            return Response(
                {"detail": "Unsubscribe token is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            email = verify_unsubscribe_token(token)
        except signing.BadSignature:
            return Response(
                {"detail": "Invalid or expired unsubscribe token."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        SuppressedEmail.objects.get_or_create(
            email=email,
            defaults={
                "reason": SuppressionReason.UNSUBSCRIBED,
                "note": "Recipient opted out via signed unsubscribe token.",
            },
        )
        return Response(
            {"email": email, "status": "UNSUBSCRIBED", "message": "You have been unsubscribed."},
            status=status.HTTP_200_OK,
        )


@extend_schema(tags=["Suppressions"])
class SuppressionListCreateView(generics.ListCreateAPIView):
    """List or add suppressed email addresses (API key or admin)."""

    serializer_class = SuppressedEmailSerializer
    permission_classes = (IsApplicationOrAdmin,)
    filterset_fields = ("reason",)
    search_fields = ("email", "note")

    def get_queryset(self):
        qs = SuppressedEmail.objects.order_by("-created_at")
        if isinstance(self.request.user, ApplicationPrincipal):
            return qs.filter(source_application=self.request.user.application)
        return qs

    def perform_create(self, serializer):
        source_app = (
            self.request.user.application
            if isinstance(self.request.user, ApplicationPrincipal)
            else None
        )
        serializer.save(source_application=source_app)
