-- Instrucción 1.7: sustituye hora_inicio/hora_fin (rango de fechas, poco
-- práctico para un técnico en el taller) por un único campo numérico que el
-- usuario rellena a mano.

alter table public.coches add column horas_invertidas numeric;

update public.coches
set horas_invertidas = round(extract(epoch from (hora_fin - hora_inicio)) / 3600.0, 2)
where hora_inicio is not null and hora_fin is not null;

alter table public.coches drop column hora_inicio;
alter table public.coches drop column hora_fin;
