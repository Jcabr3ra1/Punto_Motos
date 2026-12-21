import { describe, expect, it, vi } from 'vitest'

const toFileMock = vi.fn().mockResolvedValue(undefined)
const writeXlsxFileMock = vi.fn((_hojas: unknown, _opciones?: unknown) => ({ toFile: toFileMock }))

vi.mock('write-excel-file/browser', () => ({
  default: writeXlsxFileMock,
}))

type Celda = { value?: unknown; type?: unknown; format?: string; backgroundColor?: string; textColor?: string; fontWeight?: string } | null
type Hoja = { sheet: string; data: Celda[][]; stickyRowsCount?: number; filtro?: string; orientation?: string; showGridLines?: boolean }

async function exportar(...args: Parameters<typeof import('./excel').exportarExcel>) {
  writeXlsxFileMock.mockClear()
  const { exportarExcel } = await import('./excel')
  const archivo = await exportarExcel(...args)
  const [hojas, opciones] = writeXlsxFileMock.mock.calls[0] as [Hoja[], { features?: unknown[] }]
  return { archivo, hojas, opciones }
}

const valores = (fila: Celda[]) => fila.map((c) => c?.value ?? null)

describe('exportarExcel', () => {
  it('abre cada hoja con la banda de Punto Moto, la fecha de descarga y cuántos registros trae', async () => {
    const { hojas } = await exportar('ventas-2026-11', [
      { nombre: 'Ventas', detalle: 'Período: noviembre', encabezados: ['Recibo N.º', 'Total (COP)'], filas: [[12, 64000], [13, 20000]] },
    ])

    const [titulo, detalle, respiro] = hojas[0].data
    expect(titulo[0]).toMatchObject({ value: 'PUNTO MOTO · VENTAS', backgroundColor: '#141517', textColor: '#D4E157', columnSpan: 2 })
    expect(String(detalle[0]?.value)).toMatch(/^Período: noviembre · Descargado el .+ · 2 registros$/)
    expect(valores(respiro)).toEqual([''])
  })

  it('pone los encabezados en negro, quita «(COP)» y da formato de pesos a esas columnas', async () => {
    const { hojas } = await exportar('ventas', [
      { nombre: 'Ventas', encabezados: ['Cliente', 'Unidades', 'Total (COP)', 'Activo'], filas: [['Ana', 3, 64000, true]] },
    ])

    const encabezado = hojas[0].data[3]
    expect(valores(encabezado)).toEqual(['Cliente', 'Unidades', 'Total', 'Activo'])
    expect(encabezado[0]).toMatchObject({ backgroundColor: '#141517', textColor: '#FFFFFF', fontWeight: 'bold' })

    const [cliente, unidades, total, activo] = hojas[0].data[4]
    expect(cliente).toMatchObject({ type: String, value: 'Ana' })
    expect(unidades).toMatchObject({ type: Number, value: 3 })
    expect(total).toMatchObject({ type: Number, value: 64000, format: '$ #,##0;[Red]-$ #,##0' })
    expect(activo).toMatchObject({ type: String, value: 'Sí' })
  })

  it('alinea cada encabezado como su columna, aunque el texto venga después de una cifra', async () => {
    const { hojas } = await exportar('x', [
      { nombre: 'X', encabezados: ['Mecánico', 'Pagado (COP)', 'Medio', 'Activo'], filas: [['Mateo', 72000, 'Efectivo', true]] },
    ])

    expect(hojas[0].data[3].map((c) => (c as { align?: string }).align)).toEqual(['left', 'right', 'left', 'center'])
  })

  it('alterna el fondo de las filas', async () => {
    const { hojas } = await exportar('x', [{ nombre: 'X', encabezados: ['A'], filas: [['uno'], ['dos']] }])

    expect(hojas[0].data[4][0]?.backgroundColor).not.toBe(hojas[0].data[5][0]?.backgroundColor)
  })

  it('suma en la fila TOTAL las columnas pedidas, sin contar celdas vacías', async () => {
    const { hojas } = await exportar('cajas', [
      {
        nombre: 'Cajas',
        encabezados: ['Apertura', 'Base (COP)', 'Diferencia (COP)'],
        filas: [['1 nov', 100000, -2000], ['2 nov', 100000, '']],
        sumar: ['Diferencia (COP)'],
      },
    ])

    const total = hojas[0].data.at(-1) as Celda[]
    expect(valores(total)).toEqual(['TOTAL', '', -2000])
    expect(total[2]).toMatchObject({ type: Number, fontWeight: 'bold', format: '$ #,##0;[Red]-$ #,##0' })
  })

  it('deja fijas la banda y los encabezados, y agrega los filtros de Excel sobre la tabla', async () => {
    const { hojas, opciones } = await exportar('x', [
      { nombre: 'X', encabezados: ['A', 'B', 'C'], filas: [['uno', 1, 2], ['dos', 3, 4]], sumar: ['B'] },
    ])

    expect(hojas[0].stickyRowsCount).toBe(4)
    // La fila TOTAL queda fuera del filtro para que no se ordene con los datos.
    expect(hojas[0].filtro).toBe('A4:C6')
    expect(hojas[0].showGridLines).toBe(false)
    expect(opciones.features).toHaveLength(1)
  })

  it('con muchas columnas imprime en horizontal', async () => {
    const encabezados = ['A', 'B', 'C', 'D', 'E', 'F', 'G']
    const { hojas } = await exportar('x', [{ nombre: 'X', encabezados, filas: [encabezados] }])

    expect(hojas[0].orientation).toBe('landscape')
  })

  it('sin filas lo dice en la hoja y no pone filtros', async () => {
    const { hojas } = await exportar('x', [{ nombre: 'X', encabezados: ['A', 'B'], filas: [] }])

    expect(hojas[0].data.at(-1)?.[0]).toMatchObject({ value: 'Sin datos para mostrar.' })
    expect(hojas[0].filtro).toBeUndefined()
  })

  it('limpia el nombre de la hoja y agrega la extensión .xlsx', async () => {
    const { archivo, hojas } = await exportar('reporte-prueba', [{ nombre: 'Resumen/Ventas:2026', encabezados: ['A'], filas: [['x']] }])

    expect(hojas[0].sheet).toBe('Resumen Ventas 2026')
    expect(toFileMock).toHaveBeenCalledWith('reporte-prueba.xlsx')
    expect(archivo).toBe('reporte-prueba.xlsx')
  })

  it('al terminar deja un aviso flotante con el nombre del archivo', async () => {
    const { avisosActuales, limpiarAvisos } = await import('../components/avisos')
    limpiarAvisos()

    await exportar('ventas-2026-11.xlsx', [{ nombre: 'Ventas', encabezados: ['Total'], filas: [[1]] }])

    expect(avisosActuales()).toEqual([
      expect.objectContaining({ titulo: 'Excel descargado', detalle: expect.stringContaining('ventas-2026-11.xlsx') }),
    ])
    limpiarAvisos()
  })
})
