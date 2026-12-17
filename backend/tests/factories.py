"""Factory Boy factories for CloudNotify test suite."""

import factory
from django.contrib.auth import get_user_model

from apps.accounts.models import UserRole
from apps.applications.models import Application, generate_api_key_pair
from apps.notifications.models import Event, Notification

User = get_user_model()


class UserFactory(factory.django.DjangoModelFactory):
    class Meta:
        model = User

    email = factory.Sequence(lambda n: f"user{n}@cloudnotify.test")
    first_name = factory.Faker("first_name")
    last_name = factory.Faker("last_name")
    role = UserRole.SUPPORT
    is_active = True

    @classmethod
    def _create(cls, model_class, *args, **kwargs):
        password = kwargs.pop("password", "StrongTestPass123!")
        return model_class.objects.create_user(password=password, **kwargs)


def create_application_with_key(
    *,
    name: str = "OrdersService",
    owner: str = "orders-team@example.com",
    description: str = "Order notifications",
    is_active: bool = True,
    rate_limit_per_minute: int = 60,
) -> tuple[Application, str]:
    """Create an Application with a real hashed API key and return (app, raw_key)."""
    raw_key, key_prefix, key_hash = generate_api_key_pair()
    app = Application.objects.create(
        name=name,
        owner=owner,
        description=description,
        api_key_prefix=key_prefix,
        api_key_hash=key_hash,
        is_active=is_active,
        rate_limit_per_minute=rate_limit_per_minute,
    )
    return app, raw_key


class EventFactory(factory.django.DjangoModelFactory):
    class Meta:
        model = Event

    event_type = "ORDER_SHIPPED"
    recipient_email = factory.Sequence(lambda n: f"recipient{n}@example.com")
    subject = "Your order has shipped"
    message = "Your order is on its way."


class NotificationFactory(factory.django.DjangoModelFactory):
    class Meta:
        model = Notification

    event = factory.SubFactory(EventFactory)
    application = factory.LazyAttribute(lambda obj: obj.event.application)
    recipient_email = factory.LazyAttribute(lambda obj: obj.event.recipient_email)
