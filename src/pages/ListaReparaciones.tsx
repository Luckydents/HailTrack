import { useEffect, useMemo, useState, type MouseEvent } from 'react'
import { Desplegable } from '../components/Desplegable'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import {
  calcularTotales,
  formatearEuros,
  precioAFacturarDe,
  parteDeRol,
  conImpuestos,
  type TotalesPresupuesto,
} from '../lib/calculo'
import { exportarExcel } from '../lib/exportarExcel'
import { exportarPDF } from '../lib/exportarPdf'
import { compartirArchivosPdf } from '../lib/exportarPresupuestoPdf'
import { generarPdfsDeReparaciones, descargarArchivos } from '../lib/compartirReparaciones'
import { borrarReparacion, modoDeBorrado } from '../lib/borrarReparacion'
import { cargarNombresUsuarios } from '../lib/nombresUsuarios'
import { EtiquetaCreadoPor } from '../components/EtiquetaCreadoPor'
import { useAuth } from '../contexts/AuthContext'
import { useSuplantacion } from '../contexts/SuplantacionContext'
import { puedeVerFacturacion } from '../lib/permisos'
import { Modal } from '../components/Modal'
import { GenerarFacturaModal } from '../components/GenerarFacturaModal'
import { PdfPreviewModal } from '../components/PdfPreviewModal'
import { aplanar } from '../lib/tipos'
import type { ReparacionPlana, ReparacionConVehiculo, Entidad } from '../lib/tipos'

type AccionLote = 'facturado' | 'enviado' | 'pagado' | 'factura' | null
type OrdenColumna = 'fecha' | 'matricula' | 'coche' | 'total'

// `fecha_reparacion` es una columna `date` ("2026-07-28"): se formatea partiendo
// el texto, no con new Date(), que la interpreta en UTC y puede restar un día.
function formatearFechaCorta(iso: string | null): string {
  if (!iso) return '—'
  const [a, m, d] = iso.slice(0, 10).split('-')
  return `${d}/${m}/${a}`
}

const ETIQUETA_ORDEN: Record<OrdenColumna, string> = {
  fecha: 'Fecha de reparación',
  matricula: 'Matrícula',
  coche: 'Coche',
  total: 'Total',
}
type CategoriaTotal = 'generado' | 'facturado' | 'cobrado' | 'porCobrar' | 'sinFacturar'

const ETIQUETA_CATEGORIA_TOTAL: Record<CategoriaTotal, string> = {
  generado: 'Total generado',
  facturado: 'Total facturado',
  cobrado: 'Total cobrado',
  porCobrar: 'Total por cobrar',
  sinFacturar: 'Total sin facturar',
}

const ETIQUETA_ACCION: Record<Exclude<AccionLote, null>, string> = {
  facturado: 'marcar como facturado',
  enviado: 'marcar como enviado',
  pagado: 'marcar como pagado',
  factura: 'asignar nº de factura a',
}

export function ListaReparaciones() {
  const { profile, session } = useAuth()
  const { filtroUsuarioId } = useSuplantacion()
  const conFacturacion = puedeVerFacturacion(session?.user.email)
  const navigate = useNavigate()
  const esEmpresa = profile?.rol === 'empresa'

  const [coches, setCoches] = useState<ReparacionPlana[]>([])
  const [presupuestosPorCoche, setPresupuestosPorCoche] = useState<
    Record<string, TotalesPresupuesto>
  >({})
  const [empresas, setEmpresas] = useState<Entidad[]>([])
  const [clientes, setClientes] = useState<Entidad[]>([])
  const [nombresCreadores, setNombresCreadores] = useState<Map<string, string>>(new Map())
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [campanaSeleccionada, setCampanaSeleccionada] = useState('Todas')
  const [empresaSeleccionada, setEmpresaSeleccionada] = useState('Todas')
  const [clienteSeleccionado, setClienteSeleccionado] = useState('Todos')
  const [busqueda, setBusqueda] = useState('')
  const [soloSinPresupuesto, setSoloSinPresupuesto] = useState(false)
  const [filtroCategoria, setFiltroCategoria] = useState<CategoriaTotal | null>(null)
  // Por defecto, la más nueva arriba: es lo que se consulta casi siempre.
  const [ordenColumna, setOrdenColumna] = useState<OrdenColumna>('fecha')
  const [ordenAsc, setOrdenAsc] = useState(false)

  const [seleccionados, setSeleccionados] = useState<Set<string>>(new Set())
  const [accionPendiente, setAccionPendiente] = useState<AccionLote>(null)
  const [valorNumFactura, setValorNumFactura] = useState('')
  const [errorLote, setErrorLote] = useState<string | null>(null)
  // Presupuestos de las reparaciones seleccionadas, al abrir "Generar factura".
  const [presupuestosAFacturar, setPresupuestosAFacturar] = useState<string[] | null>(null)
  // Reparación cuyo PDF se está generando desde su tarjeta.
  const [pdfId, setPdfId] = useState<string | null>(null)
  // PDF ya generado y listo para verse en la previsualización.
  const [pdfPreview, setPdfPreview] = useState<{ url: string; archivo: File } | null>(null)
  const [procesandoLote, setProcesandoLote] = useState(false)
  const [confirmandoEliminarLote, setConfirmandoEliminarLote] = useState(false)
  const [eliminandoLote, setEliminandoLote] = useState(false)

  useEffect(() => {
    cargarCoches()
    cargarEntidades()
    // Cambiar de usuario en el modo soporte recarga la lista.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtroUsuarioId])

  async function cargarCoches() {
    setCargando(true)
    // Una fila de "reparaciones" YA ES una reparación: no hace falta filtrar por
    // ninguna bandera. Los datos del coche llegan unidos y se aplanan para que
    // la lista y los exportadores sigan viendo un solo objeto.
    // Con el modo soporte activo, el administrador ve las reparaciones de la
    // cuenta elegida en vez de las suyas (RLS ya le deja verlas todas).
    let consulta = supabase
      .from('reparaciones')
      .select('*, vehiculos(*)')
      .order('fecha_reparacion', { ascending: false })
    if (filtroUsuarioId) consulta = consulta.eq('creado_por', filtroUsuarioId)
    const { data, error } = await consulta

    if (error) {
      setError('No se pudieron cargar las reparaciones.')
      setCargando(false)
      return
    }

    const filas = ((data ?? []) as ReparacionConVehiculo[]).map(aplanar)
    setCoches(filas)

    // Nombres de quien creó las fichas ajenas, para la etiqueta "Creado por".
    cargarNombresUsuarios(filas.map((f) => f.creado_por)).then(setNombresCreadores)

    // Una reparación puede tener un presupuesto "clásico" (precio_total en su
    // propia fila, para empresas ajenas a PDRTrack) o uno estructurado y
    // enlazado. Manda el enlazado si lo hay.
    //
    // Antes se cogía "el presupuesto más reciente del coche" porque no existía
    // el enlace. Ahora se lee el que la reparación tiene enlazado de verdad.
    const idsPresupuesto = filas
      .map((c) => c.presupuesto_id)
      .filter((id): id is string => id != null)

    if (idsPresupuesto.length > 0) {
      const { data: presupuestos } = await supabase
        .from('presupuestos')
        .select('id, total_facturar, total_desmontaje')
        .in('id', idsPresupuesto)

      const porId: Record<string, TotalesPresupuesto> = {}
      for (const p of presupuestos ?? []) {
        porId[p.id] = {
          total_facturar: p.total_facturar,
          total_desmontaje: p.total_desmontaje,
        }
      }
      setPresupuestosPorCoche(porId)
    } else {
      setPresupuestosPorCoche({})
    }

    setCargando(false)
  }

  async function cargarEntidades() {
    const [respEmpresas, respClientes] = await Promise.all([
      supabase.from('empresas').select('*').order('nombre_comercial', { ascending: true }),
      supabase.from('clientes').select('*').order('nombre_comercial', { ascending: true }),
    ])
    setEmpresas(respEmpresas.data ?? [])
    setClientes(respClientes.data ?? [])
  }

  // Cada parte ve su propia comisión, igual que en la ficha de reparación.
  const parteReparto = parteDeRol(profile?.rol)
  const impuestosPct = profile?.impuestos_pct ?? 0

  // Precio CON impuestos: es la cifra que se cobra, y la que suman los totales,
  // las tarjetas y las exportaciones. Así no conviven dos cifras distintas.
  function precioEfectivo(c: ReparacionPlana): number | null {
    const enlazado = c.presupuesto_id ? (presupuestosPorCoche[c.presupuesto_id] ?? null) : null
    return conImpuestos(precioAFacturarDe(c, enlazado, parteReparto), impuestosPct)
  }

  const campanas = useMemo(
    () => Array.from(new Set(coches.map((c) => c.campana).filter(Boolean))) as string[],
    [coches]
  )

  const cochesFiltrados = useMemo(
    () =>
      coches
        .filter((c) => campanaSeleccionada === 'Todas' || c.campana === campanaSeleccionada)
        .filter((c) => empresaSeleccionada === 'Todas' || c.empresa_id === empresaSeleccionada)
        .filter((c) => clienteSeleccionado === 'Todos' || c.cliente_id === clienteSeleccionado),
    [coches, campanaSeleccionada, empresaSeleccionada, clienteSeleccionado]
  )

  const totales = useMemo(
    () => calcularTotales(cochesFiltrados, precioEfectivo),
    [cochesFiltrados, presupuestosPorCoche]
  )

  const cochesVisibles = useMemo(() => {
    const texto = busqueda.trim().toLowerCase()
    return cochesFiltrados.filter((c) => {
      if (soloSinPresupuesto && precioEfectivo(c) != null) return false

      if (filtroCategoria) {
        const precio = precioEfectivo(c)
        if (precio == null) return false
        if (filtroCategoria === 'facturado' && !c.facturado) return false
        if (filtroCategoria === 'cobrado' && !c.pagado) return false
        if (filtroCategoria === 'porCobrar' && (!c.facturado || c.pagado)) return false
        if (filtroCategoria === 'sinFacturar' && c.facturado) return false
      }

      if (!texto) return true
      return (
        (c.matricula ?? '').toLowerCase().includes(texto) ||
        (c.marca ?? '').toLowerCase().includes(texto) ||
        (c.modelo ?? '').toLowerCase().includes(texto) ||
        (c.bastidor ?? '').toLowerCase().includes(texto) ||
        (c.num_factura ?? '').toLowerCase().includes(texto) ||
        (c.num_presupuesto ?? '').toLowerCase().includes(texto)
      )
    })
  }, [cochesFiltrados, soloSinPresupuesto, filtroCategoria, busqueda, presupuestosPorCoche])

  function alternarFiltroCategoria(categoria: CategoriaTotal) {
    setFiltroCategoria((actual) => (actual === categoria ? null : categoria))
  }

  function alternarOrden(columna: OrdenColumna) {
    if (ordenColumna === columna) {
      setOrdenAsc((v) => !v)
      return
    }
    setOrdenColumna(columna)
    // La fecha empieza descendente (lo más nuevo arriba); el resto, ascendente.
    setOrdenAsc(columna !== 'fecha')
  }

  const cochesOrdenados = useMemo(() => {
    const factor = ordenAsc ? 1 : -1
    return [...cochesVisibles].sort((a, b) => {
      if (ordenColumna === 'fecha') {
        return a.fecha_reparacion.localeCompare(b.fecha_reparacion) * factor
      }
      if (ordenColumna === 'matricula') {
        return (a.matricula ?? '').localeCompare(b.matricula ?? '') * factor
      }
      if (ordenColumna === 'coche') {
        const nombreA = `${a.marca ?? ''} ${a.modelo ?? ''}`.trim()
        const nombreB = `${b.marca ?? ''} ${b.modelo ?? ''}`.trim()
        return nombreA.localeCompare(nombreB) * factor
      }
      const totalA = precioEfectivo(a) ?? -1
      const totalB = precioEfectivo(b) ?? -1
      return (totalA - totalB) * factor
    })
  }, [cochesVisibles, ordenColumna, ordenAsc, presupuestosPorCoche])

  function indicadorOrden(columna: OrdenColumna) {
    if (ordenColumna !== columna) return null
    return ordenAsc ? ' ↑' : ' ↓'
  }

  const cochesSeleccionados = useMemo(
    () => coches.filter((c) => seleccionados.has(c.id)),
    [coches, seleccionados]
  )

  const totalesSeleccionados = useMemo(
    () => calcularTotales(cochesSeleccionados, precioEfectivo),
    [cochesSeleccionados, presupuestosPorCoche]
  )

  const todosVisiblesSeleccionados =
    cochesVisibles.length > 0 && cochesVisibles.every((c) => seleccionados.has(c.id))

  function alternarTodos() {
    setSeleccionados(todosVisiblesSeleccionados ? new Set() : new Set(cochesVisibles.map((c) => c.id)))
  }

  function alternarUno(id: string) {
    setSeleccionados((prev) => {
      const siguiente = new Set(prev)
      if (siguiente.has(id)) siguiente.delete(id)
      else siguiente.add(id)
      return siguiente
    })
  }

  function iniciarAccion(accion: Exclude<AccionLote, null>) {
    setErrorLote(null)

    const sinPresupuesto = coches.filter(
      (c) => seleccionados.has(c.id) && precioEfectivo(c) == null
    )
    if (sinPresupuesto.length > 0) {
      const lista = sinPresupuesto.map((c) => c.matricula || 'sin matrícula').join(', ')
      setErrorLote(
        `No puedes ${ETIQUETA_ACCION[accion]} reparaciones sin presupuesto. Elimina estos de la selección: ${lista}`
      )
      return
    }

    if (accion === 'enviado' || accion === 'pagado') {
      const sinFacturar = coches.filter((c) => seleccionados.has(c.id) && !c.facturado)
      if (sinFacturar.length > 0) {
        const lista = sinFacturar.map((c) => c.matricula || 'sin matrícula').join(', ')
        setErrorLote(`Debe estar facturado primero. Elimina estos de la selección: ${lista}`)
        return
      }
    }

    setAccionPendiente(accion)
  }

  // Cuántas de las fichas seleccionadas tienen presupuesto enlazado: el aviso de
  // borrado lo dice explícitamente para que quede claro que ese presupuesto se
  // queda.
  const seleccionadosConPresupuesto = cochesSeleccionados.filter((c) => c.presupuesto_id).length

  // No todas se borran igual: en las compartidas (o cuando solo eres empresa
  // colaboradora) la ficha se quita de TU lista y sigue viva para la otra parte.
  // El aviso tiene que decirlo, o promete un borrado que no ocurre.
  const aOcultar = cochesSeleccionados.filter(
    (c) => modoDeBorrado(c, profile?.id ?? null) === 'oculta'
  ).length
  const aBorrar = cochesSeleccionados.length - aOcultar

  // Facturar desde el listado: se factura el PRESUPUESTO enlazado a cada
  // reparación. Las que no tengan uno no se pueden facturar aquí (no hay nada
  // que cobrar más allá del precio suelto de la ficha).
  function abrirFacturaDeSeleccion() {
    setErrorLote(null)
    const sinPresupuesto = cochesSeleccionados.filter((c) => !c.presupuesto_id)
    if (sinPresupuesto.length > 0) {
      const lista = sinPresupuesto.map((c) => c.matricula || 'sin matrícula').join(', ')
      setErrorLote(
        `Solo se pueden facturar reparaciones con presupuesto enlazado. Quita de la selección: ${lista}`
      )
      return
    }
    const ids = Array.from(
      new Set(cochesSeleccionados.map((c) => c.presupuesto_id).filter((x): x is string => !!x))
    )
    if (ids.length === 0) {
      setErrorLote('No hay presupuestos que facturar en la selección.')
      return
    }
    setPresupuestosAFacturar(ids)
  }

  // El PDF de UNA reparación: es el de su presupuesto enlazado. Se abre la
  // previsualización, que es desde donde se comparte o se descarga; antes se
  // disparaba a ciegas y no había forma de ver el PDF sin bajárselo.
  async function previsualizarPdfDeReparacion(
    e: MouseEvent<HTMLButtonElement>,
    coche: ReparacionPlana
  ) {
    e.preventDefault()
    e.stopPropagation()
    setPdfId(coche.id)
    try {
      const archivos = await generarPdfsDeReparaciones([coche], clientes, profile)
      if (archivos.length === 0) {
        setErrorLote('Esta reparación no tiene presupuesto enlazado, así que no hay PDF que ver.')
        return
      }
      const archivo = archivos[0]
      setPdfPreview({ url: URL.createObjectURL(archivo), archivo })
    } finally {
      setPdfId(null)
    }
  }

  function cerrarPreview() {
    // La blob URL se revoca a mano: si no, el PDF se queda en memoria hasta que
    // se recarga la página, y aquí se pueden abrir muchos seguidos.
    setPdfPreview((prev) => {
      if (prev) URL.revokeObjectURL(prev.url)
      return null
    })
  }

  function cancelarAccion() {
    setAccionPendiente(null)
    setValorNumFactura('')
  }

  async function finalizarLote() {
    setProcesandoLote(false)
    setAccionPendiente(null)
    setSeleccionados(new Set())
    await cargarCoches()
  }

  async function confirmarMarcar(campo: 'facturado' | 'enviado' | 'pagado') {
    setProcesandoLote(true)
    const cambios: Record<string, unknown> = { [campo]: true }
    if (campo === 'enviado') cambios.fecha_enviado = new Date().toISOString()
    if (campo === 'pagado') cambios.fecha_pagado = new Date().toISOString()
    await supabase.from('reparaciones').update(cambios).in('id', Array.from(seleccionados))
    await finalizarLote()
  }

  async function confirmarNumFactura() {
    if (!valorNumFactura.trim()) return
    setProcesandoLote(true)
    await supabase
      .from('reparaciones')
      .update({ num_factura: valorNumFactura.trim() })
      .in('id', Array.from(seleccionados))
    await finalizarLote()
  }

  // Borra cada ficha con las MISMAS reglas que el borrado desde la ficha (ver
  // lib/borrarReparacion.ts): nunca toca el presupuesto, y solo se lleva las
  // fotos del coche si ese coche se queda sin nada más.
  async function eliminarSeleccionados() {
    setEliminandoLote(true)
    setErrorLote(null)

    const fallos: string[] = []
    for (const coche of cochesSeleccionados) {
      const resultado = await borrarReparacion(coche, profile?.id ?? null)
      if (resultado.modo === 'error') {
        fallos.push(`${coche.matricula || 'sin matrícula'}: ${resultado.mensaje}`)
      }
    }

    setEliminandoLote(false)
    setConfirmandoEliminarLote(false)
    setSeleccionados(new Set())
    if (fallos.length > 0) setErrorLote('No se pudieron eliminar: ' + fallos.join('; '))
    await cargarCoches()
  }

  return (
    <div className="pantalla">
      <header className="cabecera-pagina">
        <h1>Reparaciones</h1>
      </header>

      <div className="barra-totales">
        <button
          type="button"
          className={
            'stat stat-generado' + (filtroCategoria === 'generado' ? ' activo' : '')
          }
          onClick={() => alternarFiltroCategoria('generado')}
        >
          <span>Total generado</span>
          <strong>{formatearEuros(totales.generado)}</strong>
        </button>
        <button
          type="button"
          className={
            'stat stat-facturado' + (filtroCategoria === 'facturado' ? ' activo' : '')
          }
          onClick={() => alternarFiltroCategoria('facturado')}
        >
          <span>Total facturado</span>
          <strong>{formatearEuros(totales.facturado)}</strong>
        </button>
        <button
          type="button"
          className={'stat stat-cobrado' + (filtroCategoria === 'cobrado' ? ' activo' : '')}
          onClick={() => alternarFiltroCategoria('cobrado')}
        >
          <span>Total cobrado</span>
          <strong>{formatearEuros(totales.cobrado)}</strong>
        </button>
        <button
          type="button"
          className={
            'stat stat-por-cobrar' + (filtroCategoria === 'porCobrar' ? ' activo' : '')
          }
          onClick={() => alternarFiltroCategoria('porCobrar')}
        >
          <span>Total por cobrar</span>
          <strong>{formatearEuros(totales.porCobrar)}</strong>
        </button>
        <button
          type="button"
          className={
            'stat stat-sin-facturar' + (filtroCategoria === 'sinFacturar' ? ' activo' : '')
          }
          onClick={() => alternarFiltroCategoria('sinFacturar')}
        >
          <span>Total sin facturar</span>
          <strong>{formatearEuros(totales.noFacturado)}</strong>
        </button>
      </div>

      {impuestosPct > 0 && (
        <p className="nota-campo nota-impuestos">Importes con IGI ({impuestosPct}%) incluido.</p>
      )}

      {filtroCategoria && (
        <button
          type="button"
          className="badge-filtro-total"
          onClick={() => setFiltroCategoria(null)}
        >
          Filtrado por {ETIQUETA_CATEGORIA_TOTAL[filtroCategoria]} ✕
        </button>
      )}

      <button
        type="button"
        className={
          soloSinPresupuesto ? 'contador-sin-presupuesto activo' : 'contador-sin-presupuesto'
        }
        onClick={() => setSoloSinPresupuesto((v) => !v)}
      >
        {totales.sinPresupuesto} {totales.sinPresupuesto === 1 ? 'reparación' : 'reparaciones'} sin
        presupuesto
      </button>


      <div className="filtros-lista">
        <div className="filtros-dropdowns">
          <Desplegable
            valor={campanaSeleccionada}
            onCambiar={setCampanaSeleccionada}
            opciones={[
              { valor: 'Todas', etiqueta: 'Todas las campañas' },
              ...campanas.map((c) => ({ valor: c, etiqueta: c })),
            ]}
          />
          <Desplegable
            valor={clienteSeleccionado}
            onCambiar={setClienteSeleccionado}
            opciones={[
              { valor: 'Todos', etiqueta: 'Todos los clientes' },
              ...clientes.map((c) => ({ valor: c.id, etiqueta: c.nombre_comercial })),
            ]}
          />
          <Desplegable
            valor={empresaSeleccionada}
            onCambiar={setEmpresaSeleccionada}
            opciones={[
              { valor: 'Todas', etiqueta: 'Todas las empresas' },
              ...empresas.map((e) => ({ valor: e.id, etiqueta: e.nombre_comercial })),
            ]}
          />
        </div>
        <input
          type="search"
          placeholder="Matrícula, marca, modelo, VIN, factura o presupuesto..."
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
        />
      </div>

      <div className="acciones-lista">
        <Link to="/reparaciones/nueva" className="boton boton-cta">
          Nueva ficha de reparación
        </Link>
        {seleccionados.size > 0 && (
          <>
            <button
              type="button"
              className="boton-secundario"
              onClick={() =>
                exportarExcel(cochesSeleccionados, totalesSeleccionados, empresas, clientes, precioEfectivo)
              }
            >
              Exportar a Excel ({seleccionados.size})
            </button>
            <button
              type="button"
              className="boton-secundario"
              onClick={() =>
                exportarPDF(cochesSeleccionados, totalesSeleccionados, empresas, clientes, precioEfectivo)
              }
            >
              Exportar a PDF ({seleccionados.size})
            </button>
            <button
              type="button"
              className="boton-secundario"
              onClick={async () => {
                // Un PDF por reparación (el de su presupuesto), no una tabla única.
                const archivos = await generarPdfsDeReparaciones(cochesSeleccionados, clientes, profile)
                if (archivos.length === 0) {
                  alert('Las reparaciones seleccionadas no tienen presupuesto para compartir.')
                  return
                }
                const titulo = archivos.length === 1 ? 'Reparación' : 'Reparaciones'
                const compartido = await compartirArchivosPdf(archivos, titulo)
                // Sin soporte de compartir (escritorio): se descarga cada PDF.
                if (!compartido) descargarArchivos(archivos)
              }}
            >
              {seleccionados.size === 1 ? 'Compartir reparación (PDF)' : 'Compartir reparaciones (PDF)'}
            </button>
            <button
              type="button"
              className="boton-peligro"
              onClick={() => setConfirmandoEliminarLote(true)}
            >
              Eliminar seleccionados ({seleccionados.size})
            </button>
          </>
        )}
      </div>

      {confirmandoEliminarLote && (
        <Modal
          titulo={
            seleccionados.size === 1 ? 'Eliminar reparación' : 'Eliminar reparaciones'
          }
          onCerrar={() => setConfirmandoEliminarLote(false)}
        >
          <p>
            ¿Eliminar {seleccionados.size} ficha{seleccionados.size === 1 ? '' : 's'} de reparación?
          </p>
          <p className="nota-campo">
            <strong>Los presupuestos NO se borran.</strong> Se elimina solo la ficha de reparación;
            el presupuesto enlazado, sus datos y sus fotos siguen intactos.
          </p>
          {aBorrar > 0 && (
            <p className="nota-campo">
              {aBorrar === 1 ? '1 ficha se borra' : `${aBorrar} fichas se borran`} para siempre, con
              sus adjuntos. Esto no se puede deshacer.
            </p>
          )}
          {aOcultar > 0 && (
            <p className="nota-campo">
              {aOcultar === 1 ? '1 ficha es compartida' : `${aOcultar} fichas son compartidas`}: se
              quita{aOcultar === 1 ? '' : 'n'} de tu lista, pero sigue{aOcultar === 1 ? '' : 'n'}{' '}
              existiendo para la otra parte hasta que ella también la borre.
            </p>
          )}
          {seleccionadosConPresupuesto > 0 && (
            <p className="nota-campo">
              {seleccionadosConPresupuesto === 1
                ? '1 de las fichas tiene presupuesto enlazado y seguirá disponible en Presupuestos.'
                : `${seleccionadosConPresupuesto} de las fichas tienen presupuesto enlazado y seguirán disponibles en Presupuestos.`}
            </p>
          )}
          <div className="acciones-lista">
            <button
              type="button"
              className="boton-peligro"
              disabled={eliminandoLote}
              onClick={eliminarSeleccionados}
            >
              {eliminandoLote ? 'Eliminando...' : 'Sí, eliminar'}
            </button>
            <button
              type="button"
              className="boton-secundario"
              onClick={() => setConfirmandoEliminarLote(false)}
            >
              Cancelar
            </button>
          </div>
        </Modal>
      )}

      {error && <p className="mensaje-error">{error}</p>}
      {cargando && <p className="mensaje-carga">Cargando...</p>}

      {!cargando && cochesVisibles.length === 0 && (
        <p>{coches.length === 0 ? 'Todavía no hay reparaciones registradas.' : 'Ninguna reparación coincide con el filtro.'}</p>
      )}

      {!cargando && cochesVisibles.length > 0 && (
        <label className="etiqueta-checkbox seleccionar-todos">
          <input type="checkbox" checked={todosVisiblesSeleccionados} onChange={alternarTodos} />
          Seleccionar todos ({cochesVisibles.length})
        </label>
      )}

      {!cargando && cochesVisibles.length > 0 && (
        <div className="orden-columnas">
          <span className="nota-campo">Ordenar por:</span>
          {(Object.keys(ETIQUETA_ORDEN) as OrdenColumna[]).map((columna) => (
            <button
              key={columna}
              type="button"
              className={ordenColumna === columna ? 'orden-boton activo' : 'orden-boton'}
              onClick={() => alternarOrden(columna)}
            >
              {ETIQUETA_ORDEN[columna]}
              {indicadorOrden(columna)}
            </button>
          ))}
        </div>
      )}

      {seleccionados.size > 0 && (
        <div className="barra-acciones-lote">
          <span className="nota-campo">{seleccionados.size} seleccionados</span>
          <div className="acciones-lote-botones">
            {/* Generar factura solo para las cuentas que prueban la facturación
                (ver lib/permisos). El marcado de estados y el % siguen siendo
                cosa de quien lleva el trabajo. */}
            {conFacturacion && (
              <button type="button" className="boton-pequeno" onClick={abrirFacturaDeSeleccion}>
                Generar factura
              </button>
            )}
            {!esEmpresa && (
              <>
                <button
                  type="button"
                  className="boton-pequeno"
                  onClick={() => iniciarAccion('facturado')}
                >
                  Marcar como facturado
                </button>
                <button
                  type="button"
                  className="boton-pequeno"
                  onClick={() => iniciarAccion('enviado')}
                >
                  Marcar como enviado
                </button>
                <button
                  type="button"
                  className="boton-pequeno"
                  onClick={() => iniciarAccion('pagado')}
                >
                  Marcar como pagado
                </button>
                <button
                  type="button"
                  className="boton-pequeno"
                  onClick={() => iniciarAccion('factura')}
                >
                  Asignar nº factura
                </button>
              </>
            )}
          </div>

          {errorLote && <p className="mensaje-error">{errorLote}</p>}

          {(accionPendiente === 'facturado' ||
            accionPendiente === 'enviado' ||
            accionPendiente === 'pagado') && (
            <div className="confirmacion-lote">
              <span>
                ¿Confirmas {ETIQUETA_ACCION[accionPendiente]} {seleccionados.size} reparación
                {seleccionados.size === 1 ? '' : 'es'}?
              </span>
              <button
                type="button"
                className="boton-pequeno"
                disabled={procesandoLote}
                onClick={() => confirmarMarcar(accionPendiente)}
              >
                {procesandoLote ? 'Aplicando...' : 'Sí, confirmar'}
              </button>
              <button type="button" className="boton-secundario boton-pequeno" onClick={cancelarAccion}>
                Cancelar
              </button>
            </div>
          )}

          {accionPendiente === 'factura' && (
            <div className="confirmacion-lote">
              <input
                type="text"
                placeholder="Nº de factura"
                value={valorNumFactura}
                onChange={(e) => setValorNumFactura(e.target.value)}
                autoFocus
              />
              <button
                type="button"
                className="boton-pequeno"
                disabled={procesandoLote || !valorNumFactura.trim()}
                onClick={confirmarNumFactura}
              >
                {procesandoLote ? 'Aplicando...' : `Aplicar a ${seleccionados.size}`}
              </button>
              <button type="button" className="boton-secundario boton-pequeno" onClick={cancelarAccion}>
                Cancelar
              </button>
            </div>
          )}

        </div>
      )}

      {presupuestosAFacturar && conFacturacion && (
        <GenerarFacturaModal
          presupuestoIds={presupuestosAFacturar}
          onCerrar={() => setPresupuestosAFacturar(null)}
        />
      )}

      {pdfPreview && (
        <PdfPreviewModal
          url={pdfPreview.url}
          archivo={pdfPreview.archivo}
          titulo="Reparación"
          onCerrar={cerrarPreview}
          onDescargar={() => descargarArchivos([pdfPreview.archivo])}
        />
      )}

      <ul className="lista-coches">
        {cochesOrdenados.map((coche) => {
          const precio = precioEfectivo(coche)
          return (
            <li key={coche.id} className="fila-coche-contenedor">
              <input
                type="checkbox"
                checked={seleccionados.has(coche.id)}
                onChange={() => alternarUno(coche.id)}
              />
              <Link to={`/reparaciones/${coche.id}`} className="tarjeta fila-coche">
                {/* Fila 1: los datos del coche en columnas fijas, para poder
                    leerlos en vertical de una tarjeta a otra. */}
                <div className="fila-coche-datos">
                  <span className="dato-coche">
                    <span className="dato-etiqueta">Marca</span>
                    <strong>{coche.marca || '—'}</strong>
                  </span>
                  <span className="dato-coche">
                    <span className="dato-etiqueta">Modelo</span>
                    <strong>{coche.modelo || '—'}</strong>
                  </span>
                  <span className="dato-coche">
                    <span className="dato-etiqueta">Color</span>
                    <strong>{coche.color || '—'}</strong>
                  </span>
                  <span className="dato-coche">
                    <span className="dato-etiqueta">Matrícula</span>
                    <strong>{coche.matricula || 'Sin matrícula'}</strong>
                  </span>
                </div>

                {/* Fila 2: estados a la izquierda, precio a facturar (con
                    impuestos) anclado a la derecha. */}
                <div className="fila-coche-pie">
                  <span className="fila-coche-fecha">
                    {formatearFechaCorta(coche.fecha_reparacion)}
                  </span>
                  <div className="fila-coche-estados">
                    <EtiquetaCreadoPor
                      creadoPor={coche.creado_por}
                      miId={profile?.id ?? null}
                      nombres={nombresCreadores}
                    />
                    <span className={coche.facturado ? 'estado-on' : 'estado-off'}>Facturado</span>
                    <span className={coche.enviado ? 'estado-on' : 'estado-off'}>Enviado</span>
                    <span className={coche.pagado ? 'estado-on' : 'estado-off'}>Pagado</span>
                  </div>
                  <div className="fila-coche-precio">
                    {precio == null ? (
                      <span className="etiqueta-pendiente">Sin presupuesto</span>
                    ) : (
                      <>
                        <strong>{formatearEuros(precio)}</strong>
                        {impuestosPct > 0 && (
                          <span className="nota-campo">IGI {impuestosPct}% incluido</span>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {/* Fila 3: acciones de la ficha, igual que en las tarjetas de
                    presupuesto. Van dentro del Link, así que cada botón corta
                    la navegación. */}
                <div className="acciones-lista">
                  <button
                    type="button"
                    className="boton-secundario boton-pequeno"
                    disabled={pdfId === coche.id}
                    onClick={(e) => previsualizarPdfDeReparacion(e, coche)}
                  >
                    {pdfId === coche.id ? 'Generando...' : 'PDF'}
                  </button>
                  {coche.presupuesto_id && (
                    <>
                      {conFacturacion && (
                        <button
                          type="button"
                          className="boton-secundario boton-pequeno"
                          onClick={(e) => {
                            e.preventDefault()
                            e.stopPropagation()
                            setPresupuestosAFacturar([coche.presupuesto_id as string])
                          }}
                        >
                          Generar factura
                        </button>
                      )}
                      <button
                        type="button"
                        className="boton-secundario boton-pequeno"
                        onClick={(e) => {
                          e.preventDefault()
                          e.stopPropagation()
                          navigate(`/presupuestos/${coche.presupuesto_id}`)
                        }}
                      >
                        Ver presupuesto
                      </button>
                    </>
                  )}
                </div>
              </Link>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
