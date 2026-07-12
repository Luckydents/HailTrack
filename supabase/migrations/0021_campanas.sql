-- Fase 1, Instrucción 1.2: tabla de campañas (antes solo texto libre en
-- coches.campana, con autocompletado). Se mantiene coches.campana como
-- texto libre (no se convierte en FK) para que borrar/renombrar una
-- campaña del catálogo nunca afecte a los coches que ya la usan —
-- requisito explícito del plan ("borrar campaña NO borra presupuestos").
--
-- Mismo patrón de RLS que empresas/clientes: catálogo privado por técnico.

create table public.campanas (
  id          uuid primary key default gen_random_uuid(),
  nombre      text not null,
  creado_por  uuid not null references auth.users(id) default auth.uid(),
  created_at  timestamptz not null default now(),
  unique (creado_por, nombre)
);

alter table public.campanas enable row level security;

create policy "campanas_select_propio" on public.campanas
  for select
  using (creado_por = auth.uid() or public.es_admin());

create policy "campanas_insert_propio" on public.campanas
  for insert
  with check (creado_por = auth.uid() or public.es_admin());

create policy "campanas_update_propio" on public.campanas
  for update
  using (creado_por = auth.uid() or public.es_admin())
  with check (creado_por = auth.uid() or public.es_admin());

create policy "campanas_delete_propio" on public.campanas
  for delete
  using (creado_por = auth.uid() or public.es_admin());

-- Backfill: las campañas ya usadas en coches existentes pasan a formar
-- parte del catálogo de quien creó cada coche, para no perder las que
-- ya se estaban usando (ej. "Bélgica 2026").
insert into public.campanas (nombre, creado_por)
select distinct campana, creado_por
from public.coches
where campana is not null and campana <> ''
on conflict (creado_por, nombre) do nothing;
