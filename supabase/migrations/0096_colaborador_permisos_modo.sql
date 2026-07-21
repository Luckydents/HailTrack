-- Colaboradores fases 2 y 3:
--  puede_crear_presupuestos: la empresa decide si el colaborador puede crear/
--    enviar presupuestos para ella.
--  modo_asignacion: 'manual' (la empresa asigna los presupuestos al colaborador)
--    o 'libre' (el colaborador se autoasigna).
alter table public.colaboraciones
  add column if not exists puede_crear_presupuestos boolean not null default false,
  add column if not exists modo_asignacion text not null default 'manual'
    check (modo_asignacion in ('manual', 'libre'));

create or replace function public.colaboracion_permitir_crear_presupuestos(
  p_colaboracion_id uuid, p_puede boolean
) returns void language plpgsql security definer set search_path = public as $$
begin
  update public.colaboraciones
    set puede_crear_presupuestos = p_puede
    where id = p_colaboracion_id and empresa_id = auth.uid() and estado = 'confirmada';
end;
$$;
revoke all on function public.colaboracion_permitir_crear_presupuestos(uuid, boolean) from public;
grant execute on function public.colaboracion_permitir_crear_presupuestos(uuid, boolean) to authenticated;

create or replace function public.colaboracion_set_modo_asignacion(
  p_colaboracion_id uuid, p_modo text
) returns void language plpgsql security definer set search_path = public as $$
begin
  if p_modo not in ('manual', 'libre') then return; end if;
  update public.colaboraciones
    set modo_asignacion = p_modo
    where id = p_colaboracion_id and empresa_id = auth.uid() and estado = 'confirmada';
end;
$$;
revoke all on function public.colaboracion_set_modo_asignacion(uuid, text) from public;
grant execute on function public.colaboracion_set_modo_asignacion(uuid, text) to authenticated;

drop function if exists public.listar_colaboraciones();
create function public.listar_colaboraciones()
returns table(
  id uuid, estado text, created_at timestamp with time zone, contraparte_id uuid,
  contraparte_nombre text, contraparte_nombre_comercial text, contraparte_nombre_fiscal text,
  contraparte_nombre_personal text, contraparte_logo_url text, contraparte_email text,
  soy_invitado boolean, contraparte_comision_pct numeric, contraparte_rol text,
  contraparte_telefono text, contraparte_persona_contacto text,
  puede_editar_presupuestos boolean, puede_crear_presupuestos boolean, modo_asignacion text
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
    c.puede_editar_presupuestos,
    c.puede_crear_presupuestos,
    c.modo_asignacion
  from public.colaboraciones c
  join public.profiles p
    on p.id = case when c.tecnico_id = auth.uid() then c.empresa_id else c.tecnico_id end
  join auth.users u on u.id = p.id
  where c.tecnico_id = auth.uid() or c.empresa_id = auth.uid();
$$;

notify pgrst, 'reload schema';
