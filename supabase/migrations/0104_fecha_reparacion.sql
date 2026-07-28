-- Fecha de la reparación: la fecha real del trabajo, que sustituye a created_at
-- de cara al usuario (orden de la lista y agrupación de estadísticas).
-- created_at se mantiene intacto para funciones futuras (auditoría, altas).
alter table public.reparaciones
  add column if not exists fecha_reparacion date;

-- Backfill: las fichas existentes toman el día en que se crearon.
update public.reparaciones
  set fecha_reparacion = created_at::date
  where fecha_reparacion is null;

alter table public.reparaciones
  alter column fecha_reparacion set default current_date;

alter table public.reparaciones
  alter column fecha_reparacion set not null;

-- Ordenar la lista por fecha de reparación es la consulta por defecto.
create index if not exists reparaciones_fecha_reparacion_idx
  on public.reparaciones (fecha_reparacion desc);

notify pgrst, 'reload schema';
