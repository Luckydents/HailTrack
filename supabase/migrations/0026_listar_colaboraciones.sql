-- Fase 2.5 (ajuste): la pantalla de colaboraciones necesita el email de la
-- otra parte, no solo el nombre. profiles no tiene email (vive en
-- auth.users, fuera del alcance de RLS del cliente), así que se resuelve
-- con una función security definer que ya calcula "quién es la contraparte"
-- según si quien llama es el técnico o la empresa de cada fila.
create function public.listar_colaboraciones()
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
    p.nombre,
    u.email
  from public.colaboraciones c
  join public.profiles p
    on p.id = case when c.tecnico_id = auth.uid() then c.empresa_id else c.tecnico_id end
  join auth.users u on u.id = p.id
  where c.tecnico_id = auth.uid() or c.empresa_id = auth.uid();
$$;
