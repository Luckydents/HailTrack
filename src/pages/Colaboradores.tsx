import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../contexts/AuthContext'
import type { ColaboracionConContraparte, EstadoColaboracion } from '../lib/tipos'

const ETIQUETAS_ESTADO: Record<EstadoColaboracion, string> = {
  pendiente: 'Pendiente',
  confirmada: 'Confirmada',
  rechazada: 'Rechazada',
}

export function Colaboradores() {
  const { profile } = useAuth()
  const esEmpresa = profile?.rol === 'empresa'

  const [colaboraciones, setColaboraciones] = useState<ColaboracionConContraparte[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [formularioAbierto, setFormularioAbierto] = useState(false)
  const [email, setEmail] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [errorForm, setErrorForm] = useState<string | null>(null)

  const cargar = useCallback(async () => {
    setCargando(true)
    const { data, error } = await supabase.rpc('listar_colaboraciones')

    if (error) setError('No se pudo cargar la lista.')
    else {
      const filas = (data ?? []) as ColaboracionConContraparte[]
      setColaboraciones(filas.filter((c) => c.estado !== 'rechazada'))
    }
    setCargando(false)
  }, [])

  useEffect(() => {
    cargar()
  }, [cargar])

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setErrorForm(null)
    setGuardando(true)

    const { error } = await supabase.rpc('solicitar_colaboracion', { tecnico_email: email })

    setGuardando(false)

    if (error) {
      setErrorForm(error.message)
      return
    }

    setFormularioAbierto(false)
    setEmail('')
    await cargar()
  }

  if (!esEmpresa) {
    return (
      <div className="pantalla">
        <header className="cabecera-pagina">
          <Link to="/" className="enlace-volver">
            ← Volver
          </Link>
          <h1>Colaboradores</h1>
        </header>
        <p className="mensaje-error">No tienes permiso para ver esta pantalla.</p>
      </div>
    )
  }

  return (
    <div className="pantalla">
      <header className="cabecera-pagina">
        <Link to="/" className="enlace-volver">
          ← Volver
        </Link>
        <h1>Colaboradores</h1>
      </header>

      {!formularioAbierto && (
        <div className="acciones-lista">
          <button type="button" onClick={() => setFormularioAbierto(true)}>
            + Nuevo colaborador
          </button>
        </div>
      )}

      {error && <p className="mensaje-error">{error}</p>}

      {formularioAbierto && (
        <form className="tarjeta formulario-ficha" onSubmit={handleSubmit}>
          <fieldset>
            <legend>Solicitar colaboración</legend>
            <label>
              Email del técnico o empresa
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoFocus
              />
            </label>
          </fieldset>
          {errorForm && <p className="mensaje-error">{errorForm}</p>}
          <div className="acciones-lista">
            <button type="submit" disabled={guardando}>
              {guardando ? 'Enviando...' : 'Enviar solicitud'}
            </button>
            <button
              type="button"
              className="boton-secundario"
              onClick={() => setFormularioAbierto(false)}
            >
              Cancelar
            </button>
          </div>
        </form>
      )}

      {!formularioAbierto && (
        <>
          {cargando && <p className="mensaje-carga">Cargando...</p>}
          {!cargando && colaboraciones.length === 0 && <p>Todavía no tienes colaboradores.</p>}

          <ul className="lista-entidades">
            {colaboraciones.map((c) => (
              <li key={c.id} className="tarjeta fila-entidad">
                <div className="fila-entidad-info">
                  <strong>{c.contraparte_nombre_cuenta || c.contraparte_email}</strong>
                  {c.contraparte_nombre_comercial && (
                    <span className="nota-campo">Nombre comercial: {c.contraparte_nombre_comercial}</span>
                  )}
                  <span className="nota-campo">{c.contraparte_email}</span>
                  <span className={c.estado === 'confirmada' ? 'badge badge-exito' : 'badge badge-alerta'}>
                    {ETIQUETAS_ESTADO[c.estado]}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
