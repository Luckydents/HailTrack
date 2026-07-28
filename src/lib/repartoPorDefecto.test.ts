import { describe, it, expect } from 'vitest'
import { repartoPorDefecto } from './repartoPorDefecto'

const clienteConReparto = {
  comision_empresa_pct: 70,
  comision_cliente_pct: 10,
  comision_tecnico_pct: 20,
}

const colaboracion = {
  comision_tecnico_pct: 40,
  comision_empresa_pct: 50,
  comision_taller_pct: 10,
}

describe('repartoPorDefecto', () => {
  it('manda la ficha del cliente cuando tiene reparto', () => {
    expect(repartoPorDefecto({ cliente: clienteConReparto, colaboracion })).toEqual({
      tecnico: 20,
      empresa: 70,
      taller: 10,
    })
  })

  it('cae al reparto de la colaboración si el cliente está a cero', () => {
    const clienteVacio = {
      comision_empresa_pct: 0,
      comision_cliente_pct: 0,
      comision_tecnico_pct: 0,
    }
    expect(repartoPorDefecto({ cliente: clienteVacio, colaboracion })).toEqual({
      tecnico: 40,
      empresa: 50,
      taller: 10,
    })
  })

  it('sin cliente ni colaboración se queda a cero', () => {
    expect(repartoPorDefecto({})).toEqual({ tecnico: 0, empresa: 0, taller: 0 })
  })

  it('la parte "cliente" de la ficha es la parte "taller" del presupuesto', () => {
    const soloCliente = {
      comision_empresa_pct: 0,
      comision_cliente_pct: 100,
      comision_tecnico_pct: 0,
    }
    expect(repartoPorDefecto({ cliente: soloCliente }).taller).toBe(100)
  })
})
