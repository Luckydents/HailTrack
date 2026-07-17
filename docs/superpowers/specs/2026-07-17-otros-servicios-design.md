# Tipo "Otros servicios" + catálogo de servicios

**Fecha:** 2026-07-17
**Tarea:** 10 de la tanda grande (la más grande). Ver memoria `estado-hailtrack`.

## Objetivo

Un tercer tipo de trabajo, **"Otros servicios"**, para presupuestar trabajos que
no son granizo ni golpes: se componen de servicios sueltos (de un catálogo
editable), horas extra y desmontaje. Y una pantalla CRUD en Negocio para
mantener el catálogo de servicios.

## Decisiones tomadas (brainstorming)

- Un presupuesto "Otros servicios" lleva: servicios del catálogo, líneas
  manuales sueltas, horas extra y desmontaje.
- **Cantidad por servicio**: cada línea tiene cantidad y precio unitario;
  subtotal = cantidad × precio.
- El precio de un servicio del catálogo es un **valor por defecto editable** en
  cada presupuesto.
- El precio/hora de las horas extra sale por defecto de `profile.tarifa_hora`,
  editable en el presupuesto.
- Snapshot: título/descripción/precio se copian a la línea; cambiar o borrar el
  catálogo no afecta a presupuestos ya hechos.

## Contexto del código actual

- `TipoTrabajo = 'Granizo' | 'Golpes y colisiones'` (`src/lib/tipos.ts`). Sendos
  CHECK en `presupuestos` y `reparaciones` limitan `tipo_trabajo` a esos dos
  valores (`presupuestos_tipo_trabajo_check`, `reparaciones_tipo_trabajo_check`).
- El tipo se elige en el paso 1 (`CamposDatosVehiculo`, selector "Tipo de
  trabajo"). `esGranizo = tipo === 'Granizo'` ramifica todo el flujo:
  - `CrearPresupuesto`: paso 2 (paneles granizo vs piezas golpes), cálculo de
    totales, filas de `presupuesto_lineas`, tabla de revisión del paso 3.
  - `EditarPresupuestoModal`: reconstrucción y guardado por rama.
  - `exportarPresupuestoPdf`: dos tablas de desglose (granizo / golpes).
- `presupuesto_lineas` ya es una tabla ancha con columnas nulables por tipo
  (granizo, golpes, y el reciente cambio de pieza: `es_cambio_pieza`,
  `pieza_coste`, `pieza_comision_pct`). `subtotal_panel` es el importe de la
  línea. `panel` es el nombre que sale en el PDF.
- `presupuestos` tiene `tarifa_hora`, `total_horas`, `total_desmontaje`,
  `total_presupuesto`, `descuento_*`, `total_facturar`.
- Patrón CRUD de Negocio: `GestionCampanas` / `GestionDescuentos` (lista +
  formulario crear/editar + modal de borrado). Tabla `descuentos` con RLS por
  `creado_por`.
- Cálculo actual (`CrearPresupuesto`): `totalPresupuesto` (Σ líneas) →
  `totalBruto = totalPresupuesto + desmontaje` → descuentos → `totalFacturar`.

## Diseño

Dos sub-proyectos, un spec, **dos planes** (uno por sub-proyecto). El
sub-proyecto A (catálogo) se implementa primero porque B lo consume.

---

### Sub-proyecto A — Catálogo de servicios (CRUD en Negocio)

**Base de datos — migración `0066_servicios.sql`:**

```sql
create table if not exists public.servicios (
  id uuid primary key default gen_random_uuid(),
  titulo text not null,
  descripcion text,
  precio numeric not null default 0,
  creado_por uuid not null references auth.users(id) default auth.uid(),
  created_at timestamptz not null default now()
);

alter table public.servicios enable row level security;

-- RLS por creador, igual que descuentos: cada usuario ve y gestiona los suyos.
create policy "servicios_select_propios" on public.servicios
  for select using (creado_por = auth.uid());
create policy "servicios_insert_propios" on public.servicios
  for insert with check (creado_por = auth.uid());
create policy "servicios_update_propios" on public.servicios
  for update using (creado_por = auth.uid());
create policy "servicios_delete_propios" on public.servicios
  for delete using (creado_por = auth.uid());
```

(Confirmar el patrón exacto de RLS mirando la migración de `descuentos`
(`0054_descuentos.sql`) al implementar, para copiar nombres/forma.)

**Tipos:** `Servicio { id, titulo, descripcion: string | null, precio, creado_por,
created_at }` y `ServicioFormulario = Omit<Servicio, 'id'|'creado_por'|'created_at'>`
con `servicioVacio()`.

**Pantalla `GestionServicios`** (`src/pages/GestionServicios.tsx`), patrón
`GestionCampanas`: lista de servicios (título + precio), formulario crear/editar
(título requerido, descripción opcional, precio numérico), borrado con modal de
confirmación (aviso: "los presupuestos que ya lo usan no se ven afectados").
Ruta `/servicios` y enlace "Servicios" en la sección Negocio del nav (junto a
Descuentos). Registrar la ruta donde estén las demás (buscar `/descuentos` en el
router y en el componente de navegación).

---

### Sub-proyecto B — Tipo "Otros servicios" en el flujo de presupuesto

**Base de datos — migración `0067_otros_servicios.sql`:**

```sql
-- Ampliar el tipo de trabajo a "Otros servicios" en presupuestos y reparaciones.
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

**Tipos:**
- `TipoTrabajo = 'Granizo' | 'Golpes y colisiones' | 'Otros servicios'`.
- `Presupuesto` gana `horas_extra: number`, `precio_hora_extra: number`.
- `PresupuestoLinea` gana `es_servicio: boolean | null`, `servicio_titulo:
  string | null`, `servicio_descripcion: string | null`, `servicio_cantidad:
  number | null`, `servicio_precio_unitario: number | null`.
- El selector "Tipo de trabajo" (`CamposDatosVehiculo`, `TIPOS_TRABAJO`) añade
  'Otros servicios'.

**Estado y UI del paso 2 (`CrearPresupuesto`):** un tercer branch
`esOtrosServicios = tipo === 'Otros servicios'`. En vez del grid de paneles:
- Lista de **servicios del presupuesto** (estado `LineaServicio[]` en memoria):
  cada uno `{ titulo, descripcion, precioUnitario, cantidad }`. Subtotal por
  línea = `precioUnitario × cantidad`.
  - Botón "Añadir servicio del catálogo": selector/modal que lista `servicios`
    (cargados de la tabla) y al elegir uno copia título/descripción/precio como
    valores iniciales de una línea nueva (editables: precio y cantidad; título y
    descripción quedan como snapshot editable).
  - Botón "Añadir línea manual": línea nueva vacía (título + precio + cantidad,
    descripción opcional), sin catálogo.
  - Cada línea se puede editar (título, descripción, precio, cantidad) y quitar.
- **Horas extra**: campo nº de horas + campo precio/hora (inicial
  `profile.tarifa_hora`, editable). Importe = horas × precio/hora.
- **Desmontaje**: importe (reutiliza el estado `desmontaje` existente, que hoy se
  guarda en `total_desmontaje`).
- Total paso 2 = Σ subtotales de servicios + horas×precio_hora + desmontaje.

**Componente nuevo** `src/components/PanelServicios.tsx` que encapsula la lista de
líneas de servicio (añadir catálogo / añadir manual / editar / quitar) y el
bloque de horas extra, para no engordar `CrearPresupuesto`. Recibe el catálogo,
las líneas, horas/precioHora y callbacks; sin lógica de guardado.

**Cálculo de totales (`CrearPresupuesto`):** extender los cómputos actuales con
la rama otros-servicios:
- `totalPresupuesto` = Σ subtotales de servicios (cuando otros-servicios).
- `totalBruto = totalPresupuesto + horasExtra × precioHoraExtra + desmontaje`.
- Descuentos y `totalFacturar` igual que ahora.
- `total_horas`/`tarifa_hora`: no aplican al modo servicios (se dejan a 0 / lo que
  corresponda). Las horas extra viven en `horas_extra` × `precio_hora_extra`.

**Guardado (`CrearPresupuesto`):**
- `presupuestos.insert` añade `horas_extra`, `precio_hora_extra` (y
  `total_desmontaje` con el desmontaje, como ya hace).
- `presupuesto_lineas`: una fila por servicio con `es_servicio: true`,
  `servicio_titulo`, `servicio_descripcion`, `servicio_cantidad`,
  `servicio_precio_unitario`, `panel = titulo` (para el PDF/ficha),
  `subtotal_panel = cantidad × precioUnitario`.

**Paso 3 (revisión):** tercera tabla de revisión (Servicio / Descripción /
Cantidad / Precio / Subtotal) + líneas de horas extra y desmontaje + total. Los
descuentos se muestran y aplican igual.

**PDF (`exportarPresupuestoPdf`):** cuarto caso de desglose (junto a granizo,
golpes y las filas de cambio de pieza). Para "Otros servicios":
tabla con columnas **Servicio · Descripción · Cantidad · Precio · Subtotal**, una
fila por línea de servicio; después, si hay horas extra, una fila "Horas extra
(N × precio)"; si hay desmontaje, su fila; y el total. Reutiliza el pie de
totales/descuento existente.

**Editar (`EditarPresupuestoModal`):** tercer branch. Reconstruye las líneas de
servicio desde `presupuesto_lineas` (las que tienen `es_servicio`), y horas
extra / precio hora / desmontaje desde el presupuesto. Guarda con la misma forma
que crear (insertar nuevas líneas antes de borrar viejas, como ya hace para no
perder datos).

**Reparación:** el tipo "Otros servicios" también es válido en reparaciones
(el CHECK lo permite). La ficha de reparación hereda el tipo del presupuesto
enlazado; no se diseña UI de daños específica para servicios en la reparación en
esta tanda (YAGNI) — la reparación de un presupuesto "Otros servicios" muestra
sus líneas heredadas. Si al implementar aparece que la ficha rompe con el nuevo
tipo, se acota el arreglo mínimo.

## Alcance / YAGNI

- Sin "cantidad" en granizo/golpes: la cantidad es solo de las líneas de
  servicio.
- Las horas extra y el desmontaje son un valor único por presupuesto, no por
  línea.
- No se toca el motor de precios de granizo/golpes.
- La reparación no gana un editor de servicios propio en esta tanda; hereda del
  presupuesto.

## Archivos afectados

**Sub-proyecto A:**
- `supabase/migrations/0066_servicios.sql` (nuevo)
- `src/lib/tipos.ts` (`Servicio`, `ServicioFormulario`, `servicioVacio`)
- `src/pages/GestionServicios.tsx` (nuevo)
- Router + navegación (registrar `/servicios` y el enlace)

**Sub-proyecto B:**
- `supabase/migrations/0067_otros_servicios.sql` (nuevo)
- `src/lib/tipos.ts` (`TipoTrabajo`, `Presupuesto`, `PresupuestoLinea`)
- `src/components/CamposDatosVehiculo.tsx` (`TIPOS_TRABAJO`)
- `src/components/PanelServicios.tsx` (nuevo)
- `src/pages/CrearPresupuesto.tsx` (branch paso 2, totales, guardado, revisión)
- `src/components/EditarPresupuestoModal.tsx` (branch servicios)
- `src/lib/exportarPresupuestoPdf.ts` (desglose servicios)

## Verificación

Build limpio + tests verde. En navegador: crear/editar/borrar servicios en el
catálogo; crear un presupuesto "Otros servicios" con 2 servicios (con cantidad),
una línea manual, horas extra y desmontaje; comprobar total en paso 3, PDF con la
tabla de servicios + horas + desmontaje, y ficha; editar (cambiar cantidad/precio,
quitar/añadir línea) y comprobar persistencia; no-regresión de granizo y golpes.
