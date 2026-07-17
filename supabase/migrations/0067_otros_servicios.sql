-- Tercer tipo de trabajo "Otros servicios": servicios sueltos + horas extra +
-- desmontaje. Amplía el CHECK de tipo_trabajo y añade columnas.

alter table public.presupuestos drop constraint if exists presupuestos_tipo_trabajo_check;
alter table public.presupuestos add constraint presupuestos_tipo_trabajo_check
  check (tipo_trabajo in ('Granizo', 'Golpes y colisiones', 'Otros servicios'));
alter table public.reparaciones drop constraint if exists reparaciones_tipo_trabajo_check;
alter table public.reparaciones add constraint reparaciones_tipo_trabajo_check
  check (tipo_trabajo in ('Granizo', 'Golpes y colisiones', 'Otros servicios'));

-- Horas extra a nivel de presupuesto (el desmontaje reutiliza total_desmontaje).
alter table public.presupuestos
  add column if not exists horas_extra numeric not null default 0,
  add column if not exists precio_hora_extra numeric not null default 0;

-- Líneas de servicio (reutiliza presupuesto_lineas, como cambio de pieza).
-- subtotal_panel = servicio_cantidad × servicio_precio_unitario.
alter table public.presupuesto_lineas
  add column if not exists es_servicio boolean,
  add column if not exists servicio_titulo text,
  add column if not exists servicio_descripcion text,
  add column if not exists servicio_cantidad numeric,
  add column if not exists servicio_precio_unitario numeric;
