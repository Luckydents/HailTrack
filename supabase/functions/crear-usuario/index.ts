// Edge Function: alta de una cuenta de usuario por parte de un administrador.
// - Solo puede llamarla quien ya es admin (se comprueba en el servidor contra
//   profiles con la clave de servicio, nunca fiándose del cliente).
// - Crea la cuenta con CONTRASEÑA TEMPORAL aleatoria y marca must_change_password.
// - El rol lo fija el servidor con un update posterior a profiles: jamás se lee
//   de raw_user_meta_data, que lo controla quien se registra.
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
  rol: z.enum(['tecnico', 'empresa', 'perito', 'cliente', 'taller', 'comercial']),
})

// Rate limit basado en Postgres (RPC consumir_rate_limit). Fail-open.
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

  // Quién llama (de su JWT).
  const authHeader = req.headers.get('Authorization') ?? ''
  const asCaller = createClient(url, anon, { global: { headers: { Authorization: authHeader } } })
  const {
    data: { user: caller },
  } = await asCaller.auth.getUser()
  if (!caller) return json({ error: 'No autenticado' }, 401)

  // Solo admin. Se comprueba con la clave de servicio contra profiles: nunca se
  // confia en lo que diga el cliente ni en los metadatos del usuario.
  const { data: callerProfile } = await admin
    .from('profiles')
    .select('rol')
    .eq('id', caller.id)
    .single()
  if (callerProfile?.rol !== 'admin') {
    return json({ error: 'Solo un administrador puede crear usuarios.' }, 403)
  }

  // Rate limit por usuario (10 altas / 15 min): endpoint sensible de admin.
  const permitido = await consumirRateLimit(admin, `crear-usuario:${caller.id}`, 10, 15 * 60)
  if (!permitido) {
    console.warn('[crear-usuario] rate limit superado', { caller: caller.id })
    // Un aviso aislado no bloquea; solo si se repite. Ver registrar_abuso.
    if (ipConocida) await registrarAbuso(admin, ip, 'rate_limit')
    return json({ error: 'Demasiadas altas de usuario, prueba en unos minutos.' }, 429)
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
    console.warn('[crear-usuario] input rechazado', {
      caller: caller.id,
      motivos: parsed.error.issues.map((i) => `${i.path.join('.')}:${i.code}`),
    })
    if (ipConocida) await registrarAbuso(admin, ip, 'cuerpo_invalido')
    return json({ error: 'Datos no válidos' }, 400)
  }
  const email = parsed.data.email.trim().toLowerCase()
  const nombre = (parsed.data.nombre ?? '').trim() || null

  const password = contrasenaTemporal()
  const { data: creado, error: errorCrear } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { nombre, must_change_password: true },
  })
  if (errorCrear || !creado?.user) {
    return json({ error: 'No se pudo crear la cuenta: ' + (errorCrear?.message ?? '') }, 500)
  }
  // El rol lo fija el servidor, jamas los metadatos.
  const { error: errorRol } = await admin
    .from('profiles')
    .update({ rol: parsed.data.rol, nombre })
    .eq('id', creado.user.id)
  if (errorRol) {
    // El rol no quedó fijado: la cuenta se quedaría con el rol por defecto de
    // la tabla, con contraseña conocida y permisos que nadie pidió. Se
    // deshace (mismo patrón de compensación que al fallar el guardado de un
    // presupuesto tras crear el vehículo) en vez de responder "creado".
    console.error('[crear-usuario] fallo al fijar el rol, deshaciendo cuenta', {
      nuevoId: creado.user.id,
      motivo: errorRol.message,
    })
    const { error: errorBorrar } = await admin.auth.admin.deleteUser(creado.user.id)
    if (errorBorrar) {
      console.error('[crear-usuario] fallo también al deshacer la cuenta, queda huérfana', {
        nuevoId: creado.user.id,
        motivo: errorBorrar.message,
      })
      return json(
        {
          error:
            'No se pudo fijar el rol y tampoco se pudo deshacer la cuenta. Revisa manualmente el usuario ' +
            creado.user.id +
            '.',
        },
        500
      )
    }
    return json({ error: 'No se pudo fijar el rol de la cuenta. Inténtalo de nuevo.' }, 500)
  }

  return json({ estado: 'creado', email, password_temporal: password }, 200, {
    'Cache-Control': 'no-store',
  })
})
