from django.apps import AppConfig


class CoreConfig(AppConfig):
    name = "apps.core"
    verbose_name = "Núcleo"

    def ready(self):
        from .drf_messages import translate_missing_drf_messages

        translate_missing_drf_messages()
