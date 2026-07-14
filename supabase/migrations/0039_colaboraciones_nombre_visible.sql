-- listar_colaboraciones devolvía profiles.nombre como contraparte_nombre, pero
-- una cuenta de empresa se identifica con nombre_comercial / nombre_fiscal:
-- "nombre" es el de la persona y suele estar vacío. Como el frontend cae al
-- email cuando contraparte_nombre viene nulo, las colaboradoras aparecían en
-- los selectores por su correo en vez de por su nombre.
--
-- Se devuelve el mejor nombre disponible: comercial, si no fiscal, si no el
-- personal. Si no hay ninguno, viene nulo y el frontend cae al email.
--
-- A propósito NO se mira mostrar_nombre_comercial: esa casilla decide qué
-- nombre ve un cliente en un presupuesto, y no tiene por qué mandar en un
-- listado interno. Una empresa con nombre comercial y la casilla desactivada
-- debe aparecer igualmente por su nombre comercial aquí.
create or replace function public.listar_colaboraciones()
returns table (
  id                uuid,
  estado            text,
  created_at        timestamptz,
  contraparte_id    uuid,
  contraparte_nombre text,
  contraparte_email text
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
    u.email
  from public.colaboraciones c
  join public.profiles p
    on p.id = case when c.tecnico_id = auth.uid() then c.empresa_id else c.tecnico_id end
  join auth.users u on u.id = p.id
  where c.tecnico_id = auth.uid() or c.empresa_id = auth.uid();
$$;
