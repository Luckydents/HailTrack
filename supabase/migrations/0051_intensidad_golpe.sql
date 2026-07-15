-- La "intensidad" del golpe reemplaza al booleano clavado e integra la
-- dificultad extraordinaria en un solo extra: leve/normal (+0%), clavado (+15%),
-- dificultad extraordinaria (+20%). Fuente: documento "Extras técnicos.docx".

alter table public.presupuesto_lineas
  add column if not exists intensidad text;  -- 'leve'|'normal'|'clavado'|'dificultad_extraordinaria'|null

-- Rellenar desde los datos actuales de las líneas de golpes (nivel not null):
-- dificultad extraordinaria manda; si no, clavado; si no, normal.
update public.presupuesto_lineas
set intensidad = 'dificultad_extraordinaria'
where extra_dificultad_extraordinaria is true;

update public.presupuesto_lineas
set intensidad = case when clavado then 'clavado' else 'normal' end
where nivel is not null and intensidad is null;

-- La dificultad extraordinaria ya vive dentro de la intensidad.
alter table public.presupuesto_lineas
  drop column if exists extra_dificultad_extraordinaria;
