import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { formatearEuros } from '../lib/calculo'
import type { EstadoPresupuesto, EstadoTrabajo, Presupuesto } from '../lib/tipos'

interface PresupuestoConCoche extends Presupuesto {
  coches: { matricula: string | null; marca: string | null; modelo: string | null } | null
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

function formatearFecha(iso: string): string {
  return new Date(iso).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

export function Presupuestos() {
  const [presupuestos, setPresupuestos] = useState<PresupuestoConCoche[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    supabase
      .from('presupuestos')
      .select('*, coches(matricula, marca, modelo)')
      .order('created_at', { ascending: false })
      .then(({ data, error }) => {
        if (error) setError('No se pudieron cargar los presupuestos.')
        else setPresupuestos((data ?? []) as PresupuestoConCoche[])
        setCargando(false)
      })
  }, [])

  return (
    <div className="pantalla">
      <header className="cabecera-pagina">
        <h1>Presupuestos</h1>
        <Link to="/presupuestos/crear" className="boton-secundario">
          + Nuevo presupuesto
        </Link>
      </header>

      {cargando && <p className="mensaje-carga">Cargando...</p>}
      {error && <p className="mensaje-error">{error}</p>}
      {!cargando && !error && presupuestos.length === 0 && (
        <p className="nota-campo">Todavía no hay presupuestos.</p>
      )}

      {presupuestos.length > 0 && (
        <div className="lista-presupuestos">
          {presupuestos.map((p) => (
            <Link key={p.id} to={`/coches/${p.coche_id}`} className="tarjeta-presupuesto">
              <div className="cabecera-presupuesto">
                <strong>{p.num_presupuesto}</strong>
                <span className="nota-campo">
                  {[p.coches?.matricula, p.coches?.marca, p.coches?.modelo].filter(Boolean).join(' · ')}
                </span>
                <span className={claseBadgeEstado(p.estado)}>{ETIQUETAS_ESTADO[p.estado]}</span>
                {p.trabajo_estado && (
                  <span className="badge badge-info">{ETIQUETAS_TRABAJO[p.trabajo_estado]}</span>
                )}
              </div>
              <p className="nota-campo">
                {formatearFecha(p.created_at)} · Total: <strong>{formatearEuros(p.total_facturar)}</strong>
              </p>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
