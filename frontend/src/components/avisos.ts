/** Cuánto se ve un aviso flotante antes de cerrarse solo. */
export const DURACION_AVISO_MS = 6000
/** Con el botón «Abrir carpeta» se deja más tiempo para alcanzar a usarlo. */
export const DURACION_AVISO_CON_CARPETA_MS = 12000
/** Cuánto se guarda una descarga terminada que todavía no tiene aviso (llegó antes que él). */
const ESPERA_DESCARGA_SIN_AVISO_MS = 15000

export interface Aviso {
  id: number
  titulo: string
  detalle: string
  /** Nombre con el que se pidió la descarga, para reconocerla cuando termine. */
  archivo?: string
  /** Dónde quedó el archivo (solo en escritorio, cuando la descarga terminó). */
  ruta?: string
}

interface DescargaTerminada {
  ruta: string
  nombre: string
  cuando: number
}

// Los avisos viven fuera de React para poder lanzarlos desde cualquier pantalla sin pasar props ni contexto.
let avisos: Aviso[] = []
let siguienteId = 1
let descargasSinAviso: DescargaTerminada[] = []
const oyentes = new Set<() => void>()

function publicar(nuevos: Aviso[]) {
  avisos = nuevos
  for (const oyente of oyentes) oyente()
}

export function suscribirAvisos(oyente: () => void) {
  oyentes.add(oyente)
  return () => {
    oyentes.delete(oyente)
  }
}

export function avisosActuales(): Aviso[] {
  return avisos
}

export function cerrarAviso(id: number) {
  publicar(avisos.filter((aviso) => aviso.id !== id))
}

/** `ventas.xlsx` y `ventas (2).xlsx` son la misma descarga: Windows numera los archivos repetidos. */
function esElMismoArchivo(pedido: string, guardado: string): boolean {
  if (pedido === guardado) return true
  const punto = pedido.lastIndexOf('.')
  const base = punto > 0 ? pedido.slice(0, punto) : pedido
  const extension = punto > 0 ? pedido.slice(punto) : ''
  if (!guardado.startsWith(`${base} (`) || !guardado.endsWith(`)${extension}`)) return false
  return /^\d+$/.test(guardado.slice(base.length + 2, guardado.length - extension.length - 1))
}

function carpetaDe(ruta: string): string {
  const corte = Math.max(ruta.lastIndexOf('\\'), ruta.lastIndexOf('/'))
  return corte > 0 ? ruta.slice(0, corte) : ruta
}

function conRuta(aviso: Aviso, ruta: string, nombre: string): Aviso {
  return { ...aviso, ruta, detalle: `${nombre} · Está en ${carpetaDe(ruta)}` }
}

/** Confirma que un archivo ya se descargó: dice cómo se llama y dónde buscarlo. */
export function avisarDescarga(titulo: string, nombreArchivo: string) {
  let aviso: Aviso = {
    id: siguienteId++,
    titulo,
    detalle: `${nombreArchivo} · Está en tu carpeta Descargas.`,
    archivo: nombreArchivo,
  }
  const ahora = Date.now()
  descargasSinAviso = descargasSinAviso.filter((d) => ahora - d.cuando < ESPERA_DESCARGA_SIN_AVISO_MS)
  const terminada = descargasSinAviso.find((d) => esElMismoArchivo(nombreArchivo, d.nombre))
  if (terminada) {
    descargasSinAviso = descargasSinAviso.filter((d) => d !== terminada)
    aviso = conRuta(aviso, terminada.ruta, terminada.nombre)
  }
  publicar([...avisos, aviso])
}

/** Un aviso sin archivo, por ejemplo cuando una descarga no se pudo generar. */
export function avisar(titulo: string, detalle: string) {
  publicar([...avisos, { id: siguienteId++, titulo, detalle }])
}

/** En escritorio: la descarga terminó en `ruta`. Se la asocia al aviso más reciente de ese archivo. */
export function registrarDescargaTerminada(ruta: string, nombre: string) {
  const aviso = [...avisos].reverse().find((a) => !a.ruta && a.archivo && esElMismoArchivo(a.archivo, nombre))
  if (!aviso) {
    descargasSinAviso = [...descargasSinAviso, { ruta, nombre, cuando: Date.now() }]
    return
  }
  publicar(avisos.map((a) => (a.id === aviso.id ? conRuta(a, ruta, nombre) : a)))
}

/** El Explorador no abrió la carpeta: se quita el botón y se dice dónde buscar. */
export function avisarQueNoSeAbrioLaCarpeta(id: number) {
  publicar(
    avisos.map((a) =>
      a.id === id ? { ...a, ruta: undefined, detalle: 'No se pudo abrir la carpeta. Búscalo en tu carpeta Descargas.' } : a,
    ),
  )
}

/** Quita todos los avisos (al cerrar sesión y entre pruebas). */
export function limpiarAvisos() {
  descargasSinAviso = []
  publicar([])
}
