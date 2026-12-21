// @vitest-environment node
import { strFromU8, unzipSync } from 'fflate'
// La versión de Node de la biblioteca escribe el mismo XML; el Blob de jsdom no conserva bien el zip.
import writeXlsxFile from 'write-excel-file/node'
import { describe, expect, it } from 'vitest'
import type { MonthlyReport, Sale } from '../api/types'
import { rasgosDeExcel } from './excelEstilo'
import { construirHojasMensuales, tituloMes } from './excelMensual'

const REPORTE_EJEMPLO: MonthlyReport = {
  month: '2026-11',
  date_from: '2026-11-01',
  date_to: '2026-11-30',
  business: {
    name: 'Punto Moto',
    tax_id: '900123456',
    address: 'Calle 10 # 5-20',
    phone: '3001234567',
  },
  sales: {
    count: 14,
    voided_count: 1,
    products_quantity: 28,
    products_total: 1_250_000,
    services_count: 9,
    services_total: 450_000,
    gross_total: 1_750_000,
    returns_count: 1,
    returns_total: 50_000,
    net_total: 1_700_000,
    cash_total: 1_100_000,
    transfer_total: 600_000,
  },
  cash: {
    sessions_count: 12,
    expenses_total: 85_000,
    owner_withdrawals_total: 300_000,
    incoming_total: 1_850_000,
    outgoing_total: 520_000,
  },
  purchases: {
    received_count: 3,
    received_total: 840_000,
    payments_total: 500_000,
  },
  workshop: {
    settlements_count: 6,
    labor_total: 450_000,
    mechanic_paid_total: 270_000,
    deductions_total: 0,
    shop_share_total: 180_000,
  },
  categories: [{ id: 1, name: 'Frenos', quantity: 20, total: 900_000 }],
  services: [{ id: 1, name: 'Cambio de pastillas', count: 9, total: 450_000 }],
  products: [
    { id: 1, code: 'FRE-PUL-001', name: 'Pastillas Pulsar', category_name: 'Frenos', quantity: 20, total: 900_000 },
  ],
  daily: [{ date: '2026-11-05', sales_count: 3, gross_total: 450_000, returns_total: 50_000, net_total: 400_000 }],
  low_stock: [
    { id: 1, code: 'FRE-PUL-001', name: 'Pastillas Pulsar', stock: 0, min_stock: 5 },
    { id: 2, code: 'ACE-UNI-002', name: 'Aceite 20W50', stock: 2, min_stock: 4 },
  ],
}

type Celda = { value?: unknown; type?: unknown; textColor?: string; backgroundColor?: string; fontWeight?: string; leftBorderStyle?: string } | null

function celdas(filas: unknown[][]): NonNullable<Celda>[] {
  return filas.flat().filter((c): c is NonNullable<Celda> => c !== null && typeof c === 'object')
}

function celdaCon(filas: unknown[][], valor: unknown): NonNullable<Celda> {
  const celda = celdas(filas).find((c) => c.value === valor)
  if (!celda) throw new Error(`No hay una celda con ${String(valor)}`)
  return celda
}

const OCTUBRE: MonthlyReport = {
  ...REPORTE_EJEMPLO,
  month: '2026-10',
  date_from: '2026-10-01',
  date_to: '2026-10-31',
  sales: { ...REPORTE_EJEMPLO.sales, net_total: 1_500_000, cash_total: 1_000_000, transfer_total: 700_000 },
  cash: { ...REPORTE_EJEMPLO.cash, expenses_total: 100_000 },
  purchases: { ...REPORTE_EJEMPLO.purchases, received_total: 600_000 },
}

const PNG = new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' })
const IMAGENES = { logo: PNG, porDia: PNG, porTipo: PNG, medios: PNG }

function ventaDelMes(cambios: Partial<Sale>): Sale {
  return {
    id: 1,
    number: 1,
    customer: null,
    total: 0,
    items_count: 0,
    services_count: 0,
    is_voided: false,
    created_by: 'ana',
    created_at: '2026-11-05T10:00:00-05:00',
    ...cambios,
  }
}

// La API las entrega de la más reciente a la más antigua.
const VENTAS: Sale[] = [
  ventaDelMes({ id: 3, number: 103, total: 40_000, items_count: 1, services_count: 1, created_at: '2026-11-06T09:05:00-05:00', created_by: 'deison' }),
  ventaDelMes({ id: 2, number: 102, total: 15_000, items_count: 1, is_voided: true, created_at: '2026-11-05T16:40:00-05:00' }),
  ventaDelMes({
    id: 1,
    number: 101,
    total: 64_000,
    items_count: 2,
    customer: { id: 18, name: 'Ana Gómez', phone: '3001234567' },
    // 23:30 en Colombia ya es el día 6 en UTC: la fecha debe ser la de Colombia.
    created_at: '2026-11-05T23:30:00-05:00',
  }),
]

describe('registro de ventas', () => {
  const hojaRegistro = (ventas: Sale[]) => construirHojasMensuales(REPORTE_EJEMPLO, null, null, ventas)[1]
  const valores = (fila: unknown[]) => fila.map((c) => (c && typeof c === 'object' && 'value' in c ? c.value : null))

  it('lista cada recibo del mes en orden, con fecha y hora de Colombia como fechas de Excel', () => {
    const hoja = hojaRegistro(VENTAS)
    expect(hoja.data[0][0]).toMatchObject({ value: 'REGISTRO DE VENTAS — NOVIEMBRE DE 2026', backgroundColor: '#141517' })
    expect(valores(hoja.data[3])).toEqual(['Recibo N.º', 'Fecha', 'Hora', 'Cliente', 'Teléfono', 'Vendió', 'Referencias', 'Servicios', 'Estado', 'Total'])
    // 46331 es el 5 de noviembre de 2026; la hora va como fracción del día.
    const [anulada, ana, deison] = [hoja.data[4], hoja.data[5], hoja.data[6]].map(valores)
    expect(anulada).toEqual([102, 46331, expect.closeTo((16 + 40 / 60) / 24, 6), 'Sin cliente', '', 'ana', 1, 0, 'Anulada', 15_000])
    expect(ana).toEqual([101, 46331, expect.closeTo(23.5 / 24, 6), 'Ana Gómez', '3001234567', 'ana', 2, 0, 'Vigente', 64_000])
    expect(deison).toEqual([103, 46332, expect.closeTo((9 + 5 / 60) / 24, 6), 'Sin cliente', '', 'deison', 1, 1, 'Vigente', 40_000])
    expect(hoja.data[6][1]).toMatchObject({ type: Number, format: 'd mmm yyyy' })
    expect(hoja.data[6][2]).toMatchObject({ type: Number, format: 'hh:mm' })
    expect(hoja.data[6][9]).toMatchObject({ type: Number, format: '$ #,##0' })
  })

  it('cuenta un recibo repetido una sola vez', () => {
    const hoja = hojaRegistro([...VENTAS, VENTAS[0]])
    // Banda (3), encabezado, 3 recibos, la fila en blanco y el total.
    expect(hoja.data).toHaveLength(9)
  })

  it('marca las anuladas sin color en las vigentes', () => {
    const hoja = hojaRegistro(VENTAS)
    expect(hoja.data[4][8]).toMatchObject({ value: 'Anulada', backgroundColor: '#FEE2E2', textColor: '#991B1B' })
    expect(hoja.data[5][8]).toMatchObject({ value: 'Vigente', textColor: '#5B5E66' })
    expect(hoja.data[5][8]).not.toHaveProperty('backgroundColor', '#DCFCE7')
  })

  it('los totales suman solo los recibos vigentes que deja ver el filtro', () => {
    const hoja = hojaRegistro(VENTAS)
    const total = hoja.data.at(-1) as Array<{ type?: unknown; value?: unknown; format?: string }>
    expect(total[0].value).toBe('TOTAL')
    // En blanco antes del TOTAL: si no, Excel estira el filtro hasta él y lo oculta al filtrar.
    expect(valores(hoja.data.at(-2) as unknown[]).every((v) => v === '' || v === null)).toBe(true)
    const vigentesVisibles = (funcion: number, col: string) =>
      `SUMPRODUCT(SUBTOTAL(${funcion},OFFSET(${col}5,ROW(${col}5:${col}7)-ROW(${col}5),0)),--(I5:I7="Vigente"))`
    expect(total[6]).toMatchObject({ type: 'Formula', value: vigentesVisibles(109, 'G') })
    expect(total[7]).toMatchObject({ type: 'Formula', value: vigentesVisibles(109, 'H') })
    expect(total[8]).toMatchObject({ type: 'Formula', value: vigentesVisibles(103, 'I'), format: '[=1]0" vigente";0" vigentes"' })
    expect(total[9]).toMatchObject({ type: 'Formula', value: vigentesVisibles(109, 'J'), format: '$ #,##0' })
  })

  it('deja fijos los encabezados y pone filtros sobre los recibos', () => {
    const hoja = hojaRegistro(VENTAS)
    expect(hoja.stickyRowsCount).toBe(4)
    expect(hoja.filtro).toBe('A4:J7')
  })

  it('sin ventas lo dice y no pone filtros', () => {
    const hoja = hojaRegistro([])
    expect(celdaCon(hoja.data, 'Sin ventas registradas en este mes.')).toBeTruthy()
    expect(hoja.filtro).toBeUndefined()
  })
})

describe('excelMensual', () => {
  it('formatea el título del mes en español', () => {
    expect(tituloMes('2026-11')).toBe('Noviembre de 2026')
    expect(tituloMes('2026-01')).toBe('Enero de 2026')
  })

  it('arma las 6 hojas diseñadas con banners, formato de moneda y estados de inventario', () => {
    const hojas = construirHojasMensuales(REPORTE_EJEMPLO, null, null)
    expect(hojas.map((h) => h.sheet)).toEqual([
      'Resumen del mes',
      'Registro de ventas',
      'Por día',
      'Tipos y servicios',
      'Productos vendidos',
      'Por reponer',
    ])
    expect(hojas[0].showGridLines).toBe(false)
    expect(hojas[2].stickyRowsCount).toBe(4)

    // Sin logo el título ocupa todo el ancho de la portada.
    const resumen = hojas[0].data
    expect(resumen[0][0]).toMatchObject({
      value: 'PUNTO MOTO — RECUENTO MENSUAL (Noviembre de 2026)',
      columnSpan: 7,
      backgroundColor: '#141517',
    })

    const porReponer = hojas[5].data
    expect(porReponer[4][4]).toMatchObject({ value: 'Agotado', backgroundColor: '#FEE2E2' })
    expect(porReponer[5][4]).toMatchObject({ value: 'Stock bajo', backgroundColor: '#FEF3C7' })
  })

  it('la portada trae las 4 tarjetas con su cifra como número', () => {
    const resumen = construirHojasMensuales(REPORTE_EJEMPLO, null, null)[0].data
    for (const etiqueta of ['VENTA NETA', 'COBRADO', 'GASTOS DE CAJA', 'COMPRAS RECIBIDAS']) {
      expect(celdaCon(resumen, etiqueta)).toBeTruthy()
    }
    expect(celdaCon(resumen, 1_700_000).type).toBe(Number)
    expect(celdaCon(resumen, 85_000).type).toBe(Number)
    expect(celdaCon(resumen, 840_000).type).toBe(Number)
  })

  it('sin el mes anterior dice «Sin datos de octubre» y la columna anterior queda en raya', () => {
    const resumen = construirHojasMensuales(REPORTE_EJEMPLO, null, null)[0].data
    expect(celdas(resumen).filter((c) => c.value === 'Sin datos de octubre')).toHaveLength(4)
    expect(celdas(resumen).filter((c) => c.value === 'Mes anterior').length).toBeGreaterThan(0)
    expect(celdas(resumen).filter((c) => c.value === '—').length).toBeGreaterThan(0)
  })

  it('compara con el mes anterior: ingresos que suben en verde y gastos que bajan en verde', () => {
    const resumen = construirHojasMensuales(REPORTE_EJEMPLO, OCTUBRE, null)[0].data
    // Venta neta 1.700.000 frente a 1.500.000: sube 13 %.
    expect(celdaCon(resumen, '▲ 13 % frente a octubre').textColor).toBe('#1E6B34')
    // Cobrado 1.700.000 frente a 1.700.000.
    expect(celdaCon(resumen, '= igual que octubre').textColor).toBe('#5B5E66')
    // Gastos 85.000 frente a 100.000: bajan 15 %, es bueno.
    expect(celdaCon(resumen, '▼ 15 % frente a octubre').textColor).toBe('#1E6B34')
    // Compras 840.000 frente a 600.000: suben 40 %, se marca en ámbar.
    expect(celdaCon(resumen, '▲ 40 % frente a octubre').textColor).toBe('#92400E')
    // La columna «Mes anterior» trae la cifra de octubre como número.
    expect(celdaCon(resumen, 1_500_000).type).toBe(Number)
  })

  it('en enero compara con diciembre del año anterior', () => {
    const enero = { ...REPORTE_EJEMPLO, month: '2027-01' }
    const resumen = construirHojasMensuales(enero, null, null)[0].data
    expect(celdas(resumen).some((c) => c.value === 'Sin datos de diciembre de 2026')).toBe(true)
  })

  it('ancla el logo y las 3 gráficas en la portada solo cuando hay imágenes', () => {
    const sinImagenes = construirHojasMensuales(REPORTE_EJEMPLO, null, null)[0]
    expect(sinImagenes.images ?? []).toHaveLength(0)

    const conImagenes = construirHojasMensuales(REPORTE_EJEMPLO, null, IMAGENES)[0]
    expect(conImagenes.images).toHaveLength(4)
    for (const imagen of conImagenes.images ?? []) {
      expect(imagen.contentType).toBe('image/png')
      expect(imagen.anchor.row).toBeGreaterThan(0)
      expect(imagen.anchor.column).toBeGreaterThan(0)
    }
    // Con logo, el título pasa a la columna B.
    expect(conImagenes.data[0][1]).toMatchObject({ value: 'PUNTO MOTO — RECUENTO MENSUAL (Noviembre de 2026)', columnSpan: 6 })

    const sinLogo = construirHojasMensuales(REPORTE_EJEMPLO, null, { ...IMAGENES, logo: null })[0]
    expect(sinLogo.images).toHaveLength(3)
  })

  it('resalta los 10 productos que más recaudaron', () => {
    const productos = Array.from({ length: 12 }, (_, i) => ({
      id: i + 1,
      code: `P-${i + 1}`,
      name: `Producto ${i + 1}`,
      category_name: 'Frenos',
      quantity: 1,
      total: 1000 * (12 - i),
    }))
    const hoja = construirHojasMensuales({ ...REPORTE_EJEMPLO, products: productos }, null, null)[4].data
    // Nombre en negrilla y una franja lima a la izquierda del código; el lima de fondo queda para los totales.
    expect(celdaCon(hoja, 'Producto 1')).toMatchObject({ fontWeight: 'bold' })
    expect(celdaCon(hoja, 'Producto 1')).not.toHaveProperty('backgroundColor', '#F7FADF')
    expect(celdaCon(hoja, 'P-10')).toMatchObject({ leftBorderColor: '#D4E157', leftBorderStyle: 'thick' })
    expect(celdaCon(hoja, 'Producto 11').fontWeight).toBeUndefined()
    expect(celdaCon(hoja, 'P-11').leftBorderStyle).toBeUndefined()
  })

  it('escribe el libro real con filtro en el registro, saltos en la portada y títulos de impresión', async () => {
    const hojas = construirHojasMensuales(REPORTE_EJEMPLO, OCTUBRE, IMAGENES, VENTAS)
    const archivo = await writeXlsxFile(hojas, { features: [rasgosDeExcel] }).toBuffer()
    const zip = unzipSync(new Uint8Array(archivo))
    const leer = (ruta: string) => strFromU8(zip[ruta])

    // Los .xlsx son archivos ZIP y comienzan por 'PK'.
    expect(String.fromCharCode(archivo[0], archivo[1])).toBe('PK')
    const portada = leer('xl/worksheets/sheet1.xml')
    expect(portada).toMatch(/<rowBreaks count="\d+" manualBreakCount="\d+">/)
    expect(portada).not.toContain('<autoFilter')
    const registro = leer('xl/worksheets/sheet2.xml')
    expect(registro.match(/<autoFilter ref="A4:J7"\/>/g)).toHaveLength(1)
    expect(registro).toContain('<f>SUMPRODUCT(SUBTOTAL(109,OFFSET(J5,ROW(J5:J7)-ROW(J5),0)),--(I5:I7="Vigente"))</f>')
    const libro = leer('xl/workbook.xml')
    expect(libro).toContain(`<definedName name="_xlnm.Print_Titles" localSheetId="1">'Registro de ventas'!$4:$4</definedName>`)
    expect(libro).toContain(`<definedName name="_xlnm._FilterDatabase" localSheetId="1" hidden="1">'Registro de ventas'!$A$4:$J$7</definedName>`)
  })

})
