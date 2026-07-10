-- FASE 0 (paso 2/4): registra quién creó cada ficha de coche.
-- Necesario antes de poder filtrar por RLS en el paso 3.

alter table public.coches add column creado_por uuid references auth.users(id);

-- Backfill: hoy solo hay fichas reales creadas por Pau.
update public.coches
set creado_por = (select id from auth.users where email = 'info@luckydents.com')
where creado_por is null;

alter table public.coches alter column creado_por set default auth.uid();
alter table public.coches alter column creado_por set not null;
