"""Reglas del catálogo contra datos ilógicos: nombres, precios y existencia mínima."""

from django.test import TestCase, override_settings

from apps.catalog.models import Product

from .helpers import APP_TOKEN
from .test_catalog_views import JSON, CatalogApiMixin

PRICE_MESSAGE = "El valor por unidad no puede ser mayor que $50.000.000."


@override_settings(PUNTO_MOTO_TOKEN=APP_TOKEN)
class CatalogNameRulesTests(CatalogApiMixin, TestCase):
    def post(self, url, data):
        return self.client.post(url, data, content_type=JSON)

    def test_category_needs_letters(self):
        for name in ["12345", "---", "@@@", "Frenos <b>", "zzzzz"]:
            with self.subTest(name=name):
                response = self.post("/api/v1/catalog/categories", {"name": name, "abbreviation": "XYZ"})
                self.assertIn("name", response.json()["fields"])
        self.assertEqual(self.post("/api/v1/catalog/categories", {"name": "Llantas", "abbreviation": "LLA"}).status_code, 201)

    def test_brand_and_moto_accept_only_numbers(self):
        self.assertEqual(self.post("/api/v1/catalog/brands", {"name": "3M"}).status_code, 201)
        self.assertEqual(self.post("/api/v1/catalog/motos", {"name": "1200", "abbreviation": "MIL"}).status_code, 201)
        for url, data in [
            ("/api/v1/catalog/brands", {"name": "---"}),
            ("/api/v1/catalog/motos", {"name": "xxxx", "abbreviation": "XXX"}),
        ]:
            with self.subTest(url=url):
                self.assertIn("name", self.post(url, data).json()["fields"])

    def test_rename_follows_the_rules(self):
        response = self.client.patch(f"/api/v1/catalog/motos/{self.pulsar.pk}", {"name": "@@@"}, content_type=JSON)

        self.assertIn("name", response.json()["fields"])


@override_settings(PUNTO_MOTO_TOKEN=APP_TOKEN)
class ProductRulesTests(CatalogApiMixin, TestCase):
    def data(self, **extra):
        return {"name": "Pastillas de freno", "category": self.brakes.pk, "cost_price": 18000, "sale_price": 25000, **extra}

    def post(self, **extra):
        return self.client.post("/api/v1/products", self.data(**extra), content_type=JSON)

    def test_name_rules(self):
        for name in ["12345", "Aceite <b>", "Freno 😀", "zzzzz"]:
            with self.subTest(name=name):
                self.assertIn("name", self.post(name=name).json()["fields"])
        response = self.post(name="Neumático 90/90-18")
        self.assertEqual(response.status_code, 201, response.json())

    def test_price_limits(self):
        response = self.post(cost_price=50_000_001, sale_price=50_000_001)

        fields = response.json()["fields"]
        self.assertEqual((fields["cost_price"], fields["sale_price"]), ([PRICE_MESSAGE], [PRICE_MESSAGE]))
        self.assertEqual(self.post(cost_price=50_000_000, sale_price=50_000_000).status_code, 201)

    def test_negative_cost_is_still_rejected(self):
        self.assertIn("cost_price", self.post(cost_price=-1).json()["fields"])

    def test_min_stock_limit(self):
        response = self.post(min_stock=10_001)

        self.assertEqual(response.json()["fields"]["min_stock"], ["La cantidad no puede ser mayor que 10.000."])

    def test_old_product_keeps_editing_other_fields(self):
        """Un nombre viejo que no cumple la regla no impide cambiar el precio."""
        old = self.product("FRE-OLD-001", "!!!!")

        response = self.client.patch(f"/api/v1/products/{old.pk}", {"sale_price": 16000}, content_type=JSON)

        self.assertEqual(response.status_code, 200, response.json())
        self.assertEqual(Product.objects.get(pk=old.pk).sale_price, 16000)
