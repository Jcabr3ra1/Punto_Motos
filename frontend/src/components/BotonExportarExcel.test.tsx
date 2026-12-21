import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AvisosFlotantes } from './AvisosFlotantes'
import { BotonExportarExcel } from './BotonExportarExcel'
import { limpiarAvisos } from './avisos'

afterEach(() => {
  act(() => limpiarAvisos())
})

describe('BotonExportarExcel', () => {
  it('avisa con el motivo cuando la exportación falla y deja volver a intentarlo', async () => {
    const onExportar = vi.fn().mockRejectedValue(new Error('Son más de 10.000 registros: elige un período más corto para descargarlos completos.'))
    render(
      <>
        <BotonExportarExcel onExportar={onExportar} />
        <AvisosFlotantes />
      </>,
    )

    await userEvent.setup().click(screen.getByRole('button', { name: 'Exportar Excel' }))

    const aviso = (await screen.findByText('No se pudo exportar a Excel')).closest('[aria-live]')
    expect(aviso).toHaveTextContent('Son más de 10.000 registros')
    expect(screen.getByRole('button', { name: 'Exportar Excel' })).toBeEnabled()
  })
})
