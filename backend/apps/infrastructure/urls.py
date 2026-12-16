from rest_framework.routers import DefaultRouter

from .views import ServerViewSet, ServiceViewSet

servers_router = DefaultRouter()
servers_router.register(r"", ServerViewSet, basename="server")

services_router = DefaultRouter()
services_router.register(r"", ServiceViewSet, basename="service")
