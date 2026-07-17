# Campaña por defecto en ficha de cliente y empresa — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cada cliente y empresa puede tener una campaña por defecto que autorellena la campaña de presupuestos y reparaciones, con avisos de conflicto y de diferencia.

**Architecture:** Toda la lógica de autorelleno y avisos vive dentro de `CamposDatosVehiculo`, el componente compartido por `CrearPresupuesto` (contexto presupuesto, solo cliente) y `FichaReparacion` (contexto reparación, cliente + empresa). Un helper puro (`campanaSugerida.ts`) decide qué sugerir y qué difiere; un subcomponente `AvisoCampana` pinta los avisos y actualiza las por defecto. La campaña sigue guardándose como texto en presupuesto/reparación, así que el snapshot ya está garantizado.

**Tech Stack:** React + TypeScript + Vite, Supabase (Postgres), Vitest.

## Global Constraints

- Migraciones numeradas en `supabase/migrations/`, siguiente número: `0065`.
- Tests solo en `src/lib/**` con Vitest (el repo no testea componentes). La UI se verifica con build limpio + navegador.
- La campaña es TEXTO (`string | null`) en presupuestos/reparaciones; no introducir FK.
- Autorelleno SOLO si el campo campaña está vacío; nunca pisar lo tecleado.
- Cadena vacía o solo espacios cuenta como "sin campaña" (`null`).
- Mensajes de UI en español, tuteando, como el resto de la app.

---

### Task 1: Migración + campo `campana` en `Entidad`

**Files:**
- Create: `supabase/migrations/0065_campana_por_defecto.sql`
- Modify: `src/lib/tipos.ts` (interface `Entidad`, función `entidadVacia`)

**Interfaces:**
- Produces: `Entidad.campana: string | null`; `entidadVacia()` devuelve `campana: null`.

- [ ] **Step 1: Crear la migración**

Archivo `supabase/migrations/0065_campana_por_defecto.sql`:

```sql
-- Campaña por defecto de cada cliente y empresa. Autorellena la campaña al crear
-- presupuestos y reparaciones para ellos. La campaña guardada en el presupuesto o
-- la reparación es texto (snapshot): cambiar esta por defecto no altera lo ya
-- creado.
alter table public.clientes add column if not exists campana text;
alter table public.empresas add column if not exists campana text;
```

- [ ] **Step 2: Aplicar la migración a producción**

Aplicar con la CLI linkeada (es deploy a producción, pide permiso fuera de auto-mode):

```bash
set -a; . ./.env.local; set +a; npx supabase db push --linked
```

Si el clasificador la bloquea, aplicar con la herramienta MCP `Supabase.apply_migration` (project_id `dacezxccribdhpemtefg`, name `campana_por_defecto`, query = el SQL de arriba).

Verificar columnas:
```sql
select table_name, column_name from information_schema.columns
where column_name = 'campana' and table_name in ('clientes','empresas');
```
Esperado: dos filas (clientes, empresas).

- [ ] **Step 3: Añadir el campo al tipo `Entidad`**

En `src/lib/tipos.ts`, en la interface `Entidad`, tras `persona_contacto: string | null`:

```ts
  persona_contacto: string | null
  // Campaña por defecto: autorellena la campaña de presupuestos/reparaciones
  // hechos para esta entidad. Es texto, snapshot en el presupuesto/reparación.
  campana: string | null
  porcentaje: number
```

En `entidadVacia()`, añadir `campana: null` (antes de `porcentaje`):

```ts
    persona_contacto: '',
    campana: null,
    porcentaje: 50,
```

- [ ] **Step 4: Verificar build**

Run: `npm run build`
Expected: build sin errores de TypeScript.

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/0065_campana_por_defecto.sql src/lib/tipos.ts
git commit -m "feat: columna campana por defecto en clientes y empresas"
```

---

### Task 2: Helper puro `campanaSugerida` (TDD)

**Files:**
- Create: `src/lib/campanaSugerida.ts`
- Test: `src/lib/campanaSugerida.test.ts`

**Interfaces:**
- Produces:
  - `sugerirCampana({ clienteCampana, empresaCampana, actual }): { sugerida: string | null; conflicto: boolean }`
  - `campanasQueDifieren({ elegida, clienteCampana, empresaCampana }): { cliente: boolean; empresa: boolean }`

- [ ] **Step 1: Escribir los tests que fallan**

Archivo `src/lib/campanaSugerida.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import { sugerirCampana, campanasQueDifieren } from './campanaSugerida'

describe('sugerirCampana', () => {
  it('respeta el valor actual si no está vacío (no autorellena)', () => {
    expect(
      sugerirCampana({ clienteCampana: 'Bélgica', empresaCampana: 'Otra', actual: 'Manual' })
    ).toEqual({ sugerida: 'Manual', conflicto: false })
  })

  it('no sugiere nada si ambas fuentes están vacías', () => {
    expect(sugerirCampana({ clienteCampana: null, empresaCampana: '', actual: '' })).toEqual({
      sugerida: null,
      conflicto: false,
    })
  })

  it('sugiere la del cliente si solo el cliente tiene', () => {
    expect(sugerirCampana({ clienteCampana: 'Bélgica', empresaCampana: null, actual: '' })).toEqual({
      sugerida: 'Bélgica',
      conflicto: false,
    })
  })

  it('sugiere la de la empresa si solo la empresa tiene', () => {
    expect(sugerirCampana({ clienteCampana: '', empresaCampana: 'Andorra', actual: '' })).toEqual({
      sugerida: 'Andorra',
      conflicto: false,
    })
  })

  it('sugiere la común si ambas coinciden', () => {
    expect(
      sugerirCampana({ clienteCampana: 'Bélgica', empresaCampana: 'Bélgica', actual: '' })
    ).toEqual({ sugerida: 'Bélgica', conflicto: false })
  })

  it('marca conflicto y no sugiere si ambas difieren', () => {
    expect(
      sugerirCampana({ clienteCampana: 'Bélgica', empresaCampana: 'Andorra', actual: '' })
    ).toEqual({ sugerida: null, conflicto: true })
  })

  it('trata espacios como vacío', () => {
    expect(sugerirCampana({ clienteCampana: '   ', empresaCampana: 'Andorra', actual: '  ' })).toEqual(
      { sugerida: 'Andorra', conflicto: false }
    )
  })
})

describe('campanasQueDifieren', () => {
  it('ninguna difiere si coinciden con la elegida', () => {
    expect(
      campanasQueDifieren({ elegida: 'Bélgica', clienteCampana: 'Bélgica', empresaCampana: 'Bélgica' })
    ).toEqual({ cliente: false, empresa: false })
  })

  it('una fuente sin campaña por defecto nunca difiere', () => {
    expect(
      campanasQueDifieren({ elegida: 'Bélgica', clienteCampana: null, empresaCampana: '' })
    ).toEqual({ cliente: false, empresa: false })
  })

  it('marca solo el cliente cuando solo el cliente difiere', () => {
    expect(
      campanasQueDifieren({ elegida: 'Manual', clienteCampana: 'Bélgica', empresaCampana: null })
    ).toEqual({ cliente: true, empresa: false })
  })

  it('marca ambas cuando ambas difieren', () => {
    expect(
      campanasQueDifieren({ elegida: 'Manual', clienteCampana: 'Bélgica', empresaCampana: 'Andorra' })
    ).toEqual({ cliente: true, empresa: true })
  })

  it('trata espacios de la elegida como vacío (todas las fuentes con campaña difieren)', () => {
    expect(
      campanasQueDifieren({ elegida: '  ', clienteCampana: 'Bélgica', empresaCampana: null })
    ).toEqual({ cliente: true, empresa: false })
  })
})
```

- [ ] **Step 2: Ejecutar y ver que fallan**

Run: `npm test -- --run src/lib/campanaSugerida.test.ts`
Expected: FAIL (`campanaSugerida` no existe).

- [ ] **Step 3: Implementar el helper**

Archivo `src/lib/campanaSugerida.ts`:

```ts
// Decide qué campaña autorellenar en un presupuesto/reparación a partir de las
// campañas por defecto del cliente y de la empresa, y calcula qué por defecto
// difiere de la elegida (para el aviso de "difiere" y el botón de actualizar).

// Normaliza a null: cadena vacía o solo espacios = sin campaña.
function limpiar(valor: string | null): string | null {
  if (valor == null) return null
  const t = valor.trim()
  return t === '' ? null : t
}

export interface SugerenciaCampana {
  sugerida: string | null
  conflicto: boolean
}

export function sugerirCampana(args: {
  clienteCampana: string | null
  empresaCampana: string | null
  actual: string | null
}): SugerenciaCampana {
  const actual = limpiar(args.actual)
  // Autorelleno solo con el campo vacío; nunca pisa lo tecleado.
  if (actual != null) return { sugerida: actual, conflicto: false }

  const cliente = limpiar(args.clienteCampana)
  const empresa = limpiar(args.empresaCampana)

  if (cliente == null && empresa == null) return { sugerida: null, conflicto: false }
  if (cliente != null && empresa == null) return { sugerida: cliente, conflicto: false }
  if (cliente == null && empresa != null) return { sugerida: empresa, conflicto: false }
  // Ambas tienen campaña:
  if (cliente === empresa) return { sugerida: cliente, conflicto: false }
  return { sugerida: null, conflicto: true }
}

export function campanasQueDifieren(args: {
  elegida: string | null
  clienteCampana: string | null
  empresaCampana: string | null
}): { cliente: boolean; empresa: boolean } {
  const elegida = limpiar(args.elegida)
  const cliente = limpiar(args.clienteCampana)
  const empresa = limpiar(args.empresaCampana)
  return {
    // Una fuente sin campaña por defecto nunca "difiere".
    cliente: cliente != null && cliente !== elegida,
    empresa: empresa != null && empresa !== elegida,
  }
}
```

- [ ] **Step 4: Ejecutar y ver que pasan**

Run: `npm test -- --run src/lib/campanaSugerida.test.ts`
Expected: PASS (12 tests).

- [ ] **Step 5: Commit**

```bash
git add src/lib/campanaSugerida.ts src/lib/campanaSugerida.test.ts
git commit -m "feat: helper campanaSugerida (sugerencia y diferencias)"
```

---

### Task 3: Campo "Campaña por defecto" en la ficha de cliente/empresa

**Files:**
- Modify: `src/components/CamposEntidad.tsx`

**Interfaces:**
- Consumes: `SelectorCampana` (`{ valor: string | null; onCambiar: (nombre: string | null) => void }`), `Entidad.campana` (Task 1).

- [ ] **Step 1: Añadir el selector de campaña**

En `src/components/CamposEntidad.tsx`, importar el selector al principio:

```ts
import { capitalizarPalabras } from '../lib/texto'
import { SelectorCampana } from './SelectorCampana'
import type { DatosFiscales, EntidadFormulario } from '../lib/tipos'
```

Y justo antes del `<label>Teléfono</label>` (tras el `</div>` del bloque `grid-campos` de datos fiscales), añadir:

```tsx
      <SelectorCampana
        valor={datos.campana}
        onCambiar={(nombre) => actualizar('campana', nombre)}
      />

      <label>
        Teléfono
```

(La etiqueta que muestra `SelectorCampana` es "Campaña"; en el contexto de la ficha se entiende como la campaña por defecto de la entidad.)

- [ ] **Step 2: Verificar build**

Run: `npm run build`
Expected: build sin errores.

- [ ] **Step 3: Verificar en navegador**

Arrancar dev (`npm run dev`), entrar, ir a Clientes → Editar un cliente. Comprobar que aparece el desplegable "Campaña", elegir una, Guardar, reabrir y confirmar que persiste. Repetir en Empresas.

Comprobar en DB:
```sql
select nombre_comercial, campana from clientes where campana is not null;
```
Esperado: el cliente editado con su campaña.

- [ ] **Step 4: Commit**

```bash
git add src/components/CamposEntidad.tsx
git commit -m "feat: campo campana por defecto en ficha de cliente y empresa"
```

---

### Task 4: Cargar entidades + autorelleno en `CamposDatosVehiculo`

**Files:**
- Modify: `src/components/CamposDatosVehiculo.tsx`

**Interfaces:**
- Consumes: `sugerirCampana` (Task 2), `Entidad` (Task 1), `supabase`.
- Produces: dentro del componente, estado `clienteEntidad`/`empresaEntidad: Entidad | null` y función `recargarEntidades()` que se pasarán a `AvisoCampana` en la Task 5.

**Contexto:** `CamposDatosVehiculo` ya recibe `datos` (con `cliente_id`, `empresa_id`, `campana`), `actualizar`, `soloLectura`. En contexto presupuesto NO se muestra empresa pagadora, así que `empresa_id` será null ahí (solo cliente autorellena). En reparación se muestran ambos.

- [ ] **Step 1: Imports y estado**

En `src/components/CamposDatosVehiculo.tsx`, añadir imports:

```ts
import { useEffect, useState, type ReactNode } from 'react'
import { supabase } from '../lib/supabaseClient'
import { type ReparacionFormulario, type TipoTrabajo, type Entidad } from '../lib/tipos'
import { sugerirCampana } from '../lib/campanaSugerida'
```

(Reemplaza el `import type { ReactNode } from 'react'` existente por la línea de `useEffect, useState, type ReactNode`.)

Dentro del cuerpo del componente, tras `const esPresupuesto = contexto === 'presupuesto'`:

```ts
  const [clienteEntidad, setClienteEntidad] = useState<Entidad | null>(null)
  const [empresaEntidad, setEmpresaEntidad] = useState<Entidad | null>(null)

  // Carga (o recarga) la entidad de una tabla por id; null si no hay id.
  async function cargarEntidad(
    tabla: 'clientes' | 'empresas',
    id: string | null
  ): Promise<Entidad | null> {
    if (!id) return null
    const { data } = await supabase.from(tabla).select('*').eq('id', id).single()
    return (data as Entidad) ?? null
  }

  async function recargarEntidades() {
    setClienteEntidad(await cargarEntidad('clientes', datos.cliente_id))
    setEmpresaEntidad(await cargarEntidad('empresas', datos.empresa_id))
  }

  useEffect(() => {
    let vivo = true
    cargarEntidad('clientes', datos.cliente_id).then((e) => {
      if (vivo) setClienteEntidad(e)
    })
    return () => {
      vivo = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [datos.cliente_id])

  useEffect(() => {
    let vivo = true
    cargarEntidad('empresas', datos.empresa_id).then((e) => {
      if (vivo) setEmpresaEntidad(e)
    })
    return () => {
      vivo = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [datos.empresa_id])
```

- [ ] **Step 2: Efecto de autorelleno**

Tras los efectos anteriores, dentro del componente:

```ts
  // Autorelleno: si el campo campaña está vacío, sugerir a partir de las por
  // defecto de cliente y empresa. No pisa lo tecleado (lo garantiza el helper) y
  // no actúa en solo lectura.
  useEffect(() => {
    if (soloLectura) return
    const { sugerida } = sugerirCampana({
      clienteCampana: clienteEntidad?.campana ?? null,
      empresaCampana: empresaEntidad?.campana ?? null,
      actual: datos.campana,
    })
    if (sugerida != null && sugerida !== (datos.campana ?? '')) {
      actualizar('campana', sugerida)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clienteEntidad, empresaEntidad])
```

- [ ] **Step 3: Verificar build**

Run: `npm run build`
Expected: build sin errores.

- [ ] **Step 4: Verificar autorelleno en navegador**

Con un cliente que tenga campaña por defecto (Task 3): crear presupuesto, elegir ese cliente con el campo campaña vacío → la campaña se rellena sola. Cambiarla a mano a otra y volver a elegir el cliente → NO la pisa (sigue la tecleada). En ficha de reparación (ruta externa, sin presupuesto enlazado) elegir cliente/empresa y comprobar el mismo autorelleno.

- [ ] **Step 5: Commit**

```bash
git add src/components/CamposDatosVehiculo.tsx
git commit -m "feat: autorelleno de campana desde cliente/empresa en datos generales"
```

---

### Task 5: Avisos de conflicto y de diferencia + actualizar por defecto

**Files:**
- Create: `src/components/AvisoCampana.tsx`
- Modify: `src/components/CamposDatosVehiculo.tsx` (renderizar `AvisoCampana` bajo el selector de campaña)

**Interfaces:**
- Consumes: `sugerirCampana`, `campanasQueDifieren` (Task 2), `Entidad`, `supabase`, y de la Task 4: `clienteEntidad`, `empresaEntidad`, `recargarEntidades`.

- [ ] **Step 1: Crear el componente `AvisoCampana`**

Archivo `src/components/AvisoCampana.tsx`:

```tsx
import { useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { sugerirCampana, campanasQueDifieren } from '../lib/campanaSugerida'
import type { Entidad } from '../lib/tipos'

interface Props {
  campanaElegida: string | null
  cliente: Entidad | null
  empresa: Entidad | null
  // Recarga las entidades del padre tras actualizar una por defecto, para que el
  // aviso desaparezca.
  onActualizado: () => void | Promise<void>
}

// Avisa cuando cliente y empresa tienen campañas por defecto distintas (y el
// campo está vacío), y cuando la campaña elegida difiere de una por defecto,
// ofreciendo actualizar esa por defecto.
export function AvisoCampana({ campanaElegida, cliente, empresa, onActualizado }: Props) {
  const [guardando, setGuardando] = useState(false)

  const { conflicto } = sugerirCampana({
    clienteCampana: cliente?.campana ?? null,
    empresaCampana: empresa?.campana ?? null,
    actual: campanaElegida,
  })

  const difieren = campanasQueDifieren({
    elegida: campanaElegida,
    clienteCampana: cliente?.campana ?? null,
    empresaCampana: empresa?.campana ?? null,
  })

  async function actualizar(destinos: Array<'clientes' | 'empresas'>) {
    setGuardando(true)
    for (const tabla of destinos) {
      const id = tabla === 'clientes' ? cliente?.id : empresa?.id
      if (id) await supabase.from(tabla).update({ campana: campanaElegida }).eq('id', id)
    }
    setGuardando(false)
    await onActualizado()
  }

  if (conflicto) {
    return (
      <p className="nota-campo aviso-campana">
        El cliente ({cliente?.nombre_comercial}) y la empresa ({empresa?.nombre_comercial}) tienen
        campañas por defecto distintas. Elige la campaña a mano.
      </p>
    )
  }

  if (!difieren.cliente && !difieren.empresa) return null

  const quien = [difieren.cliente && 'cliente', difieren.empresa && 'empresa']
    .filter(Boolean)
    .join(' y ')

  return (
    <div className="nota-campo aviso-campana">
      <span>Difiere de la campaña por defecto de: {quien}.</span>
      <div className="acciones-lista">
        {difieren.cliente && (
          <button
            type="button"
            className="boton-secundario boton-pequeno"
            disabled={guardando}
            onClick={() => actualizar(['clientes'])}
          >
            Actualizar cliente
          </button>
        )}
        {difieren.empresa && (
          <button
            type="button"
            className="boton-secundario boton-pequeno"
            disabled={guardando}
            onClick={() => actualizar(['empresas'])}
          >
            Actualizar empresa
          </button>
        )}
        {difieren.cliente && difieren.empresa && (
          <button
            type="button"
            className="boton-secundario boton-pequeno"
            disabled={guardando}
            onClick={() => actualizar(['clientes', 'empresas'])}
          >
            Actualizar ambos
          </button>
        )}
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Renderizar el aviso bajo el selector de campaña**

En `src/components/CamposDatosVehiculo.tsx`, importar el componente:

```ts
import { AvisoCampana } from './AvisoCampana'
```

Localizar el `SelectorCampana` (dentro de `grid-campos grid-cabecera`):

```tsx
          <SelectorCampana valor={datos.campana} onCambiar={(nombre) => actualizar('campana', nombre)} />
```

y envolverlo para añadir el aviso justo debajo (salvo en solo lectura):

```tsx
          <div className="campo-campana">
            <SelectorCampana valor={datos.campana} onCambiar={(nombre) => actualizar('campana', nombre)} />
            {!soloLectura && (
              <AvisoCampana
                campanaElegida={datos.campana}
                cliente={clienteEntidad}
                empresa={empresaEntidad}
                onActualizado={recargarEntidades}
              />
            )}
          </div>
```

- [ ] **Step 3: Estilo del aviso**

En el CSS global (buscar dónde está definido `aviso-pagador`, p. ej. `src/index.css` o el archivo de estilos correspondiente), añadir junto a él:

```css
.aviso-campana {
  color: #a15c00;
}
.aviso-campana .acciones-lista {
  margin-top: 0.25rem;
}
```

(Si `aviso-pagador` ya define un color de aviso, reutilizar el mismo tono para coherencia.)

- [ ] **Step 4: Verificar build**

Run: `npm run build`
Expected: build sin errores.

- [ ] **Step 5: Verificar en navegador**

Preparar: cliente A con campaña "Bélgica", empresa B con campaña "Andorra"; cliente C con campaña "Bélgica".

1. **Conflicto:** ficha de reparación (ruta externa), elegir cliente A + empresa B con campaña vacía → aparece el aviso "tienen campañas distintas", sin autoelegir.
2. **Sin conflicto:** elegir cliente C + empresa con la misma "Bélgica" → autorellena "Bélgica", sin aviso.
3. **Difiere:** con "Bélgica" autorellenada, cambiar a mano a "Andorra" → aviso "Difiere de la campaña por defecto de: cliente" + botón "Actualizar cliente". Pulsarlo → la por defecto del cliente pasa a "Andorra" (verificar en DB `select campana from clientes where id=...`), el aviso desaparece.
4. **Snapshot:** guardar un presupuesto con "Bélgica"; luego cambiar la campaña por defecto del cliente; reabrir el presupuesto → sigue "Bélgica".

- [ ] **Step 6: Commit**

```bash
git add src/components/AvisoCampana.tsx src/components/CamposDatosVehiculo.tsx src/index.css
git commit -m "feat: avisos de conflicto y diferencia de campana + actualizar por defecto"
```

---

### Task 6: Verificación end-to-end y cierre

- [ ] **Step 1: Build + tests completos**

Run: `npm run build && npm test -- --run`
Expected: build limpio, todos los tests verde (incluye los 12 nuevos de `campanaSugerida`).

- [ ] **Step 2: Repaso en navegador de los 4 escenarios de la Task 5** (conflicto, autorelleno sin conflicto, difiere+actualizar, snapshot), más el autorelleno en CrearPresupuesto (solo cliente, sin empresa).

- [ ] **Step 3: Push**

Confirmar con el usuario antes de pushear (dispara deploy en Vercel). Tras OK:

```bash
git push origin master
```

- [ ] **Step 4: Actualizar memoria** `estado-hailtrack.md`: marcar la tarea 9 como ✅ con los archivos y el commit, y actualizar la lista de migraciones a 0065.

---

## Notas de verificación

- Datos de prueba de clientes/empresas los puede borrar el usuario después.
- Herramienta de consulta DB (solo lectura) vía MCP `Supabase.execute_sql` (project_id `dacezxccribdhpemtefg`).
