import type { ColaboracionConContraparte, Entidad, Rol } from './tipos'

export interface EmpresaColaboradoraSnapshot {
  contraparte_id: string
  nombre: string | null
  nombre_comercial: string | null
  nombre_fiscal: string | null
  nombre_personal: string | null
  email: string
  rol: Rol
}

// Copia plana serializable de la entidad (cliente) para congelarla como prueba.
export function snapshotDeEntidad(e: Entidad | null): Entidad | null {
  if (!e) return null
  return JSON.parse(JSON.stringify(e)) as Entidad
}

// Reconstruye la Entidad desde el jsonb guardado (o null).
export function entidadDesdeSnapshot(s: unknown): Entidad | null {
  if (!s || typeof s !== 'object') return null
  return s as Entidad
}

export function snapshotDeColaboradora(
  c: ColaboracionConContraparte | null
): EmpresaColaboradoraSnapshot | null {
  if (!c) return null
  return {
    contraparte_id: c.contraparte_id,
    nombre: c.contraparte_nombre,
    nombre_comercial: c.contraparte_nombre_comercial,
    nombre_fiscal: c.contraparte_nombre_fiscal,
    nombre_personal: c.contraparte_nombre_personal,
    email: c.contraparte_email,
    rol: c.contraparte_rol,
  }
}
