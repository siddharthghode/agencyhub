"""Serializers for application registration, listing, and suppression management."""

from rest_framework import serializers

from .models import Application, SuppressedEmail, generate_api_key_pair


class ApplicationRegisterSerializer(serializers.ModelSerializer):
    """Register a new client application and issue a one-time API key."""

    rate_limit_per_minute = serializers.IntegerField(min_value=1, max_value=10000, default=60)

    class Meta:
        model = Application
        fields = ("name", "description", "owner", "rate_limit_per_minute")

    def validate_name(self, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise serializers.ValidationError("Application name must be at least 2 characters.")
        return cleaned

    def validate_owner(self, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("Owner is required.")
        return cleaned

    def create(self, validated_data: dict) -> tuple[Application, str]:
        raw_key, key_prefix, key_hash = generate_api_key_pair()
        application = Application.objects.create(
            api_key_prefix=key_prefix,
            api_key_hash=key_hash,
            **validated_data,
        )
        return application, raw_key


class ApplicationRegisterResponseSerializer(serializers.Serializer):
    """Schema for one-time API key registration response."""

    id = serializers.IntegerField()
    name = serializers.CharField()
    description = serializers.CharField()
    owner = serializers.CharField()
    key_prefix = serializers.CharField()
    api_key = serializers.CharField()
    is_active = serializers.BooleanField()
    rate_limit_per_minute = serializers.IntegerField()
    created_at = serializers.DateTimeField()
    message = serializers.CharField()


class ApplicationSerializer(serializers.ModelSerializer):
    """Read-only serializer for registered applications (never exposes API keys or hashes)."""

    events_count = serializers.IntegerField(read_only=True, default=0)
    sent_count = serializers.IntegerField(read_only=True, default=0)
    failed_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = Application
        fields = (
            "id",
            "name",
            "description",
            "owner",
            "key_prefix",
            "is_active",
            "rate_limit_per_minute",
            "events_count",
            "sent_count",
            "failed_count",
            "created_at",
            "updated_at",
        )
        read_only_fields = fields

    key_prefix = serializers.CharField(source="api_key_prefix", read_only=True)


class SuppressedEmailSerializer(serializers.ModelSerializer):
    """Serializer for email suppression records."""

    class Meta:
        model = SuppressedEmail
        fields = ("id", "email", "reason", "note", "source_application", "created_at")
        read_only_fields = ("id", "source_application", "created_at")

    def validate_email(self, value: str) -> str:
        return value.strip().lower()
