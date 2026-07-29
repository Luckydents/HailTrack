import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { formatearEuros } from '../lib/calculo'
import { EnlaceVolver } from '../components/EnlaceVolver'
import { useSuplantacion } from '../contexts/SuplantacionContext'

interface PresupuestoDeVehiculo {
  id: string
  num_presupuesto: string
  total_facturar: number
  created_at: string
}

interface ReparacionDeVehiculo {
  id: string
  num_presupuesto: string | null
  created_at: string
}

interface VehiculoConTrabajos {
  id: string
  marca: string | null
  modelo: string | null
  color: string | null
  matricula: string | null
  bastidor: string | null
  pais: string | null
  created_at: string
  presupuestos: PresupuestoDeVehiculo[]
  reparaciones: ReparacionDeVehiculo[]
}

function fecha(iso: string): string {
  return new Date(iso).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

function titulo(v: VehiculoConTrabajos): string {
  return [v.marca, v.modelo].filter(Boolean).join(' ') || v.matricula || 'Vehículo'
}

// Pantalla de vehículos: cada presupuesto crea su ficha de vehículo. Aquí se
// listan, se buscan (marca/modelo, matrícula o VIN) y al abrir uno se ven todos
// sus presupuestos y reparaciones (según lo que la cuenta tenga acceso, por RLS).
export function Vehiculos() {
  const [vehiculos, setVehiculos] = useState<VehiculoConTrabajos[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busqueda, setBusqueda] = useState('')
  const [abiertoId, setAbiertoId] = useState<string | null>(null)
  const { filtroUsuarioId } = useSuplantacion()

  const cargar = useCallback(async () => {
    setCargando(true)
    // Modo soporte: los vehículos de la cuenta elegida, no los del admin.
    let consulta = supabase
      .from('vehiculos')
      .select(
        'id, marca, modelo, color, matricula, bastidor, pais, created_at, ' +
          'presupuestos(id, num_presupuesto, total_facturar, created_at), ' +
          'reparaciones(id, num_presupuesto, created_at)'
      )
      .order('created_at', { ascending: false })
    if (filtroUsuarioId) consulta = consulta.eq('creado_por', filtroUsuarioId)
    const { data, error } = await consulta

    if (error) setError('No se pudieron cargar los vehículos.')
    else setVehiculos((data ?? []) as unknown as VehiculoConTrabajos[])
    setCargando(false)
  }, [filtroUsuarioId])

  useEffect(() => {
    cargar()
  }, [cargar])

  const resultados = useMemo(() => {
    const texto = busqueda.trim().toLowerCase()
    if (!texto) return vehiculos
    return vehiculos.filter((v) =>
      [v.marca, v.modelo, v.matricula, v.bastidor]
        .filter(Boolean)
        .some((c) => c!.toLowerCase().includes(texto))
    )
  }, [vehiculos, busqueda])

  return (
    <div className="pantalla">
      <header className="cabecera-pagina">
        <EnlaceVolver a="/" />
        <h1>Vehículos</h1>
      </header>

      {error && <p className="mensaje-error">{error}</p>}

      <input
        type="search"
        className="buscador-entidades"
        placeholder="Buscar por marca, modelo, matrícula o VIN..."
        value={busqueda}
        onChange={(e) => setBusqueda(e.target.value)}
      />

      {cargando && <p className="mensaje-carga">Cargando...</p>}
      {!cargando && vehiculos.length === 0 && <p>Todavía no hay vehículos.</p>}
      {!cargando && vehiculos.length > 0 && resultados.length === 0 && (
        <p className="nota-campo">Ningún vehículo coincide con "{busqueda}".</p>
      )}

      <ul className="lista-entidades">
        {resultados.map((v) => {
          const abierto = abiertoId === v.id
          return (
            <li key={v.id} className="tarjeta tarjeta-vehiculo">
              <button
                type="button"
                className="fila-entidad boton-plano"
                onClick={() => setAbiertoId(abierto ? null : v.id)}
              >
                <div className="fila-entidad-info">
                  <strong>{titulo(v)}</strong>
                  <span className="nota-campo">
                    {[v.matricula, v.pais, v.color].filter(Boolean).join(' · ')}
                    {v.bastidor ? ` · VIN ${v.bastidor}` : ''}
                  </span>
                  <span className="nota-campo">
                    {v.presupuestos.length} presupuesto{v.presupuestos.length === 1 ? '' : 's'} ·{' '}
                    {v.reparaciones.length} reparación{v.reparaciones.length === 1 ? '' : 'es'}
                  </span>
                </div>
                <span aria-hidden>{abierto ? '▾' : '▸'}</span>
              </button>

              {abierto && (
                <div className="detalle-vehiculo">
                  <h3>Presupuestos</h3>
                  {v.presupuestos.length === 0 ? (
                    <p className="nota-campo">Sin presupuestos.</p>
                  ) : (
                    <ul className="lista-adjuntos">
                      {v.presupuestos.map((p) => (
                        <li key={p.id} className="adjunto">
                          <Link to={`/presupuestos/${p.id}`}>
                            <strong>{p.num_presupuesto}</strong> · {fecha(p.created_at)}
                          </Link>
                          <span className="nota-campo">{formatearEuros(p.total_facturar)}</span>
                        </li>
                      ))}
                    </ul>
                  )}

                  <h3>Reparaciones</h3>
                  {v.reparaciones.length === 0 ? (
                    <p className="nota-campo">Sin reparaciones.</p>
                  ) : (
                    <ul className="lista-adjuntos">
                      {v.reparaciones.map((r) => (
                        <li key={r.id} className="adjunto">
                          <Link to={`/reparaciones/${r.id}`}>
                            {r.num_presupuesto ?? 'Reparación'} · {fecha(r.created_at)}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
