import type { CellObject, Row } from 'write-excel-file/browser'
import {
  findElement,
  getCellAddress,
  getOrderOfSiblings,
  getSelfClosingTagMarkup,
  insertElementMarkupAccordingToOrderOfSiblings,
  sanitizeTextContent,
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
export const VERDE_FONDO = '#DCFCE7'
export const VERDE_TINTA = '#1E6B34'

export const FORMATO_PESOS = '$ #,##0'
export const FORMATO_ENTERO = '#,##0'
/** `21 nov 2026`: Excel escribe el mes con el idioma del equipo. */
export const FORMATO_FECHA = 'd mmm yyyy'
export const FORMATO_FECHA_HORA = 'd mmm yyyy h:mm AM/PM'
export const FORMATO_HORA = 'hh:mm'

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

/** Cifra alineada a la derecha, con la misma sangría que el texto para que no toque el borde. */
export function numero(valor: number, formato = FORMATO_ENTERO, extra: Partial<CellObject> = {}): CellObject {
  return {
    type: Number,
    value: Number.isFinite(valor) ? valor : 0,
    format: formato,
    fontFamily: 'Calibri',
    fontSize: 10,
    textColor: TINTA,
    align: 'right',
    indent: 1,
    alignVertical: 'center',
    ...extra,
  }
}

/** Pesos con puntos; los negativos, en el rojo de la paleta (no el rojo puro de Excel). */
export function pesos(valor: number, extra: Partial<CellObject> = {}): CellObject {
  return numero(valor, FORMATO_PESOS, { ...(valor < 0 ? { textColor: ROJO_TINTA } : {}), ...extra })
}

/** Fórmula de Excel (sin el `=`), con el estilo de las cifras. Excel la calcula al abrir el archivo. */
export function formula(expresion: string, formato: string, extra: Partial<CellObject> = {}): CellObject {
  return { ...numero(0, formato, extra), type: 'Formula', value: expresion.replace(/^=/, '') } as CellObject
}

const DIAS_ENTRE_1899_Y_1970 = 25569
const MS_POR_DIA = 86_400_000
const partesEnColombia = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Bogota',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
})

/**
 * Número de serie de Excel (días desde el 30/12/1899), para guardar una fecha que se ordene y se filtre como fecha.
 * `AAAA-MM-DD` es un día sin hora; un instante ISO 8601 se toma con la hora de Colombia. `null` si no es válida.
 */
export function serialDeExcel(iso: string): number | null {
  const dia = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (dia) return Date.UTC(Number(dia[1]), Number(dia[2]) - 1, Number(dia[3])) / MS_POR_DIA + DIAS_ENTRE_1899_Y_1970
  const fecha = new Date(iso)
  if (Number.isNaN(fecha.getTime())) return null
  const p = Object.fromEntries(partesEnColombia.formatToParts(fecha).map((parte) => [parte.type, Number(parte.value)]))
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) / MS_POR_DIA + DIAS_ENTRE_1899_Y_1970
}

/** Color de una etiqueta de estado, como «Anulada» o «Agotado». */
export type Tono = 'rojo' | 'ambar' | 'verde'

const TONOS: Record<Tono, { backgroundColor: string; textColor: string }> = {
  rojo: { backgroundColor: ROJO_FONDO, textColor: ROJO_TINTA },
  ambar: { backgroundColor: AMBAR_FONDO, textColor: AMBAR_TINTA },
  verde: { backgroundColor: VERDE_FONDO, textColor: VERDE_TINTA },
}

export function etiquetaDeEstado(valor: string, tono: Tono, extra: Partial<CellObject> = {}): CellObject {
  return texto(valor, { ...extra, ...TONOS[tono], fontWeight: 'bold', align: 'center' })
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

export type Alineacion = 'left' | 'center' | 'right'

/**
 * Fila de encabezados negra. Con un número, desde esa columna van a la derecha (las cifras); con una lista, cada
 * columna lleva la suya. Llevan la misma sangría que las celdas de abajo, salvo los centrados.
 */
export function filaTablaEncabezado(titulos: string[], alineacion: number | Alineacion[] = 1): Row {
  return titulos.map((t, i) => {
    const align: Alineacion = typeof alineacion === 'number' ? (i >= alineacion ? 'right' : 'left') : (alineacion[i] ?? 'left')
    return texto(t, {
      fontWeight: 'bold',
      textColor: '#FFFFFF',
      backgroundColor: CARBON,
      align,
      ...(align === 'center' ? {} : { indent: 1 }),
      height: 23,
      ...bordeCaja,
    })
  })
}

/** Opciones propias de una hoja, que aplica `rasgosDeExcel` sobre el XML. */
export interface OpcionesDeHoja {
  /** Rango con los botones de filtro de Excel, como `A4:J190` (encabezado incluido). */
  filtro?: string
  /** Fila (desde 0) que se repite arriba de cada página impresa: la de los encabezados. */
  filaDeTitulos?: number
  /** Filas (desde 0) después de las cuales empieza una página nueva al imprimir. */
  saltos?: number[]
}

/**
 * Fila vacía entre los datos y su TOTAL. Excel estira el filtro hasta la primera fila en blanco: si el TOTAL va pegado
 * a los datos, entra en el filtro, se oculta al filtrar y se mueve al ordenar.
 */
export function filaSeparadora(): Row {
  return [texto('', { height: 8 })]
}

/** Rango de una tabla: del encabezado (`filaEncabezado`, desde 0) a la última fila, en `columnas` columnas. */
export function rangoDeFiltro(filaEncabezado: number, ultimaFila: number, columnas: number): string {
  return `${getCellAddress(filaEncabezado, 0)}:${getCellAddress(ultimaFila, columnas - 1)}`
}

/** `A4:J40` → `$A$4:$J$40`, como lo esperan los nombres definidos del libro. */
const absoluto = (rango: string) => rango.replace(/([A-Z]+)(\d+)/g, '$$$1$$$2')
const referenciaDeHoja = (nombre: string) => `'${nombre.replace(/'/g, "''")}'`

function insertar(xml: string, marca: string): string {
  const orden = getOrderOfSiblings('xl/worksheets/sheet{id}.xml', 'worksheet')
  return orden ? insertElementMarkupAccordingToOrderOfSiblings(xml, marca, orden, 'worksheet') : xml
}

type HojaConOpciones = OpcionesDeHoja & { sheet?: string }

/** Ajustes de una hoja que `write-excel-file` no trae, en el orden de elementos que exige Excel. */
export function ajustarHoja(xml: string, hoja: OpcionesDeHoja): string {
  let resultado = xml
  if (hoja.filtro && !findElement(resultado, 'autoFilter')) {
    resultado = insertar(resultado, getSelfClosingTagMarkup('autoFilter', { ref: hoja.filtro }))
  }
  // Al imprimir, todo el ancho en una página y el largo en las que haga falta.
  if (!findElement(resultado, 'sheetPr')) {
    resultado = insertar(resultado, '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>')
    // Sin `fitToHeight="0"` Excel metería toda la hoja en una sola página. La librería solo escribe `pageSetup` cuando
    // la hoja tiene orientación.
    resultado = findElement(resultado, 'pageSetup')
      ? resultado.replace(/<pageSetup /, '<pageSetup fitToWidth="1" fitToHeight="0" ')
      : insertar(resultado, '<pageSetup paperSize="9" fitToWidth="1" fitToHeight="0"/>')
  }
  const saltos = [...new Set(hoja.saltos ?? [])].sort((a, b) => a - b)
  if (saltos.length > 0 && !findElement(resultado, 'rowBreaks')) {
    // `id` es la fila (desde 1) después de la cual empieza la página nueva.
    const marcas = saltos.map((fila) => getSelfClosingTagMarkup('brk', { id: fila + 1, max: 16383, man: 1 })).join('')
    resultado = insertar(resultado, `<rowBreaks count="${saltos.length}" manualBreakCount="${saltos.length}">${marcas}</rowBreaks>`)
  }
  return resultado
}

/** Nombres del libro: la fila de títulos de impresión y el rango del filtro de cada hoja; fórmulas calculadas al abrir. */
export function ajustarLibro(xml: string, hojas: HojaConOpciones[]): string {
  const nombres = hojas.flatMap((hoja, indice) => {
    const nombre = referenciaDeHoja(hoja.sheet ?? `Hoja${indice + 1}`)
    const definidos: string[] = []
    if (hoja.filaDeTitulos !== undefined) {
      const fila = hoja.filaDeTitulos + 1
      definidos.push(`<definedName name="_xlnm.Print_Titles" localSheetId="${indice}">${sanitizeTextContent(`${nombre}!$${fila}:$${fila}`)}</definedName>`)
    }
    if (hoja.filtro) {
      definidos.push(
        `<definedName name="_xlnm._FilterDatabase" localSheetId="${indice}" hidden="1">${sanitizeTextContent(`${nombre}!${absoluto(hoja.filtro)}`)}</definedName>`,
      )
    }
    return definidos
  })
  let resultado = xml
  if (nombres.length > 0) {
    resultado = /<definedNames\s*\/>/.test(resultado)
      ? resultado.replace(/<definedNames\s*\/>/, `<definedNames>${nombres.join('')}</definedNames>`)
      : resultado.replace(/<\/definedNames>/, `${nombres.join('')}</definedNames>`)
  }
  // Las fórmulas se guardan sin resultado: así Excel las calcula al abrir.
  return resultado.replace(/<calcPr\s*\/>/, '<calcPr fullCalcOnLoad="1"/>')
}

/**
 * Lo que `write-excel-file` no trae y Punto Moto necesita: filtros, impresión (ancho en una página, encabezados
 * repetidos y saltos de página) y fórmulas calculadas al abrir. Se pasa en `features` al escribir el libro.
 */
export const rasgosDeExcel = {
  files: {
    transform: {
      'xl/worksheets/sheet{id}.xml': {
        // La librería entrega las opciones de la hoja tal cual: ahí vienen las propias.
        transform: (xml: string, opciones: object) => ajustarHoja(xml, opciones as OpcionesDeHoja),
      },
      'xl/workbook.xml': {
        transform: (xml: string, hojas: object[]) => ajustarLibro(xml, hojas as HojaConOpciones[]),
      },
    },
  },
}
