from django.contrib import admin

from .models import Server, Service


@admin.register(Server)
class ServerAdmin(admin.ModelAdmin):
    list_display = (
        "name",
        "provider",
        "environment",
        "region",
        "status",
        "cpu_cores",
        "memory_gb",
    )
    list_filter = ("provider", "environment", "status", "region")
    search_fields = ("name", "public_ip", "private_ip", "operating_system")


@admin.register(Service)
class ServiceAdmin(admin.ModelAdmin):
    list_display = ("name", "server", "service_type", "port", "status", "container_name")
    list_filter = ("service_type", "status", "server")
    search_fields = ("name", "container_name", "server__name")
