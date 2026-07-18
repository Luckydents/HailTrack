import { Navigate } from 'react-router-dom'
import type { ReactNode } from 'react'
import { useAuth } from '../contexts/AuthContext'
import { AppShell } from './AppShell'

export function RutaProtegida({ children }: { children: ReactNode }) {
  const { session, profile, cargando } = useAuth()

  if (cargando) return <p className="mensaje-carga">Cargando...</p>
  if (!session) return <Navigate to="/login" replace />
  if (session.user.user_metadata?.must_change_password) {
    return <Navigate to="/cambiar-contrasena" replace />
  }
  // El usuario Cliente solo ve su pantalla reducida, no el panel normal.
  if (profile?.rol === 'cliente') return <Navigate to="/mis-presupuestos" replace />
  if (profile?.rol === 'perito') return <Navigate to="/mis-peritajes" replace />

  return <AppShell>{children}</AppShell>
}
