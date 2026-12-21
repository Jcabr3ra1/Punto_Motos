import { afterEach, describe, expect, it, vi } from 'vitest'
import { avisarDescarga, avisosActuales, limpiarAvisos } from '../components/avisos'
import { escucharDescargas } from './descargas'

const { escritorio, listen, dejarDeEscuchar } = vi.hoisted(() => ({
  escritorio: { activo: true },
  listen: vi.fn(),
  dejarDeEscuchar: vi.fn(),
}))
vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn(), isTauri: () => escritorio.activo }))
vi.mock('@tauri-apps/api/event', () => ({ listen }))

afterEach(() => {
  limpiarAvisos()
  listen.mockReset()
  dejarDeEscuchar.mockReset()
  escritorio.activo = true
})

describe('escucharDescargas', () => {
  it('en el navegador no escucha nada', () => {
    escritorio.activo = false
    escucharDescargas()()
    expect(listen).not.toHaveBeenCalled()
  })

  it('en escritorio asocia la ruta real al aviso de la descarga y deja de escuchar al salir', async () => {
    listen.mockResolvedValue(dejarDeEscuchar)
    const parar = escucharDescargas()
    expect(listen).toHaveBeenCalledWith('descarga-terminada', expect.any(Function))

    avisarDescarga('Excel descargado', 'ventas.xlsx')
    const alTerminar = listen.mock.calls[0][1] as (e: { payload: { ruta: string; nombre: string } }) => void
    alTerminar({ payload: { ruta: 'C:\\Descargas\\ventas.xlsx', nombre: 'ventas.xlsx' } })
    expect(avisosActuales()[0].ruta).toBe('C:\\Descargas\\ventas.xlsx')

    await Promise.resolve()
    parar()
    expect(dejarDeEscuchar).toHaveBeenCalled()
  })

  it('si se deja de escuchar antes de que termine de suscribirse, igual se desuscribe', async () => {
    let resolver: (f: () => void) => void = () => {}
    listen.mockReturnValue(new Promise((r) => (resolver = r)))
    const parar = escucharDescargas()
    parar()
    resolver(dejarDeEscuchar)
    await Promise.resolve()
    await Promise.resolve()
    expect(dejarDeEscuchar).toHaveBeenCalled()
  })
})
