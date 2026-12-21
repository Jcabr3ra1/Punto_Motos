# Punto Moto 0.6.10

## Cambios de esta versión

- **«Guardar y recibir» la compra en un solo paso:** cuando la mercancía ya llegó, el botón principal guarda la compra y la entra al inventario de una vez, con el abono si se entrega. «Guardar borrador» queda para los pedidos que no han llegado. Un doble clic no recibe la compra dos veces. Al recibir una compra nueva se muestra qué precios subieron.
- **Crear el producto que falta sin salir de la compra:** si el buscador no lo encuentra, ofrece «Crear … como producto nuevo» con lo escrito, y también está el enlace «Crear producto nuevo». Sus unidades entran al recibir la compra y queda como una línea más.
- **Tipo, marca y moto nuevos desde el producto:** junto a cada desplegable hay un «+ Nuevo» que los crea ahí mismo, sin ir a Configuración. Lo creado queda elegido. También funciona en el inventario inicial.
- **«Ajustar existencia» desde la ficha del producto** (solo el dueño), con el producto ya elegido.
- **Arreglo:** «Cancelar» al crear un proveedor dentro de una compra vuelve a la compra en vez de cerrarla.
- La ayuda del precio de venta dice «sin decimales: 25.000», igual que la del costo.

## Cambios de la versión 0.6.9

- **Productos con sus unidades:** al crear un producto se escriben las unidades que hay hoy (hasta 10.000) y quedan en el inventario. Ya no hay que ir a Movimientos para subirlas. Si el número no se entiende, el producto no se crea y se avisa junto al campo.
- **Excel con diseño en todas las descargas:** ventas, cajas, liquidaciones, productos y resumen salen con el mismo estilo del recuento mensual:
  - Banda con el período y la fecha de descarga, encabezados fijos con filtros y filas alternas.
  - Pesos con puntos y negativos en rojo.
  - Los estados van en color: anuladas, «Faltaron» y «Sobraron».
  - Las fechas son fechas de Excel, así que se ordenan y filtran bien.
  - La fila TOTAL suma lo que deja ver el filtro.
  - Al imprimir, todo el ancho cabe en una página y el encabezado se repite en cada hoja.
- **Registro de ventas en el recuento mensual:** una hoja nueva con cada recibo del mes, con fecha, hora, cliente, quién vendió, referencias, servicios, estado y total. Las anuladas se ven, pero no suman. Si no se pudieron traer todas las ventas, el recuento no se descarga a medias: se muestra el error.
- **Exportar Excel avisa si falla:** antes un fallo pasaba en silencio. Con más de 10.000 registros pide elegir un período más corto.

## Cambios de la versión 0.6.8

- **Se quita la consignación:** desaparecen del menú los locales, las entregas, los reportes y los pagos de locales.
  - **Al actualizar se borran esos datos.** Si se necesitan, hay que sacar una copia de seguridad antes de instalar esta versión.
  - Las entregas y devoluciones que ya estaban en el kárdex y los pagos que ya estaban en la caja se conservan, así que las existencias y las cajas cerradas no cambian.
  - Lo que hoy tenga un local queda fuera de la existencia. Si vuelve, se entra con un ajuste.
- **Recuento mensual renovado:**
  - La portada trae el logo y cuatro cifras: venta neta, cobrado, gastos de caja y compras. Cada una se compara con el mes anterior: en verde si mejoró y en ámbar si empeoró.
  - Tres gráficas: venta de cada día, venta por tipo de producto y efectivo frente a transferencia.
  - Las tablas muestran la columna «Mes anterior».
  - Los 10 productos que más recaudaron van resaltados.
- **Abrir carpeta:** al terminar una descarga, el aviso dice en qué carpeta quedó el archivo y tiene el botón «Abrir carpeta», que muestra el archivo en el Explorador.
- **Aviso en todas las descargas:** cada «Exportar Excel» y la copia de seguridad muestran el aviso, no solo el recuento mensual.
- **Copia de seguridad:** la pantalla explica que el archivo `.sqlite3` no se abre con Excel: hay que guardarlo tal cual porque sirve para recuperar todos los datos.
- **Puntos de miles en todo el dinero:** caja, abonos, compras, servicios, productos, devoluciones y venta muestran la cifra como `1.250.000` mientras se escribe.
- **Arreglo:** «Efectivo que entrega el cliente» vuelve a verse grande y en negrita (se había perdido en la 0.6.7).
- **Inicio de sesión:** el límite de intentos fallidos se cuenta por usuario y no por equipo. Así, los errores de una persona no bloquean a las demás de la misma caja.

## Cambios de la versión 0.6.7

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
- Acceso por usuario y rol; catálogo, inventario, compras, ventas, devoluciones, caja y taller con liquidación diaria y descuentos.
- Notificaciones rápidas de inventario y avisos operativos desde la barra superior.
- Copias de seguridad SQLite descargables para respaldo externo y recuento mensual consolidado en `.xlsx`.
- Datos separados de la instalación, instancia única y búsqueda de actualizaciones desde Inicio para el dueño.
- Verificación criptográfica de paquetes y respaldo local antes de migraciones pendientes.

Aún están pendientes impresión ESC/POS y restaurar copias externas directamente desde la interfaz.
