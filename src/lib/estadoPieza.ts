import type { PresupuestoLinea } from './tipos'

// Estado de una pieza según lo que hay que hacerle. Se muestra por pieza en el
// PDF y en la ficha del presupuesto, y da el color del indicador en el esquema
// del coche. Prioridad: cambio > pintura (PTP) > reserva (RSV) > salvar.
export type EstadoPieza = 'salvar' | 'ptp' | 'rsv' | 'cambio'

export const ESTADO_PIEZA_ETIQUETA: Record<EstadoPieza, string> = {
  salvar: 'SALVAR',
  ptp: 'PTP',
  rsv: 'RSV',
  cambio: 'CAMBIO',
}

// Verde = salvar, amarillo = reserva de pintura, naranja = a pintura, rojo = cambio.
export const ESTADO_PIEZA_COLOR: Record<EstadoPieza, string> = {
  salvar: '#22c55e',
  rsv: '#eab308',
  ptp: '#f97316',
  cambio: '#ef4444',
}

export function estadoPieza(l: PresupuestoLinea): EstadoPieza {
  if (l.es_cambio_pieza) return 'cambio'
  // PTP en granizo = factor_push_to_paint; en golpes = extra_ptp.
  if (l.factor_push_to_paint || l.extra_ptp) return 'ptp'
  if (l.rsv) return 'rsv'
  return 'salvar'
}

export function etiquetaEstadoPieza(l: PresupuestoLinea): string {
  return ESTADO_PIEZA_ETIQUETA[estadoPieza(l)]
}
