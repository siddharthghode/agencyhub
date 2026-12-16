"""Serializers for WordPress site connections and REST API content."""

from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

from .models import WordPressConnectionStatus, WordPressSite
from .services.authentication import encrypt_application_password
from .services.connection import validate_wordpress_url


class WordPressSiteSerializer(serializers.ModelSerializer):
    """Serializer for WordPressSite metadata; never exposes stored credentials."""

    website_domain = serializers.CharField(source="website.domain", read_only=True)
    website_name = serializers.CharField(source="website.name", read_only=True)
    application_password = serializers.CharField(
        write_only=True,
        required=False,
        allow_blank=False,
        style={"input_type": "password"},
    )
    has_credentials = serializers.SerializerMethodField()

    class Meta:
        model = WordPressSite
        fields = (
            "id",
            "website",
            "website_domain",
            "website_name",
            "site_url",
            "username",
            "application_password",
            "has_credentials",
            "connection_status",
            "site_title",
            "site_description",
            "wordpress_version",
            "last_verified_at",
            "last_error",
            "created_at",
            "updated_at",
        )
        read_only_fields = (
            "id",
            "website_domain",
            "website_name",
            "has_credentials",
            "connection_status",
            "site_title",
            "site_description",
            "wordpress_version",
            "last_verified_at",
            "last_error",
            "created_at",
            "updated_at",
        )

    def get_has_credentials(self, obj: WordPressSite) -> bool:
        return bool(obj.encrypted_application_password)

    def validate_site_url(self, value: str) -> str:
        try:
            return validate_wordpress_url(value)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(exc.messages) from exc

    def validate_username(self, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("WordPress username is required.")
        return cleaned

    def validate(self, attrs: dict) -> dict:
        if self.instance is None and not attrs.get("application_password"):
            raise serializers.ValidationError(
                {"application_password": "WordPress Application Password is required."}
            )
        return attrs

    def create(self, validated_data: dict) -> WordPressSite:
        raw_password = validated_data.pop("application_password")
        validated_data["encrypted_application_password"] = encrypt_application_password(
            raw_password
        )
        validated_data["connection_status"] = WordPressConnectionStatus.PENDING
        validated_data["created_by"] = self.context["request"].user
        return super().create(validated_data)

    def update(self, instance: WordPressSite, validated_data: dict) -> WordPressSite:
        raw_password = validated_data.pop("application_password", None)
        if raw_password:
            instance.encrypted_application_password = encrypt_application_password(raw_password)
            instance.connection_status = WordPressConnectionStatus.PENDING
            instance.last_error = ""
        for attr, val in validated_data.items():
            setattr(instance, attr, val)
        instance.save()
        return instance


class WordPressPostWriteSerializer(serializers.Serializer):
    """Validates payloads for creating or updating WordPress posts."""

    STATUS_CHOICES = ("draft", "publish", "pending", "private")

    title = serializers.CharField(max_length=500, required=False)
    content = serializers.CharField(required=False, allow_blank=True)
    excerpt = serializers.CharField(required=False, allow_blank=True)
    status = serializers.ChoiceField(choices=STATUS_CHOICES, required=False, default="draft")
    categories = serializers.ListField(
        child=serializers.IntegerField(min_value=1),
        required=False,
    )

    def validate(self, attrs: dict) -> dict:
        if self.context.get("is_create") and not attrs.get("title", "").strip():
            raise serializers.ValidationError({"title": "Post title is required."})
        return attrs


class WordPressPostSerializer(serializers.Serializer):
    """OpenAPI schema serializer for a WordPress post."""

    id = serializers.IntegerField()
    title = serializers.CharField()
    slug = serializers.CharField()
    status = serializers.CharField()
    link = serializers.CharField(allow_blank=True)
    excerpt = serializers.CharField(allow_blank=True)
    content = serializers.CharField(allow_blank=True)
    categories = serializers.ListField(child=serializers.IntegerField())
    author = serializers.IntegerField(allow_null=True)
    date = serializers.CharField(allow_null=True)
    modified = serializers.CharField(allow_null=True)


class WordPressPostListSerializer(serializers.Serializer):
    """OpenAPI schema serializer for paginated WordPress posts."""

    count = serializers.IntegerField()
    total_pages = serializers.IntegerField()
    page = serializers.IntegerField()
    per_page = serializers.IntegerField()
    results = WordPressPostSerializer(many=True)


class WordPressPageSerializer(serializers.Serializer):
    """OpenAPI schema serializer for a WordPress page."""

    id = serializers.IntegerField()
    title = serializers.CharField()
    slug = serializers.CharField()
    status = serializers.CharField()
    link = serializers.CharField(allow_blank=True)
    modified = serializers.CharField(allow_null=True)


class WordPressPageListSerializer(serializers.Serializer):
    """OpenAPI schema serializer for WordPress pages list."""

    count = serializers.IntegerField()
    results = WordPressPageSerializer(many=True)


class WordPressCategorySerializer(serializers.Serializer):
    """OpenAPI schema serializer for a WordPress category."""

    id = serializers.IntegerField()
    name = serializers.CharField()
    slug = serializers.CharField()
    count = serializers.IntegerField()


class WordPressCategoryListSerializer(serializers.Serializer):
    """OpenAPI schema serializer for WordPress categories list."""

    results = WordPressCategorySerializer(many=True)
