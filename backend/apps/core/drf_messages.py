"""Mensajes de Django REST Framework que no vienen traducidos al español.

DRF 3.18 trae casi todos sus mensajes en español, pero no estos dos, que
llegaban en inglés al frontend. Se reemplazan una sola vez, al iniciar Django
(ver CoreConfig.ready).
"""
from rest_framework import fields, validators


def translate_missing_drf_messages():
    # Los campos de dinero son BigIntegerField en los modelos. DRF les da un
    # mensaje propio, «A valid biginteger is required.», sin traducción. Se usa
    # el de IntegerField, que DRF sí traduce y que ya ven los demás campos de
    # números: «Introduzca un número entero válido.».
    fields.BigIntegerField.default_error_messages["invalid"] = fields.IntegerField.default_error_messages["invalid"]

    # Todo campo de texto rechaza caracteres rotos, por ejemplo medio emoji al
    # pegar. El mensaje original era «Surrogate characters are not allowed».
    validators.ProhibitSurrogateCharactersValidator.message = (
        "El texto tiene un carácter dañado (U+{code_point:X}). Bórralo y vuelve a escribirlo."
    )
