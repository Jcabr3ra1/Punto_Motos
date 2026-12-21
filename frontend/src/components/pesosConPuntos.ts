/** Máximo de dígitos: un billón menos un peso, de sobra para cualquier cobro. */
const MAX_DIGITOS = 12

/**
 * Deja solo los dígitos de lo que se escribió o se pegó: `'$ 50.000'` → `'50000'`. Lo que va después de una coma son
 * centavos y no cuenta. Sin ceros a la izquierda, salvo el cero solo.
 */
export function soloDigitos(texto: string): string {
  const entero = texto.split(',')[0]
  const digitos = entero.replace(/\D/g, '').replace(/^0+(?=\d)/, '')
  return digitos.slice(0, MAX_DIGITOS)
}

/** Dígitos con punto de miles: `'1250000'` → `'1.250.000'`. */
export function conPuntos(digitos: string): string {
  return digitos.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
}
