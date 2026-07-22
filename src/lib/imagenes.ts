// Utilidades de imagen en el cliente. Objetivo: no manejar imágenes a resolución
// completa. jsPDF las embebe tal cual y una imagen enorme (un logo de 12000×12000
// generaría un PDF de cientos de MB) revienta la generación (RangeError: Invalid
// string length). Se reducen con createImageBitmap, que reduce DURANTE el decode
// (sin materializar la imagen completa: un logo de 154 MP se reduce en ~0,7 s sin
// reservar sus ~600 MB de RGBA), antes de subirlas y antes de embeberlas.

import { urlFirmada } from './storage'

// Lee el ancho/alto de una imagen directamente de la cabecera del archivo, sin
// decodificar los píxeles. Permite pedirle a createImageBitmap el tamaño de
// destino exacto (conservando el aspecto) para no decodificar a resolución plena.
export function dimensionesImagen(bytes: Uint8Array): { w: number; h: number } | null {
  // PNG: firma de 8 bytes + chunk IHDR (ancho y alto en big-endian).
  if (bytes.length >= 24 && bytes[0] === 0x89 && bytes[1] === 0x50) {
    const w = (bytes[16] << 24) | (bytes[17] << 16) | (bytes[18] << 8) | bytes[19]
    const h = (bytes[20] << 24) | (bytes[21] << 16) | (bytes[22] << 8) | bytes[23]
    return { w: w >>> 0, h: h >>> 0 }
  }
  // JPEG: se recorren los segmentos hasta el marcador SOF (dimensiones del frame).
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let i = 2
    while (i + 9 < bytes.length) {
      if (bytes[i] !== 0xff) {
        i++
        continue
      }
      const marcador = bytes[i + 1]
      const esSOF =
        marcador >= 0xc0 &&
        marcador <= 0xcf &&
        marcador !== 0xc4 &&
        marcador !== 0xc8 &&
        marcador !== 0xcc
      if (esSOF) {
        const h = (bytes[i + 5] << 8) | bytes[i + 6]
        const w = (bytes[i + 7] << 8) | bytes[i + 8]
        return { w, h }
      }
      const len = (bytes[i + 2] << 8) | bytes[i + 3]
      if (len <= 0) break
      i += 2 + len
    }
  }
  return null
}

// Opciones de createImageBitmap para que el lado mayor no supere maxLado. Objeto
// vacío = ya es pequeña (o formato no reconocido: se decodifica tal cual, casos
// que en esta app son siempre imágenes pequeñas).
function opcionesResize(bytes: Uint8Array, maxLado: number): ImageBitmapOptions {
  const dims = dimensionesImagen(bytes)
  if (!dims || Math.max(dims.w, dims.h) <= maxLado) return {}
  const escala = maxLado / Math.max(dims.w, dims.h)
  return {
    resizeWidth: Math.max(1, Math.round(dims.w * escala)),
    resizeHeight: Math.max(1, Math.round(dims.h * escala)),
    resizeQuality: 'high',
  }
}

function dibujarEnCanvas(
  bitmap: ImageBitmap,
  tipo: 'image/jpeg' | 'image/png'
): HTMLCanvasElement | null {
  const canvas = document.createElement('canvas')
  canvas.width = bitmap.width
  canvas.height = bitmap.height
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  // JPEG no tiene transparencia: rellenamos de blanco (el destino va sobre blanco).
  if (tipo === 'image/jpeg') {
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
  }
  ctx.drawImage(bitmap, 0, 0)
  return canvas
}

// Reduce un blob de imagen a un data URL cuyo lado mayor no supere maxLado.
// Devuelve null si algo falla (imagen corrupta, formato no soportado...): mejor
// omitir la imagen que colgar la generación del PDF. Uso: embeber en el PDF.
export async function reducirADataUrl(
  blob: Blob,
  maxLado: number,
  tipo: 'image/jpeg' | 'image/png'
): Promise<string | null> {
  try {
    const bytes = new Uint8Array(await blob.arrayBuffer())
    const bitmap = await createImageBitmap(blob, opcionesResize(bytes, maxLado))
    try {
      const canvas = dibujarEnCanvas(bitmap, tipo)
      return canvas ? canvas.toDataURL(tipo, 0.85) : null
    } finally {
      bitmap.close()
    }
  } catch {
    return null
  }
}

// Descarga un archivo de Storage (bucket privado, por URL firmada) y lo devuelve
// ya reducido como data URL, listo para embeber en un PDF. Es EL camino para
// meter una imagen del bucket en un PDF: nunca se embebe a resolución plena.
export async function dataUrlDeRuta(
  ruta: string | null,
  maxLado = 1600,
  tipo: 'image/jpeg' | 'image/png' = 'image/jpeg'
): Promise<string | null> {
  const url = await urlFirmada(ruta)
  if (!url) return null
  try {
    const respuesta = await fetch(url)
    const blob = await respuesta.blob()
    return await reducirADataUrl(blob, maxLado, tipo)
  } catch {
    // Cualquier fallo (imagen corrupta, sin memoria al decodificar...): se omite
    // la imagen y el PDF se genera sin ella, mejor que colgar la pestaña.
    return null
  }
}

// Reduce un archivo de imagen (para subir) a que su lado mayor no supere maxLado.
// Conserva PNG (transparencia) si el original era PNG; el resto se recodifica a
// JPEG. Si no es una imagen se devuelve tal cual. Ante un fallo de decodificación
// devuelve el archivo original (que se subirá sin reducir) en vez de bloquear.
export async function reducirArchivoImagen(archivo: File, maxLado: number): Promise<File> {
  if (!archivo.type.startsWith('image/')) return archivo
  try {
    const bytes = new Uint8Array(await archivo.arrayBuffer())
    const bitmap = await createImageBitmap(archivo, opcionesResize(bytes, maxLado))
    try {
      const esPng = archivo.type === 'image/png'
      const tipo: 'image/jpeg' | 'image/png' = esPng ? 'image/png' : 'image/jpeg'
      const canvas = dibujarEnCanvas(bitmap, tipo)
      if (!canvas) return archivo
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, tipo, 0.85))
      if (!blob) return archivo
      const base = archivo.name.replace(/\.[^.]+$/, '') || 'imagen'
      return new File([blob], `${base}.${esPng ? 'png' : 'jpg'}`, { type: tipo })
    } finally {
      bitmap.close()
    }
  } catch {
    return archivo
  }
}
