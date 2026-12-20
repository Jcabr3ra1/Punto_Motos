import { MarcoDeAcceso } from './MarcoDeAcceso'

export function Conectando() {
  return <MarcoDeAcceso titulo="Conectando…" conEstado={false} />
}

export function SinConexion({ mensaje, onReintentar }: { mensaje: string; onReintentar: () => void }) {
  return (
    <MarcoDeAcceso titulo="No hay conexión con el programa" conEstado={false}>
      <p role="alert" className="aviso aviso--error">
        {mensaje}
      </p>
      <button type="button" className="boton" onClick={onReintentar}>
        Reintentar
      </button>
    </MarcoDeAcceso>
  )
}
