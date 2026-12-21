import { CampoPersonalizado } from './CampoPersonalizado'
import { EntradaDePesos, type EntradaDePesosProps } from './EntradaDePesos'

interface Props extends Omit<EntradaDePesosProps, 'id'> {
  etiqueta: string
  errores?: string[]
  ayuda?: string
}

/** Campo con etiqueta para pesos enteros con puntos de miles (`1.250.000`). Guarda solo los dígitos. */
export function CampoDePesos({ etiqueta, errores, ayuda, ...entrada }: Props) {
  return (
    <CampoPersonalizado etiqueta={etiqueta} errores={errores} ayuda={ayuda}>
      {(propiedades) => <EntradaDePesos {...propiedades} {...entrada} />}
    </CampoPersonalizado>
  )
}
