// De dónde salen los porcentajes de comisión al crear un presupuesto.
//
// Orden de prioridad (decidido con Pau): manda SIEMPRE la ficha del cliente. Si
// el cliente no tiene reparto configurado (los tres a 0), se usa el pactado con
// el colaborador de este presupuesto. Si tampoco hay, se queda a 0 y se ajusta a
// mano en la ficha.

import type { Reparto } from './comisionReparto'

export interface RepartoEntidad {
  comision_empresa_pct?: number | null
  comision_cliente_pct?: number | null
  comision_tecnico_pct?: number | null
}

export interface RepartoColaboracion {
  comision_tecnico_pct?: number | null
  comision_empresa_pct?: number | null
  comision_taller_pct?: number | null
}

const CERO: Reparto = { tecnico: 0, empresa: 0, taller: 0 }

function vacio(r: Reparto): boolean {
  return r.tecnico === 0 && r.empresa === 0 && r.taller === 0
}

// En la ficha del cliente la parte "taller" se llama "cliente": es el mismo
// concepto (quien trae el coche), con el nombre que usa cada pantalla.
function deCliente(cliente: RepartoEntidad | null | undefined): Reparto {
  if (!cliente) return CERO
  return {
    tecnico: cliente.comision_tecnico_pct ?? 0,
    empresa: cliente.comision_empresa_pct ?? 0,
    taller: cliente.comision_cliente_pct ?? 0,
  }
}

function deColaboracion(colab: RepartoColaboracion | null | undefined): Reparto {
  if (!colab) return CERO
  return {
    tecnico: colab.comision_tecnico_pct ?? 0,
    empresa: colab.comision_empresa_pct ?? 0,
    taller: colab.comision_taller_pct ?? 0,
  }
}

export function repartoPorDefecto(args: {
  cliente?: RepartoEntidad | null
  colaboracion?: RepartoColaboracion | null
}): Reparto {
  const delCliente = deCliente(args.cliente)
  if (!vacio(delCliente)) return delCliente

  const deColab = deColaboracion(args.colaboracion)
  if (!vacio(deColab)) return deColab

  return CERO
}
