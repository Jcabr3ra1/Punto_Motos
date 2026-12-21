import { useState } from 'react'
import type { ErrorDeFormulario } from '../../api/errors'
import type { PaymentInput, PaymentMethod } from '../../api/types'
import { AvisoDeError } from '../../components/AvisoDeError'
import { Campo } from '../../components/Campo'
import { CampoDePesos } from '../../components/CampoDePesos'
import { Casilla } from '../../components/Casilla'
import { Titulo } from '../../components/Titulo'
import { formatearPesos } from '../../utilidades/dinero'
import { hoyEnColombia } from '../../utilidades/fechas'
import { MedioDePago } from './MedioDePago'

interface Props {
  /** Productos y total de lo que se va a recibir (lo que se ve en el formulario). */
  productos: number
  total: number
  /** La recepción también guarda la compra o sus cambios («Guardar y recibir»). */
  guardaAntes: boolean
  ocupado: boolean
  error: ErrorDeFormulario | null
  onConfirmar: (abono: PaymentInput | null) => void
  onVolver: () => void
}

// Confirmación de la recepción: entran las existencias, se recalculan costos y precios, y la compra queda fija.
// Recepción y abono se guardan juntos: si el abono no es válido, la compra sigue en borrador. Va fuera del
// formulario de la compra para que un Enter en el abono no guarde el borrador.
export function RecibirCompra({ productos, total, guardaAntes, ocupado, error, onConfirmar, onVolver }: Props) {
  const [conAbono, setConAbono] = useState(false)
  const [valor, setValor] = useState('')
  const [medio, setMedio] = useState<PaymentMethod>('cash')
  const [fecha, setFecha] = useState(hoyEnColombia)

  function confirmar() {
    if (ocupado) return
    const abono = conAbono
      ? ({ ...(valor !== '' ? { amount: Number(valor) } : {}), method: medio, ...(fecha ? { paid_on: fecha } : {}) } as PaymentInput)
      : null
    onConfirmar(abono)
  }

  return (
    <section className="terminar terminar--arriba" aria-label="Recibir la compra">
      <div role="group" aria-labelledby="titulo-recibir" className="confirmacion">
        <Titulo nivel={3}>
          <span id="titulo-recibir">¿Recibir la compra?</span>
        </Titulo>
        <p>
          {guardaAntes ? 'Se guarda la compra y entran ' : 'Entran '}
          <strong>{productos === 1 ? '1 producto' : `${productos} productos`}</strong> al inventario, por un total de{' '}
          <strong>{formatearPesos(total)}</strong>.
        </p>
        <p>
          <strong>Desde ese momento la compra no se edita ni se borra.</strong> Si el costo de un producto sube, su
          precio de venta sube los mismos pesos, redondeado a miles.
        </p>
        <AvisoDeError mensajes={error?.generales ?? []} />
        <Casilla etiqueta="Entregar un abono con la mercancía" checked={conAbono} onChange={(e) => setConAbono(e.target.checked)} />
        {conAbono && (
          <>
            <div className="campos-en-fila">
              <CampoDePesos
                etiqueta="Valor del abono"
                valor={valor}
                onCambiar={setValor}
                errores={error?.campos['payment.amount']}
                required
              />
              <Campo
                etiqueta="Fecha de pago"
                type="date"
                max={hoyEnColombia()}
                value={fecha}
                onChange={(e) => setFecha(e.target.value)}
                errores={error?.campos['payment.paid_on']}
              />
            </div>
            <MedioDePago nombre="medio-recepcion" valor={medio} onCambiar={setMedio} errores={error?.campos['payment.method']} />
          </>
        )}
        <div className="acciones">
          <button type="button" className="boton boton--auto" disabled={ocupado} onClick={confirmar}>
            {ocupado ? 'Recibiendo…' : 'Sí, recibir la compra'}
          </button>
          <button type="button" className="boton boton--secundario boton--auto" onClick={onVolver} disabled={ocupado} autoFocus>
            Volver
          </button>
        </div>
      </div>
    </section>
  )
}
