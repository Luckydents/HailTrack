-- Permiso "el técnico puede editar presupuestos": lo concede la EMPRESA en la
-- colaboración. Si está activo, el técnico ASIGNADO a un presupuesto puede
-- editarlo (cabecera, líneas y coche). Sin el permiso, solo lo ve.
alter table public.colaboraciones
  add column if not exists puede_editar_presupuestos boolean not null default false;

-- ¿Puede el usuario actual editar este presupuesto como técnico asignado con
-- permiso de su empresa? SECURITY DEFINER: corta cualquier recursión de RLS.
create or replace function public.tecnico_puede_editar_presupuesto(p_presupuesto_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.presupuestos p
    join public.colaboraciones c
      on c.empresa_id = p.creado_por and c.tecnico_id = auth.uid()
    where p.id = p_presupuesto_id
      and (p.tecnico_colaborador_id = auth.uid() or p.segundo_tecnico_id = auth.uid())
      and c.estado = 'confirmada'
      and c.puede_editar_presupuestos
  );
$$;

-- Igual, a nivel de vehículo (el guardado de la ficha también toca vehiculos).
create or replace function public.tecnico_puede_editar_vehiculo(p_vehiculo_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.presupuestos p
    join public.colaboraciones c
      on c.empresa_id = p.creado_por and c.tecnico_id = auth.uid()
    where p.vehiculo_id = p_vehiculo_id
      and (p.tecnico_colaborador_id = auth.uid() or p.segundo_tecnico_id = auth.uid())
      and c.estado = 'confirmada'
      and c.puede_editar_presupuestos
  );
$$;

-- presupuestos UPDATE: creador del coche, admin, o técnico con permiso.
drop policy if exists presupuestos_update_por_rol on public.presupuestos;
create policy presupuestos_update_por_rol on public.presupuestos for update
using (
  (exists (select 1 from public.vehiculos v where v.id = presupuestos.vehiculo_id and v.creado_por = auth.uid()))
  or es_admin()
  or public.tecnico_puede_editar_presupuesto(id)
)
with check (
  (exists (select 1 from public.vehiculos v where v.id = presupuestos.vehiculo_id and v.creado_por = auth.uid()))
  or es_admin()
  or public.tecnico_puede_editar_presupuesto(id)
);

-- presupuesto_lineas INSERT/UPDATE/DELETE: añade al técnico con permiso.
drop policy if exists presupuesto_lineas_insert_por_rol on public.presupuesto_lineas;
create policy presupuesto_lineas_insert_por_rol on public.presupuesto_lineas for insert
with check (
  es_admin()
  or exists (
    select 1 from public.presupuestos p
    where p.id = presupuesto_lineas.presupuesto_id
      and (p.empresa_colaboradora_id = auth.uid()
        or exists (select 1 from public.vehiculos v where v.id = p.vehiculo_id and v.creado_por = auth.uid()))
  )
  or public.tecnico_puede_editar_presupuesto(presupuesto_lineas.presupuesto_id)
);

drop policy if exists presupuesto_lineas_update_por_rol on public.presupuesto_lineas;
create policy presupuesto_lineas_update_por_rol on public.presupuesto_lineas for update
using (
  es_admin()
  or exists (
    select 1 from public.presupuestos p
    where p.id = presupuesto_lineas.presupuesto_id
      and (p.empresa_colaboradora_id = auth.uid()
        or exists (select 1 from public.vehiculos v where v.id = p.vehiculo_id and v.creado_por = auth.uid()))
  )
  or public.tecnico_puede_editar_presupuesto(presupuesto_lineas.presupuesto_id)
)
with check (
  es_admin()
  or exists (
    select 1 from public.presupuestos p
    where p.id = presupuesto_lineas.presupuesto_id
      and (p.empresa_colaboradora_id = auth.uid()
        or exists (select 1 from public.vehiculos v where v.id = p.vehiculo_id and v.creado_por = auth.uid()))
  )
  or public.tecnico_puede_editar_presupuesto(presupuesto_lineas.presupuesto_id)
);

drop policy if exists presupuesto_lineas_delete_por_rol on public.presupuesto_lineas;
create policy presupuesto_lineas_delete_por_rol on public.presupuesto_lineas for delete
using (
  es_admin()
  or exists (
    select 1 from public.presupuestos p
    where p.id = presupuesto_lineas.presupuesto_id
      and (p.empresa_colaboradora_id = auth.uid()
        or exists (select 1 from public.vehiculos v where v.id = p.vehiculo_id and v.creado_por = auth.uid()))
  )
  or public.tecnico_puede_editar_presupuesto(presupuesto_lineas.presupuesto_id)
);

-- vehiculos UPDATE: creador, admin, o técnico con permiso para su presupuesto.
drop policy if exists vehiculos_update_propio on public.vehiculos;
create policy vehiculos_update_propio on public.vehiculos for update
using ((creado_por = auth.uid()) or es_admin() or public.tecnico_puede_editar_vehiculo(id))
with check ((creado_por = auth.uid()) or es_admin() or public.tecnico_puede_editar_vehiculo(id));

-- La empresa concede/retira el permiso a un técnico de una colaboración suya.
create or replace function public.colaboracion_permitir_editar_presupuestos(
  p_colaboracion_id uuid, p_puede boolean
) returns void language plpgsql security definer set search_path = public as $$
begin
  update public.colaboraciones
    set puede_editar_presupuestos = p_puede
    where id = p_colaboracion_id and empresa_id = auth.uid() and estado = 'confirmada';
end;
$$;
revoke all on function public.colaboracion_permitir_editar_presupuestos(uuid, boolean) from public;
grant execute on function public.colaboracion_permitir_editar_presupuestos(uuid, boolean) to authenticated;

-- listar_colaboraciones devuelve además el permiso (para el toggle en la UI).
drop function if exists public.listar_colaboraciones();
create function public.listar_colaboraciones()
returns table(
  id uuid, estado text, created_at timestamp with time zone, contraparte_id uuid,
  contraparte_nombre text, contraparte_nombre_comercial text, contraparte_nombre_fiscal text,
  contraparte_nombre_personal text, contraparte_logo_url text, contraparte_email text,
  soy_invitado boolean, contraparte_comision_pct numeric, contraparte_rol text,
  contraparte_telefono text, contraparte_persona_contacto text,
  puede_editar_presupuestos boolean
)
language sql stable security definer set search_path = public as $$
  select
    c.id,
    c.estado,
    c.created_at,
    case when c.tecnico_id = auth.uid() then c.empresa_id else c.tecnico_id end,
    coalesce(
      nullif(trim(p.nombre_comercial), ''),
      nullif(trim(p.nombre_fiscal), ''),
      nullif(trim(u.raw_user_meta_data->>'nombre'), ''),
      nullif(trim(p.nombre), '')
    ),
    nullif(trim(p.nombre_comercial), ''),
    nullif(trim(p.nombre_fiscal), ''),
    coalesce(nullif(trim(u.raw_user_meta_data->>'nombre'), ''), nullif(trim(p.nombre), '')),
    p.logo_url,
    u.email,
    c.tecnico_id = auth.uid(),
    coalesce(p.comision_pct, 0),
    p.rol,
    nullif(trim(p.telefono), ''),
    nullif(trim(p.persona_contacto), ''),
    c.puede_editar_presupuestos
  from public.colaboraciones c
  join public.profiles p
    on p.id = case when c.tecnico_id = auth.uid() then c.empresa_id else c.tecnico_id end
  join auth.users u on u.id = p.id
  where c.tecnico_id = auth.uid() or c.empresa_id = auth.uid();
$$;

notify pgrst, 'reload schema';
