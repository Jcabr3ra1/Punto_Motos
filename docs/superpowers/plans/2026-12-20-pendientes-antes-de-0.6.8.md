# Pendientes antes de la 0.6.8: implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Entregar en una sola versión el rediseño del recuento mensual en Excel, los puntos de miles en todos los campos de dinero, el aviso en todas las descargas con botón «Abrir carpeta» y la explicación de la copia de seguridad.

**Architecture:** Todo es frontend React salvo el botón «Abrir carpeta», que necesita que Tauri observe las descargas del WebView (`on_download`) y exponga un comando que abre el Explorador en el archivo descargado. Las gráficas son SVG generados por funciones puras y convertidos a PNG con `canvas`; `write-excel-file` 4.1.1 las inserta como imágenes por hoja.

**Tech Stack:** React 19 + TypeScript + Vitest, `write-excel-file/browser` 4.1.1, Tauri 2 (Rust).

**Spec:** `docs/superpowers/specs/2026-12-20-recuento-excel-rediseno-design.md` (rediseño del Excel). El resto lo pidió el dueño en la conversación del 2026-12-20: «hagamos todos los apartados antes de publicar».

## Global Constraints

- Textos de la interfaz y del Excel en español, con el tono de los existentes.
- Pesos enteros, sin decimales; formato visible `1.250.000`.
- CSP de producción: `img-src 'self' data:` y `connect-src 'self' ...`. Las imágenes de las gráficas se cargan como `data:image/svg+xml`, **no** como `blob:` (la CSP lo bloquearía).
- No cambiar identificador, rutas de datos ni la clave de actualizaciones (AGENTS.md).
- Rust no compila en esta máquina (Control de aplicaciones de Windows). La tarea 5 se comprueba con el workflow «Instalador de Windows» lanzado a mano sobre la rama.

## Review Focus

1. Mes anterior sin datos o con error 500: el recuento se descarga igual y sin comparación.
2. Mes sin ventas: las gráficas muestran «Sin ventas en este mes», no un lienzo vacío ni NaN.
3. Nombres de tipo largos o con `&`, `<`: el SVG los escapa y recorta («Lubricantes y aditivos…»).
4. Campo de dinero que el formulario guarda como número: borrar todo deja `0` o vacío según el campo, sin `NaN`.
5. Descarga cancelada o fallida en el WebView: el aviso no ofrece «Abrir carpeta» de un archivo que no existe.

---

### Task 1: Puntos de miles en todos los campos de dinero

**Files:**
- Create: `frontend/src/components/EntradaDePesos.tsx` (input suelto, para celdas de tabla)
- Modify: `frontend/src/components/CampoDePesos.tsx` (usa `EntradaDePesos` dentro de `CampoPersonalizado`)
- Modify (dinero, no cantidades): `pages/caja/CajaDeHoy.tsx` (apertura, «Valor», «Efectivo contado»), `pages/compras/FormularioDeAbono.tsx` («Valor»), `pages/compras/RecibirCompra.tsx` («Valor del abono»), `pages/compras/FormularioDeCompra.tsx` (costo por unidad), `pages/consignacion/Entregas.tsx` (valor pactado), `pages/consignacion/PagosDeLocales.tsx` («Valor»), `pages/configuracion/taller/TiposDeServicio.tsx` («Mano de obra sugerida»), `pages/productos/FormularioDeProducto.tsx` («Costo», «Precio de venta»), `pages/venta/FormularioDeDevolucion.tsx` («Reembolso por transferencia»), `pages/venta/Vender.tsx` (precio y mano de obra del dueño)
- Test: `frontend/src/components/CampoDePesos.test.tsx` y las pruebas de cada pantalla que esperan valores numéricos

**Interfaces:**
- Produces: `EntradaDePesos(props: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'|'value'|'onChange'|'inputMode'> & { valor: string; onCambiar: (digitos: string) => void })`. `CampoDePesos` mantiene su firma.

- [ ] Prueba: `EntradaDePesos` con `aria-label="Precio de Aceite"` muestra `25.000` para `valor="25000"` y llama `onCambiar('250000')` al escribir `0`.
- [ ] Ver que falla; extraer `EntradaDePesos` de `CampoDePesos` (misma lógica de cursor); ver que pasa.
- [ ] Cambiar cada campo de la lista. Donde el estado es número: `valor={String(n)}` y `onCambiar={(d) => set(Number(d) || 0)}`; donde es texto, pasar el texto. Las cantidades (unidades) no cambian.
- [ ] Actualizar las pruebas que esperan `toHaveValue(25000)` en esos campos a `toHaveValue('25.000')`. `npm test`, `npm run lint`, `npx tsc -b` en verde.
- [ ] Commit `feat(frontend): todos los campos de dinero muestran puntos de miles`.

### Task 2: Aviso en todas las descargas y explicación de la copia

**Files:**
- Modify: `frontend/src/utilidades/excel.ts` (`exportarExcel` avisa al terminar), `frontend/src/pages/configuracion/CopiasDeSeguridad.tsx`
- Test: `frontend/src/utilidades/excel.test.ts`, `frontend/src/pages/configuracion/CopiasDeSeguridad.test.tsx`

**Interfaces:**
- Consumes: `avisarDescarga(titulo: string, nombreArchivo: string)` de `components/avisos.ts`.
- Produces: `exportarExcel(nombreArchivo, hojas): Promise<string>` (devuelve el nombre con `.xlsx`).

- [ ] Prueba: tras `exportarExcel('ventas-2026-11', …)` hay un aviso «Excel descargado» con `ventas-2026-11.xlsx`.
- [ ] Prueba: al descargar la copia aparece el aviso «Copia de seguridad descargada» con el nombre del archivo, y la página dice «El archivo termina en .sqlite3 y no se abre con Excel: guárdalo tal cual; sirve para recuperar todos los datos.»
- [ ] Implementar; pruebas, lint y tipos en verde; commit `feat(frontend): avisa en todas las descargas y explica la copia de seguridad`.

### Task 3: Datos del recuento: mes anterior y comparación

**Files:**
- Create: `frontend/src/utilidades/recuento/comparacion.ts`
- Modify: `frontend/src/pages/venta/ResumenDeVentas.tsx`
- Test: `frontend/src/utilidades/recuento/comparacion.test.ts`, `frontend/src/pages/venta/ResumenDeVentas.test.tsx`

**Interfaces:**
- Produces:
  - `mesAnterior(month: string): string` — `'2026-01'` → `'2025-12'`.
  - `type Variacion = { porcentaje: number | null; sentido: 'sube' | 'baja' | 'igual' }`
  - `variacion(actual: number, anterior: number | undefined): Variacion` — `porcentaje` redondeado a entero; `null` si `anterior` es `undefined` o `0`.
  - `textoVariacion(v: Variacion, mesAnteriorNombre: string): string` — `'▲ 12 % frente a octubre'`, `'▼ 4 % frente a octubre'`, `'= igual que octubre'`, `'Sin datos de octubre'`.
  - `exportarRecuentoMensual(reporte: MonthlyReport, anterior: MonthlyReport | null): Promise<string>`.

- [ ] Pruebas de `mesAnterior` (enero → diciembre del año anterior), `variacion` (100→112 sube 12; 100→96 baja 4; 0→50 null; undefined → null; 50→50 igual) y `textoVariacion`.
- [ ] Prueba en `ResumenDeVentas`: con `GET /reports/monthly?month=2026-09` en 500, `exportarRecuentoMensual` se llama con `(reporteOctubre, null)` y aparece el aviso de descarga.
- [ ] Implementar: `Promise.allSettled` de los dos meses; el actual es obligatorio, el anterior opcional. Commit.

### Task 4: Gráficas, logo y hojas rediseñadas

**Files:**
- Create: `frontend/src/utilidades/recuento/graficas.ts` (SVG puros), `frontend/src/utilidades/recuento/imagenes.ts` (SVG→PNG y logo, solo navegador)
- Modify: `frontend/src/utilidades/excelMensual.ts`
- Test: `frontend/src/utilidades/recuento/graficas.test.ts`, `frontend/src/utilidades/excelMensual.test.ts`

**Interfaces:**
- Produces:
  - `type Grafica = { svg: string; ancho: number; alto: number; titulo: string }`
  - `graficaVentasPorDia(daily: MonthlyReport['daily'], month: string): Grafica` — columnas de `net_total` por cada día del mes (días sin ventas en 0), 900×260.
  - `graficaPorTipo(categories: MonthlyReport['categories']): Grafica` — barras horizontales de `total`, 8 primeros + «Otros», 440×260.
  - `graficaMediosDePago(efectivo: number, transferencia: number): Grafica` — dos barras con valor y porcentaje, 440×260.
  - `svgAPng(g: Grafica, escala = 2): Promise<Blob>`; `cargarLogo(lado = 120): Promise<Blob | null>` (`null` si falla el `fetch`).
  - `construirHojasMensuales(reporte, anterior: MonthlyReport | null, imagenes: ImagenesDelRecuento | null): HojaConstruida[]` con `type ImagenesDelRecuento = { logo: Blob | null; porDia: Blob; porTipo: Blob; medios: Blob }`.

- [ ] Pruebas de gráficas: el SVG tiene una barra por día del mes (30 en noviembre), escapa `&`/`<` en nombres, recorta nombres de más de 22 caracteres con «…», suma «Otros» cuando hay más de 8 tipos, y sin datos contiene «Sin ventas en este mes» y ningún `NaN`.
- [ ] Pruebas de hojas: la hoja «Resumen del mes» tiene las 4 tarjetas (Venta neta, Cobrado, Gastos de caja, Compras) con su texto de variación; con `anterior = null` dice «Sin datos de …»; trae 4 imágenes ancladas (logo y 3 gráficas) cuando `imagenes` no es nulo y ninguna cuando es nulo; las cifras siguen siendo `type: Number`. «Productos vendidos» resalta las 10 primeras filas.
- [ ] Implementar. Colores del spec (`#141517`, `#D4E157`, `#4A5700`, grises). Las imágenes se cargan con `data:image/svg+xml;charset=utf-8,` + `encodeURIComponent(svg)` (CSP). En `exportarRecuentoMensual`, si generar una imagen falla, se exporta sin imágenes en vez de fallar.
- [ ] Generar un `.xlsx` real con un script de Node sobre datos de ejemplo y abrirlo con `openpyxl` para comprobar que se lee sin errores y trae 4 imágenes en la primera hoja.
- [ ] Commit `feat(frontend): rediseña el recuento mensual con logo, gráficas y comparación`.

### Task 5: «Abrir carpeta» en el aviso de descarga (escritorio)

**Files:**
- Create: `desktop/src-tauri/src/downloads.rs`
- Modify: `desktop/src-tauri/src/lib.rs`, `desktop/src-tauri/build.rs`, `desktop/src-tauri/tauri.conf.json` (ventana `main` con `"create": false`), `desktop/src-tauri/capabilities/main.json`, `frontend/src/components/avisos.ts`, `frontend/src/components/AvisosFlotantes.tsx`, `frontend/src/desktop/` (escucha del evento)
- Test: `cargo test` (en el workflow) y `frontend/src/components/AvisosFlotantes.test.tsx`

**Interfaces:**
- Rust: la ventana `main` se crea en `setup` con `WebviewWindowBuilder::from_config(...)?.on_download(...)`. En `DownloadEvent::Finished { path: Some(p), success: true, .. }` se guarda `p` en `Downloads(Mutex<HashSet<PathBuf>>)` y se emite `descarga-terminada` con `{ ruta: String, nombre: String }`. Siempre devuelve `true` (no cambia a dónde se descarga).
- Comando `show_download(window, state, ruta: String) -> Result<(), String>`: solo ventana `main`; solo rutas presentes en `Downloads`; abre `explorer /select,<ruta>`. Cualquier otra ruta: error «Archivo no reconocido».
- Frontend: `avisarDescarga` acepta una acción opcional; en escritorio, al llegar `descarga-terminada` con el mismo nombre que un aviso visible, ese aviso muestra el botón «Abrir carpeta» y su detalle cambia a la ruta real.

- [ ] Prueba Rust: `Downloads::reveal_allowed` acepta una ruta registrada y rechaza otra.
- [ ] Prueba frontend: un aviso al que se le asocia la ruta muestra «Abrir carpeta» y al pulsarlo llama `invoke('show_download', { ruta })`; sin ruta, no hay botón.
- [ ] Implementar; permisos `allow-show-download`, `core:event:allow-listen` y `core:event:allow-unlisten` en `capabilities/main.json`.
- [ ] Lanzar el workflow a mano sobre la rama (`gh workflow run release.yml --ref <rama>`) y comprobar que compila y pasan `cargo test` y la prueba de Django empaquetado. Commit.

### Task 6: Versión 0.6.8

- [ ] Integrar PR #57 y los PR de las tareas 1 a 5.
- [ ] Subir a 0.6.8 los 5 archivos de versión y actualizar `docs/RELEASE_NOTES.md`.
- [ ] Etiqueta `v0.6.8`, esperar el workflow, descargar el instalador público y comprobar la huella contra `SHA256SUMS.txt`.
