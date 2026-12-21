from django.db import migrations


# La consignación se quitó: borra locales, entregas, reportes y pagos de locales.
# Las entregas y devoluciones del kárdex y los pagos en la caja se conservan.
# Se borran las tablas enteras, primero las que apuntan a otras.
class Migration(migrations.Migration):

    dependencies = [
        ('cash', '0005_remove_consignee_payment'),
        ('consignments', '0002_payment_idempotency_key'),
    ]

    operations = [
        migrations.DeleteModel(name='ConsignmentReportLine'),
        migrations.DeleteModel(name='ConsignmentReport'),
        migrations.DeleteModel(name='ConsigneePayment'),
        migrations.DeleteModel(name='ConsignmentItem'),
        migrations.DeleteModel(name='ConsignmentDelivery'),
        migrations.DeleteModel(name='Consignee'),
    ]
