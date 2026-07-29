-- Pantalla "Peritos": los peritos que ha dado de alta el usuario, con su estado.
--
-- listar_peritos_disponibles solo devuelve las colaboraciones 'confirmada'
-- porque sirve para el selector de una reparación. Aquí hace falta ver también
-- las pendientes y las rechazadas, que es justo lo que hay que gestionar.
create or replace function public.listar_mis_peritos()
returns table (
  id uuid,
  perito_usuario_id uuid,
  nombre text,
  email text,
  estado text,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select
    cp.id,
    cp.perito_usuario_id,
    coalesce(
      nullif(trim(p.nombre_fiscal), ''),
      nullif(trim(u.raw_user_meta_data->>'nombre'), ''),
      nullif(trim(p.nombre), ''),
      u.email
    ),
    u.email,
    cp.estado,
    cp.created_at
  from public.colaboraciones_perito cp
  join public.profiles p on p.id = cp.perito_usuario_id
  join auth.users u on u.id = cp.perito_usuario_id
  where cp.invitador_id = auth.uid()
  order by cp.created_at desc;
$$;

revoke execute on function public.listar_mis_peritos() from public, anon;
grant execute on function public.listar_mis_peritos() to authenticated;
