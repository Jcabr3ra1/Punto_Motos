import { isTauri } from '@tauri-apps/api/core'
import { LogicalSize } from '@tauri-apps/api/dpi'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { useEffect, useRef } from 'react'

/** Ventana pequeña para entrar, como la de un lanzador; la misma de `tauri.conf.json`. */
export const VENTANA_DE_ACCESO = { ancho: 760, alto: 500 }
/** Ventana de trabajo y el mínimo desde el que el programa se adapta sin recortarse. */
export const VENTANA_DE_TRABAJO = { ancho: 1280, alto: 800, anchoMinimo: 640, altoMinimo: 500 }

/**
 * Lo que rodea al contenido: los tamaños que se piden son por dentro, y Windows les suma la barra de título y los
 * bordes (unos 40px de alto). Con un margen más, la ventana entera queda a la vista.
 */
const MARGEN = { ancho: 32, alto: 56 }
const CLAVE = 'puntomoto.ventana'
/** Espera tras el último cambio de tamaño antes de guardarlo: al estirar la ventana llegan decenas por segundo. */
const PAUSA_PARA_GUARDAR = 250

export interface VentanaGuardada {
  ancho: number
  alto: number
  maximizada: boolean
}

function leerVentana(): VentanaGuardada | null {
  try {
    const { ancho, alto, maximizada } = JSON.parse(localStorage.getItem(CLAVE) ?? 'null') as VentanaGuardada
    return Number.isFinite(ancho) && Number.isFinite(alto) ? { ancho, alto, maximizada: maximizada === true } : null
  } catch {
    return null
  }
}

function guardarVentana(ventana: VentanaGuardada) {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(ventana))
  } catch {
    // Sin almacenamiento, la próxima vez abre con el tamaño normal.
  }
}

/** Espacio para el contenido en la pantalla actual, ya descontados la barra de tareas y el marco de la ventana. */
function espacioUtil() {
  const ancho = window.screen?.availWidth ?? 0
  const alto = window.screen?.availHeight ?? 0
  return ancho > 0 && alto > 0 ? { ancho: ancho - MARGEN.ancho, alto: alto - MARGEN.alto } : { ancho: Infinity, alto: Infinity }
}

/**
 * Tamaño para trabajar: el que se usó la última vez o el normal, sin salirse de la pantalla (portátiles de 720p y
 * 768p, escalas altas de Windows). Si la pantalla es más pequeña que el mínimo, el mínimo baja con ella.
 */
export function calcularTamanoDeTrabajo(guardada: VentanaGuardada | null) {
  const util = espacioUtil()
  const anchoMinimo = Math.min(VENTANA_DE_TRABAJO.anchoMinimo, util.ancho)
  const altoMinimo = Math.min(VENTANA_DE_TRABAJO.altoMinimo, util.alto)
  return {
    ancho: Math.max(anchoMinimo, Math.min(guardada?.ancho ?? VENTANA_DE_TRABAJO.ancho, util.ancho)),
    alto: Math.max(altoMinimo, Math.min(guardada?.alto ?? VENTANA_DE_TRABAJO.alto, util.alto)),
    anchoMinimo,
    altoMinimo,
  }
}

export function calcularTamanoDeAcceso() {
  const util = espacioUtil()
  return { ancho: Math.min(VENTANA_DE_ACCESO.ancho, util.ancho), alto: Math.min(VENTANA_DE_ACCESO.alto, util.alto) }
}

function cabeLaDeAcceso() {
  const { ancho, alto } = calcularTamanoDeAcceso()
  return ancho === VENTANA_DE_ACCESO.ancho && alto === VENTANA_DE_ACCESO.alto
}

/** Aplica los pasos en orden. Si uno falla, los demás siguen: la ventana nunca queda a medias. */
async function enOrden(pasos: readonly (() => Promise<unknown>)[]) {
  for (const paso of pasos) {
    try {
      await paso()
    } catch (error) {
      console.warn('No se pudo aplicar un cambio de la ventana.', error)
    }
  }
}

async function agrandar() {
  const ventana = getCurrentWindow()
  const guardada = leerVentana()
  const { ancho, alto, anchoMinimo, altoMinimo } = calcularTamanoDeTrabajo(guardada)
  await enOrden([
    () => ventana.setResizable(true),
    () => ventana.setMaximizable(true),
    () => ventana.setMinSize(new LogicalSize(anchoMinimo, altoMinimo)),
    // El tamaño normal va antes de maximizar: es al que vuelve la ventana al restaurarla.
    () => ventana.setSize(new LogicalSize(ancho, alto)),
    () => ventana.center(),
    ...(guardada?.maximizada ? [() => ventana.maximize()] : []),
  ])
}

async function achicar() {
  const ventana = getCurrentWindow()
  const { ancho, alto } = calcularTamanoDeAcceso()
  await enOrden([
    async () => {
      if (await ventana.isMaximized()) await ventana.unmaximize()
    },
    () => ventana.setMinSize(null),
    () => ventana.setSize(new LogicalSize(ancho, alto)),
    () => ventana.setResizable(false),
    () => ventana.setMaximizable(false),
    () => ventana.center(),
  ])
}

/**
 * Espera a que la ventana no esté minimizada. Windows no cambia bien el tamaño de una ventana minimizada: si la sesión
 * vence así, al restaurarla saldría el inicio de sesión a pantalla completa.
 */
async function esperarRestaurada() {
  const ventana = getCurrentWindow()
  while (await ventana.isMinimized().catch(() => false)) {
    await new Promise<void>((seguir) => {
      const listo = () => {
        clearTimeout(reintento)
        window.removeEventListener('focus', listo)
        seguir()
      }
      const reintento = setTimeout(listo, 1000)
      window.addEventListener('focus', listo)
    })
  }
}

/** Guarda el tamaño y si está maximizada cada vez que la persona cambia la ventana. Devuelve cómo dejar de hacerlo. */
function recordarVentana() {
  let pendiente: ReturnType<typeof setTimeout> | undefined
  let activo = true
  const guardar = async () => {
    const ventana = getCurrentWindow()
    const { innerWidth: ancho, innerHeight: alto } = window
    try {
      const [minimizada, maximizada] = await Promise.all([ventana.isMinimized(), ventana.isMaximized()])
      if (!activo || minimizada) return
      // Maximizada se conserva el tamaño normal anterior: es al que vuelve al restaurarla.
      const normal = maximizada ? (leerVentana() ?? VENTANA_DE_TRABAJO) : { ancho, alto }
      guardarVentana({ ancho: normal.ancho, alto: normal.alto, maximizada })
    } catch {
      // Sin poder consultar la ventana no hay nada que recordar.
    }
  }
  const alCambiar = () => {
    clearTimeout(pendiente)
    pendiente = setTimeout(() => void guardar(), PAUSA_PARA_GUARDAR)
  }
  window.addEventListener('resize', alCambiar)
  return () => {
    activo = false
    clearTimeout(pendiente)
    window.removeEventListener('resize', alCambiar)
  }
}

/**
 * El programa abre en una ventana pequeña para entrar y crece al iniciar sesión, con el tamaño que se usó la última
 * vez (o maximizada, si así se dejó); al cerrarla (o si vence) vuelve a la pequeña. Al arrancar sin sesión la ventana
 * ya nace pequeña: solo se toca si no cabe en la pantalla. Fuera de Tauri no hace nada.
 */
export function useTamanoDeVentana(conSesion: boolean) {
  const anterior = useRef<boolean | null>(null)
  // Los cambios van en fila: si se cierra la sesión mientras la ventana todavía crece, el cierre espera a que termine
  // y queda de último. Cada paso aplica la fase vigente en ese momento, así nunca gana una fase vieja.
  const fila = useRef<Promise<void>>(Promise.resolve())
  const fase = useRef(conSesion)
  useEffect(() => {
    const primeraVez = anterior.current === null
    anterior.current = conSesion
    fase.current = conSesion
    if (!isTauri()) return
    if (primeraVez && !conSesion && cabeLaDeAcceso()) return

    let vigente = true
    let olvidar = () => {}
    fila.current = fila.current.then(async () => {
      await esperarRestaurada()
      if (fase.current !== conSesion) return
      if (!conSesion) return achicar()
      await agrandar()
      // Solo se recuerdan los cambios de la persona, no los de entrar y salir.
      if (vigente) olvidar = recordarVentana()
    })
    return () => {
      vigente = false
      olvidar()
    }
  }, [conSesion])
}
