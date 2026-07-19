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

const PRIORIDAD_ESTADO: Record<EstadoPieza, number> = { salvar: 0, rsv: 1, ptp: 2, cambio: 3 }

export function impactosDeLinea(l: PresupuestoLinea): number {
  const granizo = (l.golpes_s ?? 0) + (l.golpes_m ?? 0) + (l.golpes_l ?? 0) + (l.golpes_xl ?? 0)
  return granizo > 0 ? granizo : 1
}

export interface AgregadoPanel {
  panel: string
  impactos: number
  estado: EstadoPieza
}

// Agrupa las líneas por panel, sumando impactos y quedándose con el estado más
// grave (cambio > ptp > rsv > salvar). Se usa en el esquema del coche.
export function agregarPorPanel(lineas: PresupuestoLinea[]): AgregadoPanel[] {
  const mapa = new Map<string, AgregadoPanel>()
  for (const l of lineas) {
    const est = estadoPieza(l)
    const prev = mapa.get(l.panel)
    if (prev) {
      prev.impactos += impactosDeLinea(l)
      if (PRIORIDAD_ESTADO[est] > PRIORIDAD_ESTADO[prev.estado]) prev.estado = est
    } else {
      mapa.set(l.panel, { panel: l.panel, impactos: impactosDeLinea(l), estado: est })
    }
  }
  return [...mapa.values()]
}
