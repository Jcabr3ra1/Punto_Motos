"""«Guardar y recibir»: crear o editar una compra y recibirla en el mismo paso (receive: true)."""

import uuid

from django.test import TestCase, override_settings

from apps.accounts.models import Role
from apps.inventory.models import InventoryBalance, InventoryMovement, MovementKind
from apps.purchases.models import Purchase, PurchaseStatus, Supplier, SupplierPayment

from .helpers import APP_TOKEN, login_client, make_user
from .test_catalog_models import make_product
from .test_purchases_models import make_purchase
from .test_purchases_views import JSON, PurchaseApiMixin


def stock(product):
    return InventoryBalance.objects.filter(product=product).values_list("quantity", flat=True).first() or 0


@override_settings(PUNTO_MOTO_TOKEN=APP_TOKEN)
class SaveAndReceiveTests(PurchaseApiMixin, TestCase):
    def body(self, quantity=3, unit_cost=20000, **extra):
        data = {
            "supplier": self.supplier.pk, "document_number": "FV-2001",
            "items": [{"product": self.product.pk, "quantity": quantity, "unit_cost": unit_cost}],
            "receive": True,
        }
        data.update(extra)
        return data

    def test_creates_and_receives_in_one_step(self):
        response = self.post("/api/v1/purchases", self.body())

        self.assertEqual(response.status_code, 201)
        data = response.json()
        self.assertEqual((data["status"], data["total"], data["balance_due"]), ("received", 60000, 60000))
        # Igual que /receive: el costo pasa de 18.000 a 20.000 y la venta de 25.000 a 27.000.
        self.assertEqual([(c["old_price"], c["new_price"]) for c in data["price_changes"]], [(25000, 27000)])
        self.assertEqual(stock(self.product), 3)
        self.assertEqual(InventoryMovement.objects.get(product=self.product).kind, MovementKind.PURCHASE)

    def test_with_a_payment(self):
        response = self.post("/api/v1/purchases", self.body(payment={"amount": 25000, "method": "cash"}))

        self.assertEqual(response.status_code, 201)
        data = response.json()
        self.assertEqual((data["paid_amount"], data["balance_due"], data["payment_status"]), (25000, 35000, "partial"))
        self.assertEqual(SupplierPayment.objects.get().amount, 25000)

    def test_draft_without_receive_works_as_before(self):
        response = self.post("/api/v1/purchases", self.body(receive=False))

        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()["status"], "draft")
        self.assertNotIn("price_changes", response.json())
        self.assertEqual(stock(self.product), 0)

    def test_same_key_twice_does_not_receive_twice(self):
        # Mismo documento a propósito: el reintento no debe fallar por «documento repetido».
        body = self.body(idempotency_key=str(uuid.uuid4()))
        first = self.post("/api/v1/purchases", body)
        second = self.post("/api/v1/purchases", body)

        self.assertEqual((first.status_code, second.status_code), (201, 200))
        self.assertEqual(second.json()["id"], first.json()["id"])
        self.assertEqual(second.json()["price_changes"], [])
        self.assertEqual(Purchase.objects.count(), 1)
        self.assertEqual(stock(self.product), 3)

    def test_same_key_for_a_draft(self):
        body = self.body(receive=False, idempotency_key=str(uuid.uuid4()))
        first = self.post("/api/v1/purchases", body)
        second = self.post("/api/v1/purchases", body)

        self.assertEqual((first.status_code, second.status_code), (201, 200))
        self.assertEqual(Purchase.objects.count(), 1)

    def test_receive_needs_products(self):
        response = self.post("/api/v1/purchases", self.body(items=[]))

        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()["fields"]["items"], ["Agrega al menos un producto para recibir la compra."])
        self.assertFalse(Purchase.objects.exists())

    def test_payment_only_when_receiving(self):
        response = self.post("/api/v1/purchases", self.body(receive=False, payment={"amount": 1000, "method": "cash"}))

        self.assertEqual(response.status_code, 400)
        self.assertIn("payment", response.json()["fields"])
        self.assertFalse(Purchase.objects.exists())

    def test_failed_receive_leaves_nothing(self):
        # Un abono mayor que la compra hace fallar la recepción: no queda ni el borrador.
        response = self.post("/api/v1/purchases", self.body(payment={"amount": 70000, "method": "cash"}))

        self.assertEqual(response.status_code, 400)
        self.assertIn("amount", response.json()["fields"]["payment"])
        self.assertFalse(Purchase.objects.exists())
        self.assertFalse(SupplierPayment.objects.exists())
        self.assertEqual(stock(self.product), 0)

    def test_edit_and_receive_a_draft(self):
        draft = make_purchase(self.owner, supplier=self.supplier, items=[(self.product, 1, 20000)])

        response = self.patch(f"/api/v1/purchases/{draft.pk}", {
            "items": [{"product": self.product.pk, "quantity": 5, "unit_cost": 20000}], "receive": True,
        })

        self.assertEqual(response.status_code, 200)
        self.assertEqual((response.json()["status"], response.json()["total"]), ("received", 100000))
        self.assertIn("price_changes", response.json())
        self.assertEqual(stock(self.product), 5)

    def test_edit_and_receive_needs_products(self):
        draft = make_purchase(self.owner, supplier=self.supplier)

        response = self.patch(f"/api/v1/purchases/{draft.pk}", {"notes": "Llegó", "receive": True})

        self.assertEqual(response.status_code, 400)
        self.assertIn("items", response.json()["fields"])
        draft.refresh_from_db()
        self.assertEqual((draft.status, draft.notes), (PurchaseStatus.DRAFT, ""))

    def test_received_purchase_cannot_be_received_again(self):
        purchase = self.received(2)

        response = self.patch(f"/api/v1/purchases/{purchase.pk}", {"receive": True})

        self.assertEqual(response.status_code, 409)
        self.assertEqual(response.json()["code"], "purchase_received")
        self.assertEqual(stock(self.product), 2)


@override_settings(PUNTO_MOTO_TOKEN=APP_TOKEN)
class SaveAndReceiveWithClosedCashTests(TestCase):
    def setUp(self):
        self.owner = make_user("dueno", role=Role.OWNER)
        login_client(self.client, self.owner)
        self.supplier = Supplier.objects.create(name="Distribuidora Andina")
        self.product = make_product()

    def test_cash_payment_needs_the_cash_open_and_nothing_is_saved(self):
        response = self.client.post("/api/v1/purchases", {
            "supplier": self.supplier.pk, "items": [{"product": self.product.pk, "quantity": 2, "unit_cost": 1000}],
            "receive": True, "payment": {"amount": 1000, "method": "cash"},
        }, content_type=JSON)

        self.assertEqual(response.status_code, 409)
        self.assertEqual(response.json()["code"], "cash_session_closed")
        self.assertFalse(Purchase.objects.exists())
        self.assertEqual(stock(self.product), 0)

    def test_without_payment_the_cash_does_not_matter(self):
        response = self.client.post("/api/v1/purchases", {
            "supplier": self.supplier.pk, "items": [{"product": self.product.pk, "quantity": 2, "unit_cost": 1000}],
            "receive": True,
        }, content_type=JSON)

        self.assertEqual(response.status_code, 201)
        self.assertEqual(stock(self.product), 2)
