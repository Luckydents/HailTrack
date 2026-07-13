import { createPortal } from 'react-dom'

interface Props {
  url: string
  onCerrar: () => void
}

// Ver una foto en grande sin salir de la app (antes se abría en una pestaña
// nueva con target="_blank").
export function VisorImagenModal({ url, onCerrar }: Props) {
  return createPortal(
    <div className="modal-fondo" onClick={onCerrar}>
      <div className="modal-caja modal-imagen-caja" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="modal-cerrar modal-imagen-cerrar" onClick={onCerrar} aria-label="Cerrar">
          ×
        </button>
        <img src={url} alt="" className="visor-imagen" />
      </div>
    </div>,
    document.body
  )
}
