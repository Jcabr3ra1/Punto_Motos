import writeXlsxFile from 'write-excel-file/browser'
import { describe, expect, it } from 'vitest'
import type { MonthlyReport } from '../api/types'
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
  consignments: {
    deliveries_count: 2,
    reports_total: 160_000,
    payments_total: 150_000,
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

type Celda = { value?: unknown; type?: unknown; textColor?: string; backgroundColor?: string; fontWeight?: string } | null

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

describe('excelMensual', () => {
  it('formatea el título del mes en español', () => {
    expect(tituloMes('2026-11')).toBe('Noviembre de 2026')
    expect(tituloMes('2026-01')).toBe('Enero de 2026')
  })

  it('arma las 5 hojas diseñadas con banners, formato de moneda y estados de inventario', () => {
    const hojas = construirHojasMensuales(REPORTE_EJEMPLO, null, null)
    expect(hojas.map((h) => h.sheet)).toEqual([
      'Resumen del mes',
      'Por día',
      'Tipos y servicios',
      'Productos vendidos',
      'Por reponer',
    ])
    expect(hojas[0].showGridLines).toBe(false)
    expect(hojas[1].stickyRowsCount).toBe(4)

    // Sin logo el título ocupa todo el ancho de la portada.
    const resumen = hojas[0].data
    expect(resumen[0][0]).toMatchObject({
      value: 'PUNTO MOTO — RECUENTO MENSUAL (Noviembre de 2026)',
      columnSpan: 7,
      backgroundColor: '#141517',
    })

    const porReponer = hojas[4].data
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
    const hoja = construirHojasMensuales({ ...REPORTE_EJEMPLO, products: productos }, null, null)[3].data
    expect(celdaCon(hoja, 'Producto 1')).toMatchObject({ fontWeight: 'bold', backgroundColor: '#F7FADF' })
    expect(celdaCon(hoja, 'Producto 10')).toMatchObject({ fontWeight: 'bold', backgroundColor: '#F7FADF' })
    expect(celdaCon(hoja, 'Producto 11').fontWeight).toBeUndefined()
  })

  it('genera un archivo .xlsx válido con write-excel-file sin errores de esquema', async () => {
    const hojas = construirHojasMensuales(REPORTE_EJEMPLO, OCTUBRE, IMAGENES)
    const blob = await writeXlsxFile(hojas).toBlob()
    expect(blob.size).toBeGreaterThan(2000)
    const bytes = new Uint8Array(await blob.slice(0, 2).arrayBuffer())
    // Los .xlsx son archivos ZIP y comienzan por 'PK'.
    expect(String.fromCharCode(bytes[0], bytes[1])).toBe('PK')
  })
})
