import { describe, expect, it } from 'vitest'
import { mesAnterior, textoVariacion, variacion } from './comparacion'

describe('mesAnterior', () => {
  it('resta un mes, y de enero pasa a diciembre del año anterior', () => {
    expect(mesAnterior('2026-11')).toBe('2026-10')
    expect(mesAnterior('2026-10')).toBe('2026-09')
    expect(mesAnterior('2026-01')).toBe('2025-12')
  })
})

describe('variacion', () => {
  it('calcula cuánto subió o bajó, redondeado', () => {
    expect(variacion(112, 100)).toEqual({ porcentaje: 12, sentido: 'sube' })
    expect(variacion(96, 100)).toEqual({ porcentaje: 4, sentido: 'baja' })
    expect(variacion(50, 50)).toEqual({ porcentaje: 0, sentido: 'igual' })
    expect(variacion(1001, 1000)).toEqual({ porcentaje: 0, sentido: 'sube' })
  })

  it('no da porcentaje si el mes anterior fue cero o no hay datos', () => {
    expect(variacion(50, 0)).toEqual({ porcentaje: null, sentido: 'sube' })
    expect(variacion(0, 0)).toEqual({ porcentaje: 0, sentido: 'igual' })
    expect(variacion(50, undefined)).toEqual({ porcentaje: null, sentido: 'sin-datos' })
  })
})

describe('textoVariacion', () => {
  it('dice la diferencia frente al mes anterior', () => {
    expect(textoVariacion({ porcentaje: 12, sentido: 'sube' }, 'octubre')).toBe('▲ 12 % frente a octubre')
    expect(textoVariacion({ porcentaje: 4, sentido: 'baja' }, 'octubre')).toBe('▼ 4 % frente a octubre')
    expect(textoVariacion({ porcentaje: 0, sentido: 'igual' }, 'octubre')).toBe('= igual que octubre')
    expect(textoVariacion({ porcentaje: 0, sentido: 'sube' }, 'octubre')).toBe('▲ menos de 1 % frente a octubre')
  })

  it('sin porcentaje lo dice claro', () => {
    expect(textoVariacion({ porcentaje: null, sentido: 'sube' }, 'octubre')).toBe('▲ en octubre fue $ 0')
    expect(textoVariacion({ porcentaje: null, sentido: 'sin-datos' }, 'octubre')).toBe('Sin datos de octubre')
  })
})
