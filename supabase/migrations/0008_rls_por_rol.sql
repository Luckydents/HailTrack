-- FASE 0 (paso 3/4): sustituye el RLS permisivo de un solo usuario por
-- políticas por rol en coches/adjuntos.
--
-- Rollback si algo falla (deja todo como estaba antes de esta migración):
--   drop policy if exists "coches_select_por_rol" on public.coches;
--   drop policy if exists "coches_insert_propio" on public.coches;
--   drop policy if exists "coches_update_propio" on public.coches;
--   drop policy if exists "coches_delete_propio" on public.coches;
--   drop policy if exists "adjuntos_select_por_rol" on public.adjuntos;
--   drop policy if exists "adjuntos_insert_propio" on public.adjuntos;
--   drop policy if exists "adjuntos_delete_propio" on public.adjuntos;
--   create policy "coches_all_authenticated" on public.coches
--     for all using (auth.uid() is not null) with check (auth.uid() is not null);
--   create policy "adjuntos_all_authenticated" on public.adjuntos
--     for all using (auth.uid() is not null) with check (auth.uid() is not null);

drop policy if exists "coches_all_authenticated" on public.coches;
drop policy if exists "adjuntos_all_authenticated" on public.adjuntos;

-- coches: técnico ve/edita solo lo suyo, empresa ve (solo lectura) lo suyo, admin todo.
create policy "coches_select_por_rol" on public.coches
  for select
  using (
    creado_por = auth.uid()
    or empresa_id = (select empresa_id from public.profiles where id = auth.uid())
    or exists (select 1 from public.profiles where id = auth.uid() and rol = 'admin')
  );

create policy "coches_insert_propio" on public.coches
  for insert
  with check (
    creado_por = auth.uid()
    or exists (select 1 from public.profiles where id = auth.uid() and rol = 'admin')
  );

create policy "coches_update_propio" on public.coches
  for update
  using (
    creado_por = auth.uid()
    or exists (select 1 from public.profiles where id = auth.uid() and rol = 'admin')
  )
  with check (
    creado_por = auth.uid()
    or exists (select 1 from public.profiles where id = auth.uid() and rol = 'admin')
  );

create policy "coches_delete_propio" on public.coches
  for delete
  using (
    creado_por = auth.uid()
    or exists (select 1 from public.profiles where id = auth.uid() and rol = 'admin')
  );

-- adjuntos: la visibilidad sigue la del coche al que pertenecen.
create policy "adjuntos_select_por_rol" on public.adjuntos
  for select
  using (
    exists (
      select 1 from public.coches c
      where c.id = adjuntos.coche_id
        and (
          c.creado_por = auth.uid()
          or c.empresa_id = (select empresa_id from public.profiles where id = auth.uid())
          or exists (select 1 from public.profiles where id = auth.uid() and rol = 'admin')
        )
    )
  );

create policy "adjuntos_insert_propio" on public.adjuntos
  for insert
  with check (
    exists (
      select 1 from public.coches c
      where c.id = adjuntos.coche_id
        and (
          c.creado_por = auth.uid()
          or exists (select 1 from public.profiles where id = auth.uid() and rol = 'admin')
        )
    )
  );

create policy "adjuntos_delete_propio" on public.adjuntos
  for delete
  using (
    exists (
      select 1 from public.coches c
      where c.id = adjuntos.coche_id
        and (
          c.creado_por = auth.uid()
          or exists (select 1 from public.profiles where id = auth.uid() and rol = 'admin')
        )
    )
  );
