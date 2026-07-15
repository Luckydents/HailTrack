import { describe, it, expect } from 'vitest'
import { calcularNivelSugerido, precioNivel } from './precioGolpes'

describe('calcularNivelSugerido', () => {
  it('mapea el tamaño a su nivel base', () => {
    expect(calcularNivelSugerido({ tamano: 'pequeno', clavado: false, numGolpes: 1 })).toBe(1)
    expect(calcularNivelSugerido({ tamano: 'mediano', clavado: false, numGolpes: 1 })).toBe(2)
    expect(calcularNivelSugerido({ tamano: 'grande', clavado: false, numGolpes: 1 })).toBe(3)
    expect(calcularNivelSugerido({ tamano: 'muy_grande', clavado: false, numGolpes: 1 })).toBe(4)
  })

  it('sube N1 a N2 si el golpe está clavado', () => {
    expect(calcularNivelSugerido({ tamano: 'pequeno', clavado: true, numGolpes: 1 })).toBe(2)
  })

  it('no baja de nivel por estar clavado en niveles altos', () => {
    expect(calcularNivelSugerido({ tamano: 'grande', clavado: true, numGolpes: 1 })).toBe(3)
  })

  it('sube un nivel con más de 3 golpes en la pieza', () => {
    expect(calcularNivelSugerido({ tamano: 'pequeno', clavado: false, numGolpes: 4 })).toBe(2)
    expect(calcularNivelSugerido({ tamano: 'mediano', clavado: false, numGolpes: 4 })).toBe(3)
  })

  it('permite hasta 3 golpes sencillos en N1 sin subir', () => {
    expect(calcularNivelSugerido({ tamano: 'pequeno', clavado: false, numGolpes: 3 })).toBe(1)
  })

  it('nunca pasa de N4', () => {
    expect(calcularNivelSugerido({ tamano: 'muy_grande', clavado: false, numGolpes: 10 })).toBe(4)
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
