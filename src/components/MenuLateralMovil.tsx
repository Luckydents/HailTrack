import { useState } from 'react'
import { SidebarContenido } from './SidebarContenido'

// Nav de móvil: tocar "HailTrack" abre un cajón deslizante desde la
// izquierda con el mismo contenido que el sidebar de escritorio (mismo
// componente, SidebarContenido). Solo visible por debajo de 1024px.
export function MenuLateralMovil() {
  const [abierto, setAbierto] = useState(false)

  return (
    <div className="menu-lateral-movil">
      <button type="button" className="menu-lateral-movil-disparador" onClick={() => setAbierto(true)}>
        HailTrack
      </button>

      {abierto && (
        <>
          <div className="menu-lateral-fondo" onClick={() => setAbierto(false)} />
          <aside className="menu-lateral-panel">
            <SidebarContenido onNavegar={() => setAbierto(false)} />
          </aside>
        </>
      )}
    </div>
  )
}
