# Punto Moto 0.6.7

## Cambios de esta versión

- **Cobro con puntos de miles:** «Efectivo que entrega el cliente», «En efectivo» y «Valor por transferencia» o «por Nequi» muestran la cifra como `1.250.000` mientras se escribe. Ya no tienen flechas y la rueda del ratón no cambia el valor.
- **Aviso al descargar el recuento mensual:** al terminar aparece un aviso en la esquina con el nombre del archivo y dónde buscarlo.

## Cambios de la versión 0.6.6

- **Datos revisados al guardar** en todos los módulos: nombres con letras, teléfonos de 10 dígitos, NIT de 5 a 15 dígitos y topes contra un cero de más (cantidades hasta 10.000, precios y pagos hasta $50.000.000, mano de obra hasta $1.000.000). El error aparece bajo el campo que hay que corregir.
- **Datos anteriores:** al editar, un dato ya guardado que no se cambia no se vuelve a revisar, así que un teléfono viejo no impide guardar el resto del formulario.
- **Caja:** un gasto o retiro en efectivo no puede superar el efectivo que hay en el cajón. Los gastos y los cierres con diferencia piden un motivo que diga algo.
- **Proveedores:** no se repite un NIT aunque se escriba con o sin puntos, y un abono no puede tener fecha de hace más de un año.
- **Filtros de fecha:** una fecha final anterior a la inicial se rechaza, en vez de mostrar una lista vacía que parecía «no hubo movimientos».
- **Mensajes en español:** dos errores que llegaban en inglés ahora salen en español.

Incluye las mejoras de `0.6.5` (ventana, listas, tablas y formularios).

## Funciones disponibles

Versión instalable para Windows de 64 bits.

- Interfaz de escritorio integrada con Django (`0.11.0`) y SQLite local, sin instalar Python aparte ni depender de internet para operar.
- Acceso por usuario y rol; catálogo, inventario, compras, ventas, devoluciones, caja, consignaciones y taller con liquidación diaria y descuentos.
- Notificaciones rápidas de inventario y avisos operativos desde la barra superior.
- Copias de seguridad SQLite descargables para respaldo externo y recuento mensual consolidado en `.xlsx`.
- Datos separados de la instalación, instancia única y búsqueda de actualizaciones desde Inicio para el dueño.
- Verificación criptográfica de paquetes y respaldo local antes de migraciones pendientes.

Aún están pendientes impresión ESC/POS y restaurar copias externas directamente desde la interfaz.
