"""URL routes for Application registration and inspection."""

from django.urls import path

from .views import ApplicationDetailView, ApplicationListView, ApplicationRegisterView

urlpatterns = [
    path("register/", ApplicationRegisterView.as_view(), name="application-register"),
    path("", ApplicationListView.as_view(), name="application-list"),
    path("<int:pk>/", ApplicationDetailView.as_view(), name="application-detail"),
]
