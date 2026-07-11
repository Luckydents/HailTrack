import { Navigate } from 'react-router-dom'
import type { ReactNode } from 'react'
import { useAuth } from '../contexts/AuthContext'
import { AppShell } from './AppShell'

export function RutaProtegida({ children }: { children: ReactNode }) {
  const { session, cargando } = useAuth()

  if (cargando) return <p className="mensaje-carga">Cargando...</p>
  if (!session) return <Navigate to="/login" replace />

  return <AppShell>{children}</AppShell>
}
