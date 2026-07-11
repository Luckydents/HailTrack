// Cliente para /api/extraer-datos-coche (función serverless de Vercel).
// Convierte las fotos ya subidas a Storage a base64 y se las manda a la
// función, que llama a la API de Claude con la clave guardada en Vercel.

import { urlFirmada } from './storage'

interface ImagenBase64 {
  base64: string
  mediaType: string
}

async function archivoABase64(ruta: string): Promise<ImagenBase64 | null> {
  const url = await urlFirmada(ruta)
  if (!url) return null

  const respuesta = await fetch(url)
  const blob = await respuesta.blob()

  const base64 = await new Promise<string>((resolve, reject) => {
    const lector = new FileReader()
    lector.onload = () => resolve((lector.result as string).split(',')[1] ?? '')
    lector.onerror = () => reject(lector.error)
    lector.readAsDataURL(blob)
  })

  return { base64, mediaType: blob.type || 'image/jpeg' }
}

export interface DatosCocheExtraidos {
  marca?: string
  modelo?: string
  color?: string
  matricula?: string
  bastidor?: string
}

export async function extraerDatosCoche(rutas: (string | null)[]): Promise<DatosCocheExtraidos> {
  const imagenes = (
    await Promise.all(rutas.filter((r): r is string => !!r).map(archivoABase64))
  ).filter((img): img is ImagenBase64 => img != null)

  if (imagenes.length === 0) throw new Error('No hay fotos para analizar.')

  const respuesta = await fetch('/api/extraer-datos-coche', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ imagenes }),
  })

  const data = await respuesta.json()

  if (!respuesta.ok) throw new Error(data.error ?? 'No se pudieron extraer los datos.')

  return data.datos ?? {}
}
