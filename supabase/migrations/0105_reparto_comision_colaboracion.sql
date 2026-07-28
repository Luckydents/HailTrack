-- Reparto de comisión POR COLABORACIÓN: la empresa fija, para cada técnico
-- colaborador suyo, qué porcentaje le toca a cada parte (técnico / empresa /
-- taller). Sustituye a la comisión suelta del perfil como fuente por defecto.
alter table public.colaboraciones
  add column if not exists comision_tecnico_pct numeric not null default 0,
  add column if not exists comision_empresa_pct numeric not null default 0,
  add column if not exists comision_taller_pct  numeric not null default 0;

-- Semilla: el reparto arranca con la comisión que el técnico tenga en su perfil,
-- para no perder lo ya configurado.
update public.colaboraciones c
  set comision_tecnico_pct = coalesce(p.comision_pct, 0)
  from public.profiles p
  where p.id = c.tecnico_id
    and c.comision_tecnico_pct = 0;

-- La empresa es quien configura la colaboración (permisos, asignación); el
-- reparto va en el mismo sitio. Se hace por RPC SECURITY DEFINER como el resto
-- de ajustes, para no abrir un UPDATE general sobre la tabla.
create or replace function public.colaboracion_set_reparto_comision(
  p_colaboracion_id uuid,
  p_tecnico numeric,
  p_empresa numeric,
  p_taller numeric
) returns void language plpgsql security definer set search_path = public as $$
begin
  if p_tecnico < 0 or p_empresa < 0 or p_taller < 0 then return; end if;
  if p_tecnico > 100 or p_empresa > 100 or p_taller > 100 then return; end if;

  update public.colaboraciones
    set comision_tecnico_pct = p_tecnico,
        comision_empresa_pct = p_empresa,
        comision_taller_pct  = p_taller
    where id = p_colaboracion_id
      and empresa_id = auth.uid()
      and estado = 'confirmada';
end;
$$;
revoke all on function public.colaboracion_set_reparto_comision(uuid, numeric, numeric, numeric) from public;
grant execute on function public.colaboracion_set_reparto_comision(uuid, numeric, numeric, numeric) to authenticated;

-- listar_colaboraciones devuelve ahora también el reparto, para autorrellenarlo
-- al crear un presupuesto. Añadir columnas cambia la firma: hay que DROP antes.
drop function if exists public.listar_colaboraciones();
create function public.listar_colaboraciones()
returns table(
  id uuid, estado text, created_at timestamp with time zone, contraparte_id uuid,
  contraparte_nombre text, contraparte_nombre_comercial text, contraparte_nombre_fiscal text,
  contraparte_nombre_personal text, contraparte_logo_url text, contraparte_email text,
  soy_invitado boolean, contraparte_comision_pct numeric, contraparte_rol text,
  contraparte_telefono text, contraparte_persona_contacto text,
  puede_editar_presupuestos boolean, puede_crear_presupuestos boolean, modo_asignacion text,
  comision_tecnico_pct numeric, comision_empresa_pct numeric, comision_taller_pct numeric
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
    c.modo_asignacion,
    c.comision_tecnico_pct,
    c.comision_empresa_pct,
    c.comision_taller_pct
  from public.colaboraciones c
  join public.profiles p
    on p.id = case when c.tecnico_id = auth.uid() then c.empresa_id else c.tecnico_id end
  join auth.users u on u.id = p.id
  where c.tecnico_id = auth.uid() or c.empresa_id = auth.uid();
$$;

notify pgrst, 'reload schema';
