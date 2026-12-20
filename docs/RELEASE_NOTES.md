# Punto Moto 0.6.5

## Cambios de esta versión

- **Ventana:** recuerda su tamaño y si estaba maximizada, no se sale de la pantalla y se puede arrastrar o maximizar con doble clic desde la barra superior.
- **Listas:** al maximizar, estirar o restaurar la ventana se conserva la página que estabas viendo.
- **Tablas y paneles sin cortes** desde `640×500`: en ventanas angostas, los datos de apoyo pasan a una segunda línea o a la ficha.
- **Formularios y avisos:** los campos con error se marcan en rojo, el cursor va al primero y las notificaciones se cierran al cambiar de pantalla.
- **Textos más claros** en mensajes, fechas y pantalla de conexión.
- **Versión correcta:** la barra de estado muestra la versión del programa instalado.

Incluye las mejoras de `0.6.4` (panel de notificaciones y diseño adaptable).

## Funciones disponibles

Versión instalable para Windows de 64 bits.

- Interfaz de escritorio integrada con Django (`0.11.0`) y SQLite local, sin instalar Python aparte ni depender de internet para operar.
- Acceso por usuario y rol; catálogo, inventario, compras, ventas, devoluciones, caja, consignaciones y taller con liquidación diaria y descuentos.
- Notificaciones rápidas de inventario y avisos operativos desde la barra superior.
- Copias de seguridad SQLite descargables para respaldo externo y recuento mensual consolidado en `.xlsx`.
- Datos separados de la instalación, instancia única y búsqueda de actualizaciones desde Inicio para el dueño.
- Verificación criptográfica de paquetes y respaldo local antes de migraciones pendientes.

Aún están pendientes impresión ESC/POS y restaurar copias externas directamente desde la interfaz.
