import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from './AuthContext'

export interface UsuarioListado {
  id: string
  nombre: string
  email: string
  rol: string
}

// Qué está mirando el administrador: lo suyo (por defecto), el conjunto de
// todas las cuentas, o una cuenta concreta.
export const VISTA_PROPIA = 'propio'
export const VISTA_TODOS = 'todos'
export type Vista = typeof VISTA_PROPIA | typeof VISTA_TODOS | string

interface SuplantacionValue {
  vista: Vista
  // Usuario concreto que se está mirando, o null en "lo mío" y "todos".
  usuarioVisto: UsuarioListado | null
  // Id por el que filtran las pantallas. null solo en "todos los usuarios",
  // que es la única vista sin filtro.
  filtroUsuarioId: string | null
  usuarios: UsuarioListado[]
  esAdmin: boolean
  cambiarVista: (v: Vista) => void
}

const CLAVE = 'pdrtrack.suplantacion'

const SuplantacionContext = createContext<SuplantacionValue>({
  vista: VISTA_PROPIA,
  usuarioVisto: null,
  filtroUsuarioId: null,
  usuarios: [],
  esAdmin: false,
  cambiarVista: () => {},
})

// Modo soporte del administrador: elige una cuenta y la app le enseña los datos
// de esa cuenta en todas las pantallas.
//
// No hay cambio de sesión: el administrador sigue siendo él (las políticas RLS
// ya le dan acceso a todo con es_admin()), y lo que hace el selector es filtrar
// por el dueño de los datos. Así queda registrado quién edita de verdad y no
// hace falta ningún token de otro usuario.
//
// Por defecto ve LO SUYO, no el conjunto: la cuenta de admin se usa también
// para hacer pruebas, y arrancar viendo los datos de todo el mundo mezclados
// convierte esa pantalla en algo inservible. El conjunto completo es una opción
// explícita del selector.
export function SuplantacionProvider({ children }: { children: ReactNode }) {
  const { session, profile } = useAuth()
  const esAdmin = profile?.rol === 'admin'
  const miId = session?.user.id ?? null

  const [usuarios, setUsuarios] = useState<UsuarioListado[]>([])
  const [vista, setVista] = useState<Vista>(VISTA_PROPIA)

  useEffect(() => {
    if (!esAdmin) {
      setUsuarios([])
      setVista(VISTA_PROPIA)
      return
    }
    supabase.rpc('listar_usuarios').then(({ data }) => {
      const lista = (data ?? []) as UsuarioListado[]
      setUsuarios(lista)
      // Se recupera la vista anterior. Si era una cuenta que ya no existe, se
      // vuelve a lo propio en vez de dejar un filtro que no da resultados.
      const guardado = localStorage.getItem(CLAVE)
      if (!guardado) return
      if (guardado === VISTA_TODOS || guardado === VISTA_PROPIA) setVista(guardado)
      else setVista(lista.some((u) => u.id === guardado) ? guardado : VISTA_PROPIA)
    })
  }, [esAdmin])

  const cambiarVista = useCallback((v: Vista) => {
    setVista(v)
    if (v === VISTA_PROPIA) localStorage.removeItem(CLAVE)
    else localStorage.setItem(CLAVE, v)
  }, [])

  // Un usuario que no es admin siempre ve lo suyo, y de eso ya se encarga RLS:
  // filtrar además por creado_por le escondería las fichas compartidas con él
  // (las de su empresa, las que le han asignado como técnico o como perito).
  const filtroUsuarioId = !esAdmin
    ? null
    : vista === VISTA_TODOS
      ? null
      : vista === VISTA_PROPIA
        ? miId
        : vista

  return (
    <SuplantacionContext.Provider
      value={{
        vista,
        usuarioVisto: usuarios.find((u) => u.id === vista) ?? null,
        filtroUsuarioId,
        usuarios,
        esAdmin,
        cambiarVista,
      }}
    >
      {children}
    </SuplantacionContext.Provider>
  )
}

export function useSuplantacion() {
  return useContext(SuplantacionContext)
}
