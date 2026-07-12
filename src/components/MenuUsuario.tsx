import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../contexts/AuthContext'

function inicialDe(nombre: string | null | undefined, email: string | undefined): string {
  const fuente = nombre?.trim() || email
  return fuente ? fuente[0].toUpperCase() : '?'
}

export function MenuUsuario({ onAccion }: { onAccion?: () => void } = {}) {
  const [abierto, setAbierto] = useState(false)
  const contenedorRef = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()
  const { session, profile } = useAuth()
  const inicial = inicialDe(profile?.nombre ?? (session?.user.user_metadata?.nombre as string), session?.user.email)

  useEffect(() => {
    function handleClickFuera(e: MouseEvent) {
      if (contenedorRef.current && !contenedorRef.current.contains(e.target as Node)) {
        setAbierto(false)
      }
    }
    document.addEventListener('mousedown', handleClickFuera)
    return () => document.removeEventListener('mousedown', handleClickFuera)
  }, [])

  function ir(ruta: string) {
    setAbierto(false)
    onAccion?.()
    navigate(ruta)
  }

  async function cerrarSesion() {
    setAbierto(false)
    onAccion?.()
    await supabase.auth.signOut()
  }

  return (
    <div className="menu-usuario" ref={contenedorRef}>
      <button
        type="button"
        className="boton-icono-usuario"
        onClick={() => setAbierto((v) => !v)}
        aria-label="Menú de usuario"
        aria-expanded={abierto}
      >
        {inicial}
      </button>

      {abierto && (
        <div className="menu-usuario-desplegable" role="menu">
          <button type="button" role="menuitem" onClick={() => ir('/perfil')}>
            Mi perfil
          </button>
          <button type="button" role="menuitem" onClick={() => ir('/perfil?foco=password')}>
            Cambiar contraseña
          </button>
          <button type="button" role="menuitem" onClick={cerrarSesion}>
            Cerrar sesión
          </button>
        </div>
      )}
    </div>
  )
}
