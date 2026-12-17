"""Celery application configuration for CloudNotify."""

import os

from celery import Celery

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings.production")

app = Celery("cloudnotify")
app.config_from_object("django.conf:settings", namespace="CELERY")
app.autodiscover_tasks()
