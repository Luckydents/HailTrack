import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { formatearEuros, parteDeRol } from '../lib/calculo'
import {
  calcularEstadisticas,
  calcularEstadisticasPorEmpresa,
  type Estadisticas as EstadisticasDatos,
  type EstadisticaEmpresa,
} from '../lib/estadisticas'
import { aplanar } from '../lib/tipos'
import type { ReparacionConVehiculo, Entidad, ColaboracionConContraparte } from '../lib/tipos'
import { useAuth } from '../contexts/AuthContext'
import { useSuplantacion } from '../contexts/SuplantacionContext'

function formatearDias(valor: number | null): string {
  if (valor == null) return '—'
  return `${valor.toLocaleString('es-ES', { maximumFractionDigits: 1 })} días`
}

export function Estadisticas() {
  const { profile } = useAuth()
  // Cada parte ve su facturación: la comisión que le toca del reparto, con los
  // impuestos incluidos (es la cifra que se factura de verdad).
  const parteReparto = parteDeRol(profile?.rol)
  const impuestosPct = profile?.impuestos_pct ?? 0
  const [datos, setDatos] = useState<EstadisticasDatos | null>(null)
  const [porEmpresa, setPorEmpresa] = useState<EstadisticaEmpresa[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const { filtroUsuarioId } = useSuplantacion()

  useEffect(() => {
    // Modo soporte del admin: las cifras salen de la cuenta elegida.
    const consultaCoches = supabase.from('reparaciones').select('*, vehiculos(*)')
    const consultaEmpresas = supabase.from('empresas').select('*')
    Promise.all([
      filtroUsuarioId ? consultaCoches.eq('creado_por', filtroUsuarioId) : consultaCoches,
      filtroUsuarioId ? consultaEmpresas.eq('creado_por', filtroUsuarioId) : consultaEmpresas,
      supabase.rpc('listar_colaboraciones'),
    ]).then(async ([respCoches, respEmpresas, respColab]) => {
      if (respCoches.error || respEmpresas.error) {
        setError('No se pudieron cargar los datos.')
        setCargando(false)
        return
      }

      const coches = ((respCoches.data ?? []) as ReparacionConVehiculo[]).map(aplanar)
      const empresas = (respEmpresas.data ?? []) as Entidad[]

      // Nombres de las empresas colaboradoras (no están en el catálogo empresas).
      const nombresColaboradoras = new Map<string, string>()
      for (const c of (respColab.data ?? []) as ColaboracionConContraparte[]) {
        nombresColaboradoras.set(c.contraparte_id, c.contraparte_nombre || c.contraparte_email)
      }

      // El precio de una reparación enlazada vive en su presupuesto (la fila de
      // reparación tiene precio_total nulo). Se cargan los presupuestos y se
      // vuelca su total en cada reparación para que el cálculo (que usa
      // precio_total y precio_desmontaje) vea el importe real. Igual que la lista.
      const idsPresupuesto = [...new Set(coches.map((c) => c.presupuesto_id).filter((id): id is string => !!id))]
      const totalesPorPresupuesto = new Map<string, { total_facturar: number; total_desmontaje: number }>()
      if (idsPresupuesto.length > 0) {
        const { data: presupuestos } = await supabase
          .from('presupuestos')
          .select('id, total_facturar, total_desmontaje')
          .in('id', idsPresupuesto)
        for (const p of presupuestos ?? []) {
          totalesPorPresupuesto.set(p.id, {
            total_facturar: p.total_facturar,
            total_desmontaje: p.total_desmontaje,
          })
        }
      }

      const cochesConPrecio = coches.map((c) => {
        const t = c.presupuesto_id ? totalesPorPresupuesto.get(c.presupuesto_id) : undefined
        return t ? { ...c, precio_total: t.total_facturar, precio_desmontaje: t.total_desmontaje } : c
      })

      setDatos(calcularEstadisticas(cochesConPrecio, parteReparto, impuestosPct))
      setPorEmpresa(
        calcularEstadisticasPorEmpresa(
          cochesConPrecio,
          empresas,
          nombresColaboradoras,
          parteReparto,
          impuestosPct
        )
      )
      setCargando(false)
    })
  }, [parteReparto, impuestosPct, filtroUsuarioId])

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
          <div className="stat stat-hora">
            <span>Facturación media por hora</span>
            <strong>{formatearEuros(datos.facturacionMediaPorHora)}</strong>
          </div>
          <div className="stat stat-dia">
            <span>Facturación media por día</span>
            <strong>{formatearEuros(datos.facturacionMediaPorDia)}</strong>
          </div>
          <div className="stat stat-semana">
            <span>Facturación media por semana</span>
            <strong>{formatearEuros(datos.facturacionMediaPorSemana)}</strong>
          </div>
          <div className="stat stat-mes">
            <span>Facturación media por mes</span>
            <strong>{formatearEuros(datos.facturacionMediaPorMes)}</strong>
          </div>
        </div>
      )}

      {!cargando && datos && datos.totalCoches > 0 && impuestosPct > 0 && (
        <p className="nota-campo nota-impuestos">Importes con IGI ({impuestosPct}%) incluido.</p>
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
