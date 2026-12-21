import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AvisosFlotantes } from './AvisosFlotantes'
import {
  DURACION_AVISO_CON_CARPETA_MS,
  DURACION_AVISO_MS,
  avisarDescarga,
  limpiarAvisos,
  registrarDescargaTerminada,
} from './avisos'

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }))
vi.mock('@tauri-apps/api/core', () => ({ invoke, isTauri: () => true }))

const CARPETA = 'C:\\Users\\caja\\Downloads'

afterEach(() => {
  act(() => limpiarAvisos())
  vi.useRealTimers()
  invoke.mockReset()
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

  it('sin la ruta real no ofrece abrir la carpeta', () => {
    render(<AvisosFlotantes />)
    act(() => avisarDescarga('Excel descargado', 'ventas.xlsx'))
    expect(screen.queryByRole('button', { name: 'Abrir carpeta' })).not.toBeInTheDocument()
  })

  it('en escritorio, al terminar la descarga dice dónde quedó y abre su carpeta', async () => {
    invoke.mockResolvedValue(undefined)
    render(<AvisosFlotantes />)
    const u = userEvent.setup()

    act(() => avisarDescarga('Excel descargado', 'ventas.xlsx'))
    act(() => registrarDescargaTerminada(`${CARPETA}\\ventas.xlsx`, 'ventas.xlsx'))

    const aviso = screen.getByText('Excel descargado').closest('[aria-live]')
    expect(aviso).toHaveTextContent(`ventas.xlsx · Está en ${CARPETA}`)
    await u.click(screen.getByRole('button', { name: 'Abrir carpeta' }))
    expect(invoke).toHaveBeenCalledWith('show_download', { ruta: `${CARPETA}\\ventas.xlsx` })
  })

  it('reconoce el archivo aunque Windows le agregue un número por estar repetido', () => {
    render(<AvisosFlotantes />)
    act(() => avisarDescarga('Excel descargado', 'ventas.xlsx'))
    act(() => registrarDescargaTerminada(`${CARPETA}\\ventas (2).xlsx`, 'ventas (2).xlsx'))

    expect(screen.getByText('Excel descargado').closest('[aria-live]')).toHaveTextContent('ventas (2).xlsx · Está en')
    expect(screen.getByRole('button', { name: 'Abrir carpeta' })).toBeInTheDocument()
  })

  it('no confunde la descarga de otro archivo', () => {
    render(<AvisosFlotantes />)
    act(() => avisarDescarga('Excel descargado', 'ventas.xlsx'))
    act(() => registrarDescargaTerminada(`${CARPETA}\\ventas-2026.xlsx`, 'ventas-2026.xlsx'))

    expect(screen.queryByRole('button', { name: 'Abrir carpeta' })).not.toBeInTheDocument()
  })

  it('también funciona si la descarga termina antes de que aparezca el aviso', () => {
    render(<AvisosFlotantes />)
    act(() => registrarDescargaTerminada(`${CARPETA}\\respaldo.sqlite3`, 'respaldo.sqlite3'))
    act(() => avisarDescarga('Copia de seguridad descargada', 'respaldo.sqlite3'))

    expect(screen.getByRole('button', { name: 'Abrir carpeta' })).toBeInTheDocument()
  })

  it('con el botón de carpeta el aviso dura más', () => {
    vi.useFakeTimers()
    render(<AvisosFlotantes />)
    act(() => avisarDescarga('Excel descargado', 'ventas.xlsx'))
    act(() => registrarDescargaTerminada(`${CARPETA}\\ventas.xlsx`, 'ventas.xlsx'))

    act(() => vi.advanceTimersByTime(DURACION_AVISO_MS))
    expect(screen.getByText('Excel descargado')).toBeInTheDocument()
    act(() => vi.advanceTimersByTime(DURACION_AVISO_CON_CARPETA_MS - DURACION_AVISO_MS))
    expect(screen.queryByText('Excel descargado')).not.toBeInTheDocument()
  })

  it('si no se puede abrir la carpeta lo dice', async () => {
    invoke.mockRejectedValue('Archivo no reconocido')
    render(<AvisosFlotantes />)
    const u = userEvent.setup()
    act(() => avisarDescarga('Excel descargado', 'ventas.xlsx'))
    act(() => registrarDescargaTerminada(`${CARPETA}\\ventas.xlsx`, 'ventas.xlsx'))

    await u.click(screen.getByRole('button', { name: 'Abrir carpeta' }))

    expect(await screen.findByText(/No se pudo abrir la carpeta/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Abrir carpeta' })).not.toBeInTheDocument()
  })
})
