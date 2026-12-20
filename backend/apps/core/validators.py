"""Reglas compartidas para rechazar datos ilógicos al registrar información.

Se usan como validators de los campos de los serializers. Un texto vacío no
se rechaza aquí: si el dato es obligatorio, lo decide cada campo.
"""

import re
import unicodedata

from django.core.exceptions import ValidationError
from django.core.validators import MaxValueValidator

# Topes contra errores de digitación, por ejemplo un cero de más.
MAX_QUANTITY = 10_000
MAX_UNIT_PRICE = 50_000_000  # Precio y costo de los productos.
MAX_LABOR_PRICE = 1_000_000  # Mano de obra de un servicio.
MAX_CASH_AMOUNT = 50_000_000

MIN_REASON_LENGTH = 3
PHONE_DIGITS = 10

validate_quantity_limit = MaxValueValidator(MAX_QUANTITY, "La cantidad no puede ser mayor que 10.000.")
validate_unit_price_limit = MaxValueValidator(MAX_UNIT_PRICE, "El valor por unidad no puede ser mayor que $50.000.000.")
validate_labor_price_limit = MaxValueValidator(MAX_LABOR_PRICE, "La mano de obra no puede ser mayor que $1.000.000.")
validate_cash_limit = MaxValueValidator(MAX_CASH_AMOUNT, "El valor no puede ser mayor que $50.000.000.")

PERSON_SYMBOLS = frozenset(" .-'’")
ITEM_SYMBOLS = frozenset(" .,-/()+&#'’\"°º*%:;×_")

# Los dígitos no cuentan: una referencia como «10000» es válida.
_REPEATED = re.compile(r"([^\d\s])\1{3}", re.IGNORECASE)
_PHONE = re.compile(r"[0-9 ()-]+")
_TAX_ID = re.compile(r"[0-9][0-9.-]*")


def is_unchanged(serializer, field_name, value):
    """True si al editar llega el mismo valor que ya tiene el registro.

    Las pantallas reenvían el formulario completo: un dato viejo que no cumple
    las reglas no debe impedir guardar los demás cambios. Solo se revisa lo
    nuevo o lo que cambia.
    """
    instance = getattr(serializer, "instance", None)
    if instance is None or isinstance(instance, (list, tuple)) or not hasattr(instance, field_name):
        return False
    current = getattr(instance, field_name)
    if isinstance(value, str) and isinstance(current, str):
        return _normalized(value) == _normalized(current)
    return value == current


class KeepIfUnchanged:
    """Envuelve una regla para usarla en validators=[] sin revisar un valor que no cambió."""

    requires_context = True

    def __init__(self, validator):
        self.validator = validator

    def __call__(self, value, field):
        if not is_unchanged(field.parent, field.source, value):
            self.validator(value)


def _normalized(value):
    """Une letra y tilde en un solo carácter y deja espacios simples."""
    return " ".join(unicodedata.normalize("NFC", value).split())


def _has_letter(text):
    return any(c.isalpha() for c in text)


def _count_digits(text):
    return sum(c.isdigit() for c in text)


def _reject_repeated(text):
    if _REPEATED.search(text):
        raise ValidationError("Revisa el texto: tiene el mismo carácter repetido muchas veces.")


def validate_person_name(value):
    """Mecánicos y usuarios: «José Muñoz», «Ana O'Neill». Sin números."""
    text = _normalized(value)
    if not text:
        return
    if not _has_letter(text) or not all(c.isalpha() or c in PERSON_SYMBOLS for c in text):
        raise ValidationError("Escribe un nombre válido: solo letras, espacios, puntos, guiones y apóstrofos.")
    _reject_repeated(text)


def validate_customer_name(value):
    """Clientes: como una persona, pero admite números para empresas («Taller 2000»)."""
    text = _normalized(value)
    if not text:
        return
    if not _has_letter(text):
        raise ValidationError("El nombre debe tener letras, no solo números o símbolos.")
    if not all(c.isalpha() or c.isdecimal() or c in PERSON_SYMBOLS for c in text):
        raise ValidationError("Escribe un nombre válido: letras, números, espacios, puntos, guiones y apóstrofos.")
    _reject_repeated(text)


def _validate_item_symbols(text):
    if not all(c.isalpha() or c.isdecimal() or c in ITEM_SYMBOLS for c in text):
        raise ValidationError("El nombre tiene símbolos que no se permiten.")
    _reject_repeated(text)


def validate_item_name(value):
    """Productos, tipos, servicios, proveedores y locales: «Neumático 90/90-18»."""
    text = _normalized(value)
    if not text:
        return
    if not _has_letter(text):
        raise ValidationError("El nombre debe tener letras, no solo números o símbolos.")
    _validate_item_symbols(text)


def validate_brand_or_moto_name(value):
    """Marcas y motos: como los productos, pero admite solo números («1200»)."""
    text = _normalized(value)
    if not text:
        return
    if not _has_letter(text) and not _count_digits(text):
        raise ValidationError("El nombre debe tener letras o números, no solo símbolos.")
    _validate_item_symbols(text)


def validate_reason(value):
    """Motivos y explicaciones. Admite cualquier símbolo, pero debe decir algo."""
    text = _normalized(value)
    if not text:
        return
    if len(text) < MIN_REASON_LENGTH or not _has_letter(text):
        raise ValidationError("Explica un poco más: escribe al menos 3 caracteres, con letras.")
    _reject_repeated(text)


def validate_phone(value):
    """Teléfono de 10 dígitos, celular o fijo: «300 123 4567», «(604) 123-4567»."""
    text = _normalized(value)
    if text and not (_PHONE.fullmatch(text) and _count_digits(text) == PHONE_DIGITS):
        raise ValidationError("Escribe un teléfono válido de 10 dígitos.")


def validate_business_phone(value):
    """Teléfono del negocio: uno o dos de 10 dígitos, separados por «/» o «,»."""
    text = _normalized(value)
    if not text:
        return
    phones = [part.strip() for part in re.split(r"[/,]", text)]
    if len(phones) > 2 or not all(_PHONE.fullmatch(p) and _count_digits(p) == PHONE_DIGITS for p in phones):
        raise ValidationError("Escribe uno o dos teléfonos de 10 dígitos, separados por «/».")


def validate_username(value):
    """Usuario para iniciar sesión: Django ya limita los símbolos; aquí se exige al menos una letra."""
    if value and not _has_letter(value):
        raise ValidationError("El usuario debe tener al menos una letra.")


def validate_tax_id(value):
    """NIT o cédula de 5 a 15 dígitos: «900.123.456-7»."""
    text = _normalized(value)
    if text and not (_TAX_ID.fullmatch(text) and 5 <= _count_digits(text) <= 15):
        raise ValidationError("Escribe un NIT o cédula válido: de 5 a 15 dígitos, con puntos y guion si los lleva.")
