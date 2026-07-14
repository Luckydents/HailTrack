-- Separación vehículo / presupuesto / reparación — FASE 1: EXPANDIR
-- (diseño completo en docs/superpowers/specs/2026-07-14-separar-vehiculo-presupuesto-reparacion-design.md)
--
-- Esta migración NO rompe nada. Crea las tablas y columnas nuevas y las rellena
-- a partir de los datos actuales, pero deja intactas todas las columnas viejas,
-- así que la app que hay hoy en producción sigue funcionando igual.
--
-- El frontend se migra en la Fase 2. Lo viejo se borra en la Fase 3, y solo
-- cuando la Fase 2 esté probada.
--
-- DECISIÓN CLAVE: el vehículo hereda el mismo id que la fila de "reparaciones"
-- de la que sale. Es una división 1 a 1, así que reutilizar el UUID hace el
-- mapeo trivial, permite reejecutar la migración sin duplicar vehículos, y deja
-- que las rutas ya existentes del bucket ("adjuntos/{id}/...") sigan cuadrando.

-- ============================================================== 1. El vehículo

create table if not exists public.vehiculos (
  id                  uuid primary key default gen_random_uuid(),
  created_at          timestamptz not null default now(),

  marca               text,
  modelo              text,
  color               text,
  matricula           text,
  bastidor            text,

  foto_frontal_url    text,
  foto_trasera_url    text,
  foto_bastidor_url   text,

  creado_por          uuid not null default auth.uid() references auth.users(id)
);

-- El aviso de duplicados busca por matrícula al crear una ficha.
create index if not exists vehiculos_matricula_idx on public.vehiculos (matricula);

-- ================================================== 2. Columnas nuevas (nulables)

-- Todas admiten null a propósito: mientras el frontend siga siendo el viejo,
-- las filas nuevas que cree no las rellenarán, y eso no debe fallar.

alter table public.reparaciones
  add column if not exists vehiculo_id uuid references public.vehiculos(id) on delete cascade;

-- EL ENLACE. Desenlazar un presupuesto de una reparación = ponerlo a null.
-- on delete set null: borrar el presupuesto no se lleva la reparación por
-- delante, que es justo el bug que veníamos arrastrando.
alter table public.reparaciones
  add column if not exists presupuesto_id uuid references public.presupuestos(id) on delete set null;

alter table public.presupuestos
  add column if not exists vehiculo_id uuid references public.vehiculos(id) on delete cascade;

-- Cliente y empresa son del presupuesto: es para quien se hace, y es lo que sale
-- impreso en el PDF. Hoy viven en la fila del coche.
alter table public.presupuestos
  add column if not exists cliente_id uuid references public.clientes(id);
alter table public.presupuestos
  add column if not exists empresa_id uuid references public.empresas(id);

-- Los adjuntos pasan a colgar de tres sitios excluyentes. Esto es lo que hace
-- que al desenlazar un presupuesto, las observaciones y adjuntos de la
-- reparación NO desaparezcan: cuelgan de la reparación, no del presupuesto.
--
-- OJO con el check "adjuntos_coche_o_presupuesto" (0031), que exige que haya
-- exactamente uno de (coche_id, presupuesto_id). Las columnas nuevas no entran
-- en él, así que rellenarlas no lo viola mientras coche_id siga puesto. En la
-- Fase 3, al eliminar coche_id, hay que sustituirlo por:
--   check (num_nonnulls(vehiculo_id, reparacion_id, presupuesto_id) = 1)
alter table public.adjuntos
  add column if not exists vehiculo_id uuid references public.vehiculos(id) on delete cascade;
alter table public.adjuntos
  add column if not exists reparacion_id uuid references public.reparaciones(id) on delete cascade;

-- ============================================================== 3. Rellenar

-- 3a. Un vehículo por cada fila actual, con su mismo id.
insert into public.vehiculos (
  id, created_at, marca, modelo, color, matricula, bastidor,
  foto_frontal_url, foto_trasera_url, foto_bastidor_url, creado_por
)
select
  r.id, r.created_at, r.marca, r.modelo, r.color, r.matricula, r.bastidor,
  r.foto_frontal_url, r.foto_trasera_url, r.foto_bastidor_url, r.creado_por
from public.reparaciones r
on conflict (id) do nothing;

-- 3b. Cada fila apunta a su vehículo (mismo id).
update public.reparaciones set vehiculo_id = id where vehiculo_id is null;
update public.presupuestos set vehiculo_id = coche_id where vehiculo_id is null;

-- 3c. Cliente y empresa bajan de la fila del coche a cada presupuesto suyo.
update public.presupuestos p
set cliente_id = r.cliente_id,
    empresa_id = r.empresa_id
from public.reparaciones r
where r.id = p.coche_id
  and p.cliente_id is null
  and p.empresa_id is null;

-- 3d. Cada reparación activa se enlaza a su presupuesto más reciente.
--
-- HEURÍSTICA: si un vehículo tiene varios presupuestos, no hay forma de saber
-- cuál estaba "usando" la reparación (hoy no existe ese dato: se cogía siempre
-- el más reciente, que es lo que se replica aquí). Es reversible desde la app.
update public.reparaciones r
set presupuesto_id = ultimo.id
from (
  select distinct on (coche_id) id, coche_id
  from public.presupuestos
  order by coche_id, created_at desc
) ultimo
where ultimo.coche_id = r.id
  and r.es_reparacion_activa
  and r.presupuesto_id is null;

-- 3e. Adjuntos: las fotos laterales son del coche; el resto, de la reparación.

update public.adjuntos
set vehiculo_id = coche_id
where coche_id is not null
  and vehiculo_id is null
  and categoria in ('lateral_izquierdo', 'lateral_derecho');

update public.adjuntos a
set reparacion_id = a.coche_id
from public.reparaciones r
where r.id = a.coche_id
  and a.coche_id is not null
  and a.reparacion_id is null
  and a.categoria is null
  and r.es_reparacion_activa;

-- Un adjunto sin categoría de un coche que nunca llegó a ser reparación: se
-- queda con el vehículo, que es lo único que existe de él.
update public.adjuntos a
set vehiculo_id = a.coche_id
from public.reparaciones r
where r.id = a.coche_id
  and a.coche_id is not null
  and a.vehiculo_id is null
  and a.reparacion_id is null
  and a.categoria is null
  and not r.es_reparacion_activa;

-- ================================================================ 4. Seguridad

alter table public.vehiculos enable row level security;

-- Misma pregunta que es_colaboradora_de_coche pero contra vehiculo_id, que es
-- la columna con la que trabajará la Fase 2. Security definer para no reentrar
-- en las políticas de "presupuestos" y provocar la recursión infinita que ya
-- nos mordió en la 0036.
create or replace function public.es_colaboradora_de_vehiculo(p_vehiculo_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.presupuestos p
    where p.vehiculo_id = p_vehiculo_id
      and p.empresa_colaboradora_id = auth.uid()
  );
$$;

-- Espeja la política de "reparaciones" (0036): dueño, admin, o colaboradora con
-- un presupuesto de ese vehículo.
drop policy if exists "vehiculos_select_por_rol" on public.vehiculos;
create policy "vehiculos_select_por_rol" on public.vehiculos
  for select
  using (
    creado_por = auth.uid()
    or public.es_admin()
    or public.es_colaboradora_de_vehiculo(vehiculos.id)
  );

drop policy if exists "vehiculos_insert_propio" on public.vehiculos;
create policy "vehiculos_insert_propio" on public.vehiculos
  for insert
  with check (creado_por = auth.uid() or public.es_admin());

drop policy if exists "vehiculos_update_propio" on public.vehiculos;
create policy "vehiculos_update_propio" on public.vehiculos
  for update
  using (creado_por = auth.uid() or public.es_admin())
  with check (creado_por = auth.uid() or public.es_admin());

drop policy if exists "vehiculos_delete_propio" on public.vehiculos;
create policy "vehiculos_delete_propio" on public.vehiculos
  for delete
  using (creado_por = auth.uid() or public.es_admin());
