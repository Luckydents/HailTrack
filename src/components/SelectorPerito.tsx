import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabaseClient'
import { Modal } from './Modal'

interface PeritoDisponible {
  perito_usuario_id: string
  nombre: string | null
  email: string
}

interface Props {
  valor: string | null
  onCambiar: (id: string | null) => void
  empresaColaboradoraId: string | null
}

export function SelectorPerito({ valor, onCambiar, empresaColaboradoraId }: Props) {
  const [peritos, setPeritos] = useState<PeritoDisponible[]>([])
  const [modalAbierto, setModalAbierto] = useState(false)
  const [email, setEmail] = useState('')
  const [nombre, setNombre] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [credenciales, setCredenciales] = useState<{ email: string; password: string } | null>(null)

  const cargar = useCallback(async () => {
    const { data, error } = await supabase.rpc('listar_peritos_disponibles', {
      p_colaboradora: empresaColaboradoraId,
    })
    if (error) console.error('No se pudieron cargar los peritos', error)
    setPeritos((data ?? []) as PeritoDisponible[])
  }, [empresaColaboradoraId])

  useEffect(() => {
    cargar()
  }, [cargar])

  function abrirModal() {
    setError(null)
    setCredenciales(null)
    setEmail('')
    setNombre('')
    setModalAbierto(true)
  }

  async function anadir(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setGuardando(true)
    const { data, error: err } = await supabase.functions.invoke('invitar-perito', {
      body: { email, nombre },
    })
    setGuardando(false)
    if (err || (data && (data as { error?: string }).error)) {
      let mensaje = (data as { error?: string })?.error ?? null
      // En respuestas no-2xx, supabase-js deja data en null y pone la Response en
      // err.context; el motivo real (p. ej. "Ese email ya pertenece a otro tipo de
      // usuario.") vive en su cuerpo JSON, así que lo leemos de ahí.
      const contexto = (err as { context?: Response } | null)?.context
      if (!mensaje && contexto && typeof contexto.json === 'function') {
        try {
          mensaje = ((await contexto.json()) as { error?: string })?.error ?? null
        } catch {
          // El cuerpo no era JSON (p. ej. la función arrancó en frío): se ignora.
        }
      }
      setError(mensaje ?? 'No se pudo dar de alta el perito. Inténtalo de nuevo.')
      return
    }
    await cargar()
    const resp = (data ?? {}) as { estado?: string; email?: string; password_temporal?: string }
    if (resp.estado === 'creado' && resp.password_temporal) {
      // Mostrar credenciales; el técnico se las pasa al perito.
      setCredenciales({ email: resp.email ?? email, password: resp.password_temporal })
    } else {
      setModalAbierto(false)
    }
    // Seleccionar el perito recién añadido (por email).
    const nuevo = (
      (await supabase.rpc('listar_peritos_disponibles', { p_colaboradora: empresaColaboradoraId }))
        .data as PeritoDisponible[] | null
    )?.find((p) => p.email === email.trim().toLowerCase())
    if (nuevo) onCambiar(nuevo.perito_usuario_id)
  }

  return (
    <div className="selector-entidad">
      <label>
        <span>Perito (opcional)</span>
        <select value={valor ?? ''} onChange={(e) => onCambiar(e.target.value || null)}>
          <option value="">Sin perito</option>
          {peritos.map((p) => (
            <option key={p.perito_usuario_id} value={p.perito_usuario_id}>
              {p.nombre || p.email}
            </option>
          ))}
        </select>
      </label>
      <button type="button" className="boton-enlace" onClick={abrirModal} aria-label="Añadir perito">
        +
      </button>

      {modalAbierto && (
        <Modal titulo="Añadir perito" onCerrar={() => setModalAbierto(false)}>
          {credenciales ? (
            <div className="formulario-ficha">
              <p className="mensaje-info">
                Perito creado. Pásale estas credenciales; deberá cambiar la contraseña en su
                primer acceso.
              </p>
              <p><strong>Email:</strong> {credenciales.email}</p>
              <p><strong>Contraseña temporal:</strong> {credenciales.password}</p>
              <div className="acciones-lista">
                <button type="button" onClick={() => setModalAbierto(false)}>Hecho</button>
              </div>
            </div>
          ) : (
            <form className="formulario-ficha" onSubmit={anadir}>
              <label>
                Email
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
              </label>
              <label>
                Nombre (opcional)
                <input type="text" value={nombre} onChange={(e) => setNombre(e.target.value)} />
              </label>
              {error && <p className="mensaje-error">{error}</p>}
              <div className="acciones-lista">
                <button type="submit" disabled={guardando}>
                  {guardando ? 'Añadiendo...' : 'Añadir'}
                </button>
                <button type="button" className="boton-secundario" onClick={() => setModalAbierto(false)}>
                  Cancelar
                </button>
              </div>
            </form>
          )}
        </Modal>
      )}
    </div>
  )
}
