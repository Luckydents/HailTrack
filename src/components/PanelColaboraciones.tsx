import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabaseClient'
import { urlFirmada } from '../lib/storage'
import { useAuth } from '../contexts/AuthContext'
import { Modal } from './Modal'
import { Desplegable } from './Desplegable'
import type { ColaboracionConContraparte, EstadoColaboracion, Rol } from '../lib/tipos'

interface ClienteAsignable {
  id: string
  nombre_comercial: string
  asignado: boolean
}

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

// Sección de colaboraciones filtrada por el rol de la contraparte: se embebe en
// la pantalla de Empresas (rol empresa) y en la de Técnicos (rol tecnico).
export function PanelColaboraciones({
  rolContraparte,
  titulo,
}: {
  rolContraparte: Rol
  titulo: string
}) {
  const { profile } = useAuth()
  const esEmpresa = profile?.rol === 'empresa'
  const nombreRol = rolContraparte === 'empresa' ? 'ninguna empresa' : 'ningún técnico'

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
  const [asignando, setAsignando] = useState<ColaboracionConContraparte | null>(null)
  const [clientesAsig, setClientesAsig] = useState<ClienteAsignable[]>([])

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

    const entradas = await Promise.all(
      filas
        .filter((f) => f.contraparte_logo_url)
        .map(async (f) => [f.id, await urlFirmada(f.contraparte_logo_url)] as const)
    )
    setLogos(Object.fromEntries(entradas.filter((e): e is [string, string] => e[1] != null)))
  }, [])

  useEffect(() => {
    cargar()
  }, [cargar])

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

  async function cambiarPermisoEditar(c: ColaboracionConContraparte, puede: boolean) {
    setProcesandoId(c.id)
    await supabase.rpc('colaboracion_permitir_editar_presupuestos', {
      p_colaboracion_id: c.id,
      p_puede: puede,
    })
    setProcesandoId(null)
    await cargar()
  }

  async function cambiarPermisoCrear(c: ColaboracionConContraparte, puede: boolean) {
    setProcesandoId(c.id)
    await supabase.rpc('colaboracion_permitir_crear_presupuestos', {
      p_colaboracion_id: c.id,
      p_puede: puede,
    })
    setProcesandoId(null)
    await cargar()
  }

  async function cambiarModoAsignacion(c: ColaboracionConContraparte, modo: string) {
    setProcesandoId(c.id)
    await supabase.rpc('colaboracion_set_modo_asignacion', {
      p_colaboracion_id: c.id,
      p_modo: modo,
    })
    setProcesandoId(null)
    await cargar()
  }

  // Asignación de clientes ("talleres") a un colaborador: el colaborador solo
  // verá, al trabajar para mí, los clientes que le asigne aquí.
  async function abrirAsignarClientes(c: ColaboracionConContraparte) {
    setAsignando(c)
    setClientesAsig([])
    const { data } = await supabase.rpc('clientes_asignables', { p_colaborador: c.contraparte_id })
    setClientesAsig((data ?? []) as ClienteAsignable[])
  }

  async function toggleCliente(clienteId: string, asignar: boolean) {
    if (!asignando) return
    if (asignar) {
      await supabase
        .from('cliente_colaborador')
        .insert({ cliente_id: clienteId, colaborador_id: asignando.contraparte_id })
    } else {
      await supabase
        .from('cliente_colaborador')
        .delete()
        .eq('cliente_id', clienteId)
        .eq('colaborador_id', asignando.contraparte_id)
    }
    setClientesAsig((prev) =>
      prev.map((x) => (x.id === clienteId ? { ...x, asignado: asignar } : x))
    )
  }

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

  const filtradas = colaboraciones.filter((c) => c.contraparte_rol === rolContraparte)

  return (
    <section className="panel-colaboraciones">
      <div className="cabecera-seccion">
        <h2>{titulo}</h2>
        {esEmpresa && !formularioAbierto && (
          <button type="button" onClick={() => setFormularioAbierto(true)}>
            + Nueva colaboración
          </button>
        )}
      </div>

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
          {!cargando && filtradas.length === 0 && (
            <p className="nota-campo">Todavía no colaboras con {nombreRol}.</p>
          )}

          {filtradas.length > 0 && (
            <ul className="lista-entidades">
              {filtradas.map((c) => (
                <li key={c.id} className="tarjeta fila-entidad">
                  <div className="fila-entidad-izq">
                    {logos[c.id] && <img src={logos[c.id]} alt="" className="logo-colaborador" />}
                    <div className="fila-entidad-info">
                      <strong>{tituloContraparte(c)}</strong>
                      {c.contraparte_nombre_fiscal && (
                        <span className="nota-campo">{c.contraparte_nombre_fiscal}</span>
                      )}
                      {c.contraparte_persona_contacto && (
                        <span className="nota-campo">Contacto: {c.contraparte_persona_contacto}</span>
                      )}
                      <span className="nota-campo">{c.contraparte_email}</span>
                      {c.contraparte_telefono && (
                        <span className="nota-campo">Tel: {c.contraparte_telefono}</span>
                      )}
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
                      {c.estado === 'confirmada' &&
                        !c.soy_invitado &&
                        c.contraparte_rol === 'tecnico' && (
                          <div className="permisos-colaborador">
                            <label className="etiqueta-checkbox">
                              <input
                                type="checkbox"
                                checked={c.puede_crear_presupuestos}
                                disabled={procesandoId === c.id}
                                onChange={(e) => cambiarPermisoCrear(c, e.target.checked)}
                              />
                              Puede crear/enviar presupuestos para mí
                            </label>
                            <label className="etiqueta-checkbox">
                              <input
                                type="checkbox"
                                checked={c.puede_editar_presupuestos}
                                disabled={procesandoId === c.id}
                                onChange={(e) => cambiarPermisoEditar(c, e.target.checked)}
                              />
                              Puede editar mis presupuestos asignados
                            </label>
                            <label className="campo-modo-asignacion">
                              Asignación de presupuestos
                              <Desplegable
                                valor={c.modo_asignacion}
                                onCambiar={(v) => cambiarModoAsignacion(c, v)}
                                opciones={[
                                  { valor: 'manual', etiqueta: 'Manual (yo se los asigno)' },
                                  { valor: 'libre', etiqueta: 'Libre (se autoasigna)' },
                                ]}
                              />
                            </label>
                          </div>
                        )}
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
                      <>
                        {c.estado === 'confirmada' && (
                          <button
                            type="button"
                            className="boton-secundario boton-pequeno"
                            onClick={() => abrirAsignarClientes(c)}
                          >
                            Clientes
                          </button>
                        )}
                        <button
                          type="button"
                          className="boton-secundario boton-pequeno"
                          disabled={procesandoId === c.id}
                          onClick={() => setCancelando(c)}
                        >
                          Cancelar
                        </button>
                      </>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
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

      {asignando && (
        <Modal
          titulo={`Clientes de ${tituloContraparte(asignando)}`}
          onCerrar={() => setAsignando(null)}
        >
          <p className="nota-campo">
            Marca los clientes que <strong>{tituloContraparte(asignando)}</strong> podrá ver y usar
            al hacer presupuestos para ti. Sin ninguno marcado, no verá ninguno.
          </p>
          {clientesAsig.length === 0 ? (
            <p className="nota-campo">No tienes clientes que asignar.</p>
          ) : (
            <ul className="lista-asignar-clientes">
              {clientesAsig.map((cl) => (
                <li key={cl.id}>
                  <label className="etiqueta-checkbox">
                    <input
                      type="checkbox"
                      checked={cl.asignado}
                      onChange={(e) => toggleCliente(cl.id, e.target.checked)}
                    />
                    {cl.nombre_comercial}
                  </label>
                </li>
              ))}
            </ul>
          )}
          <div className="acciones-lista">
            <button type="button" onClick={() => setAsignando(null)}>
              Hecho
            </button>
          </div>
        </Modal>
      )}
    </section>
  )
}
