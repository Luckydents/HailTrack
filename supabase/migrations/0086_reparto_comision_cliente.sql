-- Reparto de comisión por cliente: la empresa asigna en cada cliente el % que se
-- lleva la empresa, el cliente y el técnico/empresa colaboradora (deben sumar
-- 100). Se añade también a empresas para que el formulario compartido (clientes
-- y empresas usan la misma tabla de campos) pueda guardar sin romper.
alter table public.clientes
  add column if not exists comision_empresa_pct numeric not null default 0,
  add column if not exists comision_cliente_pct numeric not null default 0,
  add column if not exists comision_tecnico_pct numeric not null default 0;

alter table public.empresas
  add column if not exists comision_empresa_pct numeric not null default 0,
  add column if not exists comision_cliente_pct numeric not null default 0,
  add column if not exists comision_tecnico_pct numeric not null default 0;
