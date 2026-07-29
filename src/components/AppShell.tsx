import { type ReactNode } from 'react'
import { Sidebar } from './Sidebar'
import { MenuLateralMovil } from './MenuLateralMovil'
import { BarraSuplantacion } from './BarraSuplantacion'

// Sidebar fijo en escritorio (≥1024px); por debajo, el mismo contenido
// (SidebarContenido) se abre como cajón deslizante al tocar "PDRTrack"
// — los técnicos usan la app sobre todo desde el móvil en el taller.
//
// Rediseño "elegante neutro": se retira el revestimiento neón "Storm HUD"
// (body.hud + .tema-hud). Su CSS queda dormido en index.css por si se recupera.
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="app-shell">
      <Sidebar />
      <div className="app-shell-main">
        <div className="app-shell-contenido">
          <MenuLateralMovil />
          <BarraSuplantacion />
          {children}
        </div>
      </div>
    </div>
  )
}
