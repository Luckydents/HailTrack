import { describe, expect, it } from 'vitest'
import { modoDeBorrado } from './borrarReparacion'

const EMPRESA = 'usuario-empresa'
const TECNICO = 'usuario-tecnico'
const COLABORADORA = 'usuario-empresa-2'

function rep(extra: Partial<Parameters<typeof modoDeBorrado>[0]> = {}) {
  return {
    creado_por: EMPRESA,
    tecnico_colaborador_id: null,
    empresa_colaboradora_id: null,
    oculta_creador: false,
    oculta_tecnico: false,
    ...extra,
  }
}

describe('modoDeBorrado', () => {
  it('dueño único: se borra de verdad', () => {
    expect(modoDeBorrado(rep(), EMPRESA)).toBe('definitivo')
  })

  // El caso de TEST-SNAP-0718: solo figuras como empresa colaboradora.
  it('empresa colaboradora: solo se quita de su lista', () => {
    const r = rep({ empresa_colaboradora_id: COLABORADORA })
    expect(modoDeBorrado(r, COLABORADORA)).toBe('oculta')
  })

  it('compartida con técnico: el creador solo oculta su lado', () => {
    const r = rep({ tecnico_colaborador_id: TECNICO })
    expect(modoDeBorrado(r, EMPRESA)).toBe('oculta')
  })

  it('compartida con técnico: el técnico solo oculta su lado', () => {
    const r = rep({ tecnico_colaborador_id: TECNICO })
    expect(modoDeBorrado(r, TECNICO)).toBe('oculta')
  })

  it('si el técnico ya la borró, el creador la borra de verdad', () => {
    const r = rep({ tecnico_colaborador_id: TECNICO, oculta_tecnico: true })
    expect(modoDeBorrado(r, EMPRESA)).toBe('definitivo')
  })

  it('si el creador ya la borró, el técnico la borra de verdad', () => {
    const r = rep({ tecnico_colaborador_id: TECNICO, oculta_creador: true })
    expect(modoDeBorrado(r, TECNICO)).toBe('definitivo')
  })

  it('el creador manda sobre la empresa colaboradora: si es suya y no hay técnico, borra', () => {
    const r = rep({ empresa_colaboradora_id: COLABORADORA })
    expect(modoDeBorrado(r, EMPRESA)).toBe('definitivo')
  })
})
