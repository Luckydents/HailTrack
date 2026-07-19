import { useEffect, type ReactNode } from 'react'
import { Sidebar } from './Sidebar'
import { MenuLateralMovil } from './MenuLateralMovil'

// Sidebar fijo en escritorio (≥1024px); por debajo, el mismo contenido
// (SidebarContenido) se abre como cajón deslizante al tocar "HailTrack"
// — los técnicos usan la app sobre todo desde el móvil en el taller.
export function AppShell({ children }: { children: ReactNode }) {
  // Tema "Storm HUD glass" activo en toda la app protegida: .tema-hud reviste
  // las superficies y body.hud pinta el fondo de tormenta a viewport completo.
  useEffect(() => {
    document.body.classList.add('hud')
    return () => document.body.classList.remove('hud')
  }, [])

  return (
    <div className="app-shell tema-hud">
      <Sidebar />
      <div className="app-shell-main">
        <div className="app-shell-contenido">
          <MenuLateralMovil />
          {children}
        </div>
      </div>
    </div>
  )
}
