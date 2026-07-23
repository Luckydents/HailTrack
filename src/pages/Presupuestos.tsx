import { useEffect, useMemo, useState, type MouseEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { uuid } from '../lib/uuid'
import { formatearEuros } from '../lib/calculo'
import {
  exportarPresupuestoPdf,
  previsualizarPresupuestoPdf,
  archivoPresupuestoPdf,
  compartirArchivoPdf,
} from '../lib/exportarPresupuestoPdf'
import { PdfPreviewModal } from '../components/PdfPreviewModal'
import { ParametrosPresupuestoModal } from '../components/ParametrosPresupuestoModal'
import { GenerarFacturaModal } from '../components/GenerarFacturaModal'
import { Modal } from '../components/Modal'
import { EtiquetaCreadoPor } from '../components/EtiquetaCreadoPor'
import { cargarNombresUsuarios } from '../lib/nombresUsuarios'
import { borrarPresupuesto } from '../lib/borrarPresupuesto'
import { useAuth } from '../contexts/AuthContext'
import type { EstadoPresupuesto, EstadoTrabajo, Presupuesto, Profile } from '../lib/tipos'

// El presupuesto llega con su vehículo unido y con las reparaciones que ese
// vehículo tenga (si hay alguna, ya no se ofrece "crear ficha de reparación").
interface PresupuestoConReparacion extends Presupuesto {
  vehiculos: {
    id: string
    matricula: string | null
    marca: string | null
    modelo: string | null
    color: string | null
    bastidor: string | null
    reparaciones: { id: string }[]
  } | null
}

const ETIQUETAS_ESTADO: Record<EstadoPresupuesto, string> = {
  esperando_aprobacion: 'Esperando aprobación',
  aprobado: 'Aprobado',
  denegado: 'Denegado',
}

const ETIQUETAS_TRABAJO: Record<EstadoTrabajo, string> = {
  en_reparacion: 'En reparación',
  reparado: 'Reparado',
  entregado: 'Entregado',
}

function claseBadgeEstado(estado: EstadoPresupuesto): string {
  if (estado === 'aprobado') return 'badge badge-exito'
  if (estado === 'denegado') return 'badge badge-error'
  return 'badge badge-alerta'
}

type OrdenColumna = 'fecha' | 'matricula' | 'total'

interface Autoasignable {
  id: string
  num_presupuesto: string
  cliente_nombre: string | null
  empresa_nombre: string | null
  total_facturar: number
}

const ETIQUETA_ORDEN: Record<OrdenColumna, string> = {
  fecha: 'Fecha de creación',
  matricula: 'Matrícula',
  total: 'Total',
}

function formatearFecha(iso: string): string {
  return new Date(iso).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

export function Presupuestos() {
  const navigate = useNavigate()
  const { profile } = useAuth()
  const miId = profile?.id ?? null
  const [presupuestos, setPresupuestos] = useState<PresupuestoConReparacion[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busqueda, setBusqueda] = useState('')
  // Por defecto, el más nuevo arriba: es lo que se consulta el 90% de las veces.
  const [ordenColumna, setOrdenColumna] = useState<OrdenColumna>('fecha')
  const [ordenAsc, setOrdenAsc] = useState(false)
  const [parametrosAbierto, setParametrosAbierto] = useState(false)
  const [creandoId, setCreandoId] = useState<string | null>(null)
  const [exportandoId, setExportandoId] = useState<string | null>(null)
  const [vista, setVista] = useState<{ p: PresupuestoConReparacion; url: string; archivo: File } | null>(
    null
  )
  // Presupuestos que el técnico puede autoasignarse (colaboración en modo libre).
  const [autoasignables, setAutoasignables] = useState<Autoasignable[]>([])
  const [asignandoId, setAsignandoId] = useState<string | null>(null)
  // Presupuesto que se está facturando desde el listado (uno cada vez).
  const [facturandoId, setFacturandoId] = useState<string | null>(null)
  const [nombresCreadores, setNombresCreadores] = useState<Map<string, string>>(new Map())
  // Selección múltiple para borrado en lote, igual que en Reparaciones.
  const [seleccionados, setSeleccionados] = useState<Set<string>>(new Set())
  const [confirmandoEliminar, setConfirmandoEliminar] = useState(false)
  const [eliminandoLote, setEliminandoLote] = useState(false)
  const [errorLote, setErrorLote] = useState<string | null>(null)

  useEffect(() => {
    cargar()
  }, [])

  function cargar() {
    supabase
      .from('presupuestos')
      .select('*, vehiculos(id, matricula, marca, modelo, color, bastidor, reparaciones(id))')
      .order('created_at', { ascending: false })
      .then(({ data, error }) => {
        if (error) {
          setError('No se pudieron cargar los presupuestos.')
        } else {
          const filas = (data ?? []) as PresupuestoConReparacion[]
          setPresupuestos(filas)
          // Nombres para la etiqueta "Creado por" de los presupuestos ajenos.
          cargarNombresUsuarios(filas.map((p) => p.creado_por)).then(setNombresCreadores)
        }
        setCargando(false)
      })
    supabase
      .rpc('presupuestos_autoasignables')
      .then(({ data }) => setAutoasignables((data ?? []) as Autoasignable[]))
  }

  function alternarUno(id: string) {
    setSeleccionados((prev) => {
      const siguiente = new Set(prev)
      if (siguiente.has(id)) siguiente.delete(id)
      else siguiente.add(id)
      return siguiente
    })
  }

  function alternarTodos(ids: string[], todos: boolean) {
    setSeleccionados(todos ? new Set() : new Set(ids))
  }

  const seleccionadosArr = presupuestos.filter((p) => seleccionados.has(p.id))
  // Un presupuesto con reparación enlazada no se borra a la ligera: la ficha de
  // reparación sobrevive, pero se queda sin presupuesto.
  const conReparacion = seleccionadosArr.filter(
    (p) => (p.vehiculos?.reparaciones?.length ?? 0) > 0
  ).length

  async function eliminarSeleccionados() {
    setEliminandoLote(true)
    setErrorLote(null)

    const fallos: string[] = []
    for (const p of seleccionadosArr) {
      const resultado = await borrarPresupuesto(p)
      if (resultado.modo === 'error') {
        fallos.push(`${p.num_presupuesto}: ${resultado.mensaje}`)
      }
    }

    setEliminandoLote(false)
    setConfirmandoEliminar(false)
    setSeleccionados(new Set())
    if (fallos.length > 0) setErrorLote('No se pudieron eliminar: ' + fallos.join('; '))
    cargar()
  }

  async function autoasignarme(id: string) {
    setAsignandoId(id)
    await supabase.rpc('autoasignarme_presupuesto', { p_presupuesto_id: id })
    setAsignandoId(null)
    cargar()
  }

  // Crea una reparación nueva sobre el vehículo del presupuesto, enlazada a él y
  // heredando lo suyo: el pagador y la campaña.
  async function crearFichaReparacion(e: MouseEvent, p: PresupuestoConReparacion) {
    e.preventDefault()
    e.stopPropagation()
    setCreandoId(p.id)

    const nuevaId = uuid()
    await supabase.from('reparaciones').insert({
      id: nuevaId,
      vehiculo_id: p.vehiculo_id,
      presupuesto_id: p.id,
      cliente_id: p.cliente_id,
      empresa_id: p.empresa_id,
      empresa_colaboradora_id: p.empresa_colaboradora_id,
      tipo_trabajo: 'Granizo',
      // Sin esto queda a NULL, y la fórmula trata el NULL como "no es propio":
      // restaría el desmontaje del total antes de aplicar el porcentaje.
      desmontaje_propio: true,
      campana: p.campana,
      cliente_snapshot: p.cliente_snapshot ?? null,
      empresa_colaboradora_snapshot: p.empresa_colaboradora_snapshot ?? null,
    })

    setCreandoId(null)
    navigate(`/reparaciones/${nuevaId}`)
  }

  async function datosPdf(p: PresupuestoConReparacion) {
    const [{ data: lineas }, { data: perfilCreador }] = await Promise.all([
      supabase.from('presupuesto_lineas').select('*').eq('presupuesto_id', p.id),
      supabase.from('profiles').select('*').eq('id', p.creado_por).maybeSingle(),
    ])
    const coche = p.vehiculos ?? { marca: null, modelo: null, matricula: null, color: null }
    return { lineas: lineas ?? [], perfilCreador: (perfilCreador as Profile) ?? null, coche }
  }

  async function descargarPdf(e: MouseEvent, p: PresupuestoConReparacion) {
    e.preventDefault()
    e.stopPropagation()
    setExportandoId(p.id)
    const { lineas, perfilCreador, coche } = await datosPdf(p)
    await exportarPresupuestoPdf(p, lineas, coche, null, perfilCreador, false)
    setExportandoId(null)
  }

  // Genera el PDF, lo previsualiza y deja listo el archivo para compartir.
  async function verPdf(e: MouseEvent, p: PresupuestoConReparacion) {
    e.preventDefault()
    e.stopPropagation()
    setExportandoId(p.id)
    const { lineas, perfilCreador, coche } = await datosPdf(p)
    const [url, archivo] = await Promise.all([
      previsualizarPresupuestoPdf(p, lineas, coche, null, perfilCreador, false),
      archivoPresupuestoPdf(p, lineas, coche, null, perfilCreador, false),
    ])
    setExportandoId(null)
    setVista({ p, url, archivo })
  }

  function descargarArchivo(archivo: File) {
    const url = URL.createObjectURL(archivo)
    const a = document.createElement('a')
    a.href = url
    a.download = archivo.name
    a.click()
    URL.revokeObjectURL(url)
  }

  async function compartirPdf(e: MouseEvent, p: PresupuestoConReparacion) {
    e.preventDefault()
    e.stopPropagation()
    setExportandoId(p.id)
    const { lineas, perfilCreador, coche } = await datosPdf(p)
    const archivo = await archivoPresupuestoPdf(p, lineas, coche, null, perfilCreador, false)
    setExportandoId(null)
    const compartido = await compartirArchivoPdf(archivo, `Presupuesto ${p.num_presupuesto}`)
    if (!compartido) descargarArchivo(archivo)
  }

  function cerrarVista() {
    if (vista) URL.revokeObjectURL(vista.url)
    setVista(null)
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

  const presupuestosVisibles = useMemo(() => {
    const texto = busqueda.trim().toLowerCase()

    const filtrados = !texto
      ? presupuestos
      : presupuestos.filter((p) => {
          const c = p.vehiculos
          return (
            (c?.matricula ?? '').toLowerCase().includes(texto) ||
            (c?.marca ?? '').toLowerCase().includes(texto) ||
            (c?.modelo ?? '').toLowerCase().includes(texto) ||
            (c?.bastidor ?? '').toLowerCase().includes(texto) ||
            p.num_presupuesto.toLowerCase().includes(texto)
          )
        })

    const signo = ordenAsc ? 1 : -1
    return [...filtrados].sort((a, b) => {
      if (ordenColumna === 'total') return signo * (a.total_facturar - b.total_facturar)
      if (ordenColumna === 'matricula') {
        return signo * (a.vehiculos?.matricula ?? '').localeCompare(b.vehiculos?.matricula ?? '')
      }
      return signo * a.created_at.localeCompare(b.created_at)
    })
  }, [presupuestos, busqueda, ordenColumna, ordenAsc])

  const todosVisiblesSeleccionados =
    presupuestosVisibles.length > 0 && presupuestosVisibles.every((p) => seleccionados.has(p.id))

  return (
    <div className="pantalla">
      <header className="cabecera-pagina">
        <h1>Presupuestos</h1>
        <div className="acciones-lista">
          <button
            type="button"
            className="boton-secundario"
            onClick={() => setParametrosAbierto(true)}
            aria-label="Ajustar parámetros"
            title="Ajustar parámetros"
          >
            ⚙️
          </button>
          <Link to="/presupuestos/importar" className="boton boton-secundario">
            Presupuesto externo
          </Link>
          <Link to="/presupuestos/crear" className="boton boton-cta">
            Nuevo presupuesto
          </Link>
        </div>
      </header>

      {parametrosAbierto && (
        <ParametrosPresupuestoModal onCerrar={() => setParametrosAbierto(false)} />
      )}

      {autoasignables.length > 0 && (
        <section className="tarjeta autoasignables">
          <h2>Disponibles para asignarte</h2>
          <p className="nota-campo">
            Presupuestos sin técnico de empresas que te dejan autoasignarte. Al asignártelos, pasan a
            ser tuyos.
          </p>
          <ul className="lista-entidades">
            {autoasignables.map((a) => (
              <li key={a.id} className="tarjeta fila-entidad">
                <div className="fila-entidad-info">
                  <strong>{a.num_presupuesto}</strong>
                  <span className="nota-campo">
                    {[a.empresa_nombre, a.cliente_nombre].filter(Boolean).join(' · ')}
                  </span>
                  <span className="nota-campo">{formatearEuros(a.total_facturar)}</span>
                </div>
                <div className="fila-entidad-acciones">
                  <button
                    type="button"
                    className="boton-pequeno"
                    disabled={asignandoId === a.id}
                    onClick={() => autoasignarme(a.id)}
                  >
                    {asignandoId === a.id ? 'Asignando...' : 'Asignármelo'}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {presupuestos.length > 0 && (
        <input
          type="search"
          className="buscador-presupuestos"
          placeholder="Matrícula, marca, modelo, VIN o presupuesto..."
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
        />
      )}

      {presupuestos.length > 0 && (
        <div className="orden-columnas">
          <span>Ordenar por</span>
          {(Object.keys(ETIQUETA_ORDEN) as OrdenColumna[]).map((columna) => (
            <button
              key={columna}
              type="button"
              className={ordenColumna === columna ? 'orden-boton activo' : 'orden-boton'}
              onClick={() => alternarOrden(columna)}
            >
              {ETIQUETA_ORDEN[columna]}
              {ordenColumna === columna && (ordenAsc ? ' ↑' : ' ↓')}
            </button>
          ))}
        </div>
      )}

      {presupuestosVisibles.length > 0 && (
        <label className="etiqueta-checkbox seleccionar-todos">
          <input
            type="checkbox"
            checked={todosVisiblesSeleccionados}
            onChange={() =>
              alternarTodos(
                presupuestosVisibles.map((p) => p.id),
                todosVisiblesSeleccionados
              )
            }
          />
          Seleccionar todos ({presupuestosVisibles.length})
        </label>
      )}

      {seleccionados.size > 0 && (
        <div className="barra-acciones-lote">
          <span className="nota-campo">{seleccionados.size} seleccionados</span>
          <div className="acciones-lote-botones">
            <button
              type="button"
              className="boton-peligro boton-pequeno"
              onClick={() => setConfirmandoEliminar(true)}
            >
              Eliminar seleccionados ({seleccionados.size})
            </button>
          </div>
          {errorLote && <p className="mensaje-error">{errorLote}</p>}
        </div>
      )}

      {confirmandoEliminar && (
        <Modal
          titulo={seleccionados.size === 1 ? 'Eliminar presupuesto' : 'Eliminar presupuestos'}
          onCerrar={() => setConfirmandoEliminar(false)}
        >
          <p>
            ¿Eliminar {seleccionados.size} presupuesto{seleccionados.size === 1 ? '' : 's'}? Esta
            acción no se puede deshacer.
          </p>
          {conReparacion > 0 && (
            <p className="nota-campo">
              {conReparacion === 1
                ? '1 de los presupuestos tiene una ficha de reparación enlazada: la ficha sigue existiendo, pero se quedará sin presupuesto.'
                : `${conReparacion} de los presupuestos tienen ficha de reparación enlazada: las fichas siguen existiendo, pero se quedarán sin presupuesto.`}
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
              onClick={() => setConfirmandoEliminar(false)}
            >
              Cancelar
            </button>
          </div>
        </Modal>
      )}

      {cargando && <p className="mensaje-carga">Cargando...</p>}
      {error && <p className="mensaje-error">{error}</p>}
      {!cargando && !error && presupuestos.length === 0 && (
        <p className="nota-campo">Todavía no hay presupuestos.</p>
      )}
      {!cargando && !error && presupuestos.length > 0 && presupuestosVisibles.length === 0 && (
        <p className="nota-campo">Ningún presupuesto coincide con la búsqueda.</p>
      )}

      {presupuestosVisibles.length > 0 && (
        <div className="lista-presupuestos">
          {presupuestosVisibles.map((p) => (
            <div key={p.id} className="presupuesto-fila-contenedor">
              <input
                type="checkbox"
                aria-label={`Seleccionar presupuesto ${p.num_presupuesto}`}
                checked={seleccionados.has(p.id)}
                onChange={() => alternarUno(p.id)}
              />
              <Link to={`/presupuestos/${p.id}`} className="tarjeta-presupuesto">
              <div className="cabecera-presupuesto">
                <strong>{p.num_presupuesto}</strong>
                <span className="nota-campo">
                  {[p.vehiculos?.matricula, p.vehiculos?.marca, p.vehiculos?.modelo].filter(Boolean).join(' · ')}
                </span>
                <span className={claseBadgeEstado(p.estado)}>{ETIQUETAS_ESTADO[p.estado]}</span>
                {p.trabajo_estado && (
                  <span className="badge badge-info">{ETIQUETAS_TRABAJO[p.trabajo_estado]}</span>
                )}
                <EtiquetaCreadoPor
                  creadoPor={p.creado_por}
                  miId={miId}
                  nombres={nombresCreadores}
                />
              </div>
              <p className="nota-campo">
                {formatearFecha(p.created_at)} · Total: <strong>{formatearEuros(p.total_facturar)}</strong>
              </p>
              <div className="acciones-lista">
                <button
                  type="button"
                  className="boton-secundario boton-pequeno"
                  disabled={exportandoId === p.id}
                  onClick={(e) => verPdf(e, p)}
                >
                  {exportandoId === p.id ? 'Generando...' : 'Ver presupuesto'}
                </button>
                <button
                  type="button"
                  className="boton-secundario boton-pequeno"
                  disabled={exportandoId === p.id}
                  onClick={(e) => descargarPdf(e, p)}
                >
                  {exportandoId === p.id ? 'Generando...' : 'Descargar PDF'}
                </button>
                <button
                  type="button"
                  className="boton-secundario boton-pequeno"
                  disabled={exportandoId === p.id}
                  onClick={(e) => compartirPdf(e, p)}
                >
                  Compartir
                </button>
                <button
                  type="button"
                  className="boton-secundario boton-pequeno"
                  onClick={(e) => {
                    e.preventDefault()
                    e.stopPropagation()
                    setFacturandoId(p.id)
                  }}
                >
                  Generar factura
                </button>
                {(p.vehiculos?.reparaciones?.length ?? 0) === 0 && (
                  <button
                    type="button"
                    className="boton-secundario boton-pequeno"
                    disabled={creandoId === p.id}
                    onClick={(e) => crearFichaReparacion(e, p)}
                  >
                    {creandoId === p.id ? 'Creando...' : 'Crear ficha de reparación'}
                  </button>
                )}
              </div>
              </Link>
            </div>
          ))}
        </div>
      )}

      {facturandoId && (
        <GenerarFacturaModal
          presupuestoIds={[facturandoId]}
          onCerrar={() => setFacturandoId(null)}
        />
      )}

      {vista && (
        <PdfPreviewModal
          url={vista.url}
          archivo={vista.archivo}
          titulo={`Presupuesto ${vista.p.num_presupuesto}`}
          onCerrar={cerrarVista}
          onDescargar={() => descargarArchivo(vista.archivo)}
        />
      )}
    </div>
  )
}
