-- Corrige 0011: el trigger de protección bloqueaba también las ejecuciones
-- directas desde el SQL Editor (donde auth.uid() es NULL, al no venir de
-- una petición autenticada vía API). Ahora solo bloquea cuando SÍ hay un
-- usuario autenticado de por medio y ese usuario no es admin.
-- Repite también 0011 con "or replace" por si esa migración no llegó a
-- confirmarse entera al fallar en el último paso.

create or replace function public.es_admin()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (select 1 from public.profiles where id = auth.uid() and rol = 'admin');
$$;

drop policy if exists "profiles_admin_manage" on public.profiles;
create policy "profiles_admin_manage" on public.profiles
  for update
  using (public.es_admin())
  with check (public.es_admin());

create or replace function public.proteger_rol_profiles()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (new.rol is distinct from old.rol or new.empresa_id is distinct from old.empresa_id)
     and auth.uid() is not null
     and not public.es_admin() then
    raise exception 'Solo un admin puede cambiar el rol o la empresa de un perfil';
  end if;
  return new;
end;
$$;

update public.profiles
set rol = 'empresa',
    empresa_id = 'ccab6a7a-a6a3-49af-84c1-0c725c0d2a61',
    nombre = 'TEST empresa'
where id = 'b87bf32f-a69a-411e-84ac-a38357dce0be';
