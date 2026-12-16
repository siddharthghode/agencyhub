"""Factory Boy factories for AgencyHub test suite."""

import factory
from django.contrib.auth import get_user_model

from apps.accounts.models import UserRole
from apps.backups.models import Backup, BackupStatus, BackupType, StorageProvider
from apps.clients.models import Client, ClientStatus
from apps.infrastructure.models import (
    ResourceStatus,
    Server,
    ServerEnvironment,
    Service,
    ServiceType,
)
from apps.support.models import Ticket, TicketCategory, TicketPriority, TicketStatus
from apps.websites.models import CMSType, DeploymentStatus, Website, WebsiteType

User = get_user_model()


class UserFactory(factory.django.DjangoModelFactory):
    class Meta:
        model = User

    email = factory.Sequence(lambda n: f"user{n}@agencyhub.test")
    first_name = factory.Faker("first_name")
    last_name = factory.Faker("last_name")
    role = UserRole.SUPPORT
    is_active = True

    @classmethod
    def _create(cls, model_class, *args, **kwargs):
        password = kwargs.pop("password", "StrongTestPass123!")
        return model_class.objects.create_user(password=password, **kwargs)


class ClientFactory(factory.django.DjangoModelFactory):
    class Meta:
        model = Client

    company_name = factory.Sequence(lambda n: f"Acme Marketing {n}")
    contact_person = factory.Faker("name")
    email = factory.Sequence(lambda n: f"contact{n}@acme.test")
    phone = "+1-555-0100"
    industry = "Digital Marketing"
    status = ClientStatus.ACTIVE


class WebsiteFactory(factory.django.DjangoModelFactory):
    class Meta:
        model = Website

    client = factory.SubFactory(ClientFactory)
    name = factory.Sequence(lambda n: f"Brand Site {n}")
    domain = factory.Sequence(lambda n: f"site{n}.example.com")
    website_type = WebsiteType.CORPORATE
    cms_type = CMSType.WORDPRESS
    hosting_provider = "AWS"
    deployment_status = DeploymentStatus.ACTIVE
    ssl_enabled = True


class ServerFactory(factory.django.DjangoModelFactory):
    class Meta:
        model = Server

    name = factory.Sequence(lambda n: f"ec2-prod-{n}")
    provider = "AWS"
    environment = ServerEnvironment.PRODUCTION
    public_ip = "203.0.113.10"
    private_ip = "10.0.1.10"
    operating_system = "Ubuntu 24.04 LTS"
    instance_type = "t3.small"
    region = "us-east-1"
    status = ResourceStatus.RUNNING
    cpu_cores = 2
    memory_gb = 2.0
    storage_gb = 30


class ServiceFactory(factory.django.DjangoModelFactory):
    class Meta:
        model = Service

    server = factory.SubFactory(ServerFactory)
    name = factory.Sequence(lambda n: f"nginx-{n}")
    service_type = ServiceType.WEB
    port = 80
    status = ResourceStatus.RUNNING
    container_name = "agencyhub_nginx"


class TicketFactory(factory.django.DjangoModelFactory):
    class Meta:
        model = Ticket

    title = factory.Sequence(lambda n: f"Ticket Issue {n}")
    description = "Detailed description of the infrastructure or website issue."
    category = TicketCategory.WEBSITE
    priority = TicketPriority.MEDIUM
    status = TicketStatus.OPEN
    created_by = factory.SubFactory(UserFactory)


class BackupFactory(factory.django.DjangoModelFactory):
    class Meta:
        model = Backup

    name = factory.Sequence(lambda n: f"nightly-db-backup-{n}")
    backup_type = BackupType.DATABASE
    storage_provider = StorageProvider.AWS_S3
    storage_location = "s3://agencyhub-backups/postgres/2026-12-16/db.dump"
    file_size = 1048576
    status = BackupStatus.COMPLETED
