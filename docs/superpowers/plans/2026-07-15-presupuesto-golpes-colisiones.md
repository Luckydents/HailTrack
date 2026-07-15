# Presupuesto de "Golpes y colisiones" — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Añadir un segundo modelo de presupuesto ("Golpes y colisiones", por niveles 1-4) junto al de Granizo, y unificar los tipos de trabajo `Golpe de parking` + `Colisión` en `Golpes y colisiones`.

**Architecture:** El tipo de trabajo se elige en el paso 1 del asistente de presupuesto y se guarda en `presupuestos.tipo_trabajo`. En el paso 2, al clicar una pieza, se abre `ModalDanosPanel` (Granizo, actual) o `ModalGolpesColisiones` (nuevo) según el tipo. El precio de golpes sale de un motor puro `precioGolpes.ts`. Las líneas de ambos modelos comparten la tabla `presupuesto_lineas` con columnas nulables nuevas.

**Tech Stack:** React 19, TypeScript, Vite, Supabase (Postgres + RLS), jsPDF. Se añade Vitest solo para testear el módulo puro de precios.

**Spec:** `docs/superpowers/specs/2026-07-15-presupuesto-golpes-colisiones-design.md`

## Global Constraints

- Idioma de UI y nombres de dominio en español (`tipo_trabajo`, `nivel`, `acceso`, etc.), igual que el resto del código.
- Precios exactos del documento: N1=150, N2=250 (buen acceso) / 300 (panelado interior o complejo), N3=450, N4=550 + 100 × horas por encima de 3h.
- Reglas de nivel sugerido: base por tamaño (pequeño→1, mediano→2, grande→3, muy grande→4); clavado + base N1 → N2; nº de golpes > 3 → sube 1 nivel (tope N4).
- `TipoTrabajo` final: `'Granizo' | 'Golpes y colisiones'` (exactamente estas dos cadenas).
- El flujo de Granizo NO cambia de comportamiento. Los presupuestos existentes quedan como Granizo.
- Cada migración SQL se numera y **la pega Pau a mano** en el SQL Editor de Supabase (no hay CLI conectado). Verificar con `npm run build` limpio y en el navegador (`preview_start`, nombre `granizo-app-dev`).
- Las columnas nuevas de `presupuesto_lineas` son **nulables**: una línea es Granizo (golpes_s/m/l/xl) o Golpes/colisiones (nivel + …), nunca las dos.

---

## Task 1: Motor de precios `precioGolpes.ts` (con Vitest)

**Files:**
- Create: `src/lib/precioGolpes.ts`
- Create: `src/lib/precioGolpes.test.ts`
- Modify: `package.json` (añadir devDep `vitest` y script `test`)
- Create: `vitest.config.ts`

**Interfaces:**
- Produces:
  - `type TamanoGolpe = 'pequeno' | 'mediano' | 'grande' | 'muy_grande'`
  - `type Acceso = 'buen_acceso' | 'panelado_interior' | 'complejo'`
  - `type Nivel = 1 | 2 | 3 | 4`
  - `calcularNivelSugerido(args: { tamano: TamanoGolpe; clavado: boolean; numGolpes: number }): Nivel`
  - `precioNivel(args: { nivel: Nivel; acceso: Acceso; horasAdicionales: number }): number`

- [ ] **Step 1: Añadir Vitest**

Run:
```bash
npm install -D vitest@^3
```
Expected: `vitest` aparece en `devDependencies` de `package.json`.

- [ ] **Step 2: Añadir el script de test**

En `package.json`, dentro de `"scripts"`, añadir:
```json
    "test": "vitest run",
```

- [ ] **Step 3: Config de Vitest**

Crear `vitest.config.ts`:
```typescript
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
})
```

- [ ] **Step 4: Escribir el test que falla**

Crear `src/lib/precioGolpes.test.ts`:
```typescript
import { describe, it, expect } from 'vitest'
import { calcularNivelSugerido, precioNivel } from './precioGolpes'

describe('calcularNivelSugerido', () => {
  it('mapea el tamaño a su nivel base', () => {
    expect(calcularNivelSugerido({ tamano: 'pequeno', clavado: false, numGolpes: 1 })).toBe(1)
    expect(calcularNivelSugerido({ tamano: 'mediano', clavado: false, numGolpes: 1 })).toBe(2)
    expect(calcularNivelSugerido({ tamano: 'grande', clavado: false, numGolpes: 1 })).toBe(3)
    expect(calcularNivelSugerido({ tamano: 'muy_grande', clavado: false, numGolpes: 1 })).toBe(4)
  })

  it('sube N1 a N2 si el golpe está clavado', () => {
    expect(calcularNivelSugerido({ tamano: 'pequeno', clavado: true, numGolpes: 1 })).toBe(2)
  })

  it('no baja de nivel por estar clavado en niveles altos', () => {
    expect(calcularNivelSugerido({ tamano: 'grande', clavado: true, numGolpes: 1 })).toBe(3)
  })

  it('sube un nivel con más de 3 golpes en la pieza', () => {
    expect(calcularNivelSugerido({ tamano: 'pequeno', clavado: false, numGolpes: 4 })).toBe(2)
    expect(calcularNivelSugerido({ tamano: 'mediano', clavado: false, numGolpes: 4 })).toBe(3)
  })

  it('permite hasta 3 golpes sencillos en N1 sin subir', () => {
    expect(calcularNivelSugerido({ tamano: 'pequeno', clavado: false, numGolpes: 3 })).toBe(1)
  })

  it('nunca pasa de N4', () => {
    expect(calcularNivelSugerido({ tamano: 'muy_grande', clavado: false, numGolpes: 10 })).toBe(4)
  })
})

describe('precioNivel', () => {
  it('N1 = 150', () => {
    expect(precioNivel({ nivel: 1, acceso: 'buen_acceso', horasAdicionales: 0 })).toBe(150)
  })

  it('N2 = 250 con buen acceso', () => {
    expect(precioNivel({ nivel: 2, acceso: 'buen_acceso', horasAdicionales: 0 })).toBe(250)
  })

  it('N2 = 300 con panelado interior o acceso complejo', () => {
    expect(precioNivel({ nivel: 2, acceso: 'panelado_interior', horasAdicionales: 0 })).toBe(300)
    expect(precioNivel({ nivel: 2, acceso: 'complejo', horasAdicionales: 0 })).toBe(300)
  })

  it('N3 = 450 sea cual sea el acceso', () => {
    expect(precioNivel({ nivel: 3, acceso: 'complejo', horasAdicionales: 0 })).toBe(450)
  })

  it('N4 = 550 base, +100 por hora adicional', () => {
    expect(precioNivel({ nivel: 4, acceso: 'buen_acceso', horasAdicionales: 0 })).toBe(550)
    expect(precioNivel({ nivel: 4, acceso: 'buen_acceso', horasAdicionales: 2 })).toBe(750)
  })
})
```

- [ ] **Step 5: Ejecutar el test y verificar que falla**

Run: `npm test`
Expected: FAIL — `precioGolpes.ts` no existe / funciones no definidas.

- [ ] **Step 6: Implementar el módulo**

Crear `src/lib/precioGolpes.ts`:
```typescript
// Motor de precios para presupuestos de "Golpes y colisiones" (niveles 1-4).
// Reglas y precios: docs/superpowers/specs/2026-07-15-presupuesto-golpes-colisiones-design.md
// y el documento "2. Tarifas.docx". Funciones puras, sin React ni base de datos.

export type TamanoGolpe = 'pequeno' | 'mediano' | 'grande' | 'muy_grande'
export type Acceso = 'buen_acceso' | 'panelado_interior' | 'complejo'
export type Nivel = 1 | 2 | 3 | 4

const NIVEL_BASE: Record<TamanoGolpe, Nivel> = {
  pequeno: 1,
  mediano: 2,
  grande: 3,
  muy_grande: 4,
}

function subir(nivel: Nivel): Nivel {
  return Math.min(4, nivel + 1) as Nivel
}

// El nivel sugerido a partir de criterios objetivos. El técnico puede cambiarlo
// a mano en el modal ("el tiempo manda"), esto solo propone.
export function calcularNivelSugerido(args: {
  tamano: TamanoGolpe
  clavado: boolean
  numGolpes: number
}): Nivel {
  let nivel = NIVEL_BASE[args.tamano]

  // N1 exige "no clavado": si está clavado, sube a N2.
  if (args.clavado && nivel === 1) nivel = 2

  // Varios golpes en la misma pieza suman tiempo y elevan el nivel. N1 admite
  // hasta 3 golpes sencillos; a partir de 4 sube un nivel.
  if (args.numGolpes > 3) nivel = subir(nivel)

  return nivel
}

export function precioNivel(args: {
  nivel: Nivel
  acceso: Acceso
  horasAdicionales: number
}): number {
  switch (args.nivel) {
    case 1:
      return 150
    case 2:
      return args.acceso === 'buen_acceso' ? 250 : 300
    case 3:
      return 450
    case 4:
      return 550 + 100 * Math.max(0, args.horasAdicionales)
  }
}
```

- [ ] **Step 7: Ejecutar el test y verificar que pasa**

Run: `npm test`
Expected: PASS — todos los casos en verde.

- [ ] **Step 8: Commit**

```bash
git add package.json package-lock.json vitest.config.ts src/lib/precioGolpes.ts src/lib/precioGolpes.test.ts
git commit -m "feat: motor de precios por niveles para golpes y colisiones"
```

---

## Task 2: Migración `0048` — unificar tipos + columnas nuevas

**Files:**
- Create: `supabase/migrations/0048_golpes_colisiones.sql`

**Interfaces:**
- Produces (esquema): `presupuestos.tipo_trabajo text not null default 'Granizo'`; `presupuesto_lineas` con `nivel smallint`, `tamano text`, `clavado boolean`, `num_golpes smallint`, `acceso text`, `horas_adicionales numeric`, `precio_manual numeric` (todas nulables).

- [ ] **Step 1: Escribir la migración**

Crear `supabase/migrations/0048_golpes_colisiones.sql`:
```sql
-- Golpes y colisiones: unifica los tipos de trabajo y prepara las tablas para
-- el segundo modelo de presupuesto (por niveles 1-4).
-- Diseño: docs/superpowers/specs/2026-07-15-presupuesto-golpes-colisiones-design.md

-- ============================================ 1. Unificar el enum tipo_trabajo
-- La tabla "reparaciones" se llamó "coches"; el check conserva su nombre
-- original tras el rename, así que se intentan ambos nombres.

alter table public.reparaciones drop constraint if exists coches_tipo_trabajo_check;
alter table public.reparaciones drop constraint if exists reparaciones_tipo_trabajo_check;

update public.reparaciones
set tipo_trabajo = 'Golpes y colisiones'
where tipo_trabajo in ('Golpe de parking', 'Colisión');

alter table public.reparaciones
  add constraint reparaciones_tipo_trabajo_check
  check (tipo_trabajo in ('Granizo', 'Golpes y colisiones'));

-- ============================================ 2. tipo_trabajo en presupuestos
-- El presupuesto es quien decide el modelo de precio. Default 'Granizo' para
-- que los presupuestos existentes conserven su comportamiento actual.

alter table public.presupuestos
  add column if not exists tipo_trabajo text not null default 'Granizo';

alter table public.presupuestos drop constraint if exists presupuestos_tipo_trabajo_check;
alter table public.presupuestos
  add constraint presupuestos_tipo_trabajo_check
  check (tipo_trabajo in ('Granizo', 'Golpes y colisiones'));

-- ================================ 3. Columnas de golpes/colisiones en líneas
-- Nulables: una línea es Granizo (golpes_s/m/l/xl) o Golpes/colisiones (nivel…).

alter table public.presupuesto_lineas
  add column if not exists nivel             smallint,
  add column if not exists tamano            text,
  add column if not exists clavado           boolean,
  add column if not exists num_golpes        smallint,
  add column if not exists acceso            text,
  add column if not exists horas_adicionales numeric,
  add column if not exists precio_manual     numeric;
```

- [ ] **Step 2: Pau pega la migración en Supabase**

Handoff: dar a Pau el contenido de `0048_golpes_colisiones.sql` para pegar en el SQL Editor de Supabase. Confirmar que ejecuta sin error y que:
- `select distinct tipo_trabajo from reparaciones;` solo devuelve `Granizo` y/o `Golpes y colisiones`.
- `select tipo_trabajo from presupuestos limit 1;` funciona (columna existe).

- [ ] **Step 3: Commit**

```bash
git add supabase/migrations/0048_golpes_colisiones.sql
git commit -m "feat: migracion 0048 unifica tipos y prepara golpes y colisiones"
```

---

## Task 3: Tipos TypeScript

**Files:**
- Modify: `src/lib/tipos.ts` (línea 3; interface `Presupuesto` ~185; interface `PresupuestoLinea` ~211)

**Interfaces:**
- Consumes: `TamanoGolpe`, `Acceso`, `Nivel` de `precioGolpes.ts` (Task 1).
- Produces: `TipoTrabajo` unificado; `Presupuesto.tipo_trabajo: TipoTrabajo`; `PresupuestoLinea` con campos nulables nuevos.

- [ ] **Step 1: Unificar `TipoTrabajo`**

En `src/lib/tipos.ts` línea 3, reemplazar:
```typescript
export type TipoTrabajo = 'Granizo' | 'Golpe de parking' | 'Colisión'
```
por:
```typescript
export type TipoTrabajo = 'Granizo' | 'Golpes y colisiones'
```

- [ ] **Step 2: Importar los tipos del motor de precios**

Al principio de `src/lib/tipos.ts` (bajo el comentario de la línea 1), añadir:
```typescript
import type { TamanoGolpe, Acceso } from './precioGolpes'
```

- [ ] **Step 3: Añadir `tipo_trabajo` a `Presupuesto`**

En la interface `Presupuesto`, junto a `campana: string | null`, añadir:
```typescript
  tipo_trabajo: TipoTrabajo
```

- [ ] **Step 4: Añadir los campos nulables a `PresupuestoLinea`**

En la interface `PresupuestoLinea`, tras `subtotal_panel: number`, añadir:
```typescript
  // Golpes y colisiones (nulables; Granizo los deja a null)
  nivel: number | null
  tamano: TamanoGolpe | null
  clavado: boolean | null
  num_golpes: number | null
  acceso: Acceso | null
  horas_adicionales: number | null
  precio_manual: number | null
```

- [ ] **Step 5: Verificar compilación**

Run: `npm run build`
Expected: FALLA con errores de tipo donde falta `tipo_trabajo` (p. ej. inserts de presupuesto en `CrearPresupuesto.tsx` y el objeto de `FichaPresupuesto`/`Presupuestos`). Es esperado: esos puntos se arreglan en sus tareas. Anotar los archivos que fallan para no olvidarlos.

> Nota: para no dejar el árbol sin compilar entre tareas, este cambio de tipos se commitea junto con la Task 4 (que arregla el primer consumidor). No commitear aún.

---

## Task 4: Selector de tipo de trabajo en el paso 1

**Files:**
- Modify: `src/components/CamposDatosVehiculo.tsx` (línea 8; líneas 50-65)

**Interfaces:**
- Consumes: `TipoTrabajo` (Task 3), `datos.tipo_trabajo`, `actualizar`.
- Produces: el paso 1 del presupuesto muestra y edita `tipo_trabajo`.

- [ ] **Step 1: Unificar la lista de tipos**

En `src/components/CamposDatosVehiculo.tsx` línea 8, reemplazar:
```typescript
const TIPOS_TRABAJO: TipoTrabajo[] = ['Granizo', 'Golpe de parking', 'Colisión']
```
por:
```typescript
const TIPOS_TRABAJO: TipoTrabajo[] = ['Granizo', 'Golpes y colisiones']
```

- [ ] **Step 2: Mostrar el selector también en contexto presupuesto**

En `src/components/CamposDatosVehiculo.tsx`, el bloque del `select` de tipo de trabajo está envuelto en `{!esPresupuesto && ( … )}` (líneas 50-65). Quitar esa condición para que el `<label>Tipo de trabajo … </label>` se muestre siempre. Es decir, dejar el `<label>` con el `<select name="tipo_trabajo" …>` renderizado incondicionalmente (mantener el resto de bloques `!esPresupuesto` de empresa y porcentaje intactos).

Resultado (el fieldset "Datos generales" debe quedar con este orden): Campaña · Tipo de trabajo (siempre) · Empresa (solo reparación) · Cliente · Porcentaje (solo reparación) · extraDatosGenerales.

- [ ] **Step 3: Verificar build**

Run: `npm run build`
Expected: siguen fallando solo los puntos que insertan/leen `tipo_trabajo` en presupuestos (Tasks 6, 7). `CamposDatosVehiculo.tsx` compila.

- [ ] **Step 4: Commit (Task 3 + Task 4 juntas)**

```bash
git add src/lib/tipos.ts src/components/CamposDatosVehiculo.tsx
git commit -m "feat: unifica tipos de trabajo y muestra el selector en el paso 1 del presupuesto"
```

---

## Task 5: Componente `ModalGolpesColisiones`

**Files:**
- Create: `src/components/ModalGolpesColisiones.tsx`

**Interfaces:**
- Consumes: `calcularNivelSugerido`, `precioNivel`, `TamanoGolpe`, `Acceso`, `Nivel` (Task 1); `Modal`; `formatearEuros`.
- Produces:
  - `interface GolpeColision { panel: string; tamano: TamanoGolpe; clavado: boolean; numGolpes: number; acceso: Acceso; nivel: Nivel; horasAdicionales: number; precioManual: number | null; subtotal: number }`
  - `function subtotalGolpe(g: Omit<GolpeColision, 'subtotal' | 'panel'>): number`
  - `export function ModalGolpesColisiones(props: { panel: string; valorInicial: GolpeColision | null; onGuardar: (g: GolpeColision) => void; onCerrar: () => void }): JSX.Element`

- [ ] **Step 1: Crear el componente**

Crear `src/components/ModalGolpesColisiones.tsx`:
```typescript
import { useState, type FocusEvent } from 'react'
import { formatearEuros } from '../lib/calculo'
import {
  calcularNivelSugerido,
  precioNivel,
  type TamanoGolpe,
  type Acceso,
  type Nivel,
} from '../lib/precioGolpes'
import { Modal } from './Modal'

function seleccionarAlEnfocar(e: FocusEvent<HTMLInputElement>) {
  e.target.select()
}

export interface GolpeColision {
  panel: string
  tamano: TamanoGolpe
  clavado: boolean
  numGolpes: number
  acceso: Acceso
  nivel: Nivel
  horasAdicionales: number
  precioManual: number | null
  subtotal: number
}

const TAMANOS: { valor: TamanoGolpe; etiqueta: string }[] = [
  { valor: 'pequeno', etiqueta: 'Pequeño — ≤5 cm Ø / 12,5 cm lineal' },
  { valor: 'mediano', etiqueta: 'Mediano — ≤15 cm Ø / 25 cm lineal' },
  { valor: 'grande', etiqueta: 'Grande — 15-30 cm Ø / ≤45 cm lineal' },
  { valor: 'muy_grande', etiqueta: 'Muy grande — más de 30 cm' },
]

const ACCESOS: { valor: Acceso; etiqueta: string }[] = [
  { valor: 'buen_acceso', etiqueta: 'Buen acceso, poco o ningún desmontaje' },
  { valor: 'panelado_interior', etiqueta: 'Desmontar panelado interior (puerta/maletero/capó)' },
  { valor: 'complejo', etiqueta: 'Desmontaje complejo (puerta entera, maletero, techo)' },
]

function estadoInicial(panel: string, valorInicial: GolpeColision | null): GolpeColision {
  if (valorInicial) return valorInicial
  return {
    panel,
    tamano: 'pequeno',
    clavado: false,
    numGolpes: 1,
    acceso: 'buen_acceso',
    nivel: 1,
    horasAdicionales: 0,
    precioManual: null,
    subtotal: 150,
  }
}

// El subtotal de una pieza: el precio manual manda si está puesto; si no, el
// precio del nivel elegido.
export function subtotalGolpe(g: Omit<GolpeColision, 'subtotal' | 'panel'>): number {
  if (g.precioManual != null) return g.precioManual
  return precioNivel({ nivel: g.nivel, acceso: g.acceso, horasAdicionales: g.horasAdicionales })
}

interface Props {
  panel: string
  valorInicial: GolpeColision | null
  onGuardar: (g: GolpeColision) => void
  onCerrar: () => void
}

export function ModalGolpesColisiones({ panel, valorInicial, onGuardar, onCerrar }: Props) {
  const [datos, setDatos] = useState<GolpeColision>(() => estadoInicial(panel, valorInicial))
  // El técnico ha tocado el nivel a mano: dejamos de auto-sugerir.
  const [nivelManual, setNivelManual] = useState<boolean>(valorInicial != null)

  const nivelSugerido = calcularNivelSugerido({
    tamano: datos.tamano,
    clavado: datos.clavado,
    numGolpes: datos.numGolpes,
  })
  const nivel: Nivel = nivelManual ? datos.nivel : nivelSugerido

  const subtotal = subtotalGolpe({
    tamano: datos.tamano,
    clavado: datos.clavado,
    numGolpes: datos.numGolpes,
    acceso: datos.acceso,
    nivel,
    horasAdicionales: datos.horasAdicionales,
    precioManual: datos.precioManual,
  })

  function actualizar<K extends keyof GolpeColision>(campo: K, valor: GolpeColision[K]) {
    setDatos((prev) => ({ ...prev, [campo]: valor }))
  }

  function guardar() {
    onGuardar({ ...datos, nivel, subtotal })
  }

  return (
    <Modal titulo={panel} onCerrar={onCerrar}>
      <div className="formulario-ficha">
        <label>
          Tamaño del golpe mayor
          <select
            value={datos.tamano}
            onChange={(e) => actualizar('tamano', e.target.value as TamanoGolpe)}
          >
            {TAMANOS.map((t) => (
              <option key={t.valor} value={t.valor}>
                {t.etiqueta}
              </option>
            ))}
          </select>
        </label>

        <label className="etiqueta-checkbox">
          <input
            type="checkbox"
            checked={datos.clavado}
            onChange={(e) => actualizar('clavado', e.target.checked)}
          />
          Está clavado
        </label>

        <label>
          Nº de golpes en la pieza
          <input
            type="number"
            min={1}
            value={datos.numGolpes}
            onChange={(e) => actualizar('numGolpes', Math.max(1, Number(e.target.value)))}
            onFocus={seleccionarAlEnfocar}
          />
        </label>

        <label>
          Acceso / desmontaje
          <select
            value={datos.acceso}
            onChange={(e) => actualizar('acceso', e.target.value as Acceso)}
          >
            {ACCESOS.map((a) => (
              <option key={a.valor} value={a.valor}>
                {a.etiqueta}
              </option>
            ))}
          </select>
        </label>

        <label>
          Nivel (sugerido: N{nivelSugerido})
          <select
            value={nivel}
            onChange={(e) => {
              setNivelManual(true)
              actualizar('nivel', Number(e.target.value) as Nivel)
            }}
          >
            <option value={1}>Nivel 1 — 150 €</option>
            <option value={2}>Nivel 2 — 250 / 300 €</option>
            <option value={3}>Nivel 3 — 450 €</option>
            <option value={4}>Nivel 4 — desde 550 €</option>
          </select>
          <span className="nota-campo">Cambia el nivel a mano si el tiempo lo pide.</span>
        </label>

        {nivel === 4 && (
          <label>
            Horas estimadas por encima de 3 h
            <input
              type="number"
              min={0}
              step="0.5"
              value={datos.horasAdicionales}
              onChange={(e) => actualizar('horasAdicionales', Math.max(0, Number(e.target.value)))}
              onFocus={seleccionarAlEnfocar}
            />
          </label>
        )}

        <label>
          Precio manual (opcional, € — sustituye al del nivel)
          <input
            type="number"
            min={0}
            step="0.01"
            value={datos.precioManual ?? ''}
            placeholder="Automático por nivel"
            onChange={(e) =>
              actualizar('precioManual', e.target.value === '' ? null : Number(e.target.value))
            }
            onFocus={seleccionarAlEnfocar}
          />
        </label>

        <p className="nota-campo">
          Subtotal: <strong>{formatearEuros(subtotal)}</strong>
        </p>

        <div className="acciones-lista">
          <button type="button" onClick={guardar}>
            Guardar pieza
          </button>
          <button type="button" className="boton-secundario" onClick={onCerrar}>
            Cancelar
          </button>
        </div>
      </div>
    </Modal>
  )
}
```

- [ ] **Step 2: Verificar build**

Run: `npm run build`
Expected: `ModalGolpesColisiones.tsx` compila (los fallos restantes son los de Tasks 6/7, aún sin `tipo_trabajo` en inserts).

- [ ] **Step 3: Commit**

```bash
git add src/components/ModalGolpesColisiones.tsx
git commit -m "feat: modal guiado de golpes y colisiones (nivel sugerido + precio)"
```

---

## Task 6: Integrar en `CrearPresupuesto`

**Files:**
- Modify: `src/pages/CrearPresupuesto.tsx`

**Interfaces:**
- Consumes: `ModalGolpesColisiones`, `GolpeColision`, `subtotalGolpe` (Task 5); `datos.tipo_trabajo`.
- Produces: crea presupuestos de ambos tipos; guarda `presupuestos.tipo_trabajo` y las líneas de golpes.

- [ ] **Step 1: Imports y estado del tipo**

En `src/pages/CrearPresupuesto.tsx`:
- Añadir import: `import { ModalGolpesColisiones, subtotalGolpe, type GolpeColision } from '../components/ModalGolpesColisiones'`
- Añadir estado para las piezas de golpes, junto a `const [danos, setDanos] = ...` (línea 58):
```typescript
  const [golpes, setGolpes] = useState<Record<string, GolpeColision>>({})
```
- El tipo de trabajo ya vive en `datos.tipo_trabajo` (por defecto `'Granizo'`). Definir un atajo tras la línea 46:
```typescript
  const esGranizo = datos.tipo_trabajo === 'Granizo'
```

- [ ] **Step 2: Cálculo de total según el tipo**

Reemplazar el cálculo de `totalPresupuesto` (líneas 130-152) para que sume Granizo o golpes según el tipo. Dejar `totalHoras` para Granizo (0 en golpes):
```typescript
  const lineas = Object.values(danos)
  const subtotales = lineas.map((l) =>
    calcularSubtotalPanel(
      matriz,
      { s: l.golpesS, m: l.golpesM, l: l.golpesL, xl: l.golpesXl },
      { aluminum: l.aluminum, pushToPaint: l.pushToPaint, pegamento: l.pegamento },
      factoresValor,
      tarifaHora
    )
  )
  const lineasGolpes = Object.values(golpes)

  const totalPresupuesto = esGranizo
    ? subtotales.reduce((a, b) => a + b, 0)
    : lineasGolpes.reduce((a, g) => a + g.subtotal, 0)

  const totalBruto = totalPresupuesto + desmontaje
  const importeDescuento = totalBruto * (descuentoPct / 100)
  const totalFacturar = totalBruto - importeDescuento
  const totalHoras = esGranizo
    ? lineas.reduce(
        (acc, l) =>
          acc +
          horasPorPanel(matriz, 'S', l.golpesS) +
          horasPorPanel(matriz, 'M', l.golpesM) +
          horasPorPanel(matriz, 'L', l.golpesL) +
          horasPorPanel(matriz, 'XL', l.golpesXl),
        0
      )
    : 0
```

- [ ] **Step 3: Guardar golpes en el modal**

Añadir un handler junto a `guardarDano` (línea 156):
```typescript
  function guardarGolpe(g: GolpeColision) {
    if (panelAbierto) setGolpes((prev) => ({ ...prev, [panelAbierto]: g }))
    setPanelAbierto(null)
  }
```

- [ ] **Step 4: Guardar `tipo_trabajo` y las líneas correctas**

En `handleGuardar`, en el insert de `presupuestos` (línea 205), añadir el campo `tipo_trabajo: datos.tipo_trabajo,`.

Reemplazar la construcción de `filas` (líneas 229-240) para ramificar por tipo:
```typescript
    const filas = esGranizo
      ? lineas.map((l, i) => ({
          presupuesto_id: presupuesto.id,
          panel: l.panel,
          golpes_s: l.golpesS,
          golpes_m: l.golpesM,
          golpes_l: l.golpesL,
          golpes_xl: l.golpesXl,
          factor_aluminum: l.aluminum,
          factor_push_to_paint: l.pushToPaint,
          factor_pegamento: l.pegamento,
          subtotal_panel: subtotales[i],
        }))
      : lineasGolpes.map((g) => ({
          presupuesto_id: presupuesto.id,
          panel: g.panel,
          nivel: g.nivel,
          tamano: g.tamano,
          clavado: g.clavado,
          num_golpes: g.numGolpes,
          acceso: g.acceso,
          horas_adicionales: g.horasAdicionales,
          precio_manual: g.precioManual,
          subtotal_panel: g.subtotal,
        }))
```

- [ ] **Step 5: Ramificar el grid del paso 2**

En el paso 2 (líneas 367-403), el botón de cada panel muestra hoy los golpes de Granizo. Cambiar el contenido resumido del botón y el modal según `esGranizo`. Para el resumen del botón, reemplazar el bloque `{d && ( … )}` por una variante que, en golpes, lea de `golpes[id]`:
```tsx
                  {grupo.paneles.map((nombre) => {
                    const id = `${grupo.vista}::${nombre}`
                    const d = danos[id]
                    const g = golpes[id]
                    const activo = esGranizo ? !!d : !!g
                    return (
                      <button
                        key={id}
                        type="button"
                        className={activo ? 'panel-boton activo' : 'panel-boton'}
                        onClick={() => setPanelAbierto(id)}
                      >
                        <span>{nombre}</span>
                        {esGranizo && d && (
                          <span className="nota-campo">
                            {totalGolpes(d)} golpes ·{' '}
                            {formatearEuros(
                              calcularSubtotalPanel(
                                matriz,
                                { s: d.golpesS, m: d.golpesM, l: d.golpesL, xl: d.golpesXl },
                                { aluminum: d.aluminum, pushToPaint: d.pushToPaint, pegamento: d.pegamento },
                                factoresValor,
                                tarifaHora
                              )
                            )}
                          </span>
                        )}
                        {!esGranizo && g && (
                          <span className="nota-campo">
                            N{g.nivel} · {formatearEuros(g.subtotal)}
                          </span>
                        )}
                      </button>
                    )
                  })}
```

- [ ] **Step 6: Ramificar el modal abierto**

Reemplazar el bloque `{panelAbierto && ( <ModalDanosPanel … /> )}` (líneas 418-428) por:
```tsx
          {panelAbierto && esGranizo && (
            <ModalDanosPanel
              panel={PANELES_CON_ID.find((p) => p.id === panelAbierto)?.nombre ?? ''}
              matriz={matriz}
              factoresValor={factoresValor}
              tarifaHora={tarifaHora}
              valorInicial={danos[panelAbierto] ?? null}
              onGuardar={guardarDano}
              onCerrar={() => setPanelAbierto(null)}
            />
          )}
          {panelAbierto && !esGranizo && (
            <ModalGolpesColisiones
              panel={PANELES_CON_ID.find((p) => p.id === panelAbierto)?.nombre ?? ''}
              valorInicial={golpes[panelAbierto] ?? null}
              onGuardar={guardarGolpe}
              onCerrar={() => setPanelAbierto(null)}
            />
          )}
```

- [ ] **Step 7: Tabla de revisión (paso 3) según el tipo**

En el paso 3 (fieldset "Paneles", líneas 448-486), mostrar la tabla adecuada. Envolver la tabla actual de Granizo en `{esGranizo && ( … )}` y añadir para golpes:
```tsx
          {!esGranizo && (
            lineasGolpes.length === 0 ? (
              <p className="nota-campo">No se ha añadido ninguna pieza.</p>
            ) : (
              <div className="tabla-scroll">
                <table className="tabla-empresas">
                  <thead>
                    <tr>
                      <th>Pieza</th>
                      <th>Nivel</th>
                      <th>Tamaño</th>
                      <th>Clavado</th>
                      <th>Nº</th>
                      <th>Subtotal</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lineasGolpes.map((g) => (
                      <tr key={g.panel}>
                        <td>{g.panel}</td>
                        <td>N{g.nivel}</td>
                        <td>{g.tamano}</td>
                        <td>{g.clavado ? 'Sí' : ''}</td>
                        <td>{g.numGolpes}</td>
                        <td>{formatearEuros(g.subtotal)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          )}
```
Nota: el fieldset "Tarifa" (líneas 488-505) solo tiene sentido en Granizo (recalcula por horas). Envolverlo también en `{esGranizo && ( … )}`.

- [ ] **Step 8: Verificar build y navegador**

Run: `npm run build`
Expected: PASS (compila limpio).

Verificar en navegador (`preview_start`, `granizo-app-dev`): crear un presupuesto de "Golpes y colisiones" con 2-3 piezas de niveles distintos; comprobar que el nivel sugerido y los precios (150/250/300/450/550) cuadran y el total suma; guardar; que llega al paso 4 sin error de consola. Comprobar que Granizo sigue igual.

- [ ] **Step 9: Commit**

```bash
git add src/pages/CrearPresupuesto.tsx
git commit -m "feat: crear presupuestos de golpes y colisiones (paso 2 y 3 por tipo)"
```

---

## Task 7: Mostrar líneas por tipo en `FichaPresupuesto`

**Files:**
- Modify: `src/pages/FichaPresupuesto.tsx` (tabla del fieldset "Presupuesto", líneas 421-459)

**Interfaces:**
- Consumes: `presupuesto.tipo_trabajo`, `PresupuestoLinea` con campos de golpes (Task 3).

- [ ] **Step 1: Ramificar la tabla de líneas**

En `src/pages/FichaPresupuesto.tsx`, definir tras `const impuestosPct = ...` (línea 296):
```typescript
  const esGranizo = presupuesto.tipo_trabajo === 'Granizo'
```
Sustituir la `<table className="tabla-empresas">` actual (dentro del `<div className="tabla-scroll">`) por un ternario `{esGranizo ? ( tablaGranizo ) : ( tablaGolpes )}`, donde `tablaGranizo` es exactamente la tabla que ya existe hoy:
```tsx
              {esGranizo ? (
                <table className="tabla-empresas">
                  <thead>
                    <tr>
                      <th>Panel</th>
                      <th>S</th>
                      <th>M</th>
                      <th>L</th>
                      <th>XL</th>
                      <th>Factor</th>
                      <th>Subtotal</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lineas.map((l) => (
                      <tr key={l.id}>
                        <td>{l.panel}</td>
                        <td>{l.golpes_s || ''}</td>
                        <td>{l.golpes_m || ''}</td>
                        <td>{l.golpes_l || ''}</td>
                        <td>{l.golpes_xl || ''}</td>
                        <td>
                          {[l.factor_aluminum && 'ALU', l.factor_push_to_paint && 'PTP', l.factor_pegamento && 'GPR']
                            .filter(Boolean)
                            .join(' ')}
                        </td>
                        <td>{formatearEuros(l.subtotal_panel)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <table className="tabla-empresas">
                  <thead>
                    <tr>
                      <th>Pieza</th>
                      <th>Nivel</th>
                      <th>Tamaño</th>
                      <th>Clavado</th>
                      <th>Nº</th>
                      <th>Subtotal</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lineas.map((l) => (
                      <tr key={l.id}>
                        <td>{l.panel}</td>
                        <td>{l.nivel != null ? `N${l.nivel}` : ''}</td>
                        <td>{l.tamano ?? ''}</td>
                        <td>{l.clavado ? 'Sí' : ''}</td>
                        <td>{l.num_golpes ?? ''}</td>
                        <td>{formatearEuros(l.subtotal_panel)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
```
(Mantener el envoltorio `<div className="tabla-scroll">` y la condición `lineas.length === 0` como están, solo cambia la tabla interior.)

- [ ] **Step 2: Verificar build y navegador**

Run: `npm run build`
Expected: PASS.

Navegador: abrir la ficha del presupuesto de golpes creado en Task 6; comprobar que la tabla muestra Pieza/Nivel/…/Subtotal y el total cuadra. Abrir un presupuesto de Granizo y comprobar que su tabla sigue con S/M/L/XL.

- [ ] **Step 3: Commit**

```bash
git add src/pages/FichaPresupuesto.tsx
git commit -m "feat: la ficha de presupuesto muestra las lineas segun el tipo de trabajo"
```

---

## Task 8: PDF por tipo en `exportarPresupuestoPdf`

**Files:**
- Modify: `src/lib/exportarPresupuestoPdf.ts` (bloque `autoTable`, líneas 184-201)

**Interfaces:**
- Consumes: `presupuesto.tipo_trabajo`, campos de golpes en `PresupuestoLinea`.

- [ ] **Step 1: Ramificar la tabla del PDF**

En `construirPresupuestoPdf`, tras `y = seccion('Desglose')` (línea 184), reemplazar el `autoTable(...)` único por una ramificación según el tipo:
```typescript
  const esGranizo = presupuesto.tipo_trabajo === 'Granizo'

  if (esGranizo) {
    autoTable(doc, {
      startY: y,
      margin: { left: margen, right: margen },
      head: [['Panel', 'S', 'M', 'L', 'XL', 'Factor', 'Subtotal']],
      body: lineas.map((l) => [
        l.panel,
        l.golpes_s || '',
        l.golpes_m || '',
        l.golpes_l || '',
        l.golpes_xl || '',
        factoresAbreviados(l),
        formatearEuros(l.subtotal_panel),
      ]),
      styles: { fontSize: 8, textColor: TEXTO, lineColor: BORDE },
      headStyles: { fillColor: ACENTO, textColor: [255, 255, 255] },
    })
  } else {
    autoTable(doc, {
      startY: y,
      margin: { left: margen, right: margen },
      head: [['Pieza', 'Nivel', 'Tamaño', 'Clavado', 'Nº', 'Subtotal']],
      body: lineas.map((l) => [
        l.panel,
        l.nivel != null ? `N${l.nivel}` : '',
        etiquetaTamano(l.tamano),
        l.clavado ? 'Sí' : '',
        l.num_golpes ?? '',
        formatearEuros(l.subtotal_panel),
      ]),
      styles: { fontSize: 8, textColor: TEXTO, lineColor: BORDE },
      headStyles: { fillColor: ACENTO, textColor: [255, 255, 255] },
    })
  }
```

- [ ] **Step 2: Helper de etiqueta de tamaño**

Junto a `factoresAbreviados` (línea 37), añadir:
```typescript
function etiquetaTamano(tamano: string | null): string {
  switch (tamano) {
    case 'pequeno':
      return 'Pequeño'
    case 'mediano':
      return 'Mediano'
    case 'grande':
      return 'Grande'
    case 'muy_grande':
      return 'Muy grande'
    default:
      return ''
  }
}
```

- [ ] **Step 3: Verificar build y PDF**

Run: `npm run build`
Expected: PASS.

Navegador: en la ficha del presupuesto de golpes, "Ver presupuesto" y "Descargar PDF"; comprobar que el desglose muestra Pieza/Nivel/Tamaño/… y el total cuadra. Repetir en un presupuesto de Granizo (tabla S/M/L/XL intacta).

- [ ] **Step 4: Commit**

```bash
git add src/lib/exportarPresupuestoPdf.ts
git commit -m "feat: el PDF del presupuesto pinta el desglose segun el tipo de trabajo"
```

---

## Task 9: Editar presupuestos de golpes en `EditarPresupuestoModal`

**Files:**
- Modify: `src/components/EditarPresupuestoModal.tsx`

**Interfaces:**
- Consumes: `ModalGolpesColisiones`, `GolpeColision`, `subtotalGolpe` (Task 5); `presupuesto.tipo_trabajo`; campos de golpes de `PresupuestoLinea`.
- Produces: editar un presupuesto de golpes reabre sus piezas y recalcula/guarda igual que la creación.

- [ ] **Step 1: Imports y reconstrucción de piezas**

En `src/components/EditarPresupuestoModal.tsx`:
- Añadir import: `import { ModalGolpesColisiones, subtotalGolpe, type GolpeColision } from './ModalGolpesColisiones'`
- Añadir helper junto a `lineaADano` (línea 25) para reconstruir una pieza de golpes desde su línea guardada:
```typescript
function lineaAGolpe(l: PresupuestoLinea): GolpeColision {
  const golpe = {
    panel: l.panel,
    tamano: (l.tamano ?? 'pequeno') as GolpeColision['tamano'],
    clavado: l.clavado ?? false,
    numGolpes: l.num_golpes ?? 1,
    acceso: (l.acceso ?? 'buen_acceso') as GolpeColision['acceso'],
    nivel: (l.nivel ?? 1) as GolpeColision['nivel'],
    horasAdicionales: l.horas_adicionales ?? 0,
    precioManual: l.precio_manual,
  }
  return { ...golpe, subtotal: subtotalGolpe(golpe) }
}
```

- [ ] **Step 2: Estado del tipo y de las piezas de golpes**

Tras `const esEmpresa …`/los `useState` iniciales (línea 48), añadir:
```typescript
  const esGranizo = presupuesto.tipo_trabajo === 'Granizo'
  const [golpes, setGolpes] = useState<Record<string, GolpeColision>>(() => {
    const inicial: Record<string, GolpeColision> = {}
    for (const l of lineasIniciales) {
      if (l.nivel != null) inicial[idDePanel(l.panel)] = lineaAGolpe(l)
    }
    return inicial
  })
```
(En Granizo este objeto queda vacío; en golpes, `danos` queda vacío.)

- [ ] **Step 3: Total según el tipo**

Reemplazar el cálculo de `totalPresupuesto`/`totalHoras` (líneas 75-97) para ramificar como en `CrearPresupuesto`:
```typescript
  const lineasGranizo = Object.values(danos)
  const subtotales = lineasGranizo.map((l) =>
    calcularSubtotalPanel(
      matriz,
      { s: l.golpesS, m: l.golpesM, l: l.golpesL, xl: l.golpesXl },
      { aluminum: l.aluminum, pushToPaint: l.pushToPaint, pegamento: l.pegamento },
      factoresValor,
      tarifaHora
    )
  )
  const lineasGolpes = Object.values(golpes)

  const totalPresupuesto = esGranizo
    ? subtotales.reduce((a, b) => a + b, 0)
    : lineasGolpes.reduce((a, g) => a + g.subtotal, 0)
  const totalBruto = totalPresupuesto + desmontaje
  const importeDescuento = totalBruto * (descuentoPct / 100)
  const totalFacturar = totalBruto - importeDescuento
  const totalHoras = esGranizo
    ? lineasGranizo.reduce(
        (acc, l) =>
          acc +
          horasPorPanel(matriz, 'S', l.golpesS) +
          horasPorPanel(matriz, 'M', l.golpesM) +
          horasPorPanel(matriz, 'L', l.golpesL) +
          horasPorPanel(matriz, 'XL', l.golpesXl),
        0
      )
    : 0
```
(Renombrar el `lineas` original a `lineasGranizo`; ajustar el `guardarDano` que usa `panelAbierto`, sin cambios de lógica.)

- [ ] **Step 4: Handler de golpes y filas al guardar**

Añadir junto a `guardarDano` (línea 99):
```typescript
  function guardarGolpe(g: GolpeColision) {
    if (panelAbierto) setGolpes((prev) => ({ ...prev, [panelAbierto]: g }))
    setPanelAbierto(null)
  }
```
En `handleGuardar`, reemplazar la construcción de `filas` (líneas 128-139) por la ramificación por tipo (idéntica a Task 6 Step 4, usando `lineasGranizo`/`lineasGolpes`):
```typescript
    const filas = esGranizo
      ? lineasGranizo.map((l, i) => ({
          presupuesto_id: presupuesto.id,
          panel: l.panel,
          golpes_s: l.golpesS,
          golpes_m: l.golpesM,
          golpes_l: l.golpesL,
          golpes_xl: l.golpesXl,
          factor_aluminum: l.aluminum,
          factor_push_to_paint: l.pushToPaint,
          factor_pegamento: l.pegamento,
          subtotal_panel: subtotales[i],
        }))
      : lineasGolpes.map((g) => ({
          presupuesto_id: presupuesto.id,
          panel: g.panel,
          nivel: g.nivel,
          tamano: g.tamano,
          clavado: g.clavado,
          num_golpes: g.numGolpes,
          acceso: g.acceso,
          horas_adicionales: g.horasAdicionales,
          precio_manual: g.precioManual,
          subtotal_panel: g.subtotal,
        }))
```

- [ ] **Step 5: Grid, resumen y modal por tipo**

En el grid de paneles (líneas 169-204), aplicar la misma ramificación de resumen y `activo` que en Task 6 Step 5 (leer `golpes[id]` en golpes, mostrar `N{g.nivel} · {formatearEuros(g.subtotal)}`). Envolver el `<fieldset>` "Tarifa" (líneas 206-222) en `{esGranizo && ( … )}`. Reemplazar el `{panelAbierto && ( <ModalDanosPanel … /> )}` final (líneas 269-279) por la ramificación de Task 6 Step 6 (usando `guardarGolpe` y `golpes[panelAbierto]`).

- [ ] **Step 6: Verificar build y navegador**

Run: `npm run build`
Expected: PASS.

Navegador: abrir el presupuesto de golpes de Task 6, "Editar presupuesto", cambiar el nivel de una pieza, guardar; comprobar que el total y la ficha se actualizan. Editar un presupuesto de Granizo y comprobar que sigue igual.

- [ ] **Step 7: Commit**

```bash
git add src/components/EditarPresupuestoModal.tsx
git commit -m "feat: editar presupuestos de golpes y colisiones"
```

---

## Verificación final (no-regresión)

- [ ] `npm test` en verde (motor de precios).
- [ ] `npm run build` limpio.
- [ ] Navegador, extremo a extremo:
  - Crear presupuesto Granizo (10 golpes S + aluminio = 132,81 €) → sigue exacto.
  - Crear presupuesto Golpes y colisiones con piezas N1/N2/N3/N4 → precios 150/250/300/450/550(+100·h), total correcto, PDF y ficha correctos.
  - Editar ambos tipos.
- [ ] Actualizar `memory/estado-hailtrack.md`: mover la feature de EN CURSO a hitos terminados.
