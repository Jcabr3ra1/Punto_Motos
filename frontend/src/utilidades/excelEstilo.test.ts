// @vitest-environment node
import { strFromU8, unzipSync } from 'fflate'
import writeXlsxFile from 'write-excel-file/node'
import { describe, expect, it } from 'vitest'
import { construirHojasDeLista } from './excel'
import { rasgosDeExcel, serialDeExcel } from './excelEstilo'

// Excel marca el archivo como «dañado» si un elemento de la hoja va fuera del orden del esquema. Estas pruebas leen el
// XML que de verdad se escribe con `rasgosDeExcel`. Se usa la versión de Node de la biblioteca porque el Blob de jsdom
// no conserva bien el zip; las transformaciones del XML son las mismas en las dos.

async function xmlDelLibro(hojas: Parameters<typeof writeXlsxFile>[0]) {
  const archivo = await writeXlsxFile(hojas, { features: [rasgosDeExcel] }).toBuffer()
  const archivos = unzipSync(new Uint8Array(archivo))
  const leer = (ruta: string) => strFromU8(archivos[ruta])
  return { libro: leer('xl/workbook.xml'), hoja: (n: number) => leer(`xl/worksheets/sheet${n}.xml`) }
}

/** Posición de cada elemento de primer nivel de la hoja, para comprobar su orden. */
function posiciones(xml: string, etiquetas: string[]): number[] {
  return etiquetas.map((etiqueta) => xml.search(new RegExp(`<${etiqueta}[ >/]`)))
}

const lista = construirHojasDeLista(
  [
    { nombre: 'Cajas', encabezados: ['Caja', 'Diferencia (COP)'], filas: [['1 nov', -5000], ['2 nov', 2000]], sumar: ['Diferencia (COP)'] },
    { nombre: "Caja's vacía", encabezados: ['A', 'B'], filas: [] },
  ],
  '21 dic 2026, 8:30 a. m.',
)

describe('rasgosDeExcel', () => {
  it('pone un solo filtro, entre los datos y las celdas combinadas, en el orden que exige Excel', async () => {
    const { hoja } = await xmlDelLibro(lista)
    const xml = hoja(1)

    expect(xml.match(/<autoFilter /g)).toHaveLength(1)
    expect(xml).toContain('<autoFilter ref="A4:B6"/>')
    const orden = posiciones(xml, ['sheetPr', 'sheetViews', 'sheetData', 'autoFilter', 'mergeCells', 'pageSetup'])
    expect(orden.every((p) => p >= 0)).toBe(true)
    expect([...orden].sort((a, b) => a - b)).toEqual(orden)
  })

  it('sin filas no pone filtro', async () => {
    const { hoja } = await xmlDelLibro(lista)

    expect(hoja(2)).not.toContain('<autoFilter')
  })

  it('al imprimir ajusta el ancho a una página y repite la fila de encabezados', async () => {
    const { hoja, libro } = await xmlDelLibro(lista)

    expect(hoja(1)).toContain('<pageSetUpPr fitToPage="1"/>')
    // La lista es angosta: sin orientación, la librería no escribe `pageSetup` y hay que agregarlo.
    expect(hoja(1)).toContain('<pageSetup paperSize="9" fitToWidth="1" fitToHeight="0"/>')
    expect(hoja(1).match(/<pageSetup /g)).toHaveLength(1)
    expect(libro).toContain(`<definedName name="_xlnm.Print_Titles" localSheetId="0">'Cajas'!$4:$4</definedName>`)
    expect(libro).toContain(`<definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">'Cajas'!$A$4:$B$6</definedName>`)
    // El apóstrofo del nombre de la hoja se duplica dentro de la referencia.
    expect(libro).toContain(`localSheetId="1">'Caja''s vacía'!$4:$4</definedName>`)
  })

  it('con orientación, completa el pageSetup que ya escribe la librería', async () => {
    const { hoja } = await xmlDelLibro([{ sheet: 'Ancha', data: [[{ value: 'a' }]], orientation: 'landscape' } as never])

    expect(hoja(1)).toMatch(/<pageSetup fitToWidth="1" fitToHeight="0" [^>]*orientation="landscape"/)
    expect(hoja(1).match(/<pageSetup /g)).toHaveLength(1)
  })

  it('guarda la fórmula del total sin «=» y pide calcularla al abrir', async () => {
    const { hoja, libro } = await xmlDelLibro(lista)

    expect(hoja(1)).toMatch(/<c r="B8" s="\d+"><f>SUBTOTAL\(109,B5:B6\)<\/f><\/c>/)
    // La fila 7 queda en blanco: Excel estira el filtro hasta la primera fila vacía y así el TOTAL queda fuera.
    expect(hoja(1)).toMatch(/<row r="7"[^>]*>(<c r="A7" s="\d+"\/>)?<\/row>|<row r="7"[^>]*\/>/)
    expect(libro).toContain('<calcPr fullCalcOnLoad="1"/>')
  })

  it('agrega los saltos de página pedidos después de las filas indicadas', async () => {
    const { hoja } = await xmlDelLibro([{ sheet: 'Portada', data: [[{ value: 'a' }], [{ value: 'b' }], [{ value: 'c' }]], saltos: [1, 0] } as never])
    const xml = hoja(1)

    expect(xml).toContain('<rowBreaks count="2" manualBreakCount="2"><brk id="1" max="16383" man="1"/><brk id="2" max="16383" man="1"/></rowBreaks>')
    const [pageSetup, rowBreaks] = posiciones(xml, ['pageSetup', 'rowBreaks'])
    expect(rowBreaks).toBeGreaterThan(pageSetup)
  })
})

describe('serialDeExcel', () => {
  it('convierte días y momentos a la fecha de Excel, con la hora de Colombia', () => {
    expect(serialDeExcel('2026-01-01')).toBe(46023)
    // 23:30 del 5 de noviembre en Colombia ya es el 6 en UTC: cuenta el día de Colombia.
    expect(serialDeExcel('2026-11-06T04:30:00Z')).toBeCloseTo(46331 + 23.5 / 24, 6)
    expect(serialDeExcel('no es fecha')).toBeNull()
  })
})
