-- Selector de usuario del administrador: la lista de cuentas.
--
-- Solo para rol 'admin' (es_admin()). Devuelve lo justo para elegir a alguien
-- en un desplegable; no expone nada mas de auth.users.
create or replace function public.listar_usuarios()
returns table (id uuid, nombre text, email text, rol text)
language sql
stable
security definer
set search_path = public
as $$
  select
    p.id,
    coalesce(
      nullif(trim(p.nombre_comercial), ''),
      nullif(trim(p.nombre_fiscal), ''),
      nullif(trim(p.nombre), ''),
      u.email
    ),
    u.email,
    p.rol
  from public.profiles p
  join auth.users u on u.id = p.id
  where public.es_admin()
  order by 2;
$$;

revoke execute on function public.listar_usuarios() from public, anon;
grant execute on function public.listar_usuarios() to authenticated;
