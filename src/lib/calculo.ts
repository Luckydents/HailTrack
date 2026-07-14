// Lógica de cálculo del precio a facturar (ESPECIFICACIÓN, sección 5 — validada por Pau, no modificar)
//
// Si desmontaje_propio = sí -> porcentaje% x precio_total
// Si desmontaje_propio = no -> porcentaje% x (precio_total - precio_desmontaje)
// Sin presupuesto (precio_total null) -> no se calcula (null)

import type { Reparacion, ReparacionPlana } from './tipos'

type DatosCalculo = Pick<
  Reparacion,
  'precio_total' | 'precio_desmontaje' | 'desmontaje_propio' | 'porcentaje'
>

export interface TotalesPresupuesto {
  total_facturar: number
  total_desmontaje: number
}

export function calcularPrecioAFacturar(coche: DatosCalculo): number | null {
  if (coche.precio_total == null) return null

  const base = coche.desmontaje_propio
    ? coche.precio_total
    : coche.precio_total - (coche.precio_desmontaje ?? 0)

  return (coche.porcentaje / 100) * base
}

// Un presupuesto estructurado (tabla "presupuestos") manda sobre el precio
// suelto de la fila, pero su total NO es lo que se factura: es el equivalente a
// precio_total, así que pasa por la misma fórmula de arriba. Antes se mostraba
// tal cual, saltándose el porcentaje y el desmontaje.
export function precioAFacturarDe(
  coche: DatosCalculo,
  presupuesto: TotalesPresupuesto | null
): number | null {
  if (!presupuesto) return calcularPrecioAFacturar(coche)

  return calcularPrecioAFacturar({
    precio_total: presupuesto.total_facturar,
    precio_desmontaje: presupuesto.total_desmontaje,
    desmontaje_propio: coche.desmontaje_propio,
    porcentaje: coche.porcentaje,
  })
}

export function formatearEuros(valor: number | null): string {
  if (valor == null) return '—'
  return valor.toLocaleString('es-ES', { style: 'currency', currency: 'EUR' })
}

export interface Totales {
  generado: number
  noFacturado: number
  facturado: number
  cobrado: number
  porCobrar: number
  sinPresupuesto: number
}

export function calcularTotales(
  coches: ReparacionPlana[],
  obtenerPrecio: (coche: ReparacionPlana) => number | null = calcularPrecioAFacturar
): Totales {
  let generado = 0
  let noFacturado = 0
  let facturado = 0
  let cobrado = 0
  let sinPresupuesto = 0

  for (const coche of coches) {
    const precio = obtenerPrecio(coche)
    if (precio == null) {
      sinPresupuesto++
      continue
    }
    generado += precio
    if (coche.facturado) facturado += precio
    else noFacturado += precio
    if (coche.pagado) cobrado += precio
  }

  return { generado, noFacturado, facturado, cobrado, porCobrar: facturado - cobrado, sinPresupuesto }
}
