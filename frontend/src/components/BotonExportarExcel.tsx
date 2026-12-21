import { FileSpreadsheet } from 'lucide-react'
import { useState } from 'react'
import { isApiError } from '../api/client'
import { avisar } from './avisos'

interface Props {
  onExportar: () => Promise<void>
  disabled?: boolean
  etiqueta?: string
}

/** Botón reutilizable para descargar un archivo `.xlsx` evitando doble clic mientras se genera. */
export function BotonExportarExcel({ onExportar, disabled = false, etiqueta = 'Exportar Excel' }: Props) {
  const [exportando, setExportando] = useState(false)

  async function manejarClic() {
    if (exportando || disabled) return
    setExportando(true)
    try {
      await onExportar()
    } catch (fallo) {
      // Sin esto, un fallo al reunir las páginas o al escribir el archivo pasaba en silencio.
      const detalle = isApiError(fallo) || fallo instanceof Error ? fallo.message : 'Vuelve a intentarlo.'
      avisar('No se pudo exportar a Excel', detalle)
    } finally {
      setExportando(false)
    }
  }

  return (
    <button
      type="button"
      className="boton boton--secundario boton--auto boton--con-icono"
      disabled={disabled || exportando}
      onClick={() => void manejarClic()}
    >
      <FileSpreadsheet aria-hidden="true" size={16} />
      {exportando ? 'Exportando…' : etiqueta}
    </button>
  )
}
