import { useEffect, useState, type ChangeEvent } from 'react'
import { subirArchivo, urlFirmada, extensionDe } from '../lib/storage'

interface Props {
  label: string
  ruta: string | null
  cocheId: string
  nombreArchivo: string
  accept?: string
  onSubido: (ruta: string) => void
}

export function CampoFoto({ label, ruta, cocheId, nombreArchivo, accept = 'image/*', onSubido }: Props) {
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

  async function handleChange(e: ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0]
    if (!archivo) return

    setError(null)
    setSubiendo(true)
    try {
      const rutaDestino = `coches/${cocheId}/${nombreArchivo}.${extensionDe(archivo.name)}`
      await subirArchivo(rutaDestino, archivo)
      onSubido(rutaDestino)
    } catch {
      setError('No se pudo subir el archivo.')
    } finally {
      setSubiendo(false)
    }
  }

  const esPdf = ruta?.toLowerCase().endsWith('.pdf') ?? false

  return (
    <div className="campo-foto">
      <span className="etiqueta-campo-foto">{label}</span>

      {urlVista &&
        (esPdf ? (
          <a href={urlVista} target="_blank" rel="noreferrer" className="enlace-pdf">
            Ver PDF
          </a>
        ) : (
          <a href={urlVista} target="_blank" rel="noreferrer">
            <img src={urlVista} alt={label} className="miniatura-foto" />
          </a>
        ))}

      <input type="file" accept={accept} onChange={handleChange} disabled={subiendo} />
      {subiendo && <span className="nota-campo">Subiendo...</span>}
      {error && <p className="mensaje-error">{error}</p>}
    </div>
  )
}
