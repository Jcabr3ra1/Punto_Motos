from datetime import timedelta

from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework import serializers

from apps.cash.exceptions import NoOpenCashSession
from apps.cash.models import CashSessionClosed
from apps.catalog.models import PriceChange, Product
from apps.catalog.serializers import NamedModelSerializer
from apps.core.validators import (
    is_unchanged, validate_cash_limit, validate_item_name, validate_phone, validate_quantity_limit, validate_tax_id,
    validate_unit_price_limit,
)

from .exceptions import PurchaseReceived
from .models import (
    EmptyPurchase, Overpayment, PaymentAllocation, PaymentMethod, Purchase, PurchaseItem, PurchaseNotDraft,
    PurchaseNotReceived, PurchaseStatus, Supplier, SupplierPayment,
)


def pesos(value):
    """25000 -> «$25.000», como se escribe el dinero en Colombia."""
    return f"${value:,}".replace(",", ".")


def overpayment_message(error):
    if error.balance_due == 0:
        return "No hay saldo pendiente: no se puede abonar."
    return f"Se deben {pesos(error.balance_due)}: no se pueden abonar {pesos(error.requested)}."


def clean_text(value):
    return " ".join(value.split())


# Un pago más viejo casi siempre es un error al escribir el año.
MAX_PAYMENT_AGE = timedelta(days=365)


def validate_not_future(value):
    if value > timezone.localdate():
        raise serializers.ValidationError("La fecha de pago no puede ser futura.")
    return value


def validate_not_too_old(value):
    if value < timezone.localdate() - MAX_PAYMENT_AGE:
        raise serializers.ValidationError("La fecha de pago no puede ser de hace más de un año.")
    return value


def tax_id_digits(value):
    """«900.123.456-7» y «9001234567» son el mismo NIT."""
    return "".join(c for c in value if c.isdigit())


# --- Proveedor ---------------------------------------------------------------


class SupplierSerializer(NamedModelSerializer):
    """Proveedor con lo que se le debe en total.

    Las vistas anotan la deuda como due para no consultarla por cada fila.
    """

    duplicate_name_message = "Ya existe un proveedor con ese nombre."
    name_validator = staticmethod(validate_item_name)

    balance_due = serializers.SerializerMethodField()

    class Meta:
        model = Supplier
        fields = ["id", "name", "tax_id", "phone", "notes", "is_active", "balance_due"]
        validators = []

    def get_balance_due(self, instance):
        due = getattr(instance, "due", None)
        return instance.balance_due if due is None else due

    def validate_tax_id(self, value):
        value = clean_text(value)
        if is_unchanged(self, "tax_id", value):
            return value
        validate_tax_id(value)
        # Mismos dígitos que ya tenía (solo cambió el formato): no se revisa el duplicado.
        if value and not (self.instance and tax_id_digits(self.instance.tax_id) == tax_id_digits(value)):
            digits = tax_id_digits(value)
            others = Supplier.objects.exclude(tax_id="")
            if self.instance:
                others = others.exclude(pk=self.instance.pk)
            # Pocos proveedores: se comparan los dígitos aquí, sin puntos ni guion.
            same = next((s for s in others.only("name", "tax_id") if tax_id_digits(s.tax_id) == digits), None)
            if same:
                raise serializers.ValidationError(f"Ya existe un proveedor con ese NIT: {same.name}.")
        return value

    def validate_phone(self, value):
        value = clean_text(value)
        if not is_unchanged(self, "phone", value):
            validate_phone(value)
        return value

    def validate_notes(self, value):
        return clean_text(value)


class SupplierSummarySerializer(serializers.ModelSerializer):
    class Meta:
        model = Supplier
        fields = ["id", "name"]


# --- Compra: lectura ---------------------------------------------------------


class PurchaseProductSerializer(serializers.ModelSerializer):
    class Meta:
        model = Product
        fields = ["id", "code", "name"]


class PurchaseItemSerializer(serializers.ModelSerializer):
    product = PurchaseProductSerializer(read_only=True)
    subtotal = serializers.IntegerField(read_only=True)

    class Meta:
        model = PurchaseItem
        fields = ["id", "product", "quantity", "unit_cost", "subtotal"]
        read_only_fields = fields


class PurchaseAllocationSerializer(serializers.ModelSerializer):
    """Abono visto desde la compra: cuánto de ese abono se aplicó aquí."""

    payment = serializers.IntegerField(source="payment_id", read_only=True)
    paid_on = serializers.DateField(source="payment.paid_on", read_only=True)
    method = serializers.CharField(source="payment.method", read_only=True)
    method_label = serializers.CharField(source="payment.get_method_display", read_only=True)

    class Meta:
        model = PaymentAllocation
        fields = ["payment", "paid_on", "method", "method_label", "amount"]
        read_only_fields = fields


class PurchaseSerializer(serializers.ModelSerializer):
    """Compra en la lista. En borrador, total es la suma de las líneas y no hay estado de pago."""

    supplier = SupplierSummarySerializer(read_only=True)
    status_label = serializers.CharField(source="get_status_display", read_only=True)
    total = serializers.SerializerMethodField()
    balance_due = serializers.IntegerField(read_only=True)
    payment_status = serializers.CharField(read_only=True, allow_null=True)
    items_count = serializers.SerializerMethodField()
    created_by = serializers.CharField(source="created_by.username", read_only=True)
    received_by = serializers.CharField(source="received_by.username", read_only=True, default=None)

    class Meta:
        model = Purchase
        fields = [
            "id", "supplier", "document_number", "status", "status_label", "total", "paid_amount", "balance_due",
            "payment_status", "items_count", "created_by", "created_at", "received_by", "received_at",
        ]
        read_only_fields = fields

    def get_total(self, instance):
        return instance.items_total if instance.is_draft else instance.total

    def get_items_count(self, instance):
        return len(instance.items.all())


class PurchaseDetailSerializer(PurchaseSerializer):
    """Compra completa: líneas y abonos aplicados."""

    items = PurchaseItemSerializer(many=True, read_only=True)
    allocations = PurchaseAllocationSerializer(many=True, read_only=True)

    class Meta(PurchaseSerializer.Meta):
        fields = PurchaseSerializer.Meta.fields + ["notes", "items", "allocations"]
        read_only_fields = fields


# --- Compra: borrador --------------------------------------------------------


class PurchaseItemWriteSerializer(serializers.ModelSerializer):
    product = serializers.PrimaryKeyRelatedField(queryset=Product.objects.filter(is_active=True))
    quantity = serializers.IntegerField(min_value=1, validators=[validate_quantity_limit])
    unit_cost = serializers.IntegerField(
        min_value=0, validators=[validate_unit_price_limit], help_text="Pesos por unidad; 0 si el proveedor la regala.",
    )

    class Meta:
        model = PurchaseItem
        fields = ["product", "quantity", "unit_cost"]


class InitialPaymentSerializer(serializers.Serializer):
    """Abono que se entrega junto con la mercancía."""

    amount = serializers.IntegerField(min_value=1, validators=[validate_cash_limit])
    method = serializers.ChoiceField(choices=PaymentMethod.choices)
    paid_on = serializers.DateField(required=False, validators=[validate_not_future, validate_not_too_old])
    notes = serializers.CharField(max_length=200, required=False, allow_blank=True)


def receive_purchase(purchase, user, payment=None):
    """Recibe la compra y traduce los errores del modelo a respuestas de la API.

    La usan POST /purchases/{id}/receive y «guardar y recibir» (receive: true
    al crear o editar), para que respondan igual. Devuelve los cambios de precio.
    """
    try:
        return purchase.receive(user, payment=payment)
    except PurchaseNotDraft:
        raise PurchaseReceived()
    except CashSessionClosed:
        raise NoOpenCashSession()
    except EmptyPurchase:
        raise serializers.ValidationError({"non_field_errors": ["La compra no tiene productos."]})
    except Overpayment as error:
        raise serializers.ValidationError({"payment": {"amount": [overpayment_message(error)]}})
    except DjangoValidationError as error:
        raise serializers.ValidationError({"payment": error.message_dict})


class PurchaseWriteSerializer(serializers.ModelSerializer):
    """Crea o edita una compra en borrador. Las líneas enviadas reemplazan todas las anteriores.

    Con receive: true, además la recibe en la misma operación («guardar y
    recibir»), con el abono opcional de payment. Si la recepción falla no se
    guarda nada, ni siquiera el borrador. Al crear, idempotency_key evita
    repetir la compra: si ya se usó, se devuelve esa compra y self.created
    queda en False.
    """

    supplier = serializers.PrimaryKeyRelatedField(queryset=Supplier.objects.filter(is_active=True))
    items = PurchaseItemWriteSerializer(many=True, required=False)
    idempotency_key = serializers.UUIDField(
        required=False, allow_null=True, write_only=True,
        help_text="UUID que genera la ventana al abrir una compra nueva. Solo al crear.",
    )
    receive = serializers.BooleanField(
        required=False, write_only=True, help_text="true: guarda y recibe la compra en un solo paso.",
    )
    payment = InitialPaymentSerializer(
        required=False, allow_null=True, write_only=True, help_text="Abono con la mercancía. Solo con receive: true.",
    )

    DUPLICATE_DOCUMENT = "Ya hay una compra de este proveedor con ese documento."

    class Meta:
        model = Purchase
        fields = ["supplier", "document_number", "notes", "items", "idempotency_key", "receive", "payment"]
        validators = []

    def validate_document_number(self, value):
        return clean_text(value)

    def validate_notes(self, value):
        return clean_text(value)

    def validate_items(self, items):
        seen = set()
        for item in items:
            product = item["product"]
            if product.pk in seen:
                raise serializers.ValidationError(
                    f"{product.code} está repetido: deja una sola línea con la cantidad total.",
                )
            seen.add(product.pk)
        return items

    def validate(self, attrs):
        # Un reintento de una compra ya creada se responde con ella, sin revisar
        # el documento: chocaría consigo misma.
        key = attrs.get("idempotency_key")
        if self.instance is None and key:
            self.existing = Purchase.objects.filter(idempotency_key=key).first()
            if self.existing:
                return attrs
        if self.instance is not None and not self.instance.is_draft:
            raise PurchaseReceived()
        if attrs.get("payment") and not attrs.get("receive"):
            raise serializers.ValidationError({"payment": ["El abono se entrega al recibir la compra: envía receive: true."]})
        if attrs.get("receive"):
            has_items = attrs["items"] if "items" in attrs else (self.instance is not None and self.instance.items.exists())
            if not has_items:
                raise serializers.ValidationError({"items": ["Agrega al menos un producto para recibir la compra."]})
        supplier = attrs.get("supplier", getattr(self.instance, "supplier", None))
        document = attrs.get("document_number", getattr(self.instance, "document_number", ""))
        if document:
            same = Purchase.objects.filter(supplier=supplier, document_number__iexact=document)
            if self.instance is not None:
                same = same.exclude(pk=self.instance.pk)
            if same.exists():
                raise serializers.ValidationError({"document_number": [self.DUPLICATE_DOCUMENT]})
        return attrs

    def create(self, validated_data):
        receive = validated_data.pop("receive", False)
        payment = validated_data.pop("payment", None)
        items = validated_data.pop("items", [])
        user = self.context["request"].user
        if receive:
            self.price_changes = []
        with transaction.atomic():
            # Dentro de la transacción, por si otra petición con la misma clave pasó la validación a la vez.
            key = validated_data.get("idempotency_key")
            existing = getattr(self, "existing", None) or (key and Purchase.objects.filter(idempotency_key=key).first())
            if existing:
                self.created = False
                return existing
            purchase = Purchase.objects.create(created_by=user, **validated_data)
            self._replace_items(purchase, items)
            if receive:
                self.price_changes = receive_purchase(purchase, user, payment)
        self.created = True
        return purchase

    def update(self, instance, validated_data):
        receive = validated_data.pop("receive", False)
        payment = validated_data.pop("payment", None)
        items = validated_data.pop("items", None)
        validated_data.pop("idempotency_key", None)  # la clave solo sirve al crear
        with transaction.atomic():
            # Otra petición pudo recibirla después de validar: se vuelve a comprobar dentro de la transacción.
            if not Purchase.objects.filter(pk=instance.pk, status=PurchaseStatus.DRAFT).exists():
                raise PurchaseReceived()
            instance = super().update(instance, validated_data)
            if items is not None:
                self._replace_items(instance, items)
            if receive:
                self.price_changes = receive_purchase(instance, self.context["request"].user, payment)
        return instance

    def _replace_items(self, purchase, items):
        purchase.items.all().delete()
        PurchaseItem.objects.bulk_create(PurchaseItem(purchase=purchase, **item) for item in items)

    def save(self, **kwargs):
        try:
            return super().save(**kwargs)
        except IntegrityError:
            # Dos peticiones simultáneas con la misma clave: la segunda responde la compra de la primera.
            key = self.validated_data.get("idempotency_key")
            existing = key and Purchase.objects.filter(idempotency_key=key).first()
            if existing and self.instance is None:
                self.created = False
                self.instance = existing
                return existing
            # Dos peticiones simultáneas con el mismo documento: la base de datos lo impide.
            raise serializers.ValidationError({"document_number": [self.DUPLICATE_DOCUMENT]})

    def to_representation(self, instance):
        instance = Purchase.objects.prefetch_related("items__product", "allocations__payment").get(pk=instance.pk)
        data = PurchaseDetailSerializer(instance, context=self.context).data
        # Solo cuando la petición pidió recibir, igual que la respuesta de /receive.
        if hasattr(self, "price_changes"):
            data["price_changes"] = PriceChangeSerializer(self.price_changes, many=True).data
        return data


# --- Compra: recepción -------------------------------------------------------


class PriceChangeSerializer(serializers.ModelSerializer):
    product = PurchaseProductSerializer(read_only=True)

    class Meta:
        model = PriceChange
        fields = ["product", "old_price", "new_price"]
        read_only_fields = fields


class ReceivePurchaseSerializer(serializers.Serializer):
    """Recibe la compra en borrador, con un abono opcional. Sin abono queda toda la deuda.

    La respuesta es la compra completa más price_changes: los productos que
    subieron de precio porque subió su costo.
    """

    payment = InitialPaymentSerializer(required=False, allow_null=True)

    def update(self, instance, validated_data):
        self.price_changes = receive_purchase(instance, self.context["request"].user, validated_data.get("payment"))
        return instance

    def to_representation(self, instance):
        data = PurchaseWriteSerializer(instance, context=self.context).to_representation(instance)
        data["price_changes"] = PriceChangeSerializer(getattr(self, "price_changes", []), many=True).data
        return data


# --- Abonos ------------------------------------------------------------------


class PaymentAllocationSerializer(serializers.ModelSerializer):
    """Compra a la que se aplicó parte de un abono."""

    purchase = serializers.IntegerField(source="purchase_id", read_only=True)
    document_number = serializers.CharField(source="purchase.document_number", read_only=True)

    class Meta:
        model = PaymentAllocation
        fields = ["purchase", "document_number", "amount"]
        read_only_fields = fields


class SupplierPaymentSerializer(serializers.ModelSerializer):
    supplier = SupplierSummarySerializer(read_only=True)
    method_label = serializers.CharField(source="get_method_display", read_only=True)
    allocations = PaymentAllocationSerializer(many=True, read_only=True)
    created_by = serializers.CharField(source="created_by.username", read_only=True)

    class Meta:
        model = SupplierPayment
        fields = [
            "id", "supplier", "amount", "method", "method_label", "paid_on", "notes", "allocations",
            "created_by", "created_at",
        ]
        read_only_fields = fields


class SupplierPaymentWriteSerializer(serializers.Serializer):
    """Abono al proveedor. Sin compra, paga primero las compras más antiguas.

    Si idempotency_key ya se usó, se devuelve ese abono sin repetirlo y
    self.created queda en False.
    """

    idempotency_key = serializers.UUIDField(
        required=False, allow_null=True, help_text="UUID que genera la ventana para cada abono.",
    )
    supplier = serializers.PrimaryKeyRelatedField(queryset=Supplier.objects.all())
    purchase = serializers.PrimaryKeyRelatedField(
        queryset=Purchase.objects.all(), required=False, allow_null=True,
        help_text="Compra a la que se aplica todo el abono. Vacío: las más antiguas primero.",
    )
    amount = serializers.IntegerField(min_value=1, validators=[validate_cash_limit])
    method = serializers.ChoiceField(choices=PaymentMethod.choices)
    paid_on = serializers.DateField(required=False, validators=[validate_not_future, validate_not_too_old])
    notes = serializers.CharField(max_length=200, required=False, allow_blank=True)

    def validate(self, attrs):
        purchase = attrs.get("purchase")
        if purchase is not None and purchase.supplier_id != attrs["supplier"].pk:
            raise serializers.ValidationError({"purchase": ["La compra es de otro proveedor."]})
        return attrs

    def create(self, validated_data):
        key = validated_data.get("idempotency_key")
        try:
            # La transacción toma el bloqueo de escritura al empezar: dos clics no leen la misma clave.
            with transaction.atomic():
                existing = key and SupplierPayment.objects.filter(idempotency_key=key).first()
                if existing:
                    self.created = False
                    return existing
                payment = SupplierPayment.objects.record(user=self.context["request"].user, **validated_data)
        except CashSessionClosed:
            raise NoOpenCashSession()
        except PurchaseNotReceived:
            raise serializers.ValidationError({"purchase": ["La compra todavía es borrador: recíbela antes de abonar."]})
        except Overpayment as error:
            raise serializers.ValidationError({"amount": [overpayment_message(error)]})
        self.created = True
        return payment

    def to_representation(self, instance):
        return SupplierPaymentSerializer(instance, context=self.context).data
