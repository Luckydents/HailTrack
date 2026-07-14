import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useParams, Link } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../contexts/AuthContext'
import { borrarArchivo } from '../lib/storage'
import { formatearEuros } from '../lib/calculo'
import { exportarPresupuestoPdf, previsualizarPresupuestoPdf } from '../lib/exportarPresupuestoPdf'
import { CamposDatosVehiculo } from '../components/CamposDatosVehiculo'
import { CampoFotoLateral } from '../components/CampoFotoLateral'
import { SelectorColaboradora } from '../components/SelectorColaboradora'
import { EditarPresupuestoModal } from '../components/EditarPresupuestoModal'
import { PdfPreviewModal } from '../components/PdfPreviewModal'
import { GaleriaAdjuntos } from '../components/GaleriaAdjuntos'
import { Modal } from '../components/Modal'
import { reparacionVacia, type ReparacionFormulario, type Entidad, type Presupuesto, type PresupuestoLinea } from '../lib/tipos'

export function FichaPresupuesto() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { profile } = useAuth()
  const esEmpresa = profile?.rol === 'empresa'

  const [presupuesto, setPresupuesto] = useState<Presupuesto | null>(null)
  const [lineas, setLineas] = useState<PresupuestoLinea[]>([])
  const [datos, setDatos] = useState<ReparacionFormulario>(reparacionVacia())
  const [clienteEntidad, setClienteEntidad] = useState<Entidad | null>(null)
  const [porcentajeManual, setPorcentajeManual] = useState(false)
  const [observaciones, setObservaciones] = useState('')

  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)

  const [editarAbierto, setEditarAbierto] = useState(false)
  const [pdfUrl, setPdfUrl] = useState<string | null>(null)
  const [exportando, setExportando] = useState(false)
  const [creandoReparacion, setCreandoReparacion] = useState(false)
  const [confirmandoEliminar, setConfirmandoEliminar] = useState(false)
  const [eliminando, setEliminando] = useState(false)

  const cargar = useCallback(async () => {
    setCargando(true)
    const { data, error } = await supabase
      .from('presupuestos')
      .select('*, reparaciones(*)')
      .eq('id', id)
      .single()

    if (error || !data) {
      setError('No se pudo cargar el presupuesto.')
      setCargando(false)
      return
    }

    const { reparaciones: coche, ...pres } = data as Presupuesto & {
      reparaciones: ReparacionFormulario & { id: string }
    }
    setPresupuesto(pres as Presupuesto)
    setObservaciones(pres.observaciones ?? '')
    setDatos(coche)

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
      .then(({ data }) => setClienteEntidad(data ?? null))
  }, [datos.cliente_id])

  function actualizar<K extends keyof ReparacionFormulario>(campo: K, valor: ReparacionFormulario[K]) {
    setDatos((prev) => ({ ...prev, [campo]: valor }))
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!presupuesto) return
    setError(null)
    setGuardando(true)

    const { error: errorCoche } = await supabase
      .from('reparaciones')
      .update(datos)
      .eq('id', presupuesto.coche_id)

    const { error: errorPresupuesto } = await supabase
      .from('presupuestos')
      .update({
        empresa_colaboradora_id: presupuesto.empresa_colaboradora_id,
        observaciones: observaciones || null,
      })
      .eq('id', presupuesto.id)

    setGuardando(false)

    if (errorCoche || errorPresupuesto) {
      setError('No se pudo guardar: ' + (errorCoche?.message ?? errorPresupuesto?.message))
      return
    }
  }

  async function handleExportarPdf() {
    if (!presupuesto) return
    setExportando(true)
    await exportarPresupuestoPdf(presupuesto, lineas, datos, clienteEntidad, profile, false)
    setExportando(false)
  }

  async function handlePrevisualizar() {
    if (!presupuesto) return
    setExportando(true)
    const url = await previsualizarPresupuestoPdf(presupuesto, lineas, datos, clienteEntidad, profile, false)
    setExportando(false)
    setPdfUrl(url)
  }

  function cerrarPreview() {
    if (pdfUrl) URL.revokeObjectURL(pdfUrl)
    setPdfUrl(null)
  }

  async function crearFichaReparacion() {
    if (!presupuesto) return
    setCreandoReparacion(true)
    const { error } = await supabase
      .from('reparaciones')
      .update({ es_reparacion_activa: true })
      .eq('id', presupuesto.coche_id)
    setCreandoReparacion(false)
    if (error) {
      setError('No se pudo crear la ficha de reparación: ' + error.message)
      return
    }
    navigate(`/reparaciones/${presupuesto.coche_id}`)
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

    // Las fotos del vehículo solo se borran si la fila del vehículo también va a
    // desaparecer. Si la reparación sigue activa, son suyas y se quedan.
    if (!datos.es_reparacion_activa) {
      const { data: adjuntosCoche } = await supabase
        .from('adjuntos')
        .select('archivo_url')
        .eq('coche_id', presupuesto.coche_id)

      rutas.push(
        ...(adjuntosCoche ?? []).map((a) => a.archivo_url),
        datos.foto_frontal_url,
        datos.foto_trasera_url,
        datos.foto_bastidor_url,
        datos.presupuesto_url
      )
    }

    await Promise.all(
      rutas.filter((r): r is string => !!r).map((ruta) => borrarArchivo(ruta))
    )

    await supabase.from('presupuesto_lineas').delete().eq('presupuesto_id', presupuesto.id)
    await supabase.from('presupuestos').delete().eq('id', presupuesto.id)

    // El presupuesto y la reparación comparten la fila de "reparaciones". Si la
    // reparación ya está en marcha, esa fila no se toca: borrarla se llevaría la
    // ficha de reparación con sus horas, fotos y adjuntos. Solo desaparece el
    // presupuesto. Sin reparación activa, la fila no le sirve a nadie más y se
    // borra con él.
    if (datos.es_reparacion_activa) {
      setEliminando(false)
      navigate(`/reparaciones/${presupuesto.coche_id}`)
      return
    }

    await supabase.from('reparaciones').delete().eq('id', presupuesto.coche_id)
    setEliminando(false)
    navigate('/presupuestos')
  }

  if (cargando) return <p className="mensaje-carga">Cargando...</p>
  if (!presupuesto) {
    return (
      <div className="pantalla">
        <header className="cabecera-pagina">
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

  return (
    <div className="pantalla">
      <header className="cabecera-pagina">
        <Link to="/presupuestos" className="enlace-volver">
          ← Volver
        </Link>
        <h1>Ficha de presupuesto</h1>
        <div className="acciones-lista">
          {datos.es_reparacion_activa ? (
            <Link to={`/reparaciones/${presupuesto.coche_id}`} className="boton-secundario">
              Ver ficha de reparación →
            </Link>
          ) : (
            <button type="button" disabled={creandoReparacion} onClick={crearFichaReparacion}>
              {creandoReparacion ? 'Creando...' : 'Crear ficha de reparación'}
            </button>
          )}
          <button
            type="button"
            className="boton-peligro"
            disabled={eliminando}
            onClick={() => setConfirmandoEliminar(true)}
          >
            {eliminando ? 'Eliminando...' : 'Eliminar ficha de presupuesto'}
          </button>
        </div>
      </header>

      {confirmandoEliminar && (
        <Modal titulo="Eliminar ficha de presupuesto" onCerrar={() => setConfirmandoEliminar(false)}>
          {datos.es_reparacion_activa ? (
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
          cocheId={presupuesto.coche_id}
          porcentajeManual={porcentajeManual}
          setPorcentajeManual={setPorcentajeManual}
          contexto="presupuesto"
          extraDatosGenerales={
            <>
              <label className="campo-num-presupuesto">
                Nº presupuesto
                <input value={presupuesto.num_presupuesto} disabled />
              </label>
              {!esEmpresa && (
                <SelectorColaboradora
                  valor={presupuesto.empresa_colaboradora_id}
                  onCambiar={(colabId) =>
                    setPresupuesto((prev) => (prev ? { ...prev, empresa_colaboradora_id: colabId } : prev))
                  }
                />
              )}
            </>
          }
          extraFotos={
            <div className="fotos-coche">
              <CampoFotoLateral
                label="Foto lateral izquierdo"
                cocheId={presupuesto.coche_id}
                categoria="lateral_izquierdo"
              />
              <CampoFotoLateral
                label="Foto lateral derecho"
                cocheId={presupuesto.coche_id}
                categoria="lateral_derecho"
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
          {lineas.length === 0 ? (
            <p className="nota-campo">No se ha añadido ningún daño.</p>
          ) : (
            <div className="tabla-scroll">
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
                        {[l.factor_aluminum && 'ALU', l.factor_push_to_paint && 'PTP', l.factor_pegamento && 'GPR']
                          .filter(Boolean)
                          .join(' ')}
                      </td>
                      <td>{formatearEuros(l.subtotal_panel)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <p className="nota-campo">Descuento: {presupuesto.descuento_pct}%</p>
          {impuestosPct > 0 && <p className="nota-campo">Impuestos: {impuestosPct}%</p>}

          <div className="precio-destacado">
            <span>Total a facturar</span>
            <strong>{formatearEuros(totalConImpuestos)}</strong>
          </div>

          <div className="acciones-lista">
            <button type="button" className="boton-secundario" onClick={() => setEditarAbierto(true)}>
              Editar presupuesto
            </button>
            <button type="button" className="boton-secundario" disabled={exportando} onClick={handlePrevisualizar}>
              {exportando ? 'Generando...' : 'Ver presupuesto'}
            </button>
          </div>
        </fieldset>

        <fieldset>
          <legend>Observaciones y adjuntos</legend>
          <label>
            <textarea
              rows={3}
              value={observaciones}
              onChange={(e) => setObservaciones(e.target.value)}
              placeholder="Notas exclusivas de este presupuesto..."
            />
          </label>
          <GaleriaAdjuntos presupuestoId={presupuesto.id} />
        </fieldset>

        {error && <p className="mensaje-error">{error}</p>}

        <div className="acciones-lista">
          <button type="submit" disabled={guardando}>
            {guardando ? 'Guardando...' : 'Guardar'}
          </button>
          <button type="button" className="boton-secundario" disabled={exportando} onClick={handleExportarPdf}>
            {exportando ? 'Generando...' : 'Descargar PDF'}
          </button>
        </div>
      </form>

      {editarAbierto && (
        <EditarPresupuestoModal
          presupuesto={presupuesto}
          lineasIniciales={lineas}
          onCerrar={() => setEditarAbierto(false)}
          onGuardado={(actualizado) => {
            setPresupuesto(actualizado)
            setEditarAbierto(false)
            cargar()
          }}
        />
      )}

      {pdfUrl && (
        <PdfPreviewModal url={pdfUrl} onCerrar={cerrarPreview} onDescargar={handleExportarPdf} />
      )}
    </div>
  )
}
