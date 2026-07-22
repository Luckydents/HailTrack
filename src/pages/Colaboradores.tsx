import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { urlFirmada } from '../lib/storage'
import { useAuth } from '../contexts/AuthContext'
import { Modal } from '../components/Modal'
import type { ColaboracionConContraparte, EstadoColaboracion } from '../lib/tipos'

const ETIQUETAS_ESTADO: Record<EstadoColaboracion, string> = {
  pendiente: 'Pendiente',
  confirmada: 'Confirmada',
  rechazada: 'Rechazada',
}

// Título en grande: nombre comercial + guión + nombre del perfil. Sin comercial,
// el mejor nombre disponible.
function tituloContraparte(c: ColaboracionConContraparte): string {
  const comercial = c.contraparte_nombre_comercial
  const personal = c.contraparte_nombre_personal
  if (comercial) return personal ? `${comercial} - ${personal}` : comercial
  return personal || c.contraparte_nombre_fiscal || c.contraparte_email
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

  const [procesandoId, setProcesandoId] = useState<string | null>(null)
  const [cancelando, setCancelando] = useState<ColaboracionConContraparte | null>(null)
  const [logos, setLogos] = useState<Record<string, string>>({})

  const cargar = useCallback(async () => {
    setCargando(true)
    const { data, error } = await supabase.rpc('listar_colaboraciones')

    if (error) {
      setError('No se pudo cargar la lista.')
      setCargando(false)
      return
    }

    const filas = (data ?? []) as ColaboracionConContraparte[]
    setColaboraciones(filas)
    setCargando(false)

    // El logo es una ruta del bucket privado: hay que pedir una URL firmada.
    const entradas = await Promise.all(
      filas
        .filter((f) => f.contraparte_logo_url)
        .map(async (f) => [f.id, await urlFirmada(f.contraparte_logo_url)] as const)
    )
    setLogos(Object.fromEntries(entradas.filter((e): e is [string, string] => e[1] != null)))
  }, [])

  async function aceptar(c: ColaboracionConContraparte) {
    setProcesandoId(c.id)
    await supabase.from('colaboraciones').update({ estado: 'confirmada' }).eq('id', c.id)
    setProcesandoId(null)
    await cargar()
  }

  async function denegar(c: ColaboracionConContraparte) {
    setProcesandoId(c.id)
    await supabase.from('colaboraciones').update({ estado: 'rechazada' }).eq('id', c.id)
    setProcesandoId(null)
    await cargar()
  }

  async function cancelar(c: ColaboracionConContraparte) {
    setProcesandoId(c.id)
    await supabase.from('colaboraciones').delete().eq('id', c.id)
    setProcesandoId(null)
    setCancelando(null)
    await cargar()
  }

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

  return (
    <div className="pantalla">
      <header className="cabecera-pagina">
        <Link to="/" className="enlace-volver">
          ← Volver
        </Link>
        <h1>Colaboraciones</h1>
      </header>

      {esEmpresa && !formularioAbierto && (
        <div className="acciones-lista">
          <button type="button" className="boton-isla" onClick={() => setFormularioAbierto(true)}>
            Nueva colaboración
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
          {!cargando && colaboraciones.length === 0 && <p>Todavía no tienes colaboraciones.</p>}

          <ul className="lista-entidades">
            {colaboraciones.map((c) => (
              <li key={c.id} className="tarjeta fila-entidad">
                <div className="fila-entidad-izq">
                  {logos[c.id] && (
                    <img src={logos[c.id]} alt="" className="logo-colaborador" />
                  )}
                  <div className="fila-entidad-info">
                    <strong>{tituloContraparte(c)}</strong>
                  {c.contraparte_nombre_fiscal && (
                    <span className="nota-campo">{c.contraparte_nombre_fiscal}</span>
                  )}
                  <span className="nota-campo">{c.contraparte_email}</span>
                  <span
                    className={
                      c.estado === 'confirmada'
                        ? 'badge badge-exito'
                        : c.estado === 'rechazada'
                          ? 'badge badge-error'
                          : 'badge badge-alerta'
                    }
                  >
                    {ETIQUETAS_ESTADO[c.estado]}
                  </span>
                  </div>
                </div>
                <div className="fila-entidad-acciones">
                  {c.estado === 'pendiente' && c.soy_invitado ? (
                    <>
                      <button
                        type="button"
                        className="boton-pequeno"
                        disabled={procesandoId === c.id}
                        onClick={() => aceptar(c)}
                      >
                        Aceptar
                      </button>
                      <button
                        type="button"
                        className="boton-secundario boton-pequeno"
                        disabled={procesandoId === c.id}
                        onClick={() => denegar(c)}
                      >
                        Denegar
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      className="boton-secundario boton-pequeno"
                      disabled={procesandoId === c.id}
                      onClick={() => setCancelando(c)}
                    >
                      Cancelar
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      {cancelando && (
        <Modal titulo="Cancelar colaboración" onCerrar={() => setCancelando(null)}>
          <p>
            ¿Seguro que quieres cancelar la colaboración con{' '}
            <strong>{tituloContraparte(cancelando)}</strong>? Esta acción no se puede deshacer.
          </p>
          <div className="acciones-lista">
            <button
              type="button"
              className="boton-peligro"
              disabled={procesandoId === cancelando.id}
              onClick={() => cancelar(cancelando)}
            >
              {procesandoId === cancelando.id ? 'Cancelando...' : 'Sí, cancelar'}
            </button>
            <button type="button" className="boton-secundario" onClick={() => setCancelando(null)}>
              No
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}
