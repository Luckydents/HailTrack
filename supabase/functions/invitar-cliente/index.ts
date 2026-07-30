// Edge Function: invitar a un usuario Cliente.
// - Verifica que quien llama es técnico o empresa.
// - Si el email ya es de un usuario Cliente: lo añade como colaborador.
// - Si no existe: le crea la cuenta (rol cliente) con CONTRASEÑA TEMPORAL
//   aleatoria, copia los datos del cliente de catálogo si se indica, enlaza
//   clientes.usuario_id, intenta enviar el email de invitación (best effort) y
//   DEVUELVE la contraseña temporal para mostrarla en pantalla. Añadido directo
//   (sin aceptación).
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
  catalogoClienteId: z.string().uuid().nullable().optional(),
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
  return `Cl-${base}`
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

  const { data: callerProfile } = await admin
    .from('profiles')
    .select('rol')
    .eq('id', caller.id)
    .single()
  if (!callerProfile || !['tecnico', 'empresa', 'admin'].includes(callerProfile.rol)) {
    return json({ error: 'Solo un técnico o una empresa pueden invitar clientes.' }, 403)
  }

  // Rate limit por usuario (10 invitaciones / 15 min).
  const permitido = await consumirRateLimit(admin, `invitar-cliente:${caller.id}`, 10, 15 * 60)
  if (!permitido) {
    console.warn('[invitar-cliente] rate limit superado', { caller: caller.id })
    // Un aviso aislado no bloquea; solo si se repite. Ver registrar_abuso.
    if (ipConocida) await registrarAbuso(admin, ip, 'rate_limit')
    return json({ error: 'Demasiadas invitaciones, prueba en unos minutos.' }, 429)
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
    console.warn('[invitar-cliente] input rechazado', {
      caller: caller.id,
      motivos: parsed.error.issues.map((i) => `${i.path.join('.')}:${i.code}`),
    })
    if (ipConocida) await registrarAbuso(admin, ip, 'cuerpo_invalido')
    return json({ error: 'Datos no válidos' }, 400)
  }
  const email = parsed.data.email.trim().toLowerCase()
  const catalogoClienteId = parsed.data.catalogoClienteId ?? null

  // ¿Existe ya un usuario con ese email?
  const { data: encontrados } = await admin.rpc('buscar_usuario_por_email', { p_email: email })
  const existente = (encontrados ?? [])[0] as { id: string; rol: string } | undefined

  async function copiarCatalogoAlPerfil(clienteUsuarioId: string) {
    if (!catalogoClienteId) return
    const { data: cat } = await admin
      .from('clientes')
      .select('*')
      .eq('id', catalogoClienteId)
      .single()
    if (!cat) return
    await admin
      .from('profiles')
      .update({
        nombre_fiscal: cat.nombre_fiscal ?? null,
        nombre_comercial: cat.nombre_comercial ?? null,
        datos_fiscales: cat.datos_fiscales ?? null,
        comision_pct: cat.porcentaje ?? 0,
      })
      .eq('id', clienteUsuarioId)
    await admin.from('clientes').update({ usuario_id: clienteUsuarioId }).eq('id', catalogoClienteId)
  }

  async function crearColaboracion(clienteUsuarioId: string) {
    // Añadido directo; si ya existía, no falla (unique invitador+cliente).
    await admin
      .from('colaboraciones_cliente')
      .upsert(
        { invitador_id: caller.id, cliente_usuario_id: clienteUsuarioId },
        { onConflict: 'invitador_id,cliente_usuario_id', ignoreDuplicates: true }
      )
  }

  if (existente) {
    if (existente.rol !== 'cliente') {
      return json({ error: 'Ese email ya pertenece a otro tipo de usuario.' }, 409)
    }
    await crearColaboracion(existente.id)
    return json({ estado: 'colaborando' })
  }

  // No existe: se crea la cuenta con CONTRASEÑA TEMPORAL, igual que en
  // invitar-perito. Antes esto dependía de inviteUserByEmail, es decir del
  // correo: sin SMTP propio, Auth solo deja 2 envíos por hora y el alta moría
  // con "429 email rate limit exceeded". Ahora el alta no depende del email; el
  // correo de invitación se intenta después y da igual si no sale.
  const password = contrasenaTemporal()
  const { data: creado, error: errorCrear } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { rol: 'cliente', must_change_password: true },
  })
  if (errorCrear || !creado?.user) {
    return json({ error: 'No se pudo crear el cliente: ' + (errorCrear?.message ?? '') }, 500)
  }

  const nuevoId = creado.user.id
  // El trigger crea el perfil; se fija el rol cliente. Si este update falla,
  // la cuenta se quedaría con el rol por defecto de la tabla, con contraseña
  // conocida y permisos que nadie pidió: se deshace (mismo patrón de
  // compensación que al fallar el guardado de un presupuesto tras crear el
  // vehículo) en vez de responder "creado".
  const { error: errorRol } = await admin.from('profiles').update({ rol: 'cliente' }).eq('id', nuevoId)
  if (errorRol) {
    console.error('[invitar-cliente] fallo al fijar el rol, deshaciendo cuenta', {
      nuevoId,
      motivo: errorRol.message,
    })
    const { error: errorBorrar } = await admin.auth.admin.deleteUser(nuevoId)
    if (errorBorrar) {
      console.error('[invitar-cliente] fallo también al deshacer la cuenta, queda huérfana', {
        nuevoId,
        motivo: errorBorrar.message,
      })
      return json(
        {
          error:
            'No se pudo fijar el rol y tampoco se pudo deshacer la cuenta. Revisa manualmente el usuario ' +
            nuevoId +
            '.',
        },
        500
      )
    }
    return json({ error: 'No se pudo fijar el rol de la cuenta. Inténtalo de nuevo.' }, 500)
  }
  await copiarCatalogoAlPerfil(nuevoId)
  await crearColaboracion(nuevoId)

  // Email best-effort: si Auth no puede enviarlo, el alta ya está hecha y las
  // credenciales se muestran en pantalla.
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
