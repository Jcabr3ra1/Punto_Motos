"""Reglas de compras y proveedores: nombres, NIT, topes, fecha de pago y reintentos del abono."""

import uuid
from datetime import timedelta

from django.test import TestCase, override_settings
from django.utils import timezone

from apps.cash.models import CashSession
from apps.purchases.models import Supplier, SupplierPayment

from .helpers import APP_TOKEN
from .test_purchases_views import PurchaseApiMixin

OLD_DATE_MESSAGE = "La fecha de pago no puede ser de hace más de un año."


@override_settings(PUNTO_MOTO_TOKEN=APP_TOKEN)
class SupplierRulesTests(PurchaseApiMixin, TestCase):
    def test_name_tax_id_and_phone(self):
        response = self.post("/api/v1/suppliers", {"name": "12345", "tax_id": "1234", "phone": "300 1"})

        self.assertEqual(set(response.json()["fields"]), {"name", "tax_id", "phone"})
        response = self.post("/api/v1/suppliers", {
            "name": "Motorepuestos Sur S.A.S.", "tax_id": "900.123.456-7", "phone": "(604) 123-4567",
        })
        self.assertEqual(response.status_code, 201, response.json())

    def test_same_tax_id_is_rejected_whatever_its_format(self):
        Supplier.objects.create(name="Lubricantes Óptimos", tax_id="900.123.456-7")

        response = self.post("/api/v1/suppliers", {"name": "Otro", "tax_id": "9001234567"})

        self.assertEqual(
            response.json()["fields"]["tax_id"], ["Ya existe un proveedor con ese NIT: Lubricantes Óptimos."],
        )

    def test_supplier_keeps_its_own_tax_id(self):
        supplier = Supplier.objects.create(name="Lubricantes Óptimos", tax_id="900123456")

        response = self.patch(f"/api/v1/suppliers/{supplier.pk}", {"tax_id": "900.123.456", "notes": "Paga a 30 días"})

        self.assertEqual(response.status_code, 200, response.json())

    def test_empty_tax_id_can_repeat(self):
        Supplier.objects.create(name="Sin NIT")

        self.assertEqual(self.post("/api/v1/suppliers", {"name": "Otro sin NIT", "tax_id": ""}).status_code, 201)


@override_settings(PUNTO_MOTO_TOKEN=APP_TOKEN)
class PurchaseLimitsTests(PurchaseApiMixin, TestCase):
    def test_item_limits(self):
        response = self.post("/api/v1/purchases", {
            "supplier": self.supplier.pk,
            "items": [{"product": self.product.pk, "quantity": 10_001, "unit_cost": 50_000_001}],
        })

        line = response.json()["fields"]["items"]["0"]
        self.assertEqual(line["quantity"], ["La cantidad no puede ser mayor que 10.000."])
        self.assertEqual(line["unit_cost"], ["El valor por unidad no puede ser mayor que $50.000.000."])

    def test_initial_payment_rules(self):
        purchase = self.post("/api/v1/purchases", {
            "supplier": self.supplier.pk, "items": [{"product": self.product.pk, "quantity": 1, "unit_cost": 1000}],
        }).json()
        old = timezone.localdate() - timedelta(days=366)

        response = self.post(f"/api/v1/purchases/{purchase['id']}/receive", {
            "payment": {"amount": 50_000_001, "method": "transfer", "paid_on": str(old)},
        })

        payment = response.json()["fields"]["payment"]
        self.assertEqual(payment["amount"], ["El valor no puede ser mayor que $50.000.000."])
        self.assertEqual(payment["paid_on"], [OLD_DATE_MESSAGE])


@override_settings(PUNTO_MOTO_TOKEN=APP_TOKEN)
class SupplierPaymentRulesTests(PurchaseApiMixin, TestCase):
    def setUp(self):
        super().setUp()
        self.received(3)  # Se deben $30.000.

    def pay(self, **data):
        return self.post("/api/v1/supplier-payments", {"supplier": self.supplier.pk, "amount": 1000, "method": "transfer", **data})

    def test_date_floor(self):
        today = timezone.localdate()

        self.assertEqual(self.pay(paid_on=str(today - timedelta(days=366))).json()["fields"]["paid_on"], [OLD_DATE_MESSAGE])
        self.assertEqual(self.pay(paid_on=str(today - timedelta(days=365))).status_code, 201)

    def test_amount_limit(self):
        self.assertEqual(
            self.pay(amount=50_000_001).json()["fields"]["amount"], ["El valor no puede ser mayor que $50.000.000."],
        )

    def test_retry_with_the_same_key_does_not_repeat(self):
        key = str(uuid.uuid4())

        first = self.pay(idempotency_key=key, method="cash", amount=1000)
        again = self.pay(idempotency_key=key, method="cash", amount=1000)

        self.assertEqual((first.status_code, again.status_code), (201, 200))
        self.assertEqual(first.json()["id"], again.json()["id"])
        self.assertEqual(SupplierPayment.objects.count(), 1)
        self.assertEqual(self.client.get(f"/api/v1/suppliers/{self.supplier.pk}").json()["balance_due"], 29000)
        self.assertEqual(CashSession.objects.current().movements.count(), 1)

    def test_without_key_each_payment_records(self):
        self.pay()
        self.pay()

        self.assertEqual(SupplierPayment.objects.count(), 2)
