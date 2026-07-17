# Otros servicios — Plan A: catálogo de servicios (CRUD) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pantalla CRUD en Negocio para mantener un catálogo de servicios (título, descripción, precio), que el flujo de presupuesto (Plan B) consumirá.

**Architecture:** Tabla `servicios` con RLS por creador (mismo patrón que `descuentos`). Pantalla `GestionServicios` clonando el patrón de `GestionDescuentos`. Ruta `/servicios` en el router y enlace en el sidebar de Negocio.

**Tech Stack:** React + TypeScript + Vite, Supabase (Postgres).

## Global Constraints

- Migración numerada, siguiente número: `0066`.
- RLS por creador con el mismo patrón que `descuentos` (0054): `creado_por = auth.uid() or public.es_admin()`.
- UI en español, tuteando.
- Aplicar migración a producción es deploy: pide permiso fuera de auto-mode (lo hace el controlador si el subagente no puede).

---

### Task A1: Tabla `servicios` + tipos

**Files:**
- Create: `supabase/migrations/0066_servicios.sql`
- Modify: `src/lib/tipos.ts`

**Interfaces:**
- Produces: `Servicio { id: string; titulo: string; descripcion: string | null; precio: number; creado_por: string; created_at: string }`; `ServicioFormulario = { titulo: string; descripcion: string | null; precio: number }`; `servicioVacio(): ServicioFormulario`.

- [ ] **Step 1: Crear la migración**

`supabase/migrations/0066_servicios.sql`:

```sql
-- Catálogo de servicios sueltos (título/descripción/precio) para el tipo de
-- trabajo "Otros servicios". Catálogo privado por técnico, mismo patrón de RLS
-- que descuentos. El presupuesto guarda un SNAPSHOT del título/descripción/precio
-- en sus líneas, así que editar o borrar un servicio no altera lo ya hecho.

create table public.servicios (
  id          uuid primary key default gen_random_uuid(),
  titulo      text not null,
  descripcion text,
  precio      numeric not null default 0,
  creado_por  uuid not null references auth.users(id) default auth.uid(),
  created_at  timestamptz not null default now()
);

alter table public.servicios enable row level security;

create policy "servicios_select_propio" on public.servicios
  for select using (creado_por = auth.uid() or public.es_admin());
create policy "servicios_insert_propio" on public.servicios
  for insert with check (creado_por = auth.uid() or public.es_admin());
create policy "servicios_update_propio" on public.servicios
  for update using (creado_por = auth.uid() or public.es_admin())
  with check (creado_por = auth.uid() or public.es_admin());
create policy "servicios_delete_propio" on public.servicios
  for delete using (creado_por = auth.uid() or public.es_admin());
```

- [ ] **Step 2: Aplicar la migración a producción** (controlador)

```bash
set -a; . ./.env.local; set +a; npx supabase db push --linked
```

Verificar:
```sql
select column_name from information_schema.columns where table_name='servicios' order by ordinal_position;
```
Esperado: id, titulo, descripcion, precio, creado_por, created_at.

- [ ] **Step 3: Tipos**

En `src/lib/tipos.ts`, añadir (junto a `Descuento`, que tiene forma parecida):

```ts
export interface Servicio {
  id: string
  titulo: string
  descripcion: string | null
  precio: number
  creado_por: string
  created_at: string
}

export type ServicioFormulario = Pick<Servicio, 'titulo' | 'descripcion' | 'precio'>

export function servicioVacio(): ServicioFormulario {
  return { titulo: '', descripcion: null, precio: 0 }
}
```

- [ ] **Step 4: Build**

Run: `npm run build`
Expected: sin errores.

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/0066_servicios.sql src/lib/tipos.ts
git commit -m "feat: tabla y tipo servicios (catalogo)"
```

---

### Task A2: Pantalla `GestionServicios` + ruta + nav

**Files:**
- Create: `src/pages/GestionServicios.tsx`
- Modify: `src/App.tsx` (registrar ruta `/servicios`)
- Modify: `src/components/SidebarContenido.tsx` (enlace en Negocio)

**Interfaces:**
- Consumes: `Servicio`, `servicioVacio` (Task A1), `supabase`, `Modal`.

- [ ] **Step 1: Crear la pantalla**

`src/pages/GestionServicios.tsx` (clona `GestionDescuentos`, con campos título/descripción/precio):

```tsx
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { Modal } from '../components/Modal'
import { formatearEuros } from '../lib/calculo'
import { servicioVacio, type Servicio, type ServicioFormulario } from '../lib/tipos'

export function GestionServicios() {
  const [servicios, setServicios] = useState<Servicio[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [editandoId, setEditandoId] = useState<string | null>(null)
  const [formularioAbierto, setFormularioAbierto] = useState(false)
  const [datos, setDatos] = useState<ServicioFormulario>(servicioVacio())
  const [guardando, setGuardando] = useState(false)

  const [confirmandoId, setConfirmandoId] = useState<string | null>(null)
  const [eliminando, setEliminando] = useState(false)

  const cargar = useCallback(async () => {
    setCargando(true)
    const { data, error } = await supabase
      .from('servicios')
      .select('*')
      .order('titulo', { ascending: true })
    if (error) setError('No se pudo cargar la lista.')
    else setServicios(data ?? [])
    setCargando(false)
  }, [])

  useEffect(() => {
    cargar()
  }, [cargar])

  function abrirNuevo() {
    setEditandoId(null)
    setDatos(servicioVacio())
    setFormularioAbierto(true)
  }

  function abrirEdicion(s: Servicio) {
    setEditandoId(s.id)
    setDatos({ titulo: s.titulo, descripcion: s.descripcion, precio: s.precio })
    setFormularioAbierto(true)
  }

  function cancelar() {
    setFormularioAbierto(false)
    setEditandoId(null)
  }

  const servicioConfirmando = servicios.find((s) => s.id === confirmandoId) ?? null

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setGuardando(true)
    const valores = {
      titulo: datos.titulo,
      descripcion: datos.descripcion || null,
      precio: datos.precio,
    }
    const resultado = editandoId
      ? await supabase.from('servicios').update(valores).eq('id', editandoId)
      : await supabase.from('servicios').insert(valores)
    setGuardando(false)
    if (resultado.error) {
      setError('No se pudo guardar: ' + resultado.error.message)
      return
    }
    setFormularioAbierto(false)
    setEditandoId(null)
    await cargar()
  }

  async function confirmarEliminar(s: Servicio) {
    setEliminando(true)
    await supabase.from('servicios').delete().eq('id', s.id)
    setEliminando(false)
    setConfirmandoId(null)
    await cargar()
  }

  return (
    <div className="pantalla">
      <header className="cabecera-pagina">
        <Link to="/" className="enlace-volver">
          ← Volver
        </Link>
        <h1>Servicios</h1>
      </header>

      {!formularioAbierto && (
        <div className="acciones-lista">
          <button type="button" onClick={abrirNuevo}>
            + Nuevo servicio
          </button>
        </div>
      )}

      {error && <p className="mensaje-error">{error}</p>}

      {formularioAbierto && (
        <form className="tarjeta formulario-ficha" onSubmit={handleSubmit}>
          <fieldset>
            <legend>{editandoId ? 'Editar servicio' : 'Nuevo servicio'}</legend>
            <label>
              Título
              <input
                value={datos.titulo}
                onChange={(e) => setDatos((p) => ({ ...p, titulo: e.target.value }))}
                required
                autoFocus
              />
            </label>
            <label>
              Descripción
              <textarea
                value={datos.descripcion ?? ''}
                onChange={(e) => setDatos((p) => ({ ...p, descripcion: e.target.value }))}
              />
            </label>
            <label>
              Precio (€)
              <input
                type="number"
                step="0.01"
                min={0}
                value={datos.precio}
                onChange={(e) => setDatos((p) => ({ ...p, precio: Number(e.target.value) }))}
                onFocus={(e) => e.target.select()}
                required
              />
            </label>
          </fieldset>

          <div className="acciones-lista">
            <button type="submit" disabled={guardando}>
              {guardando ? 'Guardando...' : 'Guardar'}
            </button>
            <button type="button" className="boton-secundario" onClick={cancelar}>
              Cancelar
            </button>
          </div>
        </form>
      )}

      {!formularioAbierto && (
        <>
          {cargando && <p className="mensaje-carga">Cargando...</p>}
          {!cargando && servicios.length === 0 && <p>Todavía no hay servicios.</p>}

          <ul className="lista-entidades">
            {servicios.map((s) => (
              <li key={s.id} className="tarjeta fila-entidad">
                <div className="fila-entidad-info">
                  <strong>{s.titulo}</strong>
                  <span className="nota-campo">{formatearEuros(s.precio)}</span>
                </div>
                <div className="fila-entidad-acciones">
                  <button
                    type="button"
                    className="boton-secundario boton-pequeno"
                    onClick={() => abrirEdicion(s)}
                  >
                    Editar
                  </button>
                  <button
                    type="button"
                    className="boton-secundario boton-pequeno"
                    onClick={() => setConfirmandoId(s.id)}
                  >
                    Eliminar
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      {servicioConfirmando && (
        <Modal titulo="Eliminar servicio" onCerrar={() => setConfirmandoId(null)}>
          <p>
            ¿Eliminar el servicio "{servicioConfirmando.titulo}"? Los presupuestos que ya lo usan no
            se ven afectados (guardan su copia), solo desaparece del catálogo para futuros
            presupuestos.
          </p>
          <div className="acciones-lista">
            <button
              type="button"
              className="boton-peligro"
              disabled={eliminando}
              onClick={() => confirmarEliminar(servicioConfirmando)}
            >
              {eliminando ? 'Eliminando...' : 'Sí, eliminar'}
            </button>
            <button type="button" className="boton-secundario" onClick={() => setConfirmandoId(null)}>
              Cancelar
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}
```

(Verificar que `formatearEuros` se importa de `../lib/calculo` como en el resto de páginas; si no, ajustar la ruta.)

- [ ] **Step 2: Registrar la ruta**

En `src/App.tsx`, importar arriba junto a los demás:

```ts
import { GestionServicios } from './pages/GestionServicios'
```

Y añadir el `<Route>` justo después del bloque de `/descuentos` (líneas ~115-122):

```tsx
          <Route
            path="/servicios"
            element={
              <RutaProtegida>
                <GestionServicios />
              </RutaProtegida>
            }
          />
```

- [ ] **Step 3: Enlace en el nav**

En `src/components/SidebarContenido.tsx`, en `seccionNegocio`, añadir tras la línea de `/descuentos`:

```ts
    { ruta: '/descuentos', etiqueta: 'Descuentos' },
    { ruta: '/servicios', etiqueta: 'Servicios' },
```

- [ ] **Step 4: Build**

Run: `npm run build`
Expected: sin errores.

- [ ] **Step 5: Verificar en navegador**

Dev (`npm run dev`), entrar, sección Negocio → "Servicios". Crear un servicio (título "Pulido faros", descripción, precio 60), editar, y comprobar en DB:
```sql
select titulo, precio from servicios;
```
Borrar uno y confirmar que desaparece.

- [ ] **Step 6: Commit**

```bash
git add src/pages/GestionServicios.tsx src/App.tsx src/components/SidebarContenido.tsx
git commit -m "feat: pantalla CRUD de servicios en Negocio"
```

---

## Self-review coverage

- Tabla + RLS (A1) ✓, tipos (A1) ✓, pantalla CRUD (A2) ✓, ruta (A2) ✓, nav (A2) ✓.
- Snapshot lo garantiza el Plan B (copia a la línea); aquí solo el catálogo.
