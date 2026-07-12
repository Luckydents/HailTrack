import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabaseClient'
import type { Profile } from '../lib/tipos'
import { aplicarTema, guardarTemaLocal } from '../lib/tema'

interface AuthContextValue {
  session: Session | null
  profile: Profile | null
  cargando: boolean
}

const AuthContext = createContext<AuthContextValue>({ session: null, profile: null, cargando: true })

async function cargarPerfil(userId: string): Promise<Profile | null> {
  const { data } = await supabase.from('profiles').select('*').eq('id', userId).single()
  return data
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [cargando, setCargando] = useState(true)

  useEffect(() => {
    let activo = true

    async function inicializar(sesionActual: Session | null) {
      setSession(sesionActual)
      const perfil = sesionActual ? await cargarPerfil(sesionActual.user.id) : null
      if (activo) {
        setProfile(perfil)
        setCargando(false)
        if (perfil?.tema) {
          aplicarTema(perfil.tema)
          guardarTemaLocal(perfil.tema)
        }
      }
    }

    supabase.auth.getSession().then(({ data }) => inicializar(data.session))

    const { data: listener } = supabase.auth.onAuthStateChange((_evento, nuevaSession) => {
      inicializar(nuevaSession)
    })

    return () => {
      activo = false
      listener.subscription.unsubscribe()
    }
  }, [])

  return <AuthContext.Provider value={{ session, profile, cargando }}>{children}</AuthContext.Provider>
}

export function useAuth() {
  return useContext(AuthContext)
}
