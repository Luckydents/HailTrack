// Función serverless de Vercel (Edge Runtime): recibe hasta 3 fotos de un
// coche en base64 y le pide a la API de Claude que extraiga marca, modelo,
// color, matrícula y bastidor. La clave (ANTHROPIC_API_KEY) es una variable
// de entorno de Vercel — nunca va en el repo ni en el bundle del navegador.

export const config = { runtime: 'edge' }

interface ImagenEntrada {
  base64: string
  mediaType: string
}

interface DatosExtraidos {
  marca?: string
  modelo?: string
  color?: string
  matricula?: string
  bastidor?: string
}

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Método no permitido' }), { status: 405 })
  }

  const apiKey = process.env.ANTHROPIC_API_KEY
  if (!apiKey) {
    return new Response(
      JSON.stringify({ error: 'ANTHROPIC_API_KEY no está configurada en Vercel todavía.' }),
      { status: 500, headers: { 'content-type': 'application/json' } }
    )
  }

  let imagenes: ImagenEntrada[]
  try {
    const body = await req.json()
    imagenes = body.imagenes
    if (!Array.isArray(imagenes) || imagenes.length === 0) throw new Error('sin imágenes')
  } catch {
    return new Response(
      JSON.stringify({ error: 'Petición inválida: se esperaban imágenes en base64.' }),
      { status: 400, headers: { 'content-type': 'application/json' } }
    )
  }

  const contenidoImagenes = imagenes.slice(0, 3).map((img) => ({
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
    return new Response(JSON.stringify({ error: 'No se pudo contactar con la API de Claude.' }), {
      status: 502,
      headers: { 'content-type': 'application/json' },
    })
  }

  if (!respuesta.ok) {
    const texto = await respuesta.text()
    return new Response(JSON.stringify({ error: 'Error de la API de Claude: ' + texto }), {
      status: 502,
      headers: { 'content-type': 'application/json' },
    })
  }

  const data = await respuesta.json()
  const bloqueHerramienta = (data.content ?? []).find(
    (b: { type: string }) => b.type === 'tool_use'
  )
  const datos: DatosExtraidos = bloqueHerramienta?.input ?? {}

  return new Response(JSON.stringify({ datos }), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  })
}
