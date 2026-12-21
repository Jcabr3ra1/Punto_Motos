import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { crearElementoDeCatalogo, type ElementoDeCatalogo, type TipoDeCatalogo } from '../../api/catalogo'
import { claves } from '../../api/consultas'
import { desglosarError } from '../../api/errors'
import { AvisoDeError } from '../../components/AvisoDeError'
import { Campo } from '../../components/Campo'
import { seccionDe } from '../configuracion/catalogo/secciones'

interface Props {
  tipo: TipoDeCatalogo
  /** Recibe lo que se acaba de crear, ya presente en la lista del desplegable, para dejarlo elegido. */
  onCreado: (elemento: ElementoDeCatalogo) => void
}

// «+ Nuevo tipo / marca / moto» junto a su desplegable del formulario de producto: se crea ahí mismo, sin ir a
// Configuración → Catálogo. No es un <form> (no puede ir dentro del formulario del producto): Enter crea y
// Escape cierra solo este recuadro, sin enviar el producto ni cerrar el panel.
export function NuevoEnCatalogo({ tipo, onCreado }: Props) {
  const seccion = seccionDe(tipo)
  const clienteDeConsultas = useQueryClient()
  const [abierto, setAbierto] = useState(false)
  const [nombre, setNombre] = useState('')
  const [sigla, setSigla] = useState('')
  const [aviso, setAviso] = useState<string | null>(null)
  const botonAbrir = useRef<HTMLButtonElement>(null)
  const devolverFoco = useRef(false)

  const crear = useMutation({
    mutationFn: () =>
      crearElementoDeCatalogo<ElementoDeCatalogo>(tipo, {
        name: nombre,
        ...(seccion.conSigla ? { abbreviation: sigla } : {}),
      }),
    onSuccess: async (creado) => {
      // Se espera la lista nueva antes de elegirlo: así el desplegable ya tiene la opción.
      await clienteDeConsultas.invalidateQueries({ queryKey: claves.catalogo })
      onCreado(creado)
      setAviso(`${seccion.creado(creado.name)} Ya quedó ${tipo === 'categories' ? 'elegido' : 'elegida'}.`)
      cerrar()
    },
  })

  const error = crear.isError ? desglosarError(crear.error) : null

  // Al cerrar, el foco vuelve al botón que abrió el recuadro y no se pierde en la página.
  useEffect(() => {
    if (abierto || !devolverFoco.current) return
    devolverFoco.current = false
    botonAbrir.current?.focus()
  }, [abierto])

  function abrir() {
    setAviso(null)
    setAbierto(true)
  }

  function cerrar() {
    setNombre('')
    setSigla('')
    crear.reset()
    devolverFoco.current = true
    setAbierto(false)
  }

  function enviar() {
    if (crear.isPending) return
    crear.mutate()
  }

  function alPulsar(evento: KeyboardEvent<HTMLDivElement>) {
    if (evento.key === 'Escape') {
      evento.preventDefault()
      evento.stopPropagation()
      if (!crear.isPending) cerrar()
    } else if (evento.key === 'Enter' && !evento.ctrlKey && !evento.metaKey && evento.target instanceof HTMLInputElement) {
      evento.preventDefault()
      evento.stopPropagation()
      enviar()
    }
  }

  if (!abierto) {
    return (
      <div className="nuevo-en-catalogo">
        <button ref={botonAbrir} type="button" className="boton-enlace boton-enlace--con-icono" onClick={abrir}>
          <Plus aria-hidden="true" size={14} />
          {seccion.nuevo}
        </button>
        {aviso && (
          <p role="status" className="nuevo-en-catalogo__aviso">
            {aviso}
          </p>
        )}
      </div>
    )
  }

  return (
    <div className="nuevo-en-catalogo nuevo-en-catalogo--abierto" role="group" aria-label={seccion.nuevo} onKeyDown={alPulsar}>
      <p className="nuevo-en-catalogo__titulo">{seccion.nuevo}</p>
      <AvisoDeError mensajes={error?.generales ?? []} />
      <Campo
        etiqueta="Nombre"
        value={nombre}
        onChange={(e) => setNombre(e.target.value)}
        errores={error?.campos.name}
        maxLength={80}
        autoComplete="off"
        autoFocus
        required
      />
      {seccion.conSigla && (
        <Campo
          etiqueta="Sigla"
          value={sigla}
          onChange={(e) => setSigla(e.target.value)}
          errores={error?.campos.abbreviation}
          ayuda={seccion.ayudaSigla}
          maxLength={8}
          autoComplete="off"
          required
        />
      )}
      <div className="acciones">
        <button type="button" className="boton boton--auto" onClick={enviar} disabled={crear.isPending}>
          {crear.isPending ? 'Creando…' : 'Crear'}
        </button>
        <button type="button" className="boton boton--secundario boton--auto" onClick={cerrar} disabled={crear.isPending}>
          Cancelar
        </button>
      </div>
    </div>
  )
}
