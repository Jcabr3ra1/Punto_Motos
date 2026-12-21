import writeXlsxFile, { type CellObject, type Row } from 'write-excel-file/browser'
import { avisarDescarga } from '../components/avisos'
import {
  CEBRA,
  CARBON,
  FORMATO_FECHA,
  FORMATO_FECHA_HORA,
  LIMA_SUAVE,
  PAPEL,
  ROJO_TINTA,
  TINTA_SUAVE,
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
  serialDeExcel,
  texto,
  type Alineacion,
  type OpcionesDeHoja,
  type Tono,
} from './excelEstilo'
import { formatearFechaHora } from './fechas'

/** Una fecha que Excel ordena y filtra como fecha: `AAAA-MM-DD` (día) o un instante ISO 8601 (con hora de Colombia). */
export interface FechaExcel {
  fecha: string
}

export type ValorCelda = string | number | boolean | FechaExcel | null | undefined

/** Para las celdas de fecha de una lista; sin fecha, la celda queda vacía. */
export function fechaExcel(iso: string | null | undefined): ValorCelda {
  return iso ? { fecha: iso } : ''
}

export interface HojaExcel {
  nombre: string
  /** Los que terminan en «(COP)» se muestran sin esa marca y con formato de pesos; «(%)», como porcentaje. */
  encabezados: string[]
  filas: ValorCelda[][]
  /** Título de la banda; por defecto, el nombre de la hoja. */
  titulo?: string
  /** Texto antes de la fecha de descarga, por ejemplo el período o los filtros. */
  detalle?: string
  /**
   * Encabezados (tal como se escriben arriba) de las columnas que se suman en una fila TOTAL. La suma sigue al filtro
   * de Excel: con filas ocultas, suma solo las visibles.
   */
  sumar?: string[]
  /** Por encabezado, el color de cada valor de estado: `{ Estado: (v) => (v === 'Anulada' ? 'rojo' : undefined) }`. */
  estados?: Record<string, (valor: string) => Tono | undefined>
}

type Formato = 'pesos' | 'porcentaje' | 'otro'

const FILAS_DE_BANDA = 3
const ALTO_FILA = 20

function limpiarNombreHoja(nombre: string): string {
  const limpio = nombre.replace(/[\\/*?:[\]]/g, ' ').trim() || 'Datos'
  return limpio.slice(0, 31)
}

function formatoDe(encabezado: string): Formato {
  if (/\(COP\)\s*$/.test(encabezado)) return 'pesos'
  if (/\(%\)\s*$/.test(encabezado)) return 'porcentaje'
  return 'otro'
}

const sinMarca = (encabezado: string) => encabezado.replace(/\s*\((COP|%)\)\s*$/, '')
const esFecha = (valor: ValorCelda): valor is FechaExcel => typeof valor === 'object' && valor !== null
const formatoDeNumero = (formato: Formato) => (formato === 'porcentaje' ? '0" %"' : formato === 'pesos' ? '$ #,##0' : 'General')

function celdaDeValor(valor: ValorCelda, formato: Formato, estilo: Partial<CellObject>, tono?: Tono): CellObject {
  if (esFecha(valor)) {
    const serial = serialDeExcel(valor.fecha)
    if (serial === null) return texto(valor.fecha, { ...estilo, indent: 1 })
    const soloDia = /^\d{4}-\d{2}-\d{2}$/.test(valor.fecha)
    return numero(serial, soloDia ? FORMATO_FECHA : FORMATO_FECHA_HORA, { ...estilo, align: 'left' })
  }
  if (typeof valor === 'number' && Number.isFinite(valor)) {
    if (formato === 'pesos') return pesos(valor, estilo)
    return numero(valor, formatoDeNumero(formato), estilo)
  }
  if (typeof valor === 'boolean') return texto(valor ? 'Sí' : 'No', { ...estilo, align: 'center' })
  const contenido = valor == null ? '' : String(valor)
  if (tono && contenido) return etiquetaDeEstado(contenido, tono, estilo)
  return texto(contenido, { ...estilo, indent: 1 })
}

/** Largo aproximado de lo que se ve en la celda, para el ancho de la columna. */
function largoVisible(valor: ValorCelda, formato: Formato): number {
  if (valor == null) return 0
  if (esFecha(valor)) return /^\d{4}-\d{2}-\d{2}$/.test(valor.fecha) ? 12 : 21
  if (typeof valor === 'number' && formato === 'pesos') return Math.round(Math.abs(valor)).toLocaleString('es-CO').length + 3
  return String(valor).length
}

/** Cada encabezado se alinea como su columna: cifras a la derecha, Sí/No y estados al centro, el resto a la izquierda. */
function alineacionDeColumna(hoja: HojaExcel, col: number): Alineacion {
  const valores = hoja.filas.map((fila) => fila[col]).filter((v) => v != null && v !== '')
  if (hoja.estados?.[hoja.encabezados[col]]) return 'center'
  if (valores.some((v) => typeof v === 'number')) return 'right'
  if (valores.length > 0 && valores.every((v) => typeof v === 'boolean')) return 'center'
  return 'left'
}

function construirHoja(hoja: HojaExcel, descargado: string) {
  const columnas = Math.max(1, hoja.encabezados.length)
  const formatos = hoja.encabezados.map(formatoDe)
  const encabezados = hoja.encabezados.map(sinMarca)
  const anchos = encabezados.map((e) => e.length + 2)
  const alineaciones = encabezados.map((_, col) => alineacionDeColumna(hoja, col))

  const registros = `${hoja.filas.length} ${hoja.filas.length === 1 ? 'registro' : 'registros'}`
  const detalle = [hoja.detalle, `Descargado el ${descargado}`, registros].filter(Boolean).join(' · ')
  const titulo = `PUNTO MOTO · ${(hoja.titulo ?? hoja.nombre).toUpperCase()}`

  const filasDatos: Row[] = hoja.filas.map((fila, indice) => {
    const estilo = { backgroundColor: indice % 2 === 0 ? PAPEL : CEBRA, ...bordeCaja, height: ALTO_FILA }
    return hoja.encabezados.map((encabezado, col) => {
      const valor = fila[col]
      anchos[col] = Math.max(anchos[col], largoVisible(valor, formatos[col]))
      const tono = typeof valor === 'string' && valor ? hoja.estados?.[encabezado]?.(valor) : undefined
      return celdaDeValor(valor, formatos[col], estilo, tono)
    })
  })

  // Banda (3 filas) y encabezado: los datos empiezan en la fila 5 de Excel.
  const filaEncabezado = FILAS_DE_BANDA
  const ultimaFilaDeDatos = filaEncabezado + filasDatos.length
  const sumar = new Set(hoja.sumar ?? [])
  const filaTotal: Row | null =
    sumar.size > 0 && hoja.filas.length > 0
      ? hoja.encabezados.map((encabezado, col) => {
          const estilo = { fontWeight: 'bold' as const, backgroundColor: LIMA_SUAVE, ...bordeCaja, topBorderColor: CARBON, topBorderStyle: 'medium' as const, height: 22 }
          if (col === 0) return texto('TOTAL', { ...estilo, indent: 1 })
          if (!sumar.has(encabezado)) return texto('', estilo)
          // SUBTOTAL(109) suma solo las filas visibles: el total sigue al filtro.
          // Filas de Excel (desde 1): la primera de datos va después del encabezado.
          const letra = columnaDe(col)
          const rango = `${letra}${filaEncabezado + 2}:${letra}${ultimaFilaDeDatos + 1}`
          const suma = hoja.filas.reduce<number>((total, fila) => total + (typeof fila[col] === 'number' ? (fila[col] as number) : 0), 0)
          return formula(`SUBTOTAL(109,${rango})`, formatoDeNumero(formatos[col]), {
            ...estilo,
            ...(formatos[col] === 'pesos' && suma < 0 ? { textColor: ROJO_TINTA } : {}),
          })
        })
      : null

  const vacia = rellenoSpanned(columnas, texto('Sin datos para mostrar.', { fontStyle: 'italic', textColor: TINTA_SUAVE, height: 22, indent: 1 }))

  return {
    sheet: limpiarNombreHoja(hoja.nombre),
    showGridLines: false,
    stickyRowsCount: FILAS_DE_BANDA + 1,
    filaDeTitulos: filaEncabezado,
    ...(columnas >= 7 ? { orientation: 'landscape' as const } : {}),
    ...(filasDatos.length > 0 ? { filtro: rangoDeFiltro(filaEncabezado, ultimaFilaDeDatos, columnas) } : {}),
    // Un poco más de ancho por los botones del filtro en el encabezado.
    columns: anchos.map((largo) => ({ width: Math.min(48, Math.max(12, largo + 4)) })),
    data: [
      ...encabezadoBanner(titulo, detalle, columnas),
      filaTablaEncabezado(encabezados, alineaciones),
      ...(filasDatos.length > 0 ? filasDatos : [vacia]),
      ...(filaTotal ? [filaSeparadora(), filaTotal] : []),
    ] satisfies Row[],
  } satisfies OpcionesDeHoja & Record<string, unknown>
}

/** Letra de la columna (desde 0): 0 → A, 26 → AA. */
function columnaDe(indice: number): string {
  let letras = ''
  for (let n = indice + 1; n > 0; n = Math.floor((n - 1) / 26)) letras = String.fromCharCode(65 + ((n - 1) % 26)) + letras
  return letras
}

/** Las hojas listas para `write-excel-file`, con las opciones propias que aplica `rasgosDeExcel`. */
export function construirHojasDeLista(hojas: HojaExcel[], descargado: string) {
  return hojas.map((hoja) => construirHoja(hoja, descargado))
}

/**
 * Genera y descarga un `.xlsx` con el diseño de Punto Moto: banda con el título y la fecha de descarga, encabezados
 * fijos con filtros, filas alternas, pesos con puntos, fechas que se ordenan como fechas y totales que siguen al
 * filtro. Al terminar deja un aviso flotante y devuelve el nombre del archivo.
 */
export async function exportarExcel(nombreArchivo: string, hojas: HojaExcel[]): Promise<string> {
  const sheets = construirHojasDeLista(hojas, formatearFechaHora(new Date().toISOString()))
  const archivo = nombreArchivo.endsWith('.xlsx') ? nombreArchivo : `${nombreArchivo}.xlsx`
  await writeXlsxFile(sheets, { features: [rasgosDeExcel] }).toFile(archivo)
  avisarDescarga('Excel descargado', archivo)
  return archivo
}

/** Tope de páginas de 200 al reunir un listado: 10.000 registros. */
const PAGINAS_MAXIMAS = 50

/**
 * Reúne todas las páginas de un listado paginado (en lotes de 200) para exportar completo a Excel. Quita los repetidos
 * por `id` (si se crea un registro mientras se descarga, las páginas se corren) y, si el listado no cabe en el tope,
 * falla en vez de devolverlo incompleto.
 */
export async function todasLasPaginas<T>(
  pedirPagina: (page: number, page_size: number) => Promise<{ results: T[]; next: string | null }>,
): Promise<T[]> {
  const acumulados: T[] = []
  const vistos = new Set<unknown>()
  for (let pagina = 1; ; pagina += 1) {
    const respuesta = await pedirPagina(pagina, 200)
    for (const registro of respuesta.results) {
      const id = (registro as { id?: unknown }).id
      if (id !== undefined) {
        if (vistos.has(id)) continue
        vistos.add(id)
      }
      acumulados.push(registro)
    }
    if (!respuesta.next) return acumulados
    if (pagina >= PAGINAS_MAXIMAS) {
      throw new Error('Son más de 10.000 registros: elige un período más corto para descargarlos completos.')
    }
  }
}
