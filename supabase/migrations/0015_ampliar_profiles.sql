-- Go-live paso 2/8: amplía profiles con los campos que pedía el documento
-- para la tabla "users" (datos fiscales, logo, tarifa/factores de precio),
-- y añade los roles nuevos al constraint existente. No se sustituye
-- profiles por una tabla nueva (decisión ya tomada con Pau).

alter table public.profiles add column datos_fiscales jsonb;
alter table public.profiles add column logo_url text;
alter table public.profiles add column tarifa_hora numeric not null default 80;
alter table public.profiles add column factor_aluminum numeric not null default 1.25;
alter table public.profiles add column factor_push_to_paint numeric not null default 0.85;
alter table public.profiles add column factor_pegamento numeric not null default 1.15;

alter table public.profiles drop constraint profiles_rol_check;
alter table public.profiles add constraint profiles_rol_check
  check (rol in ('tecnico', 'empresa', 'admin', 'comercial', 'perito', 'taller'));
