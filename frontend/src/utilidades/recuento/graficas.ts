import type { MonthlyReport } from '../../api/types'

/** Una gráfica lista para convertirse en imagen: SVG autónomo y su tamaño en píxeles de pantalla. */
export interface Grafica {
  svg: string
  ancho: number
  alto: number
  titulo: string
}

// Colores de la marca para fondo blanco: el lima solo como relleno con borde negro.
const CARBON = '#141517'
const LIMA = '#D4E157'
const OLIVA = '#4A5700'
const OLIVA_CLARO = '#8A9A2B'
const TINTA_SUAVE = '#5B5E66'
const LINEA = '#E6E4DE'
const FUENTE = "'Segoe UI', Arial, sans-serif"

const MAX_NOMBRE = 22
const MAX_TIPOS = 8

function escapar(texto: string): string {
  return texto
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/** Recorta y escapa un nombre para una etiqueta: «Lubricantes & aditivo…». */
function etiqueta(texto: string): string {
  const recortado = texto.length > MAX_NOMBRE ? `${texto.slice(0, MAX_NOMBRE - 1)}…` : texto
  return escapar(recortado)
}

/** `1250000` → `$ 1.250.000`. */
function pesos(valor: number): string {
  return `$ ${Math.round(valor).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`
}

/** `2.5` → `2,5`; `3` → `3`. */
function decimalCorto(valor: number): string {
  return Number.isInteger(valor) ? String(valor) : valor.toFixed(1).replace('.', ',')
}

/** Para los ejes: `1250000` → `$ 1,3 M`, `850000` → `$ 850 mil`. */
function pesosCortos(valor: number): string {
  if (valor >= 1_000_000) return `$ ${decimalCorto(valor / 1_000_000)} M`
  if (valor >= 1_000) return `$ ${decimalCorto(valor / 1_000)} mil`
  return pesos(valor)
}

/** Tope del eje: 4 líneas con un paso limpio (1, 2, 2,5 o 5 por una potencia de 10) que cubre el máximo. */
function topeDelEje(maximo: number): number {
  const pasoMinimo = maximo / 4
  const potencia = 10 ** Math.floor(Math.log10(pasoMinimo))
  const paso = [1, 2, 2.5, 5, 10].map((m) => m * potencia).find((p) => p >= pasoMinimo) ?? 10 * potencia
  return paso * 4
}

function texto(x: number, y: number, contenido: string, extra = ''): string {
  return `<text x="${x}" y="${y}" font-family="${FUENTE}" ${extra}>${contenido}</text>`
}

function lienzo(ancho: number, alto: number, titulo: string, cuerpo: string): Grafica {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${ancho}" height="${alto}" viewBox="0 0 ${ancho} ${alto}">` +
    `<rect width="${ancho}" height="${alto}" fill="#FFFFFF"/>` +
    `<rect x="0" y="0" width="4" height="${alto}" fill="${LIMA}"/>` +
    texto(16, 24, escapar(titulo), `font-size="14" font-weight="700" fill="${CARBON}"`) +
    cuerpo +
    '</svg>'
  return { svg, ancho, alto, titulo }
}

function sinDatos(ancho: number, alto: number, titulo: string, mensaje: string): Grafica {
  return lienzo(
    ancho,
    alto,
    titulo,
    texto(ancho / 2, alto / 2 + 10, escapar(mensaje), `font-size="13" fill="${TINTA_SUAVE}" text-anchor="middle"`),
  )
}

/** Columnas de la venta neta de cada día del mes; el mejor día va en lima. */
export function graficaVentasPorDia(daily: MonthlyReport['daily'], month: string): Grafica {
  const ancho = 800
  const alto = 230
  const titulo = 'Venta neta por día'
  const [anio, mes] = month.split('-').map(Number)
  const dias = new Date(anio, mes, 0).getDate()
  const porDia = new Map(daily.map((d) => [Number(d.date.slice(8, 10)), Math.max(0, d.net_total)]))
  const valores = Array.from({ length: dias }, (_, i) => porDia.get(i + 1) ?? 0)
  const maximo = Math.max(...valores)
  if (maximo <= 0) return sinDatos(ancho, alto, titulo, 'Sin ventas en este mes')

  const izquierda = 64
  const derecha = 12
  const arriba = 40
  const abajo = 26
  const altoUtil = alto - arriba - abajo
  const anchoUtil = ancho - izquierda - derecha
  const tope = topeDelEje(maximo)
  const paso = anchoUtil / dias
  const anchoColumna = Math.max(4, paso * 0.68)
  const mejor = valores.indexOf(maximo)

  let cuerpo = ''
  for (let i = 0; i <= 4; i++) {
    const y = arriba + altoUtil - (altoUtil * i) / 4
    cuerpo += `<line x1="${izquierda}" y1="${y}" x2="${ancho - derecha}" y2="${y}" stroke="${LINEA}" stroke-width="1"/>`
    cuerpo += texto(izquierda - 8, y + 4, pesosCortos((tope * i) / 4), `font-size="10" fill="${TINTA_SUAVE}" text-anchor="end"`)
  }
  valores.forEach((valor, i) => {
    const alturaColumna = (valor / tope) * altoUtil
    const x = izquierda + i * paso + (paso - anchoColumna) / 2
    const y = arriba + altoUtil - alturaColumna
    const esMejor = i === mejor
    cuerpo +=
      `<rect data-dia="${i + 1}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${anchoColumna.toFixed(1)}" ` +
      `height="${alturaColumna.toFixed(1)}" fill="${esMejor ? LIMA : OLIVA}"${esMejor ? ` stroke="${CARBON}" stroke-width="1"` : ''}/>`
    cuerpo += texto(izquierda + i * paso + paso / 2, alto - 10, String(i + 1), `font-size="9" fill="${TINTA_SUAVE}" text-anchor="middle"`)
  })
  cuerpo += texto(ancho - derecha, 24, `Mejor día: ${mejor + 1} · ${pesos(maximo)}`, `font-size="11" fill="${TINTA_SUAVE}" text-anchor="end"`)
  return lienzo(ancho, alto, titulo, cuerpo)
}

/** Barras horizontales con nombre a la izquierda y valor al final. */
function barras(ancho: number, alto: number, titulo: string, filas: { nombre: string; valor: number; rotulo: string; dato: string }[]): Grafica {
  const izquierda = 150
  const arriba = 42
  const derechaTexto = 96
  const anchoUtil = ancho - izquierda - derechaTexto
  const maximo = Math.max(...filas.map((f) => f.valor))
  const paso = Math.min(30, (alto - arriba - 10) / filas.length)
  const grosor = paso * 0.62
  let cuerpo = ''
  filas.forEach((fila, i) => {
    const y = arriba + i * paso
    const largo = maximo > 0 ? Math.max(2, (fila.valor / maximo) * anchoUtil) : 0
    cuerpo += texto(izquierda - 8, y + grosor / 2 + 4, etiqueta(fila.nombre), `font-size="11" fill="${CARBON}" text-anchor="end"`)
    cuerpo +=
      `<rect ${fila.dato} x="${izquierda}" y="${y.toFixed(1)}" width="${largo.toFixed(1)}" height="${grosor.toFixed(1)}" ` +
      `fill="${i === 0 ? OLIVA : OLIVA_CLARO}"/>`
    cuerpo += texto(izquierda + largo + 6, y + grosor / 2 + 4, escapar(fila.rotulo), `font-size="10" fill="${TINTA_SUAVE}"`)
  })
  return lienzo(ancho, alto, titulo, cuerpo)
}

/** Lo vendido por tipo de producto: los 8 primeros y el resto sumado en «Otros». */
export function graficaPorTipo(categories: MonthlyReport['categories']): Grafica {
  const ancho = 390
  const alto = 230
  const titulo = 'Venta por tipo de producto'
  const ordenados = [...categories].filter((c) => c.total > 0).sort((a, b) => b.total - a.total)
  if (ordenados.length === 0) return sinDatos(ancho, alto, titulo, 'Sin ventas de productos en este mes')
  const primeros = ordenados.slice(0, MAX_TIPOS).map((c) => ({ nombre: c.name, valor: c.total }))
  const resto = ordenados.slice(MAX_TIPOS).reduce((suma, c) => suma + c.total, 0)
  if (resto > 0) primeros.push({ nombre: 'Otros', valor: resto })
  return barras(
    ancho,
    alto,
    titulo,
    primeros.map((f, i) => ({ ...f, rotulo: pesos(f.valor), dato: `data-tipo="${i + 1}"` })),
  )
}

/** Lo cobrado en efectivo frente a transferencia: una barra repartida y debajo cada medio con su cifra. */
export function graficaMediosDePago(efectivo: number, transferencia: number): Grafica {
  const ancho = 390
  const alto = 230
  const titulo = 'Cobrado: efectivo y transferencia'
  const partes = [
    { nombre: 'Efectivo', valor: Math.max(0, efectivo), color: OLIVA },
    { nombre: 'Transferencia', valor: Math.max(0, transferencia), color: OLIVA_CLARO },
  ]
  const total = partes[0].valor + partes[1].valor
  if (total <= 0) return sinDatos(ancho, alto, titulo, 'Sin cobros en este mes')

  const izquierda = 16
  const anchoBarra = ancho - izquierda - 16
  const largoEfectivo = (partes[0].valor / total) * anchoBarra
  let cuerpo =
    `<rect data-medio="Efectivo" x="${izquierda}" y="52" width="${largoEfectivo.toFixed(1)}" height="40" fill="${OLIVA}"/>` +
    `<rect data-medio="Transferencia" x="${(izquierda + largoEfectivo).toFixed(1)}" y="52" ` +
    `width="${(anchoBarra - largoEfectivo).toFixed(1)}" height="40" fill="${OLIVA_CLARO}"/>`
  partes.forEach((parte, i) => {
    const x = izquierda + i * (anchoBarra / 2)
    const porcentaje = Math.round((parte.valor / total) * 100)
    cuerpo += `<rect x="${x}" y="122" width="12" height="12" fill="${parte.color}"/>`
    cuerpo += texto(x + 18, 133, parte.nombre, `font-size="13" font-weight="600" fill="${CARBON}"`)
    cuerpo += texto(x, 164, escapar(pesos(parte.valor)), `font-size="18" font-weight="700" fill="${CARBON}"`)
    cuerpo += texto(x, 186, `${porcentaje} % de lo cobrado`, `font-size="12" fill="${TINTA_SUAVE}"`)
  })
  cuerpo += texto(izquierda, 214, `Total cobrado: ${escapar(pesos(total))}`, `font-size="11" fill="${TINTA_SUAVE}"`)
  return lienzo(ancho, alto, titulo, cuerpo)
}
