"""Serializers and filters for Website management."""

from django.utils import timezone
from django_filters import rest_framework as filters
from rest_framework import serializers

from common.utils import normalize_domain_name, validate_domain_name

from .models import Website


class WebsiteFilter(filters.FilterSet):
    """FilterSet supporting expiry tracking and categorical attributes."""

    ssl_expiring_before = filters.DateFilter(field_name="ssl_expiry_date", lookup_expr="lte")
    domain_expiring_before = filters.DateFilter(field_name="domain_expiry_date", lookup_expr="lte")

    class Meta:
        model = Website
        fields = (
            "client",
            "website_type",
            "cms_type",
            "deployment_status",
            "ssl_enabled",
            "ssl_expiring_before",
            "domain_expiring_before",
        )


class WebsiteSerializer(serializers.ModelSerializer):
    """Serializer for Website CRUD with domain normalization and expiry tracking."""

    client_name = serializers.CharField(source="client.company_name", read_only=True)
    ssl_days_remaining = serializers.SerializerMethodField()
    domain_days_remaining = serializers.SerializerMethodField()

    class Meta:
        model = Website
        fields = (
            "id",
            "client",
            "client_name",
            "name",
            "domain",
            "website_type",
            "cms_type",
            "hosting_provider",
            "server_ip",
            "deployment_status",
            "ssl_enabled",
            "ssl_expiry_date",
            "ssl_days_remaining",
            "domain_expiry_date",
            "domain_days_remaining",
            "repository_url",
            "created_at",
            "updated_at",
        )
        read_only_fields = (
            "id",
            "client_name",
            "ssl_days_remaining",
            "domain_days_remaining",
            "created_at",
            "updated_at",
        )

    def validate_domain(self, value: str) -> str:
        normalized = normalize_domain_name(value)
        validate_domain_name(normalized)
        qs = Website.objects.filter(domain__iexact=normalized)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError("A website with this domain already exists.")
        return normalized

    def validate(self, attrs: dict) -> dict:
        ssl_enabled = attrs.get("ssl_enabled", self.instance.ssl_enabled if self.instance else True)
        ssl_expiry = attrs.get(
            "ssl_expiry_date", self.instance.ssl_expiry_date if self.instance else None
        )
        if not ssl_enabled and ssl_expiry is not None:
            raise serializers.ValidationError(
                {"ssl_expiry_date": "SSL expiry date cannot be set when SSL is disabled."}
            )
        return attrs

    def get_ssl_days_remaining(self, obj: Website) -> int | None:
        if not obj.ssl_expiry_date:
            return None
        return (obj.ssl_expiry_date - timezone.now().date()).days

    def get_domain_days_remaining(self, obj: Website) -> int | None:
        if not obj.domain_expiry_date:
            return None
        return (obj.domain_expiry_date - timezone.now().date()).days
