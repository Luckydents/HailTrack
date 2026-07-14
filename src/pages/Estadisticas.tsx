import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { formatearEuros } from '../lib/calculo'
import {
  calcularEstadisticas,
  calcularEstadisticasPorEmpresa,
  type Estadisticas as EstadisticasDatos,
  type EstadisticaEmpresa,
} from '../lib/estadisticas'
import { aplanar } from '../lib/tipos'
import type { ReparacionConVehiculo, Entidad } from '../lib/tipos'

function formatearDias(valor: number | null): string {
  if (valor == null) return '—'
  return `${valor.toLocaleString('es-ES', { maximumFractionDigits: 1 })} días`
}

export function Estadisticas() {
  const [datos, setDatos] = useState<EstadisticasDatos | null>(null)
  const [porEmpresa, setPorEmpresa] = useState<EstadisticaEmpresa[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    Promise.all([
      supabase.from('reparaciones').select('*, vehiculos(*)'),
      supabase.from('empresas').select('*'),
    ]).then(([respCoches, respEmpresas]) => {
      if (respCoches.error || respEmpresas.error) {
        setError('No se pudieron cargar los datos.')
      } else {
        const coches = ((respCoches.data ?? []) as ReparacionConVehiculo[]).map(aplanar)
        const empresas = (respEmpresas.data ?? []) as Entidad[]
        setDatos(calcularEstadisticas(coches))
        setPorEmpresa(calcularEstadisticasPorEmpresa(coches, empresas))
      }
      setCargando(false)
    })
  }, [])

  return (
    <div className="pantalla">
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
            <span>Facturación media por reparación</span>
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
          La media por hora no se puede calcular: ninguna reparación tiene horas invertidas registradas.
        </p>
      )}

      {!cargando && porEmpresa.length > 0 && (
        <section className="desglose-empresas">
          <h2>Desglose por empresa</h2>
          <p className="nota-campo">Ordenado por total debido (de mayor a menor).</p>
          <div className="tabla-scroll">
            <table className="tabla-empresas">
              <thead>
                <tr>
                  <th>Empresa</th>
                  <th>Total generado</th>
                  <th>Total facturado</th>
                  <th>Total cobrado</th>
                  <th>Total debido</th>
                  <th>Media / hora</th>
                  <th>Media / día</th>
                  <th>Media / semana</th>
                  <th>Media / mes</th>
                  <th>Tiempo medio envío → pago</th>
                </tr>
              </thead>
              <tbody>
                {porEmpresa.map((e) => (
                  <tr key={e.empresaId}>
                    <td>{e.nombreEmpresa}</td>
                    <td>{formatearEuros(e.totalGenerado)}</td>
                    <td>{formatearEuros(e.totalFacturado)}</td>
                    <td>{formatearEuros(e.totalCobrado)}</td>
                    <td className={e.totalDebido > 0 ? 'texto-debido' : undefined}>
                      {formatearEuros(e.totalDebido)}
                    </td>
                    <td>{formatearEuros(e.facturacionMediaPorHora)}</td>
                    <td>{formatearEuros(e.facturacionMediaPorDia)}</td>
                    <td>{formatearEuros(e.facturacionMediaPorSemana)}</td>
                    <td>{formatearEuros(e.facturacionMediaPorMes)}</td>
                    <td>{formatearDias(e.tiempoPromedioEnvioPago)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  )
}
