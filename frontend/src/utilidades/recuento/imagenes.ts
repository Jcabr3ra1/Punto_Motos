import type { Grafica } from './graficas'

// Solo navegador: convierte gráficas y logo a PNG para incrustarlos en el .xlsx.
// La CSP de producción permite `img-src 'self' data:`, por eso el SVG va como URL `data:` y no como `blob:`.

function cargarImagen(src: string): Promise<HTMLImageElement> {
  return new Promise((resolver, rechazar) => {
    const imagen = new Image()
    imagen.onload = () => resolver(imagen)
    imagen.onerror = () => rechazar(new Error(`No se pudo cargar la imagen ${src.slice(0, 40)}`))
    imagen.src = src
  })
}

function lienzoAPng(lienzo: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolver, rechazar) => {
    lienzo.toBlob((blob) => (blob ? resolver(blob) : rechazar(new Error('No se pudo crear el PNG'))), 'image/png')
  })
}

function nuevoLienzo(ancho: number, alto: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const lienzo = document.createElement('canvas')
  lienzo.width = ancho
  lienzo.height = alto
  const contexto = lienzo.getContext('2d')
  if (!contexto) throw new Error('El navegador no permite dibujar en un lienzo')
  return [lienzo, contexto]
}

/** Dibuja la gráfica en un PNG con fondo blanco, a `escala` veces su tamaño para que se vea nítida en Excel. */
export async function svgAPng(grafica: Grafica, escala = 2): Promise<Blob> {
  const imagen = await cargarImagen(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(grafica.svg)}`)
  const [lienzo, contexto] = nuevoLienzo(grafica.ancho * escala, grafica.alto * escala)
  contexto.fillStyle = '#FFFFFF'
  contexto.fillRect(0, 0, lienzo.width, lienzo.height)
  contexto.drawImage(imagen, 0, 0, lienzo.width, lienzo.height)
  return lienzoAPng(lienzo)
}

/** El logo de la app en un PNG cuadrado de `lado` píxeles, con su transparencia. `null` si no se puede cargar. */
export async function cargarLogo(lado = 120): Promise<Blob | null> {
  try {
    const imagen = await cargarImagen('/logo.png')
    const [lienzo, contexto] = nuevoLienzo(lado, lado)
    const escala = Math.min(lado / imagen.naturalWidth, lado / imagen.naturalHeight)
    const ancho = imagen.naturalWidth * escala
    const alto = imagen.naturalHeight * escala
    contexto.drawImage(imagen, (lado - ancho) / 2, (lado - alto) / 2, ancho, alto)
    return await lienzoAPng(lienzo)
  } catch {
    return null
  }
}
