import { describe, it, expect } from 'vitest'
import { dimensionesImagen } from './imagenes'

// Construye la cabecera mínima de un PNG con IHDR (firma + longitud + "IHDR" +
// ancho/alto big-endian). Suficiente para dimensionesImagen, que solo lee bytes.
function cabeceraPng(w: number, h: number): Uint8Array {
  const b = new Uint8Array(24)
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0) // firma
  b.set([0x49, 0x48, 0x44, 0x52], 12) // "IHDR"
  b[16] = (w >>> 24) & 0xff
  b[17] = (w >>> 16) & 0xff
  b[18] = (w >>> 8) & 0xff
  b[19] = w & 0xff
  b[20] = (h >>> 24) & 0xff
  b[21] = (h >>> 16) & 0xff
  b[22] = (h >>> 8) & 0xff
  b[23] = h & 0xff
  return b
}

// JPEG mínimo: SOI + segmento APP0 corto + marcador SOF0 con alto/ancho.
function cabeceraJpeg(w: number, h: number): Uint8Array {
  return new Uint8Array([
    0xff, 0xd8, // SOI
    0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, // APP0 de longitud 4 (2 bytes de datos)
    0xff, 0xc0, 0x00, 0x11, 0x08, // SOF0, longitud, precisión
    (h >> 8) & 0xff, h & 0xff,
    (w >> 8) & 0xff, w & 0xff,
    0x03, // nº de componentes (relleno)
  ])
}

describe('dimensionesImagen', () => {
  it('lee dimensiones de un PNG', () => {
    expect(dimensionesImagen(cabeceraPng(12423, 12364))).toEqual({ w: 12423, h: 12364 })
  })

  it('lee dimensiones de un JPEG', () => {
    expect(dimensionesImagen(cabeceraJpeg(4000, 3000))).toEqual({ w: 4000, h: 3000 })
  })

  it('devuelve null si no reconoce el formato', () => {
    expect(dimensionesImagen(new Uint8Array([1, 2, 3, 4, 5]))).toBeNull()
  })
})
