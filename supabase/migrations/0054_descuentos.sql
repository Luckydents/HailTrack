-- Descuentos oficiales gestionables (antes compra-venta/referidos hardcodeados).
-- Catálogo privado por técnico, mismo patrón de RLS que campanas.
-- El presupuesto guarda un SNAPSHOT del % elegido (descuento_oficial_pct) para
-- que editar o borrar un descuento no altere presupuestos ya hechos.

create table public.descuentos (
  id          uuid primary key default gen_random_uuid(),
  nombre      text not null,
  porcentaje  numeric not null default 0,
  creado_por  uuid not null references auth.users(id) default auth.uid(),
  created_at  timestamptz not null default now(),
  unique (creado_por, nombre)
);

alter table public.descuentos enable row level security;

create policy "descuentos_select_propio" on public.descuentos
  for select using (creado_por = auth.uid() or public.es_admin());
create policy "descuentos_insert_propio" on public.descuentos
  for insert with check (creado_por = auth.uid() or public.es_admin());
create policy "descuentos_update_propio" on public.descuentos
  for update using (creado_por = auth.uid() or public.es_admin())
  with check (creado_por = auth.uid() or public.es_admin());
create policy "descuentos_delete_propio" on public.descuentos
  for delete using (creado_por = auth.uid() or public.es_admin());

-- Cada usuario arranca con los dos descuentos que había hardcodeados.
insert into public.descuentos (nombre, porcentaje, creado_por)
select 'Compra-venta', 20, id from public.profiles
on conflict (creado_por, nombre) do nothing;
insert into public.descuentos (nombre, porcentaje, creado_por)
select 'Referidos', 5, id from public.profiles
on conflict (creado_por, nombre) do nothing;

-- Snapshot del descuento oficial en el presupuesto.
alter table public.presupuestos
  add column if not exists descuento_oficial_id  uuid references public.descuentos(id),
  add column if not exists descuento_oficial_pct numeric not null default 0;

-- Backfill del % desde el antiguo descuento_tipo.
update public.presupuestos
set descuento_oficial_pct = case descuento_tipo
  when 'compra_venta' then 20
  when 'referidos' then 5
  else 0
end
where descuento_tipo is not null;
