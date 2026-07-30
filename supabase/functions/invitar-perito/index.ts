// Edge Function: alta/asignación de un usuario Perito.
// - Verifica que quien llama es técnico/empresa/admin.
// - Si el email ya es perito: crea la colaboración (link) y devuelve estado 'colaborando'.
// - Si no existe: crea la cuenta (rol perito) con CONTRASEÑA TEMPORAL aleatoria,
//   marca must_change_password, crea la colaboración, intenta enviar email (best
//   effort) y DEVUELVE la contraseña temporal para mostrarla en pantalla.
import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient, type SupabaseClient } from 'jsr:@supabase/supabase-js@2'
import { z } from 'npm:zod@3'

const APP_URL = 'https://www.pdrtrack.com'
// El apex y los dominios alternativos redirigen al canónico antes de cargar la
// app, así que en la práctica el Origin siempre es APP_URL; se aceptan igual por
// si alguien abre la app directamente en uno de ellos.
const ORIGENES_PERMITIDOS = new Set([
  APP_URL,
  'https://pdrtrack.com',
  'http://localhost:5173',
  'http://localhost:5174',
  'http://localhost:5175',
])

function corsHeaders(req: Request) {
  const origin = req.headers.get('Origin') ?? ''
  const allow = ORIGENES_PERMITIDOS.has(origin) ? origin : APP_URL
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Headers': 'authorization, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  }
}

const bodySchema = z.object({
  email: z.string().email().max(200),
  nombre: z.string().max(120).optional(),
})

async function consumirRateLimit(
  admin: SupabaseClient,
  clave: string,
  max: number,
  ventanaSeg: number
): Promise<boolean> {
  try {
    const { data, error } = await admin.rpc('consumir_rate_limit', {
      p_clave: clave,
      p_max: max,
      p_ventana_seg: ventanaSeg,
    })
    if (error) return true
    return data === true
  } catch {
    return true
  }
}

// ¿Esta IP tiene un bloqueo activo? Fail-open: un fallo de red al comprobarlo
// no puede dejar la app inservible para todo el mundo.
async function ipBloqueada(admin: SupabaseClient, ip: string): Promise<boolean> {
  try {
    const { data, error } = await admin.rpc('ip_bloqueada', { p_ip: ip })
    if (error) return false
    return data === true
  } catch {
    return false
  }
}

// Cuenta un exceso de esta IP (rate limit superado o cuerpo inválido). Best
// effort: si falla, no debe impedir que se responda al llamador.
async function registrarAbuso(admin: SupabaseClient, ip: string, motivo: string): Promise<void> {
  try {
    await admin.rpc('registrar_abuso', { p_ip: ip, p_motivo: motivo })
  } catch {
    /* best effort: no bloquea la respuesta */
  }
}

function contrasenaTemporal(): string {
  // 12 chars alfanuméricos + símbolo, suficiente para una temporal.
  const base = crypto.randomUUID().replace(/-/g, '').slice(0, 10)
  return `Pt-${base}`
}

Deno.serve(async (req) => {
  const cors = corsHeaders(req)
  const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...cors, 'Content-Type': 'application/json', ...extra },
    })

  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })

  const url = Deno.env.get('SUPABASE_URL')!
  const anon = Deno.env.get('SUPABASE_ANON_KEY')!
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

  // La IP se resuelve antes que cualquier otra cosa: si está bloqueada, ni
  // siquiera se valida la sesión. Sale del primer valor de x-forwarded-for;
  // si algún día un proxy delante no lo sanea, quien ataque podría anteponer
  // un valor falso y evadir el límite y el bloqueo. No se puede arreglar
  // desde el código de la función, depende de la plataforma.
  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'desconocida'
  // Sin IP resuelta, toda petición compartiría la clave 'desconocida': un solo
  // abuso bloquearía a todo el mundo a la vez (DoS accidental). Sin IP no hay
  // a quién bloquear, así que se sigue adelante sin comprobar ni registrar.
  const ipConocida = ip !== 'desconocida'
  const admin = createClient(url, serviceKey)
  if (ipConocida && (await ipBloqueada(admin, ip))) {
    return json({ error: 'Acceso temporalmente bloqueado.' }, 403)
  }

  const authHeader = req.headers.get('Authorization') ?? ''
  const asCaller = createClient(url, anon, { global: { headers: { Authorization: authHeader } } })
  const {
    data: { user: caller },
  } = await asCaller.auth.getUser()
  if (!caller) return json({ error: 'No autenticado' }, 401)

  const { data: callerProfile } = await admin
    .from('profiles')
    .select('rol')
    .eq('id', caller.id)
    .single()
  if (!callerProfile || !['tecnico', 'empresa', 'admin'].includes(callerProfile.rol)) {
    return json({ error: 'Solo un técnico o una empresa pueden dar de alta peritos.' }, 403)
  }

  // Rate limit por usuario (10 altas / 15 min).
  const permitido = await consumirRateLimit(admin, `invitar-perito:${caller.id}`, 10, 15 * 60)
  if (!permitido) {
    console.warn('[invitar-perito] rate limit superado', { caller: caller.id })
    // Un aviso aislado no bloquea; solo si se repite. Ver registrar_abuso.
    if (ipConocida) await registrarAbuso(admin, ip, 'rate_limit')
    return json({ error: 'Demasiadas altas de perito, prueba en unos minutos.' }, 429)
  }

  let crudo: unknown
  try {
    crudo = await req.json()
  } catch {
    if (ipConocida) await registrarAbuso(admin, ip, 'cuerpo_invalido')
    return json({ error: 'Cuerpo inválido' }, 400)
  }
  const parsed = bodySchema.safeParse(crudo)
  if (!parsed.success) {
    console.warn('[invitar-perito] input rechazado', {
      caller: caller.id,
      motivos: parsed.error.issues.map((i) => `${i.path.join('.')}:${i.code}`),
    })
    if (ipConocida) await registrarAbuso(admin, ip, 'cuerpo_invalido')
    return json({ error: 'Datos no válidos' }, 400)
  }
  const email = parsed.data.email.trim().toLowerCase()
  const nombre = (parsed.data.nombre ?? '').trim() || null

  async function crearColaboracion(peritoId: string, estado: 'confirmada' | 'pendiente') {
    // Upsert; si ya existía (p. ej. una rechazada), se reabre con el estado indicado.
    await admin.from('colaboraciones_perito').upsert(
      { invitador_id: caller.id, perito_usuario_id: peritoId, estado },
      { onConflict: 'invitador_id,perito_usuario_id' }
    )
  }

  const { data: encontrados } = await admin.rpc('buscar_usuario_por_email', { p_email: email })
  const existente = (encontrados ?? [])[0] as { id: string; rol: string } | undefined

  if (existente) {
    if (existente.rol !== 'perito') {
      return json({ error: 'Ese email ya pertenece a otro tipo de usuario.' }, 409)
    }
    // Empresa/técnico adicional. Si ya hay colaboración confirmada, no degradarla:
    // re-añadir no debe hacer que la empresa pierda el acceso.
    const { data: yaExiste } = await admin
      .from('colaboraciones_perito')
      .select('estado')
      .eq('invitador_id', caller.id)
      .eq('perito_usuario_id', existente.id)
      .maybeSingle()
    if (yaExiste?.estado === 'confirmada') {
      return json({ estado: 'confirmada' })
    }
    // No existe, o estaba pendiente/rechazada: queda pendiente de confirmación.
    await crearColaboracion(existente.id, 'pendiente')
    return json({ estado: 'solicitado' })
  }

  const password = contrasenaTemporal()
  const { data: creado, error: errorCrear } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { rol: 'perito', nombre, must_change_password: true },
  })
  if (errorCrear || !creado?.user) {
    return json({ error: 'No se pudo crear el perito: ' + (errorCrear?.message ?? '') }, 500)
  }
  const nuevoId = creado.user.id
  await admin.from('profiles').update({ rol: 'perito', nombre }).eq('id', nuevoId)
  // Creador del perito: auto-confirmado, puede asignarle al momento.
  await crearColaboracion(nuevoId, 'confirmada')
  // Email best-effort (no bloquea; puede fallar si Auth no tiene SMTP).
  try {
    await admin.auth.admin.inviteUserByEmail(email, { redirectTo: `${APP_URL}/cambiar-contrasena` })
  } catch (_) {
    /* ignorado */
  }

  // La contraseña temporal viaja en el cuerpo: no cachear esta respuesta.
  return json({ estado: 'creado', email, password_temporal: password }, 200, {
    'Cache-Control': 'no-store',
  })
})
