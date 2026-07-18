# Usuarios Perito — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Asignar un perito a una reparación (desplegable + alta inline con contraseña temporal); el perito accede a una pantalla reducida donde solo cambia el estado de peritaje (pendiente/aprobado/rechazado).

**Architecture:** Reutiliza el patrón del usuario Cliente (sub-proyecto 2): datos del perito accesibles por funciones `SECURITY DEFINER` (sin policies RLS recursivas, lección 0076), pantalla reducida al estilo `MisPresupuestos`, alta vía Edge Function service-role. La visibilidad cruzada de peritos con una empresa colaboradora reutiliza `es_colaborador_confirmado` (0077). El PDF del perito se renderiza con el `cliente_snapshot` de la reparación (0078), sin leer `clientes`.

**Tech Stack:** React + Vite + TypeScript, Supabase (Postgres + RLS + Edge Functions), jsPDF.

## Global Constraints

- Migraciones numeradas en `supabase/migrations/`. Siguiente: **0079**.
- **El controlador aplica las migraciones a producción** (`db push` con `dangerouslyDisableSandbox:true`) y **despliega la Edge Function** (MCP `deploy_edge_function`). El subagente NO aplica migraciones ni despliega funciones; solo escribe archivos + `npm run build`.
- Tras crear/cambiar RPC o añadir columnas usadas en inserts: `notify pgrst, 'reload schema';` al final de la migración.
- Verificación DB (lectura): MCP `execute_sql` (SELECT). Registro de migraciones: MCP `list_migrations`.
- Rol `perito` YA existe en el enum (`profiles_rol_check`, 0015) y en `type Rol`. No se añade.
- Nunca una policy RLS de tabla A que consulte tabla B cuya policy consulte A (recursión). El perito accede a sus datos SOLO por funciones `SECURITY DEFINER`.
- Credenciales del perito: SIEMPRE se muestran en pantalla; el email es best-effort.
- Cuentas de prueba: `info@luckydents.com` (empresa), `paumestres98@gmail.com` (técnico), `pau.mestres.job@gmail.com` (empresa Andanar). Pau autorizó los logins.

---

## FASE A — Modelo de datos + creación de cuentas de perito

### Task A1: Migración 0079 — columnas, tabla de enlace y RPCs

**Files:**
- Create: `supabase/migrations/0079_usuarios_perito.sql`

**Interfaces:**
- Produces: `reparaciones.perito_usuario_id`, `reparaciones.estado_peritaje`; tabla `colaboraciones_perito`; RPCs `listar_peritos_disponibles(uuid)`, `mis_reparaciones_perito()`, `presupuesto_de_reparacion_perito(uuid)`, `lineas_de_reparacion_perito(uuid)`, `perfil_creador_de_reparacion_perito(uuid)`, `perito_cambiar_estado_peritaje(uuid,text)`.

- [ ] **Step 1: Escribir la migración**

```sql
-- Sub-proyecto 3: usuarios Perito. El perito se asigna a una reparación y solo
-- cambia su estado de peritaje. Accede a sus datos por funciones SECURITY DEFINER
-- (sin policies recursivas, lección 0076). Visibilidad cruzada de peritos con una
-- empresa colaboradora vía es_colaborador_confirmado (0077).

-- Columnas en reparaciones
alter table public.reparaciones
  add column if not exists perito_usuario_id uuid references auth.users(id);
alter table public.reparaciones
  add column if not exists estado_peritaje text not null default 'pendiente'
  check (estado_peritaje in ('pendiente','aprobado','rechazado'));

-- Enlace perito ↔ técnico/empresa que colabora con él (espejo de colaboraciones_cliente)
create table if not exists public.colaboraciones_perito (
  id                uuid primary key default gen_random_uuid(),
  invitador_id      uuid not null references auth.users(id) on delete cascade default auth.uid(),
  perito_usuario_id uuid not null references auth.users(id) on delete cascade,
  created_at        timestamptz not null default now(),
  unique (invitador_id, perito_usuario_id)
);
alter table public.colaboraciones_perito enable row level security;
create policy "colab_perito_select" on public.colaboraciones_perito
  for select using (invitador_id = auth.uid() or perito_usuario_id = auth.uid() or public.es_admin());
create policy "colab_perito_insert" on public.colaboraciones_perito
  for insert with check (invitador_id = auth.uid() or public.es_admin());
create policy "colab_perito_delete" on public.colaboraciones_perito
  for delete using (invitador_id = auth.uid() or public.es_admin());

-- Peritos disponibles para asignar: los míos, y (si hay colaboradora confirmada)
-- los de esa empresa colaboradora.
create or replace function public.listar_peritos_disponibles(p_colaboradora uuid default null)
 returns table(perito_usuario_id uuid, nombre text, email text)
 language sql stable security definer set search_path to 'public'
as $function$
  select distinct on (cp.perito_usuario_id)
    cp.perito_usuario_id,
    coalesce(
      nullif(trim(p.nombre_fiscal), ''),
      nullif(trim(u.raw_user_meta_data->>'nombre'), ''),
      nullif(trim(p.nombre), ''),
      u.email
    ),
    u.email
  from public.colaboraciones_perito cp
  join public.profiles p on p.id = cp.perito_usuario_id
  join auth.users u on u.id = cp.perito_usuario_id
  where cp.invitador_id = auth.uid()
     or (p_colaboradora is not null
         and public.es_colaborador_confirmado(p_colaboradora)
         and cp.invitador_id = p_colaboradora);
$function$;

-- Reparaciones asignadas al perito (datos reducidos + coche + presupuesto).
create or replace function public.mis_reparaciones_perito()
 returns table(
   id uuid, presupuesto_id uuid, num_presupuesto text,
   estado_peritaje text, observaciones text, cliente_snapshot jsonb,
   marca text, modelo text, color text, matricula text, bastidor text,
   foto_frontal_url text, foto_trasera_url text, foto_bastidor_url text,
   created_at timestamptz
 )
 language sql stable security definer set search_path to 'public'
as $function$
  select
    r.id, r.presupuesto_id, pr.num_presupuesto,
    r.estado_peritaje, r.observaciones, r.cliente_snapshot,
    v.marca, v.modelo, v.color, v.matricula, v.bastidor,
    v.foto_frontal_url, v.foto_trasera_url, v.foto_bastidor_url,
    r.created_at
  from public.reparaciones r
  left join public.vehiculos v on v.id = r.vehiculo_id
  left join public.presupuestos pr on pr.id = r.presupuesto_id
  where r.perito_usuario_id = auth.uid()
  order by r.created_at desc;
$function$;

-- Datos para el PDF (solo si la reparación es del perito).
create or replace function public.presupuesto_de_reparacion_perito(p_reparacion uuid)
 returns setof public.presupuestos
 language sql stable security definer set search_path to 'public'
as $function$
  select pr.* from public.reparaciones r
  join public.presupuestos pr on pr.id = r.presupuesto_id
  where r.id = p_reparacion and r.perito_usuario_id = auth.uid();
$function$;

create or replace function public.lineas_de_reparacion_perito(p_reparacion uuid)
 returns setof public.presupuesto_lineas
 language sql stable security definer set search_path to 'public'
as $function$
  select l.* from public.reparaciones r
  join public.presupuesto_lineas l on l.presupuesto_id = r.presupuesto_id
  where r.id = p_reparacion and r.perito_usuario_id = auth.uid();
$function$;

create or replace function public.perfil_creador_de_reparacion_perito(p_reparacion uuid)
 returns setof public.profiles
 language sql stable security definer set search_path to 'public'
as $function$
  select pf.* from public.reparaciones r
  join public.presupuestos pr on pr.id = r.presupuesto_id
  join public.profiles pf on pf.id = pr.creado_por
  where r.id = p_reparacion and r.perito_usuario_id = auth.uid();
$function$;

-- El perito cambia SOLO su estado de peritaje, y solo en sus reparaciones.
create or replace function public.perito_cambiar_estado_peritaje(p_reparacion uuid, p_estado text)
 returns void
 language plpgsql security definer set search_path to 'public'
as $function$
begin
  if p_estado not in ('pendiente','aprobado','rechazado') then
    raise exception 'Estado de peritaje no válido';
  end if;
  update public.reparaciones
    set estado_peritaje = p_estado
    where id = p_reparacion and perito_usuario_id = auth.uid();
end;
$function$;

grant execute on function public.listar_peritos_disponibles(uuid) to authenticated;
grant execute on function public.mis_reparaciones_perito() to authenticated;
grant execute on function public.presupuesto_de_reparacion_perito(uuid) to authenticated;
grant execute on function public.lineas_de_reparacion_perito(uuid) to authenticated;
grant execute on function public.perfil_creador_de_reparacion_perito(uuid) to authenticated;
grant execute on function public.perito_cambiar_estado_peritaje(uuid, text) to authenticated;

notify pgrst, 'reload schema';
```

- [ ] **Step 2: (Controlador) aplicar la migración a producción**

El controlador ejecuta `db push` con `dangerouslyDisableSandbox:true` y verifica con MCP `execute_sql` que existen las columnas, la tabla y las 6 funciones.

- [ ] **Step 3: Commit**

```bash
git add supabase/migrations/0079_usuarios_perito.sql
git commit -m "feat(sql): usuarios perito — columnas, colaboraciones_perito y RPCs (0079)"
```

---

### Task A2: Tipos y flujo de la reparación

**Files:**
- Modify: `src/lib/tipos.ts`
- Modify: `src/lib/fichaReparacion.ts`

**Interfaces:**
- Consumes: nada nuevo.
- Produces: `type EstadoPeritaje`; `Reparacion.perito_usuario_id`, `Reparacion.estado_peritaje`; `ReparacionCampos` omite `estado_peritaje`; `reparacionVacia().perito_usuario_id = null`; `unir()` mapea `perito_usuario_id`.

- [ ] **Step 1: Tipos en `tipos.ts`**

Añadir el tipo (junto a `EstadoPresupuesto`, aprox. línea 262):
```ts
export type EstadoPeritaje = 'pendiente' | 'aprobado' | 'rechazado'
```
En `interface Reparacion` (junto a `cliente_id`), añadir:
```ts
  // Perito asignado (lo elige el técnico/empresa en la ficha) y su veredicto.
  perito_usuario_id: string | null
  estado_peritaje: EstadoPeritaje
```
En `ReparacionCampos` (el `Omit`), añadir `estado_peritaje` a la lista de campos omitidos (lo gestiona el perito/DB, no el formulario), dejando `perito_usuario_id` DENTRO (sí es del formulario):
```ts
export type ReparacionCampos = Omit<
  Reparacion,
  | 'id'
  | 'created_at'
  | 'vehiculo_id'
  | 'creado_por'
  | 'oculta_creador'
  | 'oculta_tecnico'
  | 'oculta_empresa_colab'
  | 'cliente_snapshot'
  | 'empresa_colaboradora_snapshot'
  | 'estado_peritaje'
>
```
En `reparacionVacia()` (aprox. línea 373), añadir `perito_usuario_id: null,` al objeto devuelto.

- [ ] **Step 2: `unir()` en `fichaReparacion.ts`**

En `unir()` (aprox. línea 49-86), añadir al objeto devuelto:
```ts
    perito_usuario_id: reparacion.perito_usuario_id,
```
(`separarReparacion` ya reenvía cualquier campo de `ReparacionFormulario` que no sea del vehículo, así que `perito_usuario_id` fluye solo al insert/update.)

- [ ] **Step 3: Verificar build**

Run: `npm run build`
Expected: build limpio. Si algún literal tipado como `Reparacion` rompe por `estado_peritaje`, NO lo hagas opcional; las filas vienen de Supabase con casts.

- [ ] **Step 4: Commit**

```bash
git add src/lib/tipos.ts src/lib/fichaReparacion.ts
git commit -m "feat: tipos perito en reparación (perito_usuario_id, estado_peritaje)"
```

---

### Task A3: Edge Function `invitar-perito`

**Files:**
- Create: `supabase/functions/invitar-perito/index.ts`

**Interfaces:**
- Produces: endpoint POST `{ email, nombre? }` → `{ estado: 'colaborando' }` si ya existía; `{ estado: 'creado', email, password_temporal }` si se creó.

- [ ] **Step 1: Escribir la función** (patrón de `invitar-cliente`, con creación de cuenta + contraseña temporal en vez de magic-link)

```ts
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

  async function crearColaboracion(peritoId: string) {
    await admin.from('colaboraciones_perito').upsert(
      { invitador_id: caller.id, perito_usuario_id: peritoId },
      { onConflict: 'invitador_id,perito_usuario_id', ignoreDuplicates: true }
    )
  }

  const { data: encontrados } = await admin.rpc('buscar_usuario_por_email', { p_email: email })
  const existente = (encontrados ?? [])[0] as { id: string; rol: string } | undefined

  if (existente) {
    if (existente.rol !== 'perito') {
      return json({ error: 'Ese email ya pertenece a otro tipo de usuario.' }, 409)
    }
    await crearColaboracion(existente.id)
    return json({ estado: 'colaborando' })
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
  await crearColaboracion(nuevoId)
  // Email best-effort (no bloquea; puede fallar si Auth no tiene SMTP).
  try {
    await admin.auth.admin.inviteUserByEmail(email, { redirectTo: `${APP_URL}/cambiar-contrasena` })
  } catch (_) { /* ignorado */ }

  return json({ estado: 'creado', email, password_temporal: password })
})
```

- [ ] **Step 2: (Controlador) desplegar la función** vía MCP `deploy_edge_function` (nombre `invitar-perito`), verificar ACTIVE.

- [ ] **Step 3: Commit**

```bash
git add supabase/functions/invitar-perito/index.ts
git commit -m "feat: Edge Function invitar-perito (alta con contraseña temporal)"
```

---

## FASE B — UI en la ficha de reparación

### Task B1: Componente `SelectorPerito`

**Files:**
- Create: `src/components/SelectorPerito.tsx`

**Interfaces:**
- Consumes: RPC `listar_peritos_disponibles(uuid)`, Edge Function `invitar-perito`.
- Produces: componente `SelectorPerito` con props `{ valor: string | null; onCambiar: (id: string | null) => void; empresaColaboradoraId: string | null }`.

- [ ] **Step 1: Escribir el componente**

```tsx
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabaseClient'
import { Modal } from './Modal'

interface PeritoDisponible {
  perito_usuario_id: string
  nombre: string | null
  email: string
}

interface Props {
  valor: string | null
  onCambiar: (id: string | null) => void
  empresaColaboradoraId: string | null
}

export function SelectorPerito({ valor, onCambiar, empresaColaboradoraId }: Props) {
  const [peritos, setPeritos] = useState<PeritoDisponible[]>([])
  const [modalAbierto, setModalAbierto] = useState(false)
  const [email, setEmail] = useState('')
  const [nombre, setNombre] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [credenciales, setCredenciales] = useState<{ email: string; password: string } | null>(null)

  const cargar = useCallback(async () => {
    const { data } = await supabase.rpc('listar_peritos_disponibles', {
      p_colaboradora: empresaColaboradoraId,
    })
    setPeritos((data ?? []) as PeritoDisponible[])
  }, [empresaColaboradoraId])

  useEffect(() => {
    cargar()
  }, [cargar])

  function abrirModal() {
    setError(null)
    setCredenciales(null)
    setEmail('')
    setNombre('')
    setModalAbierto(true)
  }

  async function anadir(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setGuardando(true)
    const { data, error: err } = await supabase.functions.invoke('invitar-perito', {
      body: { email, nombre },
    })
    setGuardando(false)
    if (err || (data && (data as { error?: string }).error)) {
      setError((data as { error?: string })?.error ?? 'No se pudo dar de alta el perito.')
      return
    }
    await cargar()
    const resp = data as { estado: string; email?: string; password_temporal?: string }
    if (resp.estado === 'creado' && resp.password_temporal) {
      // Mostrar credenciales; el técnico se las pasa al perito.
      setCredenciales({ email: resp.email ?? email, password: resp.password_temporal })
    } else {
      setModalAbierto(false)
    }
    // Seleccionar el perito recién añadido (por email).
    const nuevo = (
      (await supabase.rpc('listar_peritos_disponibles', { p_colaboradora: empresaColaboradoraId }))
        .data as PeritoDisponible[] | null
    )?.find((p) => p.email === email.trim().toLowerCase())
    if (nuevo) onCambiar(nuevo.perito_usuario_id)
  }

  return (
    <div className="selector-entidad">
      <label>
        <span>Perito (opcional)</span>
        <select value={valor ?? ''} onChange={(e) => onCambiar(e.target.value || null)}>
          <option value="">Sin perito</option>
          {peritos.map((p) => (
            <option key={p.perito_usuario_id} value={p.perito_usuario_id}>
              {p.nombre || p.email}
            </option>
          ))}
        </select>
      </label>
      <button type="button" className="boton-enlace" onClick={abrirModal} aria-label="Añadir perito">
        +
      </button>

      {modalAbierto && (
        <Modal titulo="Añadir perito" onCerrar={() => setModalAbierto(false)}>
          {credenciales ? (
            <div className="formulario-ficha">
              <p className="mensaje-info">
                Perito creado. Pásale estas credenciales; deberá cambiar la contraseña en su
                primer acceso.
              </p>
              <p><strong>Email:</strong> {credenciales.email}</p>
              <p><strong>Contraseña temporal:</strong> {credenciales.password}</p>
              <div className="acciones-lista">
                <button type="button" onClick={() => setModalAbierto(false)}>Hecho</button>
              </div>
            </div>
          ) : (
            <form className="formulario-ficha" onSubmit={anadir}>
              <label>
                Email
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
              </label>
              <label>
                Nombre (opcional)
                <input type="text" value={nombre} onChange={(e) => setNombre(e.target.value)} />
              </label>
              {error && <p className="mensaje-error">{error}</p>}
              <div className="acciones-lista">
                <button type="submit" disabled={guardando}>
                  {guardando ? 'Añadiendo...' : 'Añadir'}
                </button>
                <button type="button" className="boton-secundario" onClick={() => setModalAbierto(false)}>
                  Cancelar
                </button>
              </div>
            </form>
          )}
        </Modal>
      )}
    </div>
  )
}
```

- [ ] **Step 2: Verificar build**

Run: `npm run build`
Expected: build limpio.

- [ ] **Step 3: Commit**

```bash
git add src/components/SelectorPerito.tsx
git commit -m "feat: SelectorPerito (desplegable + alta inline con credenciales temporales)"
```

---

### Task B2: Integrar `SelectorPerito` + badge de estado en la ficha de reparación

**Files:**
- Modify: `src/pages/FichaReparacion.tsx`

**Interfaces:**
- Consumes: `SelectorPerito` (Task B1); `Reparacion.perito_usuario_id`/`estado_peritaje` (Task A2).

- [ ] **Step 1: Colocar el `SelectorPerito`**

Importar el componente. Junto al `<SelectorColaboradora ...>` de la ficha (aprox. línea 640), añadir:
```tsx
                <SelectorPerito
                  valor={datos.perito_usuario_id}
                  onCambiar={(id) => actualizar('perito_usuario_id', id)}
                  empresaColaboradoraId={datos.empresa_colaboradora_id}
                />
```

- [ ] **Step 2: Badge de estado de peritaje (solo lectura para técnico/empresa)**

Cargar el estado de peritaje de la fila (viene en `ficha.reparacion.estado_peritaje`); guardarlo en un estado `estadoPeritaje` en el `useEffect` de carga (`cargarFicha(id!).then(...)`, junto a `setCreadoPor(...)`):
```tsx
        setEstadoPeritaje(ficha.reparacion.estado_peritaje)
```
Declarar `const [estadoPeritaje, setEstadoPeritaje] = useState<EstadoPeritaje>('pendiente')` (importar `EstadoPeritaje` de `../lib/tipos`). Y mostrar un badge cerca del selector de perito, solo cuando hay perito asignado:
```tsx
              {datos.perito_usuario_id && (
                <p className="nota-campo">
                  Peritaje: <strong>{
                    { pendiente: 'Pendiente', aprobado: 'Aprobado', rechazado: 'Rechazado' }[estadoPeritaje]
                  }</strong>
                </p>
              )}
```

- [ ] **Step 3: Verificar build + navegador**

Run: `npm run build`
Expected: build limpio.
Navegador (técnico/empresa): abrir/crear una reparación, el desplegable "Perito" lista los disponibles; "+" abre el modal; asignar un perito persiste `perito_usuario_id`.

- [ ] **Step 4: Commit**

```bash
git add src/pages/FichaReparacion.tsx
git commit -m "feat: asignar perito y ver estado de peritaje en la ficha de reparación"
```

---

## FASE C — Pantalla reducida del perito + primer login

### Task C1: Cambio de contraseña forzado en el primer login

**Files:**
- Create: `src/pages/CambiarContrasena.tsx`
- Modify: `src/components/RutaProtegida.tsx`
- Modify: `src/App.tsx`

**Interfaces:**
- Produces: página `CambiarContrasena`; redirección por `must_change_password`.

- [ ] **Step 1: Página `CambiarContrasena.tsx`**

```tsx
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'

export function CambiarContrasena() {
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function guardar(e: React.FormEvent) {
    e.preventDefault()
    if (password.length < 6) {
      setError('La contraseña debe tener al menos 6 caracteres.')
      return
    }
    setGuardando(true)
    setError(null)
    const { error: err } = await supabase.auth.updateUser({
      password,
      data: { must_change_password: false },
    })
    setGuardando(false)
    if (err) {
      setError('No se pudo cambiar la contraseña: ' + err.message)
      return
    }
    navigate('/', { replace: true })
  }

  return (
    <div className="pantalla-centrada">
      <form className="formulario-ficha tarjeta" onSubmit={guardar}>
        <h1>Cambia tu contraseña</h1>
        <p className="nota-campo">Es tu primer acceso: define una contraseña nueva.</p>
        <label>
          Contraseña nueva
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </label>
        {error && <p className="mensaje-error">{error}</p>}
        <button type="submit" disabled={guardando}>{guardando ? 'Guardando...' : 'Guardar'}</button>
      </form>
    </div>
  )
}
```

- [ ] **Step 2: Redirección en `RutaProtegida.tsx`**

Antes de la redirección del rol cliente, añadir el chequeo del flag (`session.user.user_metadata`):
```tsx
  if (cargando) return <p className="mensaje-carga">Cargando...</p>
  if (!session) return <Navigate to="/login" replace />
  if (session.user.user_metadata?.must_change_password) {
    return <Navigate to="/cambiar-contrasena" replace />
  }
  if (profile?.rol === 'cliente') return <Navigate to="/mis-presupuestos" replace />
  if (profile?.rol === 'perito') return <Navigate to="/mis-peritajes" replace />
  return <AppShell>{children}</AppShell>
```
(la línea del rol `perito` la usa la Task C2; añadirla ya aquí no molesta aunque `/mis-peritajes` se cree en C2.)

- [ ] **Step 3: Rutas en `App.tsx`**

Importar `CambiarContrasena` y añadir la ruta junto a `/mis-presupuestos` (aprox. línea 39), fuera de `RutaProtegida`:
```tsx
          <Route path="/cambiar-contrasena" element={<CambiarContrasena />} />
```

- [ ] **Step 4: Verificar build**

Run: `npm run build`
Expected: build limpio.

- [ ] **Step 5: Commit**

```bash
git add src/pages/CambiarContrasena.tsx src/components/RutaProtegida.tsx src/App.tsx
git commit -m "feat: cambio de contraseña forzado en el primer login"
```

---

### Task C2: Pantalla reducida del perito `MisPeritajes`

**Files:**
- Create: `src/pages/MisPeritajes.tsx`
- Modify: `src/App.tsx`

**Interfaces:**
- Consumes: RPCs `mis_reparaciones_perito`, `presupuesto_de_reparacion_perito`, `lineas_de_reparacion_perito`, `perfil_creador_de_reparacion_perito`, `perito_cambiar_estado_peritaje`; `entidadDesdeSnapshot` (snapshotPrueba); `EstadoPeritaje`.

- [ ] **Step 1: Página `MisPeritajes.tsx`** (patrón de `MisPresupuestos.tsx`)

```tsx
import { useCallback, useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../contexts/AuthContext'
import { previsualizarPresupuestoPdf } from '../lib/exportarPresupuestoPdf'
import { entidadDesdeSnapshot } from '../lib/snapshotPrueba'
import { Modal } from '../components/Modal'
import type { Presupuesto, PresupuestoLinea, Vehiculo, Profile, Entidad, EstadoPeritaje } from '../lib/tipos'

interface FilaPerito {
  id: string
  presupuesto_id: string | null
  num_presupuesto: string | null
  estado_peritaje: EstadoPeritaje
  observaciones: string | null
  cliente_snapshot: Entidad | null
  marca: string | null
  modelo: string | null
  color: string | null
  matricula: string | null
  bastidor: string | null
  foto_frontal_url: string | null
  foto_trasera_url: string | null
  foto_bastidor_url: string | null
}

const ESTADOS: { valor: EstadoPeritaje; etiqueta: string }[] = [
  { valor: 'pendiente', etiqueta: 'Pendiente' },
  { valor: 'aprobado', etiqueta: 'Aprobado' },
  { valor: 'rechazado', etiqueta: 'Rechazado' },
]

export function MisPeritajes() {
  const { session, profile, cargando } = useAuth()
  const [lista, setLista] = useState<FilaPerito[]>([])
  const [cargandoLista, setCargandoLista] = useState(true)
  const [pdfUrl, setPdfUrl] = useState<string | null>(null)
  const [generandoPdf, setGenerandoPdf] = useState(false)

  const cargar = useCallback(async () => {
    setCargandoLista(true)
    const { data } = await supabase.rpc('mis_reparaciones_perito')
    setLista((data ?? []) as FilaPerito[])
    setCargandoLista(false)
  }, [])

  useEffect(() => {
    if (session) cargar()
  }, [session, cargar])

  async function cambiarEstado(fila: FilaPerito, estado: EstadoPeritaje) {
    await supabase.rpc('perito_cambiar_estado_peritaje', { p_reparacion: fila.id, p_estado: estado })
    setLista((prev) => prev.map((x) => (x.id === fila.id ? { ...x, estado_peritaje: estado } : x)))
  }

  async function verPdf(fila: FilaPerito) {
    setGenerandoPdf(true)
    const [{ data: pres }, { data: lineas }, { data: perfilRows }] = await Promise.all([
      supabase.rpc('presupuesto_de_reparacion_perito', { p_reparacion: fila.id }),
      supabase.rpc('lineas_de_reparacion_perito', { p_reparacion: fila.id }),
      supabase.rpc('perfil_creador_de_reparacion_perito', { p_reparacion: fila.id }),
    ])
    const presupuesto = ((pres ?? []) as Presupuesto[])[0] ?? null
    const perfil = ((perfilRows ?? []) as Profile[])[0] ?? null
    if (!presupuesto) {
      setGenerandoPdf(false)
      return
    }
    const coche = {
      marca: fila.marca, modelo: fila.modelo, color: fila.color, matricula: fila.matricula,
      bastidor: fila.bastidor, foto_frontal_url: fila.foto_frontal_url,
      foto_trasera_url: fila.foto_trasera_url, foto_bastidor_url: fila.foto_bastidor_url,
    } as Vehiculo
    const url = await previsualizarPresupuestoPdf(
      presupuesto,
      (lineas ?? []) as PresupuestoLinea[],
      coche,
      entidadDesdeSnapshot(fila.cliente_snapshot),
      perfil,
      true
    )
    setGenerandoPdf(false)
    setPdfUrl(url)
  }

  function cerrarPdf() {
    if (pdfUrl) URL.revokeObjectURL(pdfUrl)
    setPdfUrl(null)
  }

  if (cargando) return <p className="mensaje-carga">Cargando...</p>
  if (!session) return <Navigate to="/login" replace />

  return (
    <div className="pantalla">
      <header className="cabecera-pagina">
        <h1>Mis peritajes</h1>
        <button type="button" className="boton-secundario boton-pequeno" onClick={() => supabase.auth.signOut()}>
          Cerrar sesión
        </button>
      </header>

      {profile && profile.rol !== 'perito' && (
        <p className="nota-campo">Esta pantalla es para usuarios Perito.</p>
      )}

      {cargandoLista && <p className="mensaje-carga">Cargando...</p>}
      {!cargandoLista && lista.length === 0 && <p>Todavía no tienes reparaciones asignadas.</p>}

      <ul className="lista-entidades">
        {lista.map((fila) => (
          <li key={fila.id} className="tarjeta">
            <div className="fila-entidad-info">
              <strong>{fila.num_presupuesto ?? 'Sin presupuesto'}</strong>
              <span className="nota-campo">
                {[fila.marca, fila.modelo, fila.matricula].filter(Boolean).join(' · ')}
              </span>
            </div>
            {fila.observaciones && <p className="nota-campo">{fila.observaciones}</p>}
            <label>
              Peritaje
              <select value={fila.estado_peritaje} onChange={(e) => cambiarEstado(fila, e.target.value as EstadoPeritaje)}>
                {ESTADOS.map((s) => (
                  <option key={s.valor} value={s.valor}>{s.etiqueta}</option>
                ))}
              </select>
            </label>
            <div className="acciones-lista">
              <button type="button" className="boton-secundario" disabled={generandoPdf || !fila.presupuesto_id} onClick={() => verPdf(fila)}>
                {generandoPdf ? 'Generando...' : 'Ver PDF'}
              </button>
            </div>
          </li>
        ))}
      </ul>

      {pdfUrl && (
        <Modal titulo="Presupuesto" onCerrar={cerrarPdf}>
          <iframe title="PDF" src={pdfUrl} style={{ width: '100%', height: '70vh', border: 0 }} />
        </Modal>
      )}
    </div>
  )
}
```

- [ ] **Step 2: Ruta en `App.tsx`**

Importar `MisPeritajes` y añadir la ruta junto a `/mis-presupuestos`:
```tsx
          <Route path="/mis-peritajes" element={<MisPeritajes />} />
```
(La redirección del rol perito a `/mis-peritajes` ya la añadió C1 en `RutaProtegida`.)

- [ ] **Step 3: Verificar build**

Run: `npm run build`
Expected: build limpio.

- [ ] **Step 4: Commit**

```bash
git add src/pages/MisPeritajes.tsx src/App.tsx
git commit -m "feat: pantalla reducida del perito (mis peritajes) + routing"
```

---

## Cierre

- [ ] **Verificación e2e (controlador, navegador + curl/MCP)**:
  - Técnico/empresa: desplegable de peritos lista los disponibles (míos + los de una empresa colaboradora confirmada); "+ añadir perito" crea la cuenta y MUESTRA las credenciales temporales; asignar persiste `perito_usuario_id`.
  - Login del perito con la contraseña temporal → forzado a `/cambiar-contrasena` → tras cambiarla, ve `/mis-peritajes` con sus reparaciones; cambia el estado (pendiente/aprobado/rechazado) y persiste (verificar en DB); no ve el panel normal.
  - Aislamiento: un perito no ve reparaciones de otros; `listar_peritos_disponibles` no filtra peritos de cuentas sin colaboración.
- [ ] **`npm run build` limpio.**
- [ ] **finishing-a-development-branch**: merge a `master` (Vercel despliega) + actualizar `memory/estado-hailtrack.md` (sub-proyecto 3 hecho; tanda usuarios/comisión completa).

## Notas de cobertura del spec

- Rol perito + `estado_peritaje` (pendiente/aprobado/rechazado) → A1, A2, C2.
- Desplegable con peritos míos + los de la empresa colaboradora → A1 (`listar_peritos_disponibles`), B1, B2.
- Alta inline con contraseña temporal + email best-effort + mostrar en pantalla → A3, B1.
- Cambio de contraseña forzado en primer login → A3 (flag), C1.
- Pantalla reducida (PDF, coche+fotos, observaciones RO, solo edita estado) → A1 (RPCs), C2.
- Sin recursión RLS (todo por SECURITY DEFINER) → A1.
- PDF sin leer `clientes` (usa `cliente_snapshot`) → A1 (`mis_reparaciones_perito` devuelve el snapshot), C2.
