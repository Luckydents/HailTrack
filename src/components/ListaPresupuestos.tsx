import { useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { formatearEuros } from '../lib/calculo'
import {
  archivoPresupuestoPdf,
  exportarPresupuestoPdf,
  previsualizarPresupuestoPdf,
} from '../lib/exportarPresupuestoPdf'
import { Modal } from './Modal'
import { PdfPreviewModal } from './PdfPreviewModal'
import type {
  Vehiculo,
  Entidad,
  EstadoPresupuesto,
  EstadoTrabajo,
  Presupuesto,
  Profile,
} from '../lib/tipos'

const ESTADOS: { valor: EstadoPresupuesto; etiqueta: string }[] = [
  { valor: 'esperando_aprobacion', etiqueta: 'Esperando aprobación' },
  { valor: 'aprobado', etiqueta: 'Aprobado' },
  { valor: 'denegado', etiqueta: 'Denegado' },
]

const ESTADOS_TRABAJO: { valor: EstadoTrabajo; etiqueta: string }[] = [
  { valor: 'en_reparacion', etiqueta: 'En reparación' },
  { valor: 'reparado', etiqueta: 'Reparado' },
  { valor: 'entregado', etiqueta: 'Entregado' },
]

function claseBadgeEstado(estado: EstadoPresupuesto): string {
  if (estado === 'aprobado') return 'badge badge-exito'
  if (estado === 'denegado') return 'badge badge-error'
  return 'badge badge-alerta'
}

function formatearFecha(iso: string): string {
  return new Date(iso).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

type DatosVehiculo = Pick<Vehiculo, 'marca' | 'modelo' | 'matricula' | 'color'>

export function ListaPresupuestos({
  presupuestos,
  coche,
  cliente,
  onCambio,
  // Dentro de la ficha de reparación NO se ofrece eliminar: allí lo que se
  // quiere es desenlazar. Tener los dos botones juntos era una trampa —
  // "Eliminar" destruía el presupuesto cuando el usuario solo quería soltarlo.
  permitirEliminar = true,
  onDesenlazar,
}: {
  presupuestos: Presupuesto[]
  coche: DatosVehiculo
  cliente: Entidad | null
  onCambio: () => void
  permitirEliminar?: boolean
  onDesenlazar?: () => void
}) {
  const [exportandoId, setExportandoId] = useState<string | null>(null)
  const [borrando, setBorrando] = useState<Presupuesto | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [vista, setVista] = useState<{
    presupuesto: Presupuesto
    url: string
    archivo: File
  } | null>(null)

  async function actualizar(id: string, cambios: Partial<Presupuesto>) {
    setError(null)
    const { error } = await supabase.from('presupuestos').update(cambios).eq('id', id)
    if (error) {
      setError('No se pudo actualizar: ' + error.message)
      return
    }
    onCambio()
  }

  async function eliminar() {
    if (!borrando) return
    await supabase.from('presupuesto_lineas').delete().eq('presupuesto_id', borrando.id)
    await supabase.from('presupuestos').delete().eq('id', borrando.id)
    setBorrando(null)
    onCambio()
  }

  async function datosPdf(presupuesto: Presupuesto) {
    const [{ data: lineas }, { data: perfilCreador }] = await Promise.all([
      supabase.from('presupuesto_lineas').select('*').eq('presupuesto_id', presupuesto.id),
      supabase.from('profiles').select('*').eq('id', presupuesto.creado_por).maybeSingle(),
    ])
    return [lineas ?? [], (perfilCreador as Profile) ?? null] as const
  }

  // El PDF se enseña antes de nada: desde la previsualización se comparte o se
  // descarga. Antes se descargaba a ciegas de dos botones distintos.
  async function abrirPdf(presupuesto: Presupuesto) {
    setExportandoId(presupuesto.id)
    setError(null)
    try {
      const [lineas, perfilCreador] = await datosPdf(presupuesto)
      const [url, archivo] = await Promise.all([
        previsualizarPresupuestoPdf(presupuesto, lineas, coche, cliente, perfilCreador, false),
        archivoPresupuestoPdf(presupuesto, lineas, coche, cliente, perfilCreador, false),
      ])
      setVista({ presupuesto, url, archivo })
    } catch {
      setError('No se pudo generar el PDF.')
    } finally {
      setExportandoId(null)
    }
  }

  function cerrarPdf() {
    if (vista) URL.revokeObjectURL(vista.url)
    setVista(null)
  }

  async function descargarPdf(presupuesto: Presupuesto) {
    setError(null)
    try {
      const [lineas, perfilCreador] = await datosPdf(presupuesto)
      await exportarPresupuestoPdf(presupuesto, lineas, coche, cliente, perfilCreador, false)
    } catch {
      setError('No se pudo generar el PDF.')
    }
  }

  return (
    <div className="lista-presupuestos">
      {presupuestos.length === 0 && <p className="nota-campo">Todavía no hay presupuestos.</p>}

      {presupuestos.map((p) => (
        <div key={p.id} className="tarjeta-presupuesto">
          <div className="cabecera-presupuesto">
            <strong>{p.num_presupuesto}</strong>
            <span className="nota-campo">{formatearFecha(p.created_at)}</span>
            <span className={claseBadgeEstado(p.estado)}>
              {ESTADOS.find((e) => e.valor === p.estado)?.etiqueta}
            </span>
            {p.trabajo_estado && (
              <span className="badge badge-info">
                {ESTADOS_TRABAJO.find((e) => e.valor === p.trabajo_estado)?.etiqueta}
              </span>
            )}
          </div>

          <div className="grid-campos">
            <label>
              Estado
              <select value={p.estado} onChange={(e) => actualizar(p.id, { estado: e.target.value as EstadoPresupuesto })}>
                {ESTADOS.map((e) => (
                  <option key={e.valor} value={e.valor}>
                    {e.etiqueta}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Trabajo
              <select
                value={p.trabajo_estado ?? ''}
                onChange={(e) =>
                  actualizar(p.id, { trabajo_estado: (e.target.value || null) as EstadoTrabajo | null })
                }
              >
                <option value="">Sin empezar</option>
                {ESTADOS_TRABAJO.map((e) => (
                  <option key={e.valor} value={e.valor}>
                    {e.etiqueta}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="checks-fila">
            <label className="etiqueta-checkbox">
              <input
                type="checkbox"
                checked={p.esperando_piezas}
                onChange={(e) => actualizar(p.id, { esperando_piezas: e.target.checked })}
              />
              Esperando piezas
            </label>
            <label className="etiqueta-checkbox">
              <input
                type="checkbox"
                checked={p.esperando_pintura}
                onChange={(e) => actualizar(p.id, { esperando_pintura: e.target.checked })}
              />
              Esperando pintura
            </label>
          </div>

          <div className="total-presupuesto">
            <span>Total del presupuesto</span>
            <strong>{formatearEuros(p.total_facturar)}</strong>
          </div>

          <div className="acciones-lista">
            <button
              type="button"
              className="boton-secundario boton-pequeno"
              disabled={exportandoId === p.id}
              onClick={() => abrirPdf(p)}
            >
              {exportandoId === p.id ? 'Generando...' : 'PDF'}
            </button>
            {onDesenlazar && (
              <button
                type="button"
                className="boton-secundario boton-pequeno"
                onClick={onDesenlazar}
              >
                Desenlazar
              </button>
            )}
            {permitirEliminar && (
              <button
                type="button"
                className="boton-peligro boton-pequeno"
                onClick={() => setBorrando(p)}
              >
                Eliminar
              </button>
            )}
          </div>
        </div>
      ))}

      {borrando && (
        <Modal titulo="Eliminar presupuesto" onCerrar={() => setBorrando(null)}>
          <p>¿Eliminar el presupuesto {borrando.num_presupuesto}? Esta acción no se puede deshacer.</p>
          <div className="acciones-lista">
            <button type="button" className="boton-peligro" onClick={eliminar}>
              Sí, eliminar
            </button>
            <button type="button" className="boton-secundario" onClick={() => setBorrando(null)}>
              Cancelar
            </button>
          </div>
        </Modal>
      )}

      {vista && (
        <PdfPreviewModal
          url={vista.url}
          archivo={vista.archivo}
          titulo={`Presupuesto ${vista.presupuesto.num_presupuesto}`}
          onCerrar={cerrarPdf}
          onDescargar={() => descargarPdf(vista.presupuesto)}
        />
      )}

      {error && <p className="mensaje-error">{error}</p>}
    </div>
  )
}
