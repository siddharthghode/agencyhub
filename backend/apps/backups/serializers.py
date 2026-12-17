"""Serializers for Backup metadata management."""

from rest_framework import serializers

from .models import Backup


class BackupSerializer(serializers.ModelSerializer):
    """Serializer for Backup metadata CRUD and timestamp validation."""

    related_website_domain = serializers.CharField(
        source="related_website.domain", read_only=True, default=None
    )
    related_server_name = serializers.CharField(
        source="related_server.name", read_only=True, default=None
    )

    class Meta:
        model = Backup
        fields = (
            "id",
            "name",
            "backup_type",
            "storage_provider",
            "storage_location",
            "file_size",
            "status",
            "related_website",
            "related_website_domain",
            "related_server",
            "related_server_name",
            "started_at",
            "completed_at",
            "created_at",
        )
        read_only_fields = (
            "id",
            "related_website_domain",
            "related_server_name",
            "created_at",
        )

    def validate(self, attrs: dict) -> dict:
        started_at = attrs.get(
            "started_at", self.instance.started_at if self.instance else None
        )
        completed_at = attrs.get(
            "completed_at", self.instance.completed_at if self.instance else None
        )
        if started_at and completed_at and completed_at < started_at:
            raise serializers.ValidationError(
                {"completed_at": "completed_at cannot be earlier than started_at."}
            )
        return attrs
