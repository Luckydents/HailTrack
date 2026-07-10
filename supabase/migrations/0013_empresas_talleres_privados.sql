-- Corrige un fallo real: empresas/talleres eran visibles y editables por
-- cualquier usuario autenticado, pero son la lista privada de contactos de
-- cada técnico (no un directorio compartido, y no son lo mismo que las
-- cuentas de usuario con rol "empresa").
--
-- Mismo patrón que coches: columna de propietario + RLS por rol.
-- - Técnico: solo ve/edita las empresas/talleres que él mismo creó.
-- - Empresa: solo ve (lectura) la empresa a la que está vinculada su perfil,
--   y los talleres que aparecen en las fichas de coche que puede ver.
-- - Admin: todo, sin restricción.

alter table public.empresas add column creado_por uuid references auth.users(id);
alter table public.talleres add column creado_por uuid references auth.users(id);

update public.empresas
set creado_por = (select id from auth.users where email = 'info@luckydents.com')
where creado_por is null;

update public.talleres
set creado_por = (select id from auth.users where email = 'info@luckydents.com')
where creado_por is null;

alter table public.empresas alter column creado_por set default auth.uid();
alter table public.empresas alter column creado_por set not null;
alter table public.talleres alter column creado_por set default auth.uid();
alter table public.talleres alter column creado_por set not null;

drop policy if exists "empresas_all_authenticated" on public.empresas;
drop policy if exists "talleres_all_authenticated" on public.talleres;

-- empresas
create policy "empresas_select_por_rol" on public.empresas
  for select
  using (
    creado_por = auth.uid()
    or id = (select empresa_id from public.profiles where id = auth.uid())
    or public.es_admin()
  );

create policy "empresas_insert_propio" on public.empresas
  for insert
  with check (creado_por = auth.uid() or public.es_admin());

create policy "empresas_update_propio" on public.empresas
  for update
  using (creado_por = auth.uid() or public.es_admin())
  with check (creado_por = auth.uid() or public.es_admin());

create policy "empresas_delete_propio" on public.empresas
  for delete
  using (creado_por = auth.uid() or public.es_admin());

-- talleres
create policy "talleres_select_por_rol" on public.talleres
  for select
  using (
    creado_por = auth.uid()
    or exists (
      select 1 from public.coches c
      where c.taller_id = talleres.id
        and c.empresa_id = (select empresa_id from public.profiles where id = auth.uid())
    )
    or public.es_admin()
  );

create policy "talleres_insert_propio" on public.talleres
  for insert
  with check (creado_por = auth.uid() or public.es_admin());

create policy "talleres_update_propio" on public.talleres
  for update
  using (creado_por = auth.uid() or public.es_admin())
  with check (creado_por = auth.uid() or public.es_admin());

create policy "talleres_delete_propio" on public.talleres
  for delete
  using (creado_por = auth.uid() or public.es_admin());
