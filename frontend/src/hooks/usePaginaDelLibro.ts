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
  // La primera fila de la página que eligió la persona. Los ajustes parten siempre de ella y no la cambian: así, al
  // estirar la ventana poco a poco la página no se va corriendo, y al restaurarla vuelve a la de antes. `ajustada` es
  // la página que pidió el último ajuste, para no confundirla con una elección.
  const primeraDe = (cual: number) => ({ elegida: cual, ajustada: cual, primera: (cual - 1) * filas, medido })
  const [ancla, setAncla] = useState(() => primeraDe(elegida))

  let pagina = elegida
  // Hasta la primera medida no hay nada que ajustar.
  if ((medido && !ancla.medido) || (elegida !== ancla.elegida && elegida !== ancla.ajustada)) {
    setAncla(primeraDe(elegida))
  } else {
    pagina = Math.floor(ancla.primera / filas) + 1
    if (elegida !== ancla.elegida || pagina !== ancla.ajustada) setAncla({ ...ancla, elegida, ajustada: pagina })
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

/**
 * Si la página pedida ya no existe (por ejemplo, se eliminó lo único que tenía), muestra la anterior. Si esa tampoco
 * existe, va a la primera: nunca retrocede de una en una pidiendo página tras página.
 */
export function usePaginaExistente(error: unknown, pagina: number, irA: (pagina: number) => void) {
  const ir = useRef(irA)
  useEffect(() => {
    ir.current = irA
  })
  const retrocedida = useRef(0)
  const noExiste = pagina > 1 && isApiError(error) && error.code === 'not_found'
  useEffect(() => {
    if (!noExiste) return
    const destino = retrocedida.current === pagina ? 1 : pagina - 1
    retrocedida.current = destino
    ir.current(destino)
  }, [noExiste, pagina])
}
