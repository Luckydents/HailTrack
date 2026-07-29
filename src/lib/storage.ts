// Subida y lectura de archivos en Supabase Storage.
// El bucket "documentos" es privado: las columnas *_url de la base de datos
// guardan la RUTA del archivo, no una URL pública. Para mostrarlo hay que
// pedir una signed URL (enlace temporal) cada vez.

import { supabase } from './supabaseClient'

const BUCKET = 'documentos'

export async function subirArchivo(ruta: string, archivo: File): Promise<string> {
  const { error } = await supabase.storage.from(BUCKET).upload(ruta, archivo, {
    upsert: true,
    contentType: archivo.type,
  })
  if (error) throw error
  return ruta
}

export async function urlFirmada(ruta: string | null, segundos = 3600): Promise<string | null> {
  if (!ruta) return null
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(ruta, segundos)
  if (error) return null
  return data.signedUrl
}

export async function borrarArchivo(ruta: string): Promise<void> {
  await supabase.storage.from(BUCKET).remove([ruta])
}

export function extensionDe(nombreArchivo: string): string {
  const partes = nombreArchivo.split('.')
  return partes.length > 1 ? partes[partes.length - 1] : 'bin'
}

// Toda ruta del bucket empieza por el id de su dueño: es lo que permite que la
// política de escritura sea "solo tu carpeta" sin consultar ninguna tabla.
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function rutaConDueno(usuarioId: string, resto: string): string {
  const limpio = resto.replace(/^\/+/, '')
  // Idempotente a propósito: hay llamadores que ya reciben la ruta completa
  // (por ejemplo al re-subir una foto existente) y volver a anteponer el id
  // crearía `uid/uid/...`.
  if (limpio.startsWith(`${usuarioId}/`)) return limpio
  return `${usuarioId}/${limpio}`
}

export function duenoDeRuta(ruta: string): string | null {
  const primero = ruta.split('/')[0]
  return UUID_RE.test(primero) ? primero : null
}
