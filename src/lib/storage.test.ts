import { describe, it, expect } from 'vitest'
import { rutaConDueno, duenoDeRuta } from './storage'

const UID = '521fa382-bc62-41ae-804e-60260e9e8029'

describe('rutaConDueno', () => {
  it('antepone el id del dueño', () => {
    expect(rutaConDueno(UID, 'reparaciones/abc/frontal.jpg')).toBe(
      `${UID}/reparaciones/abc/frontal.jpg`
    )
  })

  it('no duplica el dueño si la ruta ya lo lleva', () => {
    const ya = `${UID}/perfiles/logo.png`
    expect(rutaConDueno(UID, ya)).toBe(ya)
  })

  it('limpia barras sobrantes', () => {
    expect(rutaConDueno(UID, '/adjuntos/abc/foto.jpg')).toBe(`${UID}/adjuntos/abc/foto.jpg`)
  })
})

describe('duenoDeRuta', () => {
  it('devuelve el primer segmento cuando es un uuid', () => {
    expect(duenoDeRuta(`${UID}/reparaciones/abc/frontal.jpg`)).toBe(UID)
  })

  it('devuelve null en una ruta del formato viejo', () => {
    expect(duenoDeRuta('reparaciones/abc/frontal.jpg')).toBeNull()
  })
})
