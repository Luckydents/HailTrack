-- Catálogo de servicios sueltos (título/descripción/precio) para el tipo de
-- trabajo "Otros servicios". Catálogo privado por técnico, mismo patrón de RLS
-- que descuentos. El presupuesto guarda un SNAPSHOT del título/descripción/precio
-- en sus líneas, así que editar o borrar un servicio no altera lo ya hecho.

create table public.servicios (
  id          uuid primary key default gen_random_uuid(),
  titulo      text not null,
  descripcion text,
  precio      numeric not null default 0,
  creado_por  uuid not null references auth.users(id) default auth.uid(),
  created_at  timestamptz not null default now()
);

alter table public.servicios enable row level security;

create policy "servicios_select_propio" on public.servicios
  for select using (creado_por = auth.uid() or public.es_admin());
create policy "servicios_insert_propio" on public.servicios
  for insert with check (creado_por = auth.uid() or public.es_admin());
create policy "servicios_update_propio" on public.servicios
  for update using (creado_por = auth.uid() or public.es_admin())
  with check (creado_por = auth.uid() or public.es_admin());
create policy "servicios_delete_propio" on public.servicios
  for delete using (creado_por = auth.uid() or public.es_admin());
