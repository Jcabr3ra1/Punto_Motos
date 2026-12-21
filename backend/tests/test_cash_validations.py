"""Reglas de la caja contra datos ilógicos: topes, motivos, efectivo disponible y doble clic."""

import uuid

from django.test import TestCase, override_settings

from apps.accounts.models import Role
from apps.cash.models import CashMovement, CashMovementKind, CashSession, InsufficientCash
from apps.core.models import PaymentMethod

from .helpers import APP_TOKEN, login_client, make_user, open_cash

JSON = "application/json"
MOVEMENTS = "/api/v1/cash-movements"


class SpendModelTests(TestCase):
    def setUp(self):
        self.owner = make_user("dueno", role=Role.OWNER)
        self.session = open_cash(self.owner, opening_cash=10000)

    def spend(self, amount, method=PaymentMethod.CASH, **kwargs):
        return CashMovement.objects.spend(CashMovementKind.EXPENSE, amount, method, self.owner, "Almuerzo", **kwargs)

    def test_cash_cannot_exceed_the_drawer(self):
        self.spend(10000)  # Justo lo que hay.

        with self.assertRaises(InsufficientCash) as raised:
            self.spend(1)
        self.assertEqual((raised.exception.available, raised.exception.requested), (0, 1))
        self.assertEqual(self.session.current_expected_cash, 0)

    def test_transfer_does_not_leave_the_drawer(self):
        movement, created = self.spend(5_000_000, method=PaymentMethod.TRANSFER)

        self.assertEqual((movement.amount, created), (-5_000_000, True))
        self.assertEqual(self.session.current_expected_cash, 10000)

    def test_same_key_returns_the_first_movement(self):
        key = uuid.uuid4()
        first, created = self.spend(3000, idempotency_key=key)
        again, created_again = self.spend(3000, idempotency_key=key)

        self.assertEqual((again.pk, created, created_again), (first.pk, True, False))
        self.assertEqual(self.session.movements.count(), 1)

    def test_without_key_each_call_records(self):
        self.spend(3000)
        self.spend(3000)

        self.assertEqual(self.session.movements.count(), 2)


@override_settings(PUNTO_MOTO_TOKEN=APP_TOKEN)
class CashValidationApiTests(TestCase):
    def setUp(self):
        self.owner = make_user("dueno", role=Role.OWNER)
        login_client(self.client, self.owner)

    def post(self, url, data):
        return self.client.post(url, data, content_type=JSON)

    def spend(self, **data):
        body = {"kind": "expense", "amount": 3000, "method": "cash", "reason": "Almuerzo", **data}
        return self.post(MOVEMENTS, body)

    def test_open_has_a_limit(self):
        response = self.post("/api/v1/cash-sessions", {"opening_cash": 50_000_001})

        self.assertEqual(response.json()["fields"]["opening_cash"], ["El valor no puede ser mayor que $50.000.000."])
        self.assertEqual(self.post("/api/v1/cash-sessions", {"opening_cash": 50_000_000}).status_code, 201)

    def test_spend_has_a_limit_and_a_real_reason(self):
        open_cash(self.owner, opening_cash=100_000)

        too_much = self.spend(amount=50_000_001, method="transfer")
        self.assertEqual(too_much.json()["fields"]["amount"], ["El valor no puede ser mayor que $50.000.000."])
        for reason in ["ab", "12345", "!!!!!", "aaaaaa"]:
            with self.subTest(reason=reason):
                self.assertIn("reason", self.spend(reason=reason).json()["fields"])
        self.assertEqual(self.spend(reason="Gas").status_code, 201)

    def test_cash_spend_says_how_much_there_is(self):
        open_cash(self.owner, opening_cash=20000)

        response = self.spend(amount=40000)

        self.assertEqual(response.status_code, 400)
        self.assertEqual(
            response.json()["fields"]["amount"],
            ["En la caja hay $20.000 en efectivo: no se pueden sacar $40.000."],
        )
        self.assertEqual(self.spend(amount=40000, method="transfer").status_code, 201)

    def test_empty_drawer(self):
        open_cash(self.owner)

        self.assertEqual(self.spend().json()["fields"]["amount"], ["No hay efectivo en la caja."])

    def test_retry_with_the_same_key_does_not_repeat(self):
        session = open_cash(self.owner, opening_cash=20000)
        key = str(uuid.uuid4())

        first = self.spend(idempotency_key=key)
        again = self.spend(idempotency_key=key)

        self.assertEqual((first.status_code, again.status_code), (201, 200))
        self.assertEqual(first.json()["id"], again.json()["id"])
        self.assertEqual(session.current_expected_cash, 17000)

    def test_key_must_be_a_uuid(self):
        open_cash(self.owner, opening_cash=20000)

        self.assertIn("idempotency_key", self.spend(idempotency_key="abc").json()["fields"])

    def test_closed_cash_wins_over_the_amount(self):
        response = self.spend(amount=40000)

        self.assertEqual((response.status_code, response.json()["code"]), (409, "cash_session_closed"))

    def test_close_needs_a_real_explanation(self):
        session = open_cash(self.owner, opening_cash=20000)
        url = f"/api/v1/cash-sessions/{session.pk}/close"

        self.assertIn("notes", self.post(url, {"counted_cash": 19000, "notes": "ab"}).json()["fields"])
        self.assertEqual(self.post(url, {"counted_cash": 19000, "notes": "Vuelto"}).status_code, 200)

    def test_close_without_difference_needs_no_notes(self):
        session = open_cash(self.owner, opening_cash=20000)

        response = self.post(f"/api/v1/cash-sessions/{session.pk}/close", {"counted_cash": 20000, "notes": "ab"})

        self.assertEqual(response.status_code, 200)

    def test_close_counted_has_a_limit(self):
        session = open_cash(self.owner, opening_cash=20000)

        response = self.post(
            f"/api/v1/cash-sessions/{session.pk}/close", {"counted_cash": 50_000_001, "notes": "Revisado"},
        )

        self.assertEqual(response.json()["fields"]["counted_cash"], ["El valor no puede ser mayor que $50.000.000."])

    def test_close_above_the_limit_when_the_drawer_has_it(self):
        session = open_cash(self.owner)
        # Una caja que acumuló ventas hasta pasar el tope.
        CashSession.objects.filter(pk=session.pk).update(opening_cash=50_001_000)

        response = self.post(f"/api/v1/cash-sessions/{session.pk}/close", {"counted_cash": 50_001_000})

        self.assertEqual(response.status_code, 200)
        self.assertFalse(CashSession.objects.get(pk=session.pk).is_open)
