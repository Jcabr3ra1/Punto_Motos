import writeXlsxFile, { type CellObject, type Row } from 'write-excel-file/browser'
import { avisarDescarga } from '../components/avisos'
import {
  CEBRA,
  CARBON,
  FORMATO_PESOS_CON_NEGATIVOS,
  LIMA_SUAVE,
  PAPEL,
  TINTA_SUAVE,
  bordeCaja,
  encabezadoBanner,
  filaTablaEncabezado,
  filtroAutomatico,
  numero,
  rangoDeFiltro,
  rellenoSpanned,
  texto,
  type ConFiltro,
} from './excelEstilo'
import { formatearFechaHora } from './fechas'

export type ValorCelda = string | number | boolean | null | undefined

export interface HojaExcel {
  nombre: string
  /** Los que terminan en «(COP)» se muestran sin esa marca y con formato de pesos; «(%)», como porcentaje. */
  encabezados: string[]
  filas: ValorCelda[][]
  /** Título de la banda; por defecto, el nombre de la hoja. */
  titulo?: string
  /** Texto antes de la fecha de descarga, por ejemplo el período o los filtros. */
  detalle?: string
  /** Encabezados (tal como se escriben arriba) de las columnas que se suman en una fila TOTAL. */
  sumar?: string[]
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

function celdaDeValor(valor: ValorCelda, formato: Formato, estilo: Partial<CellObject>): CellObject {
  if (typeof valor === 'number' && Number.isFinite(valor)) {
    if (formato === 'pesos') return numero(valor, FORMATO_PESOS_CON_NEGATIVOS, estilo)
    if (formato === 'porcentaje') return numero(valor, '0" %"', estilo)
    return numero(valor, 'General', estilo)
  }
  if (typeof valor === 'boolean') return texto(valor ? 'Sí' : 'No', { ...estilo, align: 'center' })
  return texto(valor == null ? '' : String(valor), { ...estilo, indent: 1 })
}

/** Largo aproximado de lo que se ve en la celda, para el ancho de la columna. */
function largoVisible(valor: ValorCelda, formato: Formato): number {
  if (valor == null) return 0
  if (typeof valor === 'number' && formato === 'pesos') return Math.round(Math.abs(valor)).toLocaleString('es-CO').length + 3
  return String(valor).length
}

function construirHoja(hoja: HojaExcel, descargado: string) {
  const columnas = Math.max(1, hoja.encabezados.length)
  const formatos = hoja.encabezados.map(formatoDe)
  const encabezados = hoja.encabezados.map(sinMarca)
  const anchos = encabezados.map((e) => e.length + 2)
  // Cada encabezado se alinea como su columna: cifras a la derecha, Sí/No al centro, texto a la izquierda.
  const alineaciones = encabezados.map((_, col) => {
    const valores = hoja.filas.map((fila) => fila[col]).filter((v) => v != null && v !== '')
    if (valores.some((v) => typeof v === 'number')) return 'right' as const
    if (valores.length > 0 && valores.every((v) => typeof v === 'boolean')) return 'center' as const
    return 'left' as const
  })

  const registros = `${hoja.filas.length} ${hoja.filas.length === 1 ? 'registro' : 'registros'}`
  const detalle = [hoja.detalle, `Descargado el ${descargado}`, registros].filter(Boolean).join(' · ')
  const titulo = `PUNTO MOTO · ${(hoja.titulo ?? hoja.nombre).toUpperCase()}`

  const filasDatos: Row[] = hoja.filas.map((fila, indice) => {
    const estilo = { backgroundColor: indice % 2 === 0 ? PAPEL : CEBRA, ...bordeCaja, height: ALTO_FILA }
    return encabezados.map((_, col) => {
      const valor = fila[col]
      anchos[col] = Math.max(anchos[col], largoVisible(valor, formatos[col]))
      return celdaDeValor(valor, formatos[col], estilo)
    })
  })

  const sumar = new Set(hoja.sumar ?? [])
  const filaTotal: Row | null =
    sumar.size > 0 && hoja.filas.length > 0
      ? hoja.encabezados.map((encabezado, col) => {
          const estilo = { fontWeight: 'bold' as const, backgroundColor: LIMA_SUAVE, ...bordeCaja, topBorderColor: CARBON, topBorderStyle: 'medium' as const, height: 22 }
          if (col === 0) return texto('TOTAL', { ...estilo, indent: 1 })
          if (!sumar.has(encabezado)) return texto('', estilo)
          const suma = hoja.filas.reduce<number>((total, fila) => total + (typeof fila[col] === 'number' ? (fila[col] as number) : 0), 0)
          return celdaDeValor(suma, formatos[col], estilo)
        })
      : null

  const vacia = rellenoSpanned(columnas, texto('Sin datos para mostrar.', { fontStyle: 'italic', textColor: TINTA_SUAVE, height: 22, indent: 1 }))
  const filaEncabezado = FILAS_DE_BANDA
  const ultimaFilaDeDatos = filaEncabezado + filasDatos.length

  return {
    sheet: limpiarNombreHoja(hoja.nombre),
    showGridLines: false,
    stickyRowsCount: FILAS_DE_BANDA + 1,
    ...(columnas >= 7 ? { orientation: 'landscape' as const } : {}),
    ...(filasDatos.length > 0 ? { filtro: rangoDeFiltro(filaEncabezado, ultimaFilaDeDatos, columnas) } : {}),
    // Un poco más de ancho por los botones del filtro en el encabezado.
    columns: anchos.map((largo) => ({ width: Math.min(48, Math.max(12, largo + 4)) })),
    data: [
      ...encabezadoBanner(titulo, detalle, columnas),
      filaTablaEncabezado(encabezados, alineaciones),
      ...(filasDatos.length > 0 ? filasDatos : [vacia]),
      ...(filaTotal ? [filaTotal] : []),
    ] satisfies Row[],
  } satisfies ConFiltro & Record<string, unknown>
}

/** Las hojas listas para `write-excel-file` (con la opción `filtro`, que aplica `filtroAutomatico`). */
export function construirHojasDeLista(hojas: HojaExcel[], descargado: string) {
  return hojas.map((hoja) => construirHoja(hoja, descargado))
}

/**
 * Genera y descarga un `.xlsx` con el diseño de Punto Moto: banda con el título y la fecha de descarga, encabezados
 * fijos con filtros, filas alternas, pesos con puntos y totales. Al terminar deja un aviso flotante y devuelve el
 * nombre del archivo.
 */
export async function exportarExcel(nombreArchivo: string, hojas: HojaExcel[]): Promise<string> {
  const sheets = construirHojasDeLista(hojas, formatearFechaHora(new Date().toISOString()))
  const archivo = nombreArchivo.endsWith('.xlsx') ? nombreArchivo : `${nombreArchivo}.xlsx`
  await writeXlsxFile(sheets, { features: [filtroAutomatico] }).toFile(archivo)
  avisarDescarga('Excel descargado', archivo)
  return archivo
}

/** Reúne todas las páginas de un listado paginado (en lotes de 200) para exportar completo a Excel. */
export async function todasLasPaginas<T>(
  pedirPagina: (page: number, page_size: number) => Promise<{ results: T[]; next: string | null }>,
): Promise<T[]> {
  const acumulados: T[] = []
  let pagina = 1
  for (;;) {
    const respuesta = await pedirPagina(pagina, 200)
    acumulados.push(...respuesta.results)
    if (!respuesta.next || pagina >= 50) break
    pagina += 1
  }
  return acumulados
}
