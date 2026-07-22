import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useParams, Link } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { uuid } from '../lib/uuid'
import { useAuth } from '../contexts/AuthContext'
import { SeccionComisiones } from '../components/SeccionComisiones'
import type { Reparto } from '../lib/comisionReparto'
import { borrarArchivo } from '../lib/storage'
import { formatearEuros } from '../lib/calculo'
import { entidadDesdeSnapshot } from '../lib/snapshotPrueba'
import {
  exportarPresupuestoPdf,
  previsualizarPresupuestoPdf,
  archivoPresupuestoPdf,
  compartirArchivoPdf,
} from '../lib/exportarPresupuestoPdf'
import { separarVehiculo } from '../lib/fichaReparacion'
import { CamposDatosVehiculo } from '../components/CamposDatosVehiculo'
import { CampoFotoLateral } from '../components/CampoFotoLateral'
import { SelectorColaboradora } from '../components/SelectorColaboradora'
import { EditarPresupuestoModal } from '../components/EditarPresupuestoModal'
import { PdfPreviewModal } from '../components/PdfPreviewModal'
import { GaleriaAdjuntos } from '../components/GaleriaAdjuntos'
import { GenerarFacturaModal } from '../components/GenerarFacturaModal'
import { EtiquetaCreadoPor } from '../components/EtiquetaCreadoPor'
import { cargarNombresUsuarios } from '../lib/nombresUsuarios'
import { Modal } from '../components/Modal'
import { reparacionVacia, type ReparacionFormulario, type Entidad, type Presupuesto, type PresupuestoLinea, type Vehiculo } from '../lib/tipos'
import { EsquemaCoche } from '../components/EsquemaCoche'
import { etiquetaIntensidad, etiquetaDesmontaje } from '../lib/precioGolpes'

export function FichaPresupuesto() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { profile } = useAuth()

  const [presupuesto, setPresupuesto] = useState<Presupuesto | null>(null)
  const [lineas, setLineas] = useState<PresupuestoLinea[]>([])
  const [datos, setDatos] = useState<ReparacionFormulario>(reparacionVacia())
  const [clienteEntidad, setClienteEntidad] = useState<Entidad | null>(null)
  const [porcentajeManual, setPorcentajeManual] = useState(false)
  const [observaciones, setObservaciones] = useState('')
  const [comisiones, setComisiones] = useState<Reparto>({ tecnico: 0, empresa: 0, taller: 0 })

  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)

  const [editarAbierto, setEditarAbierto] = useState(false)
  // Pieza a abrir directamente en el editor al pulsarla en el esquema del coche.
  const [panelParaEditar, setPanelParaEditar] = useState<string | null>(null)
  const [pdfUrl, setPdfUrl] = useState<string | null>(null)
  const [pdfArchivo, setPdfArchivo] = useState<File | null>(null)
  const [exportando, setExportando] = useState(false)
  const [creandoReparacion, setCreandoReparacion] = useState(false)
  const [confirmandoEliminar, setConfirmandoEliminar] = useState(false)
  const [eliminando, setEliminando] = useState(false)
  const [facturando, setFacturando] = useState(false)
  // ¿Este vehículo tiene ya una reparación en marcha? Decide si el coche
  // sobrevive al borrar el presupuesto, y si se ofrece crear la ficha.
  const [reparacionId, setReparacionId] = useState<string | null>(null)
  // Quién hizo el presupuesto. Es información interna: sale de la ficha, no del
  // PDF que ve el cliente.
  const [nombresCreadores, setNombresCreadores] = useState<Map<string, string>>(new Map())
  // ¿Puede el usuario editar este presupuesto? (creador, admin, o técnico con
  // permiso). Un técnico sin permiso lo ve en solo lectura, sin botones de editar.
  const [puedoEditar, setPuedoEditar] = useState(false)
  const [vehiculoTieneReparaciones, setVehiculoTieneReparaciones] = useState(false)

  const cargar = useCallback(async () => {
    setCargando(true)
    const { data, error } = await supabase
      .from('presupuestos')
      .select('*, vehiculos(*)')
      .eq('id', id)
      .single()

    if (error || !data) {
      setError('No se pudo cargar el presupuesto.')
      setCargando(false)
      return
    }

    const { vehiculos: vehiculo, ...pres } = data as Presupuesto & { vehiculos: Vehiculo }
    setPresupuesto(pres as Presupuesto)
    setObservaciones(pres.observaciones ?? '')
    setComisiones({
      tecnico: pres.comision_tecnico_pct ?? 0,
      empresa: pres.comision_empresa_pct ?? 0,
      taller: pres.comision_taller_pct ?? 0,
    })

    // El formulario ve un solo objeto (vehículo + datos comerciales), aunque en
    // la base de datos vivan en dos tablas.
    setDatos({
      ...reparacionVacia(),
      // El tipo de trabajo lo fija el presupuesto al crearse (Granizo o Golpes);
      // sin esto el selector se quedaba en el default 'Granizo'.
      tipo_trabajo: pres.tipo_trabajo,
      marca: vehiculo.marca,
      modelo: vehiculo.modelo,
      color: vehiculo.color,
      matricula: vehiculo.matricula,
      bastidor: vehiculo.bastidor,
      pais: vehiculo.pais,
      foto_frontal_url: vehiculo.foto_frontal_url,
      foto_trasera_url: vehiculo.foto_trasera_url,
      foto_bastidor_url: vehiculo.foto_bastidor_url,
      cliente_id: pres.cliente_id,
      empresa_id: pres.empresa_id,
      empresa_colaboradora_id: pres.empresa_colaboradora_id,
      campana: pres.campana,
    })

    // ¿Hay una reparación que use ESTE presupuesto? No basta con que el vehículo
    // tenga alguna: si se desenlazó, este presupuesto vuelve a estar libre y hay
    // que ofrecer "Crear ficha de reparación", no "Ver ficha".
    const { data: reparacionEnlazada } = await supabase
      .from('reparaciones')
      .select('id')
      .eq('presupuesto_id', pres.id)
      .limit(1)
      .maybeSingle()
    setReparacionId(reparacionEnlazada?.id ?? null)

    const { data: puede } = await supabase.rpc('puedo_editar_presupuesto', { p_id: pres.id })
    setPuedoEditar(puede === true)

    // Para el borrado, en cambio, sí importa si al VEHÍCULO le queda algo: sus
    // fotos no se tiran si otra reparación las sigue usando.
    const { count: reparacionesDelVehiculo } = await supabase
      .from('reparaciones')
      .select('id', { count: 'exact', head: true })
      .eq('vehiculo_id', pres.vehiculo_id)
    setVehiculoTieneReparaciones((reparacionesDelVehiculo ?? 0) > 0)

    setNombresCreadores(await cargarNombresUsuarios([pres.creado_por]))

    const { data: lineasData } = await supabase
      .from('presupuesto_lineas')
      .select('*')
      .eq('presupuesto_id', id)
    setLineas((lineasData ?? []) as PresupuestoLinea[])
    setCargando(false)
  }, [id])

  useEffect(() => {
    cargar()
  }, [cargar])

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
      .then(({ data }) =>
        setClienteEntidad(data ?? entidadDesdeSnapshot(presupuesto?.cliente_snapshot ?? null))
      )
  }, [datos.cliente_id, presupuesto])

  // Pre-genera el PDF para que "Compartir" pueda abrir la hoja nativa dentro del
  // gesto (en iOS navigator.share no admite awaits largos antes de llamarse).
  useEffect(() => {
    if (!presupuesto) {
      setPdfArchivo(null)
      return
    }
    let activo = true
    archivoPresupuestoPdf(presupuesto, lineas, datos, clienteEntidad, profile, false).then((a) => {
      if (activo) setPdfArchivo(a)
    })
    return () => {
      activo = false
    }
    // datos se omite a propósito: regenerar en cada tecla al editar el vehículo
    // sería carísimo (descarga las imágenes). Basta con las líneas y el cliente.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presupuesto, lineas, clienteEntidad, profile])

  function actualizar<K extends keyof ReparacionFormulario>(campo: K, valor: ReparacionFormulario[K]) {
    setDatos((prev) => ({ ...prev, [campo]: valor }))
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!presupuesto) return
    setError(null)
    setGuardando(true)

    // Los datos del coche van al vehículo; cliente, empresa y campaña, al
    // presupuesto, que es de quien son.
    const { error: errorVehiculo } = await supabase
      .from('vehiculos')
      .update(separarVehiculo(datos))
      .eq('id', presupuesto.vehiculo_id)

    const { error: errorPresupuesto } = await supabase
      .from('presupuestos')
      .update({
        cliente_id: datos.cliente_id,
        empresa_id: datos.empresa_id,
        empresa_colaboradora_id: presupuesto.empresa_colaboradora_id,
        tecnico_colaborador_id: presupuesto.tecnico_colaborador_id,
        segundo_tecnico_id: presupuesto.segundo_tecnico_id,
        segundo_tecnico_desmontador: presupuesto.segundo_tecnico_desmontador,
        campana: datos.campana,
        observaciones: observaciones || null,
        comision_tecnico_pct: comisiones.tecnico,
        comision_empresa_pct: comisiones.empresa,
        comision_taller_pct: comisiones.taller,
      })
      .eq('id', presupuesto.id)

    setGuardando(false)

    if (errorVehiculo || errorPresupuesto) {
      setError('No se pudo guardar: ' + (errorVehiculo?.message ?? errorPresupuesto?.message))
      return
    }
  }

  async function handleExportarPdf() {
    if (!presupuesto) return
    setExportando(true)
    await exportarPresupuestoPdf(presupuesto, lineas, datos, clienteEntidad, profile, false)
    setExportando(false)
  }

  async function handleCompartir() {
    if (!presupuesto) return
    if (pdfArchivo) {
      const compartido = await compartirArchivoPdf(pdfArchivo, `Presupuesto ${presupuesto.num_presupuesto}`)
      if (compartido) return
    }
    // Sin soporte de compartir (o PDF aún sin generar): se descarga.
    await handleExportarPdf()
  }

  async function handlePrevisualizar() {
    if (!presupuesto) return
    setExportando(true)
    const [url, archivo] = await Promise.all([
      previsualizarPresupuestoPdf(presupuesto, lineas, datos, clienteEntidad, profile, false),
      archivoPresupuestoPdf(presupuesto, lineas, datos, clienteEntidad, profile, false),
    ])
    setExportando(false)
    setPdfUrl(url)
    setPdfArchivo(archivo)
  }

  function cerrarPreview() {
    if (pdfUrl) URL.revokeObjectURL(pdfUrl)
    setPdfUrl(null)
    setPdfArchivo(null)
  }

  // Ya no se "promociona" la fila del coche: se crea una reparación nueva sobre
  // el mismo vehículo, enlazada a este presupuesto y heredando lo suyo — el
  // pagador (empresa, o cliente si no la hay) y la campaña.
  async function crearFichaReparacion() {
    if (!presupuesto) return
    setCreandoReparacion(true)

    const nuevaId = uuid()
    const { error } = await supabase.from('reparaciones').insert({
      id: nuevaId,
      vehiculo_id: presupuesto.vehiculo_id,
      presupuesto_id: presupuesto.id,
      cliente_id: presupuesto.cliente_id,
      empresa_id: presupuesto.empresa_id,
      empresa_colaboradora_id: presupuesto.empresa_colaboradora_id,
      tipo_trabajo: presupuesto.tipo_trabajo,
      // Sin esto queda a NULL, y la fórmula trata el NULL como "no es propio":
      // restaría el desmontaje del total antes de aplicar el porcentaje.
      desmontaje_propio: true,
      campana: presupuesto.campana,
      porcentaje: clienteEntidad?.porcentaje ?? 50,
      // Hereda el reparto de comisión del presupuesto (editable en la ficha).
      comision_tecnico_pct: presupuesto.comision_tecnico_pct,
      comision_empresa_pct: presupuesto.comision_empresa_pct,
      comision_taller_pct: presupuesto.comision_taller_pct,
      cliente_snapshot: presupuesto.cliente_snapshot ?? null,
      empresa_colaboradora_snapshot: presupuesto.empresa_colaboradora_snapshot ?? null,
    })

    setCreandoReparacion(false)
    if (error) {
      setError('No se pudo crear la ficha de reparación: ' + error.message)
      return
    }
    navigate(`/reparaciones/${nuevaId}`)
  }

  async function handleEliminar() {
    if (!presupuesto) return
    setEliminando(true)

    // La base de datos solo guarda la ruta del fichero, no el fichero. Borrar la
    // fila deja el archivo huérfano en el bucket, invisible pero facturable, así
    // que hay que limpiarlo a mano antes.
    const { data: adjuntosPresupuesto } = await supabase
      .from('adjuntos')
      .select('archivo_url')
      .eq('presupuesto_id', presupuesto.id)

    const rutas: (string | null)[] = (adjuntosPresupuesto ?? []).map((a) => a.archivo_url)

    // El vehículo (y sus fotos) solo desaparece si este presupuesto era lo único
    // que le quedaba. OJO: presupuestos.vehiculo_id es ON DELETE CASCADE, así que
    // borrar el vehículo se llevaría por delante CUALQUIER otro presupuesto del
    // mismo coche. Por eso hay que comprobar también si quedan OTROS presupuestos,
    // no solo reparaciones (bug: borrar 1 de 3 presupuestos borraba los 3).
    const { count: otrosPresupuestos } = await supabase
      .from('presupuestos')
      .select('id', { count: 'exact', head: true })
      .eq('vehiculo_id', presupuesto.vehiculo_id)
      .neq('id', presupuesto.id)

    const vehiculoSeQueda = vehiculoTieneReparaciones || (otrosPresupuestos ?? 0) > 0

    if (!vehiculoSeQueda) {
      const { data: adjuntosVehiculo } = await supabase
        .from('adjuntos')
        .select('archivo_url')
        .eq('vehiculo_id', presupuesto.vehiculo_id)

      rutas.push(
        ...(adjuntosVehiculo ?? []).map((a) => a.archivo_url),
        datos.foto_frontal_url,
        datos.foto_trasera_url,
        datos.foto_bastidor_url
      )
    }

    await Promise.all(
      rutas.filter((r): r is string => !!r).map((ruta) => borrarArchivo(ruta))
    )

    await supabase.from('presupuesto_lineas').delete().eq('presupuesto_id', presupuesto.id)
    await supabase.from('presupuestos').delete().eq('id', presupuesto.id)

    // Borrar el presupuesto ya no puede tocar la reparación: son filas distintas
    // y presupuesto_id se pone solo a null (on delete set null). La reparación
    // se queda entera, sin presupuesto enlazado.
    //
    // El vehículo solo se borra si este presupuesto era lo único que le quedaba.
    if (!vehiculoSeQueda) {
      await supabase.from('vehiculos').delete().eq('id', presupuesto.vehiculo_id)
    }

    setEliminando(false)
    navigate('/presupuestos')
  }

  if (cargando) return <p className="mensaje-carga">Cargando...</p>
  if (!presupuesto) {
    return (
      <div className="pantalla">
        <header className="cabecera-pagina cabecera-ficha">
          <Link to="/presupuestos" className="enlace-volver">
            ← Volver
          </Link>
          <h1>Ficha de presupuesto</h1>
        </header>
        <p className="mensaje-error">{error ?? 'No se encontró el presupuesto.'}</p>
      </div>
    )
  }

  const impuestosPct = profile?.impuestos_pct ?? 0
  const importeImpuestos = presupuesto.total_facturar * (impuestosPct / 100)
  const totalConImpuestos = presupuesto.total_facturar + importeImpuestos
  const esGranizo = presupuesto.tipo_trabajo === 'Granizo'
  const descuentoPctTotal = presupuesto.descuento_pct + presupuesto.descuento_oficial_pct

  return (
    <div className="pantalla">
      <header className="cabecera-pagina cabecera-ficha">
        <Link to="/presupuestos" className="enlace-volver">
          ← Volver
        </Link>
        <h1>Ficha de presupuesto</h1>
        <EtiquetaCreadoPor
          creadoPor={presupuesto.creado_por}
          miId={profile?.id ?? null}
          nombres={nombresCreadores}
        />
        <div className="acciones-lista">
          <button type="button" className="boton-cta" onClick={() => setFacturando(true)}>
            Generar factura
          </button>
          {reparacionId != null ? (
            <Link to={`/reparaciones/${presupuesto.vehiculo_id}`} className="boton-secundario">
              Ver ficha de reparación →
            </Link>
          ) : (
            puedoEditar && (
              <button type="button" disabled={creandoReparacion} onClick={crearFichaReparacion}>
                {creandoReparacion ? 'Creando...' : 'Crear ficha de reparación'}
              </button>
            )
          )}
          {puedoEditar && (
            <button
              type="button"
              className="boton-peligro"
              disabled={eliminando}
              onClick={() => setConfirmandoEliminar(true)}
            >
              {eliminando ? 'Eliminando...' : 'Eliminar ficha de presupuesto'}
            </button>
          )}
        </div>
      </header>

      {facturando && (
        <GenerarFacturaModal
          presupuestoIds={[presupuesto.id]}
          onCerrar={() => setFacturando(false)}
        />
      )}

      {confirmandoEliminar && (
        <Modal titulo="Eliminar ficha de presupuesto" onCerrar={() => setConfirmandoEliminar(false)}>
          {reparacionId != null ? (
            <p>
              Este vehículo tiene una ficha de reparación activa, y <strong>seguirá activa</strong>:
              conserva sus datos, fotos y adjuntos. Solo se elimina el presupuesto{' '}
              <strong>{presupuesto.num_presupuesto}</strong>. Esta acción no se puede deshacer.
            </p>
          ) : (
            <p>¿Eliminar ficha y presupuesto? Esta acción no se puede deshacer.</p>
          )}
          <div className="acciones-lista">
            <button type="button" className="boton-peligro" disabled={eliminando} onClick={handleEliminar}>
              {eliminando ? 'Eliminando...' : 'Sí, eliminar'}
            </button>
            <button
              type="button"
              className="boton-secundario"
              onClick={() => setConfirmandoEliminar(false)}
            >
              Cancelar
            </button>
          </div>
        </Modal>
      )}

      <form className="tarjeta formulario-ficha" onSubmit={handleSubmit}>
        <CamposDatosVehiculo
          datos={datos}
          actualizar={actualizar}
          vehiculoId={presupuesto.vehiculo_id}
          soloLectura={!puedoEditar}
          porcentajeManual={porcentajeManual}
          setPorcentajeManual={setPorcentajeManual}
          contexto="presupuesto"
          tipoTrabajoBloqueado
          extraDatosGenerales={
            <>
              <label className="campo-num-presupuesto">
                Nº presupuesto
                <input value={presupuesto.num_presupuesto} disabled />
              </label>
              <SelectorColaboradora
                valor={presupuesto.empresa_colaboradora_id}
                onCambiar={(colabId) =>
                  setPresupuesto((prev) => (prev ? { ...prev, empresa_colaboradora_id: colabId } : prev))
                }
              />
              <SelectorColaboradora
                valor={presupuesto.tecnico_colaborador_id}
                onCambiar={(id) =>
                  setPresupuesto((prev) => (prev ? { ...prev, tecnico_colaborador_id: id } : prev))
                }
                rolFiltro="tecnico"
                etiqueta="Técnico colaborador (opcional)"
                vacio="Sin técnico colaborador"
              />
              <SelectorColaboradora
                valor={presupuesto.segundo_tecnico_id}
                onCambiar={(id) =>
                  setPresupuesto((prev) =>
                    prev
                      ? {
                          ...prev,
                          segundo_tecnico_id: id,
                          segundo_tecnico_desmontador: id ? prev.segundo_tecnico_desmontador : false,
                        }
                      : prev
                  )
                }
                rolFiltro="tecnico"
                etiqueta="Segundo técnico colaborador (opcional)"
                vacio="Sin segundo técnico"
              />
              {presupuesto.segundo_tecnico_id && (
                <label className="etiqueta-checkbox">
                  <input
                    type="checkbox"
                    checked={presupuesto.segundo_tecnico_desmontador}
                    onChange={(e) =>
                      setPresupuesto((prev) =>
                        prev ? { ...prev, segundo_tecnico_desmontador: e.target.checked } : prev
                      )
                    }
                  />
                  El segundo técnico hace de desmontador
                </label>
              )}
            </>
          }
          extraFotos={
            <div className="fotos-coche">
              <CampoFotoLateral
                label="Foto lateral izquierdo"
                vehiculoId={presupuesto.vehiculo_id}
                categoria="lateral_izquierdo"
                soloLectura={!puedoEditar}
              />
              <CampoFotoLateral
                label="Foto lateral derecho"
                vehiculoId={presupuesto.vehiculo_id}
                categoria="lateral_derecho"
                soloLectura={!puedoEditar}
              />
            </div>
          }
        />

        {clienteEntidad && (
          <fieldset>
            <legend>Datos del cliente</legend>
            <p>
              <strong>{clienteEntidad.nombre_comercial}</strong>
            </p>
            {[
              clienteEntidad.datos_fiscales?.calle,
              [clienteEntidad.datos_fiscales?.codigo_postal, clienteEntidad.datos_fiscales?.ciudad]
                .filter(Boolean)
                .join(' '),
              [clienteEntidad.datos_fiscales?.provincia, clienteEntidad.datos_fiscales?.pais]
                .filter(Boolean)
                .join(', '),
            ]
              .filter(Boolean)
              .map((linea) => (
                <p key={linea} className="nota-campo">
                  {linea}
                </p>
              ))}
            {clienteEntidad.telefono && <p className="nota-campo">Tel: {clienteEntidad.telefono}</p>}
            {clienteEntidad.email && <p className="nota-campo">{clienteEntidad.email}</p>}
            {clienteEntidad.cif_nif && <p className="nota-campo">{clienteEntidad.cif_nif}</p>}
          </fieldset>
        )}

        <fieldset>
          <legend>Presupuesto</legend>
          {presupuesto.tipo_trabajo !== 'Otros servicios' && (
            <EsquemaCoche
              lineas={lineas}
              onSeleccionarPanel={
                puedoEditar
                  ? (nombre) => {
                      setPanelParaEditar(nombre)
                      setEditarAbierto(true)
                    }
                  : undefined
              }
            />
          )}
          {lineas.length === 0 ? (
            <p className="nota-campo">No se ha añadido ningún daño.</p>
          ) : (
            <div className="tabla-scroll">
              {esGranizo ? (
                <table className="tabla-empresas">
                  <thead>
                    <tr>
                      <th>Panel</th>
                      <th>S</th>
                      <th>M</th>
                      <th>L</th>
                      <th>XL</th>
                      <th>Factor</th>
                      <th>Subtotal</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lineas.map((l) => (
                      <tr key={l.id}>
                        <td>{l.panel}</td>
                        <td>{l.golpes_s || ''}</td>
                        <td>{l.golpes_m || ''}</td>
                        <td>{l.golpes_l || ''}</td>
                        <td>{l.golpes_xl || ''}</td>
                        <td>
                          {[
                            l.factor_aluminum && 'ALU',
                            l.factor_push_to_paint && 'PTP',
                            l.factor_pegamento && 'GPR',
                            l.rsv && 'RSV',
                          ]
                            .filter(Boolean)
                            .join(' ')}
                        </td>
                        <td>{formatearEuros(l.subtotal_panel)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <table className="tabla-empresas">
                  <thead>
                    <tr>
                      <th>Pieza</th>
                      <th>Nivel</th>
                      <th>Tamaño</th>
                      <th>Intensidad</th>
                      <th>Desmontaje</th>
                      <th>Subtotal</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lineas.map((l) => (
                      <tr key={l.id}>
                        <td>{l.panel}</td>
                        <td>{l.nivel != null ? `N${l.nivel}` : ''}</td>
                        <td>{l.tamano ?? ''}</td>
                        <td>{etiquetaIntensidad(l.intensidad)}</td>
                        <td>{etiquetaDesmontaje(l.desmontaje)}</td>
                        <td>{formatearEuros(l.subtotal_panel)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {descuentoPctTotal > 0 && (
            <p className="nota-campo">Descuento: {descuentoPctTotal}%</p>
          )}
          {impuestosPct > 0 && <p className="nota-campo">Impuestos: {impuestosPct}%</p>}

          <div className="precio-destacado">
            <span>Total a facturar</span>
            <strong>{formatearEuros(totalConImpuestos)}</strong>
          </div>

          <div className="acciones-lista">
            {puedoEditar && (
              <button type="button" className="boton-secundario" onClick={() => setEditarAbierto(true)}>
                Editar presupuesto
              </button>
            )}
            <button type="button" className="boton-secundario" disabled={exportando} onClick={handlePrevisualizar}>
              {exportando ? 'Generando...' : 'Ver presupuesto'}
            </button>
            <button type="button" className="boton-secundario" onClick={handleCompartir}>
              Compartir
            </button>
          </div>
        </fieldset>

        <fieldset disabled={!puedoEditar} className="fieldset-plano">
          <SeccionComisiones
            reparto={comisiones}
            hayTecnico
            hayEmpresa
            resaltar={profile?.rol === 'tecnico' ? 'tecnico' : profile?.rol === 'empresa' ? 'empresa' : null}
            onCambiar={(parte, valor) => setComisiones((prev) => ({ ...prev, [parte]: valor }))}
          />
        </fieldset>

        <fieldset disabled={!puedoEditar}>
          <legend>Observaciones y adjuntos</legend>
          <label>
            <textarea
              rows={3}
              value={observaciones}
              onChange={(e) => setObservaciones(e.target.value)}
              placeholder="Notas exclusivas de este presupuesto..."
            />
          </label>
          <GaleriaAdjuntos presupuestoId={presupuesto.id} sinNota soloLectura={!puedoEditar} />
        </fieldset>

        {error && <p className="mensaje-error">{error}</p>}

        <div className="acciones-lista">
          {puedoEditar && (
            <button type="submit" disabled={guardando}>
              {guardando ? 'Guardando...' : 'Guardar'}
            </button>
          )}
          <button type="button" className="boton-secundario" disabled={exportando} onClick={handleExportarPdf}>
            {exportando ? 'Generando...' : 'Descargar PDF'}
          </button>
          <button type="button" className="boton-secundario" onClick={handleCompartir}>
            Compartir
          </button>
        </div>
      </form>

      {editarAbierto && (
        <EditarPresupuestoModal
          presupuesto={presupuesto}
          lineasIniciales={lineas}
          panelInicial={panelParaEditar}
          onCerrar={() => {
            setEditarAbierto(false)
            setPanelParaEditar(null)
          }}
          onGuardado={(actualizado) => {
            setPresupuesto(actualizado)
            setEditarAbierto(false)
            setPanelParaEditar(null)
            cargar()
          }}
        />
      )}

      {pdfUrl && (
        <PdfPreviewModal
          url={pdfUrl}
          archivo={pdfArchivo}
          titulo={`Presupuesto ${presupuesto.num_presupuesto}`}
          onCerrar={cerrarPreview}
          onDescargar={handleExportarPdf}
        />
      )}
    </div>
  )
}
