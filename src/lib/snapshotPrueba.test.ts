import { describe, it, expect } from 'vitest'
import { snapshotDeEntidad, entidadDesdeSnapshot, snapshotDeColaboradora } from './snapshotPrueba'
import type { Entidad } from './tipos'

const cliente: Entidad = {
  id: 'c1', created_at: '2026-07-18', nombre: 'Juan', nombre_comercial: 'Taller Juan',
  mostrar_nombre_comercial: true, nombre_fiscal: 'Juan SL',
  datos_fiscales: { calle: 'Mayor 1', ciudad: 'Reus' }, porcentaje: 50, usuario_id: null,
} as unknown as Entidad

describe('snapshotDeEntidad', () => {
  it('devuelve null si la entidad es null', () => {
    expect(snapshotDeEntidad(null)).toBeNull()
  })
  it('copia los datos del cliente (incluye datos fiscales)', () => {
    const s = snapshotDeEntidad(cliente)
    expect(s?.nombre_comercial).toBe('Taller Juan')
    expect(s?.datos_fiscales?.ciudad).toBe('Reus')
  })
})

describe('entidadDesdeSnapshot', () => {
  it('reconstruye una Entidad desde el jsonb', () => {
    const s = snapshotDeEntidad(cliente)
    const e = entidadDesdeSnapshot(s)
    expect(e?.nombre_comercial).toBe('Taller Juan')
  })
  it('null si el snapshot es null/indefinido', () => {
    expect(entidadDesdeSnapshot(null)).toBeNull()
    expect(entidadDesdeSnapshot(undefined)).toBeNull()
  })
})

describe('snapshotDeColaboradora', () => {
  it('null si es null', () => {
    expect(snapshotDeColaboradora(null)).toBeNull()
  })
  it('extrae identidad de la contraparte', () => {
    const s = snapshotDeColaboradora({
      contraparte_id: 'b1', contraparte_nombre: 'Empresa B', contraparte_nombre_comercial: 'B Com',
      contraparte_nombre_fiscal: 'B SL', contraparte_nombre_personal: null, contraparte_email: 'b@b.com',
      contraparte_rol: 'empresa',
    } as never)
    expect(s?.contraparte_id).toBe('b1')
    expect(s?.nombre_comercial).toBe('B Com')
    expect(s?.email).toBe('b@b.com')
  })
})
