import { describe, it, expect } from 'vitest'
import {
  calcularNivelSugerido,
  precioNivel,
  porcentajeExtras,
  extrasVacios,
  porcentajeIntensidad,
  porcentajeDescuentoNombrado,
} from './precioGolpes'

describe('calcularNivelSugerido', () => {
  it('mapea el tamaño a su nivel base', () => {
    expect(calcularNivelSugerido({ tamano: 'pequeno', intensidad: 'normal' })).toBe(1)
    expect(calcularNivelSugerido({ tamano: 'mediano', intensidad: 'normal' })).toBe(2)
    expect(calcularNivelSugerido({ tamano: 'grande', intensidad: 'normal' })).toBe(3)
    expect(calcularNivelSugerido({ tamano: 'muy_grande', intensidad: 'normal' })).toBe(4)
  })

  it('sube N1 a N2 si es clavado o dificultad extraordinaria', () => {
    expect(calcularNivelSugerido({ tamano: 'pequeno', intensidad: 'clavado' })).toBe(2)
    expect(calcularNivelSugerido({ tamano: 'pequeno', intensidad: 'dificultad_extraordinaria' })).toBe(2)
  })

  it('leve/normal no suben el nivel', () => {
    expect(calcularNivelSugerido({ tamano: 'pequeno', intensidad: 'leve' })).toBe(1)
  })

  it('no baja de nivel por la intensidad en niveles altos', () => {
    expect(calcularNivelSugerido({ tamano: 'grande', intensidad: 'clavado' })).toBe(3)
  })
})

describe('precioNivel', () => {
  it('N1 = 150', () => {
    expect(precioNivel({ nivel: 1, acceso: 'buen_acceso', horasAdicionales: 0 })).toBe(150)
  })

  it('N2 = 250 con buen acceso', () => {
    expect(precioNivel({ nivel: 2, acceso: 'buen_acceso', horasAdicionales: 0 })).toBe(250)
  })

  it('N2 = 300 con panelado interior o acceso complejo', () => {
    expect(precioNivel({ nivel: 2, acceso: 'panelado_interior', horasAdicionales: 0 })).toBe(300)
    expect(precioNivel({ nivel: 2, acceso: 'complejo', horasAdicionales: 0 })).toBe(300)
  })

  it('N3 = 450 sea cual sea el acceso', () => {
    expect(precioNivel({ nivel: 3, acceso: 'complejo', horasAdicionales: 0 })).toBe(450)
  })

  it('N4 = 550 base, +100 por hora adicional', () => {
    expect(precioNivel({ nivel: 4, acceso: 'buen_acceso', horasAdicionales: 0 })).toBe(550)
    expect(precioNivel({ nivel: 4, acceso: 'buen_acceso', horasAdicionales: 2 })).toBe(750)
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
