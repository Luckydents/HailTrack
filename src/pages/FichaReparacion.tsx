import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { useLocation, useNavigate, useParams, Link } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { precioAFacturarDe, formatearEuros } from '../lib/calculo'
import { subirArchivo, extensionDe, borrarArchivo } from '../lib/storage'
import { capitalizarPalabras } from '../lib/texto'
import { aInputDate, deInputDate, hoyInputDate } from '../lib/fechas'
import {
  reparacionVacia,
  type ReparacionFormulario,
  type Entidad,
  type Presupuesto,
  type CategoriaAdjunto,
} from '../lib/tipos'
import { useAuth } from '../contexts/AuthContext'
import { CampoFoto } from '../components/CampoFoto'
import { CampoFotoLateral } from '../components/CampoFotoLateral'
import { CampoFotoLateralPendiente } from '../components/CampoFotoLateralPendiente'
import { GaleriaAdjuntos } from '../components/GaleriaAdjuntos'
import { AdjuntosPendientes, type AdjuntoPendiente } from '../components/AdjuntosPendientes'
import { CamposDatosVehiculo } from '../components/CamposDatosVehiculo'
import { ListaPresupuestos } from '../components/ListaPresupuestos'
import { BuscadorPresupuestos } from '../components/BuscadorPresupuestos'
import { Modal } from '../components/Modal'

export function FichaReparacion() {
  const { id } = useParams()
  const esNuevo = !id
  const navigate = useNavigate()
  const location = useLocation()
  const seccionPresupuesto = useRef<HTMLFieldSetElement>(null)
  const { profile } = useAuth()
  const esEmpresa = profile?.rol === 'empresa'

  const [cocheId] = useState(() => id ?? crypto.randomUUID())
  const [datos, setDatos] = useState<ReparacionFormulario>(reparacionVacia())
  const [cargando, setCargando] = useState(!esNuevo)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [adjuntosPendientes, setAdjuntosPendientes] = useState<AdjuntoPendiente[]>([])
  const [porcentajeManual, setPorcentajeManual] = useState(false)
  const [eliminando, setEliminando] = useState(false)
  const [confirmandoEliminar, setConfirmandoEliminar] = useState(false)
  const [clienteEntidad, setClienteEntidad] = useState<Entidad | null>(null)
  const [presupuestosVinculados, setPresupuestosVinculados] = useState<Presupuesto[]>([])
  const [archivoLateralIzq, setArchivoLateralIzq] = useState<File | null>(null)
  const [archivoLateralDer, setArchivoLateralDer] = useState<File | null>(null)

  // Antes de guardar la ficha por primera vez, cocheId todavía no existe como
  // fila real en la tabla — no se puede insertar en "adjuntos" (su FK
  // apuntaría a nada). Se guardan en memoria y se suben de verdad justo
  // después de crear la reparación (mismo patrón que ya usaban los adjuntos
  // generales de "Observaciones y adjuntos").
  function agregarPendiente(setter: typeof setAdjuntosPendientes, archivo: File, descripcion: string) {
    const previewUrl = URL.createObjectURL(archivo)
    setter((prev) => [...prev, { id: crypto.randomUUID(), archivo, descripcion, previewUrl }])
  }

  function eliminarPendiente(setter: typeof setAdjuntosPendientes, id: string) {
    setter((prev) => {
      const objetivo = prev.find((a) => a.id === id)
      if (objetivo) URL.revokeObjectURL(objetivo.previewUrl)
      return prev.filter((a) => a.id !== id)
    })
  }

  useEffect(() => {
    if (esNuevo) return

    supabase
      .from('reparaciones')
      .select('*')
      .eq('id', id)
      .single()
      .then(({ data, error }) => {
        if (error) {
          setError('No se pudo cargar la ficha de reparación.')
        } else if (data) {
          setDatos(data)
        }
        setCargando(false)
      })
  }, [id, esNuevo])

  function actualizar<K extends keyof ReparacionFormulario>(campo: K, valor: ReparacionFormulario[K]) {
    setDatos((prev) => ({ ...prev, [campo]: valor }))
  }

  useEffect(() => {
    if (!datos.cliente_id) {
      setClienteEntidad(null)
      return
    }
    supabase
      .from('clientes')
      .select('*')
      .eq('id', datos.cliente_id)
      .single()
      .then(({ data }) => setClienteEntidad(data ?? null))
  }, [datos.cliente_id])

  const cargarPresupuestos = useCallback(async () => {
    if (esNuevo) return
    const { data } = await supabase
      .from('presupuestos')
      .select('*')
      .eq('coche_id', cocheId)
      .order('created_at', { ascending: false })
    setPresupuestosVinculados((data ?? []) as Presupuesto[])
  }, [cocheId, esNuevo])

  useEffect(() => {
    cargarPresupuestos()
  }, [cargarPresupuestos])

  // Al vincular un presupuesto se navega a la ficha de su vehículo, y la ficha
  // aterrizaría arriba del todo. Se devuelve al usuario a la sección donde
  // estaba trabajando, ya con el presupuesto cargado.
  const irAPresupuesto = Boolean((location.state as { verPresupuesto?: boolean } | null)?.verPresupuesto)

  useEffect(() => {
    if (!irAPresupuesto || cargando || !seccionPresupuesto.current) return
    seccionPresupuesto.current.scrollIntoView({ block: 'center', behavior: 'auto' })
    navigate(location.pathname, { replace: true, state: null })
  }, [irAPresupuesto, cargando, navigate, location.pathname])

  function marcarEnviado(marcado: boolean) {
    if (marcado && !datos.facturado) {
      setError('Debe estar facturado primero')
      return
    }
    setError(null)
    setDatos((prev) => ({
      ...prev,
      enviado: marcado,
      fecha_enviado: marcado && !prev.fecha_enviado ? deInputDate(hoyInputDate()) : prev.fecha_enviado,
    }))
  }

  function marcarPagado(marcado: boolean) {
    if (marcado && !datos.facturado) {
      setError('Debe estar facturado primero')
      return
    }
    setError(null)
    setDatos((prev) => ({
      ...prev,
      pagado: marcado,
      fecha_pagado: marcado && !prev.fecha_pagado ? deInputDate(hoyInputDate()) : prev.fecha_pagado,
    }))
  }

  async function handleEliminar() {
    if (esNuevo) return

    setEliminando(true)

    // El presupuesto y la reparación son la misma fila de "reparaciones" (crear
    // la ficha solo pone es_reparacion_activa = true). Borrar la fila arrastraría
    // el presupuesto y todas sus fotos. Cuando hay presupuesto, eliminar la
    // reparación solo revierte el vehículo a su estado anterior: presupuesto.
    if (presupuestoVinculado) {
      const { error: errorRevertir } = await supabase
        .from('reparaciones')
        .update({ es_reparacion_activa: false })
        .eq('id', cocheId)

      setEliminando(false)
      setConfirmandoEliminar(false)

      if (errorRevertir) {
        setError('No se pudo eliminar la ficha: ' + errorRevertir.message)
        return
      }

      navigate('/')
      return
    }

    const { data: adjuntos } = await supabase
      .from('adjuntos')
      .select('archivo_url')
      .eq('coche_id', cocheId)

    const rutasStorage = [
      ...(adjuntos ?? []).map((a) => a.archivo_url),
      datos.foto_frontal_url,
      datos.foto_trasera_url,
      datos.foto_bastidor_url,
      datos.presupuesto_url,
    ].filter((r): r is string => !!r)

    await Promise.all(rutasStorage.map((ruta) => borrarArchivo(ruta)))

    const { error: errorBorrado } = await supabase.from('reparaciones').delete().eq('id', cocheId)

    if (errorBorrado) {
      setEliminando(false)
      setConfirmandoEliminar(false)
      setError('No se pudo eliminar la ficha: ' + errorBorrado.message)
      return
    }

    navigate('/')
  }

  const presupuestoVinculado = presupuestosVinculados[0] ?? null
  const precioAFacturar = precioAFacturarDe(datos, presupuestoVinculado)
  const tienePresupuesto = presupuestoVinculado != null || datos.precio_total != null
  const esReparacionActiva = datos.es_reparacion_activa
  // La empresa (catálogo o colaboradora) es siempre opcional — solo el
  // cliente es obligatorio para guardar la ficha.
  const faltaCliente = !datos.cliente_id

  async function crearFichaReparacion() {
    setGuardando(true)
    const { error: errorPromocion } = await supabase
      .from('reparaciones')
      .update({ es_reparacion_activa: true })
      .eq('id', cocheId)
    setGuardando(false)
    if (errorPromocion) {
      setError('No se pudo crear la ficha de reparación: ' + errorPromocion.message)
      return
    }
    setDatos((prev) => ({ ...prev, es_reparacion_activa: true }))
  }

  async function subirPendientes(pendientes: AdjuntoPendiente[], categoria: CategoriaAdjunto | null) {
    for (const pendiente of pendientes) {
      try {
        const subcarpeta = categoria ? `/${categoria}` : ''
        const ruta = `adjuntos/${cocheId}${subcarpeta}/${pendiente.id}.${extensionDe(pendiente.archivo.name)}`
        await subirArchivo(ruta, pendiente.archivo)
        await supabase.from('adjuntos').insert({
          id: pendiente.id,
          coche_id: cocheId,
          archivo_url: ruta,
          descripcion: pendiente.descripcion || null,
          categoria,
        })
      } catch {
        // Se ignora: la ficha ya quedó guardada: el adjunto se puede reintentar desde su ficha.
      }
    }
  }

  async function subirFotoLateral(archivo: File | null, categoria: CategoriaAdjunto) {
    if (!archivo) return
    try {
      const id = crypto.randomUUID()
      const ruta = `adjuntos/${cocheId}/${categoria}/${id}.${extensionDe(archivo.name)}`
      await subirArchivo(ruta, archivo)
      await supabase.from('adjuntos').insert({
        id,
        coche_id: cocheId,
        archivo_url: ruta,
        categoria,
      })
    } catch {
      // Se ignora: la ficha ya quedó guardada: la foto se puede reintentar desde su ficha.
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)

    if (faltaCliente) {
      setError('El cliente es obligatorio')
      return
    }

    setGuardando(true)

    const payload = {
      ...datos,
      desmontado_por: datos.desmontaje_propio ? '' : datos.desmontado_por,
    }

    const resultado = esNuevo
      ? await supabase
          .from('reparaciones')
          .insert({ id: cocheId, ...payload })
          .select('id')
          .single()
      : await supabase.from('reparaciones').update(payload).eq('id', id).select('id').single()

    if (resultado.error) {
      setGuardando(false)
      setError('No se pudo guardar: ' + resultado.error.message)
      return
    }

    if (esNuevo) {
      await subirPendientes(adjuntosPendientes, null)
      await subirFotoLateral(archivoLateralIzq, 'lateral_izquierdo')
      await subirFotoLateral(archivoLateralDer, 'lateral_derecho')
    }

    setGuardando(false)
    navigate('/')
  }

  if (cargando) return <p className="mensaje-carga">Cargando...</p>

  if (esNuevo && esEmpresa) {
    return (
      <div className="pantalla">
        <header className="cabecera-pagina">
          <Link to="/" className="enlace-volver">
            ← Volver
          </Link>
          <h1>Nueva ficha de reparación</h1>
        </header>
        <p className="mensaje-error">No tienes permiso para crear reparaciones.</p>
      </div>
    )
  }

  return (
    <div className="pantalla">
      <header className="cabecera-pagina">
        <Link to="/" className="enlace-volver">
          ← Volver
        </Link>
        <h1>{esNuevo ? 'Nueva ficha de reparación' : 'Ficha de reparación'}</h1>
        {!esNuevo && (
          <div className="acciones-lista">
            {!esReparacionActiva && !esEmpresa && (
              <button type="button" disabled={guardando} onClick={crearFichaReparacion}>
                {guardando ? 'Creando...' : 'Crear ficha de reparación'}
              </button>
            )}
            <Link to={`/reparaciones/${cocheId}/presupuesto/nuevo`} className="boton-secundario">
              + Nuevo presupuesto
            </Link>
            {!esEmpresa && (
              <button
                type="button"
                className="boton-peligro"
                disabled={eliminando}
                onClick={() => setConfirmandoEliminar(true)}
              >
                {eliminando ? 'Eliminando...' : 'Eliminar reparación'}
              </button>
            )}
          </div>
        )}
      </header>

      {confirmandoEliminar && (
        <Modal titulo="Eliminar reparación" onCerrar={() => setConfirmandoEliminar(false)}>
          {presupuestoVinculado ? (
            <p>
              El vehículo volverá a su ficha de presupuesto{' '}
              <strong>{presupuestoVinculado.num_presupuesto}</strong>. Se conservan el presupuesto,
              las fotos y los adjuntos; solo se elimina la ficha de reparación.
            </p>
          ) : (
            <p>
              ¿Eliminar esta reparación? Se borrarán también sus adjuntos. Esta acción no se puede
              deshacer.
            </p>
          )}
          <div className="acciones-lista">
            <button type="button" className="boton-peligro" disabled={eliminando} onClick={handleEliminar}>
              {eliminando ? 'Eliminando...' : 'Sí, eliminar'}
            </button>
            <button type="button" className="boton-secundario" onClick={() => setConfirmandoEliminar(false)}>
              Cancelar
            </button>
          </div>
        </Modal>
      )}

      <form className="tarjeta formulario-ficha" onSubmit={handleSubmit}>
        {!esNuevo && !esReparacionActiva && (
          <p className="nota-campo">
            Este vehículo todavía no tiene ficha de reparación — solo existe el presupuesto. Pulsa
            "Crear ficha de reparación" arriba cuando quieras empezarla.
          </p>
        )}

        <div className="precio-destacado">
          <span>Precio a facturar</span>
          <strong>{formatearEuros(precioAFacturar)}</strong>
          {!tienePresupuesto && <span className="etiqueta-pendiente">Sin presupuesto</span>}
        </div>

        <CamposDatosVehiculo
          datos={datos}
          actualizar={actualizar}
          cocheId={cocheId}
          soloLectura={esEmpresa}
          porcentajeManual={porcentajeManual}
          setPorcentajeManual={setPorcentajeManual}
          contexto={esReparacionActiva ? 'reparacion' : 'presupuesto'}
          extraFotos={
            <div className="fotos-coche">
              {esNuevo ? (
                <CampoFotoLateralPendiente
                  label="Foto lateral izquierdo"
                  archivo={archivoLateralIzq}
                  onCambiar={setArchivoLateralIzq}
                />
              ) : (
                <CampoFotoLateral
                  label="Foto lateral izquierdo"
                  cocheId={cocheId}
                  categoria="lateral_izquierdo"
                  soloLectura={esEmpresa}
                />
              )}
              {esNuevo ? (
                <CampoFotoLateralPendiente
                  label="Foto lateral derecho"
                  archivo={archivoLateralDer}
                  onCambiar={setArchivoLateralDer}
                />
              ) : (
                <CampoFotoLateral
                  label="Foto lateral derecho"
                  cocheId={cocheId}
                  categoria="lateral_derecho"
                  soloLectura={esEmpresa}
                />
              )}
            </div>
          }
        />

        <fieldset disabled={esEmpresa} ref={seccionPresupuesto}>
          <legend>Presupuesto</legend>

          {!presupuestoVinculado && <BuscadorPresupuestos />}

          {presupuestoVinculado ? (
            <ListaPresupuestos
              presupuestos={presupuestosVinculados}
              coche={datos}
              cliente={clienteEntidad}
              onCambio={cargarPresupuestos}
            />
          ) : (
            <>
              <p className="nota-campo">
                El presupuesto es opcional al crear la ficha de reparación. Puedes añadirlo o corregirlo aquí.
              </p>

              <CampoFoto
                label="Foto o PDF del presupuesto"
                ruta={datos.presupuesto_url}
                cocheId={cocheId}
                nombreArchivo="presupuesto"
                accept="image/*,application/pdf"
                soloLectura={esEmpresa}
                onSubido={(ruta) => actualizar('presupuesto_url', ruta)}
              />

              <div className="grid-campos">
                <label>
                  Nº presupuesto
                  <input
                    name="num_presupuesto"
                    value={datos.num_presupuesto ?? ''}
                    onChange={(e) => actualizar('num_presupuesto', e.target.value || null)}
                  />
                </label>
                <label>
                  Precio total (€)
                  <input
                    name="precio_total"
                    type="number"
                    step="0.01"
                    value={datos.precio_total ?? ''}
                    onChange={(e) =>
                      actualizar('precio_total', e.target.value === '' ? null : Number(e.target.value))
                    }
                  />
                </label>
                <label>
                  Precio desmontaje (€)
                  <input
                    name="precio_desmontaje"
                    type="number"
                    step="0.01"
                    value={datos.precio_desmontaje ?? ''}
                    onChange={(e) =>
                      actualizar(
                        'precio_desmontaje',
                        e.target.value === '' ? null : Number(e.target.value)
                      )
                    }
                  />
                </label>
              </div>
            </>
          )}
        </fieldset>

        {esReparacionActiva && (
          <fieldset disabled={esEmpresa}>
            <legend>Desmontaje</legend>
            <label className="etiqueta-checkbox">
              <input
                name="desmontaje_propio"
                type="checkbox"
                checked={datos.desmontaje_propio ?? true}
                onChange={(e) => actualizar('desmontaje_propio', e.target.checked)}
              />
              Desmontaje hecho por mí
            </label>

            {!datos.desmontaje_propio && (
              <label>
                Técnico de desmontaje
                <input
                  name="desmontado_por"
                  value={datos.desmontado_por ?? ''}
                  onChange={(e) => actualizar('desmontado_por', capitalizarPalabras(e.target.value))}
                />
              </label>
            )}
          </fieldset>
        )}

        <fieldset disabled={esEmpresa}>
          <legend>Observaciones y adjuntos</legend>
          <label>
            <textarea
              name="observaciones"
              rows={3}
              value={datos.observaciones ?? ''}
              onChange={(e) => actualizar('observaciones', e.target.value)}
              placeholder="Incidencias, estado previo, acuerdos verbales..."
            />
          </label>

          {esNuevo ? (
            <AdjuntosPendientes
              adjuntos={adjuntosPendientes}
              onAgregar={(archivo, descripcion) => agregarPendiente(setAdjuntosPendientes, archivo, descripcion)}
              onEliminar={(id) => eliminarPendiente(setAdjuntosPendientes, id)}
            />
          ) : (
            <GaleriaAdjuntos cocheId={cocheId} soloLectura={esEmpresa} />
          )}
        </fieldset>

        {esReparacionActiva && (
          <fieldset disabled={esEmpresa}>
            <legend>Facturación y cobro</legend>
            <div className="checks-fila">
              <label className="etiqueta-checkbox">
                <input
                  name="facturado"
                  type="checkbox"
                  checked={datos.facturado}
                  disabled={!tienePresupuesto}
                  onChange={(e) => actualizar('facturado', e.target.checked)}
                />
                Facturado
              </label>

              <label className="etiqueta-checkbox">
                <input
                  name="enviado"
                  type="checkbox"
                  checked={datos.enviado}
                  onChange={(e) => marcarEnviado(e.target.checked)}
                />
                Enviado
              </label>

              <label className="etiqueta-checkbox">
                <input
                  name="pagado"
                  type="checkbox"
                  checked={datos.pagado}
                  onChange={(e) => marcarPagado(e.target.checked)}
                />
                Pagado
              </label>
            </div>

            {!tienePresupuesto && (
              <p className="nota-campo">No se puede facturar una reparación sin presupuesto.</p>
            )}

            <div className="grid-campos">
              {datos.enviado && (
                <label>
                  Fecha de envío
                  <input
                    name="fecha_enviado"
                    type="date"
                    value={aInputDate(datos.fecha_enviado)}
                    onChange={(e) => actualizar('fecha_enviado', deInputDate(e.target.value))}
                  />
                </label>
              )}
              {datos.pagado && (
                <label>
                  Fecha de cobro
                  <input
                    name="fecha_pagado"
                    type="date"
                    value={aInputDate(datos.fecha_pagado)}
                    onChange={(e) => actualizar('fecha_pagado', deInputDate(e.target.value))}
                  />
                </label>
              )}
            </div>

            {datos.facturado && (
              <label>
                Nº factura
                <input
                  name="num_factura"
                  value={datos.num_factura ?? ''}
                  onChange={(e) => actualizar('num_factura', e.target.value)}
                />
              </label>
            )}
          </fieldset>
        )}

        {!esEmpresa && faltaCliente && (
          <p className="mensaje-error">El cliente es obligatorio</p>
        )}
        {error && <p className="mensaje-error">{error}</p>}

        {!esEmpresa && (
          <button type="submit" disabled={guardando || faltaCliente}>
            {guardando ? 'Guardando...' : 'Guardar'}
          </button>
        )}
      </form>
    </div>
  )
}
