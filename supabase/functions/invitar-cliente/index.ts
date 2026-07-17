// Edge Function: invitar a un usuario Cliente.
// - Verifica que quien llama es técnico o empresa.
// - Si el email ya es de un usuario Cliente: lo añade como colaborador.
// - Si no existe: le crea la cuenta (rol cliente), copia los datos del cliente de
//   catálogo si se indica, enlaza clientes.usuario_id y le envía un email de
//   invitación para que fije su contraseña. Añadido directo (sin aceptación).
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

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })

  const url = Deno.env.get('SUPABASE_URL')!
  const anon = Deno.env.get('SUPABASE_ANON_KEY')!
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

  // Quién llama (de su JWT).
  const authHeader = req.headers.get('Authorization') ?? ''
  const asCaller = createClient(url, anon, { global: { headers: { Authorization: authHeader } } })
  const {
    data: { user: caller },
  } = await asCaller.auth.getUser()
  if (!caller) return json({ error: 'No autenticado' }, 401)

  const admin = createClient(url, serviceKey)

  const { data: callerProfile } = await admin
    .from('profiles')
    .select('rol')
    .eq('id', caller.id)
    .single()
  if (!callerProfile || !['tecnico', 'empresa', 'admin'].includes(callerProfile.rol)) {
    return json({ error: 'Solo un técnico o una empresa pueden invitar clientes.' }, 403)
  }

  let body: { email?: string; catalogoClienteId?: string | null }
  try {
    body = await req.json()
  } catch {
    return json({ error: 'Cuerpo inválido' }, 400)
  }
  const email = (body.email ?? '').trim().toLowerCase()
  const catalogoClienteId = body.catalogoClienteId ?? null
  if (!email || !email.includes('@')) return json({ error: 'Email no válido' }, 400)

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

  // No existe: crear cuenta cliente + email de invitación.
  const { data: invitado, error: errorInvite } = await admin.auth.admin.inviteUserByEmail(email, {
    data: { rol: 'cliente' },
    redirectTo: `${APP_URL}/restablecer`,
  })
  if (errorInvite || !invitado?.user) {
    return json({ error: 'No se pudo enviar la invitación: ' + (errorInvite?.message ?? '') }, 500)
  }

  const nuevoId = invitado.user.id
  // El trigger crea el perfil; se fija el rol cliente.
  await admin.from('profiles').update({ rol: 'cliente' }).eq('id', nuevoId)
  await copiarCatalogoAlPerfil(nuevoId)
  await crearColaboracion(nuevoId)

  return json({ estado: 'creado' })
})
