from rest_framework import serializers

from .models import BusinessSettings
from .validators import (
    KeepIfUnchanged, is_unchanged, validate_business_phone, validate_item_name, validate_tax_id,
)


class BusinessSettingsSerializer(serializers.ModelSerializer):
    class Meta:
        model = BusinessSettings
        fields = [
            "name",
            "tax_id",
            "address",
            "phone",
            "receipt_footer",
            "default_mechanic_percentage",
            "last_backup_at",
            "updated_at",
        ]
        read_only_fields = ["last_backup_at", "updated_at"]
        extra_kwargs = {
            "tax_id": {"validators": [KeepIfUnchanged(validate_tax_id)]},
            "phone": {"validators": [KeepIfUnchanged(validate_business_phone)]},
        }

    def validate_name(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError("El nombre del negocio es obligatorio.")
        if not is_unchanged(self, "name", value):
            validate_item_name(value)
        return value
