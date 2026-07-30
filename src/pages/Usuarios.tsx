import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../contexts/AuthContext'
import { EnlaceVolver } from '../components/EnlaceVolver'
import { Modal } from '../components/Modal'
import { Desplegable } from '../components/Desplegable'

interface UsuarioListado {
  id: string
  nombre: string
  email: string
  rol: string
}

interface BloqueoIp {
  ip: string
  motivo: string
  hasta: string
  veces: number
}

const ROLES = ['tecnico', 'empresa', 'perito', 'cliente', 'taller', 'comercial'] as const

const ETIQUETA_ROL: Record<string, string> = {
  tecnico: 'Técnico',
  empresa: 'Empresa',
  perito: 'Perito',
  cliente: 'Cliente',
  taller: 'Taller',
  comercial: 'Comercial',
  admin: 'Administrador',
}

// Alta de cuentas por un administrador (el registro público está cerrado). El
// rol lo fija el servidor (Edge Function crear-usuario); esta pantalla solo
// muestra la contraseña temporal una vez y da acceso a desbloquear IPs que el
// sistema haya bloqueado por abuso.
export function Usuarios() {
  const { profile } = useAuth()

  const [usuarios, setUsuarios] = useState<UsuarioListado[]>([])
  const [bloqueos, setBloqueos] = useState<BloqueoIp[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [modalAbierto, setModalAbierto] = useState(false)
  const [email, setEmail] = useState('')
  const [nombre, setNombre] = useState('')
  const [rol, setRol] = useState<(typeof ROLES)[number]>('tecnico')
  const [guardando, setGuardando] = useState(false)
  const [errorForm, setErrorForm] = useState<string | null>(null)
  const [credenciales, setCredenciales] = useState<{ email: string; password: string } | null>(null)

  const [desbloqueando, setDesbloqueando] = useState<BloqueoIp | null>(null)
  const [procesando, setProcesando] = useState(false)

  const cargar = useCallback(async () => {
    setCargando(true)
    const [u, b] = await Promise.all([
      supabase.rpc('listar_usuarios'),
      supabase.rpc('listar_bloqueos_ip'),
    ])
    if (u.error) {
      setError('No se pudo cargar la lista de usuarios.')
    } else {
      setError(null)
    }
    setUsuarios((u.data ?? []) as UsuarioListado[])
    setBloqueos((b.data ?? []) as BloqueoIp[])
    setCargando(false)
  }, [])

  useEffect(() => {
    cargar()
  }, [cargar])

  // Puerta ademas de la ruta: la pantalla no existe para quien no es admin.
  // Los hooks van todos antes de este return para no romper su orden entre
  // renders (misma norma que en Login.tsx).
  if (profile?.rol !== 'admin') return <Navigate to="/" replace />

  function abrirAlta() {
    setEmail('')
    setNombre('')
    setRol('tecnico')
    setErrorForm(null)
    setCredenciales(null)
    setModalAbierto(true)
  }

  async function crear(emailAlta: string, nombreAlta: string, rolAlta: string) {
    // fetch directo, no functions.invoke: invoke consume el cuerpo y en un
    // error (403, 429) no deja leer el motivo real.
    const {
      data: { session },
    } = await supabase.auth.getSession()
    const resp = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/crear-usuario`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session?.access_token ?? ''}`,
      },
      body: JSON.stringify({ email: emailAlta, nombre: nombreAlta || undefined, rol: rolAlta }),
    })
    let cuerpo: { estado?: string; email?: string; password_temporal?: string; error?: string } = {}
    try {
      cuerpo = await resp.json()
    } catch {
      // Sin cuerpo JSON (arranque en frío de la función).
    }
    if (!resp.ok || cuerpo.error) throw new Error(cuerpo.error ?? 'No se pudo crear la cuenta.')
    return cuerpo as { email: string; password_temporal: string }
  }

  async function crearUsuario(e: FormEvent) {
    e.preventDefault()
    setErrorForm(null)
    setGuardando(true)
    try {
      const resultado = await crear(email.trim(), nombre.trim(), rol)
      setCredenciales({ email: resultado.email, password: resultado.password_temporal })
      await cargar()
    } catch (err) {
      setErrorForm(err instanceof Error ? err.message : 'No se pudo crear la cuenta. Inténtalo de nuevo.')
    } finally {
      setGuardando(false)
    }
  }

  async function desbloquear(ip: string) {
    setProcesando(true)
    await supabase.rpc('desbloquear_ip', { p_ip: ip })
    setProcesando(false)
    setDesbloqueando(null)
    await cargar()
  }

  return (
    <div className="pantalla">
      <header className="cabecera-pagina">
        <EnlaceVolver a="/" />
        <h1>Usuarios</h1>
        <button type="button" className="boton-cta" onClick={abrirAlta}>
          Crear usuario
        </button>
      </header>

      {error && <p className="mensaje-error">{error}</p>}

      {cargando ? (
        <p className="mensaje-carga">Cargando...</p>
      ) : usuarios.length === 0 ? (
        <p className="nota-campo">Todavía no hay usuarios dados de alta.</p>
      ) : (
        <ul className="lista-entidades">
          {usuarios.map((u) => (
            <li key={u.id} className="tarjeta fila-entidad">
              <div className="fila-entidad-info">
                <strong>{u.nombre}</strong>
                <span className="nota-campo">{u.email}</span>
                <span className="nota-campo">{ETIQUETA_ROL[u.rol] ?? u.rol}</span>
              </div>
            </li>
          ))}
        </ul>
      )}

      <section>
        <h2>IPs bloqueadas</h2>
        {bloqueos.length === 0 ? (
          <p className="nota-campo">No hay ninguna IP bloqueada.</p>
        ) : (
          <ul className="lista-entidades">
            {bloqueos.map((b) => (
              <li key={b.ip} className="tarjeta fila-entidad">
                <div className="fila-entidad-info">
                  <strong>{b.ip}</strong>
                  <span className="nota-campo">{b.motivo}</span>
                  <span className="nota-campo">
                    Bloqueada hasta {new Date(b.hasta).toLocaleString('es-ES')} · {b.veces}{' '}
                    {b.veces === 1 ? 'vez' : 'veces'}
                  </span>
                </div>
                <div className="acciones-lista">
                  <button
                    type="button"
                    className="boton-secundario boton-pequeno"
                    onClick={() => setDesbloqueando(b)}
                  >
                    Desbloquear
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {modalAbierto && (
        <Modal titulo="Crear usuario" onCerrar={() => setModalAbierto(false)}>
          {credenciales ? (
            <div className="formulario-ficha">
              <p className="mensaje-info">
                Cuenta creada. Pásale estas credenciales; deberá cambiar la contraseña en su primer
                acceso.
              </p>
              <p>
                <strong>Email:</strong> {credenciales.email}
              </p>
              <p>
                <strong>Contraseña temporal:</strong> {credenciales.password}
              </p>
              <div className="acciones-lista">
                <button type="button" onClick={() => setModalAbierto(false)}>
                  Hecho
                </button>
              </div>
            </div>
          ) : (
            <form className="formulario-ficha" onSubmit={crearUsuario}>
              <label>
                Email
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  autoFocus
                />
              </label>
              <label>
                Nombre (opcional)
                <input value={nombre} onChange={(e) => setNombre(e.target.value)} />
              </label>
              <label>
                Rol
                <Desplegable
                  valor={rol}
                  onCambiar={(v) => setRol(v as (typeof ROLES)[number])}
                  opciones={ROLES.map((r) => ({ valor: r, etiqueta: ETIQUETA_ROL[r] }))}
                  buscable={false}
                />
              </label>
              <p className="nota-campo">
                Se crea la cuenta con una contraseña temporal que verás aquí una sola vez.
              </p>

              {errorForm && <p className="mensaje-error">{errorForm}</p>}

              <div className="acciones-lista">
                <button type="submit" disabled={guardando}>
                  {guardando ? 'Creando...' : 'Crear'}
                </button>
                <button
                  type="button"
                  className="boton-secundario"
                  onClick={() => setModalAbierto(false)}
                >
                  Cancelar
                </button>
              </div>
            </form>
          )}
        </Modal>
      )}

      {desbloqueando && (
        <Modal titulo="Desbloquear IP" onCerrar={() => setDesbloqueando(null)}>
          <div className="formulario-ficha">
            <p>
              Se desbloquea <strong>{desbloqueando.ip}</strong>. Vuelve a poder llamar a los
              endpoints protegidos; se bloqueó por <strong>{desbloqueando.motivo}</strong>.
            </p>
            <div className="acciones-lista">
              <button
                type="button"
                className="boton-peligro"
                disabled={procesando}
                onClick={() => desbloquear(desbloqueando.ip)}
              >
                {procesando ? 'Desbloqueando...' : 'Sí, desbloquear'}
              </button>
              <button
                type="button"
                className="boton-secundario"
                onClick={() => setDesbloqueando(null)}
              >
                Cancelar
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
