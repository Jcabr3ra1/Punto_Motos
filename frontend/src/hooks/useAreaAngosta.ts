import { useEffect, useState } from 'react'

/** Ancho del área de trabajo por debajo del cual la ficha deja de ir al lado y se abre como panel lateral. */
export const ANCHO_ANGOSTO = 960

/** Sin medidas (pruebas) se considera ancha. El ancho útil, como el de las consultas de contenedor, va sin márgenes. */
function mideAngosta(): boolean {
  const area = document.getElementById('contenido')
  if (!area || area.clientWidth === 0) return false
  const { paddingLeft, paddingRight } = getComputedStyle(area)
  return area.clientWidth - Number.parseFloat(paddingLeft) - Number.parseFloat(paddingRight) < ANCHO_ANGOSTO
}

/**
 * Si el área de trabajo (#contenido) mide menos de 960px. Depende del menú recogido o no, por eso se mide el área y
 * no la ventana. Se mide desde el primer dibujo: así, en una ventana angosta, la ficha abre directamente como panel
 * lateral en vez de aparecer un instante al lado y saltar.
 */
export function useAreaAngosta(): boolean {
  const [angosta, setAngosta] = useState(mideAngosta)
  useEffect(() => {
    const area = document.getElementById('contenido')
    if (!area || typeof ResizeObserver === 'undefined') return
    const observador = new ResizeObserver(([entrada]) => setAngosta(entrada.contentRect.width < ANCHO_ANGOSTO))
    observador.observe(area)
    return () => observador.disconnect()
  }, [])
  return angosta
}
