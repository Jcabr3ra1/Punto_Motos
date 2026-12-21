import type { ChangeEvent, InputHTMLAttributes } from 'react'
import { conPuntos, soloDigitos } from './pesosConPuntos'

export interface EntradaDePesosProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange' | 'inputMode'> {
  /** Solo dígitos, sin puntos: `'50000'`. Vacío si no se escribió nada. */
  valor: string
  onCambiar: (digitos: string) => void
}

/** Cuántos dígitos hay antes de la posición `posicion` del texto. */
function digitosAntes(texto: string, posicion: number): number {
  return texto.slice(0, posicion).replace(/\D/g, '').length
}

/** Posición en el texto con puntos justo después del dígito número `cantidad`. */
function posicionTrasDigitos(texto: string, cantidad: number): number {
  if (cantidad === 0) return 0
  let vistos = 0
  for (let i = 0; i < texto.length; i++) {
    if (/\d/.test(texto[i])) vistos++
    if (vistos === cantidad) return i + 1
  }
  return texto.length
}

/**
 * Pesos enteros con puntos de miles mientras se escriben (`1.250.000`), sin etiqueta: para celdas de tabla y para
 * `CampoDePesos`. Es un campo de texto y no de número: así no muestra flechas, la rueda del ratón no cambia la cifra y
 * se pueden ver los puntos. Guarda solo los dígitos.
 */
export function EntradaDePesos({ valor, onCambiar, ...resto }: EntradaDePesosProps) {
  function alCambiar(evento: ChangeEvent<HTMLInputElement>) {
    const entrada = evento.target
    const digitos = soloDigitos(entrada.value)
    // Los puntos se mueven al escribir: el cursor se deja después del mismo dígito en que estaba.
    const antes = digitosAntes(entrada.value, entrada.selectionStart ?? entrada.value.length)
    onCambiar(digitos)
    const texto = conPuntos(digitos)
    requestAnimationFrame(() => {
      if (document.activeElement !== entrada) return
      const posicion = posicionTrasDigitos(texto, Math.min(antes, digitos.length))
      entrada.setSelectionRange(posicion, posicion)
    })
  }

  return (
    <input autoComplete="off" {...resto} type="text" inputMode="numeric" value={conPuntos(valor)} onChange={alCambiar} />
  )
}
