-- Las fichas de colaboradores (empresas, técnicos, peritos) deben mostrar todos
-- sus datos, incluidos persona de contacto y teléfono. Los colaboradores son
-- usuarios (profiles) y hasta ahora profiles no guardaba ni teléfono ni persona
-- de contacto (solo estaban en el catálogo de clientes/empresas, tabla entidades).
-- Se añaden a profiles y se exponen en listar_colaboraciones.

alter table public.profiles
  add column if not exists telefono text,
  add column if not exists persona_contacto text;

drop function if exists public.listar_colaboraciones();

create function public.listar_colaboraciones()
returns table (
  id                           uuid,
  estado                       text,
  created_at                   timestamptz,
  contraparte_id               uuid,
  contraparte_nombre           text,
  contraparte_nombre_comercial text,
  contraparte_nombre_fiscal    text,
  contraparte_nombre_personal  text,
  contraparte_logo_url         text,
  contraparte_email            text,
  soy_invitado                 boolean,
  contraparte_comision_pct     numeric,
  contraparte_rol              text,
  contraparte_telefono         text,
  contraparte_persona_contacto text
)
language sql
security definer
set search_path = public
stable
as $$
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
    nullif(trim(p.persona_contacto), '')
  from public.colaboraciones c
  join public.profiles p
    on p.id = case when c.tecnico_id = auth.uid() then c.empresa_id else c.tecnico_id end
  join auth.users u on u.id = p.id
  where c.tecnico_id = auth.uid() or c.empresa_id = auth.uid();
$$;

notify pgrst, 'reload schema';
