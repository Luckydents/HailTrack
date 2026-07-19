import { useState } from 'react'
import { CampoArchivo } from './CampoArchivo'

export interface AdjuntoPendiente {
  id: string
  archivo: File
  descripcion: string
  previewUrl: string
}

interface Props {
  adjuntos: AdjuntoPendiente[]
  onAgregar: (archivo: File, descripcion: string) => void
  onEliminar: (id: string) => void
}

export function AdjuntosPendientes({ adjuntos, onAgregar, onEliminar }: Props) {
  const [descripcion, setDescripcion] = useState('')

  function handleArchivo(archivo: File) {
    onAgregar(archivo, descripcion)
    setDescripcion('')
  }

  return (
    <div className="galeria-adjuntos">
      {adjuntos.length > 0 && (
        <ul className="lista-adjuntos">
          {adjuntos.map((a) => (
            <li key={a.id} className="adjunto">
              {a.archivo.type === 'application/pdf' ? (
                <a href={a.previewUrl} target="_blank" rel="noreferrer">
                  <svg className="icono-inline" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7z" />
                    <path d="M14 2v5h5" />
                  </svg>{' '}
                  Ver PDF
                </a>
              ) : (
                <a href={a.previewUrl} target="_blank" rel="noreferrer">
                  <img src={a.previewUrl} alt="" className="miniatura-foto-pequena" />
                </a>
              )}
              <div className="adjunto-info">
                {a.descripcion && <span>{a.descripcion}</span>}
                <span className="nota-campo">Pendiente de guardar</span>
              </div>
              <button
                type="button"
                className="boton-secundario boton-pequeno"
                onClick={() => onEliminar(a.id)}
              >
                Eliminar
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="anadir-adjunto">
        <input
          type="text"
          placeholder="Descripción breve (opcional)"
          value={descripcion}
          onChange={(e) => setDescripcion(e.target.value)}
        />
        <CampoArchivo
          accept={{ 'image/*': [], 'application/pdf': ['.pdf'] }}
          onArchivo={handleArchivo}
        />
      </div>
      <p className="nota-campo">Los adjuntos se subirán al guardar la ficha de reparación.</p>
    </div>
  )
}
