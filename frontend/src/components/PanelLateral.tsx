import { useIsMutating } from '@tanstack/react-query'
import { X } from 'lucide-react'
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { DialogoDeConfirmacion } from './DialogoDeConfirmacion'
import { enfocablesDe, useDevolverFoco, useFocoAtrapado, useFondoInerte } from './useFocoAtrapado'

const CAMPO_CON_ERROR = ['input', 'select', 'textarea'].map((campo) => `${campo}[aria-invalid="true"]`).join(', ')

interface Props {
  titulo: string
  /** Módulo desde donde se abrió, en la cabecera: «Productos», «Caja». */
  modulo: string
  descripcion?: string
  /** «ancho» para formularios con varias líneas, como una devolución; «amplio» para tablas de productos con
   * cantidad y costo, como una compra, una entrega o un reporte. */
  ancho?: 'normal' | 'ancho' | 'amplio'
  onCerrar: () => void
  children: ReactNode
}

// Panel que entra por la derecha con un formulario, sin perder de vista la pantalla de atrás. Esc cierra (y pregunta
// si hay cambios sin guardar), Ctrl+Enter guarda y el foco no sale del panel mientras está abierto.
export function PanelLateral({ titulo, modulo, descripcion, ancho = 'normal', onCerrar, children }: Props) {
  const panel = useRef<HTMLDivElement>(null)
  const cuerpo = useRef<HTMLDivElement>(null)
  const idTitulo = useId()
  const [conCambios, setConCambios] = useState(false)
  const [preguntando, setPreguntando] = useState(false)
  // Mientras se guarda, el panel no se cierra: cerrarlo y volver a abrir permitiría enviar dos veces. Solo cuentan los
  // envíos que salieron de este panel (empezaron después de abrirlo) y están en curso, no los pausados sin conexión.
  const [abiertoEn] = useState(() => Date.now())
  const enviando =
    useIsMutating({
      predicate: (mutacion) =>
        mutacion.state.status === 'pending' && !mutacion.state.isPaused && mutacion.state.submittedAt >= abiertoEn,
    }) > 0
  useFondoInerte()
  useDevolverFoco()
  useFocoAtrapado(panel, !preguntando)

  // Al abrir, el foco va al primer campo del formulario (o al primer control si no hay campos).
  useEffect(() => {
    const contenedor = cuerpo.current
    if (!contenedor) return
    const controles = enfocablesDe(contenedor)
    const campo = controles.find((control) => control.matches('input, select, textarea')) ?? controles[0]
    ;(campo ?? panel.current)?.focus()
  }, [])

  // Si al guardar hay campos con error, el foco va al primero: el mensaje puede haber quedado fuera de la vista.
  const enviabaAntes = useRef(false)
  useEffect(() => {
    const termino = enviabaAntes.current && !enviando
    enviabaAntes.current = enviando
    if (!termino) return
    // En el siguiente turno: el formulario marca sus campos después de que termina el envío.
    const espera = setTimeout(() => cuerpo.current?.querySelector<HTMLElement>(CAMPO_CON_ERROR)?.focus())
    return () => clearTimeout(espera)
  }, [enviando])

  function intentarCerrar() {
    if (enviando) return
    if (conCambios) setPreguntando(true)
    else onCerrar()
  }

  function alPulsar(evento: KeyboardEvent) {
    if (preguntando) return
    if (evento.key === 'Escape') {
      evento.preventDefault()
      intentarCerrar()
    } else if (evento.key === 'Enter' && (evento.ctrlKey || evento.metaKey)) {
      evento.preventDefault()
      cuerpo.current?.querySelector('form')?.requestSubmit()
    }
  }

  return createPortal(
    <div className="panel-lateral__velo" onMouseDown={(evento) => evento.target === evento.currentTarget && intentarCerrar()}>
      <div
        ref={panel}
        className={`panel-lateral panel-lateral--${ancho}${enviando ? ' panel-lateral--enviando' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={idTitulo}
        aria-busy={enviando || undefined}
        tabIndex={-1}
        onKeyDown={alPulsar}
      >
        <header className="panel-lateral__cabecera">
          <div>
            <p className="panel-lateral__modulo">{modulo}</p>
            <h2 id={idTitulo} className="panel-lateral__titulo">
              {titulo}
            </h2>
            {descripcion && <p className="panel-lateral__descripcion">{descripcion}</p>}
          </div>
          <button type="button" className="panel-lateral__cerrar" onClick={intentarCerrar} disabled={enviando} aria-label="Cerrar" title="Cerrar (Esc)">
            <X aria-hidden="true" size={18} />
          </button>
        </header>
        <div
          ref={cuerpo}
          className="panel-lateral__cuerpo"
          // Cualquier cambio en un campo cuenta como trabajo sin guardar.
          onInput={() => setConCambios(true)}
          onChange={() => setConCambios(true)}
          // Durante el envío, los botones del formulario que no guardan (Cancelar, Volver) no hacen nada.
          onClickCapture={(evento) => {
            const boton = (evento.target as HTMLElement).closest('button')
            if (enviando && boton && boton.type !== 'submit') {
              evento.preventDefault()
              evento.stopPropagation()
              return
            }
            // «Cancelar» de un formulario cierra igual que Esc: si hay algo escrito, pregunta antes de descartarlo.
            if (boton?.hasAttribute('data-cancelar')) {
              evento.preventDefault()
              evento.stopPropagation()
              intentarCerrar()
            }
          }}
        >
          {children}
        </div>
        <p className="panel-lateral__ayuda" aria-hidden="true">
          <span>
            <kbd>Esc</kbd> cerrar
          </span>
          <span className="panel-lateral__guardar">
            <kbd>Ctrl</kbd> + <kbd>Enter</kbd> guardar
          </span>
        </p>
      </div>
      {preguntando && (
        <DialogoDeConfirmacion
          titulo="¿Descartar los cambios?"
          accion="Descartar"
          cancelar="Seguir editando"
          peligro
          onConfirmar={onCerrar}
          onCancelar={() => setPreguntando(false)}
        >
          Lo que escribiste en «{titulo}» no se ha guardado.
        </DialogoDeConfirmacion>
      )}
    </div>,
    document.body,
  )
}
