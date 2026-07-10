-- Corrige un fallo de FASE 0: la política "profiles_update_own" permitía a
-- cualquier usuario cambiar su propio rol o empresa_id (auto-ascenderse a
-- admin). Verificado en vivo que era explotable antes de este fix.
--
-- 1) Un trigger bloquea cambios de rol/empresa_id salvo que quien los haga
--    sea admin.
-- 2) Se añade una política para que un admin pueda gestionar el perfil de
--    cualquier usuario (asignar rol/empresa) sin necesitar SQL directo cada vez.

create function public.proteger_rol_profiles()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (new.rol is distinct from old.rol or new.empresa_id is distinct from old.empresa_id)
     and not exists (select 1 from public.profiles where id = auth.uid() and rol = 'admin') then
    raise exception 'Solo un admin puede cambiar el rol o la empresa de un perfil';
  end if;
  return new;
end;
$$;

create trigger trg_proteger_rol_profiles
  before update on public.profiles
  for each row execute function public.proteger_rol_profiles();

create policy "profiles_admin_manage" on public.profiles
  for update
  using (exists (select 1 from public.profiles where id = auth.uid() and rol = 'admin'))
  with check (exists (select 1 from public.profiles where id = auth.uid() and rol = 'admin'));
