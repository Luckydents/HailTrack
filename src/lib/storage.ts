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
