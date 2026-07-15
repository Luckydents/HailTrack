-- listar_colaboraciones devuelve ahora, además del nombre "mejor" (contraparte_nombre),
-- el nombre de la cuenta (fiscal, o personal si no hay fiscal) y el nombre
-- comercial por separado, para poder mostrarlos ambos en las listas de
-- colaboradores / empresas colaboradoras.

-- Cambia el tipo de retorno (añade columnas), así que hay que soltar la función
-- antes: create or replace no permite cambiar la firma de retorno.
drop function if exists public.listar_colaboraciones();

create function public.listar_colaboraciones()
returns table (
  id                          uuid,
  estado                      text,
  created_at                  timestamptz,
  contraparte_id              uuid,
  contraparte_nombre          text,
  contraparte_nombre_cuenta   text,
  contraparte_nombre_comercial text,
  contraparte_email           text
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
    coalesce(nullif(trim(p.nombre_fiscal), ''), nullif(trim(p.nombre), '')),
    nullif(trim(p.nombre_comercial), ''),
    u.email
  from public.colaboraciones c
  join public.profiles p
    on p.id = case when c.tecnico_id = auth.uid() then c.empresa_id else c.tecnico_id end
  join auth.users u on u.id = p.id
  where c.tecnico_id = auth.uid() or c.empresa_id = auth.uid();
$$;
