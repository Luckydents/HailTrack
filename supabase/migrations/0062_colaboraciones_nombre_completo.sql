-- El nombre de la persona se edita en "Mi perfil" y se guarda en los metadatos
-- de auth (raw_user_meta_data->>'nombre'), NO en profiles.nombre (que queda con
-- el valor del registro, a menudo solo el nombre de pila). Así que las
-- colaboraciones mostraban "Pau" en vez de "Pau Mestres".
--
-- Se usa el nombre de los metadatos como fuente principal, con profiles.nombre
-- de respaldo.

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
  soy_invitado                 boolean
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
    c.tecnico_id = auth.uid()
  from public.colaboraciones c
  join public.profiles p
    on p.id = case when c.tecnico_id = auth.uid() then c.empresa_id else c.tecnico_id end
  join auth.users u on u.id = p.id
  where c.tecnico_id = auth.uid() or c.empresa_id = auth.uid();
$$;
