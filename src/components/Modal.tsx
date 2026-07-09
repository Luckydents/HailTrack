import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'

interface Props {
  titulo: string
  onCerrar: () => void
  children: ReactNode
}

export function Modal({ titulo, onCerrar, children }: Props) {
  return createPortal(
    <div className="modal-fondo" onClick={onCerrar}>
      <div className="modal-caja" onClick={(e) => e.stopPropagation()}>
        <header className="modal-cabecera">
          <h2>{titulo}</h2>
          <button type="button" className="modal-cerrar" onClick={onCerrar} aria-label="Cerrar">
            ×
          </button>
        </header>
        {children}
      </div>
    </div>,
    document.body
  )
}
