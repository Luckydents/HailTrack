# Confirmación de colaboración del Perito — Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development. Steps use checkbox (`- [ ]`).

**Goal:** El creador de un perito queda auto-confirmado; una empresa/técnico adicional queda pendiente hasta que el perito confirme. El perito ve el nombre comercial del colaborador en la solicitud, en una lista de empresas colaboradoras y en cada reparación.

**Architecture:** Añade `estado` a `colaboraciones_perito` (patrón de `colaboraciones` 0025). Visibilidad del perito por funciones `SECURITY DEFINER` (sin recursión). La Edge Function marca confirmada (perito nuevo) o pendiente (existente).

**Tech Stack:** React + Vite + TypeScript, Supabase (Postgres + RLS + Edge Functions).

## Global Constraints

- Migración: **0080**. La aplica el controlador (`db push` con `dangerouslyDisableSandbox:true`); verifica con MCP `execute_sql`. Edge Function la despliega el controlador (MCP `deploy_edge_function`). Subagentes: solo frontend + `npm run build`.
- `notify pgrst, 'reload schema'` al final de la migración.
- Nombre comercial con fallback: `coalesce(nullif(trim(p.nombre_comercial),''), nullif(trim(p.nombre_fiscal),''), nullif(trim(u.raw_user_meta_data->>'nombre'),''), u.email)`.
- Sin policies RLS recursivas: el perito accede por funciones `SECURITY DEFINER`.
- Cuentas de prueba (contraseña `Dexter12345!`): `info@luckydents.com` (empresa, creó el perito de prueba), `pau.mestres.job@gmail.com` (empresa Andanar), perito `perito-test-0718@luckydents.com` (contraseña ya cambiada a `PeritoNuevo2026`).

---

### Task A1: Migración 0080 — estado + RPCs

**Files:** Create `supabase/migrations/0080_perito_confirmacion.sql`

- [ ] **Step 1: Escribir la migración**

```sql
-- Confirmación de colaboración del perito. El creador queda confirmado; las
-- empresas adicionales, pendientes hasta que el perito confirme. Visibilidad del
-- perito por funciones SECURITY DEFINER (sin recursión).

alter table public.colaboraciones_perito
  add column if not exists estado text not null default 'pendiente'
  check (estado in ('pendiente','confirmada','rechazada'));

-- Backfill: las colaboraciones ya existentes (sub-proyecto 3) eran del creador;
-- se marcan confirmadas para no romper lo ya verificado.
update public.colaboraciones_perito set estado = 'confirmada' where estado = 'pendiente';

-- Solo peritos con colaboración confirmada aparecen para asignar.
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
  where cp.estado = 'confirmada'
    and (
      cp.invitador_id = auth.uid()
      or (p_colaboradora is not null
          and public.es_colaborador_confirmado(p_colaboradora)
          and cp.invitador_id = p_colaboradora)
    );
$function$;

-- Solicitudes de colaboración pendientes del perito (con nombre comercial del que solicita).
create or replace function public.mis_solicitudes_perito()
 returns table(colaboracion_id uuid, invitador_nombre text)
 language sql stable security definer set search_path to 'public'
as $function$
  select
    cp.id,
    coalesce(
      nullif(trim(p.nombre_comercial), ''),
      nullif(trim(p.nombre_fiscal), ''),
      nullif(trim(u.raw_user_meta_data->>'nombre'), ''),
      u.email
    )
  from public.colaboraciones_perito cp
  join public.profiles p on p.id = cp.invitador_id
  join auth.users u on u.id = cp.invitador_id
  where cp.perito_usuario_id = auth.uid() and cp.estado = 'pendiente'
  order by cp.created_at desc;
$function$;

-- Empresas/técnicos confirmados que colaboran con el perito.
create or replace function public.mis_empresas_colaboradoras_perito()
 returns table(invitador_id uuid, nombre text)
 language sql stable security definer set search_path to 'public'
as $function$
  select
    cp.invitador_id,
    coalesce(
      nullif(trim(p.nombre_comercial), ''),
      nullif(trim(p.nombre_fiscal), ''),
      nullif(trim(u.raw_user_meta_data->>'nombre'), ''),
      u.email
    )
  from public.colaboraciones_perito cp
  join public.profiles p on p.id = cp.invitador_id
  join auth.users u on u.id = cp.invitador_id
  where cp.perito_usuario_id = auth.uid() and cp.estado = 'confirmada'
  order by 2;
$function$;

-- El perito acepta/deniega una solicitud pendiente suya.
create or replace function public.perito_responder_solicitud(p_colaboracion uuid, p_aceptar boolean)
 returns void
 language plpgsql security definer set search_path to 'public'
as $function$
begin
  update public.colaboraciones_perito
    set estado = case when p_aceptar then 'confirmada' else 'rechazada' end
    where id = p_colaboracion
      and perito_usuario_id = auth.uid()
      and estado = 'pendiente';
end;
$function$;

-- Reparaciones del perito, ahora con el nombre comercial de quien la creó/asignó.
create or replace function public.mis_reparaciones_perito()
 returns table(
   id uuid, presupuesto_id uuid, num_presupuesto text,
   estado_peritaje text, observaciones text, cliente_snapshot jsonb,
   empresa_nombre text,
   marca text, modelo text, color text, matricula text, bastidor text,
   foto_frontal_url text, foto_trasera_url text, foto_bastidor_url text,
   created_at timestamptz
 )
 language sql stable security definer set search_path to 'public'
as $function$
  select
    r.id, r.presupuesto_id, pr.num_presupuesto,
    r.estado_peritaje, r.observaciones, r.cliente_snapshot,
    coalesce(
      nullif(trim(cp.nombre_comercial), ''),
      nullif(trim(cp.nombre_fiscal), ''),
      nullif(trim(cu.raw_user_meta_data->>'nombre'), ''),
      cu.email
    ) as empresa_nombre,
    v.marca, v.modelo, v.color, v.matricula, v.bastidor,
    v.foto_frontal_url, v.foto_trasera_url, v.foto_bastidor_url,
    r.created_at
  from public.reparaciones r
  left join public.vehiculos v on v.id = r.vehiculo_id
  left join public.presupuestos pr on pr.id = r.presupuesto_id
  left join public.profiles cp on cp.id = r.creado_por
  left join auth.users cu on cu.id = r.creado_por
  where r.perito_usuario_id = auth.uid()
  order by r.created_at desc;
$function$;

grant execute on function public.mis_solicitudes_perito() to authenticated;
grant execute on function public.mis_empresas_colaboradoras_perito() to authenticated;
grant execute on function public.perito_responder_solicitud(uuid, boolean) to authenticated;

notify pgrst, 'reload schema';
```

- [ ] **Step 2: (Controlador) aplicar y verificar** (`db push`; MCP `execute_sql` comprueba la columna `estado`, el backfill y las 3 funciones nuevas).

- [ ] **Step 3: Commit**

```bash
git add supabase/migrations/0080_perito_confirmacion.sql
git commit -m "feat(sql): estado de colaboración del perito + RPCs de solicitudes/empresas (0080)"
```

---

### Task A2: Edge Function `invitar-perito` — estado de la colaboración

**Files:** Modify `supabase/functions/invitar-perito/index.ts`

- [ ] **Step 1: `crearColaboracion` acepta estado**

Sustituir la función interna:
```ts
  async function crearColaboracion(peritoId: string, estado: 'confirmada' | 'pendiente') {
    // Upsert; si ya existía y estaba rechazada, se reabre a pendiente (re-solicitud).
    await admin.from('colaboraciones_perito').upsert(
      { invitador_id: caller.id, perito_usuario_id: peritoId, estado },
      { onConflict: 'invitador_id,perito_usuario_id' }
    )
  }
```

- [ ] **Step 2: perito existente → pendiente; nuevo → confirmada**

En la rama del perito existente:
```ts
  if (existente) {
    if (existente.rol !== 'perito') {
      return json({ error: 'Ese email ya pertenece a otro tipo de usuario.' }, 409)
    }
    await crearColaboracion(existente.id, 'pendiente')
    return json({ estado: 'solicitado' })
  }
```
En la rama del perito nuevo (tras `createUser` + `update profiles`):
```ts
  await crearColaboracion(nuevoId, 'confirmada')
```
(el resto de esa rama —email best-effort y `return json({ estado: 'creado', email, password_temporal: password })`— igual.)

- [ ] **Step 3: (Controlador) desplegar** vía MCP `deploy_edge_function` (nombre `invitar-perito`, verify_jwt true), verificar ACTIVE.

- [ ] **Step 4: Commit**

```bash
git add supabase/functions/invitar-perito/index.ts
git commit -m "feat: invitar-perito marca confirmada (creador) o pendiente (adicional)"
```

---

### Task B1: `SelectorPerito` — aviso de solicitud enviada

**Files:** Modify `src/components/SelectorPerito.tsx`

**Contexto:** `anadir` hace `fetch` a `invitar-perito` y lee `cuerpo` `{ estado?, email?, password_temporal?, error? }`. Hoy: si `estado==='creado' && password_temporal` muestra credenciales; si no, cierra el modal y selecciona el perito por email. Ahora la respuesta del existente es `estado:'solicitado'` (no confirmado aún → no está en la lista → no se puede seleccionar).

- [ ] **Step 1: Manejar `solicitado`**

Añadir un estado para el aviso de solicitud, junto a `credenciales`:
```tsx
  const [solicitud, setSolicitud] = useState(false)
```
En `abrirModal`, resetear también: `setSolicitud(false)`.
Cambiar el bloque final de `anadir` (tras el guard de error) por:
```tsx
    setGuardando(false)
    await cargar()
    if (cuerpo.estado === 'creado' && cuerpo.password_temporal) {
      // Perito nuevo: creador auto-confirmado; se muestran credenciales y se selecciona.
      setCredenciales({ email: cuerpo.email ?? email, password: cuerpo.password_temporal })
      const nuevo = (
        (await supabase.rpc('listar_peritos_disponibles', { p_colaboradora: empresaColaboradoraId }))
          .data as PeritoDisponible[] | null
      )?.find((p) => p.email === email.trim().toLowerCase())
      if (nuevo) onCambiar(nuevo.perito_usuario_id)
    } else {
      // Perito existente: solicitud enviada, pendiente de que el perito confirme.
      setSolicitud(true)
    }
```
(elimina el bloque anterior que seleccionaba el perito y el `setModalAbierto(false)` del else previo; ahora el modal permanece para mostrar el aviso.)

- [ ] **Step 2: Render del aviso de solicitud**

En el `<Modal>`, junto a la rama `credenciales ? (...)`, añadir la rama `solicitud`:
```tsx
          {credenciales ? (
            /* ...bloque de credenciales existente... */
          ) : solicitud ? (
            <div className="formulario-ficha">
              <p className="mensaje-info">
                Solicitud enviada. El perito debe confirmar la colaboración antes de que
                puedas asignarle reparaciones.
              </p>
              <div className="acciones-lista">
                <button type="button" onClick={() => setModalAbierto(false)}>Hecho</button>
              </div>
            </div>
          ) : (
            /* ...formulario existente... */
          )}
```
(mantener el orden real del JSX; solo intercalar la rama `solicitud` entre `credenciales` y el formulario.)

- [ ] **Step 3: Build**

Run: `npm run build` — Expected: limpio.

- [ ] **Step 4: Commit**

```bash
git add src/components/SelectorPerito.tsx
git commit -m "feat: SelectorPerito avisa 'solicitud enviada' cuando el perito ya existía"
```

---

### Task B2: `MisPeritajes` — solicitudes, empresas colaboradoras, nombre por reparación

**Files:** Modify `src/pages/MisPeritajes.tsx`

- [ ] **Step 1: Tipos + estado + carga**

En `interface FilaPerito` añadir `empresa_nombre: string | null`.
Añadir tipos e estado:
```tsx
interface Solicitud { colaboracion_id: string; invitador_nombre: string | null }
interface EmpresaColab { invitador_id: string; nombre: string | null }
```
```tsx
  const [solicitudes, setSolicitudes] = useState<Solicitud[]>([])
  const [empresas, setEmpresas] = useState<EmpresaColab[]>([])
```
Ampliar `cargar` para traer también solicitudes y empresas:
```tsx
  const cargar = useCallback(async () => {
    setCargandoLista(true)
    const [{ data: reps }, { data: sols }, { data: emps }] = await Promise.all([
      supabase.rpc('mis_reparaciones_perito'),
      supabase.rpc('mis_solicitudes_perito'),
      supabase.rpc('mis_empresas_colaboradoras_perito'),
    ])
    setLista((reps ?? []) as FilaPerito[])
    setSolicitudes((sols ?? []) as Solicitud[])
    setEmpresas((emps ?? []) as EmpresaColab[])
    setCargandoLista(false)
  }, [])
```

- [ ] **Step 2: Responder solicitud**

```tsx
  async function responder(colaboracionId: string, aceptar: boolean) {
    await supabase.rpc('perito_responder_solicitud', {
      p_colaboracion: colaboracionId,
      p_aceptar: aceptar,
    })
    await cargar()
  }
```

- [ ] **Step 3: Render de las secciones**

Antes de la `<ul className="lista-entidades">` de reparaciones, añadir:
```tsx
      {solicitudes.length > 0 && (
        <section>
          <h2>Solicitudes de colaboración</h2>
          <ul className="lista-entidades">
            {solicitudes.map((s) => (
              <li key={s.colaboracion_id} className="tarjeta">
                <p><strong>{s.invitador_nombre ?? 'Una empresa'}</strong> quiere colaborar contigo.</p>
                <div className="acciones-lista">
                  <button type="button" onClick={() => responder(s.colaboracion_id, true)}>Aceptar</button>
                  <button type="button" className="boton-secundario" onClick={() => responder(s.colaboracion_id, false)}>
                    Denegar
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {empresas.length > 0 && (
        <section>
          <h2>Empresas colaboradoras</h2>
          <ul className="lista-entidades">
            {empresas.map((e) => (
              <li key={e.invitador_id} className="tarjeta">{e.nombre ?? '—'}</li>
            ))}
          </ul>
        </section>
      )}
```
En cada `<li>` de reparación, bajo el nº de presupuesto, mostrar la empresa:
```tsx
            {fila.empresa_nombre && (
              <p className="nota-campo">Empresa: {fila.empresa_nombre}</p>
            )}
```

- [ ] **Step 4: Build**

Run: `npm run build` — Expected: limpio.

- [ ] **Step 5: Commit**

```bash
git add src/pages/MisPeritajes.tsx
git commit -m "feat: MisPeritajes muestra solicitudes, empresas colaboradoras y empresa por reparación"
```

---

## Cierre

- [ ] **Verificación e2e (controlador, navegador + MCP)**:
  - Empresa creadora (info) añade perito nuevo → colaboración `confirmada`, puede asignar al momento.
  - Empresa adicional (Andanar) añade el perito existente → respuesta `solicitado`, aviso; el perito NO aparece aún en el desplegable de Andanar.
  - Perito en `/mis-peritajes`: ve la solicitud con el nombre comercial de Andanar; Aceptar → Andanar ya puede asignarle (aparece en su desplegable); "Empresas colaboradoras" lista a Andanar (y a info); cada reparación muestra el nombre comercial de la empresa. Denegar deja a Andanar sin poder asignar.
- [ ] **`npm run build` limpio.**
- [ ] **finishing-a-development-branch**: merge a `master` + actualizar `memory/estado-hailtrack.md`.

## Cobertura del spec

- Creador auto-confirmado / adicional pendiente → A2.
- Solo confirmados asignables → A1 (`listar_peritos_disponibles` filtra estado).
- Perito ve nombre comercial (solicitud, lista empresas, por reparación) → A1 (RPCs) + B2.
- Confirmar/denegar → A1 (`perito_responder_solicitud`) + B2.
- Aviso "solicitud enviada" al técnico → B1.
