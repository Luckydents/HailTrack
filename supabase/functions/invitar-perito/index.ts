// Edge Function: alta/asignación de un usuario Perito.
// - Verifica que quien llama es técnico/empresa/admin.
// - Si el email ya es perito: crea la colaboración (link) y devuelve estado 'colaborando'.
// - Si no existe: crea la cuenta (rol perito) con CONTRASEÑA TEMPORAL aleatoria,
//   marca must_change_password, crea la colaboración, intenta enviar email (best
//   effort) y DEVUELVE la contraseña temporal para mostrarla en pantalla.
import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'

const APP_URL = 'https://hailtrack.vercel.app'
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  })
}
function contrasenaTemporal(): string {
  // 12 chars alfanuméricos + símbolo, suficiente para una temporal.
  const base = crypto.randomUUID().replace(/-/g, '').slice(0, 10)
  return `Pt-${base}`
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })

  const url = Deno.env.get('SUPABASE_URL')!
  const anon = Deno.env.get('SUPABASE_ANON_KEY')!
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

  const authHeader = req.headers.get('Authorization') ?? ''
  const asCaller = createClient(url, anon, { global: { headers: { Authorization: authHeader } } })
  const { data: { user: caller } } = await asCaller.auth.getUser()
  if (!caller) return json({ error: 'No autenticado' }, 401)

  const admin = createClient(url, serviceKey)
  const { data: callerProfile } = await admin
    .from('profiles').select('rol').eq('id', caller.id).single()
  if (!callerProfile || !['tecnico', 'empresa', 'admin'].includes(callerProfile.rol)) {
    return json({ error: 'Solo un técnico o una empresa pueden dar de alta peritos.' }, 403)
  }

  let body: { email?: string; nombre?: string }
  try { body = await req.json() } catch { return json({ error: 'Cuerpo inválido' }, 400) }
  const email = (body.email ?? '').trim().toLowerCase()
  const nombre = (body.nombre ?? '').trim() || null
  if (!email || !email.includes('@')) return json({ error: 'Email no válido' }, 400)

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
  } catch (_) { /* ignorado */ }

  return json({ estado: 'creado', email, password_temporal: password })
})
