import writeXlsxFile, { type CellObject, type Image, type Row } from 'write-excel-file/browser'
import type { MonthlyReport, Sale } from '../api/types'
import {
  AMBAR_TINTA,
  BORDE,
  CARBON,
  CARBON_SUAVE,
  CEBRA,
  CREMA,
  FORMATO_ENTERO,
  FORMATO_FECHA,
  FORMATO_HORA,
  FORMATO_PESOS,
  LIMA,
  LIMA_SUAVE,
  PAPEL,
  TINTA_SUAVE,
  VERDE_TINTA,
  bordeCaja,
  encabezadoBanner,
  etiquetaDeEstado,
  filaSeparadora,
  filaTablaEncabezado,
  formula,
  numero,
  pesos,
  rangoDeFiltro,
  rasgosDeExcel,
  rellenoSpanned,
  seccionTitulo,
  serialDeExcel,
  texto,
  type OpcionesDeHoja,
} from './excelEstilo'
import { diaEnColombia } from './fechas'
import { mesAnterior, textoVariacion, variacion, type Variacion } from './recuento/comparacion'
import { graficaMediosDePago, graficaPorTipo, graficaVentasPorDia } from './recuento/graficas'
import { cargarLogo, svgAPng } from './recuento/imagenes'

// Los 10 productos que más recaudaron llevan el nombre en negrita y una franja lima a la izquierda.
const TOP_PRODUCTOS = 10

const MESES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
]

/** `"2026-11"` → `"Noviembre de 2026"`. */
export function tituloMes(month: string): string {
  const [anio, mes] = month.split('-')
  const indice = Number(mes) - 1
  const nombre = MESES[indice]
  if (!nombre) return month
  return `${nombre.charAt(0).toUpperCase() + nombre.slice(1)} de ${anio}`
}

/** Cómo se nombra el mes anterior en la portada: «octubre», o «diciembre de 2026» si cambia el año. */
function nombreDelMesAnterior(month: string): string {
  const anterior = mesAnterior(month)
  const nombre = MESES[Number(anterior.slice(5, 7)) - 1]
  return anterior.slice(0, 4) === month.slice(0, 4) ? nombre : `${nombre} de ${anterior.slice(0, 4)}`
}

/** Verde si el cambio es bueno, ámbar si es malo; en los gastos, que bajen es lo bueno. */
function colorDeVariacion(v: Variacion, esGasto: boolean): string {
  if (v.sentido === 'sube') return esGasto ? AMBAR_TINTA : VERDE_TINTA
  if (v.sentido === 'baja') return esGasto ? VERDE_TINTA : AMBAR_TINTA
  return TINTA_SUAVE
}

interface Tarjeta {
  etiqueta: string
  valor: (r: MonthlyReport) => number
  esGasto: boolean
}

const TARJETAS: Tarjeta[] = [
  { etiqueta: 'VENTA NETA', valor: (r) => r.sales.net_total, esGasto: false },
  { etiqueta: 'COBRADO', valor: (r) => r.sales.cash_total + r.sales.transfer_total, esGasto: false },
  { etiqueta: 'GASTOS DE CAJA', valor: (r) => r.cash.expenses_total, esGasto: true },
  { etiqueta: 'COMPRAS RECIBIDAS', valor: (r) => r.purchases.received_total, esGasto: true },
]

// Portada en 7 columnas: A | B C | D (separador) | E | F G. Las tarjetas ocupan A, B:C, E y F:G.
const COLUMNAS_PORTADA = [{ width: 30 }, { width: 14 }, { width: 14 }, { width: 3 }, { width: 30 }, { width: 14 }, { width: 14 }]
const POSICION_TARJETAS = [
  { columna: 0, ancho: 1 },
  { columna: 1, ancho: 2 },
  { columna: 4, ancho: 1 },
  { columna: 5, ancho: 2 },
]

/** Una fila de la portada con una celda por tarjeta (cada una con su `columnSpan`) y el separador en D. */
function filaDeTarjetas(celdaDe: (indice: number, separada: boolean) => CellObject, alto: number): Row {
  const fila: Row = Array.from({ length: 7 }, () => null)
  fila[3] = texto('', { height: alto })
  POSICION_TARJETAS.forEach(({ columna, ancho }, indice) => {
    // Las tarjetas pegadas a otra (B:C y F:G) llevan un borde blanco grueso que las separa.
    const separada = columna === 1 || columna === 5
    fila[columna] = { ...celdaDe(indice, separada), ...(ancho > 1 ? { columnSpan: ancho } : {}), height: alto }
  })
  return fila
}

function bordeDeTarjeta(separada: boolean): Partial<CellObject> {
  return separada ? { leftBorderColor: PAPEL, leftBorderStyle: 'thick' } : {}
}

type Formato = 'pesos' | 'entero'

interface FilaDeTabla {
  etiqueta: string
  valor: (r: MonthlyReport) => number
  formato: Formato
  destacada?: boolean
}

function celdasDeTabla(fila: FilaDeTabla, indice: number, reporte: MonthlyReport, anterior: MonthlyReport | null): CellObject[] {
  const fondo = fila.destacada ? LIMA_SUAVE : indice % 2 === 0 ? PAPEL : CEBRA
  const estilo: Partial<CellObject> = {
    backgroundColor: fondo,
    ...bordeCaja,
    height: 21,
    ...(fila.destacada ? { fontWeight: 'bold' as const, topBorderColor: CARBON, topBorderStyle: 'thin' as const } : {}),
  }
  const formato = fila.formato === 'pesos' ? FORMATO_PESOS : FORMATO_ENTERO
  return [
    texto(fila.etiqueta, { ...estilo, align: 'left', indent: 1 }),
    numero(fila.valor(reporte), formato, estilo),
    anterior
      ? numero(fila.valor(anterior), formato, { ...estilo, fontWeight: undefined, textColor: TINTA_SUAVE })
      : texto('—', { ...estilo, fontWeight: undefined, align: 'right', textColor: TINTA_SUAVE }),
  ]
}

function encabezadoDeTabla(titulo: string): CellObject[] {
  const estilo = { fontWeight: 'bold' as const, textColor: '#FFFFFF', backgroundColor: CARBON, height: 23 }
  return [
    texto(titulo, { ...estilo, indent: 1 }),
    texto('Este mes', { ...estilo, align: 'right' }),
    texto('Mes anterior', { ...estilo, align: 'right', textColor: '#C9CCC2' }),
  ]
}

/** Dos tablas lado a lado (A:C y E:G) con la misma cantidad de filas. */
function tablasParalelas(
  izquierda: { titulo: string; filas: FilaDeTabla[] },
  derecha: { titulo: string; filas: FilaDeTabla[] },
  reporte: MonthlyReport,
  anterior: MonthlyReport | null,
): Row[] {
  const separador = () => texto('', { height: 21 })
  const filas: Row[] = [[...encabezadoDeTabla(izquierda.titulo), separador(), ...encabezadoDeTabla(derecha.titulo)]]
  const total = Math.max(izquierda.filas.length, derecha.filas.length)
  for (let i = 0; i < total; i++) {
    const lado = (fila: FilaDeTabla | undefined) =>
      fila ? celdasDeTabla(fila, i, reporte, anterior) : [separador(), separador(), separador()]
    filas.push([...lado(izquierda.filas[i]), separador(), ...lado(derecha.filas[i])])
  }
  return filas
}

// Una gráfica de 230 px de alto ocupa una fila de 173 puntos (0,75 pt por píxel).
const ALTO_FILA_GRAFICA = 173
const ANCHO_LOGO = 64
// La columna A mide unos 215 px (7 px por carácter + 5): el logo va centrado en ella.
const LOGO_DESDE_LA_IZQUIERDA = 75

function imagen(contenido: Blob, ancho: number, alto: number, fila: number, columna: number, titulo: string, extra: Partial<Image> = {}): Image {
  return { content: contenido, contentType: 'image/png', width: ancho, height: alto, dpi: 96, anchor: { row: fila, column: columna }, title: titulo, ...extra }
}

function construirHojaResumen(reporte: MonthlyReport, anterior: MonthlyReport | null, imagenes: ImagenesDelRecuento | null) {
  const negocioNombre = (reporte.business.name.trim() || 'PUNTO MOTO').toUpperCase()
  const mes = tituloMes(reporte.month)
  const datosNegocio = [
    reporte.business.tax_id ? `NIT/CC ${reporte.business.tax_id}` : '',
    reporte.business.phone ? `Tel. ${reporte.business.phone}` : '',
    reporte.business.address,
  ]
    .filter(Boolean)
    .join(' · ')
  const subtitulo = [datosNegocio, `Período: ${reporte.date_from} a ${reporte.date_to}`].filter(Boolean).join('   |   ')
  const titulo = `${negocioNombre} — RECUENTO MENSUAL (${mes})`
  const mesComparado = nombreDelMesAnterior(reporte.month)
  const logo = imagenes?.logo ?? null
  const imagenesDeLaHoja: Image[] = []

  // Banner: con logo, la columna A queda oscura para el logo y el texto va de B a G.
  const banner: Row[] = logo
    ? [
        [
          texto('', { backgroundColor: CARBON, height: 34 }),
          ...rellenoSpanned(6, texto(titulo, { columnSpan: 6, fontSize: 14, fontWeight: 'bold', textColor: LIMA, backgroundColor: CARBON, height: 34 })),
        ],
        [
          texto('', { backgroundColor: CARBON_SUAVE, height: 22 }),
          ...rellenoSpanned(6, texto(subtitulo, { columnSpan: 6, fontSize: 10, textColor: '#F4F4EE', backgroundColor: CARBON_SUAVE, height: 22 })),
        ],
        [{ value: '', height: 10 }],
      ]
    : encabezadoBanner(titulo, subtitulo, 7)
  if (logo) {
    imagenesDeLaHoja.push(
      imagen(logo, ANCHO_LOGO, ANCHO_LOGO, 1, 1, 'Logo de Punto Moto', { offsetX: LOGO_DESDE_LA_IZQUIERDA, offsetY: 5 }),
    )
  }

  const variaciones = TARJETAS.map((t) => variacion(t.valor(reporte), anterior ? t.valor(anterior) : undefined))
  const estiloTarjeta = { backgroundColor: CREMA, indent: 1 }
  const tarjetas: Row[] = [
    filaDeTarjetas(
      (i, separada) =>
        texto(TARJETAS[i].etiqueta, {
          ...estiloTarjeta,
          ...bordeDeTarjeta(separada),
          fontSize: 9,
          fontWeight: 'bold',
          textColor: TINTA_SUAVE,
          topBorderColor: CARBON,
          topBorderStyle: 'medium',
        }),
      18,
    ),
    filaDeTarjetas(
      (i, separada) =>
        pesos(TARJETAS[i].valor(reporte), {
          ...estiloTarjeta,
          ...bordeDeTarjeta(separada),
          fontSize: 16,
          fontWeight: 'bold',
          align: 'left',
        }),
      30,
    ),
    filaDeTarjetas(
      (i, separada) =>
        texto(textoVariacion(variaciones[i], mesComparado), {
          ...estiloTarjeta,
          ...bordeDeTarjeta(separada),
          fontSize: 9,
          textColor: colorDeVariacion(variaciones[i], TARJETAS[i].esGasto),
          bottomBorderColor: BORDE,
          bottomBorderStyle: 'thin',
        }),
      18,
    ),
    [{ value: '', height: 12 }],
  ]

  const data: Row[] = [...banner, ...tarjetas]
  // Al imprimir, cada bloque empieza página en vez de partirse entre dos.
  const saltos: number[] = []

  if (imagenes) {
    // Venta por día a todo el ancho; debajo, tipos (A:C) y medios de pago (E:G).
    data.push([{ value: '', height: ALTO_FILA_GRAFICA }])
    imagenesDeLaHoja.push(imagen(imagenes.porDia, 800, 230, data.length, 1, 'Venta neta por día'))
    data.push([{ value: '', height: 10 }])
    saltos.push(data.length - 1)
    data.push([{ value: '', height: ALTO_FILA_GRAFICA }])
    imagenesDeLaHoja.push(imagen(imagenes.porTipo, 390, 230, data.length, 1, 'Venta por tipo de producto'))
    imagenesDeLaHoja.push(imagen(imagenes.medios, 390, 230, data.length, 5, 'Cobrado: efectivo y transferencia'))
    data.push([{ value: '', height: 12 }])
  }

  data.push(
    ...tablasParalelas(
      {
        titulo: 'VENTAS Y DEVOLUCIONES',
        filas: [
          { etiqueta: 'Ventas vigentes realizadas', valor: (r) => r.sales.count, formato: 'entero' },
          { etiqueta: 'Ventas anuladas', valor: (r) => r.sales.voided_count, formato: 'entero' },
          { etiqueta: 'Unidades de productos', valor: (r) => r.sales.products_quantity, formato: 'entero' },
          { etiqueta: 'Productos', valor: (r) => r.sales.products_total, formato: 'pesos' },
          { etiqueta: 'Servicios realizados', valor: (r) => r.sales.services_count, formato: 'entero' },
          { etiqueta: 'Servicios de taller', valor: (r) => r.sales.services_total, formato: 'pesos' },
          { etiqueta: 'Venta bruta antes de devoluciones', valor: (r) => r.sales.gross_total, formato: 'pesos' },
          { etiqueta: 'Devoluciones', valor: (r) => r.sales.returns_total, formato: 'pesos' },
          { etiqueta: 'VENTA NETA DEL MES', valor: (r) => r.sales.net_total, formato: 'pesos', destacada: true },
        ],
      },
      {
        titulo: 'MEDIOS DE PAGO Y CAJA',
        filas: [
          { etiqueta: 'Neto cobrado en efectivo', valor: (r) => r.sales.cash_total, formato: 'pesos' },
          { etiqueta: 'Neto cobrado por transferencia', valor: (r) => r.sales.transfer_total, formato: 'pesos' },
          { etiqueta: 'Jornadas de caja abiertas', valor: (r) => r.cash.sessions_count, formato: 'entero' },
          { etiqueta: 'Gastos registrados en caja', valor: (r) => r.cash.expenses_total, formato: 'pesos' },
          { etiqueta: 'Retiros del dueño', valor: (r) => r.cash.owner_withdrawals_total, formato: 'pesos' },
          { etiqueta: 'Entradas totales a caja', valor: (r) => r.cash.incoming_total, formato: 'pesos' },
          { etiqueta: 'Salidas totales de caja', valor: (r) => r.cash.outgoing_total, formato: 'pesos', destacada: true },
        ],
      },
      reporte,
      anterior,
    ),
    [{ value: '', height: 12 }],
  )
  if (imagenes) saltos.push(data.length - 1)
  data.push(
    ...tablasParalelas(
      {
        titulo: 'TALLER MECÁNICO',
        filas: [
          { etiqueta: 'Liquidaciones pagadas', valor: (r) => r.workshop.settlements_count, formato: 'entero' },
          { etiqueta: 'Mano de obra liquidada', valor: (r) => r.workshop.labor_total, formato: 'pesos' },
          { etiqueta: 'Pagado a mecánicos', valor: (r) => r.workshop.mechanic_paid_total, formato: 'pesos' },
          { etiqueta: 'Descuentos aplicados', valor: (r) => r.workshop.deductions_total, formato: 'pesos' },
          { etiqueta: 'Ganancia del taller (mano de obra)', valor: (r) => r.workshop.shop_share_total, formato: 'pesos', destacada: true },
        ],
      },
      {
        titulo: 'COMPRAS',
        filas: [
          { etiqueta: 'Compras recibidas en el mes', valor: (r) => r.purchases.received_count, formato: 'entero' },
          { etiqueta: 'Abonos pagados a proveedores', valor: (r) => r.purchases.payments_total, formato: 'pesos' },
          { etiqueta: 'Total compras recibidas', valor: (r) => r.purchases.received_total, formato: 'pesos', destacada: true },
        ],
      },
      reporte,
      anterior,
    ),
  )

  return {
    sheet: 'Resumen del mes',
    orientation: 'landscape' as const,
    showGridLines: false,
    columns: COLUMNAS_PORTADA,
    data,
    ...(saltos.length > 0 ? { saltos } : {}),
    ...(imagenesDeLaHoja.length > 0 ? { images: imagenesDeLaHoja } : {}),
  }
}

const COLUMNAS_REGISTRO = ['Recibo N.º', 'Fecha', 'Hora', 'Cliente', 'Teléfono', 'Vendió', 'Referencias', 'Servicios', 'Estado', 'Total']

/** Letras de las columnas del registro que entran en los totales. */
const COLUMNA_REFERENCIAS = 'G'
const COLUMNA_SERVICIOS = 'H'
const COLUMNA_ESTADO = 'I'
const COLUMNA_TOTAL = 'J'

/**
 * Suma de una columna en las filas visibles (las que deja el filtro de Excel) y vigentes: SUBTOTAL ignora las ocultas
 * fila por fila gracias a DESREF, y la comparación con «Vigente» deja fuera las anuladas.
 */
function sumaVisibleDeVigentes(funcion: 103 | 109, columna: string, primera: number, ultima: number): string {
  const rango = `${columna}${primera}:${columna}${ultima}`
  const estados = `${COLUMNA_ESTADO}${primera}:${COLUMNA_ESTADO}${ultima}`
  return `SUMPRODUCT(SUBTOTAL(${funcion},OFFSET(${columna}${primera},ROW(${rango})-ROW(${columna}${primera}),0)),--(${estados}="Vigente"))`
}

/** Cada recibo del mes, del primero al último. Las anuladas se ven, pero no suman. */
function construirHojaRegistroDeVentas(reporte: MonthlyReport, ventas: Sale[]) {
  const mes = tituloMes(reporte.month)
  const columnas = COLUMNAS_REGISTRO.length
  // Si al reunir las páginas llegó dos veces el mismo recibo, cuenta una.
  const unicas = [...new Map(ventas.map((v) => [v.id, v])).values()]
  const enOrden = unicas.sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at) || a.number - b.number)

  const filas: Row[] = enOrden.map((v, idx) => {
    const estilo = {
      backgroundColor: idx % 2 === 0 ? PAPEL : CEBRA,
      ...bordeCaja,
      height: 20,
      ...(v.is_voided ? { textColor: TINTA_SUAVE } : {}),
    }
    // Fecha y hora como números de Excel: se ordenan y filtran como fechas. La hora es la parte decimal del día.
    const dia = diaEnColombia(v.created_at)
    const instante = serialDeExcel(v.created_at)
    return [
      numero(v.number, '0', { ...estilo, align: 'left' }),
      dia ? numero(serialDeExcel(dia) ?? 0, FORMATO_FECHA, { ...estilo, align: 'left' }) : texto('', estilo),
      instante !== null ? numero(instante - Math.floor(instante), FORMATO_HORA, { ...estilo, align: 'center', indent: 0 }) : texto('', estilo),
      texto(v.customer?.name ?? 'Sin cliente', { ...estilo, indent: 1, ...(v.customer ? {} : { textColor: TINTA_SUAVE }) }),
      texto(v.customer?.phone ?? '', { ...estilo, indent: 1 }),
      texto(v.created_by, { ...estilo, indent: 1 }),
      numero(v.items_count, FORMATO_ENTERO, estilo),
      numero(v.services_count, FORMATO_ENTERO, estilo),
      // Solo la excepción lleva color: «Vigente» va en tinta suave para que «Anulada» resalte.
      v.is_voided ? etiquetaDeEstado('Anulada', 'rojo', estilo) : texto('Vigente', { ...estilo, align: 'center', textColor: TINTA_SUAVE }),
      pesos(v.total, estilo),
    ]
  })

  // Banda (3 filas) y encabezado: los recibos van de la fila 5 de Excel a la 4 + n.
  const filaEncabezado = 3
  const primera = filaEncabezado + 2
  const ultima = filaEncabezado + 1 + filas.length
  const estiloTotal = { fontWeight: 'bold' as const, backgroundColor: LIMA_SUAVE, ...bordeCaja, topBorderColor: CARBON, topBorderStyle: 'medium' as const, height: 22 }
  const filaTotal: Row = [
    texto('TOTAL', { ...estiloTotal, indent: 1 }),
    ...Array.from({ length: 5 }, () => texto('', estiloTotal)),
    formula(sumaVisibleDeVigentes(109, COLUMNA_REFERENCIAS, primera, ultima), FORMATO_ENTERO, estiloTotal),
    formula(sumaVisibleDeVigentes(109, COLUMNA_SERVICIOS, primera, ultima), FORMATO_ENTERO, estiloTotal),
    formula(sumaVisibleDeVigentes(103, COLUMNA_ESTADO, primera, ultima), '[=1]0" vigente";0" vigentes"', { ...estiloTotal, align: 'center', indent: 0 }),
    formula(sumaVisibleDeVigentes(109, COLUMNA_TOTAL, primera, ultima), FORMATO_PESOS, estiloTotal),
  ]

  return {
    sheet: 'Registro de ventas',
    orientation: 'landscape' as const,
    showGridLines: false,
    stickyRowsCount: 4,
    filaDeTitulos: filaEncabezado,
    ...(filas.length > 0 ? { filtro: rangoDeFiltro(filaEncabezado, filaEncabezado + filas.length, columnas) } : {}),
    columns: [{ width: 12 }, { width: 13 }, { width: 9 }, { width: 28 }, { width: 14 }, { width: 14 }, { width: 13 }, { width: 12 }, { width: 13 }, { width: 16 }],
    data: [
      ...encabezadoBanner(
        `REGISTRO DE VENTAS — ${mes.toUpperCase()}`,
        'Cada recibo del mes en orden · referencias: productos distintos del recibo · las anuladas no suman · el total sigue al filtro y es el del recibo, antes de devoluciones',
        columnas,
      ),
      filaTablaEncabezado(COLUMNAS_REGISTRO, ['left', 'left', 'center', 'left', 'left', 'left', 'right', 'right', 'center', 'right']),
      ...(filas.length > 0
        ? [...filas, filaSeparadora(), filaTotal]
        : [rellenoSpanned(columnas, texto('Sin ventas registradas en este mes.', { fontStyle: 'italic', textColor: TINTA_SUAVE, height: 22, indent: 1 }))]),
    ],
  }
}

function construirHojaPorDia(reporte: MonthlyReport) {
  const mes = tituloMes(reporte.month)
  const filas: Row[] = reporte.daily.map((dia, idx) => {
    const fondo = idx % 2 === 0 ? PAPEL : CEBRA
    return [
      numero(serialDeExcel(dia.date) ?? 0, FORMATO_FECHA, { backgroundColor: fondo, ...bordeCaja, height: 20, align: 'left' }),
      numero(dia.sales_count, FORMATO_ENTERO, { backgroundColor: fondo, ...bordeCaja, height: 20 }),
      pesos(dia.gross_total, { backgroundColor: fondo, ...bordeCaja, height: 20 }),
      pesos(dia.returns_total, { backgroundColor: fondo, ...bordeCaja, height: 20 }),
      pesos(dia.net_total, { backgroundColor: fondo, fontWeight: 'bold', ...bordeCaja, height: 20 }),
    ]
  })

  if (filas.length === 0) {
    filas.push(
      rellenoSpanned(5, texto('Sin ventas registradas en este mes.', { fontStyle: 'italic', textColor: TINTA_SUAVE, height: 22 })),
    )
  } else {
    const totalVentas = reporte.daily.reduce((s, d) => s + d.sales_count, 0)
    const totalBruto = reporte.daily.reduce((s, d) => s + d.gross_total, 0)
    const totalDev = reporte.daily.reduce((s, d) => s + d.returns_total, 0)
    const totalNeto = reporte.daily.reduce((s, d) => s + d.net_total, 0)
    filas.push([
      texto('TOTAL DEL MES', { fontWeight: 'bold', backgroundColor: LIMA_SUAVE, topBorderColor: CARBON, topBorderStyle: 'medium', ...bordeCaja, height: 22, indent: 1 }),
      numero(totalVentas, FORMATO_ENTERO, { fontWeight: 'bold', backgroundColor: LIMA_SUAVE, topBorderColor: CARBON, topBorderStyle: 'medium', ...bordeCaja, height: 22 }),
      pesos(totalBruto, { fontWeight: 'bold', backgroundColor: LIMA_SUAVE, topBorderColor: CARBON, topBorderStyle: 'medium', ...bordeCaja, height: 22 }),
      pesos(totalDev, { fontWeight: 'bold', backgroundColor: LIMA_SUAVE, topBorderColor: CARBON, topBorderStyle: 'medium', ...bordeCaja, height: 22 }),
      pesos(totalNeto, { fontWeight: 'bold', backgroundColor: LIMA_SUAVE, topBorderColor: CARBON, topBorderStyle: 'medium', ...bordeCaja, height: 22 }),
    ])
  }

  return {
    sheet: 'Por día',
    showGridLines: false,
    stickyRowsCount: 4,
    filaDeTitulos: 3,
    columns: [{ width: 16 }, { width: 16 }, { width: 18 }, { width: 18 }, { width: 18 }],
    data: [
      ...encabezadoBanner(`VENTAS DIARIAS — ${mes.toUpperCase()}`, `${reporte.date_from} a ${reporte.date_to}`, 5),
      filaTablaEncabezado(['Fecha', 'Ventas', 'Venta bruta', 'Devoluciones', 'Venta neta'], 1),
      ...filas,
    ],
  }
}

function construirHojaTiposYServicios(reporte: MonthlyReport) {
  const mes = tituloMes(reporte.month)
  const filasCategorias: Row[] = reporte.categories.map((c, idx) => {
    const fondo = idx % 2 === 0 ? PAPEL : CEBRA
    return [
      texto(c.name, { backgroundColor: fondo, ...bordeCaja, height: 20, indent: 1 }),
      numero(c.quantity, FORMATO_ENTERO, { backgroundColor: fondo, ...bordeCaja, height: 20 }),
      pesos(c.total, { backgroundColor: fondo, ...bordeCaja, height: 20 }),
    ]
  })
  const filasServicios: Row[] = reporte.services.map((s, idx) => {
    const fondo = idx % 2 === 0 ? PAPEL : CEBRA
    return [
      texto(s.name, { backgroundColor: fondo, ...bordeCaja, height: 20, indent: 1 }),
      numero(s.count, FORMATO_ENTERO, { backgroundColor: fondo, ...bordeCaja, height: 20 }),
      pesos(s.total, { backgroundColor: fondo, ...bordeCaja, height: 20 }),
    ]
  })

  const data: Row[] = [
    ...encabezadoBanner(`TIPOS Y SERVICIOS — ${mes.toUpperCase()}`, 'Totales netos descontando anulaciones y devoluciones', 3),
    seccionTitulo('Por tipo de producto', 3),
    filaTablaEncabezado(['Tipo', 'Unidades', 'Recaudado'], 1),
    ...(filasCategorias.length > 0
      ? [
          ...filasCategorias,
          [
            texto('TOTAL PRODUCTOS', { fontWeight: 'bold', backgroundColor: LIMA_SUAVE, ...bordeCaja, height: 22, indent: 1 }),
            numero(reporte.sales.products_quantity, FORMATO_ENTERO, { fontWeight: 'bold', backgroundColor: LIMA_SUAVE, ...bordeCaja, height: 22 }),
            pesos(reporte.sales.products_total, { fontWeight: 'bold', backgroundColor: LIMA_SUAVE, ...bordeCaja, height: 22 }),
          ],
        ]
      : [rellenoSpanned(3, texto('No se vendieron productos en este mes.', { fontStyle: 'italic', textColor: TINTA_SUAVE, height: 21 }))]),
    [{ value: '', height: 14 }],
    seccionTitulo('Por servicio de taller', 3),
    filaTablaEncabezado(['Servicio', 'Cantidad', 'Recaudado'], 1),
    ...(filasServicios.length > 0
      ? [
          ...filasServicios,
          [
            texto('TOTAL SERVICIOS', { fontWeight: 'bold', backgroundColor: LIMA_SUAVE, ...bordeCaja, height: 22, indent: 1 }),
            numero(reporte.sales.services_count, FORMATO_ENTERO, { fontWeight: 'bold', backgroundColor: LIMA_SUAVE, ...bordeCaja, height: 22 }),
            pesos(reporte.sales.services_total, { fontWeight: 'bold', backgroundColor: LIMA_SUAVE, ...bordeCaja, height: 22 }),
          ],
        ]
      : [rellenoSpanned(3, texto('No se realizaron servicios en este mes.', { fontStyle: 'italic', textColor: TINTA_SUAVE, height: 21 }))]),
  ]

  return {
    sheet: 'Tipos y servicios',
    showGridLines: false,
    columns: [{ width: 34 }, { width: 16 }, { width: 20 }],
    data,
  }
}

function construirHojaProductos(reporte: MonthlyReport) {
  const mes = tituloMes(reporte.month)
  const filas: Row[] = reporte.products.map((p, idx) => {
    const destacado = idx < TOP_PRODUCTOS
    const fondo = idx % 2 === 0 ? PAPEL : CEBRA
    return [
      texto(p.code, {
        backgroundColor: fondo,
        ...bordeCaja,
        height: 20,
        indent: 1,
        ...(destacado ? { leftBorderColor: LIMA, leftBorderStyle: 'thick' as const } : {}),
      }),
      texto(p.name, { backgroundColor: fondo, ...bordeCaja, height: 20, indent: 1, ...(destacado ? { fontWeight: 'bold' as const } : {}) }),
      texto(p.category_name, { backgroundColor: fondo, ...bordeCaja, height: 20, indent: 1 }),
      numero(p.quantity, FORMATO_ENTERO, { backgroundColor: fondo, ...bordeCaja, height: 20 }),
      pesos(p.total, { backgroundColor: fondo, ...bordeCaja, height: 20 }),
    ]
  })

  return {
    sheet: 'Productos vendidos',
    orientation: 'landscape' as const,
    showGridLines: false,
    stickyRowsCount: 4,
    filaDeTitulos: 3,
    columns: [{ width: 16 }, { width: 38 }, { width: 22 }, { width: 14 }, { width: 18 }],
    data: [
      ...encabezadoBanner(`PRODUCTOS VENDIDOS — ${mes.toUpperCase()}`, 'Ordenados de mayor a menor recaudo · los 10 primeros van en negrita, con la franja lima', 5),
      filaTablaEncabezado(['Código', 'Producto', 'Tipo', 'Unidades', 'Recaudado'], 3),
      ...(filas.length > 0
        ? [
            ...filas,
            [
              texto('TOTAL', { fontWeight: 'bold', backgroundColor: LIMA_SUAVE, ...bordeCaja, height: 22, indent: 1 }),
              texto('', { backgroundColor: LIMA_SUAVE, ...bordeCaja, height: 22 }),
              texto('', { backgroundColor: LIMA_SUAVE, ...bordeCaja, height: 22 }),
              numero(reporte.sales.products_quantity, FORMATO_ENTERO, { fontWeight: 'bold', backgroundColor: LIMA_SUAVE, ...bordeCaja, height: 22 }),
              pesos(reporte.sales.products_total, { fontWeight: 'bold', backgroundColor: LIMA_SUAVE, ...bordeCaja, height: 22 }),
            ],
          ]
        : [rellenoSpanned(5, texto('Sin productos vendidos en este mes.', { fontStyle: 'italic', textColor: TINTA_SUAVE, height: 22 }))]),
    ],
  }
}

function construirHojaPorReponer(reporte: MonthlyReport) {
  const filas: Row[] = reporte.low_stock.map((p, idx) => {
    const fondo = idx % 2 === 0 ? PAPEL : CEBRA
    const agotado = p.stock <= 0
    return [
      texto(p.code, { backgroundColor: fondo, ...bordeCaja, height: 20, indent: 1 }),
      texto(p.name, { backgroundColor: fondo, ...bordeCaja, height: 20, indent: 1 }),
      numero(p.stock, FORMATO_ENTERO, { backgroundColor: fondo, fontWeight: 'bold', ...bordeCaja, height: 20 }),
      numero(p.min_stock, FORMATO_ENTERO, { backgroundColor: fondo, ...bordeCaja, height: 20 }),
      etiquetaDeEstado(agotado ? 'Agotado' : 'Stock bajo', agotado ? 'rojo' : 'ambar', { ...bordeCaja, height: 20 }),
    ]
  })

  return {
    sheet: 'Por reponer',
    orientation: 'landscape' as const,
    showGridLines: false,
    stickyRowsCount: 4,
    filaDeTitulos: 3,
    columns: [{ width: 16 }, { width: 38 }, { width: 15 }, { width: 15 }, { width: 16 }],
    data: [
      ...encabezadoBanner('PRODUCTOS POR REPONER', 'Referencias activas en mínimo o agotadas al corte', 5),
      filaTablaEncabezado(['Código', 'Producto', 'Existencias', 'Mínimo', 'Estado'], ['left', 'left', 'right', 'right', 'center']),
      ...(filas.length > 0
        ? filas
        : [rellenoSpanned(5, texto('Inventario al día: no hay referencias bajo mínimo.', { fontStyle: 'italic', textColor: TINTA_SUAVE, height: 22 }))]),
    ],
  }
}

export type HojaConstruida = Parameters<typeof writeXlsxFile>[0][number] & OpcionesDeHoja & { data: Row[] }

/** Logo y gráficas ya convertidos a PNG para la portada. */
export interface ImagenesDelRecuento {
  logo: Blob | null
  porDia: Blob
  porTipo: Blob
  medios: Blob
}

/** Prepara las 6 hojas diseñadas del recuento mensual para `.xlsx`. `ventas`: los recibos del mes, en cualquier orden. */
export function construirHojasMensuales(
  reporte: MonthlyReport,
  anterior: MonthlyReport | null,
  imagenes: ImagenesDelRecuento | null,
  ventas: Sale[] = [],
): HojaConstruida[] {
  return [
    construirHojaResumen(reporte, anterior, imagenes),
    construirHojaRegistroDeVentas(reporte, ventas),
    construirHojaPorDia(reporte),
    construirHojaTiposYServicios(reporte),
    construirHojaProductos(reporte),
    construirHojaPorReponer(reporte),
  ]
}

/** `"2026-11"` → `"recuento-mensual-2026-11.xlsx"`. */
export function nombreDelRecuento(month: string): string {
  return `recuento-mensual-${month}.xlsx`
}

/** Dibuja el logo y las gráficas. Si algo falla, el recuento sale igual, sin imágenes. */
async function generarImagenes(reporte: MonthlyReport): Promise<ImagenesDelRecuento | null> {
  try {
    const [logo, porDia, porTipo, medios] = await Promise.all([
      cargarLogo(),
      svgAPng(graficaVentasPorDia(reporte.daily, reporte.month)),
      svgAPng(graficaPorTipo(reporte.categories)),
      svgAPng(graficaMediosDePago(reporte.sales.cash_total, reporte.sales.transfer_total)),
    ])
    return { logo, porDia, porTipo, medios }
  } catch {
    return null
  }
}

/** Genera y descarga el libro `.xlsx` del recuento mensual con diseño corporativo de Punto Moto. Devuelve el nombre del archivo. */
export async function exportarRecuentoMensual(
  reporte: MonthlyReport,
  anterior: MonthlyReport | null = null,
  ventas: Sale[] = [],
): Promise<string> {
  const hojas = construirHojasMensuales(reporte, anterior, await generarImagenes(reporte), ventas)
  const nombre = nombreDelRecuento(reporte.month)
  await writeXlsxFile(hojas, { features: [rasgosDeExcel] }).toFile(nombre)
  return nombre
}
