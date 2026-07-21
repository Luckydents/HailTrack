import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabaseClient'
import { Modal } from './Modal'
import { Desplegable } from './Desplegable'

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
  const [solicitud, setSolicitud] = useState(false)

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
    setSolicitud(false)
    setEmail('')
    setNombre('')
    setModalAbierto(true)
  }

  async function anadir(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setGuardando(true)
    // Se llama a la Edge Function con fetch directo (en vez de
    // supabase.functions.invoke) porque invoke consume el cuerpo de la respuesta
    // internamente: en un error (p. ej. 409) no deja leer el motivo real. Con
    // fetch controlamos la lectura del cuerpo, así que mostramos el mensaje exacto.
    let cuerpo: {
      estado?: string
      email?: string
      password_temporal?: string
      error?: string
    } = {}
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession()
      const resp = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/invitar-perito`,
        {
          method: 'POST',
          // Sin header 'apikey': no está en Access-Control-Allow-Headers de la
          // función, y añadirlo rompería el preflight CORS. El Bearer basta.
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session?.access_token ?? ''}`,
          },
          body: JSON.stringify({ email, nombre }),
        }
      )
      try {
        cuerpo = await resp.json()
      } catch {
        // Sin cuerpo JSON (p. ej. arranque en frío de la función).
      }
      if (!resp.ok || cuerpo.error) {
        setGuardando(false)
        setError(cuerpo.error ?? 'No se pudo dar de alta el perito. Inténtalo de nuevo.')
        return
      }
    } catch {
      setGuardando(false)
      setError('No se pudo contactar con el servidor. Inténtalo de nuevo.')
      return
    }
    setGuardando(false)
    await cargar()
    if (cuerpo.estado === 'creado' && cuerpo.password_temporal) {
      // Perito nuevo: creador auto-confirmado; se muestran credenciales y se selecciona.
      setCredenciales({ email: cuerpo.email ?? email, password: cuerpo.password_temporal })
      const nuevo = (
        (await supabase.rpc('listar_peritos_disponibles', { p_colaboradora: empresaColaboradoraId }))
          .data as PeritoDisponible[] | null
      )?.find((p) => p.email === email.trim().toLowerCase())
      if (nuevo) onCambiar(nuevo.perito_usuario_id)
    } else if (cuerpo.estado === 'confirmada') {
      // Ya colaborabas con este perito: se selecciona directamente.
      const yaColabora = (
        (await supabase.rpc('listar_peritos_disponibles', { p_colaboradora: empresaColaboradoraId }))
          .data as PeritoDisponible[] | null
      )?.find((p) => p.email === email.trim().toLowerCase())
      if (yaColabora) onCambiar(yaColabora.perito_usuario_id)
      setModalAbierto(false)
    } else {
      // Perito existente (solicitado): pendiente de que el perito confirme.
      setSolicitud(true)
    }
  }

  return (
    <div className="selector-entidad">
      <label>
        <span>Perito (opcional)</span>
        <Desplegable
          valor={valor ?? ''}
          onCambiar={(v) => onCambiar(v || null)}
          placeholder="Sin perito"
          opciones={[
            { valor: '', etiqueta: 'Sin perito' },
            ...peritos.map((p) => ({ valor: p.perito_usuario_id, etiqueta: p.nombre || p.email })),
          ]}
        />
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
          ) : solicitud ? (
            <div className="formulario-ficha">
              <p className="mensaje-info">
                Solicitud enviada. El perito debe confirmar la colaboración antes de que puedas
                asignarle reparaciones.
              </p>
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
