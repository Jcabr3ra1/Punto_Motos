/** Cuánto se ve un aviso flotante antes de cerrarse solo. */
export const DURACION_AVISO_MS = 6000

export interface Aviso {
  id: number
  titulo: string
  detalle: string
}

// Los avisos viven fuera de React para poder lanzarlos desde cualquier pantalla sin pasar props ni contexto.
let avisos: Aviso[] = []
let siguienteId = 1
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

/** Confirma que un archivo ya se descargó: dice cómo se llama y dónde buscarlo. */
export function avisarDescarga(titulo: string, nombreArchivo: string) {
  publicar([...avisos, { id: siguienteId++, titulo, detalle: `${nombreArchivo} · Está en tu carpeta Descargas.` }])
}

/** Quita todos los avisos (al cerrar sesión y entre pruebas). */
export function limpiarAvisos() {
  publicar([])
}
