// Cliente para /api/extraer-presupuesto-pdf (función serverless de Vercel).
// Manda el PDF de un presupuesto de otra empresa en base64 y devuelve los datos
// que Claude ha sabido leer. Todo lo devuelto es UNA PROPUESTA: el usuario lo
// revisa y corrige antes de guardar nada.

export interface PresupuestoExtraido {
  num_presupuesto?: string
  fecha?: string
  empresa_emisora?: string
  empresa_emisora_cif?: string
  cliente_nombre?: string
  cliente_cif?: string
  cliente_telefono?: string
  cliente_email?: string
  cliente_direccion?: string
  marca?: string
  modelo?: string
  color?: string
  matricula?: string
  bastidor?: string
  total_base?: number
  impuestos_pct?: number
  total?: number
  observaciones?: string
}

function archivoABase64(archivo: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const lector = new FileReader()
    lector.onload = () => resolve((lector.result as string).split(',')[1] ?? '')
    lector.onerror = () => reject(lector.error)
    lector.readAsDataURL(archivo)
  })
}

export async function extraerPresupuestoPdf(archivo: File): Promise<PresupuestoExtraido> {
  if (archivo.type !== 'application/pdf') {
    throw new Error('El archivo debe ser un PDF.')
  }

  const pdf = await archivoABase64(archivo)

  const respuesta = await fetch('/api/extraer-presupuesto-pdf', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ pdf }),
  })

  const data = await respuesta.json()
  if (!respuesta.ok) throw new Error(data.error ?? 'No se pudo leer el presupuesto.')

  return (data.datos ?? {}) as PresupuestoExtraido
}
