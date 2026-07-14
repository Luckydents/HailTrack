-- Bug latente desde la 0005: esa migración capitalizó los valores permitidos de
-- tipo_trabajo ('Granizo', 'Golpe de parking', 'Colisión') y actualizó el check,
-- pero el DEFAULT de la columna se quedó en minúscula ('granizo').
--
-- Consecuencia: cualquier insert que omitiera tipo_trabajo era imposible — el
-- default metía un valor que el propio check rechazaba:
--   new row for relation "reparaciones" violates check constraint
--   "coches_tipo_trabajo_check"
--
-- No se había notado porque hasta ahora todas las inserciones pasaban el campo
-- explícitamente. Al crear una reparación desde la ficha de presupuesto (que no
-- conoce el tipo de trabajo) saltó por primera vez.

alter table public.reparaciones alter column tipo_trabajo set default 'Granizo';

-- Por si quedara alguna fila con el valor viejo en minúscula.
update public.reparaciones set tipo_trabajo = 'Granizo' where tipo_trabajo = 'granizo';
update public.reparaciones set tipo_trabajo = 'Golpe de parking' where tipo_trabajo = 'golpe de parking';
update public.reparaciones set tipo_trabajo = 'Colisión' where tipo_trabajo = 'colisión';
