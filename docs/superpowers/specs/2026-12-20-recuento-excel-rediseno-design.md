# Rediseño del recuento mensual en Excel

Fecha: 2026-12-20 · Responsable: frontend (Juan)

## Para qué

El dueño descarga el recuento mensual (`Resumen de ventas → Descargar recuento (.xlsx)`) para revisar cómo le fue en el mes y guardarlo o mostrarlo. Hoy el archivo tiene tablas con los colores de Punto Moto, pero se ve plano: sin logo, sin gráficas y sin forma de saber si el mes fue mejor o peor que el anterior. El objetivo es que al abrirlo se entienda el mes de un vistazo.

## Metas

1. **Logo y portada:** la primera hoja abre con el logo de Punto Moto, el nombre del negocio, el mes y los indicadores grandes.
2. **Gráficas:** ventas netas por día, ventas por tipo de producto y cobro en efectivo frente a transferencia.
3. **Tablas más pulidas:** encabezados, totales, anchos, alineación y preparación para imprimir consistentes en las 5 hojas.
4. **Comparación con el mes anterior:** cada indicador principal muestra la diferencia con el mes anterior («▲ 12 % frente a octubre»).

## Fuera de alcance

- **Utilidad estimada:** necesita el costo de lo vendido, que `GET /reports/monthly` no entrega. Se pide aparte al backend.
- Gráficas nativas de Excel (editables): se descartaron (ver Enfoques).
- PDF del recuento.
- Cambios en el backend: todo sale de `GET /reports/monthly`, que ya existe.

## Lo que no debe pasar

- Que Excel diga que el archivo está dañado o pida repararlo.
- Que falle la descarga porque el mes anterior no tiene datos o no se pudo consultar: en ese caso el recuento sale igual, sin comparación.
- Que las cifras de las tablas dejen de ser números (deben poder sumarse y filtrarse en Excel).

## Enfoques considerados

| Enfoque | A favor | En contra |
|---|---|---|
| **A. Gráficas como imágenes (elegido)** | Mismo estilo que el programa; se ven igual en Excel, Google Sheets y LibreOffice; usa la librería actual (`write-excel-file` 4.1.1 ya inserta imágenes por hoja) | No son editables ni muestran el valor al pasar el ratón |
| B. Gráficas nativas de Excel | Editables, interactivas | Hay que inyectar a mano el XML de las gráficas en el `.xlsx`; un error deja el archivo «dañado» y aquí no hay Excel para comprobarlo |
| C. Barras con caracteres en las celdas | Muy simple | Se ve tosco junto a un diseño cuidado |

El dueño eligió **A** más la comparación con el mes anterior.

## Diseño

### Datos

- Se consulta `GET /reports/monthly?month=M` y, en paralelo, el mes anterior (`M-1`). Si el anterior falla, se sigue sin comparación.
- Comparación: `(actual − anterior) / anterior`. Si el anterior es 0, no se muestra porcentaje («sin datos de octubre»). Las salidas (gastos, retiros, compras) se pintan al revés: subir es ámbar, no verde.

### Hoja 1 · «Resumen del mes» (portada)

```text
┌──────────────────────────────────────────────────────────────┐
│ [logo]  PUNTO MOTO                                           │  banda negra
│         Recuento mensual · Noviembre de 2026                 │
│         NIT … · Tel. … · Dirección     1 al 30 de noviembre  │
├──────────────┬──────────────┬──────────────┬─────────────────┤
│ VENTA NETA   │ COBRADO      │ GASTOS CAJA  │ COMPRAS         │  tarjetas
│ $ 12.480.000 │ $ 12.100.000 │ $ 820.000    │ $ 6.300.000     │
│ ▲ 12 % vs oct│ ▲ 9 % vs oct │ ▼ 4 % vs oct │ ▲ 20 % vs oct   │
├──────────────┴──────────────┴──────────────┴─────────────────┤
│  [gráfica: venta neta por día, columnas]                     │
├───────────────────────────────┬──────────────────────────────┤
│  [gráfica: por tipo, barras]  │ [gráfica: efectivo / transf.]│
├───────────────────────────────┴──────────────────────────────┤
│ VENTAS Y DEVOLUCIONES │ MEDIOS DE PAGO Y CAJA                │  tablas actuales,
│ TALLER MECÁNICO       │ COMPRAS Y CONSIGNACIONES             │  con columna «Mes anterior»
└──────────────────────────────────────────────────────────────┘
```

### Hojas 2 a 5

«Por día», «Tipos y servicios», «Productos vendidos» y «Por reponer» conservan su contenido. Se unifican banda superior, encabezados fijos al desplazarse, totales, formato de pesos y orientación de impresión. «Productos vendidos» marca los 10 primeros.

### Gráficas

- Se dibujan como SVG con funciones puras (comprobables en pruebas) y se convierten a PNG en el navegador con `canvas` al doble de resolución para que se vean nítidas.
- Colores de la marca: negro `#141517`, lima `#D4E157`, oliva `#4A5700` y grises. Valores en pesos con puntos.
- Sin datos en el mes: la gráfica muestra «Sin ventas en este mes» en lugar de quedar vacía.
- Por tipo: los 8 tipos con más venta; el resto se suma en «Otros».

### Logo

`frontend/public/logo.png` (480×469). Se carga con `fetch` y se reduce a 120 px para que el archivo no pese de más.

### Pruebas

- Funciones puras: SVG de cada gráfica (barras, etiquetas, caso vacío), comparación (subida, bajada, anterior en cero, sin anterior) y hojas construidas.
- `exportarRecuentoMensual`: consulta los dos meses y sigue si el anterior falla. La conversión a PNG se simula en las pruebas (jsdom no tiene `canvas`).
- Revisión a mano: abrir el `.xlsx` generado y comprobar que no pide reparación.

## Lo que decide quien lo construya

Tamaños exactos de las gráficas y de las filas, tipografía de las etiquetas de las gráficas y el reparto final de las tarjetas, siempre dentro de la retícula de la hoja.
