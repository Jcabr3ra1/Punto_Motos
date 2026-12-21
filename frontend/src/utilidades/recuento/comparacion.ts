/** `'2026-01'` → `'2025-12'`. */
export function mesAnterior(month: string): string {
  const [anio, mes] = month.split('-').map(Number)
  return mes === 1 ? `${anio - 1}-12` : `${anio}-${String(mes - 1).padStart(2, '0')}`
}

export interface Variacion {
  /** Diferencia en porcentaje, redondeada. `null` si el mes anterior fue 0 o no hay datos de él. */
  porcentaje: number | null
  sentido: 'sube' | 'baja' | 'igual' | 'sin-datos'
}

/** Cuánto cambió `actual` frente a `anterior`. Sin `anterior` (no se pudo consultar) no hay comparación. */
export function variacion(actual: number, anterior: number | undefined): Variacion {
  if (anterior === undefined) return { porcentaje: null, sentido: 'sin-datos' }
  const sentido = actual > anterior ? 'sube' : actual < anterior ? 'baja' : 'igual'
  if (anterior === 0) return { porcentaje: actual === 0 ? 0 : null, sentido }
  return { porcentaje: Math.round((Math.abs(actual - anterior) / anterior) * 100), sentido }
}

/** `'▲ 12 % frente a octubre'`, `'= igual que octubre'`, `'Sin datos de octubre'`… */
export function textoVariacion(v: Variacion, mesAnteriorNombre: string): string {
  if (v.sentido === 'sin-datos') return `Sin datos de ${mesAnteriorNombre}`
  if (v.sentido === 'igual') return `= igual que ${mesAnteriorNombre}`
  const flecha = v.sentido === 'sube' ? '▲' : '▼'
  if (v.porcentaje === null) return `${flecha} en ${mesAnteriorNombre} fue $ 0`
  if (v.porcentaje === 0) return `${flecha} menos de 1 % frente a ${mesAnteriorNombre}`
  return `${flecha} ${v.porcentaje} % frente a ${mesAnteriorNombre}`
}
