import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { CampoDePesos } from './CampoDePesos'
import { EntradaDePesos } from './EntradaDePesos'
import { conPuntos, soloDigitos } from './pesosConPuntos'

function Prueba({ inicial = '' }: { inicial?: string }) {
  const [valor, setValor] = useState(inicial)
  return (
    <>
      <CampoDePesos etiqueta="Efectivo que entrega el cliente" valor={valor} onCambiar={setValor} />
      <output aria-label="Guardado">{valor}</output>
    </>
  )
}

describe('conPuntos y soloDigitos', () => {
  it('separa miles, millones y más con puntos', () => {
    expect(conPuntos('')).toBe('')
    expect(conPuntos('5')).toBe('5')
    expect(conPuntos('500')).toBe('500')
    expect(conPuntos('5000')).toBe('5.000')
    expect(conPuntos('50000')).toBe('50.000')
    expect(conPuntos('1250000')).toBe('1.250.000')
  })

  it('deja solo los dígitos y quita los ceros de la izquierda', () => {
    expect(soloDigitos('$ 50.000')).toBe('50000')
    // Los centavos después de la coma no cuentan: no hay pesos con decimales.
    expect(soloDigitos('1.250.000,00')).toBe('1250000')
    expect(soloDigitos('007')).toBe('7')
    expect(soloDigitos('0')).toBe('0')
    expect(soloDigitos('abc')).toBe('')
  })
})

describe('EntradaDePesos', () => {
  function Celda() {
    const [valor, setValor] = useState('25000')
    return (
      <>
        <EntradaDePesos aria-label="Precio de Aceite" className="celda-numero" valor={valor} onCambiar={setValor} />
        <output aria-label="Guardado">{valor}</output>
      </>
    )
  }

  it('sirve suelta en una celda: muestra los puntos y guarda los dígitos', async () => {
    render(<Celda />)
    const u = userEvent.setup()
    const celda = screen.getByLabelText('Precio de Aceite')
    expect(celda).toHaveValue('25.000')
    expect(celda).toHaveClass('celda-numero')

    await u.type(celda, '0')

    expect(celda).toHaveValue('250.000')
    expect(screen.getByLabelText('Guardado')).toHaveTextContent(/^250000$/)
  })
})

describe('CampoDePesos', () => {
  it('muestra los puntos mientras se escribe y guarda solo los dígitos', async () => {
    render(<Prueba />)
    const u = userEvent.setup()
    const campo = screen.getByLabelText('Efectivo que entrega el cliente')

    await u.type(campo, '1250000')

    expect(campo).toHaveValue('1.250.000')
    expect(screen.getByLabelText('Guardado')).toHaveTextContent(/^1250000$/)
  })

  it('no es un campo de número con flechas y abre el teclado numérico', () => {
    render(<Prueba />)
    const campo = screen.getByLabelText('Efectivo que entrega el cliente')

    expect(campo).toHaveAttribute('type', 'text')
    expect(campo).toHaveAttribute('inputmode', 'numeric')
  })

  it('ignora letras y símbolos y acepta una cifra pegada con su formato', async () => {
    render(<Prueba />)
    const u = userEvent.setup()
    const campo = screen.getByLabelText('Efectivo que entrega el cliente')

    await u.type(campo, '5a0-0')
    expect(campo).toHaveValue('500')

    await u.clear(campo)
    await u.click(campo)
    await u.paste('$ 80.000')
    expect(campo).toHaveValue('80.000')
    expect(screen.getByLabelText('Guardado')).toHaveTextContent(/^80000$/)
  })

  it('al borrar un dígito vuelve a acomodar los puntos', async () => {
    render(<Prueba inicial="50000" />)
    const u = userEvent.setup()
    const campo = screen.getByLabelText('Efectivo que entrega el cliente')
    expect(campo).toHaveValue('50.000')

    await u.type(campo, '{Backspace}')

    expect(campo).toHaveValue('5.000')
  })

  it('se puede dejar vacío', async () => {
    render(<Prueba inicial="50000" />)
    const u = userEvent.setup()

    await u.clear(screen.getByLabelText('Efectivo que entrega el cliente'))

    expect(screen.getByLabelText('Efectivo que entrega el cliente')).toHaveValue('')
    expect(screen.getByLabelText('Guardado')).toBeEmptyDOMElement()
  })
})
