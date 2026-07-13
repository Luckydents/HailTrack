import { useEffect, useState } from 'react'
import { CampoArchivo } from './CampoArchivo'

interface Props {
  label: string
  archivo: File | null
  onCambiar: (archivo: File | null) => void
}

// Misma idea que CampoFotoLateral pero para una ficha todavía sin guardar:
// el archivo se queda en memoria (no hay fila en la base de datos a la que
// engancharlo todavía) y se sube de verdad al guardar la ficha.
export function CampoFotoLateralPendiente({ label, archivo, onCambiar }: Props) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)

  useEffect(() => {
    if (!archivo) {
      setPreviewUrl(null)
      return
    }
    const url = URL.createObjectURL(archivo)
    setPreviewUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [archivo])

  return (
    <div className="campo-foto">
      <span className="etiqueta-campo-foto">{label}</span>

      <CampoArchivo accept={{ 'image/*': [] }} onArchivo={onCambiar} previewUrl={previewUrl} />

      {archivo && (
        <button type="button" className="boton-enlace" onClick={() => onCambiar(null)}>
          Eliminar
        </button>
      )}
    </div>
  )
}
