from django.apps import AppConfig


class WordpressConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.wordpress"
    verbose_name = "WordPress CMS Integration"
