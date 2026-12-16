"""Website domain model."""

import uuid

from django.db import models

from apps.clients.models import Client
from common.utils import normalize_domain_name, validate_domain_name


class WebsiteType(models.TextChoices):
    CORPORATE = "CORPORATE", "Corporate"
    ECOMMERCE = "ECOMMERCE", "E-Commerce"
    BLOG = "BLOG", "Blog"
    PORTFOLIO = "PORTFOLIO", "Portfolio"
    LANDING_PAGE = "LANDING_PAGE", "Landing Page"


class CMSType(models.TextChoices):
    WORDPRESS = "WORDPRESS", "WordPress"
    SHOPIFY = "SHOPIFY", "Shopify"
    REACT = "REACT", "React"
    CUSTOM = "CUSTOM", "Custom"


class DeploymentStatus(models.TextChoices):
    ACTIVE = "ACTIVE", "Active"
    MAINTENANCE = "MAINTENANCE", "Maintenance"
    INACTIVE = "INACTIVE", "Inactive"
    DEPLOYING = "DEPLOYING", "Deploying"
    FAILED = "FAILED", "Failed"


class Website(models.Model):
    """Client website and hosting metadata."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    client = models.ForeignKey(
        Client,
        on_delete=models.PROTECT,
        related_name="websites",
    )
    name = models.CharField(max_length=255)
    domain = models.CharField(
        max_length=253,
        unique=True,
        db_index=True,
        validators=[validate_domain_name],
    )
    website_type = models.CharField(
        max_length=20,
        choices=WebsiteType.choices,
        default=WebsiteType.CORPORATE,
        db_index=True,
    )
    cms_type = models.CharField(
        max_length=20,
        choices=CMSType.choices,
        default=CMSType.WORDPRESS,
        db_index=True,
    )
    hosting_provider = models.CharField(max_length=120, blank=True)
    server_ip = models.GenericIPAddressField(null=True, blank=True)
    deployment_status = models.CharField(
        max_length=20,
        choices=DeploymentStatus.choices,
        default=DeploymentStatus.ACTIVE,
        db_index=True,
    )
    ssl_enabled = models.BooleanField(default=True)
    ssl_expiry_date = models.DateField(null=True, blank=True, db_index=True)
    domain_expiry_date = models.DateField(null=True, blank=True, db_index=True)
    repository_url = models.URLField(max_length=500, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["name"]
        indexes = [
            models.Index(fields=["client", "deployment_status"]),
            models.Index(fields=["cms_type", "deployment_status"]),
        ]

    def save(self, *args, **kwargs) -> None:
        if self.domain:
            self.domain = normalize_domain_name(self.domain)
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f"{self.name} ({self.domain})"
