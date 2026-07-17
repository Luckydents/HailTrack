# Otros servicios — Plan B: tipo "Otros servicios" en el flujo Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tercer tipo de trabajo "Otros servicios": el presupuesto se compone de líneas de servicio (del catálogo o manuales, con cantidad y precio), horas extra y desmontaje; con totales, PDF, ficha y edición.

**Architecture:** Reutiliza `presupuesto_lineas` para las líneas de servicio (flag `es_servicio` + columnas), como cambio de pieza. Horas extra y su precio/hora viven en el presupuesto; el desmontaje reutiliza `total_desmontaje`. Un tercer branch `esOtrosServicios` en `CrearPresupuesto`, `EditarPresupuestoModal` y el PDF, más un componente `PanelServicios` para el paso 2. Depende del Plan A (catálogo `servicios`) ya implementado.

**Tech Stack:** React + TypeScript + Vite, Supabase (Postgres).

## Global Constraints

- Migración numerada, siguiente: `0067`. El Plan A ya usó `0066`.
- `total_presupuesto` de "Otros servicios" = **Σ subtotales de servicios + horas_extra × precio_hora_extra** (NO incluye desmontaje). El desmontaje va en `total_desmontaje`. Así el pie de totales del PDF (`bruto = total_presupuesto + total_desmontaje`) queda igual para todos los tipos.
- Subtotal de una línea de servicio = `cantidad × precio_unitario`.
- Precio/hora extra inicial = `profile.tarifa_hora` (editable). Precio de servicio del catálogo = valor inicial editable.
- Snapshot: título/descripción/precio/cantidad se copian a `presupuesto_lineas`; cambiar/borrar el catálogo no afecta lo hecho.
- No se toca el motor de granizo/golpes. UI en español, tuteando.
- Aplicar migración es deploy: pide permiso fuera de auto-mode (lo hace el controlador si el subagente no puede).

---

### Task B1: Migración `0067` + tipos + selector de tipo

**Files:**
- Create: `supabase/migrations/0067_otros_servicios.sql`
- Modify: `src/lib/tipos.ts`
- Modify: `src/components/CamposDatosVehiculo.tsx`

**Interfaces:**
- Produces: `TipoTrabajo` incluye `'Otros servicios'`; `Presupuesto.horas_extra: number`, `Presupuesto.precio_hora_extra: number`; `PresupuestoLinea.es_servicio: boolean | null`, `.servicio_titulo: string | null`, `.servicio_descripcion: string | null`, `.servicio_cantidad: number | null`, `.servicio_precio_unitario: number | null`.

- [ ] **Step 1: Migración**

`supabase/migrations/0067_otros_servicios.sql`:

```sql
-- Tercer tipo de trabajo "Otros servicios": servicios sueltos + horas extra +
-- desmontaje. Amplía el CHECK de tipo_trabajo y añade columnas.

alter table public.presupuestos drop constraint if exists presupuestos_tipo_trabajo_check;
alter table public.presupuestos add constraint presupuestos_tipo_trabajo_check
  check (tipo_trabajo in ('Granizo', 'Golpes y colisiones', 'Otros servicios'));
alter table public.reparaciones drop constraint if exists reparaciones_tipo_trabajo_check;
alter table public.reparaciones add constraint reparaciones_tipo_trabajo_check
  check (tipo_trabajo in ('Granizo', 'Golpes y colisiones', 'Otros servicios'));

-- Horas extra a nivel de presupuesto (el desmontaje reutiliza total_desmontaje).
alter table public.presupuestos
  add column if not exists horas_extra numeric not null default 0,
  add column if not exists precio_hora_extra numeric not null default 0;

-- Líneas de servicio (reutiliza presupuesto_lineas, como cambio de pieza).
-- subtotal_panel = servicio_cantidad × servicio_precio_unitario.
alter table public.presupuesto_lineas
  add column if not exists es_servicio boolean,
  add column if not exists servicio_titulo text,
  add column if not exists servicio_descripcion text,
  add column if not exists servicio_cantidad numeric,
  add column if not exists servicio_precio_unitario numeric;
```

- [ ] **Step 2: Aplicar a producción** (controlador)

```bash
set -a; . ./.env.local; set +a; npx supabase db push --linked
```
Verificar:
```sql
select pg_get_constraintdef(oid) from pg_constraint where conname='presupuestos_tipo_trabajo_check';
select column_name from information_schema.columns where table_name='presupuestos' and column_name in ('horas_extra','precio_hora_extra');
```
Esperado: el CHECK incluye 'Otros servicios'; dos columnas.

- [ ] **Step 3: Tipos**

En `src/lib/tipos.ts`:
- Cambiar `export type TipoTrabajo = 'Granizo' | 'Golpes y colisiones'` por
  `export type TipoTrabajo = 'Granizo' | 'Golpes y colisiones' | 'Otros servicios'`.
- En `interface Presupuesto`, tras `total_desmontaje: number` (o junto a los totales) añadir:
  ```ts
  // "Otros servicios": horas extra y su precio/hora. 0 en granizo/golpes.
  horas_extra: number
  precio_hora_extra: number
  ```
- En `interface PresupuestoLinea`, tras las columnas de cambio de pieza, añadir:
  ```ts
  // "Otros servicios": una línea = un servicio. subtotal_panel = cantidad × precio.
  es_servicio: boolean | null
  servicio_titulo: string | null
  servicio_descripcion: string | null
  servicio_cantidad: number | null
  servicio_precio_unitario: number | null
  ```

- [ ] **Step 4: Selector de tipo**

En `src/components/CamposDatosVehiculo.tsx`, en la constante `TIPOS_TRABAJO`:
```ts
const TIPOS_TRABAJO: TipoTrabajo[] = ['Granizo', 'Golpes y colisiones', 'Otros servicios']
```

- [ ] **Step 5: Build**

Run: `npm run build`
Expected: puede fallar por usos de `horas_extra`/`precio_hora_extra`/`es_servicio` aún no leídos (no debería: son campos nuevos, opcionales o con default). Si aparece algún error de tipo por objetos `Presupuesto` construidos sin los nuevos campos requeridos, anótalo (Task B3 rellena el insert); no borres los campos.

- [ ] **Step 6: Commit**

```bash
git add supabase/migrations/0067_otros_servicios.sql src/lib/tipos.ts src/components/CamposDatosVehiculo.tsx
git commit -m "feat: tipo Otros servicios (migracion 0067, tipos, selector)"
```

---

### Task B2: Componente `PanelServicios`

**Files:**
- Create: `src/components/PanelServicios.tsx`

**Interfaces:**
- Produces:
  - `interface LineaServicio { titulo: string; descripcion: string; precioUnitario: number; cantidad: number }`
  - `function subtotalServicio(l: LineaServicio): number` = `l.precioUnitario * l.cantidad`
  - `function PanelServicios(props)` con props:
    ```ts
    {
      catalogo: Servicio[]
      lineas: LineaServicio[]
      onCambiarLineas: (l: LineaServicio[]) => void
      horasExtra: number
      precioHoraExtra: number
      onCambiarHorasExtra: (n: number) => void
      onCambiarPrecioHoraExtra: (n: number) => void
    }
    ```

- [ ] **Step 1: Crear el componente**

`src/components/PanelServicios.tsx`:

```tsx
import { formatearEuros } from '../lib/calculo'
import type { Servicio } from '../lib/tipos'

export interface LineaServicio {
  titulo: string
  descripcion: string
  precioUnitario: number
  cantidad: number
}

export function subtotalServicio(l: LineaServicio): number {
  return l.precioUnitario * l.cantidad
}

interface Props {
  catalogo: Servicio[]
  lineas: LineaServicio[]
  onCambiarLineas: (l: LineaServicio[]) => void
  horasExtra: number
  precioHoraExtra: number
  onCambiarHorasExtra: (n: number) => void
  onCambiarPrecioHoraExtra: (n: number) => void
}

export function PanelServicios({
  catalogo,
  lineas,
  onCambiarLineas,
  horasExtra,
  precioHoraExtra,
  onCambiarHorasExtra,
  onCambiarPrecioHoraExtra,
}: Props) {
  function actualizarLinea<K extends keyof LineaServicio>(i: number, campo: K, valor: LineaServicio[K]) {
    onCambiarLineas(lineas.map((l, idx) => (idx === i ? { ...l, [campo]: valor } : l)))
  }

  function quitarLinea(i: number) {
    onCambiarLineas(lineas.filter((_, idx) => idx !== i))
  }

  function anadirDelCatalogo(id: string) {
    const s = catalogo.find((c) => c.id === id)
    if (!s) return
    onCambiarLineas([
      ...lineas,
      { titulo: s.titulo, descripcion: s.descripcion ?? '', precioUnitario: s.precio, cantidad: 1 },
    ])
  }

  function anadirManual() {
    onCambiarLineas([...lineas, { titulo: '', descripcion: '', precioUnitario: 0, cantidad: 1 }])
  }

  return (
    <div className="panel-servicios">
      <div className="acciones-lista">
        <select
          value=""
          onChange={(e) => {
            if (e.target.value) anadirDelCatalogo(e.target.value)
            e.target.value = ''
          }}
        >
          <option value="">+ Añadir servicio del catálogo</option>
          {catalogo.map((s) => (
            <option key={s.id} value={s.id}>
              {s.titulo} · {formatearEuros(s.precio)}
            </option>
          ))}
        </select>
        <button type="button" className="boton-secundario" onClick={anadirManual}>
          + Línea manual
        </button>
      </div>

      {lineas.length === 0 && <p className="nota-campo">Añade servicios o una línea manual.</p>}

      {lineas.map((l, i) => (
        <div key={i} className="tarjeta linea-servicio">
          <div className="grid-campos">
            <label>
              Título
              <input value={l.titulo} onChange={(e) => actualizarLinea(i, 'titulo', e.target.value)} />
            </label>
            <label>
              Precio (€)
              <input
                type="number"
                step="0.01"
                min={0}
                value={l.precioUnitario}
                onChange={(e) => actualizarLinea(i, 'precioUnitario', Number(e.target.value))}
                onFocus={(e) => e.target.select()}
              />
            </label>
            <label>
              Cantidad
              <input
                type="number"
                step="1"
                min={1}
                value={l.cantidad}
                onChange={(e) => actualizarLinea(i, 'cantidad', Number(e.target.value))}
                onFocus={(e) => e.target.select()}
              />
            </label>
          </div>
          <label>
            Descripción
            <textarea
              value={l.descripcion}
              onChange={(e) => actualizarLinea(i, 'descripcion', e.target.value)}
            />
          </label>
          <p className="nota-campo">
            Subtotal: <strong>{formatearEuros(subtotalServicio(l))}</strong>
          </p>
          <button type="button" className="boton-secundario boton-pequeno" onClick={() => quitarLinea(i)}>
            Quitar
          </button>
        </div>
      ))}

      <fieldset>
        <legend>Horas extra</legend>
        <div className="grid-campos">
          <label>
            Horas
            <input
              type="number"
              step="0.5"
              min={0}
              value={horasExtra}
              onChange={(e) => onCambiarHorasExtra(Number(e.target.value))}
              onFocus={(e) => e.target.select()}
            />
          </label>
          <label>
            Precio/hora (€)
            <input
              type="number"
              step="0.01"
              min={0}
              value={precioHoraExtra}
              onChange={(e) => onCambiarPrecioHoraExtra(Number(e.target.value))}
              onFocus={(e) => e.target.select()}
            />
          </label>
        </div>
        <p className="nota-campo">
          Horas extra: <strong>{formatearEuros(horasExtra * precioHoraExtra)}</strong>
        </p>
      </fieldset>
    </div>
  )
}
```

- [ ] **Step 2: Build**

Run: `npm run build`
Expected: sin errores (el componente aún no se usa; si `noUnusedLocals` se queja de algo exportado, no pasa — las exportaciones no disparan TS6133).

- [ ] **Step 3: Commit**

```bash
git add src/components/PanelServicios.tsx
git commit -m "feat: componente PanelServicios (lineas de servicio + horas extra)"
```

---

### Task B3: Integrar en `CrearPresupuesto`

**Files:**
- Modify: `src/pages/CrearPresupuesto.tsx`

**Interfaces:**
- Consumes: `PanelServicios`, `LineaServicio`, `subtotalServicio` (B2); `Servicio` (Plan A); campos nuevos de `Presupuesto`/`PresupuestoLinea` (B1).

**Contexto (leer antes):** `CrearPresupuesto` calcula `esGranizo` (~línea 55), carga descuentos con un `useEffect` (~104), calcula `totalPresupuesto`/`totalBruto`/`totalFacturar`/`totalHoras` (~176-198), construye `filas` de `presupuesto_lineas` e inserta el presupuesto (~305-370), y renderiza el paso 2 (grid de paneles) y el paso 3 (tablas de revisión, ~690-770). Se añade un tercer camino `esOtrosServicios`.

- [ ] **Step 1: Estado + carga del catálogo**

Añadir imports:
```ts
import { PanelServicios, subtotalServicio, type LineaServicio } from '../components/PanelServicios'
import { type Servicio } from '../lib/tipos'
```
Añadir estado (junto a los demás `useState`):
```ts
const esOtrosServicios = datos.tipo_trabajo === 'Otros servicios'
const [catalogoServicios, setCatalogoServicios] = useState<Servicio[]>([])
const [lineasServicio, setLineasServicio] = useState<LineaServicio[]>([])
const [horasExtra, setHorasExtra] = useState(0)
const [precioHoraExtra, setPrecioHoraExtra] = useState<number | null>(null)
```
`precioHoraExtra` arranca en `null` (aún no tocado) para poder usar la tarifa del perfil como inicial:
```ts
const precioHoraExtraValor = precioHoraExtra ?? profile?.tarifa_hora ?? 80
```
Cargar el catálogo con un `useEffect` (junto al de descuentos):
```ts
useEffect(() => {
  supabase
    .from('servicios')
    .select('*')
    .order('titulo', { ascending: true })
    .then(({ data }) => setCatalogoServicios((data ?? []) as Servicio[]))
}, [])
```

- [ ] **Step 2: Totales**

Modificar el cálculo de `totalPresupuesto` para incluir el tercer caso. Reemplazar:
```ts
const totalPresupuesto = esGranizo
  ? subtotales.reduce((a, b) => a + b, 0)
  : piezasGolpes.reduce((a, p) => a + p.subtotal, 0)
```
por:
```ts
const totalServicios =
  lineasServicio.reduce((a, l) => a + subtotalServicio(l), 0) + horasExtra * precioHoraExtraValor
const totalPresupuesto = esOtrosServicios
  ? totalServicios
  : esGranizo
    ? subtotales.reduce((a, b) => a + b, 0)
    : piezasGolpes.reduce((a, p) => a + p.subtotal, 0)
```
(`totalBruto`, descuentos y `totalFacturar` no cambian: `totalBruto = totalPresupuesto + desmontaje`. `total_presupuesto` ya incluye las horas extra, y el desmontaje se suma aparte.)

- [ ] **Step 3: Guardado — insert del presupuesto**

En el objeto que se pasa a `.from('presupuestos').insert({...})`, añadir:
```ts
        horas_extra: esOtrosServicios ? horasExtra : 0,
        precio_hora_extra: esOtrosServicios ? precioHoraExtraValor : 0,
```
(El `total_desmontaje`/desmontaje y `total_presupuesto`/`total_facturar` ya se envían.)

- [ ] **Step 4: Guardado — filas de líneas**

El bloque que construye `filas` hoy es `esGranizo ? [...] : piezasGolpes.flatMap(...)`. Envolverlo para el tercer caso: cuando `esOtrosServicios`, las filas son las líneas de servicio:
```ts
const filas = esOtrosServicios
  ? lineasServicio.map((l) => ({
      presupuesto_id: presupuesto.id,
      panel: l.titulo,
      es_servicio: true,
      servicio_titulo: l.titulo,
      servicio_descripcion: l.descripcion || null,
      servicio_cantidad: l.cantidad,
      servicio_precio_unitario: l.precioUnitario,
      subtotal_panel: subtotalServicio(l),
    }))
  : esGranizo
    ? /* bloque granizo actual, intacto */
    : /* bloque golpes actual, intacto */
```
(Mantener los bloques granizo y golpes tal cual; solo se antepone el caso `esOtrosServicios`. Respetar el patrón de tipo del `flatMap` existente — usar `Record<string, unknown>[]` si TypeScript lo pide, como en el bloque golpes.)

- [ ] **Step 5: Render del paso 2**

El paso 2 hoy renderiza el grid de paneles. Añadir, al principio del contenido del paso 2, el caso servicios (y dejar el grid de paneles solo para granizo/golpes). Es decir:
```tsx
{paso === 2 && (
  <div className="tarjeta formulario-ficha">
    <p className="nota-campo">Paso 2 de 3 · {esOtrosServicios ? 'Servicios' : 'Daños por panel'}</p>
    {esOtrosServicios ? (
      <PanelServicios
        catalogo={catalogoServicios}
        lineas={lineasServicio}
        onCambiarLineas={setLineasServicio}
        horasExtra={horasExtra}
        precioHoraExtra={precioHoraExtraValor}
        onCambiarHorasExtra={setHorasExtra}
        onCambiarPrecioHoraExtra={setPrecioHoraExtra}
      />
    ) : (
      /* el grid de paneles actual (granizo/golpes), intacto */
    )}
    {/* el pie del paso 2 (desmontaje, total, botones) sigue igual para todos */}
  </div>
)}
```
El campo de desmontaje del paso 2 (estado `desmontaje`) se muestra para todos los tipos (ya existe); en servicios cumple la misma función.

- [ ] **Step 6: Tabla de revisión del paso 3**

El paso 3 tiene tablas de revisión por tipo. Añadir la de servicios (columnas Servicio / Descripción / Cantidad / Precio / Subtotal) cuando `esOtrosServicios`, más una fila/nota de horas extra:
```tsx
{esOtrosServicios ? (
  <table className="tabla-revision">
    <thead>
      <tr><th>Servicio</th><th>Descripción</th><th>Cantidad</th><th>Precio</th><th>Subtotal</th></tr>
    </thead>
    <tbody>
      {lineasServicio.map((l, i) => (
        <tr key={i}>
          <td>{l.titulo}</td>
          <td>{l.descripcion}</td>
          <td>{l.cantidad}</td>
          <td>{formatearEuros(l.precioUnitario)}</td>
          <td>{formatearEuros(subtotalServicio(l))}</td>
        </tr>
      ))}
      {horasExtra > 0 && (
        <tr>
          <td>Horas extra</td>
          <td></td>
          <td>{horasExtra}</td>
          <td>{formatearEuros(precioHoraExtraValor)}</td>
          <td>{formatearEuros(horasExtra * precioHoraExtraValor)}</td>
        </tr>
      )}
    </tbody>
  </table>
) : esGranizo ? (
  /* tabla granizo actual */
) : (
  /* tabla golpes actual */
)}
```
(Usar las mismas clases de tabla que las tablas de revisión existentes; mirar el marcado actual del paso 3 para copiar clases.)

- [ ] **Step 7: Build**

Run: `npm run build`
Expected: sin errores.

- [ ] **Step 8: Verificar en navegador**

Dev. Crear presupuesto: tipo "Otros servicios", cliente. Paso 2: añadir un servicio del catálogo (precio se autorrellena, editable), poner cantidad 2; añadir una línea manual (título "Extra", precio 30); horas extra 3 (precio/hora = tarifa del perfil), desmontaje 20. Comprobar total del paso 2 = Σ. Paso 3: tabla de servicios + fila horas extra + desmontaje + total correcto. Guardar. En DB:
```sql
select p.horas_extra, p.precio_hora_extra, p.total_desmontaje, p.total_presupuesto, p.total_facturar,
       l.servicio_titulo, l.servicio_cantidad, l.servicio_precio_unitario, l.subtotal_panel, l.es_servicio
from presupuestos p join presupuesto_lineas l on l.presupuesto_id=p.id
where p.created_at > now() - interval '10 minutes' order by p.created_at desc;
```
Esperado: líneas con es_servicio true, cantidades/precios correctos, subtotal = cantidad×precio; total_presupuesto = Σ servicios + horas×precio_hora.

- [ ] **Step 9: Commit**

```bash
git add src/pages/CrearPresupuesto.tsx
git commit -m "feat: flujo de creacion para Otros servicios (paso 2, totales, guardado)"
```

---

### Task B4: PDF — desglose de servicios

**Files:**
- Modify: `src/lib/exportarPresupuestoPdf.ts`

**Interfaces:**
- Consumes: campos `es_servicio`/`servicio_*` de las líneas y `horas_extra`/`precio_hora_extra` del presupuesto (B1).

**Contexto (leer antes):** la función construye la tabla de desglose con `if (esGranizo) { autoTable(...) } else { autoTable(...) }` (~líneas 276-323). Tras la tabla, el pie de totales (desmontaje/descuento/impuestos/total) es común (~325-374) y usa `presupuesto.total_desmontaje` y `presupuesto.total_presupuesto`; no hay que tocarlo.

- [ ] **Step 1: Añadir el branch de servicios**

Definir `const esOtrosServicios = presupuesto.tipo_trabajo === 'Otros servicios'` junto a `const esGranizo = ...`. Convertir el `if (esGranizo) {...} else {...}` en:
```ts
if (esOtrosServicios) {
  autoTable(doc, {
    startY: y,
    margin: { left: margen, right: margen },
    head: [['Servicio', 'Descripción', 'Cantidad', 'Precio', 'Subtotal']],
    body: [
      ...lineas.map((l) => [
        l.servicio_titulo ?? l.panel,
        l.servicio_descripcion ?? '',
        String(l.servicio_cantidad ?? ''),
        formatearEuros(l.servicio_precio_unitario ?? 0),
        formatearEuros(l.subtotal_panel),
      ]),
      ...(presupuesto.horas_extra > 0
        ? [[
            'Horas extra',
            '',
            String(presupuesto.horas_extra),
            formatearEuros(presupuesto.precio_hora_extra),
            formatearEuros(presupuesto.horas_extra * presupuesto.precio_hora_extra),
          ]]
        : []),
    ],
    styles: { fontSize: 8, textColor: TEXTO, lineColor: BORDE },
    headStyles: { fillColor: ACENTO, textColor: [255, 255, 255] },
  })
} else if (esGranizo) {
  /* autoTable granizo actual, intacto */
} else {
  /* autoTable golpes actual, intacto */
}
```
(El pie común de totales no cambia: `total_presupuesto` ya incluye las horas extra, y el desmontaje se pinta a partir de `total_desmontaje`.)

- [ ] **Step 2: Build**

Run: `npm run build`
Expected: sin errores.

- [ ] **Step 3: Verificar** (se hace en Task B6 junto al resto).

- [ ] **Step 4: Commit**

```bash
git add src/lib/exportarPresupuestoPdf.ts
git commit -m "feat: desglose de Otros servicios en el PDF"
```

---

### Task B5: Editar — branch de servicios en `EditarPresupuestoModal`

**Files:**
- Modify: `src/components/EditarPresupuestoModal.tsx`

**Interfaces:**
- Consumes: `PanelServicios`, `LineaServicio`, `subtotalServicio` (B2); campos nuevos (B1).

**Contexto (leer antes):** el modal decide `esGranizo` y reconstruye estado desde `lineasIniciales` (danos para granizo, `agruparPiezas` para golpes), calcula subtotales y, al guardar, inserta filas nuevas ANTES de borrar las viejas (patrón anti-pérdida). Se añade el tercer camino, espejo de `CrearPresupuesto` (Task B3).

- [ ] **Step 1: Estado + reconstrucción**

Añadir imports de `PanelServicios`/`subtotalServicio`/`LineaServicio` y `Servicio`. Añadir:
```ts
const esOtrosServicios = presupuesto.tipo_trabajo === 'Otros servicios'
const [catalogoServicios, setCatalogoServicios] = useState<Servicio[]>([])
const [lineasServicio, setLineasServicio] = useState<LineaServicio[]>(() =>
  esOtrosServicios
    ? lineasIniciales
        .filter((l) => l.es_servicio)
        .map((l) => ({
          titulo: l.servicio_titulo ?? l.panel,
          descripcion: l.servicio_descripcion ?? '',
          precioUnitario: l.servicio_precio_unitario ?? 0,
          cantidad: l.servicio_cantidad ?? 1,
        }))
    : []
)
const [horasExtra, setHorasExtra] = useState(presupuesto.horas_extra ?? 0)
const [precioHoraExtra, setPrecioHoraExtra] = useState(
  presupuesto.precio_hora_extra || profile?.tarifa_hora || 80
)
```
Cargar el catálogo con un `useEffect` (como en Crear).

- [ ] **Step 2: Totales**

Igual que en Crear: cuando `esOtrosServicios`, `totalPresupuesto = Σ subtotalServicio(lineasServicio) + horasExtra × precioHoraExtra`. Mantener `totalBruto = totalPresupuesto + desmontaje` y los descuentos.

- [ ] **Step 3: Render del paso 2**

Renderizar `<PanelServicios .../>` cuando `esOtrosServicios` (mismas props que en Crear), en lugar del grid de paneles.

- [ ] **Step 4: Guardado**

- En el `update` del presupuesto, añadir `horas_extra: esOtrosServicios ? horasExtra : 0` y `precio_hora_extra: esOtrosServicios ? precioHoraExtra : 0`.
- Las filas nuevas: cuando `esOtrosServicios`, mapear `lineasServicio` al mismo shape que en Crear (Task B3 Step 4). Mantener el patrón de "insertar antes de borrar" existente.

- [ ] **Step 5: Build**

Run: `npm run build`
Expected: sin errores.

- [ ] **Step 6: Commit**

```bash
git add src/components/EditarPresupuestoModal.tsx
git commit -m "feat: editar presupuestos de Otros servicios"
```

---

### Task B6: Verificación end-to-end y cierre

- [ ] **Step 1: Build + tests**

Run: `npm run build && npm test -- --run`
Expected: build limpio, todos los tests verde (no se añaden tests nuevos; los de granizo/servicios-helpers siguen).

- [ ] **Step 2: Verificación en navegador**

1. **Crear** un presupuesto "Otros servicios" (2 servicios del catálogo con cantidad, 1 manual, horas extra, desmontaje). Total correcto en paso 3.
2. **PDF**: tabla Servicio/Descripción/Cantidad/Precio/Subtotal + fila horas extra + desmontaje + total correcto, sin crash.
3. **Ficha**: se ve el presupuesto con sus líneas.
4. **Editar**: cambiar una cantidad y un precio, quitar una línea, añadir otra del catálogo; guardar; recargar y comprobar persistencia en DB.
5. **No-regresión**: crear un presupuesto Granizo y uno Golpes y comprobar que su paso 2/PDF siguen igual.

- [ ] **Step 3: Push** (confirmar con el usuario; dispara Vercel)

```bash
git push origin master
```

- [ ] **Step 4: Memoria** — marcar la tarea 10 como ✅ en `estado-hailtrack.md`, actualizar migraciones a 0067, y anotar que la tanda grande de 10 tareas queda COMPLETA.

---

## Self-review coverage (contra el spec, sub-proyecto B)

- Migración CHECK + columnas (B1) ✓; tipos + selector (B1) ✓; PanelServicios con cantidad/manual/horas (B2) ✓; totales + guardado + paso 2/3 en Crear (B3) ✓; PDF (B4) ✓; editar (B5) ✓; verificación + reparación por herencia (no editor propio, B6/spec) ✓.
- Snapshot: título/descripción/precio/cantidad copiados a la línea (B3/B5) ✓.
