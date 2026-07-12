-- Fase 1, Instrucción 1.1 del plan completo: impuestos (perfil del
-- técnico) + datos fiscales estructurados para empresas y clientes.
-- profiles.datos_fiscales ya existe desde la migración 0015 (JSONB sin
-- estructura fija); aquí solo se le da forma en el código (calle, ciudad,
-- codigo_postal, provincia, pais), no hace falta tocar la columna.

alter table public.profiles add column impuestos_pct numeric not null default 0;

alter table public.empresas add column datos_fiscales jsonb;
alter table public.clientes add column datos_fiscales jsonb;
