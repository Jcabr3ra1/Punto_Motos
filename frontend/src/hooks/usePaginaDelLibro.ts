import { useEffect, useRef, useState, type RefObject } from 'react'
import { isApiError } from '../api/client'
import { MEDIDAS_DEL_LIBRO, useMedidaDeFilas } from './useFilasQueCaben'

/**
 * La página de un libro junto con las filas que caben. Al maximizar, restaurar o estirar la ventana cambian las filas
 * por página: la página se ajusta para seguir mostrando la primera fila que se veía. Sin esto, la página 4 de una
 * ventana pequeña no existe al maximizar y la API responde con un error.
 */
export function usePaginaDelLibro(contenedor: RefObject<HTMLElement | null>, elegida: number, irA: (pagina: number) => void) {
  const { filas, medido } = useMedidaDeFilas(contenedor, MEDIDAS_DEL_LIBRO)
  // Con cuántas filas se eligió la página. Hasta la primera medida no hay nada que ajustar.
  const [ancla, setAncla] = useState({ elegida, filas, medido })

  let pagina = elegida
  if (ancla.elegida !== elegida || (medido && !ancla.medido)) {
    setAncla({ elegida, filas, medido })
  } else if (ancla.filas !== filas) {
    pagina = Math.floor(((elegida - 1) * ancla.filas) / filas) + 1
    if (pagina === elegida) setAncla({ elegida, filas, medido })
  }

  const guardar = useRef(irA)
  useEffect(() => {
    guardar.current = irA
  })
  useEffect(() => {
    if (pagina !== elegida) guardar.current(pagina)
  }, [pagina, elegida])

  return { pagina, porPagina: filas }
}

/** Si la página pedida ya no existe (por ejemplo, se eliminó lo único que tenía), muestra la anterior. */
export function usePaginaExistente(error: unknown, pagina: number, irA: (pagina: number) => void) {
  const ir = useRef(irA)
  useEffect(() => {
    ir.current = irA
  })
  const noExiste = pagina > 1 && isApiError(error) && error.code === 'not_found'
  useEffect(() => {
    if (noExiste) ir.current(pagina - 1)
  }, [noExiste, pagina])
}
