-- listar_colaboraciones devuelve los tres nombres por separado (comercial,
-- fiscal y personal del perfil) para poder componer la fila de la lista:
-- comercial en grande + guión + nombre del perfil, y el fiscal en pequeño.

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
      nullif(trim(p.nombre), '')
    ),
    nullif(trim(p.nombre_comercial), ''),
    nullif(trim(p.nombre_fiscal), ''),
    nullif(trim(p.nombre), ''),
    u.email,
    c.tecnico_id = auth.uid()
  from public.colaboraciones c
  join public.profiles p
    on p.id = case when c.tecnico_id = auth.uid() then c.empresa_id else c.tecnico_id end
  join auth.users u on u.id = p.id
  where c.tecnico_id = auth.uid() or c.empresa_id = auth.uid();
$$;
