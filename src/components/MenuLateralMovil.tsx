import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { SidebarContenido } from './SidebarContenido'

// Nav de móvil: tocar "PDRTrack" abre un cajón deslizante desde la
// izquierda con el mismo contenido que el sidebar de escritorio (mismo
// componente, SidebarContenido). Solo visible por debajo de 1024px.
//
// El cajón se renderiza con un portal a <body>: la barra que lo contiene tiene
// backdrop-filter, y eso convierte a sus hijos position:fixed en relativos a la
// barra (no al viewport), así que el panel quedaba confinado a la barra y no se
// abría. El portal lo saca de ese contexto y vuelve a cubrir toda la pantalla.
export function MenuLateralMovil() {
  const [abierto, setAbierto] = useState(false)
  const barraRef = useRef<HTMLDivElement>(null)

  // El fondo del logo crece hacia todo el ancho a medida que el contenido se
  // desliza por debajo (scroll abajo) y se reduce al volver arriba. Se expone
  // el progreso 0→1 como variable CSS --sup; el resto lo hace el estilo.
  useEffect(() => {
    const el = barraRef.current
    if (!el) return
    let raf = 0
    const actualizar = () => {
      raf = 0
      // En 90px de scroll el cristal ya está al completo: con un recorrido más
      // largo apenas se notaba que la cabecera estaba ahí.
      const sup = Math.min(Math.max(window.scrollY / 90, 0), 1)
      el.style.setProperty('--sup', String(sup))
    }
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(actualizar)
    }
    actualizar()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      if (raf) cancelAnimationFrame(raf)
    }
  }, [])

  return (
    <div className="menu-lateral-movil" ref={barraRef}>
      <button
        type="button"
        className="menu-lateral-movil-disparador"
        onClick={() => setAbierto(true)}
        aria-label="Abrir menú"
      >
        <span className="disparador-texto logo-marca">
          <b>PDR</b>Track
        </span>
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
