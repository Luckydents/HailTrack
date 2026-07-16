import { describe, it, expect } from 'vitest'
import {
  calcularNivelSugerido,
  precioNivel,
  precioDesmontaje,
  porcentajeExtras,
  extrasVacios,
  factorPtp,
  porcentajeIntensidad,
  porcentajeDescuentoNombrado,
} from './precioGolpes'

describe('calcularNivelSugerido', () => {
  it('mapea el tamaño a su nivel base', () => {
    expect(calcularNivelSugerido({ tamano: 'pequeno' })).toBe(1)
    expect(calcularNivelSugerido({ tamano: 'mediano' })).toBe(2)
    expect(calcularNivelSugerido({ tamano: 'grande' })).toBe(3)
    expect(calcularNivelSugerido({ tamano: 'muy_grande' })).toBe(4)
  })
})

describe('precioNivel', () => {
  it('N1 = 150', () => {
    expect(precioNivel({ nivel: 1, horasAdicionales: 0 })).toBe(150)
  })

  it('N2 = 250', () => {
    expect(precioNivel({ nivel: 2, horasAdicionales: 0 })).toBe(250)
  })

  it('N3 = 350', () => {
    expect(precioNivel({ nivel: 3, horasAdicionales: 0 })).toBe(350)
  })

  it('N4 = 550 base, +100 por hora adicional', () => {
    expect(precioNivel({ nivel: 4, horasAdicionales: 0 })).toBe(550)
    expect(precioNivel({ nivel: 4, horasAdicionales: 2 })).toBe(750)
  })
})

describe('precioDesmontaje', () => {
  it('cada nivel su importe', () => {
    expect(precioDesmontaje('ninguno')).toBe(0)
    expect(precioDesmontaje('simple')).toBe(40)
    expect(precioDesmontaje('parcial')).toBe(80)
    expect(precioDesmontaje('plus')).toBe(120)
    expect(precioDesmontaje('completo')).toBe(160)
    expect(precioDesmontaje('extraordinario')).toBe(250)
  })
})

describe('porcentajeExtras', () => {
  it('sin extras es 0', () => {
    expect(porcentajeExtras(extrasVacios())).toBe(0)
  })

  it('cada extra suma su porcentaje', () => {
    expect(porcentajeExtras({ ...extrasVacios(), aluminio: true })).toBe(25)
    expect(porcentajeExtras({ ...extrasVacios(), gprOnly: true })).toBe(20)
    expect(porcentajeExtras({ ...extrasVacios(), soloVarilla: true })).toBe(20)
    expect(porcentajeExtras({ ...extrasVacios(), estirado: true })).toBe(20)
    expect(porcentajeExtras({ ...extrasVacios(), accesoTecnico: true })).toBe(5)
    expect(porcentajeExtras({ ...extrasVacios(), dobleChapa: true })).toBe(15)
    expect(porcentajeExtras({ ...extrasVacios(), aislamientoAcustico: true })).toBe(15)
  })

  it('línea/nervio suma según su gravedad', () => {
    expect(porcentajeExtras({ ...extrasVacios(), lineaNervio: 'leve' })).toBe(5)
    expect(porcentajeExtras({ ...extrasVacios(), lineaNervio: 'medio' })).toBe(10)
    expect(porcentajeExtras({ ...extrasVacios(), lineaNervio: 'grave' })).toBe(15)
  })

  it('los extras son acumulables (se suman)', () => {
    expect(
      porcentajeExtras({
        ...extrasVacios(),
        aluminio: true,
        estirado: true,
        lineaNervio: 'medio',
      })
    ).toBe(55)
  })
})

describe('factorPtp', () => {
  it('sin PTP es 1, con PTP 0.85 (-15%)', () => {
    expect(factorPtp(extrasVacios())).toBe(1)
    expect(factorPtp({ ...extrasVacios(), ptp: true })).toBe(0.85)
  })

  it('RSV no cambia el factor', () => {
    expect(factorPtp({ ...extrasVacios(), rsv: true })).toBe(1)
  })
})

describe('porcentajeIntensidad', () => {
  it('leve y normal 0, clavado 15, dificultad extraordinaria 20', () => {
    expect(porcentajeIntensidad('leve')).toBe(0)
    expect(porcentajeIntensidad('normal')).toBe(0)
    expect(porcentajeIntensidad('clavado')).toBe(15)
    expect(porcentajeIntensidad('dificultad_extraordinaria')).toBe(20)
  })
})

describe('porcentajeDescuentoNombrado', () => {
  it('compra-venta -20, referidos -5, ninguno 0', () => {
    expect(porcentajeDescuentoNombrado('compra_venta')).toBe(20)
    expect(porcentajeDescuentoNombrado('referidos')).toBe(5)
    expect(porcentajeDescuentoNombrado('ninguno')).toBe(0)
  })
})
