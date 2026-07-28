// Lógica de cálculo del precio a facturar.
//
// La base es el total del trabajo (menos el desmontaje si lo hizo otro) y sobre
// ella se aplica LA COMISIÓN DE QUIEN MIRA la ficha, tomada del reparto
// técnico/empresa/taller: cada parte ve lo que le toca cobrar. El campo suelto
// "porcentaje" que se usaba antes queda retirado.
//
// Si desmontaje_propio = sí -> comisión% x precio_total
// Si desmontaje_propio = no -> comisión% x (precio_total - precio_desmontaje)
// Sin presupuesto (precio_total null) -> no se calcula (null)

import type { Reparacion, ReparacionPlana, Rol } from './tipos'
import { repartoEfectivo, type Reparto } from './comisionReparto'

type DatosCalculo = Pick<
  Reparacion,
  | 'precio_total'
  | 'precio_desmontaje'
  | 'desmontaje_propio'
  | 'comision_tecnico_pct'
  | 'comision_empresa_pct'
  | 'comision_taller_pct'
  | 'tecnico_colaborador_id'
  | 'empresa_colaboradora_id'
>

export interface TotalesPresupuesto {
  total_facturar: number
  total_desmontaje: number
}

// Quién mira la ficha, para saber qué parte del reparto le corresponde. El rol
// "cliente" (taller) cobra la parte de taller; admin ve el total del trabajo.
export type ParteReparto = 'tecnico' | 'empresa' | 'taller' | 'todo'

export function parteDeRol(rol: Rol | null | undefined): ParteReparto {
  if (rol === 'empresa') return 'empresa'
  if (rol === 'tecnico') return 'tecnico'
  if (rol === 'cliente') return 'taller'
  return 'todo'
}

// Porcentaje que le toca a quien mira, ya con la absorción aplicada (si no hay
// técnico, su parte va a la empresa; si no hay empresa, al técnico).
export function comisionDeParte(coche: DatosCalculo, parte: ParteReparto): number {
  if (parte === 'todo') return 100

  const nominal: Reparto = {
    tecnico: coche.comision_tecnico_pct ?? 0,
    empresa: coche.comision_empresa_pct ?? 0,
    taller: coche.comision_taller_pct ?? 0,
  }
  // Quien mira SIEMPRE cuenta como presente: si soy la empresa, la parte
  // "empresa" existe aunque no haya ninguna empresa colaboradora apuntada (la
  // empresa soy yo). Sin esto, la absorción se llevaba mi propio porcentaje.
  const efectivo = repartoEfectivo(nominal, {
    hayTecnico: coche.tecnico_colaborador_id != null || parte === 'tecnico',
    hayEmpresa: coche.empresa_colaboradora_id != null || parte === 'empresa',
  })
  return efectivo[parte]
}

export function calcularPrecioAFacturar(
  coche: DatosCalculo,
  parte: ParteReparto = 'todo'
): number | null {
  if (coche.precio_total == null) return null

  const base = coche.desmontaje_propio
    ? coche.precio_total
    : coche.precio_total - (coche.precio_desmontaje ?? 0)

  return (comisionDeParte(coche, parte) / 100) * base
}

// Un presupuesto estructurado (tabla "presupuestos") manda sobre el precio
// suelto de la fila, pero su total NO es lo que se factura: es el equivalente a
// precio_total, así que pasa por la misma fórmula de arriba.
export function precioAFacturarDe(
  coche: DatosCalculo,
  presupuesto: TotalesPresupuesto | null,
  parte: ParteReparto = 'todo'
): number | null {
  if (!presupuesto) return calcularPrecioAFacturar(coche, parte)

  return calcularPrecioAFacturar(
    {
      ...coche,
      precio_total: presupuesto.total_facturar,
      precio_desmontaje: presupuesto.total_desmontaje,
    },
    parte
  )
}

// El total con impuestos (IGI) que se acaba facturando.
export function conImpuestos(base: number | null, impuestosPct: number | null): number | null {
  if (base == null) return null
  return base * (1 + (impuestosPct ?? 0) / 100)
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
