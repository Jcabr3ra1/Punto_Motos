import { HandCoins } from 'lucide-react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { isApiError } from '../../api/client'
import { listarPagosDeLocales, registrarPagoDeLocal } from '../../api/consignacion'
import { claves } from '../../api/consultas'
import { desglosarError } from '../../api/errors'
import type { ConsigneePaymentInput, PaymentMethod } from '../../api/types'
import { AvisoDeError } from '../../components/AvisoDeError'
import { BarraDeFiltros } from '../../components/BarraDeFiltros'
import { Campo } from '../../components/Campo'
import { Cargando, ErrorDeCarga } from '../../components/EstadoDeCarga'
import { Paginacion } from '../../components/Paginacion'
import { EncabezadoDePantalla } from '../../components/EncabezadoDePantalla'
import { FranjaDeIndicadores } from '../../components/FranjaDeIndicadores'
import { useConteo } from '../../hooks/useConteo'
import { DESTINOS } from '../../navegacion/destinos'
import { formatearNumero } from '../../utilidades/numeros'
import { formatearPesos } from '../../utilidades/dinero'
import { formatearFechaHora } from '../../utilidades/fechas'
import { MedioDePago } from '../compras/MedioDePago'
import { SelectorDeLocal } from './SelectorDeLocal'
import { PanelLateral } from '../../components/PanelLateral'
import { EstadoVacio } from '../../components/EstadoVacio'
import { useHoy } from '../../hooks/useHoy'
import { usePaginaExistente } from '../../hooks/usePaginaDelLibro'
import { useFiltrosDeConsignacion } from './useFiltrosDeConsignacion'

// Pagos de los locales (solo el dueño): pagan por partes, cada pago baja su saldo y entra a la caja abierta.
// Libro sin registro: un pago no tiene más detalle que su fila.
export function PagosDeLocales() {
  const [nuevo, setNuevo] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)
  const { lista, pagina, porPagina, filtros, hayFiltros, cambiarPagina, barra } = useFiltrosDeConsignacion()
  const pagos = useQuery({
    queryKey: [...claves.consignacion, 'pagos', filtros],
    queryFn: ({ signal }) => listarPagosDeLocales(filtros, signal),
    placeholderData: keepPreviousData,
  })
  usePaginaExistente(pagos.error, pagina, cambiarPagina)

  const inicioDelMes = `${useHoy().slice(0, 8)}01`
  const delMes = useConteo([...claves.consignacion, 'pagos', 'mes', inicioDelMes], (signal) =>
    listarPagosDeLocales({ date_from: inicioDelMes, page_size: 1 }, signal),
  )

  return (
    <div className="vista-libro">
      <EncabezadoDePantalla
        icono={DESTINOS.pagosDeLocales.icono}
        titulo="Pagos de los locales"
        descripcion="Lo que los locales pagan por lo vendido."
        acciones={
          <button
            type="button"
            className="boton boton--auto"
            onClick={() => {
              setAviso(null)
              setNuevo(true)
            }}
          >
            <HandCoins aria-hidden="true" size={16} />
            Registrar pago
          </button>
        }
      />
      <FranjaDeIndicadores
        indicadores={[{ rotulo: 'Pagos este mes', valor: formatearNumero(delMes.data ?? 0), cargando: delMes.isPending, error: delMes.isError }]}
      />
      {aviso && (
        <p role="status" className="aviso aviso--exito">
          {aviso}
        </p>
      )}
      <BarraDeFiltros>
        {barra}
        {pagos.isSuccess && (
          <p role="status" className="barra-de-filtros__resultados">
            {pagos.data.count === 1 ? '1 pago' : `${pagos.data.count} pagos`}
          </p>
        )}
      </BarraDeFiltros>

      <div className="libro libro--sin-registro">
        <section ref={lista} className="libro__lista" aria-label="Lista de pagos">
          {pagos.isPending && <Cargando />}
          {pagos.isError && <ErrorDeCarga error={pagos.error} onReintentar={() => void pagos.refetch()} />}
          {pagos.isSuccess &&
            (pagos.data.count === 0 ? (
              <EstadoVacio icono={DESTINOS.pagosDeLocales.icono} mensaje={hayFiltros ? 'Ningún pago coincide con los filtros.' : 'Todavía no hay pagos.'} />
            ) : (
              <div className="tabla-contenedor">
                <table className="tabla">
                  <caption className="solo-lectores">Pagos de los locales</caption>
                  <thead>
                    <tr>
                      <th scope="col">Fecha</th>
                      <th scope="col">Local</th>
                      <th scope="col" className="tabla__numero">
                        Valor
                      </th>
                      <th scope="col">Medio</th>
                      <th scope="col">Notas</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagos.data.results.map((pago) => (
                      <tr key={pago.id}>
                        <td className="tabla__nowrap">{formatearFechaHora(pago.created_at)}</td>
                        <td>
                          {pago.consignee.name}
                          <span className="tabla__detalle">Registró {pago.created_by}</span>
                        </td>
                        <td className="tabla__numero">{formatearPesos(pago.amount)}</td>
                        <td>{pago.method_label}</td>
                        <td className="libro__recortado" title={pago.notes || undefined}>
                          {pago.notes || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          {pagos.isSuccess && (
            <Paginacion
              etiqueta="Páginas de pagos"
              pagina={pagina}
              total={pagos.data.count}
              tamano={porPagina}
              hayAnterior={Boolean(pagos.data.previous)}
              haySiguiente={Boolean(pagos.data.next)}
              onCambiar={cambiarPagina}
              mostrarSiempre
              textoAnterior="Atrás"
            />
          )}
        </section>
      </div>
      {nuevo && (
        <PanelLateral
          titulo="Registrar pago de un local"
          modulo="Consignación"
          descripcion="Lo que un local paga por la mercancía que vendió."
          onCerrar={() => setNuevo(false)}
        >
          <FormularioDePago
            onTerminar={(m) => {
              setAviso(m)
              setNuevo(false)
            }}
            onCancelar={() => setNuevo(false)}
          />
        </PanelLateral>
      )}
    </div>
  )
}

/** El pago de un local. Con `localInicial` (desde Locales) el local ya viene elegido. */
export function FormularioDePago({
  localInicial,
  onTerminar,
  onCancelar,
}: {
  localInicial?: number
  onTerminar: (aviso: string) => void
  onCancelar: () => void
}) {
  const clienteDeConsultas = useQueryClient()
  const [local, setLocal] = useState(localInicial ? String(localInicial) : '')
  const [valor, setValor] = useState('')
  const [medio, setMedio] = useState<PaymentMethod>('cash')
  const [notas, setNotas] = useState('')
  const guardar = useMutation({
    mutationFn: () =>
      registrarPagoDeLocal({
        ...(local ? { consignee: Number(local) } : {}),
        ...(valor !== '' ? { amount: Number(valor) } : {}),
        method: medio,
        notes: notas,
      } as ConsigneePaymentInput),
    onSuccess: async (pago) => {
      await Promise.all([claves.consignacion, claves.caja].map((queryKey) => clienteDeConsultas.invalidateQueries({ queryKey })))
      onTerminar(`Pago de ${formatearPesos(pago.amount)} de «${pago.consignee.name}» registrado.`)
    },
    onError: (fallo) => {
      if (isApiError(fallo) && fallo.code === 'cash_session_closed') void clienteDeConsultas.invalidateQueries({ queryKey: claves.caja })
    },
  })
  const error = guardar.isError ? desglosarError(guardar.error) : null

  function alEnviar(evento: FormEvent) {
    evento.preventDefault()
    if (guardar.isPending) return
    guardar.mutate()
  }

  return (
    <form onSubmit={alEnviar} noValidate className="formulario">
      <AvisoDeError mensajes={error?.generales ?? []} />
      <SelectorDeLocal valor={local} onCambiar={setLocal} conSaldo soloConSaldo incluirInactivos errores={error?.campos.consignee} />
      <Campo
        etiqueta="Valor"
        type="number"
        inputMode="numeric"
        min={1}
        step={1}
        value={valor}
        onChange={(e) => setValor(e.target.value)}
        errores={error?.campos.amount}
        required
      />
      <MedioDePago nombre="medio-pago-local" valor={medio} onCambiar={setMedio} errores={error?.campos.method} />
      <Campo etiqueta="Notas" value={notas} onChange={(e) => setNotas(e.target.value)} errores={error?.campos.notes} autoComplete="off" />
      <p className="texto-suave">El pago entra a la caja abierta y no se puede editar ni borrar.</p>
      <div className="acciones">
        <button type="submit" className="boton boton--auto" disabled={guardar.isPending}>
          {guardar.isPending ? 'Guardando…' : 'Registrar pago'}
        </button>
        <button type="button" className="boton boton--secundario boton--auto" data-cancelar onClick={onCancelar}>
          Cancelar
        </button>
      </div>
    </form>
  )
}
