import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Desplegable } from './Desplegable'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../contexts/AuthContext'
import { Modal } from './Modal'
import type { Entidad } from '../lib/tipos'

interface ClienteUsuario {
  cliente_usuario_id: string
  nombre: string
  email: string
  telefono: string | null
  persona_contacto: string | null
}

// Sección "Clientes con usuario": lista los usuarios Cliente que colaboran con el
// técnico/empresa e invita a nuevos por email (Edge Function invitar-cliente).
export function ClientesConUsuario() {
  const { profile } = useAuth()
  const puedeInvitar = profile?.rol === 'tecnico' || profile?.rol === 'empresa' || profile?.rol === 'admin'

  const [lista, setLista] = useState<ClienteUsuario[]>([])
  const [modalAbierto, setModalAbierto] = useState(false)
  const [email, setEmail] = useState('')
  const [catalogo, setCatalogo] = useState<Entidad[]>([])
  const [catalogoClienteId, setCatalogoClienteId] = useState<string>('')
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [exito, setExito] = useState<string | null>(null)
  // Alta nueva: la función devuelve una contraseña temporal que hay que pasarle
  // al cliente a mano, porque el email de invitación es best effort.
  const [credenciales, setCredenciales] = useState<{ email: string; password: string } | null>(null)

  const cargar = useCallback(async () => {
    const { data } = await supabase.rpc('listar_clientes_usuario')
    setLista((data ?? []) as ClienteUsuario[])
  }, [])

  useEffect(() => {
    cargar()
  }, [cargar])

  function abrir() {
    setEmail('')
    setCatalogoClienteId('')
    setError(null)
    setExito(null)
    setCredenciales(null)
    setModalAbierto(true)
    supabase
      .from('clientes')
      .select('*')
      .order('nombre_comercial', { ascending: true })
      .then(({ data }) => setCatalogo((data ?? []) as Entidad[]))
  }

  async function invitar(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setExito(null)
    setEnviando(true)

    const { data, error: errorFn } = await supabase.functions.invoke('invitar-cliente', {
      body: { email: email.trim(), catalogoClienteId: catalogoClienteId || null },
    })
    setEnviando(false)

    const respuesta = data as {
      estado?: string
      email?: string
      password_temporal?: string
      error?: string
    } | null
    if (errorFn || respuesta?.error) {
      setError(respuesta?.error ?? 'No se pudo invitar. Inténtalo de nuevo.')
      return
    }
    await cargar()
    if (respuesta?.estado === 'creado' && respuesta.password_temporal) {
      setCredenciales({ email: respuesta.email ?? email.trim(), password: respuesta.password_temporal })
      return
    }
    setExito('Cliente añadido; ya tenía cuenta.')
    setEmail('')
    setCatalogoClienteId('')
  }

  if (!puedeInvitar) return null

  return (
    <section className="clientes-con-usuario">
      <div className="cabecera-seccion">
        <h2>Clientes con usuario</h2>
        <button type="button" className="boton-cta" onClick={abrir}>
          Invitar a cliente (usuario)
        </button>
      </div>

      {lista.length === 0 ? (
        <p className="nota-campo">Todavía no colaboras con ningún usuario Cliente.</p>
      ) : (
        <ul className="lista-entidades">
          {lista.map((c) => (
            <li key={c.cliente_usuario_id} className="tarjeta fila-entidad">
              <div className="fila-entidad-info">
                <strong>{c.nombre}</strong>
                {c.persona_contacto && (
                  <span className="nota-campo">Contacto: {c.persona_contacto}</span>
                )}
                <span className="nota-campo">{c.email}</span>
                {c.telefono && <span className="nota-campo">Tel: {c.telefono}</span>}
              </div>
            </li>
          ))}
        </ul>
      )}

      {modalAbierto && (
        <Modal titulo="Invitar a cliente (usuario)" onCerrar={() => setModalAbierto(false)}>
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
          <form className="formulario-ficha" onSubmit={invitar}>
            <label>
              Email del cliente
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoFocus
              />
            </label>
            <label>
              Copiar datos de un cliente del catálogo (opcional)
              <Desplegable
                valor={catalogoClienteId}
                onCambiar={setCatalogoClienteId}
                placeholder="No copiar"
                opciones={[
                  { valor: '', etiqueta: 'No copiar' },
                  ...catalogo.map((c) => ({ valor: c.id, etiqueta: c.nombre_comercial })),
                ]}
              />
            </label>
            <p className="nota-campo">
              Si ya tiene cuenta, se añade como colaborador. Si no, se le crea la cuenta y verás aquí
              una contraseña temporal para pasársela.
            </p>

            {error && <p className="mensaje-error">{error}</p>}
            {exito && <p className="nota-campo">{exito}</p>}

            <div className="acciones-lista">
              <button type="submit" disabled={enviando}>
                {enviando ? 'Invitando...' : 'Invitar'}
              </button>
              <button type="button" className="boton-secundario" onClick={() => setModalAbierto(false)}>
                Cerrar
              </button>
            </div>
          </form>
          )}
        </Modal>
      )}
    </section>
  )
}
