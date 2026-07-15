import { createPortal } from 'react-dom'

interface Props {
  url: string
  onCerrar: () => void
}

// Ver una foto en grande sin salir de la app. Se cierra tocando en cualquier
// sitio (incluida la propia imagen) o con la × fija arriba a la derecha: en
// móvil la imagen ocupa casi toda la pantalla, así que dejar solo un margen
// clicable o una × pegada a la foto dejaba al usuario sin poder cerrar.
export function VisorImagenModal({ url, onCerrar }: Props) {
  return createPortal(
    <div className="modal-fondo modal-imagen-fondo" onClick={onCerrar}>
      <button type="button" className="modal-imagen-cerrar" onClick={onCerrar} aria-label="Cerrar">
        ×
      </button>
      <img src={url} alt="" className="visor-imagen" />
    </div>,
    document.body
  )
}
