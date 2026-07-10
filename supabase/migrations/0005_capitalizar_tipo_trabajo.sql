-- Capitaliza los valores de tipo_trabajo (antes en minúsculas)
update public.coches set tipo_trabajo = 'Granizo' where tipo_trabajo = 'granizo';
update public.coches set tipo_trabajo = 'Golpe de parking' where tipo_trabajo = 'golpe de parking';
update public.coches set tipo_trabajo = 'Colisión' where tipo_trabajo = 'colisión';

alter table public.coches drop constraint if exists coches_tipo_trabajo_check;
alter table public.coches add constraint coches_tipo_trabajo_check
  check (tipo_trabajo in ('Granizo', 'Golpe de parking', 'Colisión'));
alter table public.coches alter column tipo_trabajo set default 'Granizo';
