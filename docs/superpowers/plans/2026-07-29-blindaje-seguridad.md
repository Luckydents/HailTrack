# Blindaje de seguridad — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cerrar el registro público, atar cada archivo del Storage a su dueño sin cambiar quién ve qué, y bloquear por IP el abuso sostenido de los endpoints propios.

**Architecture:** El aislamiento de datos ya vive en las políticas RLS de Postgres y se deja intacto. El Storage deja de tener reglas propias y delega la lectura en esas mismas políticas mediante una función `SECURITY INVOKER`. Las cuentas dejan de nacer en el navegador y pasan a nacer en una Edge Function que corre con la clave de servicio y decide el rol.

**Tech Stack:** React 19 + Vite + TypeScript, Supabase (Postgres con RLS, Auth, Storage, Edge Functions en Deno), Vercel Edge Functions, vitest, zod.

## Global Constraints

- **La visibilidad entre colaboradores no cambia.** Ninguna tarea puede alterar quién ve qué. El Storage pregunta a las tablas; no reimplementa reglas.
- **`puede_leer_archivo` es `SECURITY INVOKER`.** Con `SECURITY DEFINER` saltaría la RLS y abriría justo lo que se cierra.
- **El rol se fija siempre desde el servidor.** Nunca se lee de `raw_user_meta_data`, que lo controla quien se registra.
- **Orden obligatorio:** la pantalla Usuarios (Tarea 6) va a producción antes de cerrar el registro (Tarea 7). Al revés deja la app sin forma de dar de alta técnicos y empresas.
- **La migración de rutas es copia → verifica → actualiza columna → borra, objeto a objeto.** La política del bucket no se toca hasta que el inventario de rutas viejas dé cero.
- Convención de rutas: `<usuarioId>/<tipo>/<vehiculoId>/...`, y `<usuarioId>/perfiles/logo.<ext>`.
- Bucket único: `documentos`.
- Mensajes de interfaz en español; comentarios de código en español, explicando el porqué.
- Cada tarea termina con `npx tsc --noEmit -p tsconfig.app.json` y `npx vitest run` en verde.
- Proyecto Supabase: `dacezxccribdhpemtefg`.

---

### Task 1: Helper de rutas con dueño

**Files:**
- Modify: `src/lib/storage.ts`
- Test: `src/lib/storage.test.ts` (crear)

**Interfaces:**
- Consumes: nada.
- Produces: `rutaConDueno(usuarioId: string, resto: string): string` y `duenoDeRuta(ruta: string): string | null`, que usarán las Tareas 2 y 3.

- [ ] **Step 1: Escribir el test que falla**

Crear `src/lib/storage.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import { rutaConDueno, duenoDeRuta } from './storage'

const UID = '521fa382-bc62-41ae-804e-60260e9e8029'

describe('rutaConDueno', () => {
  it('antepone el id del dueño', () => {
    expect(rutaConDueno(UID, 'reparaciones/abc/frontal.jpg')).toBe(
      `${UID}/reparaciones/abc/frontal.jpg`
    )
  })

  it('no duplica el dueño si la ruta ya lo lleva', () => {
    const ya = `${UID}/perfiles/logo.png`
    expect(rutaConDueno(UID, ya)).toBe(ya)
  })

  it('limpia barras sobrantes', () => {
    expect(rutaConDueno(UID, '/adjuntos/abc/foto.jpg')).toBe(`${UID}/adjuntos/abc/foto.jpg`)
  })
})

describe('duenoDeRuta', () => {
  it('devuelve el primer segmento cuando es un uuid', () => {
    expect(duenoDeRuta(`${UID}/reparaciones/abc/frontal.jpg`)).toBe(UID)
  })

  it('devuelve null en una ruta del formato viejo', () => {
    expect(duenoDeRuta('reparaciones/abc/frontal.jpg')).toBeNull()
  })
})
```

- [ ] **Step 2: Ejecutar el test y ver que falla**

Run: `npx vitest run src/lib/storage.test.ts`
Expected: FAIL — `rutaConDueno is not a function`.

- [ ] **Step 3: Implementar**

Añadir a `src/lib/storage.ts`:

```ts
// Toda ruta del bucket empieza por el id de su dueño: es lo que permite que la
// política de escritura sea "solo tu carpeta" sin consultar ninguna tabla.
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function rutaConDueno(usuarioId: string, resto: string): string {
  const limpio = resto.replace(/^\/+/, '')
  // Idempotente a propósito: hay llamadores que ya reciben la ruta completa
  // (por ejemplo al re-subir una foto existente) y volver a anteponer el id
  // crearía `uid/uid/...`.
  if (limpio.startsWith(`${usuarioId}/`)) return limpio
  return `${usuarioId}/${limpio}`
}

export function duenoDeRuta(ruta: string): string | null {
  const primero = ruta.split('/')[0]
  return UUID_RE.test(primero) ? primero : null
}
```

- [ ] **Step 4: Ejecutar el test y ver que pasa**

Run: `npx vitest run src/lib/storage.test.ts`
Expected: PASS, 5 tests.

- [ ] **Step 5: Commit**

```bash
git add src/lib/storage.ts src/lib/storage.test.ts
git commit -m "feat(storage): helper de rutas con el id del dueño"
```

---

### Task 2: Los 9 puntos de subida escriben en la carpeta del dueño

**Files:**
- Modify: `src/components/CampoFoto.tsx:53`, `src/components/CampoFotoLateral.tsx:56`, `src/components/GaleriaAdjuntos.tsx:71`, `src/components/ModalGolpesColisiones.tsx:184`, `src/lib/compartirReparaciones.ts:87`, `src/pages/CrearPresupuesto.tsx:475,608,712`, `src/pages/FichaReparacion.tsx:379,400`, `src/pages/ImportarPresupuesto.tsx:131`

**Interfaces:**
- Consumes: `rutaConDueno` de la Tarea 1.
- Produces: todas las rutas nuevas del formato `<usuarioId>/...`.

- [ ] **Step 1: Localizar cada punto de subida**

Run: `grep -rn "subirArchivo(" src/ | grep -v "src/lib/storage.ts"`
Expected: 9 llamadas en 8 ficheros.

- [ ] **Step 2: Envolver cada ruta**

En cada llamada, obtener el id del usuario de la sesión y envolver la ruta. Patrón, con `CampoFoto.tsx` como ejemplo (el resto es idéntico salvo el nombre de la variable de ruta):

```ts
// antes
await subirArchivo(rutaDestino, reducido)

// después
const { session } = useAuth()          // ya presente en la mayoría; añadir si falta
await subirArchivo(rutaConDueno(session!.user.id, rutaDestino), reducido)
```

En `src/lib/compartirReparaciones.ts:87` y en los módulos que no son componentes no hay hook: el id llega por parámetro desde el llamador, que sí lo tiene.

- [ ] **Step 3: Comprobar que no queda ninguna ruta sin envolver**

Run: `grep -rn "subirArchivo(" src/ | grep -v rutaConDueno | grep -v "src/lib/storage.ts"`
Expected: sin resultados.

- [ ] **Step 4: Verificar compilación y pruebas**

Run: `npx tsc --noEmit -p tsconfig.app.json && npx vitest run`
Expected: sin errores, 93 tests en verde (los 88 de antes mas los 5 de la Tarea 1).

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat(storage): las subidas escriben bajo el id del dueño"
```

---

### Task 3: Migrar los 52 objetos y las catorce columnas

**Files:**
- Create: `scripts/migrar-rutas-storage.mjs`

**Interfaces:**
- Consumes: `duenoDeRuta` de la Tarea 1 (reimplementado en el script, que corre en Node sin el bundle).
- Produces: el bucket entero con rutas `<usuarioId>/...` y las columnas actualizadas.

- [ ] **Step 1: Inventario previo**

Ejecutar contra el proyecto y guardar la salida:

```sql
select split_part(name,'/',1) as primer_segmento, count(*)
from storage.objects where bucket_id='documentos' group by 1 order by 2 desc;
```

Expected: 5 grupos (`presupuestos`, `reparaciones`, `adjuntos`, `perfiles`, `coches`), 52 objetos, ninguno con formato uuid.

- [ ] **Step 2: Escribir el script**

Crear `scripts/migrar-rutas-storage.mjs`. Recorre las catorce columnas, deduce el dueño de la fila padre, copia, verifica, actualiza y borra:

```js
// Migración de un solo uso: pasa las rutas del bucket a <usuarioId>/<ruta vieja>.
// Orden por objeto: copiar -> verificar -> actualizar la columna -> borrar.
// Si algo falla a mitad, el original sigue existiendo y la columna apunta a él.
import { createClient } from '@supabase/supabase-js'

const url = process.env.SUPABASE_URL
const key = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!url || !key) throw new Error('Faltan SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY')
const db = createClient(url, key)
const BUCKET = 'documentos'

// tabla, columna, y cómo llegar al id del dueño de esa fila.
const COLUMNAS = [
  { tabla: 'profiles', col: 'logo_url', dueno: (f) => f.id },
  { tabla: 'vehiculos', col: 'foto_frontal_url', dueno: (f) => f.creado_por },
  { tabla: 'vehiculos', col: 'foto_trasera_url', dueno: (f) => f.creado_por },
  { tabla: 'vehiculos', col: 'foto_bastidor_url', dueno: (f) => f.creado_por },
  { tabla: 'reparaciones', col: 'foto_frontal_url', dueno: (f) => f.creado_por },
  { tabla: 'reparaciones', col: 'foto_trasera_url', dueno: (f) => f.creado_por },
  { tabla: 'reparaciones', col: 'foto_bastidor_url', dueno: (f) => f.creado_por },
  { tabla: 'reparaciones', col: 'presupuesto_url', dueno: (f) => f.creado_por },
  { tabla: 'presupuestos', col: 'pdf_origen_url', dueno: (f) => f.creado_por },
  { tabla: 'presupuestos', col: 'pdf_path', dueno: (f) => f.creado_por },
  { tabla: 'adjuntos', col: 'archivo_url', dueno: null }, // se resuelve por el vehículo
  { tabla: 'presupuesto_lineas', col: 'foto1_url', dueno: null },
  { tabla: 'presupuesto_lineas', col: 'foto2_url', dueno: null },
  { tabla: 'presupuesto_lineas', col: 'video_url', dueno: null },
]

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const yaMigrada = (r) => UUID_RE.test(r.split('/')[0])

async function duenoDeFila(tabla, fila) {
  if (tabla === 'adjuntos') {
    const { data } = await db.from('vehiculos').select('creado_por').eq('id', fila.vehiculo_id).maybeSingle()
    return data?.creado_por ?? null
  }
  if (tabla === 'presupuesto_lineas') {
    const { data } = await db.from('presupuestos').select('creado_por').eq('id', fila.presupuesto_id).maybeSingle()
    return data?.creado_por ?? null
  }
  return null
}

async function mover(rutaVieja, dueno) {
  const nueva = `${dueno}/${rutaVieja}`
  const { error: eCopia } = await db.storage.from(BUCKET).copy(rutaVieja, nueva)
  if (eCopia && !String(eCopia.message).includes('exists')) throw eCopia
  const { data: comprobado } = await db.storage.from(BUCKET).list(nueva.split('/').slice(0, -1).join('/'))
  const nombre = nueva.split('/').pop()
  if (!comprobado?.some((o) => o.name === nombre)) throw new Error('copia no verificada: ' + nueva)
  return nueva
}

let movidos = 0
for (const { tabla, col, dueno } of COLUMNAS) {
  const cols = tabla === 'profiles' ? `id, ${col}` : `id, creado_por, ${col}`
  const extra = tabla === 'adjuntos' ? ', vehiculo_id' : tabla === 'presupuesto_lineas' ? ', presupuesto_id' : ''
  const { data: filas, error } = await db.from(tabla).select(cols + extra).not(col, 'is', null)
  if (error) throw error

  for (const fila of filas) {
    const ruta = fila[col]
    if (!ruta || yaMigrada(ruta)) continue
    const propietario = dueno ? dueno(fila) : await duenoDeFila(tabla, fila)
    if (!propietario) {
      console.warn('sin dueño, se deja como está:', tabla, col, fila.id, ruta)
      continue
    }
    const nueva = await mover(ruta, propietario)
    const { error: eUpd } = await db.from(tabla).update({ [col]: nueva }).eq('id', fila.id)
    if (eUpd) throw eUpd
    await db.storage.from(BUCKET).remove([ruta])
    movidos++
    console.log('ok', tabla, col, ruta, '->', nueva)
  }
}
console.log('objetos movidos:', movidos)
```

- [ ] **Step 3: Ejecutar la migración**

Run: `SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/migrar-rutas-storage.mjs`
Expected: una línea `ok` por objeto y `objetos movidos: 52`. Cualquier `sin dueño` hay que resolverlo a mano antes de seguir.

- [ ] **Step 4: Inventario posterior — la puerta de la Tarea 4**

```sql
select count(*) as rutas_viejas from storage.objects
where bucket_id='documentos'
  and split_part(name,'/',1) !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
```

Expected: `0`. Si no es cero, no se pasa a la Tarea 4.

- [ ] **Step 5: Commit**

```bash
git add scripts/migrar-rutas-storage.mjs
git commit -m "chore(storage): script de migracion de rutas al id del dueño"
```

---

### Task 4: Política del bucket y `puede_leer_archivo`

**Files:**
- Create: `supabase/migrations/0111_storage_por_usuario.sql`

**Interfaces:**
- Consumes: el bucket ya migrado (Tarea 3).
- Produces: la función `public.puede_leer_archivo(text)` y la política nueva.

- [ ] **Step 1: Escribir la migración**

Crear `supabase/migrations/0111_storage_por_usuario.sql`:

```sql
-- El bucket "documentos" tenia una sola politica: estar autenticado. Cualquier
-- usuario podia listar, descargar, sobrescribir y borrar los archivos de todos
-- los demas. Las tablas si estaban aisladas; el Storage no.
--
-- Escritura y borrado pasan a ser "solo tu carpeta". La lectura NO se decide
-- aqui: se le pregunta a las tablas, que ya saben quien ve que. Asi la
-- visibilidad entre colaboradores no cambia y sigue a las tablas si cambian.

-- Las tres consultas de puede_leer_archivo van por vehiculo_id.
create index if not exists idx_reparaciones_vehiculo_id on public.reparaciones (vehiculo_id);
create index if not exists idx_presupuestos_vehiculo_id on public.presupuestos (vehiculo_id);

-- SECURITY INVOKER a proposito (es el modo por defecto, explicito aqui porque
-- es la propiedad de la que depende todo): las subconsultas corren con la RLS
-- de quien pregunta. Con SECURITY DEFINER las saltaria y abriria el bucket.
create or replace function public.puede_leer_archivo(p_ruta text)
returns boolean
language sql
stable
security invoker
set search_path = public
as $$
  with partes as (
    select
      nullif(split_part(p_ruta, '/', 1), '') as dueno,
      nullif(split_part(p_ruta, '/', 2), '') as tipo,
      nullif(split_part(p_ruta, '/', 3), '') as entidad
  )
  select
    -- lo propio
    (select dueno from partes) = auth.uid()::text
    or public.es_admin()
    -- el logo de un perfil que ya puedo ver (mi contraparte en una colaboracion)
    or (
      (select tipo from partes) = 'perfiles'
      and exists (
        select 1 from public.profiles p
        where p.id::text = (select dueno from partes)
      )
    )
    -- archivos de un vehiculo: vale con que vea el vehiculo, su reparacion o su
    -- presupuesto. El reparto entre tecnico, empresa colaboradora, segundo
    -- tecnico y cliente vive en esas dos tablas, no en vehiculos.
    or exists (
      select 1 from public.vehiculos v
      where v.id::text = (select entidad from partes)
    )
    or exists (
      select 1 from public.reparaciones r
      where r.vehiculo_id::text = (select entidad from partes)
    )
    or exists (
      select 1 from public.presupuestos p
      where p.vehiculo_id::text = (select entidad from partes)
    );
$$;

revoke execute on function public.puede_leer_archivo(text) from public, anon;
grant execute on function public.puede_leer_archivo(text) to authenticated;

drop policy if exists documentos_all_authenticated on storage.objects;

create policy documentos_select on storage.objects
  for select to authenticated
  using (bucket_id = 'documentos' and public.puede_leer_archivo(name));

create policy documentos_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'documentos' and split_part(name, '/', 1) = auth.uid()::text);

create policy documentos_update on storage.objects
  for update to authenticated
  using (bucket_id = 'documentos' and split_part(name, '/', 1) = auth.uid()::text)
  with check (bucket_id = 'documentos' and split_part(name, '/', 1) = auth.uid()::text);

create policy documentos_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'documentos' and split_part(name, '/', 1) = auth.uid()::text);
```

- [ ] **Step 2: Aplicar la migración**

Aplicar con `apply_migration` (nombre `storage_por_usuario`) contra `dacezxccribdhpemtefg`.
Expected: `{"success": true}`.

- [ ] **Step 3: Probar el aislamiento como usuario real**

Ejecutar, sustituyendo el uuid por el de un técnico que tenga una reparación compartida:

```sql
select set_config('request.jwt.claims',
  json_build_object('sub','<uuid del tecnico>','role','authenticated')::text, false);
set role authenticated;
select count(*) as ve_total,
       count(*) filter (where split_part(name,'/',1) <> '<uuid del tecnico>') as ajenos_visibles
from storage.objects where bucket_id='documentos';
```

Expected: `ve_total` incluye sus archivos y los de las reparaciones que tiene compartidas; `ajenos_visibles` es mayor que cero **solo** por esos archivos compartidos. Comprobar uno a uno que cada ajeno visible pertenece a un vehículo con reparación o presupuesto que ese técnico ya veía antes.

- [ ] **Step 4: Probar que un tercero sin relación no ve nada ajeno**

Repetir el Step 3 con un usuario que no colabore con nadie.
Expected: `ajenos_visibles = 0`.

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/0111_storage_por_usuario.sql
git commit -m "feat(seguridad): el Storage delega la lectura en la RLS de las tablas"
```

---

### Task 5: Bloqueo por IP

**Files:**
- Create: `supabase/migrations/0112_bloqueos_ip.sql`
- Modify: `api/extraer-datos-coche.ts`, `api/extraer-presupuesto-pdf.ts`, `supabase/functions/invitar-cliente/index.ts`, `supabase/functions/invitar-perito/index.ts`

**Interfaces:**
- Consumes: el patrón de `consumir_rate_limit(p_clave, p_max, p_ventana_seg)`.
- Produces: `ip_bloqueada(p_ip text) returns boolean`, `registrar_abuso(p_ip text, p_motivo text) returns timestamptz`, `desbloquear_ip(p_ip text)`; las usa la Tarea 6.

- [ ] **Step 1: Escribir la migración**

Crear `supabase/migrations/0112_bloqueos_ip.sql`:

```sql
-- Rate limiting solo devuelve 429: quien lo supera puede seguir intentandolo
-- indefinidamente, solo que mas despacio. Esto bloquea de verdad, con duracion
-- creciente por reincidencia.
--
-- Los umbrales son deliberadamente altos: un usuario normal no roza el limite
-- de 10 peticiones cada 15 minutos, asi que hacen falta 3 excesos para que
-- salte. El primer bloqueo dura 15 minutos y hay desbloqueo manual.
create table if not exists public.bloqueos_ip (
  ip text primary key,
  motivo text not null,
  hasta timestamptz not null,
  veces int not null default 1,
  creado_en timestamptz not null default now()
);

alter table public.bloqueos_ip enable row level security;
-- Sin policy a proposito, igual que rate_limits: solo se toca por RPC.

create or replace function public.ip_bloqueada(p_ip text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.bloqueos_ip b where b.ip = p_ip and b.hasta > now());
$$;

-- Duracion creciente: 15 min -> 1 h -> 24 h, y de ahi no sube.
create or replace function public.registrar_abuso(p_ip text, p_motivo text)
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  v_veces int;
  v_dur interval;
  v_hasta timestamptz;
begin
  select coalesce(veces, 0) into v_veces from public.bloqueos_ip where ip = p_ip;
  v_veces := coalesce(v_veces, 0) + 1;
  v_dur := case when v_veces >= 3 then interval '24 hours'
                when v_veces = 2 then interval '1 hour'
                else interval '15 minutes' end;
  v_hasta := now() + v_dur;

  insert into public.bloqueos_ip (ip, motivo, hasta, veces)
  values (p_ip, p_motivo, v_hasta, v_veces)
  on conflict (ip) do update
    set motivo = excluded.motivo, hasta = excluded.hasta, veces = excluded.veces;

  return v_hasta;
end;
$$;

create or replace function public.desbloquear_ip(p_ip text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.es_admin() then
    raise exception 'Solo un admin puede desbloquear una IP';
  end if;
  delete from public.bloqueos_ip where ip = p_ip;
end;
$$;

create or replace function public.listar_bloqueos_ip()
returns table (ip text, motivo text, hasta timestamptz, veces int)
language sql
stable
security definer
set search_path = public
as $$
  select b.ip, b.motivo, b.hasta, b.veces
  from public.bloqueos_ip b
  where public.es_admin()
  order by b.hasta desc;
$$;

revoke execute on function public.desbloquear_ip(text) from public, anon;
revoke execute on function public.listar_bloqueos_ip() from public, anon;
grant execute on function public.desbloquear_ip(text) to authenticated;
grant execute on function public.listar_bloqueos_ip() to authenticated;
```

- [ ] **Step 2: Aplicar la migración**

Aplicar con `apply_migration` (nombre `bloqueos_ip`).
Expected: `{"success": true}`.

- [ ] **Step 3: Integrar en los cuatro endpoints existentes**

En cada endpoint, antes de cualquier trabajo y justo después de resolver la IP:

```ts
// Bloqueo por IP: se comprueba antes que nada, incluso antes del rate limit.
const { data: bloqueada } = await admin.rpc('ip_bloqueada', { p_ip: ip })
if (bloqueada === true) {
  return json({ error: 'Acceso temporalmente bloqueado.' }, 403)
}
```

Y donde hoy se devuelve 429 por rate limit, o 400 por zod, contar el abuso:

```ts
// Tres excesos seguidos y la IP se bloquea; un usuario normal no llega aqui.
await admin.rpc('registrar_abuso', { p_ip: ip, p_motivo: 'rate_limit' })
```

Para zod, el motivo es `'cuerpo_invalido'`.

- [ ] **Step 4: Probar el ciclo completo**

Contra el proyecto:

```sql
select public.registrar_abuso('203.0.113.9', 'prueba');   -- 15 min
select public.ip_bloqueada('203.0.113.9');                -- true
select public.registrar_abuso('203.0.113.9', 'prueba');   -- 1 h
select public.registrar_abuso('203.0.113.9', 'prueba');   -- 24 h
select ip, veces, hasta from public.bloqueos_ip where ip='203.0.113.9';
delete from public.bloqueos_ip where ip='203.0.113.9';
```

Expected: `veces` llega a 3 y `hasta` sube a 24 horas; `ip_bloqueada` devuelve `true`.

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/0112_bloqueos_ip.sql api/ supabase/functions/
git commit -m "feat(seguridad): bloqueo por IP con duracion creciente"
```

---

### Task 6: Edge Function `crear-usuario` y pantalla Usuarios

**Files:**
- Create: `supabase/functions/crear-usuario/index.ts`
- Create: `src/pages/Usuarios.tsx`
- Modify: `src/App.tsx`, `src/components/SidebarContenido.tsx`

**Interfaces:**
- Consumes: `listar_usuarios()`, `listar_bloqueos_ip()` y `desbloquear_ip()` de la Tarea 5.
- Produces: la ruta `/usuarios` y la función `crear-usuario`.

- [ ] **Step 1: Escribir la Edge Function**

Crear `supabase/functions/crear-usuario/index.ts`, copiando la estructura de `invitar-perito/index.ts` (CORS con allowlist, zod, rate limit **y la comprobacion `ip_bloqueada` que la Tarea 5 dejo en esa funcion**) y cambiando el cuerpo por:

```ts
const bodySchema = z.object({
  email: z.string().email().max(200),
  nombre: z.string().max(120).optional(),
  rol: z.enum(['tecnico', 'empresa', 'perito', 'cliente', 'taller', 'comercial']),
})

// Solo admin. Se comprueba con la clave de servicio contra profiles: nunca se
// confia en lo que diga el cliente ni en los metadatos del usuario.
const { data: callerProfile } = await admin
  .from('profiles').select('rol').eq('id', caller.id).single()
if (callerProfile?.rol !== 'admin') {
  return json({ error: 'Solo un administrador puede crear usuarios.' }, 403)
}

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
await admin.from('profiles').update({ rol: parsed.data.rol, nombre }).eq('id', creado.user.id)

return json({ estado: 'creado', email, password_temporal: password }, 200, {
  'Cache-Control': 'no-store',
})
```

- [ ] **Step 2: Desplegar la función**

Desplegar `crear-usuario` en el proyecto `dacezxccribdhpemtefg`.
Expected: despliegue correcto.

- [ ] **Step 3: Escribir la pantalla**

Crear `src/pages/Usuarios.tsx` con la misma estructura que `src/pages/Peritos.tsx` (cabecera con `EnlaceVolver`, listado en `.lista-entidades`, modal de alta, credenciales mostradas una sola vez). Las partes que no salen de copiar esa pantalla son estas:

```tsx
const ROLES = ['tecnico', 'empresa', 'perito', 'cliente', 'taller', 'comercial'] as const

export function Usuarios() {
  const { profile } = useAuth()
  // Puerta ademas de la ruta: la pantalla no existe para quien no es admin.
  if (profile?.rol !== 'admin') return <Navigate to="/" replace />

  const [usuarios, setUsuarios] = useState<UsuarioListado[]>([])
  const [bloqueos, setBloqueos] = useState<BloqueoIp[]>([])

  const cargar = useCallback(async () => {
    const [u, b] = await Promise.all([
      supabase.rpc('listar_usuarios'),
      supabase.rpc('listar_bloqueos_ip'),
    ])
    setUsuarios((u.data ?? []) as UsuarioListado[])
    setBloqueos((b.data ?? []) as BloqueoIp[])
  }, [])

  async function crear(email: string, nombre: string, rol: string) {
    // fetch directo, no functions.invoke: invoke consume el cuerpo y en un
    // error (403, 429) no deja leer el motivo real.
    const { data: { session } } = await supabase.auth.getSession()
    const resp = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/crear-usuario`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session?.access_token ?? ''}`,
      },
      body: JSON.stringify({ email, nombre: nombre || undefined, rol }),
    })
    const cuerpo = await resp.json()
    if (!resp.ok || cuerpo.error) throw new Error(cuerpo.error ?? 'No se pudo crear la cuenta.')
    return cuerpo as { email: string; password_temporal: string }
  }

  async function desbloquear(ip: string) {
    await supabase.rpc('desbloquear_ip', { p_ip: ip })
    await cargar()
  }
  // ...listado de usuarios, modal de alta y seccion "IPs bloqueadas" con un
  // boton Desbloquear por fila, todo con el marcado de Peritos.tsx.
}
```

Tipos que necesita la pantalla:

```ts
interface UsuarioListado { id: string; nombre: string; email: string; rol: string }
interface BloqueoIp { ip: string; motivo: string; hasta: string; veces: number }
```

- [ ] **Step 4: Enrutar y enlazar**

En `src/App.tsx`, añadir el lazy import y la ruta `/usuarios` dentro de `RutaProtegida`. En `src/components/SidebarContenido.tsx`, añadir el ítem `{ ruta: '/usuarios', etiqueta: 'Usuarios' }` a la sección Negocio **solo cuando `profile?.rol === 'admin'`**, igual que se hace con Facturas.

- [ ] **Step 5: Verificar y commitear**

Run: `npx tsc --noEmit -p tsconfig.app.json && npx vitest run && npm run build`
Expected: todo en verde.

```bash
git add -A
git commit -m "feat(admin): pantalla Usuarios y alta de cuentas desde el servidor"
```

---

### Task 7: Cerrar el registro público

**Files:**
- Modify: `src/pages/Login.tsx`

**Interfaces:**
- Consumes: la pantalla Usuarios de la Tarea 6, que ya debe estar en producción.
- Produces: un login sin registro.

- [ ] **Step 1: Confirmar que la alternativa existe**

Comprobar en producción que `/usuarios` funciona y ha creado al menos una cuenta.
Expected: cuenta creada y con sesión iniciada correctamente. **Si no, esta tarea no empieza.**

- [ ] **Step 2: Cerrar el registro en Auth**

```bash
curl -X PATCH -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" \
  -H "Content-Type: application/json" -d '{"disable_signup": true}' \
  https://api.supabase.com/v1/projects/dacezxccribdhpemtefg/config/auth
```

Expected: HTTP 200. Verificar releyendo la config que `disable_signup` es `true`.

- [ ] **Step 3: Comprobar que el registro ya no funciona**

```bash
curl -s -X POST "$VITE_SUPABASE_URL/auth/v1/signup" -H "apikey: $VITE_SUPABASE_ANON_KEY" \
  -H "Content-Type: application/json" \
  -d '{"email":"prueba-cierre@example.com","password":"Pdrtrack-2026!"}'
```

Expected: error de registro deshabilitado; la cuenta no aparece en `auth.users`.

- [ ] **Step 4: Quitar el modo signup del login**

En `src/pages/Login.tsx`: el tipo de `modo` pasa a `'login' | 'reset'`; se eliminan `handleSignup`, los estados `confirmarPassword` y `nombre`, sus campos, el bloque de reglas de contraseña y el botón *Crear cuenta*. Queda el enlace *He olvidado mi contraseña*.

- [ ] **Step 5: Verificar y commitear**

Run: `npx tsc --noEmit -p tsconfig.app.json && npx vitest run && npm run build`
Expected: todo en verde.

```bash
git add src/pages/Login.tsx
git commit -m "feat(seguridad): cerrar el registro publico"
```

---

### Task 8: Verificación completa

**Files:**
- Create: `docs/superpowers/specs/2026-07-29-blindaje-seguridad-verificacion.md`

**Interfaces:**
- Consumes: todo lo anterior.
- Produces: el acta de verificación.

- [ ] **Step 1: Ejecutar la tabla de la spec**

Ejecutar los doce casos de la sección 5 de `docs/superpowers/specs/2026-07-29-blindaje-seguridad-design.md`, anotando el comando y su salida real.

- [ ] **Step 2: Prestar atención especial a los dos casos de colaboración**

El técnico con reparación compartida **ve** esas fotos; ese mismo técnico **no ve** otra foto de la misma empresa que no le corresponda. Si alguno de los dos falla, la Tarea 4 no está bien y hay que volver a ella.

- [ ] **Step 3: Repasar los avisos de Supabase**

Run: `get_advisors` (security) sobre `dacezxccribdhpemtefg`.
Expected: ningún aviso nuevo respecto a los 84 de partida; en particular ninguno sobre `bloqueos_ip` ni sobre las políticas nuevas del bucket.

- [ ] **Step 4: Escribir el acta**

Crear el documento con una fila por caso: qué se probó, con qué comando y qué devolvió.

- [ ] **Step 5: Commit**

```bash
git add docs/superpowers/specs/2026-07-29-blindaje-seguridad-verificacion.md
git commit -m "docs: acta de verificacion del blindaje de seguridad"
```
