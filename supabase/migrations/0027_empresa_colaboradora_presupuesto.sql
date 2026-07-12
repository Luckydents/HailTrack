-- Instrucciones urgentes 1+2: la "empresa" de un presupuesto ya no es el
-- catálogo libre (empresas.id) sino, opcionalmente, una empresa colaboradora
-- real (profiles.id con colaboración confirmada). Se guarda directamente en
-- presupuestos, desacoplado de coches.empresa_id (que sigue siendo el
-- catálogo de siempre, sin tocar, para reparaciones).

alter table public.presupuestos add column empresa_colaboradora_id uuid references auth.users(id);

-- Numeración: ya no depende de coches.empresa_id (catálogo). Si el
-- presupuesto tiene empresa_colaboradora_id, usa el nombre_fiscal de esa
-- cuenta; si no, el nombre_fiscal (o nombre) de quien crea el presupuesto.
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

  if new.empresa_colaboradora_id is not null then
    select coalesce(nombre_fiscal, nombre) into nombre_base
    from public.profiles
    where id = new.empresa_colaboradora_id;
  else
    select coalesce(nombre_fiscal, nombre) into nombre_base
    from public.profiles
    where id = new.creado_por;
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

-- Instrucción urgente 3: un presupuesto crea igualmente la fila en "coches"
-- (para guardar matrícula/fotos), pero ya NO cuenta como reparación activa
-- hasta que se pulse "Crear ficha de reparación" en la pantalla Presupuestos.
-- Los coches ya existentes son reparaciones reales de verdad: se marcan
-- todos como activos antes de que el default pase a ser false para los nuevos.
alter table public.coches add column es_reparacion_activa boolean not null default false;
update public.coches set es_reparacion_activa = true;
