// Función serverless de Vercel (Edge Runtime): recibe hasta 3 fotos de un
// coche en base64 y le pide a la API de Claude que extraiga marca, modelo,
// color, matrícula y bastidor. La clave (ANTHROPIC_API_KEY) es una variable
// de entorno de Vercel — nunca va en el repo ni en el bundle del navegador.
import { z } from 'zod'

export const config = { runtime: 'edge' }

interface DatosExtraidos {
  marca?: string
  modelo?: string
  color?: string
  matricula?: string
  bastidor?: string
}

// Límite de tamaño del cuerpo (base64 de hasta 3 fotos ya reducidas por el
// front). Rechaza payloads desproporcionados antes de procesarlos.
const MAX_BODY_BYTES = 15 * 1024 * 1024

const imagenSchema = z.object({
  base64: z.string().min(1),
  mediaType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
})
const bodySchema = z.object({
  imagenes: z.array(imagenSchema).min(1).max(3),
})

function json(body: unknown, status: number, extraHeaders: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...extraHeaders },
  })
}

// Rate limit basado en Postgres (RPC consumir_rate_limit). Fail-open: si el
// almacén no está disponible, se permite la petición (no romper el endpoint).
async function consumirRateLimit(clave: string, max: number, ventanaSeg: number): Promise<boolean> {
  const url = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL
  const key = process.env.SUPABASE_ANON_KEY ?? process.env.VITE_SUPABASE_ANON_KEY
  if (!url || !key) return true
  try {
    const r = await fetch(`${url}/rest/v1/rpc/consumir_rate_limit`, {
      method: 'POST',
      headers: { apikey: key, Authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      body: JSON.stringify({ p_clave: clave, p_max: max, p_ventana_seg: ventanaSeg }),
    })
    if (!r.ok) return true
    return (await r.json()) === true
  } catch {
    return true
  }
}

// ¿Esta IP tiene un bloqueo activo? Fail-open: un fallo de red en la
// comprobación no puede dejar la app inservible para todo el mundo.
async function ipBloqueada(ip: string): Promise<boolean> {
  const url = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL
  const key = process.env.SUPABASE_ANON_KEY ?? process.env.VITE_SUPABASE_ANON_KEY
  if (!url || !key) return false
  try {
    const r = await fetch(`${url}/rest/v1/rpc/ip_bloqueada`, {
      method: 'POST',
      headers: { apikey: key, Authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      body: JSON.stringify({ p_ip: ip }),
    })
    if (!r.ok) return false
    return (await r.json()) === true
  } catch {
    return false
  }
}

// Cuenta un exceso de esta IP (rate limit superado o cuerpo inválido). Best
// effort: si falla, no debe impedir que se responda al cliente por lo que
// estuviera pasando ya (429 o 400).
async function registrarAbuso(ip: string, motivo: string): Promise<void> {
  const url = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL
  const key = process.env.SUPABASE_ANON_KEY ?? process.env.VITE_SUPABASE_ANON_KEY
  if (!url || !key) return
  try {
    await fetch(`${url}/rest/v1/rpc/registrar_abuso`, {
      method: 'POST',
      headers: { apikey: key, Authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      body: JSON.stringify({ p_ip: ip, p_motivo: motivo }),
    })
  } catch {
    /* best effort: no bloquea la respuesta al cliente */
  }
}

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== 'POST') {
    return json({ error: 'Método no permitido' }, 405)
  }

  const apiKey = process.env.ANTHROPIC_API_KEY
  if (!apiKey) {
    return json({ error: 'ANTHROPIC_API_KEY no está configurada en Vercel todavía.' }, 500)
  }

  // La IP sale del primer valor de x-forwarded-for. Si algún proxy delante de
  // Vercel no lo sanea, quien ataque podría anteponer un valor falso y evadir
  // el límite y el bloqueo; no hay forma de arreglar esto desde el código de
  // la función, depende de la plataforma.
  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'desconocida'
  // Sin IP resuelta, toda petición compartiría la clave 'desconocida': un solo
  // abuso bloquearía a todo el mundo a la vez (DoS accidental). Sin IP no hay
  // a quién bloquear, así que se sigue adelante sin comprobar ni registrar.
  const ipConocida = ip !== 'desconocida'

  // Bloqueo por IP: se comprueba antes que nada, incluso antes del rate limit.
  if (ipConocida && (await ipBloqueada(ip))) {
    return json({ error: 'Acceso temporalmente bloqueado.' }, 403)
  }

  // Rate limit por IP (endpoint sensible: llama a una API de pago).
  const permitido = await consumirRateLimit(`extraer-datos-coche:${ip}`, 10, 15 * 60)
  if (!permitido) {
    console.warn('[extraer-datos-coche] rate limit superado', { ip })
    // Un aviso aislado no bloquea; solo si se repite. Ver registrar_abuso.
    if (ipConocida) await registrarAbuso(ip, 'rate_limit')
    return json({ error: 'Demasiadas peticiones, prueba en unos minutos.' }, 429)
  }

  // Rechazo temprano por tamaño (cuando el cliente envía Content-Length).
  const largo = Number(req.headers.get('content-length') ?? '0')
  if (largo > MAX_BODY_BYTES) {
    console.warn('[extraer-datos-coche] cuerpo demasiado grande', { ip, bytes: largo })
    return json({ error: 'Las imágenes son demasiado grandes.' }, 413)
  }

  let crudo: unknown
  try {
    crudo = await req.json()
  } catch {
    if (ipConocida) await registrarAbuso(ip, 'cuerpo_invalido')
    return json({ error: 'Petición inválida: se esperaban imágenes en base64.' }, 400)
  }

  const parsed = bodySchema.safeParse(crudo)
  if (!parsed.success) {
    console.warn('[extraer-datos-coche] input rechazado', {
      ip,
      motivos: parsed.error.issues.map((i) => `${i.path.join('.')}:${i.code}`),
    })
    if (ipConocida) await registrarAbuso(ip, 'cuerpo_invalido')
    return json({ error: 'Petición inválida: se esperaban 1-3 imágenes válidas.' }, 400)
  }

  const contenidoImagenes = parsed.data.imagenes.map((img) => ({
    type: 'image' as const,
    source: { type: 'base64' as const, media_type: img.mediaType, data: img.base64 },
  }))

  let respuesta: Response
  try {
    respuesta = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model: 'claude-sonnet-5',
        max_tokens: 1024,
        messages: [
          {
            role: 'user',
            content: [
              ...contenidoImagenes,
              {
                type: 'text',
                text: 'Estas son fotos de un coche (frontal, trasera y/o placa de bastidor). Extrae marca, modelo, color, matrícula y número de bastidor (VIN) que veas con claridad. Si no puedes leer algún dato con certeza, déjalo vacío en vez de inventarlo.',
              },
            ],
          },
        ],
        tools: [
          {
            name: 'extraer_datos_coche',
            description: 'Registra los datos del vehículo identificados en las fotos.',
            input_schema: {
              type: 'object',
              properties: {
                marca: { type: 'string' },
                modelo: { type: 'string' },
                color: { type: 'string' },
                matricula: { type: 'string' },
                bastidor: { type: 'string' },
              },
            },
          },
        ],
        tool_choice: { type: 'tool', name: 'extraer_datos_coche' },
      }),
    })
  } catch {
    return json({ error: 'No se pudo contactar con la API de Claude.' }, 502)
  }

  if (!respuesta.ok) {
    const texto = await respuesta.text()
    return json({ error: 'Error de la API de Claude: ' + texto }, 502)
  }

  const data = await respuesta.json()
  const bloqueHerramienta = (data.content ?? []).find(
    (b: { type: string }) => b.type === 'tool_use'
  )
  const datos: DatosExtraidos = bloqueHerramienta?.input ?? {}

  return json({ datos }, 200)
}
