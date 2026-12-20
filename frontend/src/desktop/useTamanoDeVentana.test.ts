import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import capacidades from '../../../desktop/src-tauri/capabilities/main.json'
import { calcularTamanoDeAcceso, calcularTamanoDeTrabajo, useTamanoDeVentana } from './useTamanoDeVentana'

const CLAVE = 'puntomoto.ventana'
const llamadas: string[] = []
const estado = { maximizada: false, minimizada: false }
const ventana = {
  setResizable: vi.fn(async (v: boolean) => void llamadas.push(`resizable:${v}`)),
  setMaximizable: vi.fn(async (v: boolean) => void llamadas.push(`maximizable:${v}`)),
  setMinSize: vi.fn(async (t: { width: number; height: number } | null) => void llamadas.push(`min:${t ? `${t.width}x${t.height}` : 'ninguno'}`)),
  setSize: vi.fn(async (t: { width: number; height: number }) => void llamadas.push(`tam:${t.width}x${t.height}`)),
  center: vi.fn(async () => void llamadas.push('centrar')),
  isMaximized: vi.fn(async () => estado.maximizada),
  isMinimized: vi.fn(async () => estado.minimizada),
  maximize: vi.fn(async () => {
    estado.maximizada = true
    llamadas.push('maximizar')
  }),
  unmaximize: vi.fn(async () => {
    estado.maximizada = false
    llamadas.push('desmaximizar')
  }),
}
const isTauri = vi.fn(() => true)
vi.mock('@tauri-apps/api/core', () => ({ isTauri: () => isTauri() }))
vi.mock('@tauri-apps/api/window', () => ({ getCurrentWindow: () => ventana }))

const GRANDE = ['resizable:true', 'maximizable:true', 'min:640x500', 'tam:1280x800', 'centrar']
const PEQUENA = ['min:ninguno', 'tam:760x500', 'resizable:false', 'maximizable:false', 'centrar']

const abrir = (conSesion: boolean) =>
  renderHook((props) => useTamanoDeVentana(props.conSesion), { initialProps: { conSesion } })
const pausa = (ms = 10) => act(() => new Promise<void>((listo) => setTimeout(listo, ms)))

/** La persona estira, maximiza o restaura la ventana a mano. */
async function cambiarVentana(ancho: number, alto: number, maximizada: boolean) {
  estado.maximizada = maximizada
  vi.stubGlobal('innerWidth', ancho)
  vi.stubGlobal('innerHeight', alto)
  window.dispatchEvent(new Event('resize'))
  await pausa(350)
}

beforeEach(() => vi.stubGlobal('screen', { availWidth: 1920, availHeight: 1040 }))
afterEach(() => {
  llamadas.length = 0
  estado.maximizada = false
  estado.minimizada = false
  localStorage.clear()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
  isTauri.mockReturnValue(true)
})

describe('useTamanoDeVentana', () => {
  it('al abrir la sesión agranda y centra la ventana', async () => {
    const { rerender } = abrir(false)
    await pausa()
    expect(llamadas).toEqual([])

    rerender({ conSesion: true })

    await waitFor(() => expect(llamadas).toEqual(GRANDE))
  })

  it('si el programa arranca con la sesión abierta, también agranda', async () => {
    abrir(true)

    await waitFor(() => expect(llamadas).toEqual(GRANDE))
  })

  it('al cerrar la sesión vuelve a 760 × 500 sin poder redimensionar', async () => {
    const { rerender } = abrir(true)
    await waitFor(() => expect(llamadas).toContain('centrar'))
    llamadas.length = 0
    estado.maximizada = true

    rerender({ conSesion: false })

    await waitFor(() => expect(llamadas).toEqual(['desmaximizar', ...PEQUENA]))
  })

  it('fuera de Tauri no llama a nada', async () => {
    isTauri.mockReturnValue(false)
    const { rerender } = abrir(false)
    rerender({ conSesion: true })

    await pausa()
    expect(llamadas).toEqual([])
  })

  it('si la sesión se cierra mientras la ventana crece, termina pequeña', async () => {
    let soltar!: () => void
    ventana.setResizable.mockImplementationOnce(async (v: boolean) => {
      llamadas.push(`resizable:${v}`)
      await new Promise<void>((listo) => (soltar = listo))
    })
    const { rerender } = abrir(true)
    await waitFor(() => expect(llamadas).toContain('resizable:true'))

    rerender({ conSesion: false })
    soltar()

    await waitFor(() => expect(llamadas.slice(-PEQUENA.length)).toEqual(PEQUENA))
  })

  it('si un paso falla, los demás se aplican igual', async () => {
    ventana.setMinSize.mockRejectedValueOnce(new Error('sin permiso'))
    abrir(true)

    await waitFor(() => expect(llamadas).toEqual(GRANDE.filter((l) => !l.startsWith('min:'))))
  })

  describe('recuerda cómo se dejó la ventana', () => {
    it('quien trabaja maximizado vuelve a entrar maximizado', async () => {
      const { rerender } = abrir(true)
      await waitFor(() => expect(llamadas).toContain('centrar'))
      await cambiarVentana(1920, 1009, true)
      rerender({ conSesion: false })
      await waitFor(() => expect(llamadas.slice(-PEQUENA.length)).toEqual(PEQUENA))
      llamadas.length = 0

      rerender({ conSesion: true })

      // Primero el tamaño normal: es al que vuelve la ventana cuando se restaura.
      await waitFor(() => expect(llamadas).toEqual([...GRANDE, 'maximizar']))
    })

    it('conserva el tamaño que se le dio a mano', async () => {
      const { unmount } = abrir(true)
      await waitFor(() => expect(llamadas).toContain('centrar'))
      await cambiarVentana(1100, 700, false)
      unmount()
      llamadas.length = 0

      abrir(true)

      await waitFor(() => expect(llamadas).toContain('tam:1100x700'))
      expect(llamadas).not.toContain('maximizar')
    })

    it('la ventana pequeña de entrar no se guarda como tamaño de trabajo', async () => {
      const { rerender } = abrir(true)
      await waitFor(() => expect(llamadas).toContain('centrar'))
      await cambiarVentana(1100, 700, false)
      rerender({ conSesion: false })
      await waitFor(() => expect(llamadas.slice(-PEQUENA.length)).toEqual(PEQUENA))
      await cambiarVentana(760, 500, false)

      expect(JSON.parse(localStorage.getItem(CLAVE)!)).toEqual({ ancho: 1100, alto: 700, maximizada: false })
    })

    it('una ventana minimizada no cambia lo guardado', async () => {
      abrir(true)
      await waitFor(() => expect(llamadas).toContain('centrar'))
      await cambiarVentana(1100, 700, false)
      estado.minimizada = true
      await cambiarVentana(160, 28, false)

      expect(JSON.parse(localStorage.getItem(CLAVE)!)).toEqual({ ancho: 1100, alto: 700, maximizada: false })
    })

    it('ignora lo guardado si está dañado', async () => {
      localStorage.setItem(CLAVE, '{"ancho":"x"')
      abrir(true)

      await waitFor(() => expect(llamadas).toEqual(GRANDE))
    })
  })

  it('si la sesión vence con la ventana minimizada, espera a que se restaure para encogerla', async () => {
    const { rerender } = abrir(true)
    await waitFor(() => expect(llamadas).toContain('centrar'))
    llamadas.length = 0
    estado.minimizada = true

    rerender({ conSesion: false })
    await pausa(50)
    // Windows ignora o deforma los cambios de tamaño de una ventana minimizada, y al restaurarla vuelve maximizada.
    expect(llamadas).toEqual([])

    estado.minimizada = false
    estado.maximizada = true
    window.dispatchEvent(new Event('focus'))
    await waitFor(() => expect(llamadas).toEqual(['desmaximizar', ...PEQUENA]))
  })
})

// La ventana de estas pruebas es simulada y acepta todo; la de verdad rechaza lo que no esté en las capacidades.
describe('permisos de la ventana en Tauri', () => {
  it.each(Object.keys(ventana))('el escritorio permite %s', (metodo) => {
    const permiso = `core:window:allow-${metodo.replace(/[A-Z]/g, (letra) => `-${letra.toLowerCase()}`)}`
    expect(capacidades.permissions).toContain(permiso)
  })

  it('la barra superior puede arrastrar la ventana y maximizarla con doble clic', () => {
    expect(capacidades.permissions).toEqual(
      expect.arrayContaining(['core:window:allow-start-dragging', 'core:window:allow-internal-toggle-maximize']),
    )
  })
})

describe('tamaños según la pantalla', () => {
  const pantalla = (availWidth: number, availHeight: number) => vi.stubGlobal('screen', { availWidth, availHeight })

  it('deja sitio para la barra de título: la ventana entera cabe en 1280×720', () => {
    pantalla(1280, 720)
    const { ancho, alto, altoMinimo } = calcularTamanoDeTrabajo(null)
    expect(ancho).toBe(1248)
    expect(alto + 40).toBeLessThanOrEqual(720)
    expect(altoMinimo).toBe(500)
  })

  it('un tamaño guardado en un monitor más grande se recorta al de ahora', () => {
    pantalla(1366, 728)
    const { ancho, alto } = calcularTamanoDeTrabajo({ ancho: 1800, alto: 950, maximizada: false })
    expect(ancho).toBe(1334)
    expect(alto).toBe(672)
  })

  it('con una escala de Windows muy alta, el mínimo baja para no salirse de la pantalla', () => {
    pantalla(911, 464)
    expect(calcularTamanoDeTrabajo(null)).toEqual({ ancho: 879, alto: 408, anchoMinimo: 640, altoMinimo: 408 })
    expect(calcularTamanoDeAcceso()).toEqual({ ancho: 760, alto: 408 })
  })

  it('en una pantalla donde la ventana de entrar no cabe, la ajusta desde el arranque', async () => {
    pantalla(911, 464)
    abrir(false)
    await waitFor(() => expect(llamadas).toContain('tam:760x408'))
  })

  it('también la ajusta si solo le falta ancho', async () => {
    pantalla(720, 1280)
    abrir(false)
    await waitFor(() => expect(llamadas).toContain('tam:688x500'))
  })

  it('sin datos de la pantalla usa las medidas normales', () => {
    pantalla(0, 0)
    expect(calcularTamanoDeTrabajo(null)).toEqual({ ancho: 1280, alto: 800, anchoMinimo: 640, altoMinimo: 500 })
    expect(calcularTamanoDeAcceso()).toEqual({ ancho: 760, alto: 500 })
  })
})
