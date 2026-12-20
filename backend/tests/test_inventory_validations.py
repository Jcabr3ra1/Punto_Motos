"""Reglas del inventario contra datos ilógicos: topes de cantidad y motivos."""

from django.test import TestCase, override_settings

from apps.catalog.models import Category
from apps.inventory.models import InventoryMovement, MovementKind

from .helpers import APP_TOKEN
from .test_catalog_models import make_product
from .test_inventory_views import JSON, InventoryApiMixin

QUANTITY_MESSAGE = "La cantidad no puede ser mayor que 10.000."
REASON_MESSAGE = "Explica un poco más: escribe al menos 3 caracteres, con letras."


@override_settings(PUNTO_MOTO_TOKEN=APP_TOKEN)
class AdjustmentRulesTests(InventoryApiMixin, TestCase):
    def adjust(self, quantity=1, reason="Se dañó"):
        return self.client.post(
            "/api/v1/inventory/adjustments",
            {"product": self.product.pk, "quantity": quantity, "reason": reason}, content_type=JSON,
        )

    def test_limit_applies_to_adding_and_removing(self):
        for quantity in [10_001, -10_001]:
            with self.subTest(quantity=quantity):
                self.assertEqual(self.adjust(quantity).json()["fields"]["quantity"], [QUANTITY_MESSAGE])
        self.assertEqual(self.adjust(10_000).status_code, 201)
        self.assertEqual(self.adjust(-10_000).status_code, 201)

    def test_zero_keeps_its_message(self):
        self.assertEqual(self.adjust(0).json()["fields"]["quantity"], ["La cantidad no puede ser cero."])

    def test_needs_a_real_reason(self):
        self.assertEqual(self.adjust(reason="ab").json()["fields"]["reason"], [REASON_MESSAGE])
        self.assertEqual(self.adjust(reason="Conteo").status_code, 201)


@override_settings(PUNTO_MOTO_TOKEN=APP_TOKEN)
class WorkshopUseRulesTests(InventoryApiMixin, TestCase):
    def setUp(self):
        super().setUp()
        self.grease = make_product(code="LUB-UNI-GRA", name="Grasa de rodamientos", is_workshop_supply=True)
        InventoryMovement.objects.record(self.grease, MovementKind.INITIAL_COUNT, 5, self.owner)

    def use(self, **data):
        return self.client.post(
            "/api/v1/inventory/workshop-use", {"product": self.grease.pk, "quantity": 1, **data}, content_type=JSON,
        )

    def test_quantity_limit(self):
        self.assertEqual(self.use(quantity=10_001).json()["fields"]["quantity"], [QUANTITY_MESSAGE])

    def test_reason_is_optional_but_must_make_sense(self):
        self.assertEqual(self.use(reason="").status_code, 201)
        self.assertEqual(self.use(reason="!!").json()["fields"]["reason"], [REASON_MESSAGE])
        self.assertEqual(self.use(reason="Envase abierto").status_code, 201)


@override_settings(PUNTO_MOTO_TOKEN=APP_TOKEN)
class InitialCountRulesTests(InventoryApiMixin, TestCase):
    def item(self, **extra):
        payload = {
            "name": "Bujía NGK C7HSA", "category": Category.objects.create(name="Eléctrico", abbreviation="ELE").pk,
            "cost_price": 6000, "sale_price": 9000, "quantity": 12, **extra,
        }
        return self.client.post("/api/v1/inventory/initial-count/items", payload, content_type=JSON)

    def test_quantity_limit(self):
        self.assertEqual(self.item(quantity=10_001).json()["fields"]["quantity"], [QUANTITY_MESSAGE])

    def test_product_rules_apply(self):
        fields = self.item(name="12345", sale_price=50_000_001).json()["fields"]

        self.assertEqual(set(fields), {"name", "sale_price"})
