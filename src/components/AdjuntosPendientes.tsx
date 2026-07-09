import { useState, type ChangeEvent } from 'react'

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

  function handleFile(e: ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0]
    if (!archivo) return

    onAgregar(archivo, descripcion)
    setDescripcion('')
    e.target.value = ''
  }

  return (
    <div className="galeria-adjuntos">
      {adjuntos.length > 0 && (
        <ul className="lista-adjuntos">
          {adjuntos.map((a) => (
            <li key={a.id} className="adjunto">
              <a href={a.previewUrl} target="_blank" rel="noreferrer">
                {a.archivo.type === 'application/pdf' ? 'Ver PDF' : 'Ver imagen'}
              </a>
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
        <input type="file" accept="image/*,application/pdf" onChange={handleFile} />
      </div>
      <p className="nota-campo">Los adjuntos se subirán al guardar el coche.</p>
    </div>
  )
}
