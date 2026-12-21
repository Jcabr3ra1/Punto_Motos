"""La consignación se quitó: no quedan rutas, pero el historial de caja y kárdex se sigue leyendo."""

from django.test import TestCase, override_settings

from apps.accounts.models import Role
from apps.cash.models import CashMovement, CashMovementKind
from apps.core.models import PaymentMethod
from apps.inventory.models import InventoryMovement, MovementKind

from .helpers import APP_TOKEN, login_client, make_user, open_cash
from .test_catalog_models import make_product


@override_settings(PUNTO_MOTO_TOKEN=APP_TOKEN)
class ConsignmentsRemovedTests(TestCase):
    def setUp(self):
        self.owner = make_user("dueno", role=Role.OWNER)
        login_client(self.client, self.owner)

    def test_routes_are_gone(self):
        for url in [
            "/api/v1/consignees", "/api/v1/consignment-deliveries", "/api/v1/consignment-reports",
            "/api/v1/consignee-payments",
        ]:
            with self.subTest(url=url):
                self.assertEqual(self.client.get(url).status_code, 404)

    def test_old_cash_payments_still_count(self):
        # Un pago de local registrado antes de quitar la consignación sigue en la caja con su nombre.
        open_cash(self.owner, opening_cash=10000)
        CashMovement.objects.record(CashMovementKind.CONSIGNEE_PAYMENT, 30000, PaymentMethod.CASH, self.owner)

        data = self.client.get("/api/v1/cash-sessions/current").json()["session"]

        self.assertEqual(data["expected_cash"], 40000)
        row = next(r for r in data["summary"]["by_kind"] if r["kind"] == "consignee_payment")
        self.assertEqual((row["kind_label"], row["cash"]), ("Pago de local en consignación", 30000))

    def test_old_kardex_entries_still_read(self):
        product = make_product()
        InventoryMovement.objects.record(product, MovementKind.PURCHASE, 5, self.owner, unit_cost=18000)
        InventoryMovement.objects.record(product, MovementKind.CONSIGNMENT_OUT, -2, self.owner)

        results = self.client.get("/api/v1/inventory/movements").json()["results"]

        self.assertEqual(
            [(m["kind_label"], m["balance_after"]) for m in results],
            [("Entrega en consignación", 3), ("Compra", 5)],
        )
