"""Serializers for Server and Service metadata."""

from rest_framework import serializers

from .models import Server, Service


class ServiceSerializer(serializers.ModelSerializer):
    """Serializer for Service metadata attached to a Server."""

    server_name = serializers.CharField(source="server.name", read_only=True)

    class Meta:
        model = Service
        fields = (
            "id",
            "server",
            "server_name",
            "name",
            "service_type",
            "port",
            "status",
            "container_name",
            "description",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("id", "server_name", "created_at", "updated_at")


class ServerSerializer(serializers.ModelSerializer):
    """Serializer for Server metadata with nested read-only services summary."""

    services = ServiceSerializer(many=True, read_only=True)
    services_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = Server
        fields = (
            "id",
            "name",
            "provider",
            "environment",
            "public_ip",
            "private_ip",
            "operating_system",
            "instance_type",
            "region",
            "status",
            "cpu_cores",
            "memory_gb",
            "storage_gb",
            "services_count",
            "services",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("id", "services_count", "services", "created_at", "updated_at")
