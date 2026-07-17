import { Navigate } from 'react-router-dom'
import type { ReactNode } from 'react'
import { useAuth } from '../contexts/AuthContext'
import { AppShell } from './AppShell'

export function RutaProtegida({ children }: { children: ReactNode }) {
  const { session, profile, cargando } = useAuth()

  if (cargando) return <p className="mensaje-carga">Cargando...</p>
  if (!session) return <Navigate to="/login" replace />
  // El usuario Cliente solo ve su pantalla reducida, no el panel normal.
  if (profile?.rol === 'cliente') return <Navigate to="/mis-presupuestos" replace />

  return <AppShell>{children}</AppShell>
}
