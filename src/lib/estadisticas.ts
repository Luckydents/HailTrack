// Cálculo de estadísticas de facturación (ver ESPECIFICACIÓN — Punto 6)
//
// - Se calcula solo sobre coches con precio a facturar (los "sin presupuesto" no cuentan,
//   igual que en los totales de la lista).
// - Por hora: solo coches con hora_inicio Y hora_fin (numerador y denominador coherentes).
// - Por día/semana/mes: se agrupa por hora_inicio si existe, o por created_at si no.

import { calcularPrecioAFacturar } from './calculo'
import type { Coche, Entidad } from './tipos'

export interface Estadisticas {
  totalCoches: number
  facturacionMediaPorCoche: number | null
  facturacionMediaPorHora: number | null
  facturacionMediaPorDia: number | null
  facturacionMediaPorSemana: number | null
  facturacionMediaPorMes: number | null
}

function fechaDeAgrupacion(coche: Coche): Date {
  return new Date(coche.hora_inicio ?? coche.created_at)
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

export function calcularEstadisticas(coches: Coche[]): Estadisticas {
  const conPrecio = coches
    .map((coche) => ({ coche, precio: calcularPrecioAFacturar(coche) }))
    .filter((x): x is { coche: Coche; precio: number } => x.precio != null)

  const sumaTotal = conPrecio.reduce((acc, x) => acc + x.precio, 0)
  const facturacionMediaPorCoche = conPrecio.length > 0 ? sumaTotal / conPrecio.length : null

  const conHoras = conPrecio.filter((x) => x.coche.hora_inicio && x.coche.hora_fin)
  const sumaConHoras = conHoras.reduce((acc, x) => acc + x.precio, 0)
  const horasTotales = conHoras.reduce((acc, x) => {
    const ms = new Date(x.coche.hora_fin as string).getTime() - new Date(x.coche.hora_inicio as string).getTime()
    return acc + ms / 3_600_000
  }, 0)
  const facturacionMediaPorHora = horasTotales > 0 ? sumaConHoras / horasTotales : null

  const dias = new Set<string>()
  const semanas = new Set<string>()
  const meses = new Set<string>()
  for (const x of conPrecio) {
    const fecha = fechaDeAgrupacion(x.coche)
    dias.add(claveDia(fecha))
    semanas.add(claveSemana(fecha))
    meses.add(claveMes(fecha))
  }

  return {
    totalCoches: coches.length,
    facturacionMediaPorCoche,
    facturacionMediaPorHora,
    facturacionMediaPorDia: dias.size > 0 ? sumaTotal / dias.size : null,
    facturacionMediaPorSemana: semanas.size > 0 ? sumaTotal / semanas.size : null,
    facturacionMediaPorMes: meses.size > 0 ? sumaTotal / meses.size : null,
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
  coches: Coche[],
  empresas: Entidad[]
): EstadisticaEmpresa[] {
  const nombreDe = new Map(empresas.map((e) => [e.id, e.nombre_comercial]))

  const porEmpresa = new Map<string, Coche[]>()
  for (const coche of coches) {
    if (!coche.empresa_id) continue
    const lista = porEmpresa.get(coche.empresa_id) ?? []
    lista.push(coche)
    porEmpresa.set(coche.empresa_id, lista)
  }

  const resultado: EstadisticaEmpresa[] = []

  for (const [empresaId, cochesEmpresa] of porEmpresa) {
    const conPrecio = cochesEmpresa
      .map((coche) => ({ coche, precio: calcularPrecioAFacturar(coche) }))
      .filter((x): x is { coche: Coche; precio: number } => x.precio != null)

    let totalGenerado = 0
    let totalFacturado = 0
    let totalCobrado = 0
    for (const x of conPrecio) {
      totalGenerado += x.precio
      if (x.coche.facturado) totalFacturado += x.precio
      if (x.coche.pagado) totalCobrado += x.precio
    }
    const totalDebido = totalFacturado - totalCobrado

    const conHoras = conPrecio.filter((x) => x.coche.hora_inicio && x.coche.hora_fin)
    const sumaConHoras = conHoras.reduce((acc, x) => acc + x.precio, 0)
    const horasTotales = conHoras.reduce((acc, x) => {
      const ms =
        new Date(x.coche.hora_fin as string).getTime() -
        new Date(x.coche.hora_inicio as string).getTime()
      return acc + ms / 3_600_000
    }, 0)
    const facturacionMediaPorHora = horasTotales > 0 ? sumaConHoras / horasTotales : null

    const dias = new Set<string>()
    const semanas = new Set<string>()
    const meses = new Set<string>()
    for (const x of conPrecio) {
      const fecha = fechaDeAgrupacion(x.coche)
      dias.add(claveDia(fecha))
      semanas.add(claveSemana(fecha))
      meses.add(claveMes(fecha))
    }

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
      facturacionMediaPorDia: dias.size > 0 ? totalGenerado / dias.size : null,
      facturacionMediaPorSemana: semanas.size > 0 ? totalGenerado / semanas.size : null,
      facturacionMediaPorMes: meses.size > 0 ? totalGenerado / meses.size : null,
      tiempoPromedioEnvioPago,
    })
  }

  return resultado.sort((a, b) => b.totalDebido - a.totalDebido)
}
