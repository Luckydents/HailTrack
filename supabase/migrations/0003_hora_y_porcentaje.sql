-- Punto 1: hora de inicio/fin de la reparación (opcionales)
alter table public.coches add column if not exists hora_inicio timestamptz;
alter table public.coches add column if not exists hora_fin timestamptz;

-- Punto 5: porcentaje de facturación propio de cada empresa/taller
alter table public.empresas add column if not exists porcentaje numeric not null default 50;
alter table public.talleres add column if not exists porcentaje numeric not null default 50;
