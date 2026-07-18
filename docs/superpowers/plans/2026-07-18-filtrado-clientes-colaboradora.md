# Filtrado de clientes por empresa colaboradora + protección de pruebas — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Al crear un presupuesto para una empresa colaboradora B, mostrar/crear solo los clientes de B; y conservar para A (snapshot + PDF guardado) la ficha y la prueba aunque B cancele la colaboración o borre datos.

**Architecture:** Fase A añade un helper SQL `SECURITY DEFINER` de "colaboración confirmada" y amplía la RLS de `clientes` para que A vea/cree clientes de sus colaboradoras; el frontend filtra el desplegable por `creado_por`. Fase B congela (snapshot jsonb) los datos de cliente y empresa colaboradora en presupuestos y reparaciones, renderiza el PDF y la ficha desde el snapshot, y sube el PDF del presupuesto al bucket privado `documentos`.

**Tech Stack:** React + Vite + TypeScript, Supabase (Postgres + RLS + Storage), jsPDF, Vitest.

## Global Constraints

- Migraciones SQL numeradas en `supabase/migrations/`. Siguientes números: **0077** (fase A), **0078** (fase B).
- Aplicar migración a producción con: `set -a; . ./.env.local; set +a; npx supabase db push --linked` (es deploy real → pedir permiso fuera de auto-mode).
- Tras crear/cambiar una función RPC o añadir columnas usadas en inserts: `notify pgrst, 'reload schema';` al final de la migración (o curl a la Management API), o PostgREST devuelve el esquema viejo.
- Verificación DB (solo lectura): `curl -X POST https://api.supabase.com/v1/projects/dacezxccribdhpemtefg/database/query -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" -d '{"query":"..."}'`.
- Tests unitarios: solo Vitest sobre helpers puros (`npx vitest run <archivo>`). RLS y frontend se verifican con curl / navegador, no con tests.
- Patrón de helper de seguridad: `SECURITY DEFINER set search_path = public`, igual que `public.es_admin()`.
- Bucket de Storage: `documentos` (privado). Policy existente `documentos_all_authenticated` permite a cualquier autenticado leer/escribir → no hacen falta policies nuevas de Storage. Rutas se guardan como texto; se leen con `urlFirmada`.
- Cuentas de prueba: `info@luckydents.com` (empresa), `pau.mestres.job@gmail.com` (empresa Andanar), `paumestres98@gmail.com` (técnico Andanar). Pau autorizó los logins.
- Nunca una policy RLS de tabla A que consulte tabla B cuya policy consulte A (recursión, lección 0076). Por eso el chequeo de colaboración va en función `SECURITY DEFINER`.

---

## FASE A — Filtrado de clientes por empresa colaboradora

### Task A1: Migración 0077 — helper de colaboración + RLS de clientes

**Files:**
- Create: `supabase/migrations/0077_clientes_de_colaboradora.sql`

**Interfaces:**
- Produces: función SQL `public.es_colaborador_confirmado(otro uuid) returns boolean`; policies `clientes_select_por_rol` y `clientes_insert_propio` ampliadas.

- [ ] **Step 1: Escribir la migración**

```sql
-- Sub-proyecto 4, fase A: el técnico/empresa A puede ver y crear los clientes de
-- una empresa colaboradora B con la que tiene colaboración CONFIRMADA. El chequeo
-- va en función SECURITY DEFINER (bypassa RLS de colaboraciones) para no cerrar
-- ciclo de recursión con la policy de clientes (lección 0076).

create or replace function public.es_colaborador_confirmado(otro uuid)
returns boolean
language sql
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.colaboraciones c
    where c.estado = 'confirmada'
      and (
        (c.tecnico_id = auth.uid() and c.empresa_id = otro) or
        (c.empresa_id = auth.uid() and c.tecnico_id = otro)
      )
  );
$$;

grant execute on function public.es_colaborador_confirmado(uuid) to authenticated;

-- SELECT: además de lo propio y admin, los clientes de una colaboradora confirmada.
drop policy if exists "clientes_select_por_rol" on public.clientes;
create policy "clientes_select_por_rol" on public.clientes
  for select
  using (
    creado_por = auth.uid()
    or public.es_admin()
    or public.es_colaborador_confirmado(creado_por)
  );

-- INSERT: además de lo propio y admin, poder crear un cliente en la cuenta de una
-- colaboradora confirmada (creado_por = B).
drop policy if exists "clientes_insert_propio" on public.clientes;
create policy "clientes_insert_propio" on public.clientes
  for insert
  with check (
    creado_por = auth.uid()
    or public.es_admin()
    or public.es_colaborador_confirmado(creado_por)
  );

notify pgrst, 'reload schema';
```

- [ ] **Step 2: Aplicar la migración (deploy, pedir permiso)**

Run: `set -a; . ./.env.local; set +a; npx supabase db push --linked`
Expected: aplica `0077` sin error; `supabase migration list --linked` muestra 0077 en remoto.

- [ ] **Step 3: Verificar aislamiento y visibilidad con curl**

Con token de `paumestres98@gmail.com` (técnico A, colaborador confirmado de una empresa B): consultar `select count(*) from clientes` y comprobar que aparecen clientes cuyo `creado_por` = B. Con una empresa NO colaboradora: comprobar que sus clientes NO aparecen.
Expected: A ve clientes de B; A NO ve clientes de una empresa sin colaboración confirmada.

- [ ] **Step 4: Commit**

```bash
git add supabase/migrations/0077_clientes_de_colaboradora.sql
git commit -m "feat(sql): A ve/crea clientes de su empresa colaboradora (0077)"
```

---

### Task A2: `SelectorEntidad` filtra clientes por colaboradora

**Files:**
- Modify: `src/components/SelectorEntidad.tsx`

**Interfaces:**
- Consumes: nada nuevo.
- Produces: prop opcional `creadoPorFiltro?: string | null` en `SelectorEntidad`.

- [ ] **Step 1: Añadir la prop y filtrar la carga**

En `Props` añadir `creadoPorFiltro?: string | null`. En la firma del componente añadir `creadoPorFiltro = null`. Cambiar `cargar` para filtrar cuando aplica:

```tsx
interface Props {
  tabla: 'empresas' | 'clientes'
  etiqueta: string
  valor: string | null
  onCambiar: (id: string | null, entidad: Entidad | null) => void
  requerido?: boolean
  // Cuando viene (solo clientes): el desplegable muestra únicamente los clientes
  // de esa cuenta (empresa colaboradora), y "+" los crea en su cuenta.
  creadoPorFiltro?: string | null
}

export function SelectorEntidad({ tabla, etiqueta, valor, onCambiar, requerido = false, creadoPorFiltro = null }: Props) {
```

```tsx
  const cargar = useCallback(async () => {
    let query = supabase.from(tabla).select('*').order('nombre_comercial', { ascending: true })
    if (tabla === 'clientes' && creadoPorFiltro) {
      query = query.eq('creado_por', creadoPorFiltro)
    }
    const { data } = await query
    setEntidades(data ?? [])
  }, [tabla, creadoPorFiltro])
```

- [ ] **Step 2: Crear el cliente en la cuenta de B + aviso**

En `crear`, cuando hay filtro, insertar con `creado_por` explícito:

```tsx
  async function crear(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setGuardando(true)

    const fila =
      tabla === 'clientes' && creadoPorFiltro
        ? { ...datosNuevo, creado_por: creadoPorFiltro }
        : datosNuevo
    const { data, error } = await supabase.from(tabla).insert(fila).select().single()
    setGuardando(false)

    if (error) {
      setError('No se pudo crear: ' + error.message)
      return
    }

    setEntidades((prev) =>
      [...prev, data].sort((a, b) => a.nombre_comercial.localeCompare(b.nombre_comercial))
    )
    onCambiar(data.id, data)
    setModalAbierto(false)
  }
```

Dentro del `<Modal>`, justo antes del `<fieldset>`, mostrar el aviso solo cuando se crea para una colaboradora:

```tsx
            {tabla === 'clientes' && creadoPorFiltro && (
              <p className="mensaje-info">
                Este cliente se creará en la cuenta de la empresa colaboradora.
              </p>
            )}
```

- [ ] **Step 3: Verificar build**

Run: `npm run build`
Expected: build limpio (sin errores de tipos).

- [ ] **Step 4: Commit**

```bash
git add src/components/SelectorEntidad.tsx
git commit -m "feat: SelectorEntidad filtra clientes por empresa colaboradora"
```

---

### Task A3: Cablear `colaboradoraId` en el flujo de crear presupuesto

**Files:**
- Modify: `src/components/CamposDatosVehiculo.tsx`
- Modify: `src/pages/CrearPresupuesto.tsx`

**Interfaces:**
- Consumes: `SelectorEntidad` prop `creadoPorFiltro` (Task A2).
- Produces: prop opcional `colaboradoraId?: string | null` en `CamposDatosVehiculo`.

- [ ] **Step 1: `CamposDatosVehiculo` acepta y baja `colaboradoraId`**

En la interfaz `Props` de `CamposDatosVehiculo` añadir `colaboradoraId?: string | null`. En la firma añadir `colaboradoraId = null`. En el `<SelectorEntidad tabla="clientes" ...>` (aprox. línea 154) añadir la prop:

```tsx
          <SelectorEntidad
            tabla="clientes"
            etiqueta="Cliente"
            valor={datos.cliente_id}
            creadoPorFiltro={colaboradoraId}
            onCambiar={(id, entidad) => {
              actualizar('cliente_id', id)
              if (!porcentajeManual && entidad) actualizar('porcentaje', entidad.porcentaje)
            }}
            requerido
          />
```

- [ ] **Step 2: `CrearPresupuesto` pasa `colaboradoraId` y limpia el cliente al cambiar**

En `CrearPresupuesto.tsx`, pasar la prop al componente (aprox. línea 537):

```tsx
          <CamposDatosVehiculo
            datos={datos}
            actualizar={actualizarDato}
            esPresupuesto
            colaboradoraId={colaboradoraId}
          />
```

(usar el nombre del updater de `datos` que ya use el page). Y en el `<SelectorColaboradora>` (aprox. línea 546), al cambiar de colaboradora limpiar el cliente elegido, porque un cliente de A no vale para B y viceversa:

```tsx
                <SelectorColaboradora
                  valor={colaboradoraId}
                  onCambiar={(id) => {
                    setColaboradoraId(id)
                    setDatos((d) => ({ ...d, cliente_id: null }))
                  }}
                />
```

(usar el setter real del estado `datos` del page; si es `actualizarDato('cliente_id', null)`, usar eso).

- [ ] **Step 3: Verificar build**

Run: `npm run build`
Expected: build limpio.

- [ ] **Step 4: Verificar en navegador (login como técnico A)**

Dev server: `preview_start` (`granizo-app-dev`). Crear presupuesto:
- Sin empresa colaboradora → desplegable Cliente muestra tus clientes.
- Elegir empresa colaboradora B → el desplegable pasa a mostrar SOLO clientes de B; el cliente que hubiera elegido se limpia.
- "+" en el desplegable → el modal muestra el aviso "se creará en la cuenta de la empresa colaboradora"; al crear, aparece en la lista de B.
Expected: comportamiento anterior; sin errores en consola.

- [ ] **Step 5: Commit**

```bash
git add src/components/CamposDatosVehiculo.tsx src/pages/CrearPresupuesto.tsx
git commit -m "feat: filtrar clientes por empresa colaboradora al crear presupuesto"
```

---

## FASE B — Protección de A (snapshot + PDF guardado)

### Task B1: Migración 0078 — columnas de snapshot y ruta del PDF

**Files:**
- Create: `supabase/migrations/0078_snapshot_prueba.sql`

**Interfaces:**
- Produces: columnas `cliente_snapshot jsonb`, `empresa_colaboradora_snapshot jsonb` en `presupuestos` y `reparaciones`; `pdf_path text` en `presupuestos`.

- [ ] **Step 1: Escribir la migración**

```sql
-- Sub-proyecto 4, fase B: prueba que sobrevive a que B cancele/borre.
-- Snapshot (foto del momento) de los datos de cliente y empresa colaboradora,
-- y ruta del PDF guardado en Storage.

alter table public.presupuestos add column if not exists cliente_snapshot jsonb;
alter table public.presupuestos add column if not exists empresa_colaboradora_snapshot jsonb;
alter table public.presupuestos add column if not exists pdf_path text;

alter table public.reparaciones add column if not exists cliente_snapshot jsonb;
alter table public.reparaciones add column if not exists empresa_colaboradora_snapshot jsonb;

notify pgrst, 'reload schema';
```

- [ ] **Step 2: Aplicar la migración (deploy, pedir permiso)**

Run: `set -a; . ./.env.local; set +a; npx supabase db push --linked`
Expected: aplica `0078`; columnas presentes (verificar con curl `select column_name from information_schema.columns where table_name='presupuestos' and column_name in ('cliente_snapshot','empresa_colaboradora_snapshot','pdf_path')`).

- [ ] **Step 3: Commit**

```bash
git add supabase/migrations/0078_snapshot_prueba.sql
git commit -m "feat(sql): columnas snapshot cliente/colaboradora + pdf_path (0078)"
```

---

### Task B2: Helpers puros de snapshot (TDD)

**Files:**
- Create: `src/lib/snapshotPrueba.ts`
- Test: `src/lib/snapshotPrueba.test.ts`
- Modify: `src/lib/tipos.ts` (añadir tipos de snapshot + columnas a `Presupuesto`)

**Interfaces:**
- Produces:
  - `interface EmpresaColaboradoraSnapshot { contraparte_id: string; nombre: string | null; nombre_comercial: string | null; nombre_fiscal: string | null; nombre_personal: string | null; email: string; rol: Rol }`
  - `snapshotDeEntidad(e: Entidad | null): Entidad | null` (devuelve una copia plana serializable, o null)
  - `entidadDesdeSnapshot(s: unknown): Entidad | null` (reconstruye una `Entidad` desde el jsonb guardado, o null)
  - `snapshotDeColaboradora(c: ColaboracionConContraparte | null): EmpresaColaboradoraSnapshot | null`
  - En `tipos.ts`: `Presupuesto` gana `cliente_snapshot: Entidad | null`, `empresa_colaboradora_snapshot: EmpresaColaboradoraSnapshot | null`, `pdf_path: string | null`.

- [ ] **Step 1: Escribir los tests que fallan**

```ts
// src/lib/snapshotPrueba.test.ts
import { describe, it, expect } from 'vitest'
import { snapshotDeEntidad, entidadDesdeSnapshot, snapshotDeColaboradora } from './snapshotPrueba'
import type { Entidad } from './tipos'

const cliente: Entidad = {
  id: 'c1', created_at: '2026-07-18', nombre: 'Juan', nombre_comercial: 'Taller Juan',
  mostrar_nombre_comercial: true, nombre_fiscal: 'Juan SL',
  datos_fiscales: { calle: 'Mayor 1', ciudad: 'Reus' }, porcentaje: 50, usuario_id: null,
} as unknown as Entidad

describe('snapshotDeEntidad', () => {
  it('devuelve null si la entidad es null', () => {
    expect(snapshotDeEntidad(null)).toBeNull()
  })
  it('copia los datos del cliente (incluye datos fiscales)', () => {
    const s = snapshotDeEntidad(cliente)
    expect(s?.nombre_comercial).toBe('Taller Juan')
    expect(s?.datos_fiscales?.ciudad).toBe('Reus')
  })
})

describe('entidadDesdeSnapshot', () => {
  it('reconstruye una Entidad desde el jsonb', () => {
    const s = snapshotDeEntidad(cliente)
    const e = entidadDesdeSnapshot(s)
    expect(e?.nombre_comercial).toBe('Taller Juan')
  })
  it('null si el snapshot es null/indefinido', () => {
    expect(entidadDesdeSnapshot(null)).toBeNull()
    expect(entidadDesdeSnapshot(undefined)).toBeNull()
  })
})

describe('snapshotDeColaboradora', () => {
  it('null si es null', () => {
    expect(snapshotDeColaboradora(null)).toBeNull()
  })
  it('extrae identidad de la contraparte', () => {
    const s = snapshotDeColaboradora({
      contraparte_id: 'b1', contraparte_nombre: 'Empresa B', contraparte_nombre_comercial: 'B Com',
      contraparte_nombre_fiscal: 'B SL', contraparte_nombre_personal: null, contraparte_email: 'b@b.com',
      contraparte_rol: 'empresa',
    } as never)
    expect(s?.contraparte_id).toBe('b1')
    expect(s?.nombre_comercial).toBe('B Com')
    expect(s?.email).toBe('b@b.com')
  })
})
```

- [ ] **Step 2: Ejecutar y ver que fallan**

Run: `npx vitest run src/lib/snapshotPrueba.test.ts`
Expected: FAIL ("Cannot find module './snapshotPrueba'").

- [ ] **Step 3: Implementar los helpers**

```ts
// src/lib/snapshotPrueba.ts
import type { ColaboracionConContraparte, Entidad, Rol } from './tipos'

export interface EmpresaColaboradoraSnapshot {
  contraparte_id: string
  nombre: string | null
  nombre_comercial: string | null
  nombre_fiscal: string | null
  nombre_personal: string | null
  email: string
  rol: Rol
}

// Copia plana serializable de la entidad (cliente) para congelarla como prueba.
export function snapshotDeEntidad(e: Entidad | null): Entidad | null {
  if (!e) return null
  return JSON.parse(JSON.stringify(e)) as Entidad
}

// Reconstruye la Entidad desde el jsonb guardado (o null).
export function entidadDesdeSnapshot(s: unknown): Entidad | null {
  if (!s || typeof s !== 'object') return null
  return s as Entidad
}

export function snapshotDeColaboradora(
  c: ColaboracionConContraparte | null
): EmpresaColaboradoraSnapshot | null {
  if (!c) return null
  return {
    contraparte_id: c.contraparte_id,
    nombre: c.contraparte_nombre,
    nombre_comercial: c.contraparte_nombre_comercial,
    nombre_fiscal: c.contraparte_nombre_fiscal,
    nombre_personal: c.contraparte_nombre_personal,
    email: c.contraparte_email,
    rol: c.contraparte_rol,
  }
}
```

- [ ] **Step 4: Añadir tipos en `tipos.ts`**

En `interface Presupuesto` añadir (junto a `cliente_id`/`empresa_colaboradora_id`):

```ts
  cliente_snapshot: Entidad | null
  empresa_colaboradora_snapshot: EmpresaColaboradoraSnapshot | null
  pdf_path: string | null
```

Y `import type { EmpresaColaboradoraSnapshot } from './snapshotPrueba'` al principio (o declarar el tipo en `tipos.ts` y que `snapshotPrueba.ts` lo importe — elegir un único sitio para evitar import circular; recomendado: definir `EmpresaColaboradoraSnapshot` en `snapshotPrueba.ts` e importarlo en `tipos.ts`).

- [ ] **Step 5: Ejecutar tests y build**

Run: `npx vitest run src/lib/snapshotPrueba.test.ts && npm run build`
Expected: PASS (3 describe verdes) y build limpio.

- [ ] **Step 6: Commit**

```bash
git add src/lib/snapshotPrueba.ts src/lib/snapshotPrueba.test.ts src/lib/tipos.ts
git commit -m "feat: helpers de snapshot de prueba (cliente/colaboradora) + tipos"
```

---

### Task B3: Escribir snapshots al guardar presupuesto y reparación

**Files:**
- Modify: `src/pages/CrearPresupuesto.tsx`
- Modify: `src/pages/FichaPresupuesto.tsx` (`crearFichaReparacion`, ~línea 256)
- Modify: `src/pages/Presupuestos.tsx` (`crearFichaReparacion`, ~línea 92)
- Modify: `src/pages/FichaReparacion.tsx` (guardar reparación)

**Interfaces:**
- Consumes: `snapshotDeEntidad`, `snapshotDeColaboradora` (Task B2).

- [ ] **Step 1: Snapshot en el insert del presupuesto**

En `CrearPresupuesto.tsx`, el page ya tiene `clienteEntidad`. Necesita también la colaboradora seleccionada como `ColaboracionConContraparte`. Añadir estado y cargarla:

```tsx
import { snapshotDeEntidad, snapshotDeColaboradora } from '../lib/snapshotPrueba'
import type { ColaboracionConContraparte } from '../lib/tipos'
// ...
const [colaboradoras, setColaboradoras] = useState<ColaboracionConContraparte[]>([])
useEffect(() => {
  supabase.rpc('listar_colaboraciones').then(({ data }) => {
    setColaboradoras(((data ?? []) as ColaboracionConContraparte[]).filter((c) => c.estado === 'confirmada'))
  })
}, [])
```

En el objeto `.insert({...})` del presupuesto (aprox. línea 360) añadir:

```tsx
        cliente_snapshot: snapshotDeEntidad(clienteEntidad),
        empresa_colaboradora_snapshot: snapshotDeColaboradora(
          colaboradoras.find((c) => c.contraparte_id === colaboradoraId) ?? null
        ),
```

- [ ] **Step 2: Copiar el snapshot al crear la ficha de reparación (dos entradas)**

En `FichaPresupuesto.tsx` `crearFichaReparacion` y en `Presupuestos.tsx` `crearFichaReparacion`, al insertar la reparación copiar los snapshots desde el presupuesto de origen (ya se leen sus columnas; añadir estas dos al insert de `reparaciones`):

```tsx
        cliente_snapshot: presupuesto.cliente_snapshot ?? null,
        empresa_colaboradora_snapshot: presupuesto.empresa_colaboradora_snapshot ?? null,
```

(usar el nombre real de la variable del presupuesto de origen en cada archivo).

- [ ] **Step 3: Snapshot al guardar la reparación**

En `FichaReparacion.tsx`, donde se hace el `update`/`insert` de la reparación (handleGuardar), añadir el snapshot con los datos vivos disponibles en ese momento. La reparación ya carga el cliente vivo (`clienteEntidad` equivalente) y la empresa colaboradora vía `listar_colaboraciones`; snapshotear ambos:

```tsx
      cliente_snapshot: snapshotDeEntidad(clienteEntidadReparacion),
      empresa_colaboradora_snapshot: snapshotDeColaboradora(colaboradoraSeleccionada),
```

(usar los nombres reales; `colaboradoraSeleccionada` = la fila de `listar_colaboraciones` cuyo `contraparte_id === datos.empresa_colaboradora_id`). Si el snapshot vivo no está disponible (colaboración ya cancelada), conservar el existente: `cliente_snapshot: snapshotDeEntidad(clienteVivo) ?? datos.cliente_snapshot ?? null`.

- [ ] **Step 4: Verificar build + curl**

Run: `npm run build`
Expected: build limpio.
Crear un presupuesto para B (navegador), luego curl `select cliente_snapshot->>'nombre_comercial', empresa_colaboradora_snapshot->>'email' from presupuestos order by created_at desc limit 1`.
Expected: el snapshot trae el nombre del cliente y el email de B.

- [ ] **Step 5: Commit**

```bash
git add src/pages/CrearPresupuesto.tsx src/pages/FichaPresupuesto.tsx src/pages/Presupuestos.tsx src/pages/FichaReparacion.tsx
git commit -m "feat: escribir snapshot de cliente/colaboradora al guardar presupuesto y reparación"
```

---

### Task B4: Renderizar PDF y ficha desde el snapshot

**Files:**
- Modify: `src/pages/CrearPresupuesto.tsx` (llamadas a PDF)
- Modify: `src/pages/FichaPresupuesto.tsx` (PDF + carga de cliente)
- Modify: `src/pages/FichaReparacion.tsx` (carga de cliente para mostrar)
- Modify: `src/lib/compartirReparaciones.ts` (PDF por reparación)

**Interfaces:**
- Consumes: `entidadDesdeSnapshot` (Task B2). Las funciones PDF (`exportarPresupuestoPdf`, `previsualizarPresupuestoPdf`, `archivoPresupuestoPdf`) ya aceptan `cliente: Entidad | null` — se les pasa el reconstruido desde snapshot.

- [ ] **Step 1: Preferir el snapshot al pasar el cliente al PDF**

En cada punto donde se llama a un helper de PDF con `clienteEntidad`, usar el snapshot del presupuesto si existe:

```tsx
import { entidadDesdeSnapshot } from '../lib/snapshotPrueba'
// ...
const clienteParaPdf = entidadDesdeSnapshot(presupuesto.cliente_snapshot) ?? clienteEntidad
await exportarPresupuestoPdf(presupuesto, lineas, datos, clienteParaPdf, profile, false)
```

Aplicar en `CrearPresupuesto.tsx` (`handleExportarPdf`, `handlePrevisualizarPdf`), `FichaPresupuesto.tsx` (donde genere el PDF) y `compartirReparaciones.ts` (usar `presupuesto.cliente_snapshot`).

- [ ] **Step 2: Mostrar el cliente en la ficha desde el snapshot cuando el vivo no está**

En `FichaPresupuesto.tsx` y `FichaReparacion.tsx`, donde se carga el cliente vivo (`.from('clientes').eq('id', cliente_id)`), si la lectura viva devuelve null (colaboración cancelada / cliente borrado) usar el snapshot para los campos de solo-lectura del cliente:

```tsx
const clienteMostrado = clienteVivo ?? entidadDesdeSnapshot(datos.cliente_snapshot)
```

(usar `clienteMostrado` en el render de nombre/datos fiscales del cliente).

- [ ] **Step 3: Verificar build**

Run: `npm run build`
Expected: build limpio.

- [ ] **Step 4: Verificar prueba resistente (curl + navegador)**

Simular la pérdida de acceso vivo: con curl como service_role, actualizar la colaboración A–B a `estado='rechazada'` (o borrar el cliente de B). Luego, logueado como A, abrir el presupuesto/reparación y generar el PDF.
Expected: la ficha sigue mostrando cliente + empresa colaboradora (desde snapshot) y el PDF se genera con los datos del cliente. Revertir el cambio de estado tras la prueba.

- [ ] **Step 5: Commit**

```bash
git add src/pages/CrearPresupuesto.tsx src/pages/FichaPresupuesto.tsx src/pages/FichaReparacion.tsx src/lib/compartirReparaciones.ts
git commit -m "feat: PDF y ficha renderizan cliente desde el snapshot de prueba"
```

---

### Task B5: Subir el PDF del presupuesto a Storage y reutilizarlo

**Files:**
- Modify: `src/pages/CrearPresupuesto.tsx` (subir tras guardar)
- Modify: `src/pages/FichaPresupuesto.tsx` (regenerar+subir al editar, si aplica)
- Modify: `src/lib/compartirReparaciones.ts` (usar `pdf_path` guardado)

**Interfaces:**
- Consumes: `subirArchivo`, `urlFirmada` de `src/lib/storage.ts`; `archivoPresupuestoPdf` de `src/lib/exportarPresupuestoPdf.ts`.

- [ ] **Step 1: Subir el PDF tras crear el presupuesto**

En `CrearPresupuesto.tsx`, después del insert correcto del presupuesto y sus líneas (tras `setPresupuestoGuardado`), generar el archivo y subirlo, guardando la ruta:

```tsx
import { subirArchivo } from '../lib/storage'
import { archivoPresupuestoPdf } from '../lib/exportarPresupuestoPdf'
// ...
try {
  const clienteParaPdf = entidadDesdeSnapshot(presupuesto.cliente_snapshot) ?? clienteEntidad
  const archivo = await archivoPresupuestoPdf(presupuesto as Presupuesto, filas as never, datos, clienteParaPdf, profile, false)
  const ruta = await subirArchivo(`presupuestos/${presupuesto.id}.pdf`, archivo)
  await supabase.from('presupuestos').update({ pdf_path: ruta }).eq('id', presupuesto.id)
} catch (e) {
  // No bloquear el guardado si falla la subida; el PDF se puede regenerar del snapshot.
  console.error('No se pudo guardar el PDF de prueba', e)
}
```

(las `filas` para el PDF deben ser las líneas ya calculadas; si el PDF necesita las líneas persistidas, releerlas con `select` como en `handleExportarPdf`).

- [ ] **Step 2: Regenerar+subir al editar (si la edición cambia el PDF)**

En `EditarPresupuestoModal`/`FichaPresupuesto` donde se persista una edición del presupuesto, tras guardar, repetir la subida con `upsert` (mismo path sobrescribe): reutilizar el bloque del Step 1 con el presupuesto y líneas actualizadas. Última versión = registro vigente de A.

- [ ] **Step 3: Reparación "Compartir" usa el PDF guardado**

En `compartirReparaciones.ts`, si el presupuesto vinculado tiene `pdf_path`, descargar ese archivo con `urlFirmada` y compartirlo; si no, regenerar con `archivoPresupuestoPdf` (fallback actual). El snapshot garantiza que la regeneración siga funcionando aunque B haya desaparecido.

- [ ] **Step 4: Verificar build + subida**

Run: `npm run build`
Expected: build limpio.
Crear un presupuesto (navegador) y curl `select pdf_path from presupuestos order by created_at desc limit 1`.
Expected: `pdf_path = 'presupuestos/<id>.pdf'`; el archivo existe en el bucket (probar `urlFirmada` desde la app abre el PDF).

- [ ] **Step 5: Commit**

```bash
git add src/pages/CrearPresupuesto.tsx src/pages/FichaPresupuesto.tsx src/lib/compartirReparaciones.ts
git commit -m "feat: guardar PDF del presupuesto en Storage y reutilizarlo como prueba"
```

---

## Cierre

- [ ] **Verificación end-to-end** (navegador, login A técnico y B empresa): flujo completo de fase A (filtrado + crear cliente para B) y fase B (snapshot escrito, PDF guardado, prueba resistente a cancelar la colaboración).
- [ ] **`npm run build` limpio y `npx vitest run` en verde.**
- [ ] **finishing-a-development-branch**: merge a `master` (dispara deploy Vercel) + actualizar `memory/estado-hailtrack.md` (sub-proyecto 4 hecho; queda el 3).

## Notas de cobertura del spec

- Filtrado clientes de B → Tasks A1–A3.
- "+ crear cliente para B con aviso" → Task A2 (steps 2).
- Solo en presupuesto, reparación hereda → A3 (solo `CrearPresupuesto` pasa `colaboradoraId`); reparación hereda snapshot en B3 step 2.
- Snapshot datos en presupuestos y reparaciones → B1, B3.
- Render desde snapshot (ficha + PDF) → B4.
- PDF guardado inmutable + acceso A/B (policy existente del bucket) + reparación reutiliza → B5.
- Sin recursión RLS (helper SECURITY DEFINER) → A1.
