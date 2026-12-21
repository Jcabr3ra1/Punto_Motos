import { invoke, isTauri } from '@tauri-apps/api/core'
import { listen, type UnlistenFn } from '@tauri-apps/api/event'
import { registrarDescargaTerminada } from '../components/avisos'

interface DescargaTerminada {
  ruta: string
  nombre: string
}

/**
 * En escritorio, cada descarga que termina avisa dónde quedó el archivo para ofrecer «Abrir carpeta».
 * Devuelve cómo dejar de escuchar; en el navegador no hace nada.
 */
export function escucharDescargas(): () => void {
  if (!isTauri()) return () => {}
  let activo = true
  let dejarDeEscuchar: UnlistenFn | null = null
  void listen<DescargaTerminada>('descarga-terminada', ({ payload }) => {
    registrarDescargaTerminada(payload.ruta, payload.nombre)
  })
    .then((dejar) => {
      if (activo) dejarDeEscuchar = dejar
      else dejar()
    })
    .catch(() => {
      // Sin permiso para escuchar, los avisos siguen saliendo sin el botón.
    })
  return () => {
    activo = false
    dejarDeEscuchar?.()
  }
}

/** Abre el Explorador con el archivo seleccionado. Solo acepta archivos descargados en esta sesión. */
export function abrirCarpetaDeDescarga(ruta: string): Promise<void> {
  return invoke<void>('show_download', { ruta })
}
