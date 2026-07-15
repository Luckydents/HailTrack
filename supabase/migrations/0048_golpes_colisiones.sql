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
