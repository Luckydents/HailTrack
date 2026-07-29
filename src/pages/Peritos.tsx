import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../contexts/AuthContext'
import { EnlaceVolver } from '../components/EnlaceVolver'
import { Modal } from '../components/Modal'

interface PeritoFila {
  id: string
  perito_usuario_id: string
  nombre: string
  email: string
  estado: 'pendiente' | 'confirmada' | 'rechazada'
  created_at: string
}

const ETIQUETA_ESTADO: Record<PeritoFila['estado'], string> = {
  pendiente: 'Pendiente de que lo confirme',
  confirmada: 'Confirmada',
  rechazada: 'Rechazada',
}

// Gestión de peritos: los que ha dado de alta este usuario. El alta crea la
// cuenta con contraseña temporal (Edge Function invitar-perito) y la muestra
// aquí mismo, porque el email de invitación es best effort.
export function Peritos() {
  const { profile } = useAuth()
  const puedeGestionar =
    profile?.rol === 'tecnico' || profile?.rol === 'empresa' || profile?.rol === 'admin'

  const [lista, setLista] = useState<PeritoFila[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [modalAbierto, setModalAbierto] = useState(false)
  const [email, setEmail] = useState('')
  const [nombre, setNombre] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [errorForm, setErrorForm] = useState<string | null>(null)
  const [credenciales, setCredenciales] = useState<{ email: string; password: string } | null>(null)
  const [solicitado, setSolicitado] = useState(false)

  const [quitando, setQuitando] = useState<PeritoFila | null>(null)
  const [procesando, setProcesando] = useState(false)

  const cargar = useCallback(async () => {
    setCargando(true)
    const { data, error: errorRpc } = await supabase.rpc('listar_mis_peritos')
    if (errorRpc) {
      setError('No se pudo cargar la lista de peritos.')
      setCargando(false)
      return
    }
    setError(null)
    setLista((data ?? []) as PeritoFila[])
    setCargando(false)
  }, [])

  useEffect(() => {
    cargar()
  }, [cargar])

  function abrirAlta() {
    setEmail('')
    setNombre('')
    setErrorForm(null)
    setCredenciales(null)
    setSolicitado(false)
    setModalAbierto(true)
  }

  async function darDeAlta(e: FormEvent) {
    e.preventDefault()
    setErrorForm(null)
    setGuardando(true)

    // fetch directo en vez de functions.invoke: invoke consume el cuerpo de la
    // respuesta, así que en un error (409, 429) no deja leer el motivo real.
    let cuerpo: { estado?: string; email?: string; password_temporal?: string; error?: string } = {}
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession()
      const resp = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/invitar-perito`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session?.access_token ?? ''}`,
        },
        body: JSON.stringify({ email: email.trim(), nombre: nombre.trim() || undefined }),
      })
      try {
        cuerpo = await resp.json()
      } catch {
        // Sin cuerpo JSON (arranque en frío de la función).
      }
      if (!resp.ok || cuerpo.error) {
        setGuardando(false)
        setErrorForm(cuerpo.error ?? 'No se pudo dar de alta el perito. Inténtalo de nuevo.')
        return
      }
    } catch {
      setGuardando(false)
      setErrorForm('No se pudo contactar con el servidor. Inténtalo de nuevo.')
      return
    }

    setGuardando(false)
    await cargar()
    if (cuerpo.estado === 'creado' && cuerpo.password_temporal) {
      setCredenciales({ email: cuerpo.email ?? email.trim(), password: cuerpo.password_temporal })
    } else if (cuerpo.estado === 'confirmada') {
      setModalAbierto(false)
    } else {
      // Perito que ya existía: queda pendiente de que acepte la colaboración.
      setSolicitado(true)
    }
  }

  async function quitar(fila: PeritoFila) {
    setProcesando(true)
    await supabase.from('colaboraciones_perito').delete().eq('id', fila.id)
    setProcesando(false)
    setQuitando(null)
    await cargar()
  }

  return (
    <div className="pantalla">
      <header className="cabecera-pagina">
        <EnlaceVolver a="/" />
        <h1>Peritos</h1>
        {puedeGestionar && (
          <button type="button" className="boton-cta" onClick={abrirAlta}>
            Dar de alta perito
          </button>
        )}
      </header>

      {error && <p className="mensaje-error">{error}</p>}

      {cargando ? (
        <p className="mensaje-carga">Cargando...</p>
      ) : lista.length === 0 ? (
        <p className="nota-campo">
          Todavía no has dado de alta ningún perito. Los peritos ven las reparaciones que les
          asignas y marcan su estado de peritaje.
        </p>
      ) : (
        <ul className="lista-entidades">
          {lista.map((p) => (
            <li key={p.id} className="tarjeta fila-entidad">
              <div className="fila-entidad-info">
                <strong>{p.nombre}</strong>
                <span className="nota-campo">{p.email}</span>
                <span className="nota-campo">{ETIQUETA_ESTADO[p.estado]}</span>
              </div>
              {puedeGestionar && (
                <div className="acciones-lista">
                  <button
                    type="button"
                    className="boton-peligro boton-pequeno"
                    onClick={() => setQuitando(p)}
                  >
                    Quitar
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {modalAbierto && (
        <Modal titulo="Dar de alta perito" onCerrar={() => setModalAbierto(false)}>
          {credenciales ? (
            <div className="formulario-ficha">
              <p className="mensaje-info">
                Perito creado. Pásale estas credenciales; deberá cambiar la contraseña en su primer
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
          ) : solicitado ? (
            <div className="formulario-ficha">
              <p className="mensaje-info">
                Solicitud enviada. El perito debe confirmar la colaboración antes de que puedas
                asignarle reparaciones.
              </p>
              <div className="acciones-lista">
                <button type="button" onClick={() => setModalAbierto(false)}>
                  Hecho
                </button>
              </div>
            </div>
          ) : (
            <form className="formulario-ficha" onSubmit={darDeAlta}>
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
              <p className="nota-campo">
                Si el email ya es de un perito, se le envía una solicitud de colaboración. Si no,
                se le crea la cuenta y verás aquí una contraseña temporal para pasársela.
              </p>

              {errorForm && <p className="mensaje-error">{errorForm}</p>}

              <div className="acciones-lista">
                <button type="submit" disabled={guardando}>
                  {guardando ? 'Dando de alta...' : 'Dar de alta'}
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

      {quitando && (
        <Modal titulo="Quitar perito" onCerrar={() => setQuitando(null)}>
          <div className="formulario-ficha">
            <p>
              Se quita a <strong>{quitando.nombre}</strong> de tus peritos. Deja de ver las
              reparaciones que le asignaste; su cuenta no se borra.
            </p>
            <div className="acciones-lista">
              <button
                type="button"
                className="boton-peligro"
                disabled={procesando}
                onClick={() => quitar(quitando)}
              >
                {procesando ? 'Quitando...' : 'Sí, quitar'}
              </button>
              <button type="button" className="boton-secundario" onClick={() => setQuitando(null)}>
                Cancelar
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
