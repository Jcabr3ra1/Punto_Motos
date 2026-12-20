"""Reglas de clientes, ventas, anulaciones y devoluciones contra datos ilógicos."""

import uuid

from apps.sales.models import Customer, Sale

from .helpers import login_client
from .test_sales_views import SalesApiTestCase

PHONE_MESSAGE = "Escribe un teléfono válido de 10 dígitos."
REASON_MESSAGE = "Explica un poco más: escribe al menos 3 caracteres, con letras."


class CustomerRulesTests(SalesApiTestCase):
    def test_name_needs_letters_and_valid_symbols(self):
        for name in ["12345", "@@@###", "Taller #1", "aaaaaa"]:
            with self.subTest(name=name):
                response = self.post("/api/v1/customers", {"name": name})
                self.assertEqual(response.status_code, 400)
                self.assertIn("name", response.json()["fields"])
        for name in ["Taller 2000", "Motos El Paisa S.A.S.", "Ana O'Neill"]:
            with self.subTest(name=name):
                self.assertEqual(self.post("/api/v1/customers", {"name": name}).status_code, 201)

    def test_phone_has_ten_digits(self):
        response = self.post("/api/v1/customers", {"name": "Ana", "phone": "300 1"})
        self.assertEqual(response.json()["fields"]["phone"], [PHONE_MESSAGE])

        response = self.post("/api/v1/customers", {"name": "Ana", "phone": "(604) 123-4567"})
        self.assertEqual((response.status_code, response.json()["phone"]), (201, "(604) 123-4567"))
        self.assertEqual(self.post("/api/v1/customers", {"name": "Luis", "phone": ""}).status_code, 201)

    def test_old_customer_can_change_only_other_fields(self):
        """Un registro viejo con un teléfono corto se puede editar sin tocar el teléfono."""
        old = Customer.objects.create(name="Pedro", phone="300 1")

        response = self.client.patch(f"/api/v1/customers/{old.pk}", {"notes": "Cliente fiel"}, content_type="application/json")

        self.assertEqual(response.status_code, 200)

    def test_new_customer_in_the_sale_follows_the_same_rules(self):
        response = self.post("/api/v1/sales", self.sale_data(customer=None, new_customer={"name": "12345", "phone": "1"}))

        self.assertEqual(response.status_code, 400)
        self.assertEqual(set(response.json()["fields"]["new_customer"]), {"name", "phone"})
        self.assertEqual(Sale.objects.count(), 0)


class SaleLimitsTests(SalesApiTestCase):
    def test_quantity_limit(self):
        response = self.post("/api/v1/sales", self.sale_data(quantity=10_001))

        self.assertEqual(
            response.json()["fields"]["items"]["0"]["quantity"], ["La cantidad no puede ser mayor que 10.000."],
        )

    def test_unit_price_limit(self):
        login_client(self.client, self.owner)
        data = self.sale_data(quantity=1, payments=[{"method": "transfer", "amount": 50_000_001}])
        data["items"][0]["unit_price"] = 50_000_001

        response = self.post("/api/v1/sales", data)

        self.assertEqual(
            response.json()["fields"]["items"]["0"]["unit_price"], ["El valor por unidad no puede ser mayor que $50.000.000."],
        )

    def test_payment_limit(self):
        response = self.post("/api/v1/sales", self.sale_data(payments=[{"method": "cash", "amount": 50_000_001}]))

        self.assertEqual(response.json()["fields"]["payments"]["0"]["amount"], ["El valor no puede ser mayor que $50.000.000."])


class VoidAndReturnReasonTests(SalesApiTestCase):
    def setUp(self):
        super().setUp()
        self.sale = self.post("/api/v1/sales", self.sale_data(quantity=1)).json()
        login_client(self.client, self.owner)

    def test_void_needs_a_real_reason(self):
        url = f"/api/v1/sales/{self.sale['id']}/void"

        self.assertEqual(self.post(url, {"reason": "ab"}).json()["fields"]["reason"], [REASON_MESSAGE])
        self.assertEqual(self.post(url, {"reason": "Error"}).status_code, 200)

    def test_return_needs_a_real_reason(self):
        data = {
            "idempotency_key": str(uuid.uuid4()), "cause": "other",
            "items": [{"sale_item": self.sale["items"][0]["id"], "quantity": 1, "condition": "resellable"}],
            "refunds": [{"method": "cash", "amount": 25000}],
        }
        url = f"/api/v1/sales/{self.sale['id']}/returns"

        self.assertEqual(self.post(url, {**data, "reason": "!!!"}).json()["fields"]["reason"], [REASON_MESSAGE])
        self.assertEqual(self.post(url, {**data, "reason": "No le sirvió"}).status_code, 201)

