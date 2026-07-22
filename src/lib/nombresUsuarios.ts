// Nombres de otros usuarios (quién creó una ficha). La RLS de `profiles` solo
// deja ver el propio y el de aquellos con quien hay colaboración, que es
// justamente el caso en el que una ficha ajena aparece en tu lista. Si por lo
// que sea no se puede leer, no se inventa nada: no se pinta la etiqueta.

import { supabase } from './supabaseClient'

interface FilaPerfil {
  id: string
  nombre: string | null
  nombre_fiscal: string | null
  nombre_comercial: string | null
}

export function nombreVisible(p: {
  nombre?: string | null
  nombre_fiscal?: string | null
  nombre_comercial?: string | null
}): string | null {
  return (
    p.nombre_comercial?.trim() || p.nombre_fiscal?.trim() || p.nombre?.trim() || null
  )
}

/** id de usuario → nombre para mostrar. Los que no se puedan leer no salen. */
export async function cargarNombresUsuarios(ids: (string | null)[]): Promise<Map<string, string>> {
  const unicos = Array.from(new Set(ids.filter((id): id is string => !!id)))
  if (unicos.length === 0) return new Map()

  const { data } = await supabase
    .from('profiles')
    .select('id, nombre, nombre_fiscal, nombre_comercial')
    .in('id', unicos)

  const mapa = new Map<string, string>()
  for (const fila of (data ?? []) as FilaPerfil[]) {
    const nombre = nombreVisible(fila)
    if (nombre) mapa.set(fila.id, nombre)
  }
  return mapa
}
