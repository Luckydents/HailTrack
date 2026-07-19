import { useState } from 'react'
import { createPortal } from 'react-dom'
import { SidebarContenido } from './SidebarContenido'

// Nav de móvil: tocar "HailTrack" abre un cajón deslizante desde la
// izquierda con el mismo contenido que el sidebar de escritorio (mismo
// componente, SidebarContenido). Solo visible por debajo de 1024px.
//
// El cajón se renderiza con un portal a <body>: la barra que lo contiene tiene
// backdrop-filter, y eso convierte a sus hijos position:fixed en relativos a la
// barra (no al viewport), así que el panel quedaba confinado a la barra y no se
// abría. El portal lo saca de ese contexto y vuelve a cubrir toda la pantalla.
export function MenuLateralMovil() {
  const [abierto, setAbierto] = useState(false)

  return (
    <div className="menu-lateral-movil">
      <button
        type="button"
        className="menu-lateral-movil-disparador"
        onClick={() => setAbierto(true)}
        aria-label="Abrir menú"
      >
        <span className="disparador-texto">HailTrack</span>
      </button>

      {abierto &&
        createPortal(
          <>
            <div className="menu-lateral-fondo" onClick={() => setAbierto(false)} />
            <aside className="menu-lateral-panel">
              <SidebarContenido onNavegar={() => setAbierto(false)} />
            </aside>
          </>,
          document.body
        )}
    </div>
  )
}
