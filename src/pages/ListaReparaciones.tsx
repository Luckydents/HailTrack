import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import {
  calcularTotales,
  formatearEuros,
  precioAFacturarDe,
  type TotalesPresupuesto,
} from '../lib/calculo'
import { exportarExcel } from '../lib/exportarExcel'
import { exportarPDF, archivoPdfReparaciones } from '../lib/exportarPdf'
import { compartirArchivoPdf } from '../lib/exportarPresupuestoPdf'
import { borrarArchivo } from '../lib/storage'
import { useAuth } from '../contexts/AuthContext'
import { Modal } from '../components/Modal'
import { aplanar } from '../lib/tipos'
import type { ReparacionPlana, ReparacionConVehiculo, Entidad } from '../lib/tipos'

type AccionLote = 'facturado' | 'enviado' | 'pagado' | 'factura' | 'porcentaje' | null
type OrdenColumna = 'fecha' | 'matricula' | 'coche' | 'total'

const ETIQUETA_ORDEN: Record<OrdenColumna, string> = {
  fecha: 'Fecha de creación',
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
  porcentaje: 'cambiar el porcentaje de',
}

export function ListaReparaciones() {
  const { profile } = useAuth()
  const esEmpresa = profile?.rol === 'empresa'

  const [coches, setCoches] = useState<ReparacionPlana[]>([])
  const [presupuestosPorCoche, setPresupuestosPorCoche] = useState<
    Record<string, TotalesPresupuesto>
  >({})
  const [empresas, setEmpresas] = useState<Entidad[]>([])
  const [clientes, setClientes] = useState<Entidad[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [campanaSeleccionada, setCampanaSeleccionada] = useState('Todas')
  const [empresaSeleccionada, setEmpresaSeleccionada] = useState('Todas')
  const [clienteSeleccionado, setClienteSeleccionado] = useState('Todos')
  const [busqueda, setBusqueda] = useState('')
  const [soloSinPresupuesto, setSoloSinPresupuesto] = useState(false)
  const [filtroTotal, setFiltroTotal] = useState<string | null>(null)
  const [filtroCategoria, setFiltroCategoria] = useState<CategoriaTotal | null>(null)
  // Por defecto, la más nueva arriba: es lo que se consulta casi siempre.
  const [ordenColumna, setOrdenColumna] = useState<OrdenColumna>('fecha')
  const [ordenAsc, setOrdenAsc] = useState(false)

  const [seleccionados, setSeleccionados] = useState<Set<string>>(new Set())
  const [accionPendiente, setAccionPendiente] = useState<AccionLote>(null)
  const [valorNumFactura, setValorNumFactura] = useState('')
  const [valorPorcentajeLote, setValorPorcentajeLote] = useState('50')
  const [errorLote, setErrorLote] = useState<string | null>(null)
  const [procesandoLote, setProcesandoLote] = useState(false)
  const [confirmandoEliminarLote, setConfirmandoEliminarLote] = useState(false)
  const [eliminandoLote, setEliminandoLote] = useState(false)

  useEffect(() => {
    cargarCoches()
    cargarEntidades()
  }, [])

  async function cargarCoches() {
    setCargando(true)
    // Una fila de "reparaciones" YA ES una reparación: no hace falta filtrar por
    // ninguna bandera. Los datos del coche llegan unidos y se aplanan para que
    // la lista y los exportadores sigan viendo un solo objeto.
    const { data, error } = await supabase
      .from('reparaciones')
      .select('*, vehiculos(*)')
      .order('created_at', { ascending: false })

    if (error) {
      setError('No se pudieron cargar las reparaciones.')
      setCargando(false)
      return
    }

    const filas = ((data ?? []) as ReparacionConVehiculo[]).map(aplanar)
    setCoches(filas)

    // Una reparación puede tener un presupuesto "clásico" (precio_total en su
    // propia fila, para empresas ajenas a HailTrack) o uno estructurado y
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

  function precioEfectivo(c: ReparacionPlana): number | null {
    const enlazado = c.presupuesto_id ? (presupuestosPorCoche[c.presupuesto_id] ?? null) : null
    return precioAFacturarDe(c, enlazado)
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
      if (filtroTotal != null && formatearEuros(precioEfectivo(c)) !== filtroTotal) return false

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
  }, [cochesFiltrados, soloSinPresupuesto, filtroTotal, filtroCategoria, busqueda, presupuestosPorCoche])

  function alternarFiltroTotal(valorFormateado: string) {
    setFiltroTotal((actual) => (actual === valorFormateado ? null : valorFormateado))
  }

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
        return a.created_at.localeCompare(b.created_at) * factor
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

    if (accion !== 'porcentaje') {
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

  async function confirmarPorcentajeLote() {
    if (valorPorcentajeLote === '') return
    setProcesandoLote(true)
    await supabase
      .from('reparaciones')
      .update({ porcentaje: Number(valorPorcentajeLote) })
      .in('id', Array.from(seleccionados))
    await finalizarLote()
  }

  async function eliminarSeleccionados() {
    setEliminandoLote(true)
    const ids = Array.from(seleccionados)

    const { data: adjuntos } = await supabase
      .from('adjuntos')
      .select('archivo_url')
      .in('reparacion_id', ids)

    const rutasStorage = [
      ...(adjuntos ?? []).map((a) => a.archivo_url),
      ...cochesSeleccionados.flatMap((c) => [
        c.foto_frontal_url,
        c.foto_trasera_url,
        c.foto_bastidor_url,
        c.presupuesto_url,
      ]),
    ].filter((r): r is string => !!r)

    await Promise.all(rutasStorage.map((ruta) => borrarArchivo(ruta)))
    await supabase.from('reparaciones').delete().in('id', ids)

    setEliminandoLote(false)
    setConfirmandoEliminarLote(false)
    setSeleccionados(new Set())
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

      {filtroTotal != null && (
        <button type="button" className="badge-filtro-total" onClick={() => setFiltroTotal(null)}>
          Filtrado por {filtroTotal} ✕
        </button>
      )}

      <div className="filtros-lista">
        <div className="filtros-dropdowns">
          <select
            value={campanaSeleccionada}
            onChange={(e) => setCampanaSeleccionada(e.target.value)}
          >
            <option value="Todas">Todas las campañas</option>
            {campanas.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select
            value={clienteSeleccionado}
            onChange={(e) => setClienteSeleccionado(e.target.value)}
          >
            <option value="Todos">Todos los clientes</option>
            {clientes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre_comercial}
              </option>
            ))}
          </select>
          <select
            value={empresaSeleccionada}
            onChange={(e) => setEmpresaSeleccionada(e.target.value)}
          >
            <option value="Todas">Todas las empresas</option>
            {empresas.map((e) => (
              <option key={e.id} value={e.id}>
                {e.nombre_comercial}
              </option>
            ))}
          </select>
        </div>
        <input
          type="search"
          placeholder="Matrícula, marca, modelo, VIN, factura o presupuesto..."
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
        />
      </div>

      <div className="acciones-lista">
        {!esEmpresa && (
          <Link to="/reparaciones/nueva" className="boton">
            + Nueva ficha de reparación
          </Link>
        )}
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
                const archivo = archivoPdfReparaciones(
                  cochesSeleccionados,
                  totalesSeleccionados,
                  empresas,
                  clientes,
                  precioEfectivo
                )
                const compartido = await compartirArchivoPdf(archivo, 'Reparaciones')
                // Sin soporte de compartir (escritorio): se descarga como alternativa.
                if (!compartido)
                  exportarPDF(cochesSeleccionados, totalesSeleccionados, empresas, clientes, precioEfectivo)
              }}
            >
              Compartir PDF ({seleccionados.size})
            </button>
            {!esEmpresa && (
              <button
                type="button"
                className="boton-peligro"
                onClick={() => setConfirmandoEliminarLote(true)}
              >
                Eliminar seleccionados ({seleccionados.size})
              </button>
            )}
          </>
        )}
      </div>

      {confirmandoEliminarLote && (
        <Modal titulo="Eliminar reparaciones" onCerrar={() => setConfirmandoEliminarLote(false)}>
          <p>
            ¿Eliminar {seleccionados.size} reparación{seleccionados.size === 1 ? '' : 'es'}? Se
            borrarán también sus adjuntos. Esta acción no se puede deshacer.
          </p>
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

      {seleccionados.size > 0 && !esEmpresa && (
        <div className="barra-acciones-lote">
          <span className="nota-campo">{seleccionados.size} seleccionados</span>
          <div className="acciones-lote-botones">
            <button type="button" className="boton-pequeno" onClick={() => iniciarAccion('facturado')}>
              Marcar como facturado
            </button>
            <button type="button" className="boton-pequeno" onClick={() => iniciarAccion('enviado')}>
              Marcar como enviado
            </button>
            <button type="button" className="boton-pequeno" onClick={() => iniciarAccion('pagado')}>
              Marcar como pagado
            </button>
            <button type="button" className="boton-pequeno" onClick={() => iniciarAccion('factura')}>
              Asignar nº factura
            </button>
            <button type="button" className="boton-pequeno" onClick={() => iniciarAccion('porcentaje')}>
              Cambiar % a facturar
            </button>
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

          {accionPendiente === 'porcentaje' && (
            <div className="confirmacion-lote">
              <input
                type="number"
                step="1"
                value={valorPorcentajeLote}
                onChange={(e) => setValorPorcentajeLote(e.target.value)}
                autoFocus
              />
              <button
                type="button"
                className="boton-pequeno"
                disabled={procesandoLote}
                onClick={confirmarPorcentajeLote}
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
                <div className="fila-coche-principal">
                  <strong>{coche.matricula || 'Sin matrícula'}</strong>
                  <span>
                    {coche.marca} {coche.modelo}
                  </span>
                </div>
                <div className="fila-coche-precio">
                  {precio == null ? (
                    <span className="etiqueta-pendiente">Sin presupuesto</span>
                  ) : (
                    <strong
                      className="total-clickeable"
                      onClick={(e) => {
                        e.preventDefault()
                        e.stopPropagation()
                        alternarFiltroTotal(formatearEuros(precio))
                      }}
                    >
                      {formatearEuros(precio)}
                    </strong>
                  )}
                </div>
                <div className="fila-coche-estados">
                  <span className={coche.facturado ? 'estado-on' : 'estado-off'}>Facturado</span>
                  <span className={coche.enviado ? 'estado-on' : 'estado-off'}>Enviado</span>
                  <span className={coche.pagado ? 'estado-on' : 'estado-off'}>Pagado</span>
                </div>
              </Link>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
