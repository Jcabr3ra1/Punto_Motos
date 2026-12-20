import { act, render, renderHook, screen } from '@testing-library/react'
import { useRef, useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MEDIDAS_DEL_LIBRO } from './useFilasQueCaben'
import { usePaginaDelLibro, usePaginaExistente } from './usePaginaDelLibro'

let medir: (filas: number) => void = () => {}

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(avisar: (entradas: unknown[]) => void) {
        medir = (filas) =>
          act(() => avisar([{ borderBoxSize: [{ blockSize: MEDIDAS_DEL_LIBRO.fijo + filas * MEDIDAS_DEL_LIBRO.fila }] }]))
      }
      observe() {}
      disconnect() {}
    },
  )
})
afterEach(() => vi.unstubAllGlobals())

const pedidas: string[] = []

function Libro({ inicial }: { inicial: number }) {
  const lista = useRef<HTMLElement>(null)
  const [elegida, setElegida] = useState(inicial)
  const { pagina, porPagina } = usePaginaDelLibro(lista, elegida, setElegida)
  pedidas.push(`${pagina}/${porPagina}`)
  return (
    <section ref={lista}>
      <p>
        página {pagina} de {porPagina}; elegida {elegida}
      </p>
      <button type="button" onClick={() => setElegida(elegida + 1)}>
        Siguiente
      </button>
    </section>
  )
}

describe('usePaginaDelLibro', () => {
  beforeEach(() => void (pedidas.length = 0))

  it('al maximizar, la página sigue mostrando la primera fila que se veía', () => {
    render(<Libro inicial={4} />)
    medir(5)
    expect(screen.getByText('página 4 de 5; elegida 4')).toBeInTheDocument()

    // Empezaba en la fila 16: con 14 por página, está en la segunda.
    medir(14)
    expect(screen.getByText('página 2 de 14; elegida 2')).toBeInTheDocument()
    // Nunca se pide la página 4 con 14 filas: no existe y la API responde con un error.
    expect(pedidas).not.toContain('4/14')
  })

  it('la primera medida no cambia la página con la que se abrió', () => {
    render(<Libro inicial={3} />)
    medir(9)
    expect(screen.getByText('página 3 de 9; elegida 3')).toBeInTheDocument()
  })

  it('después de cambiar de página, el ajuste parte de la nueva', () => {
    render(<Libro inicial={1} />)
    medir(10)
    act(() => screen.getByRole('button', { name: 'Siguiente' }).click())
    act(() => screen.getByRole('button', { name: 'Siguiente' }).click())
    medir(5)
    expect(screen.getByText('página 5 de 5; elegida 5')).toBeInTheDocument()
  })

  it('al estirar la ventana poco a poco, la página no se va corriendo', () => {
    render(<Libro inicial={4} />)
    for (let filas = 10; filas <= 20; filas++) medir(filas)
    // Empezaba en la fila 31: con 20 por página, está en la segunda.
    expect(screen.getByText('página 2 de 20; elegida 2')).toBeInTheDocument()
  })

  it('al maximizar y restaurar, vuelve a la página de antes', () => {
    render(<Libro inicial={4} />)
    medir(10)
    medir(20)
    medir(10)
    expect(screen.getByText('página 4 de 10; elegida 4')).toBeInTheDocument()
  })
})

describe('usePaginaExistente', () => {
  const noExiste = { code: 'not_found', message: 'Página inválida.', fields: {} }
  const abrir = (error: unknown, pagina: number) => {
    const irA = vi.fn()
    const vista = renderHook((p) => usePaginaExistente(p.error, p.pagina, irA), { initialProps: { error, pagina } })
    return { irA, ...vista }
  }

  it('si la página ya no existe (se borró lo último que tenía), vuelve a la anterior', () => {
    const { irA } = abrir(noExiste, 3)
    expect(irA.mock.calls).toEqual([[2]])
  })

  it('si la anterior tampoco existe, va a la primera en vez de retroceder de una en una', () => {
    const { irA, rerender } = abrir(noExiste, 500)
    rerender({ error: null, pagina: 499 })
    rerender({ error: noExiste, pagina: 499 })
    expect(irA.mock.calls).toEqual([[499], [1]])
  })

  it('con otro error, o en la primera página, no cambia de página', () => {
    expect(abrir({ ...noExiste, code: 'server_error' }, 3).irA).not.toHaveBeenCalled()
    expect(abrir(noExiste, 1).irA).not.toHaveBeenCalled()
  })
})
