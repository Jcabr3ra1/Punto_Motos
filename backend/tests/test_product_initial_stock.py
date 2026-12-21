"""Crear un producto con las unidades que hay hoy (initial_stock), sin pasar por un ajuste."""

from django.test import TestCase, override_settings

from apps.catalog.models import Product
from apps.inventory.models import InventoryBalance, InventoryMovement, MovementKind

from .helpers import APP_TOKEN
from .test_catalog_views import JSON, CatalogApiMixin

EDIT_MESSAGE = "La existencia cambia con un ajuste o una compra, no editando el producto."


@override_settings(PUNTO_MOTO_TOKEN=APP_TOKEN)
class ProductInitialStockTests(CatalogApiMixin, TestCase):
    def create(self, **extra):
        data = {"name": "Pastillas de freno", "category": self.brakes.pk, "cost_price": 18000, "sale_price": 25000}
        data.update(extra)
        return self.client.post("/api/v1/products", data, content_type=JSON)

    def test_creates_the_product_with_its_units(self):
        response = self.create(initial_stock=7)

        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()["stock"], 7)
        self.assertNotIn("initial_stock", response.json())
        movement = InventoryMovement.objects.get(product_id=response.json()["id"])
        # Es la existencia con la que arranca, no un ajuste: no aparece entre las correcciones.
        self.assertEqual(movement.kind, MovementKind.INITIAL_COUNT)
        self.assertEqual((movement.quantity, movement.balance_after, movement.unit_cost), (7, 7, 18000))
        self.assertEqual(movement.created_by, self.owner)

    def test_without_units_works_as_before(self):
        for extra in [{}, {"initial_stock": 0}]:
            with self.subTest(extra=extra):
                Product.objects.all().delete()
                response = self.create(**extra)

                self.assertEqual(response.status_code, 201)
                self.assertEqual(response.json()["stock"], 0)
                self.assertFalse(InventoryMovement.objects.exists())

    def test_rejects_negative_or_too_many_units(self):
        for value in [-1, 10001, "diez"]:
            with self.subTest(value=value):
                response = self.create(initial_stock=value)

                self.assertEqual(response.status_code, 400)
                self.assertIn("initial_stock", response.json()["fields"])
        self.assertFalse(Product.objects.exists())

    def test_invalid_product_does_not_leave_units(self):
        response = self.create(initial_stock=5, sale_price=0)

        self.assertEqual(response.status_code, 400)
        self.assertFalse(Product.objects.exists())
        self.assertFalse(InventoryMovement.objects.exists())

    def test_editing_cannot_change_the_units(self):
        product_id = self.create(initial_stock=4).json()["id"]

        # Una edición que envíe initial_stock se rechaza y las unidades no cambian.
        data = {"name": "Pastillas de freno", "category": self.brakes.pk, "cost_price": 18000,
                "sale_price": 25000, "initial_stock": 10}
        response = self.client.patch(f"/api/v1/products/{product_id}", data, content_type=JSON)

        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()["fields"]["initial_stock"], [EDIT_MESSAGE])
        self.assertEqual(InventoryBalance.objects.get(product_id=product_id).quantity, 4)

    def test_product_with_units_is_deactivated_not_deleted(self):
        # Decisión del dueño: las unidades cargadas quedan registradas, así el producto nunca se haya vendido.
        product_id = self.create(initial_stock=2).json()["id"]

        response = self.client.delete(f"/api/v1/products/{product_id}")
        self.assertEqual(response.status_code, 409)
        self.assertEqual(response.json()["code"], "product_has_history")

        response = self.client.patch(f"/api/v1/products/{product_id}", {"is_active": False}, content_type=JSON)
        self.assertEqual(response.status_code, 200)
        self.assertFalse(Product.objects.get(pk=product_id).is_active)

    def test_initial_count_still_uses_quantity(self):
        # La pantalla del inventario inicial sigue enviando quantity y crea el mismo movimiento.
        response = self.client.post("/api/v1/inventory/initial-count/items", {
            "name": "Bandas de freno", "category": self.brakes.pk, "cost_price": 9000, "sale_price": 14000, "quantity": 3,
        }, content_type=JSON)

        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()["stock"], 3)
        self.assertEqual(InventoryMovement.objects.get().kind, MovementKind.INITIAL_COUNT)
