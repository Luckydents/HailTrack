-- Comisión de reparto por perfil de usuario (técnico/empresa/cliente usuario).
-- Es "mi parte" del reparto de un presupuesto (técnico/empresa/taller). Los
-- catálogos clientes/empresas ya tienen `porcentaje`, que se reutiliza como su
-- comisión; los perfiles de usuario no tenían una, se añade aquí.
alter table public.profiles add column if not exists comision_pct numeric not null default 0;
