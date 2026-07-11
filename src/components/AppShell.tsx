import type { ReactNode } from 'react'
import { Sidebar } from './Sidebar'
import { Topbar } from './Topbar'
import { NavPrincipal } from './NavPrincipal'

// La sidebar+topbar (SISTEMA-DISEÑO-REACT-COMPLETO.md) es un layout de
// escritorio: por debajo de 1024px se ocultan por CSS y se muestra el
// NavPrincipal horizontal de siempre, sin tocar su comportamiento — los
// técnicos usan la app sobre todo desde el móvil en el taller.
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="app-shell">
      <Sidebar />
      <div className="app-shell-main">
        <Topbar />
        <div className="app-shell-contenido">
          <NavPrincipal />
          {children}
        </div>
      </div>
    </div>
  )
}
