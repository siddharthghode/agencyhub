"""Serializers for Client management."""

from rest_framework import serializers

from .models import Client


class ClientSerializer(serializers.ModelSerializer):
    """Full Client serializer with validation."""

    websites_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = Client
        fields = (
            "id",
            "company_name",
            "contact_person",
            "email",
            "phone",
            "address",
            "industry",
            "status",
            "notes",
            "websites_count",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("id", "websites_count", "created_at", "updated_at")

    def validate_email(self, value: str) -> str:
        return value.strip().lower()

    def validate_company_name(self, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise serializers.ValidationError("Company name must be at least 2 characters.")
        return cleaned
