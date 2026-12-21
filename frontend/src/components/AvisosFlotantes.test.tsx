import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AvisosFlotantes } from './AvisosFlotantes'
import { DURACION_AVISO_MS, avisarDescarga, limpiarAvisos } from './avisos'

afterEach(() => {
  act(() => limpiarAvisos())
  vi.useRealTimers()
})

describe('AvisosFlotantes', () => {
  it('muestra el aviso de una descarga con el nombre del archivo y dónde quedó', () => {
    render(<AvisosFlotantes />)

    act(() => avisarDescarga('Recuento de octubre de 2026 descargado', 'recuento-mensual-2026-10.xlsx'))

    const aviso = screen.getByText('Recuento de octubre de 2026 descargado').closest('[aria-live]')
    expect(aviso).toHaveTextContent('Recuento de octubre de 2026 descargado')
    expect(aviso).toHaveTextContent('recuento-mensual-2026-10.xlsx')
    expect(aviso).toHaveTextContent('carpeta Descargas')
  })

  it('se cierra solo pasados unos segundos', () => {
    vi.useFakeTimers()
    render(<AvisosFlotantes />)

    act(() => avisarDescarga('Recuento descargado', 'recuento.xlsx'))
    expect(screen.getByText('Recuento descargado')).toBeInTheDocument()

    act(() => vi.advanceTimersByTime(DURACION_AVISO_MS))
    expect(screen.queryByText('Recuento descargado')).not.toBeInTheDocument()
  })

  it('se puede cerrar antes con su botón', async () => {
    render(<AvisosFlotantes />)
    const u = userEvent.setup()

    act(() => avisarDescarga('Recuento descargado', 'recuento.xlsx'))
    await u.click(screen.getByRole('button', { name: 'Cerrar aviso' }))

    expect(screen.queryByText('Recuento descargado')).not.toBeInTheDocument()
  })

  it('apila dos descargas seguidas y deja la más reciente abajo', () => {
    render(<AvisosFlotantes />)

    act(() => {
      avisarDescarga('Recuento de octubre de 2026 descargado', 'recuento-mensual-2026-10.xlsx')
      avisarDescarga('Recuento de noviembre de 2026 descargado', 'recuento-mensual-2026-11.xlsx')
    })

    const titulos = screen.getAllByText(/^Recuento de .* descargado$/).map((t) => t.textContent)
    expect(titulos).toEqual(['Recuento de octubre de 2026 descargado', 'Recuento de noviembre de 2026 descargado'])
  })
})
