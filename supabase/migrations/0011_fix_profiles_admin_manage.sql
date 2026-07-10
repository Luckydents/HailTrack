-- Corrige "profiles_admin_manage" (migración 0010): la subconsulta inline
-- que comprueba "¿soy admin?" referenciaba la propia tabla profiles dentro
-- de una política sobre profiles, evaluada como el rol autenticado (no
-- bypassa RLS). Se sustituye por una función security definer, que sí
-- bypassa RLS de forma fiable (patrón estándar para este caso).

create function public.es_admin()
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

-- Aprovechamos la función también en el trigger de protección (mismo resultado,
-- pero más simple y consistente que la subconsulta inline original).
create or replace function public.proteger_rol_profiles()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (new.rol is distinct from old.rol or new.empresa_id is distinct from old.empresa_id)
     and not public.es_admin() then
    raise exception 'Solo un admin puede cambiar el rol o la empresa de un perfil';
  end if;
  return new;
end;
$$;

-- Vincula la cuenta de prueba a TEST empresa (esto se ejecuta como owner,
-- sin pasar por RLS, así que funciona independientemente del fix de arriba).
update public.profiles
set rol = 'empresa',
    empresa_id = 'ccab6a7a-a6a3-49af-84c1-0c725c0d2a61',
    nombre = 'TEST empresa'
where id = 'b87bf32f-a69a-411e-84ac-a38357dce0be';
