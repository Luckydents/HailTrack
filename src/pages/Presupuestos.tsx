import { useEffect, useMemo, useState, type MouseEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { formatearEuros } from '../lib/calculo'
import type { EstadoPresupuesto, EstadoTrabajo, Presupuesto } from '../lib/tipos'

interface PresupuestoConCoche extends Presupuesto {
  coches: {
    matricula: string | null
    marca: string | null
    modelo: string | null
    bastidor: string | null
    es_reparacion_activa: boolean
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

function formatearFecha(iso: string): string {
  return new Date(iso).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

export function Presupuestos() {
  const navigate = useNavigate()
  const [presupuestos, setPresupuestos] = useState<PresupuestoConCoche[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busqueda, setBusqueda] = useState('')
  const [creandoId, setCreandoId] = useState<string | null>(null)

  useEffect(() => {
    cargar()
  }, [])

  function cargar() {
    supabase
      .from('presupuestos')
      .select('*, coches(matricula, marca, modelo, bastidor, es_reparacion_activa)')
      .order('created_at', { ascending: false })
      .then(({ data, error }) => {
        if (error) setError('No se pudieron cargar los presupuestos.')
        else setPresupuestos((data ?? []) as PresupuestoConCoche[])
        setCargando(false)
      })
  }

  async function crearFichaReparacion(e: MouseEvent, p: PresupuestoConCoche) {
    e.preventDefault()
    e.stopPropagation()
    setCreandoId(p.id)
    await supabase.from('coches').update({ es_reparacion_activa: true }).eq('id', p.coche_id)
    setCreandoId(null)
    navigate(`/coches/${p.coche_id}`)
  }

  const presupuestosVisibles = useMemo(() => {
    const texto = busqueda.trim().toLowerCase()
    if (!texto) return presupuestos
    return presupuestos.filter((p) => {
      const c = p.coches
      return (
        (c?.matricula ?? '').toLowerCase().includes(texto) ||
        (c?.marca ?? '').toLowerCase().includes(texto) ||
        (c?.modelo ?? '').toLowerCase().includes(texto) ||
        (c?.bastidor ?? '').toLowerCase().includes(texto) ||
        p.num_presupuesto.toLowerCase().includes(texto)
      )
    })
  }, [presupuestos, busqueda])

  return (
    <div className="pantalla">
      <header className="cabecera-pagina">
        <h1>Presupuestos</h1>
        <Link to="/presupuestos/crear" className="boton-secundario">
          + Nuevo presupuesto
        </Link>
      </header>

      {presupuestos.length > 0 && (
        <input
          type="search"
          placeholder="Matrícula, marca, modelo, VIN o presupuesto..."
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
        />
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
              {p.coches && !p.coches.es_reparacion_activa && (
                <button
                  type="button"
                  className="boton-secundario boton-pequeno"
                  disabled={creandoId === p.id}
                  onClick={(e) => crearFichaReparacion(e, p)}
                >
                  {creandoId === p.id ? 'Creando...' : 'Crear ficha de reparación'}
                </button>
              )}
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
