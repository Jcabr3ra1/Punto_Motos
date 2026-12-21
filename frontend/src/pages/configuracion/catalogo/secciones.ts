import type { TipoDeCatalogo } from '../../../api/catalogo'

export interface SeccionDeCatalogo {
  tipo: TipoDeCatalogo
  etiqueta: string
  nuevo: string
  creado: (nombre: string) => string
  conSigla: boolean
  ayudaSigla?: string
  descripcion: string
}

// Textos de cada lista del catálogo. Los usan Configuración → Catálogo y la creación rápida del formulario de producto.
export const SECCIONES: readonly SeccionDeCatalogo[] = [
  {
    tipo: 'categories',
    etiqueta: 'Tipos',
    nuevo: 'Nuevo tipo',
    creado: (nombre) => `Tipo «${nombre}» creado.`,
    conSigla: true,
    ayudaSigla: 'De 2 a 8 letras. Se usa al inicio del código del producto, por ejemplo FRE para Frenos o ACE para Aceites.',
    descripcion: 'Agrupan los repuestos, como Llantas, Aceites o Frenos. Sirven para filtrar, armar los códigos y ver cuánto se vende de cada uno.',
  },
  {
    tipo: 'brands',
    etiqueta: 'Marcas',
    nuevo: 'Nueva marca',
    creado: (nombre) => `Marca «${nombre}» creada.`,
    conSigla: false,
    descripcion: 'Quién fabrica el repuesto, como Motul, NGK o Pirelli. Distinguen productos parecidos.',
  },
  {
    tipo: 'motos',
    etiqueta: 'Motos',
    nuevo: 'Nueva moto',
    creado: (nombre) => `Moto «${nombre}» creada.`,
    conSigla: true,
    ayudaSigla:
      'De 2 a 8 letras. Se usa como segunda parte del código: Pulsar 180 y Pulsar 200 pueden compartir PUL. La sigla UNI queda reservada para repuestos universales.',
    descripcion: 'Líneas de moto, como Pulsar 180 o Boxer CT 100. Ayudan a encontrar qué le sirve a la moto del cliente.',
  },
]

export const seccionDe = (tipo: TipoDeCatalogo): SeccionDeCatalogo => SECCIONES.find((s) => s.tipo === tipo) ?? SECCIONES[0]
