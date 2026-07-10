import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'

export function MenuUsuario() {
  const [abierto, setAbierto] = useState(false)
  const contenedorRef = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()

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
    navigate(ruta)
  }

  async function cerrarSesion() {
    setAbierto(false)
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
        <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
          <path d="M12 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10Zm0 2c-4.42 0-9 2.22-9 5v2h18v-2c0-2.78-4.58-5-9-5Z" />
        </svg>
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
