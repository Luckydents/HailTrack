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

interface DatosColaborador {
  nombre_comercial: string | null
  nombre_fiscal: string | null
  datos_fiscales: {
    calle?: string
    codigo_postal?: string
    ciudad?: string
    provincia?: string
    pais?: string
    cif_nif?: string
  } | null
  email: string
  telefono: string | null
  persona_contacto: string | null
  comision_pct: number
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

function lineasDireccion(df: DatosColaborador['datos_fiscales']): string[] {
  if (!df) return []
  const l: string[] = []
  if (df.calle) l.push(df.calle)
  const cp = [df.codigo_postal, df.ciudad].filter(Boolean).join(' ')
  if (cp) l.push(cp)
  const pp = [df.provincia, df.pais].filter(Boolean).join(', ')
  if (pp) l.push(pp)
  return l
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

  // Modal "Datos" (ficha completa) y modal "Configuración" (permisos + clientes + modo).
  const [viendoDatos, setViendoDatos] = useState<ColaboracionConContraparte | null>(null)
  const [datosColab, setDatosColab] = useState<DatosColaborador | null>(null)
  const [configurando, setConfigurando] = useState<ColaboracionConContraparte | null>(null)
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

  async function abrirDatos(c: ColaboracionConContraparte) {
    setViendoDatos(c)
    setDatosColab(null)
    const { data } = await supabase.rpc('datos_colaborador', { p_colaborador: c.contraparte_id })
    setDatosColab((data?.[0] ?? null) as DatosColaborador | null)
  }

  async function abrirConfig(c: ColaboracionConContraparte) {
    setConfigurando(c)
    setClientesAsig([])
    const { data } = await supabase.rpc('clientes_asignables', { p_colaborador: c.contraparte_id })
    setClientesAsig((data ?? []) as ClienteAsignable[])
  }

  async function cambiarPermisoEditar(puede: boolean) {
    if (!configurando) return
    setProcesandoId(configurando.id)
    await supabase.rpc('colaboracion_permitir_editar_presupuestos', {
      p_colaboracion_id: configurando.id,
      p_puede: puede,
    })
    setConfigurando((prev) => (prev ? { ...prev, puede_editar_presupuestos: puede } : prev))
    setProcesandoId(null)
    await cargar()
  }

  async function cambiarPermisoCrear(puede: boolean) {
    if (!configurando) return
    setProcesandoId(configurando.id)
    await supabase.rpc('colaboracion_permitir_crear_presupuestos', {
      p_colaboracion_id: configurando.id,
      p_puede: puede,
    })
    setConfigurando((prev) => (prev ? { ...prev, puede_crear_presupuestos: puede } : prev))
    setProcesandoId(null)
    await cargar()
  }

  async function cambiarModoAsignacion(modo: string) {
    if (!configurando) return
    setProcesandoId(configurando.id)
    await supabase.rpc('colaboracion_set_modo_asignacion', {
      p_colaboracion_id: configurando.id,
      p_modo: modo,
    })
    setConfigurando((prev) =>
      prev ? { ...prev, modo_asignacion: modo as 'manual' | 'libre' } : prev
    )
    setProcesandoId(null)
    await cargar()
  }

  // Reparto de comisión pactado con este colaborador. Se guarda al salir del
  // campo (no en cada tecla) para no lanzar una RPC por pulsación.
  async function guardarReparto(reparto: {
    tecnico: number
    empresa: number
    taller: number
  }) {
    if (!configurando) return
    setProcesandoId(configurando.id)
    await supabase.rpc('colaboracion_set_reparto_comision', {
      p_colaboracion_id: configurando.id,
      p_tecnico: reparto.tecnico,
      p_empresa: reparto.empresa,
      p_taller: reparto.taller,
    })
    setProcesandoId(null)
    await cargar()
  }

  function cambiarReparto(campo: 'tecnico' | 'empresa' | 'taller', valor: number) {
    setConfigurando((prev) =>
      prev ? { ...prev, [`comision_${campo}_pct`]: valor } : prev
    )
  }

  async function toggleCliente(clienteId: string, asignar: boolean) {
    if (!configurando) return
    if (asignar) {
      await supabase
        .from('cliente_colaborador')
        .insert({ cliente_id: clienteId, colaborador_id: configurando.contraparte_id })
    } else {
      await supabase
        .from('cliente_colaborador')
        .delete()
        .eq('cliente_id', clienteId)
        .eq('colaborador_id', configurando.contraparte_id)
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

  // ¿Puedo configurar permisos de este colaborador? Solo si soy quien invitó
  // (lado empresa) a un técnico, y la colaboración está confirmada.
  function puedoConfigurar(c: ColaboracionConContraparte): boolean {
    return c.estado === 'confirmada' && !c.soy_invitado && c.contraparte_rol === 'tecnico'
  }

  return (
    <section className="panel-colaboraciones">
      <div className="cabecera-seccion">
        <h2>{titulo}</h2>
        {esEmpresa && !formularioAbierto && (
          <button type="button" className="boton-cta" onClick={() => setFormularioAbierto(true)}>
            Nueva colaboración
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
                      <strong>{c.contraparte_nombre_personal || tituloContraparte(c)}</strong>
                      {c.contraparte_nombre_comercial && (
                        <span className="nota-campo">{c.contraparte_nombre_comercial}</span>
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
                      <>
                        {c.estado === 'confirmada' && (
                          <button
                            type="button"
                            className="boton-secundario boton-pequeno"
                            onClick={() => abrirDatos(c)}
                          >
                            Datos
                          </button>
                        )}
                        {puedoConfigurar(c) && (
                          <button
                            type="button"
                            className="boton-secundario boton-pequeno"
                            title="Configuración"
                            aria-label="Configuración"
                            onClick={() => abrirConfig(c)}
                          >
                            ⚙️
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

      {viendoDatos && (
        <Modal titulo={tituloContraparte(viendoDatos)} onCerrar={() => setViendoDatos(null)}>
          {!datosColab ? (
            <p className="mensaje-carga">Cargando...</p>
          ) : (
            <div className="ficha-colaborador">
              {datosColab.nombre_comercial && (
                <p>
                  <strong>{datosColab.nombre_comercial}</strong>
                </p>
              )}
              {datosColab.nombre_fiscal && (
                <p className="nota-campo">{datosColab.nombre_fiscal}</p>
              )}
              {datosColab.datos_fiscales?.cif_nif && (
                <p className="nota-campo">CIF/NIF: {datosColab.datos_fiscales.cif_nif}</p>
              )}
              {lineasDireccion(datosColab.datos_fiscales).map((l, i) => (
                <p key={i} className="nota-campo">
                  {l}
                </p>
              ))}
              {datosColab.persona_contacto && (
                <p className="nota-campo">Contacto: {datosColab.persona_contacto}</p>
              )}
              <p className="nota-campo">{datosColab.email}</p>
              {datosColab.telefono && <p className="nota-campo">Tel: {datosColab.telefono}</p>}
              <p className="nota-campo">Comisión: {datosColab.comision_pct}%</p>
            </div>
          )}
          <div className="acciones-lista">
            <button type="button" onClick={() => setViendoDatos(null)}>
              Cerrar
            </button>
          </div>
        </Modal>
      )}

      {configurando && (
        <Modal
          titulo={`Configuración · ${tituloContraparte(configurando)}`}
          onCerrar={() => setConfigurando(null)}
        >
          <fieldset>
            <legend>Permisos</legend>
            <label className="etiqueta-checkbox">
              <input
                type="checkbox"
                checked={configurando.puede_crear_presupuestos}
                disabled={procesandoId === configurando.id}
                onChange={(e) => cambiarPermisoCrear(e.target.checked)}
              />
              Puede crear/enviar presupuestos para mí
            </label>
            <label className="etiqueta-checkbox">
              <input
                type="checkbox"
                checked={configurando.puede_editar_presupuestos}
                disabled={procesandoId === configurando.id}
                onChange={(e) => cambiarPermisoEditar(e.target.checked)}
              />
              Puede editar mis presupuestos asignados
            </label>
          </fieldset>

          <fieldset className="reparto-comision">
            <legend>Reparto de comisión (%)</legend>
            <p className="nota-campo">
              Lo pactado con este colaborador. Se usa por defecto en sus presupuestos, salvo que el
              cliente tenga su propio reparto.
            </p>
            <div className="grid-campos">
              <label className={rolContraparte === 'tecnico' ? 'campo-destacado' : undefined}>
                Técnico
                <input
                  type="number"
                  step="1"
                  min={0}
                  max={100}
                  disabled={procesandoId === configurando.id}
                  value={configurando.comision_tecnico_pct ?? 0}
                  onChange={(e) => cambiarReparto('tecnico', Number(e.target.value))}
                  onFocus={(e) => e.target.select()}
                  onBlur={() =>
                    guardarReparto({
                      tecnico: configurando.comision_tecnico_pct ?? 0,
                      empresa: configurando.comision_empresa_pct ?? 0,
                      taller: configurando.comision_taller_pct ?? 0,
                    })
                  }
                />
              </label>
              <label className={rolContraparte === 'empresa' ? 'campo-destacado' : undefined}>
                Empresa
                <input
                  type="number"
                  step="1"
                  min={0}
                  max={100}
                  disabled={procesandoId === configurando.id}
                  value={configurando.comision_empresa_pct ?? 0}
                  onChange={(e) => cambiarReparto('empresa', Number(e.target.value))}
                  onFocus={(e) => e.target.select()}
                  onBlur={() =>
                    guardarReparto({
                      tecnico: configurando.comision_tecnico_pct ?? 0,
                      empresa: configurando.comision_empresa_pct ?? 0,
                      taller: configurando.comision_taller_pct ?? 0,
                    })
                  }
                />
              </label>
              <label>
                Taller (cliente)
                <input
                  type="number"
                  step="1"
                  min={0}
                  max={100}
                  disabled={procesandoId === configurando.id}
                  value={configurando.comision_taller_pct ?? 0}
                  onChange={(e) => cambiarReparto('taller', Number(e.target.value))}
                  onFocus={(e) => e.target.select()}
                  onBlur={() =>
                    guardarReparto({
                      tecnico: configurando.comision_tecnico_pct ?? 0,
                      empresa: configurando.comision_empresa_pct ?? 0,
                      taller: configurando.comision_taller_pct ?? 0,
                    })
                  }
                />
              </label>
            </div>
            {(configurando.comision_tecnico_pct ?? 0) +
              (configurando.comision_empresa_pct ?? 0) +
              (configurando.comision_taller_pct ?? 0) !==
              100 && (
              <p className="mensaje-alerta">
                Los tres porcentajes deben sumar 100 % (ahora suman{' '}
                {(configurando.comision_tecnico_pct ?? 0) +
                  (configurando.comision_empresa_pct ?? 0) +
                  (configurando.comision_taller_pct ?? 0)}{' '}
                %).
              </p>
            )}
          </fieldset>

          <fieldset>
            <legend>Asignación de presupuestos</legend>
            <Desplegable
              valor={configurando.modo_asignacion}
              onCambiar={cambiarModoAsignacion}
              opciones={[
                { valor: 'manual', etiqueta: 'Manual (yo se los asigno)' },
                { valor: 'libre', etiqueta: 'Libre (se autoasigna)' },
              ]}
            />
          </fieldset>

          <fieldset>
            <legend>Clientes asignados</legend>
            <p className="nota-campo">
              Los que marques podrá verlos y buscar sus presupuestos. Sin ninguno, no verá ninguno.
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
          </fieldset>

          <div className="acciones-lista">
            <button type="button" onClick={() => setConfigurando(null)}>
              Hecho
            </button>
          </div>
        </Modal>
      )}
    </section>
  )
}
