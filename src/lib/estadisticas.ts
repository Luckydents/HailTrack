// Cálculo de estadísticas de facturación (ver ESPECIFICACIÓN — Punto 6)
//
// - Se calcula solo sobre coches con precio a facturar (los "sin presupuesto" no cuentan,
//   igual que en los totales de la lista).
// - Por hora: solo coches con horas_invertidas > 0 (numerador y denominador coherentes).
// - Por día/semana/mes: se agrupa por fecha_reparacion (la fecha real del trabajo).
// - El precio de cada coche es la parte del reparto que le toca a quien mira,
//   CON los impuestos (IGI) incluidos: es lo que se cobra de verdad.

import { calcularPrecioAFacturar, conImpuestos, type ParteReparto } from './calculo'
import type { Reparacion, Entidad } from './tipos'

export interface Estadisticas {
  totalCoches: number
  facturacionMediaPorCoche: number | null
  facturacionMediaPorHora: number | null
  facturacionMediaPorDia: number | null
  facturacionMediaPorSemana: number | null
  facturacionMediaPorMes: number | null
}

function fechaDeAgrupacion(coche: Reparacion): Date {
  // Fichas anteriores a la columna: se cae a created_at para no romper.
  return new Date(coche.fecha_reparacion ?? coche.created_at)
}

function claveDia(d: Date): string {
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
}

function claveSemana(d: Date): string {
  const inicioAno = new Date(d.getFullYear(), 0, 1)
  const dias = Math.floor((d.getTime() - inicioAno.getTime()) / 86400000)
  const semana = Math.ceil((dias + inicioAno.getDay() + 1) / 7)
  return `${d.getFullYear()}-S${semana}`
}

function claveMes(d: Date): string {
  return `${d.getFullYear()}-${d.getMonth()}`
}

// Número de días/semanas/meses distintos en los que hay coches (para las medias).
function contarPeriodos(conPrecio: { coche: Reparacion }[]): {
  dias: number
  semanas: number
  meses: number
} {
  const dias = new Set<string>()
  const semanas = new Set<string>()
  const meses = new Set<string>()
  for (const x of conPrecio) {
    const fecha = fechaDeAgrupacion(x.coche)
    dias.add(claveDia(fecha))
    semanas.add(claveSemana(fecha))
    meses.add(claveMes(fecha))
  }
  return { dias: dias.size, semanas: semanas.size, meses: meses.size }
}

export function calcularEstadisticas(
  coches: Reparacion[],
  parte: ParteReparto = 'todo',
  impuestosPct = 0
): Estadisticas {
  const conPrecio = coches
    .map((coche) => ({
      coche,
      precio: conImpuestos(calcularPrecioAFacturar(coche, parte), impuestosPct),
    }))
    .filter((x): x is { coche: Reparacion; precio: number } => x.precio != null)

  const sumaTotal = conPrecio.reduce((acc, x) => acc + x.precio, 0)
  const facturacionMediaPorCoche = conPrecio.length > 0 ? sumaTotal / conPrecio.length : null

  const conHoras = conPrecio.filter((x) => (x.coche.horas_invertidas ?? 0) > 0)
  const sumaConHoras = conHoras.reduce((acc, x) => acc + x.precio, 0)
  const horasTotales = conHoras.reduce((acc, x) => acc + (x.coche.horas_invertidas ?? 0), 0)
  const facturacionMediaPorHora = horasTotales > 0 ? sumaConHoras / horasTotales : null

  const periodos = contarPeriodos(conPrecio)

  return {
    totalCoches: coches.length,
    facturacionMediaPorCoche,
    facturacionMediaPorHora,
    facturacionMediaPorDia: periodos.dias > 0 ? sumaTotal / periodos.dias : null,
    facturacionMediaPorSemana: periodos.semanas > 0 ? sumaTotal / periodos.semanas : null,
    facturacionMediaPorMes: periodos.meses > 0 ? sumaTotal / periodos.meses : null,
  }
}

// Desglose por empresa (Punto 5 de "Cambios previos a IA y despliegue Vercel").
// Ordenado por total debido (facturado - cobrado) descendente.

export interface EstadisticaEmpresa {
  empresaId: string
  nombreEmpresa: string
  totalGenerado: number
  totalFacturado: number
  totalCobrado: number
  totalDebido: number
  facturacionMediaPorHora: number | null
  facturacionMediaPorDia: number | null
  facturacionMediaPorSemana: number | null
  facturacionMediaPorMes: number | null
  tiempoPromedioEnvioPago: number | null
}

export function calcularEstadisticasPorEmpresa(
  coches: Reparacion[],
  empresas: Entidad[],
  // Nombres de las empresas colaboradoras (contraparte_id → nombre), que no están
  // en el catálogo "empresas" sino que vienen de listar_colaboraciones.
  nombresColaboradoras: Map<string, string> = new Map(),
  parte: ParteReparto = 'todo',
  impuestosPct = 0
): EstadisticaEmpresa[] {
  const nombreDe = new Map(empresas.map((e) => [e.id, e.nombre_comercial]))
  for (const [id, nombre] of nombresColaboradoras) nombreDe.set(id, nombre)

  // Cada reparación cuenta en la empresa que paga (empresa_id) Y en la
  // colaboradora (empresa_colaboradora_id), si las hay: así las colaboradoras
  // también quedan reflejadas en el desglose.
  const porEmpresa = new Map<string, Reparacion[]>()
  for (const coche of coches) {
    const ids = [coche.empresa_id, coche.empresa_colaboradora_id].filter(
      (x): x is string => !!x
    )
    for (const id of ids) {
      const lista = porEmpresa.get(id) ?? []
      lista.push(coche)
      porEmpresa.set(id, lista)
    }
  }

  const resultado: EstadisticaEmpresa[] = []

  for (const [empresaId, cochesEmpresa] of porEmpresa) {
    const conPrecio = cochesEmpresa
      .map((coche) => ({
        coche,
        precio: conImpuestos(calcularPrecioAFacturar(coche, parte), impuestosPct),
      }))
      .filter((x): x is { coche: Reparacion; precio: number } => x.precio != null)

    let totalGenerado = 0
    let totalFacturado = 0
    let totalCobrado = 0
    for (const x of conPrecio) {
      totalGenerado += x.precio
      if (x.coche.facturado) totalFacturado += x.precio
      if (x.coche.pagado) totalCobrado += x.precio
    }
    const totalDebido = totalFacturado - totalCobrado

    const conHoras = conPrecio.filter((x) => (x.coche.horas_invertidas ?? 0) > 0)
    const sumaConHoras = conHoras.reduce((acc, x) => acc + x.precio, 0)
    const horasTotales = conHoras.reduce((acc, x) => acc + (x.coche.horas_invertidas ?? 0), 0)
    const facturacionMediaPorHora = horasTotales > 0 ? sumaConHoras / horasTotales : null

    const periodos = contarPeriodos(conPrecio)

    const conEnvioYPago = cochesEmpresa.filter((c) => c.fecha_enviado && c.fecha_pagado)
    const tiempoPromedioEnvioPago =
      conEnvioYPago.length > 0
        ? conEnvioYPago.reduce((acc, c) => {
            const diasDiff =
              (new Date(c.fecha_pagado as string).getTime() -
                new Date(c.fecha_enviado as string).getTime()) /
              86_400_000
            return acc + diasDiff
          }, 0) / conEnvioYPago.length
        : null

    resultado.push({
      empresaId,
      nombreEmpresa: nombreDe.get(empresaId) ?? 'Empresa desconocida',
      totalGenerado,
      totalFacturado,
      totalCobrado,
      totalDebido,
      facturacionMediaPorHora,
      facturacionMediaPorDia: periodos.dias > 0 ? totalGenerado / periodos.dias : null,
      facturacionMediaPorSemana: periodos.semanas > 0 ? totalGenerado / periodos.semanas : null,
      facturacionMediaPorMes: periodos.meses > 0 ? totalGenerado / periodos.meses : null,
      tiempoPromedioEnvioPago,
    })
  }

  return resultado.sort((a, b) => b.totalDebido - a.totalDebido)
}
