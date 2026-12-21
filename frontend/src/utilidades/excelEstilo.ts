import type { CellObject, Row } from 'write-excel-file/browser'
import {
  findElement,
  getCellAddress,
  getOrderOfSiblings,
  getSelfClosingTagMarkup,
  insertElementMarkupAccordingToOrderOfSiblings,
} from 'write-excel-file/utility'

// Estilo común de los Excel de Punto Moto: el recuento mensual y las descargas de cada lista.

export const CARBON = '#141517'
export const CARBON_SUAVE = '#232528'
export const LIMA = '#D4E157'
export const LIMA_SUAVE = '#F1F6C8'
export const CREMA = '#F8F9F0'
export const PAPEL = '#FFFFFF'
export const CEBRA = '#F5F6F8'
export const BORDE = '#D6D8CE'
export const TINTA = '#18191B'
export const TINTA_SUAVE = '#5B5E66'
export const ROJO_FONDO = '#FEE2E2'
export const ROJO_TINTA = '#991B1B'
export const AMBAR_FONDO = '#FEF3C7'
export const AMBAR_TINTA = '#92400E'
export const VERDE_TINTA = '#1E6B34'

export const FORMATO_PESOS = '$ #,##0'
/** Pesos con los negativos en rojo: diferencias de caja, devoluciones. */
export const FORMATO_PESOS_CON_NEGATIVOS = '$ #,##0;[Red]-$ #,##0'
export const FORMATO_ENTERO = '#,##0'

export const bordeCaja = {
  borderColor: BORDE,
  borderStyle: 'thin' as const,
}

export function texto(valor: string, extra: Partial<CellObject> = {}): CellObject {
  return {
    type: String,
    value: valor,
    fontFamily: 'Calibri',
    fontSize: 10,
    textColor: TINTA,
    alignVertical: 'center',
    ...extra,
  }
}

export function numero(valor: number, formato = FORMATO_ENTERO, extra: Partial<CellObject> = {}): CellObject {
  return {
    type: Number,
    value: Number.isFinite(valor) ? valor : 0,
    format: formato,
    fontFamily: 'Calibri',
    fontSize: 10,
    textColor: TINTA,
    align: 'right',
    alignVertical: 'center',
    ...extra,
  }
}

export function pesos(valor: number, extra: Partial<CellObject> = {}): CellObject {
  return numero(valor, FORMATO_PESOS, extra)
}

/** Una celda que ocupa `columnas` columnas; las demás posiciones de la fila quedan vacías. */
export function rellenoSpanned(columnas: number, primera: CellObject): Row {
  return [{ ...primera, ...(columnas > 1 ? { columnSpan: columnas } : {}) }, ...Array.from({ length: columnas - 1 }, () => null)]
}

/** Banda negra con el título en lima, la línea de detalle debajo y un respiro: 3 filas. */
export function encabezadoBanner(titulo: string, subtitulo: string, columnas: number): Row[] {
  return [
    rellenoSpanned(
      columnas,
      texto(titulo, { fontSize: 14, fontWeight: 'bold', textColor: LIMA, backgroundColor: CARBON, align: 'left', height: 32, indent: 1 }),
    ),
    rellenoSpanned(
      columnas,
      texto(subtitulo, { fontSize: 10, textColor: '#F4F4EE', backgroundColor: CARBON_SUAVE, align: 'left', height: 22, indent: 1 }),
    ),
    [{ value: '', height: 10 }],
  ]
}

export function seccionTitulo(titulo: string, columnas: number): Row {
  return rellenoSpanned(
    columnas,
    texto(titulo, {
      fontSize: 11,
      fontWeight: 'bold',
      textColor: TINTA,
      backgroundColor: LIMA_SUAVE,
      bottomBorderColor: CARBON,
      bottomBorderStyle: 'medium',
      height: 24,
      indent: 1,
    }),
  )
}

type Alineacion = 'left' | 'center' | 'right'

/**
 * Fila de encabezados negra. Con un número, desde esa columna van a la derecha (las cifras); con una lista, cada
 * columna lleva la suya. Los que van a la izquierda llevan la misma sangría que el texto de abajo.
 */
export function filaTablaEncabezado(titulos: string[], alineacion: number | Alineacion[] = 1): Row {
  return titulos.map((t, i) => {
    const align: Alineacion = typeof alineacion === 'number' ? (i >= alineacion ? 'right' : 'left') : (alineacion[i] ?? 'left')
    return texto(t, {
      fontWeight: 'bold',
      textColor: '#FFFFFF',
      backgroundColor: CARBON,
      align,
      ...(align === 'left' ? { indent: 1 } : {}),
      height: 23,
      ...bordeCaja,
    })
  })
}

/** Opción propia de una hoja: rango con los botones de filtro de Excel, como `A4:J190` (encabezado incluido). */
export interface ConFiltro {
  filtro?: string
}

/** Rango de filtro de una tabla: del encabezado (`filaEncabezado`, desde 0) a la última fila, en `columnas` columnas. */
export function rangoDeFiltro(filaEncabezado: number, ultimaFila: number, columnas: number): string {
  return `${getCellAddress(filaEncabezado, 0)}:${getCellAddress(ultimaFila, columnas - 1)}`
}

/**
 * Agrega los botones de filtro de Excel (`<autoFilter>`) a las hojas que traen la opción `filtro`.
 * La librería no lo trae: se inserta en el XML de la hoja respetando el orden de elementos que exige Excel.
 */
export const filtroAutomatico = {
  files: {
    transform: {
      'xl/worksheets/sheet{id}.xml': {
        transform(xml: string, opciones: object) {
          // La librería entrega las opciones de la hoja tal cual: ahí viene `filtro`.
          const rango = (opciones as ConFiltro).filtro
          if (!rango || findElement(xml, 'autoFilter')) return xml
          const orden = getOrderOfSiblings('xl/worksheets/sheet{id}.xml', 'worksheet')
          if (!orden) return xml
          return insertElementMarkupAccordingToOrderOfSiblings(
            xml,
            getSelfClosingTagMarkup('autoFilter', { ref: rango }),
            orden,
            'worksheet',
          )
        },
      },
    },
  },
}
