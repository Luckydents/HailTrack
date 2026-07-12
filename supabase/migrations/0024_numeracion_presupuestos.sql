-- Fase 2.2: numeración AA-PYY-NNNNNNN (2 letras de empresa colaboradora o,
-- si no hay empresa, del nombre fiscal del técnico + año + secuencia de 7
-- dígitos, única por prefijo). Sustituye el antiguo P-YYYYMMDD-NNN.

alter table public.profiles add column nombre_fiscal text;

create or replace function public.generar_num_presupuesto()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  nombre_base text;
  prefijo     text;
  anio        text := to_char(now(), 'YY');
  contador    int;
begin
  if new.num_presupuesto is not null then
    return new;
  end if;

  select e.nombre_comercial into nombre_base
  from public.coches c
  join public.empresas e on e.id = c.empresa_id
  where c.id = new.coche_id;

  if nombre_base is null then
    select coalesce(p.nombre_fiscal, p.nombre) into nombre_base
    from public.coches c
    join public.profiles p on p.id = c.creado_por
    where c.id = new.coche_id;
  end if;

  prefijo := upper(left(regexp_replace(coalesce(nombre_base, ''), '[^a-zA-Z]', '', 'g'), 2));
  if length(prefijo) < 2 then
    prefijo := rpad(prefijo, 2, 'X');
  end if;

  select count(*) + 1 into contador
  from public.presupuestos
  where num_presupuesto like prefijo || '-P' || anio || '-%';

  new.num_presupuesto := prefijo || '-P' || anio || '-' || lpad(contador::text, 7, '0');
  return new;
end;
$$;
