import { useEffect, useState } from 'react'
import type { Accept } from 'react-dropzone'
import { subirArchivo, urlFirmada, extensionDe } from '../lib/storage'
import { reducirArchivoImagen } from '../lib/imagenes'
import { CampoArchivo } from './CampoArchivo'

interface Props {
  label: string
  ruta: string | null
  carpetaId: string
  nombreArchivo: string
  accept?: string
  soloLectura?: boolean
  onSubido: (ruta: string) => void
  carpetaBase?: string
  // Si se pasa, aparece un botón "Eliminar" bajo la foto cuando hay una.
  onEliminar?: () => void
}

export function CampoFoto({
  label,
  ruta,
  carpetaId,
  nombreArchivo,
  accept = 'image/*',
  soloLectura = false,
  onSubido,
  carpetaBase = 'reparaciones',
  onEliminar,
}: Props) {
  const [urlVista, setUrlVista] = useState<string | null>(null)
  const [subiendo, setSubiendo] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let activo = true
    urlFirmada(ruta).then((url) => {
      if (activo) setUrlVista(url)
    })
    return () => {
      activo = false
    }
  }, [ruta])

  async function handleArchivo(archivo: File) {
    setError(null)
    setSubiendo(true)
    try {
      // Se reduce la imagen antes de subir: una imagen de muchos megapíxeles
      // cuelga la generación del PDF (jsPDF la embebe a resolución completa).
      const reducido = await reducirArchivoImagen(archivo, 1600)
      const rutaDestino = `${carpetaBase}/${carpetaId}/${nombreArchivo}.${extensionDe(reducido.name)}`
      await subirArchivo(rutaDestino, reducido)
      onSubido(rutaDestino)
    } catch {
      setError('No se pudo subir el archivo.')
    } finally {
      setSubiendo(false)
    }
  }

  const esPdf = ruta?.toLowerCase().endsWith('.pdf') ?? false
  const tiposAceptados: Accept = accept.includes('application/pdf')
    ? { 'image/*': [], 'application/pdf': ['.pdf'] }
    : { 'image/*': [] }

  return (
    <div className="campo-foto">
      <span className="etiqueta-campo-foto">{label}</span>

      <CampoArchivo
        accept={tiposAceptados}
        disabled={subiendo || soloLectura}
        onArchivo={handleArchivo}
        previewUrl={urlVista}
        esPdf={esPdf}
      />

      {!soloLectura && ruta && onEliminar && (
        <button type="button" className="boton-enlace" onClick={onEliminar}>
          Eliminar
        </button>
      )}

      {subiendo && <span className="nota-campo">Subiendo...</span>}
      {error && <p className="mensaje-error">{error}</p>}
    </div>
  )
}
