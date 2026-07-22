import { describe, expect, it } from 'vitest'
import {
  conceptoDePresupuesto,
  decidirDestinatario,
  type PresupuestoFacturable,
} from './facturacion'

const EMPRESA_1 = 'usuario-empresa-1'
const EMPRESA_2 = 'usuario-empresa-2'
const TECNICO = 'usuario-tecnico'

function presupuesto(extra: Partial<PresupuestoFacturable> = {}): PresupuestoFacturable {
  return {
    id: 'p1',
    num_presupuesto: 'P000001',
    total_facturar: 1000,
    creado_por: EMPRESA_1,
    cliente_id: 'cliente-1',
    empresa_id: null,
    empresa_colaboradora_id: null,
    tecnico_colaborador_id: null,
    segundo_tecnico_id: null,
    origen_tipo: 'propio',
    empresa_origen_id: null,
    marca: 'Seat',
    modelo: 'Ibiza',
    matricula: '1234ABC',
    ...extra,
  }
}

describe('decidirDestinatario', () => {
  it('el dueño le factura al cliente final cuando no hay empresa pagadora', () => {
    expect(decidirDestinatario(presupuesto(), EMPRESA_1)).toEqual({
      tipo: 'cliente',
      refId: 'cliente-1',
    })
  })

  it('el dueño le factura a la empresa pagadora si la hay', () => {
    expect(decidirDestinatario(presupuesto({ empresa_id: 'empresa-x' }), EMPRESA_1)).toEqual({
      tipo: 'empresa',
      refId: 'empresa-x',
    })
  })

  it('el técnico asignado le factura a la empresa que creó el presupuesto', () => {
    const p = presupuesto({ tecnico_colaborador_id: TECNICO })
    expect(decidirDestinatario(p, TECNICO)).toEqual({ tipo: 'usuario', refId: EMPRESA_1 })
  })

  it('el segundo técnico factura igual que el primero', () => {
    const p = presupuesto({ segundo_tecnico_id: TECNICO })
    expect(decidirDestinatario(p, TECNICO)).toEqual({ tipo: 'usuario', refId: EMPRESA_1 })
  })

  // Escenario 1.5: la Empresa 1 existe pero no usa HailTrack.
  it('subcontrata en PDF: se le factura a la empresa de origen, no al cliente', () => {
    const p = presupuesto({
      origen_tipo: 'subcontrata_pdf',
      empresa_origen_id: 'empresa-origen',
      creado_por: EMPRESA_2,
    })
    expect(decidirDestinatario(p, EMPRESA_2)).toEqual({
      tipo: 'empresa_origen',
      refId: 'empresa-origen',
    })
  })

  // Escenario 1: la Empresa 1 desapareció. El cliente es ya de la Empresa 2.
  it('importado de PDF: la empresa que absorbe el trabajo le factura al cliente', () => {
    const p = presupuesto({ origen_tipo: 'importado_pdf', creado_por: EMPRESA_2 })
    expect(decidirDestinatario(p, EMPRESA_2)).toEqual({ tipo: 'cliente', refId: 'cliente-1' })
  })

  // Escenario 2: las dos empresas usan HailTrack.
  it('colaboración: la Empresa 2 le factura a la Empresa 1', () => {
    const p = presupuesto({
      origen_tipo: 'colaboracion',
      empresa_colaboradora_id: EMPRESA_2,
    })
    expect(decidirDestinatario(p, EMPRESA_2)).toEqual({ tipo: 'usuario', refId: EMPRESA_1 })
  })

  it('colaboración: la Empresa 1 sigue facturándole a su cliente', () => {
    const p = presupuesto({
      origen_tipo: 'colaboracion',
      empresa_colaboradora_id: EMPRESA_2,
    })
    expect(decidirDestinatario(p, EMPRESA_1)).toEqual({ tipo: 'cliente', refId: 'cliente-1' })
  })

  it('colaboración: el técnico de la Empresa 2 le factura a la Empresa 2', () => {
    const p = presupuesto({
      origen_tipo: 'colaboracion',
      empresa_colaboradora_id: EMPRESA_2,
      tecnico_colaborador_id: TECNICO,
    })
    expect(decidirDestinatario(p, TECNICO)).toEqual({ tipo: 'usuario', refId: EMPRESA_2 })
  })

  it('sin usuario identificado cae al criterio del dueño', () => {
    expect(decidirDestinatario(presupuesto({ empresa_id: 'e' }), null)).toEqual({
      tipo: 'empresa',
      refId: 'e',
    })
  })
})

describe('conceptoDePresupuesto', () => {
  it('usa el formato acordado', () => {
    expect(conceptoDePresupuesto(presupuesto())).toBe(
      'Presupuesto Nº P000001 - Seat Ibiza - Matrícula: 1234ABC'
    )
  })

  it('omite los tramos vacíos en vez de dejar guiones sueltos', () => {
    expect(
      conceptoDePresupuesto(presupuesto({ marca: null, modelo: null, matricula: '  ' }))
    ).toBe('Presupuesto Nº P000001')
  })
})
