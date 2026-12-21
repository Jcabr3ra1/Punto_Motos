import { CircleCheck, X } from 'lucide-react'
import { useEffect, useSyncExternalStore } from 'react'
import { DURACION_AVISO_MS, avisosActuales, cerrarAviso, suscribirAvisos, type Aviso } from './avisos'

function AvisoFlotante({ aviso }: { aviso: Aviso }) {
  useEffect(() => {
    const temporizador = window.setTimeout(() => cerrarAviso(aviso.id), DURACION_AVISO_MS)
    return () => window.clearTimeout(temporizador)
  }, [aviso.id])

  return (
    <div className="aviso-flotante">
      <CircleCheck aria-hidden="true" size={18} className="aviso-flotante__icono" />
      <div className="aviso-flotante__texto">
        <p className="aviso-flotante__titulo">{aviso.titulo}</p>
        <p className="aviso-flotante__detalle">{aviso.detalle}</p>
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
