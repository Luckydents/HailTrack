-- Instrucción urgente 2: ficha de presupuesto dedicada, con sus propias
-- observaciones y adjuntos (no compartidos con la reparación).

alter table public.presupuestos add column observaciones text;

-- adjuntos pasa a poder colgar de un coche (como hoy, para reparaciones) o
-- de un presupuesto (nuevo) — nunca de los dos a la vez.
alter table public.adjuntos alter column coche_id drop not null;
alter table public.adjuntos add column presupuesto_id uuid references public.presupuestos(id) on delete cascade;
alter table public.adjuntos add constraint adjuntos_coche_o_presupuesto
  check (num_nonnulls(coche_id, presupuesto_id) = 1);

create index if not exists adjuntos_presupuesto_id_idx on public.adjuntos (presupuesto_id);

drop policy if exists "adjuntos_select_por_rol" on public.adjuntos;
create policy "adjuntos_select_por_rol" on public.adjuntos
  for select
  using (
    (
      coche_id is not null
      and exists (
        select 1 from public.coches c
        where c.id = adjuntos.coche_id
          and (
            c.creado_por = auth.uid()
            or exists (select 1 from public.profiles where id = auth.uid() and rol = 'admin')
          )
      )
    )
    or (
      presupuesto_id is not null
      and exists (
        select 1 from public.presupuestos p
        join public.coches c on c.id = p.coche_id
        where p.id = adjuntos.presupuesto_id
          and (
            c.creado_por = auth.uid()
            or exists (select 1 from public.profiles where id = auth.uid() and rol = 'admin')
          )
      )
    )
  );

drop policy if exists "adjuntos_insert_propio" on public.adjuntos;
create policy "adjuntos_insert_propio" on public.adjuntos
  for insert
  with check (
    (
      coche_id is not null
      and exists (
        select 1 from public.coches c
        where c.id = adjuntos.coche_id
          and (
            c.creado_por = auth.uid()
            or exists (select 1 from public.profiles where id = auth.uid() and rol = 'admin')
          )
      )
    )
    or (
      presupuesto_id is not null
      and exists (
        select 1 from public.presupuestos p
        join public.coches c on c.id = p.coche_id
        where p.id = adjuntos.presupuesto_id
          and (
            c.creado_por = auth.uid()
            or exists (select 1 from public.profiles where id = auth.uid() and rol = 'admin')
          )
      )
    )
  );

drop policy if exists "adjuntos_delete_propio" on public.adjuntos;
create policy "adjuntos_delete_propio" on public.adjuntos
  for delete
  using (
    (
      coche_id is not null
      and exists (
        select 1 from public.coches c
        where c.id = adjuntos.coche_id
          and (
            c.creado_por = auth.uid()
            or exists (select 1 from public.profiles where id = auth.uid() and rol = 'admin')
          )
      )
    )
    or (
      presupuesto_id is not null
      and exists (
        select 1 from public.presupuestos p
        join public.coches c on c.id = p.coche_id
        where p.id = adjuntos.presupuesto_id
          and (
            c.creado_por = auth.uid()
            or exists (select 1 from public.profiles where id = auth.uid() and rol = 'admin')
          )
      )
    )
  );
