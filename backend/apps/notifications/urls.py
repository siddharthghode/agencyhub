"""URL routes for events, notifications, suppressions, and unsubscribes."""

from django.urls import path

from .views import (
    EventDetailView,
    EventListCreateView,
    NotificationDetailView,
    NotificationListView,
    SuppressionListCreateView,
    UnsubscribeView,
)

event_urlpatterns = [
    path("", EventListCreateView.as_view(), name="event-list-create"),
    path("<int:pk>/", EventDetailView.as_view(), name="event-detail"),
]

notification_urlpatterns = [
    path("", NotificationListView.as_view(), name="notification-list"),
    path("<int:pk>/", NotificationDetailView.as_view(), name="notification-detail"),
]

suppression_urlpatterns = [
    path("", SuppressionListCreateView.as_view(), name="suppression-list-create"),
]

__all__ = [
    "event_urlpatterns",
    "notification_urlpatterns",
    "suppression_urlpatterns",
    "UnsubscribeView",
]
