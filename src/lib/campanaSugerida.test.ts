import { describe, it, expect } from 'vitest'
import { sugerirCampana, campanasQueDifieren } from './campanaSugerida'

describe('sugerirCampana', () => {
  it('respeta el valor actual si no está vacío (no autorellena)', () => {
    expect(
      sugerirCampana({ clienteCampana: 'Bélgica', empresaCampana: 'Otra', actual: 'Manual' })
    ).toEqual({ sugerida: 'Manual', conflicto: false })
  })

  it('no sugiere nada si ambas fuentes están vacías', () => {
    expect(sugerirCampana({ clienteCampana: null, empresaCampana: '', actual: '' })).toEqual({
      sugerida: null,
      conflicto: false,
    })
  })

  it('sugiere la del cliente si solo el cliente tiene', () => {
    expect(sugerirCampana({ clienteCampana: 'Bélgica', empresaCampana: null, actual: '' })).toEqual({
      sugerida: 'Bélgica',
      conflicto: false,
    })
  })

  it('sugiere la de la empresa si solo la empresa tiene', () => {
    expect(sugerirCampana({ clienteCampana: '', empresaCampana: 'Andorra', actual: '' })).toEqual({
      sugerida: 'Andorra',
      conflicto: false,
    })
  })

  it('sugiere la común si ambas coinciden', () => {
    expect(
      sugerirCampana({ clienteCampana: 'Bélgica', empresaCampana: 'Bélgica', actual: '' })
    ).toEqual({ sugerida: 'Bélgica', conflicto: false })
  })

  it('marca conflicto y no sugiere si ambas difieren', () => {
    expect(
      sugerirCampana({ clienteCampana: 'Bélgica', empresaCampana: 'Andorra', actual: '' })
    ).toEqual({ sugerida: null, conflicto: true })
  })

  it('trata espacios como vacío', () => {
    expect(sugerirCampana({ clienteCampana: '   ', empresaCampana: 'Andorra', actual: '  ' })).toEqual(
      { sugerida: 'Andorra', conflicto: false }
    )
  })
})

describe('campanasQueDifieren', () => {
  it('ninguna difiere si coinciden con la elegida', () => {
    expect(
      campanasQueDifieren({ elegida: 'Bélgica', clienteCampana: 'Bélgica', empresaCampana: 'Bélgica' })
    ).toEqual({ cliente: false, empresa: false })
  })

  it('una fuente sin campaña por defecto nunca difiere', () => {
    expect(
      campanasQueDifieren({ elegida: 'Bélgica', clienteCampana: null, empresaCampana: '' })
    ).toEqual({ cliente: false, empresa: false })
  })

  it('marca solo el cliente cuando solo el cliente difiere', () => {
    expect(
      campanasQueDifieren({ elegida: 'Manual', clienteCampana: 'Bélgica', empresaCampana: null })
    ).toEqual({ cliente: true, empresa: false })
  })

  it('marca ambas cuando ambas difieren', () => {
    expect(
      campanasQueDifieren({ elegida: 'Manual', clienteCampana: 'Bélgica', empresaCampana: 'Andorra' })
    ).toEqual({ cliente: true, empresa: true })
  })

  it('trata espacios de la elegida como vacío (todas las fuentes con campaña difieren)', () => {
    expect(
      campanasQueDifieren({ elegida: '  ', clienteCampana: 'Bélgica', empresaCampana: null })
    ).toEqual({ cliente: true, empresa: false })
  })
})
