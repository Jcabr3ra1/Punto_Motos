import { act, render, screen } from '@testing-library/react'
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

function Libro({ inicial, error }: { inicial: number; error?: unknown }) {
  const lista = useRef<HTMLElement>(null)
  const [elegida, setElegida] = useState(inicial)
  const { pagina, porPagina } = usePaginaDelLibro(lista, elegida, setElegida)
  usePaginaExistente(error, pagina, setElegida)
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

  it('si la página ya no existe (se borró lo último que tenía), vuelve a la anterior', () => {
    const { rerender } = render(<Libro inicial={3} />)
    medir(9)
    rerender(<Libro inicial={3} error={{ code: 'not_found', message: 'Página inválida.', fields: {} }} />)
    expect(screen.getByText(/^página [12] de 9/)).toBeInTheDocument()
  })
})
