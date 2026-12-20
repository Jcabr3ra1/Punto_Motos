import { describe, expect, it } from 'vitest'
import { conFechasLegibles } from './fechas'

describe('conFechasLegibles', () => {
  it('escribe los días de la API como el resto del programa', () => {
    expect(conFechasLegibles('Liquidación 2026-12-05 · Deison Murillo')).toBe('Liquidación 5/12/2026 · Deison Murillo')
    expect(conFechasLegibles('Del 2026-11-01 al 2026-11-30')).toBe('Del 1/11/2026 al 30/11/2026')
  })

  it('no toca lo que no es una fecha', () => {
    expect(conFechasLegibles('Factura FV-1020, ref. 12026-12-201')).toBe('Factura FV-1020, ref. 12026-12-201')
  })
})
