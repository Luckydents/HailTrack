import { useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { urlFirmada } from '../lib/storage'
import { useAuth } from '../contexts/AuthContext'
import { aplicarTema, guardarTemaLocal, temaGuardado } from '../lib/tema'
import { Modal } from './Modal'
import { PerfilFormulario } from './PerfilFormulario'
import type { Tema } from '../lib/tipos'

function inicialDe(nombre: string | null | undefined, email: string | undefined): string {
  const fuente = nombre?.trim() || email
  return fuente ? fuente[0].toUpperCase() : '?'
}

// El cajón lateral de móvil remonta este componente en cada apertura, así que sin
// caché el avatar volvía a firmarse y cargar desde cero cada vez. Se guarda la
// última URL firmada (por logo_url) a nivel de módulo para mostrarla al instante.
let logoCache: { key: string | null; url: string | null } = { key: null, url: null }

export function MenuUsuario({ onAccion }: { onAccion?: () => void } = {}) {
  const [abierto, setAbierto] = useState(false)
  const [ajustesAbiertos, setAjustesAbiertos] = useState(false)
  const [confirmarSalida, setConfirmarSalida] = useState(false)
  const [logoVista, setLogoVista] = useState<string | null>(logoCache.url)
  const [tema, setTema] = useState<Tema>(() => temaGuardado() ?? 'claro')
  const contenedorRef = useRef<HTMLDivElement>(null)
  const { session, profile } = useAuth()
  const inicial = inicialDe(profile?.nombre ?? (session?.user.user_metadata?.nombre as string), session?.user.email)

  useEffect(() => {
    // Adopta el tema del servidor SOLO si el usuario no ha elegido uno localmente.
    // Si no, un perfil obsoleto (aún con el tema anterior) revertía la elección
    // recién hecha y el toggle marcaba un tema distinto al aplicado.
    if (profile?.tema && !temaGuardado()) {
      setTema(profile.tema)
      aplicarTema(profile.tema)
    }
  }, [profile?.tema])

  async function cambiarTema(nuevo: Tema) {
    setTema(nuevo)
    aplicarTema(nuevo)
    guardarTemaLocal(nuevo)
    if (session) {
      await supabase.from('profiles').update({ tema: nuevo }).eq('id', session.user.id)
    }
  }

  useEffect(() => {
    // Si el perfil aún no está disponible (p. ej. se recarga al navegar), no se
    // toca el avatar: se conserva lo cacheado en vez de parpadear a vacío.
    if (!profile) return
    let activo = true
    const key = profile.logo_url ?? null
    if (!key) {
      logoCache = { key: null, url: null }
      setLogoVista(null)
      return
    }
    // Ya cacheado para este logo: úsalo directo, sin volver a firmar ni parpadear.
    if (logoCache.key === key && logoCache.url) {
      setLogoVista(logoCache.url)
      return
    }
    // TTL largo (8h) para que no expire en una sesión; si la firma falla no se
    // blanquea el avatar (se conserva lo que hubiera).
    urlFirmada(key, 28800).then((url) => {
      if (!url) return
      logoCache = { key, url }
      if (activo) setLogoVista(url)
    })
    return () => {
      activo = false
    }
  }, [profile?.logo_url])

  useEffect(() => {
    function handleClickFuera(e: MouseEvent) {
      if (contenedorRef.current && !contenedorRef.current.contains(e.target as Node)) {
        setAbierto(false)
      }
    }
    document.addEventListener('mousedown', handleClickFuera)
    return () => document.removeEventListener('mousedown', handleClickFuera)
  }, [])

  function abrirAjustes() {
    setAbierto(false)
    // OJO: no llamar a onAccion() aquí. En móvil, onAccion cierra el cajón
    // lateral (MenuLateralMovil), que desmonta este mismo componente porque
    // solo se monta mientras el cajón está abierto — el modal de Ajustes
    // nunca llegaba a pintarse porque su propio estado desaparecía con él.
    // El modal se renderiza en un portal a document.body, así que se ve
    // perfectamente por encima aunque el cajón se quede montado detrás.
    setAjustesAbiertos(true)
  }

  function pedirConfirmacionSalida() {
    // Mismo motivo que en abrirAjustes: no se llama a onAccion() aquí, porque en
    // móvil cerraría el cajón y desmontaría este componente con su estado.
    setAbierto(false)
    setConfirmarSalida(true)
  }

  async function cerrarSesion() {
    setConfirmarSalida(false)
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
        {logoVista ? <img src={logoVista} alt="" className="logo-usuario-avatar" /> : inicial}
      </button>

      {abierto && (
        <div className="menu-usuario-desplegable" role="menu">
          <div className="menu-usuario-tema" role="menuitem">
            <span>Tema</span>
            <div className="toggle-tema">
              <button
                type="button"
                className={tema === 'claro' ? 'activo' : ''}
                onClick={() => cambiarTema('claro')}
              >
                Claro
              </button>
              <button
                type="button"
                className={tema === 'oscuro' ? 'activo' : ''}
                onClick={() => cambiarTema('oscuro')}
              >
                Oscuro
              </button>
            </div>
          </div>
          {/* La clase es obligatoria, no decorativa: un <button> sin clase cae en
              el selector global `button:not([class])`, que en :hover gana por
              especificidad y pinta el fondo de tinta dejando el texto oscuro
              sobre oscuro — el texto se volvía ilegible al pasar el ratón. */}
          <button type="button" role="menuitem" className="menu-usuario-item" onClick={abrirAjustes}>
            <svg className="icono-inline" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
            </svg>
            Ajustes
          </button>
          <button
            type="button"
            role="menuitem"
            className="menu-usuario-item"
            onClick={pedirConfirmacionSalida}
          >
            Cerrar sesión
          </button>
        </div>
      )}

      {confirmarSalida && (
        <Modal titulo="Cerrar sesión" onCerrar={() => setConfirmarSalida(false)}>
          <div className="formulario-ficha">
            <p>¿Seguro que quieres cerrar la sesión?</p>
            <div className="acciones-lista">
              <button type="button" onClick={cerrarSesion}>
                Cerrar sesión
              </button>
              <button
                type="button"
                className="boton-secundario"
                onClick={() => setConfirmarSalida(false)}
              >
                Cancelar
              </button>
            </div>
          </div>
        </Modal>
      )}

      {ajustesAbiertos && (
        <Modal titulo="Ajustes" onCerrar={() => setAjustesAbiertos(false)}>
          <PerfilFormulario />
        </Modal>
      )}
    </div>
  )
}
