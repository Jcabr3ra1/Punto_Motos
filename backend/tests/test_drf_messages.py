"""Ningún mensaje de error de DRF debe llegar en inglés al frontend."""

from django.test import SimpleTestCase, TestCase, override_settings
from django.utils import translation
from rest_framework import serializers

from apps.accounts.models import User

from .helpers import APP_TOKEN
from .test_catalog_views import JSON, CatalogApiMixin

INTEGER_MESSAGE = "Introduzca un número entero válido."


@override_settings(PUNTO_MOTO_TOKEN=APP_TOKEN)
class DrfMessagesApiTests(CatalogApiMixin, TestCase):
    def post(self, url, data):
        return self.client.post(url, data, content_type=JSON)

    def test_money_field_that_is_not_an_integer(self):
        # sale_price es BigIntegerField en el modelo: antes decía «A valid biginteger is required.».
        for price in ["abc", "", 1000.5]:
            with self.subTest(price=price):
                response = self.post("/api/v1/products", {
                    "name": "Pastillas de freno", "category": self.brakes.id, "cost_price": 1000, "sale_price": price,
                })
                self.assertEqual(response.status_code, 400)
                self.assertEqual(response.json()["fields"]["sale_price"], [INTEGER_MESSAGE])

    def test_text_with_a_broken_character(self):
        response = self.client.generic(
            "POST", "/api/v1/catalog/categories", '{"name": "Frenos \\ud800", "abbreviation": "FRN"}', content_type=JSON,
        )

        self.assertEqual(response.status_code, 400)
        self.assertEqual(
            response.json()["fields"]["name"],
            ["El texto tiene un carácter dañado (U+D800). Bórralo y vuelve a escribirlo."],
        )


class DrfFieldMessagesAreTranslatedTests(SimpleTestCase):
    """Protege contra una actualización de DRF que agregue mensajes sin traducir."""

    def fields_in_use(self):
        users = User.objects.none()
        return [
            serializers.CharField(),
            serializers.IntegerField(),
            serializers.BigIntegerField(),
            serializers.DecimalField(max_digits=12, decimal_places=2),
            serializers.BooleanField(),
            serializers.ChoiceField(choices=["a"]),
            serializers.DateField(),
            serializers.DateTimeField(),
            serializers.UUIDField(),
            serializers.ListField(child=serializers.CharField()),
            serializers.PrimaryKeyRelatedField(queryset=users),
            serializers.ManyRelatedField(child_relation=serializers.PrimaryKeyRelatedField(queryset=users)),
            serializers.Serializer(),
            serializers.ListSerializer(child=serializers.CharField()),
        ]

    def test_every_error_message_has_a_spanish_version(self):
        for field in self.fields_in_use():
            for key, message in field.error_messages.items():
                with self.subTest(field=type(field).__name__, key=key):
                    with translation.override("en"):
                        english = str(message)
                    with translation.override("es-co"):
                        spanish = str(message)
                    self.assertNotEqual(spanish, english)
