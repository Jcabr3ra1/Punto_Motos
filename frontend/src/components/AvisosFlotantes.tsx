import { CircleCheck, FolderOpen, X } from 'lucide-react'
import { useEffect, useSyncExternalStore } from 'react'
import { abrirCarpetaDeDescarga } from '../desktop/descargas'
import {
  DURACION_AVISO_CON_CARPETA_MS,
  DURACION_AVISO_MS,
  avisarQueNoSeAbrioLaCarpeta,
  avisosActuales,
  cerrarAviso,
  suscribirAvisos,
  type Aviso,
} from './avisos'

function AvisoFlotante({ aviso }: { aviso: Aviso }) {
  const { id, ruta } = aviso
  // Cuando llega la ruta el plazo vuelve a empezar, más largo, para alcanzar a pulsar «Abrir carpeta».
  useEffect(() => {
    const temporizador = window.setTimeout(() => cerrarAviso(id), ruta ? DURACION_AVISO_CON_CARPETA_MS : DURACION_AVISO_MS)
    return () => window.clearTimeout(temporizador)
  }, [id, ruta])

  async function abrirCarpeta(ruta: string) {
    try {
      await abrirCarpetaDeDescarga(ruta)
      cerrarAviso(id)
    } catch {
      avisarQueNoSeAbrioLaCarpeta(id)
    }
  }

  return (
    <div className="aviso-flotante">
      <CircleCheck aria-hidden="true" size={18} className="aviso-flotante__icono" />
      <div className="aviso-flotante__texto">
        <p className="aviso-flotante__titulo">{aviso.titulo}</p>
        <p className="aviso-flotante__detalle">{aviso.detalle}</p>
        {ruta && (
          <button type="button" className="aviso-flotante__accion" onClick={() => void abrirCarpeta(ruta)}>
            <FolderOpen aria-hidden="true" size={15} />
            Abrir carpeta
          </button>
        )}
      </div>
      <button
        type="button"
        className="aviso-flotante__cerrar"
        aria-label="Cerrar aviso"
        onClick={() => cerrarAviso(aviso.id)}
      >
        <X aria-hidden="true" size={16} />
      </button>
    </div>
  )
}

/**
 * Avisos de unos segundos en la esquina inferior derecha, encima de la barra de estado. El contenedor está siempre
 * montado: un lector de pantalla solo anuncia lo que entra en una región que ya existía. Es `aria-live` y no
 * `role="status"` para no competir con los avisos de estado de cada pantalla.
 */
export function AvisosFlotantes() {
  const lista = useSyncExternalStore(suscribirAvisos, avisosActuales)
  return (
    <div aria-live="polite" className="avisos-flotantes">
      {lista.map((aviso) => (
        <AvisoFlotante key={aviso.id} aviso={aviso} />
      ))}
    </div>
  )
}
