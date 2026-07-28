import { describe, it, expect } from 'vitest'
import {
  calcularPrecioAFacturar,
  comisionDeParte,
  conImpuestos,
  parteDeRol,
  precioAFacturarDe,
} from './calculo'

// Reparación tipo: la del caso real de Pau (presupuesto LKY000001, 1350 € y la
// empresa con el 80%).
const base = {
  precio_total: 1350,
  precio_desmontaje: 0,
  desmontaje_propio: true,
  comision_tecnico_pct: 20,
  comision_empresa_pct: 80,
  comision_taller_pct: 0,
  tecnico_colaborador_id: 'tec-1',
  empresa_colaboradora_id: 'emp-1',
}

describe('parteDeRol', () => {
  it('mapea cada rol con su parte del reparto', () => {
    expect(parteDeRol('empresa')).toBe('empresa')
    expect(parteDeRol('tecnico')).toBe('tecnico')
    expect(parteDeRol('cliente')).toBe('taller')
  })

  it('admin y desconocidos ven el total del trabajo', () => {
    expect(parteDeRol('admin')).toBe('todo')
    expect(parteDeRol(null)).toBe('todo')
  })
})

describe('comisionDeParte', () => {
  it('devuelve la comisión nominal cuando están las dos partes', () => {
    expect(comisionDeParte(base, 'empresa')).toBe(80)
    expect(comisionDeParte(base, 'tecnico')).toBe(20)
  })

  it('sin técnico colaborador, la empresa absorbe su parte', () => {
    const sinTecnico = { ...base, tecnico_colaborador_id: null }
    expect(comisionDeParte(sinTecnico, 'empresa')).toBe(100)
  })

  it('sin empresa colaboradora, el técnico absorbe su parte', () => {
    const sinEmpresa = { ...base, empresa_colaboradora_id: null }
    expect(comisionDeParte(sinEmpresa, 'tecnico')).toBe(100)
  })

  // El caso real de Pau: empresa creadora sin empresa colaboradora apuntada.
  // Su parte NO se absorbe: la empresa es él.
  it('quien mira cuenta como presente aunque no haya colaboradora', () => {
    const solaEmpresa = {
      ...base,
      empresa_colaboradora_id: null,
      tecnico_colaborador_id: null,
      comision_empresa_pct: 80,
      comision_taller_pct: 20,
      comision_tecnico_pct: 0,
    }
    expect(comisionDeParte(solaEmpresa, 'empresa')).toBe(80)
    expect(comisionDeParte(solaEmpresa, 'taller')).toBe(20)
  })

  it('"todo" es el 100% del trabajo', () => {
    expect(comisionDeParte(base, 'todo')).toBe(100)
  })
})

describe('calcularPrecioAFacturar', () => {
  it('aplica la comisión de la parte que mira', () => {
    expect(calcularPrecioAFacturar(base, 'empresa')).toBe(1080)
    expect(calcularPrecioAFacturar(base, 'tecnico')).toBe(270)
  })

  it('descuenta el desmontaje si lo hizo otro', () => {
    const ajeno = { ...base, desmontaje_propio: false, precio_desmontaje: 350 }
    expect(calcularPrecioAFacturar(ajeno, 'empresa')).toBe(800)
  })

  it('sin precio no se calcula', () => {
    expect(calcularPrecioAFacturar({ ...base, precio_total: null }, 'empresa')).toBeNull()
  })
})

describe('precioAFacturarDe', () => {
  it('el presupuesto enlazado manda sobre el precio suelto', () => {
    const reparacion = { ...base, precio_total: 10, precio_desmontaje: 0 }
    const precio = precioAFacturarDe(
      reparacion,
      { total_facturar: 1350, total_desmontaje: 0 },
      'empresa'
    )
    expect(precio).toBe(1080)
  })
})

describe('conImpuestos', () => {
  it('suma el IGI al precio a facturar (caso real: 1080 + 4,5%)', () => {
    expect(conImpuestos(1080, 4.5)).toBeCloseTo(1128.6, 2)
  })

  it('sin base no hay total', () => {
    expect(conImpuestos(null, 4.5)).toBeNull()
  })
})
