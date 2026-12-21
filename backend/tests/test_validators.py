import unicodedata

from django.core.exceptions import ValidationError
from django.test import SimpleTestCase
from rest_framework import serializers

from apps.core import validators as v


class ValidatorsTests(SimpleTestCase):
    def assert_accepts(self, validator, values):
        for value in values:
            with self.subTest(acepta=value):
                validator(value)

    def assert_rejects(self, validator, values):
        for value in values:
            with self.subTest(rechaza=value), self.assertRaises(ValidationError):
                validator(value)

    def test_person_name(self):
        decomposed = unicodedata.normalize("NFD", "José Muñoz")
        self.assert_accepts(
            v.validate_person_name,
            ["Ana", "José Muñoz", decomposed, "Ana O'Neill", "Juan C. Pérez-Gil", "  Juan   Pérez ", ""],
        )
        self.assert_rejects(
            v.validate_person_name, ["@@@###", "12345", "Juan123", "aaaaaaaaaaaa", "AaAa", "...", "-", "Ana 😀"],
        )

    def test_customer_name(self):
        self.assert_accepts(
            v.validate_customer_name, ["Ana", "José Muñoz", "Taller 2000", "Motos El Paisa S.A.S.", ""],
        )
        self.assert_rejects(v.validate_customer_name, ["12345", "@@@###", "2000 ...", "Taller #1", "aaaaaa"])

    def test_item_name(self):
        self.assert_accepts(
            v.validate_item_name,
            ["Aceite 20W-50", "Neumático 90/90-18", "Bujía NGK C7HSA", "Tornillo 1/2\" (x10)", "Ref 10000", ""],
        )
        self.assert_rejects(v.validate_item_name, ["@@@###", "12345", "---", "Aceite <b>", "zzzzz", "Freno 😀"])

    def test_brand_or_moto_name(self):
        self.assert_accepts(v.validate_brand_or_moto_name, ["Boxer CT 100", "1200", "3M", ""])
        self.assert_rejects(v.validate_brand_or_moto_name, ["---", "@@@", "xxxx"])

    def test_reason(self):
        self.assert_accepts(
            v.validate_reason, ["Alza", "Otra", "a    b", "Error", "Se dañó en bodega", "¿Envase abierto?", "Pago de $10000", ""],
        )
        self.assert_rejects(v.validate_reason, ["x", "ab", "  ab  ", "12345", "!!!!!", "aaaaaaa"])

    def test_phone(self):
        self.assert_accepts(v.validate_phone, ["3001234567", "300 123 4567", "(604) 123-4567", ""])
        self.assert_rejects(
            v.validate_phone,
            ["hola!!", "1234567", "300123456", "30012345678", "+57 300 123 4567", "300123456a", "----------"],
        )

    def test_tax_id(self):
        self.assert_accepts(v.validate_tax_id, ["900.123.456-7", "1020304050", "12345", ""])
        self.assert_rejects(v.validate_tax_id, ["1234", "1234567890123456", "ABC12345", ".....", "-12345"])

    def test_limits_include_the_maximum(self):
        for validator, limit in [
            (v.validate_quantity_limit, v.MAX_QUANTITY),
            (v.validate_unit_price_limit, v.MAX_UNIT_PRICE),
            (v.validate_labor_price_limit, v.MAX_LABOR_PRICE),
            (v.validate_cash_limit, v.MAX_CASH_AMOUNT),
        ]:
            self.assert_accepts(validator, [0, limit])
            self.assert_rejects(validator, [limit + 1])

    def test_message_reaches_the_serializer_field(self):
        class ExampleSerializer(serializers.Serializer):
            phone = serializers.CharField(allow_blank=True, validators=[v.validate_phone])
            quantity = serializers.IntegerField(min_value=1, validators=[v.validate_quantity_limit])

        serializer = ExampleSerializer(data={"phone": "hola!!", "quantity": 99_999_999})
        self.assertFalse(serializer.is_valid())
        self.assertEqual(serializer.errors["phone"], ["Escribe un teléfono válido de 10 dígitos."])
        self.assertEqual(serializer.errors["quantity"], ["La cantidad no puede ser mayor que 10.000."])
        # validators= no debe reemplazar el mínimo del campo.
        self.assertFalse(ExampleSerializer(data={"phone": "", "quantity": 0}).is_valid())
