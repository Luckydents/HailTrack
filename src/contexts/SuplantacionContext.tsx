import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from './AuthContext'

export interface UsuarioListado {
  id: string
  nombre: string
  email: string
  rol: string
}

interface SuplantacionValue {
  // Usuario cuyos datos se están mirando. null = el administrador ve lo suyo.
  usuarioVisto: UsuarioListado | null
  // Id por el que filtrar las listas, o null si no hay suplantación activa.
  filtroUsuarioId: string | null
  usuarios: UsuarioListado[]
  esAdmin: boolean
  suplantar: (u: UsuarioListado | null) => void
}

const CLAVE = 'pdrtrack.suplantacion'

const SuplantacionContext = createContext<SuplantacionValue>({
  usuarioVisto: null,
  filtroUsuarioId: null,
  usuarios: [],
  esAdmin: false,
  suplantar: () => {},
})

// Modo soporte del administrador: elige una cuenta y la app le enseña los datos
// de esa cuenta en todas las pantallas.
//
// No hay cambio de sesión: el administrador sigue siendo él (las políticas RLS
// ya le dan acceso a todo con es_admin()), y lo que hace el selector es filtrar
// por el dueño de los datos. Así queda registrado quién edita de verdad y no
// hace falta ningún token de otro usuario.
export function SuplantacionProvider({ children }: { children: ReactNode }) {
  const { profile } = useAuth()
  const esAdmin = profile?.rol === 'admin'

  const [usuarios, setUsuarios] = useState<UsuarioListado[]>([])
  const [usuarioVisto, setUsuarioVisto] = useState<UsuarioListado | null>(null)

  useEffect(() => {
    if (!esAdmin) {
      setUsuarios([])
      setUsuarioVisto(null)
      return
    }
    supabase.rpc('listar_usuarios').then(({ data }) => {
      const lista = (data ?? []) as UsuarioListado[]
      setUsuarios(lista)
      // Se recupera la selección anterior por id: el nombre puede haber cambiado
      // y guardar el objeto entero dejaría datos obsoletos en el navegador.
      const guardado = localStorage.getItem(CLAVE)
      if (guardado) setUsuarioVisto(lista.find((u) => u.id === guardado) ?? null)
    })
  }, [esAdmin])

  const suplantar = useCallback((u: UsuarioListado | null) => {
    setUsuarioVisto(u)
    if (u) localStorage.setItem(CLAVE, u.id)
    else localStorage.removeItem(CLAVE)
  }, [])

  return (
    <SuplantacionContext.Provider
      value={{
        usuarioVisto,
        filtroUsuarioId: esAdmin ? (usuarioVisto?.id ?? null) : null,
        usuarios,
        esAdmin,
        suplantar,
      }}
    >
      {children}
    </SuplantacionContext.Provider>
  )
}

export function useSuplantacion() {
  return useContext(SuplantacionContext)
}
