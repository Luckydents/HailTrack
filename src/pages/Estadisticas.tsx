import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { formatearEuros } from '../lib/calculo'
import { calcularEstadisticas, type Estadisticas as EstadisticasDatos } from '../lib/estadisticas'
import { NavPrincipal } from '../components/NavPrincipal'
import type { Coche } from '../lib/tipos'

export function Estadisticas() {
  const [datos, setDatos] = useState<EstadisticasDatos | null>(null)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    supabase
      .from('coches')
      .select('*')
      .then(({ data, error }) => {
        if (error) {
          setError('No se pudieron cargar los datos.')
        } else {
          setDatos(calcularEstadisticas((data ?? []) as Coche[]))
        }
        setCargando(false)
      })
  }, [])

  return (
    <div className="pantalla">
      <NavPrincipal />
      <header className="cabecera-pagina">
        <h1>Estadísticas</h1>
      </header>

      {cargando && <p className="mensaje-carga">Cargando...</p>}
      {error && <p className="mensaje-error">{error}</p>}

      {!cargando && !error && (!datos || datos.totalCoches === 0) && (
        <p>No hay datos disponibles.</p>
      )}

      {!cargando && datos && datos.totalCoches > 0 && (
        <div className="barra-totales">
          <div className="stat stat-destacado">
            <span>Facturación media por coche</span>
            <strong>{formatearEuros(datos.facturacionMediaPorCoche)}</strong>
          </div>
          <div className="stat">
            <span>Facturación media por hora</span>
            <strong>{formatearEuros(datos.facturacionMediaPorHora)}</strong>
          </div>
          <div className="stat">
            <span>Facturación media por día</span>
            <strong>{formatearEuros(datos.facturacionMediaPorDia)}</strong>
          </div>
          <div className="stat">
            <span>Facturación media por semana</span>
            <strong>{formatearEuros(datos.facturacionMediaPorSemana)}</strong>
          </div>
          <div className="stat">
            <span>Facturación media por mes</span>
            <strong>{formatearEuros(datos.facturacionMediaPorMes)}</strong>
          </div>
        </div>
      )}

      {!cargando && datos && datos.facturacionMediaPorHora == null && datos.totalCoches > 0 && (
        <p className="nota-campo">
          La media por hora no se puede calcular: ningún coche tiene hora de inicio y fin registradas.
        </p>
      )}
    </div>
  )
}
