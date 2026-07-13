import { createPortal } from 'react-dom'

interface Props {
  url: string
  onCerrar: () => void
  onDescargar: () => void
}

export function PdfPreviewModal({ url, onCerrar, onDescargar }: Props) {
  return createPortal(
    <div className="modal-fondo" onClick={onCerrar}>
      <div className="modal-caja modal-pdf-caja" onClick={(e) => e.stopPropagation()}>
        <header className="modal-cabecera">
          <h2>Previsualización del presupuesto</h2>
          <button type="button" className="modal-cerrar" onClick={onCerrar} aria-label="Cerrar">
            ×
          </button>
        </header>
        <iframe src={url} title="Previsualización del presupuesto" className="pdf-preview-iframe" />
        <div className="acciones-lista">
          <button type="button" onClick={onDescargar}>
            Descargar PDF
          </button>
          <button type="button" className="boton-secundario" onClick={onCerrar}>
            Cerrar
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}
