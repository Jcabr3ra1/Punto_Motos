import { describe, expect, it } from 'vitest'
import { graficaMediosDePago, graficaPorTipo, graficaVentasPorDia } from './graficas'

const contar = (texto: string, patron: RegExp) => (texto.match(patron) ?? []).length

describe('graficaVentasPorDia', () => {
  it('dibuja una columna por cada día del mes, también los días sin ventas', () => {
    const g = graficaVentasPorDia(
      [
        { date: '2026-11-05', sales_count: 3, gross_total: 450_000, returns_total: 50_000, net_total: 400_000 },
        { date: '2026-11-20', sales_count: 5, gross_total: 900_000, returns_total: 0, net_total: 900_000 },
      ],
      '2026-11',
    )
    expect(contar(g.svg, /data-dia="/g)).toBe(30)
    expect(g.svg).toContain('data-dia="20"')
    expect(g.svg).toContain('Venta neta por día')
    expect(g.svg).not.toContain('NaN')
    expect(g.svg.startsWith('<svg')).toBe(true)
    expect(g).toMatchObject({ ancho: 800, alto: 230 })
  })

  it('febrero y los meses de 31 días tienen sus días', () => {
    expect(contar(graficaVentasPorDia([], '2027-02').svg, /data-dia="/g)).toBe(0)
    const enero = graficaVentasPorDia(
      [{ date: '2026-01-31', sales_count: 1, gross_total: 10_000, returns_total: 0, net_total: 10_000 }],
      '2026-01',
    )
    expect(contar(enero.svg, /data-dia="/g)).toBe(31)
  })

  it('sin ventas muestra un mensaje en lugar de columnas vacías', () => {
    const g = graficaVentasPorDia([], '2026-11')
    expect(g.svg).toContain('Sin ventas en este mes')
    expect(g.svg).not.toContain('NaN')
  })

  it('un día con más devoluciones que ventas no dibuja una columna negativa', () => {
    const g = graficaVentasPorDia(
      [
        { date: '2026-11-02', sales_count: 1, gross_total: 10_000, returns_total: 60_000, net_total: -50_000 },
        { date: '2026-11-03', sales_count: 1, gross_total: 100_000, returns_total: 0, net_total: 100_000 },
      ],
      '2026-11',
    )
    expect(g.svg).not.toMatch(/height="-/)
  })
})

describe('eje de la venta por día', () => {
  it('usa pasos limpios y no redondea 2.500 a «3 mil»', () => {
    const g = graficaVentasPorDia([{ date: '2026-11-02', sales_count: 1, gross_total: 9_000, returns_total: 0, net_total: 9_000 }], '2026-11')
    expect(g.svg).toContain('$ 2,5 mil')
    expect(g.svg).toContain('$ 10 mil')
    expect(g.svg).not.toContain('$ 3 mil')
  })

  it('con 629.651 el eje llega a 800 mil y no a 1 M', () => {
    const g = graficaVentasPorDia([{ date: '2026-11-30', sales_count: 1, gross_total: 629_651, returns_total: 0, net_total: 629_651 }], '2026-11')
    expect(g.svg).toContain('$ 800 mil')
    expect(g.svg).not.toContain('$ 1 M')
  })
})

describe('graficaPorTipo', () => {
  it('ordena de mayor a menor y suma en «Otros» lo que pasa de 8 tipos', () => {
    const tipos = Array.from({ length: 10 }, (_, i) => ({ id: i, name: `Tipo ${i}`, quantity: 1, total: (i + 1) * 1000 }))
    const g = graficaPorTipo(tipos)
    expect(contar(g.svg, /data-tipo="/g)).toBe(9)
    expect(g.svg.indexOf('Tipo 9')).toBeLessThan(g.svg.indexOf('Tipo 8'))
    // Otros = Tipo 0 + Tipo 1 = 1.000 + 2.000
    expect(g.svg).toContain('Otros')
    expect(g.svg).toContain('$ 3.000')
    expect(g).toMatchObject({ ancho: 390, alto: 230 })
  })

  it('escapa los símbolos y recorta los nombres largos', () => {
    const g = graficaPorTipo([
      { id: 1, name: 'Lubricantes & aditivos <premium> para motor', quantity: 1, total: 5000 },
    ])
    // Se recorta a 22 caracteres antes de escapar: «Lubricantes & aditivo…».
    expect(g.svg).toContain('Lubricantes &amp; aditivo…')
    expect(g.svg).not.toContain('<premium>')
  })

  it('sin ventas de productos muestra un mensaje', () => {
    expect(graficaPorTipo([]).svg).toContain('Sin ventas de productos en este mes')
  })
})

describe('graficaMediosDePago', () => {
  it('muestra efectivo y transferencia con su valor y porcentaje', () => {
    const g = graficaMediosDePago(1_100_000, 600_000)
    expect(g.svg).toContain('Efectivo')
    expect(g.svg).toContain('Transferencia')
    expect(g.svg).toContain('$ 1.100.000')
    expect(g.svg).toContain('65 % de lo cobrado')
    expect(g.svg).toContain('$ 600.000')
    expect(g.svg).toContain('35 % de lo cobrado')
    expect(g.svg).toContain('Total cobrado: $ 1.700.000')
  })

  it('sin cobros muestra un mensaje', () => {
    const g = graficaMediosDePago(0, 0)
    expect(g.svg).toContain('Sin cobros en este mes')
    expect(g.svg).not.toContain('NaN')
  })
})
