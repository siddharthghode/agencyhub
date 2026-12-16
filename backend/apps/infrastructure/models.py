"""Server and Service infrastructure metadata models."""

import uuid
from decimal import Decimal

from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models


class ServerEnvironment(models.TextChoices):
    DEVELOPMENT = "DEVELOPMENT", "Development"
    STAGING = "STAGING", "Staging"
    PRODUCTION = "PRODUCTION", "Production"


class ResourceStatus(models.TextChoices):
    RUNNING = "RUNNING", "Running"
    STOPPED = "STOPPED", "Stopped"
    DEGRADED = "DEGRADED", "Degraded"
    UNKNOWN = "UNKNOWN", "Unknown"


class ServiceType(models.TextChoices):
    WEB = "WEB", "Web Server"
    API = "API", "API"
    DATABASE = "DATABASE", "Database"
    CMS = "CMS", "CMS"
    MONITORING = "MONITORING", "Monitoring"
    CACHE = "CACHE", "Cache"
    OTHER = "OTHER", "Other"


class Server(models.Model):
    """Server infrastructure metadata (does not provision AWS resources)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=255, unique=True)
    provider = models.CharField(max_length=100, db_index=True)
    environment = models.CharField(
        max_length=20,
        choices=ServerEnvironment.choices,
        default=ServerEnvironment.PRODUCTION,
        db_index=True,
    )
    public_ip = models.GenericIPAddressField(null=True, blank=True)
    private_ip = models.GenericIPAddressField(null=True, blank=True)
    operating_system = models.CharField(max_length=120)
    instance_type = models.CharField(max_length=100, blank=True)
    region = models.CharField(max_length=100, blank=True, db_index=True)
    status = models.CharField(
        max_length=20,
        choices=ResourceStatus.choices,
        default=ResourceStatus.UNKNOWN,
        db_index=True,
    )
    cpu_cores = models.PositiveIntegerField(validators=[MinValueValidator(1)])
    memory_gb = models.DecimalField(
        max_digits=6,
        decimal_places=2,
        validators=[MinValueValidator(Decimal("0.25"))],
    )
    storage_gb = models.PositiveIntegerField(validators=[MinValueValidator(1)])
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["name"]
        indexes = [
            models.Index(fields=["environment", "status"]),
        ]

    def __str__(self) -> str:
        return f"{self.name} ({self.environment})"


class Service(models.Model):
    """Service or container running on a tracked server."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    server = models.ForeignKey(
        Server,
        on_delete=models.CASCADE,
        related_name="services",
    )
    name = models.CharField(max_length=255)
    service_type = models.CharField(
        max_length=20,
        choices=ServiceType.choices,
        default=ServiceType.OTHER,
        db_index=True,
    )
    port = models.PositiveIntegerField(validators=[MinValueValidator(1), MaxValueValidator(65535)])
    status = models.CharField(
        max_length=20,
        choices=ResourceStatus.choices,
        default=ResourceStatus.UNKNOWN,
        db_index=True,
    )
    container_name = models.CharField(max_length=255, blank=True)
    description = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["server__name", "name"]
        constraints = [
            models.UniqueConstraint(
                fields=["server", "name"],
                name="unique_service_name_per_server",
            )
        ]

    def __str__(self) -> str:
        return f"{self.name} on {self.server.name}"
