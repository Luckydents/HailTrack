import { describe, it, expect } from 'vitest'
import { repartoEfectivo, sumaReparto, repartoCuadra } from './comisionReparto'

describe('repartoEfectivo', () => {
  it('deja el reparto igual cuando están las 3 partes', () => {
    const r = repartoEfectivo(
      { tecnico: 50, empresa: 15, taller: 35 },
      { hayTecnico: true, hayEmpresa: true }
    )
    expect(r).toEqual({ tecnico: 50, empresa: 15, taller: 35 })
  })

  it('el técnico absorbe la empresa cuando no hay empresa', () => {
    const r = repartoEfectivo(
      { tecnico: 50, empresa: 15, taller: 35 },
      { hayTecnico: true, hayEmpresa: false }
    )
    expect(r).toEqual({ tecnico: 65, empresa: 0, taller: 35 })
  })

  it('la empresa absorbe al técnico cuando no hay técnico', () => {
    const r = repartoEfectivo(
      { tecnico: 50, empresa: 15, taller: 35 },
      { hayTecnico: false, hayEmpresa: true }
    )
    expect(r).toEqual({ tecnico: 0, empresa: 65, taller: 35 })
  })

  it('técnico solo (sin empresa) se queda con el 100 menos el taller', () => {
    const r = repartoEfectivo(
      { tecnico: 65, empresa: 0, taller: 35 },
      { hayTecnico: true, hayEmpresa: false }
    )
    expect(r).toEqual({ tecnico: 65, empresa: 0, taller: 35 })
  })
})

describe('sumaReparto', () => {
  it('suma las 3 cuando están presentes', () => {
    expect(
      sumaReparto({ tecnico: 50, empresa: 15, taller: 35 }, { hayTecnico: true, hayEmpresa: true })
    ).toBe(100)
  })

  it('ignora la empresa ausente', () => {
    expect(
      sumaReparto({ tecnico: 65, empresa: 15, taller: 35 }, { hayTecnico: true, hayEmpresa: false })
    ).toBe(100)
  })

  it('ignora el técnico ausente', () => {
    expect(
      sumaReparto({ tecnico: 50, empresa: 65, taller: 35 }, { hayTecnico: false, hayEmpresa: true })
    ).toBe(100)
  })
})

describe('repartoCuadra', () => {
  it('cuadra si suma 100', () => {
    expect(
      repartoCuadra({ tecnico: 50, empresa: 15, taller: 35 }, { hayTecnico: true, hayEmpresa: true })
    ).toBe(true)
  })

  it('no cuadra si no suma 100', () => {
    expect(
      repartoCuadra({ tecnico: 50, empresa: 20, taller: 35 }, { hayTecnico: true, hayEmpresa: true })
    ).toBe(false)
  })

  it('tolera pequeños decimales', () => {
    expect(
      repartoCuadra(
        { tecnico: 33.33, empresa: 33.33, taller: 33.34 },
        { hayTecnico: true, hayEmpresa: true }
      )
    ).toBe(true)
  })
})
