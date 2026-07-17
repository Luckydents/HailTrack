-- Reparación compartida: técnico colaborador (edita) y empresa colaboradora (ve).
-- Reparto de comisión snapshoteado en la reparación (heredado del presupuesto,
-- editable). empresa_colaboradora_id ya existía en reparaciones.
alter table public.reparaciones
  add column if not exists tecnico_colaborador_id uuid references auth.users(id),
  add column if not exists comision_tecnico_pct numeric not null default 0,
  add column if not exists comision_empresa_pct numeric not null default 0,
  add column if not exists comision_taller_pct  numeric not null default 0;

-- RLS: además del creador y la empresa por empresa_id, ahora ven la reparación el
-- técnico colaborador y la empresa colaboradora; y edita el técnico colaborador
-- (la empresa colaboradora NO edita).
drop policy if exists "reparaciones_select_por_rol" on public.reparaciones;
create policy "reparaciones_select_por_rol" on public.reparaciones for select using (
  creado_por = auth.uid()
  or tecnico_colaborador_id = auth.uid()
  or empresa_colaboradora_id = auth.uid()
  or empresa_id = (select empresa_id from public.profiles where id = auth.uid())
  or public.es_admin()
);

drop policy if exists "coches_update_propio" on public.reparaciones;
create policy "coches_update_propio" on public.reparaciones for update using (
  creado_por = auth.uid() or tecnico_colaborador_id = auth.uid() or public.es_admin()
) with check (
  creado_por = auth.uid() or tecnico_colaborador_id = auth.uid() or public.es_admin()
);

-- listar_colaboraciones ahora devuelve también el rol de la contraparte, para
-- separar en la UI los técnicos colaboradores de las empresas colaboradoras.
drop function if exists public.listar_colaboraciones();
create or replace function public.listar_colaboraciones()
 returns table(
   id uuid, estado text, created_at timestamp with time zone,
   contraparte_id uuid, contraparte_nombre text, contraparte_nombre_comercial text,
   contraparte_nombre_fiscal text, contraparte_nombre_personal text,
   contraparte_logo_url text, contraparte_email text, soy_invitado boolean,
   contraparte_comision_pct numeric, contraparte_rol text
 )
 language sql
 stable security definer
 set search_path to 'public'
as $function$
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
    p.rol
  from public.colaboraciones c
  join public.profiles p
    on p.id = case when c.tecnico_id = auth.uid() then c.empresa_id else c.tecnico_id end
  join auth.users u on u.id = p.id
  where c.tecnico_id = auth.uid() or c.empresa_id = auth.uid();
$function$;

notify pgrst, 'reload schema';
