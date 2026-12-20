"""Reglas de taller, consignación, usuarios, datos del negocio y rangos de fechas."""

import uuid

from django.test import TestCase, override_settings

from apps.accounts.models import Role
from apps.cash.models import CashSession
from apps.consignments.models import Consignee, ConsigneePayment

from .helpers import APP_TOKEN, login_client, make_user
from .test_consignments_views import ConsignmentApiTestCase
from .test_workshop_views import WorkshopApiTestCase

JSON = "application/json"
QUANTITY_MESSAGE = "La cantidad no puede ser mayor que 10.000."
PHONE_MESSAGE = "Escribe un teléfono válido de 10 dígitos."


class WorkshopRulesTests(WorkshopApiTestCase):
    def test_service_type_name_and_price(self):
        response = self.post("/api/v1/service-types", {"code": 300, "name": "12345", "suggested_price": 1_000_001})

        fields = response.json()["fields"]
        self.assertIn("name", fields)
        self.assertEqual(fields["suggested_price"], ["La mano de obra no puede ser mayor que $1.000.000."])
        response = self.post("/api/v1/service-types", {"code": 300, "name": "Sincronización", "suggested_price": 1_000_000})
        self.assertEqual(response.status_code, 201)

    def test_mechanic_name_and_phone(self):
        response = self.post("/api/v1/mechanics", {"name": "Juan123", "phone": "300"})

        self.assertEqual(set(response.json()["fields"]), {"name", "phone"})
        self.assertEqual(self.post("/api/v1/mechanics", {"name": "José Muñoz", "phone": "300 111 2233"}).status_code, 201)


class ConsignmentRulesTests(ConsignmentApiTestCase):
    def test_consignee_contact(self):
        response = self.post("/api/v1/consignees", {"name": "---", "tax_id": "12", "phone": "1"})

        self.assertEqual(set(response.json()["fields"]), {"name", "tax_id", "phone"})

    def test_delivery_limits(self):
        response = self.post("/api/v1/consignment-deliveries", {
            "idempotency_key": str(uuid.uuid4()), "consignee": self.shop.pk,
            "items": [{"product": self.product.pk, "quantity": 10_001, "unit_value": 50_000_001}],
        })

        line = response.json()["fields"]["items"]["0"]
        self.assertEqual(line["quantity"], [QUANTITY_MESSAGE])
        self.assertEqual(line["unit_value"], ["El valor por unidad no puede ser mayor que $50.000.000."])

    def test_report_limits(self):
        item = self.deliver().json()["items"][0]["id"]

        response = self.post("/api/v1/consignment-reports", {
            "consignee": self.shop.pk, "lines": [{"item": item, "sold": 10_001, "returned": 10_001}],
        })

        line = response.json()["fields"]["lines"]["0"]
        self.assertEqual((line["sold"], line["returned"]), ([QUANTITY_MESSAGE], [QUANTITY_MESSAGE]))

    def test_payment_limit_and_retry(self):
        Consignee.objects.filter(pk=self.shop.pk).update(balance_due=30000)
        key = str(uuid.uuid4())
        data = {"idempotency_key": key, "consignee": self.shop.pk, "amount": 10000, "method": "cash"}

        too_much = self.post("/api/v1/consignee-payments", {**data, "amount": 50_000_001})
        first = self.post("/api/v1/consignee-payments", data)
        again = self.post("/api/v1/consignee-payments", data)

        self.assertEqual(too_much.json()["fields"]["amount"], ["El valor no puede ser mayor que $50.000.000."])
        self.assertEqual((first.status_code, again.status_code), (201, 200))
        self.assertEqual(first.json()["id"], again.json()["id"])
        self.assertEqual(ConsigneePayment.objects.count(), 1)
        self.assertEqual(Consignee.objects.get(pk=self.shop.pk).balance_due, 20000)
        self.assertEqual(CashSession.objects.current().current_expected_cash, 10000)


@override_settings(PUNTO_MOTO_TOKEN=APP_TOKEN)
class UserRulesTests(TestCase):
    def setUp(self):
        self.owner = make_user("dueno", role=Role.OWNER)
        login_client(self.client, self.owner)

    def create(self, **data):
        body = {"username": "pgomez", "first_name": "Pedro", "last_name": "Gómez", "role": "seller",
                "password": "clave-segura-123", **data}
        return self.client.post("/api/v1/users", body, content_type=JSON)

    def test_username_needs_a_letter(self):
        for username in ["...", "123", "_-_"]:
            with self.subTest(username=username):
                self.assertEqual(
                    self.create(username=username).json()["fields"]["username"], ["El usuario debe tener al menos una letra."],
                )
        self.assertEqual(self.create(username="pedro.2").status_code, 201)

    def test_person_names(self):
        response = self.create(first_name="@@##", last_name="Gómez2")

        self.assertEqual(set(response.json()["fields"]), {"first_name", "last_name"})

    def test_names_are_still_optional(self):
        self.assertEqual(self.create(first_name="", last_name="").status_code, 201)

    def test_edit_follows_the_rules(self):
        seller = make_user("ana")

        response = self.client.patch(f"/api/v1/users/{seller.pk}", {"first_name": "123"}, content_type=JSON)

        self.assertIn("first_name", response.json()["fields"])


@override_settings(PUNTO_MOTO_TOKEN=APP_TOKEN)
class BusinessRulesTests(TestCase):
    URL = "/api/v1/settings/business"

    def setUp(self):
        login_client(self.client, make_user("dueno", role=Role.OWNER))

    def patch(self, **data):
        return self.client.patch(self.URL, data, content_type=JSON)

    def test_one_or_two_phones(self):
        self.assertEqual(self.patch(phone="300 123 4567 / (604) 123-4567").status_code, 200)
        self.assertEqual(self.patch(phone="3001234567, 6041234567").status_code, 200)
        for phone in ["3001", "3001234567 / 3001234567 / 3001234567", "3001234567 /"]:
            with self.subTest(phone=phone):
                self.assertEqual(
                    self.patch(phone=phone).json()["fields"]["phone"],
                    ["Escribe uno o dos teléfonos de 10 dígitos, separados por «/»."],
                )

    def test_name_and_tax_id(self):
        response = self.client.put(self.URL, {"name": "12345", "tax_id": "12"}, content_type=JSON)

        self.assertEqual(set(response.json()["fields"]), {"name", "tax_id"})


@override_settings(PUNTO_MOTO_TOKEN=APP_TOKEN)
class DateRangeTests(TestCase):
    def setUp(self):
        login_client(self.client, make_user("dueno", role=Role.OWNER))

    def test_from_after_to_is_rejected_everywhere(self):
        for url in [
            "/api/v1/sales", "/api/v1/sale-returns", "/api/v1/cash-sessions", "/api/v1/inventory/movements",
            "/api/v1/purchases", "/api/v1/supplier-payments", "/api/v1/mechanic-settlements",
            "/api/v1/consignment-deliveries", "/api/v1/consignee-payments", "/api/v1/sales/summary",
        ]:
            with self.subTest(url=url):
                response = self.client.get(url, {"date_from": "2026-12-10", "date_to": "2026-12-01"})
                self.assertEqual(response.status_code, 400)
                self.assertEqual(
                    response.json()["fields"]["date_to"], ["La fecha final no puede ser anterior a la inicial."],
                )

    def test_same_day_is_valid(self):
        response = self.client.get("/api/v1/sales", {"date_from": "2026-12-01", "date_to": "2026-12-01"})

        self.assertEqual(response.status_code, 200)


@override_settings(PUNTO_MOTO_TOKEN=APP_TOKEN)
class LegacyDataTests(TestCase):
    """Un dato viejo que no cumple las reglas no impide guardar otros cambios del mismo formulario."""

    def setUp(self):
        self.owner = make_user("dueno", role=Role.OWNER)
        login_client(self.client, self.owner)

    def test_business_full_put_with_old_phone(self):
        from apps.core.models import BusinessSettings

        BusinessSettings.objects.update_or_create(pk=1, defaults={"name": "Punto Moto", "phone": "4441234", "tax_id": "12"})

        response = self.client.put("/api/v1/settings/business", {
            "name": "Punto Moto", "phone": "4441234", "tax_id": "12", "receipt_footer": "Gracias por su compra",
        }, content_type=JSON)

        self.assertEqual(response.status_code, 200, response.json())
        self.assertEqual(response.json()["receipt_footer"], "Gracias por su compra")
        changed = self.client.patch("/api/v1/settings/business", {"phone": "4441235"}, content_type=JSON)
        self.assertIn("phone", changed.json()["fields"])

    def test_suppliers_that_already_share_a_tax_id(self):
        from apps.purchases.models import Supplier

        first = Supplier.objects.create(name="Andina", tax_id="900123456")
        Supplier.objects.create(name="Andina Norte", tax_id="900.123.456")

        response = self.client.patch(
            f"/api/v1/suppliers/{first.pk}", {"name": "Andina", "tax_id": "900123456", "notes": "Paga a 30 días"},
            content_type=JSON,
        )

        self.assertEqual(response.status_code, 200, response.json())

    def test_mechanic_and_user_with_old_values(self):
        from apps.workshop.models import Mechanic

        mechanic = Mechanic.objects.create(name="Carlos 2", phone="300")
        seller = make_user("ana", first_name="Ana 1")

        response = self.client.patch(
            f"/api/v1/mechanics/{mechanic.pk}", {"name": "Carlos 2", "phone": "300", "labor_percentage": 50},
            content_type=JSON,
        )
        self.assertEqual(response.status_code, 200, response.json())
        response = self.client.patch(
            f"/api/v1/users/{seller.pk}", {"first_name": "Ana 1", "is_active": False}, content_type=JSON,
        )
        self.assertEqual(response.status_code, 200, response.json())
