-- Numeración de presupuestos con prefijo editable de 3 letras (p. ej. PRS000001)
-- en vez de las 2 primeras letras del nombre fiscal. El prefijo se guarda en el
-- perfil y se puede cambiar; al cambiarlo se puede aplicar solo a los futuros o
-- también renumerar los existentes (RPC cambiar_prefijo_presupuestos).

alter table public.profiles add column if not exists prefijo_presupuesto text;

-- Backfill: 3 primeras letras del nombre fiscal/nombre (rellenado con X), o PRS.
update public.profiles
set prefijo_presupuesto = coalesce(
  nullif(rpad(upper(left(regexp_replace(coalesce(nombre_fiscal, nombre, ''), '[^a-zA-Z]', '', 'g'), 3)), 3, 'X'), 'XXX'),
  'PRS'
)
where prefijo_presupuesto is null;

-- Nuevo formato: <PREFIJO(3)><contador(6)>, sin año ni guiones. El prefijo es el
-- del perfil que "posee" el presupuesto (empresa colaboradora si la hay, si no el
-- creador). El contador se lleva por prefijo.
create or replace function public.generar_num_presupuesto()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  owner_id    uuid;
  v_pref      text;
  nombre_base text;
  contador    int;
begin
  if new.num_presupuesto is not null then
    return new;
  end if;

  owner_id := coalesce(new.empresa_colaboradora_id, new.creado_por);

  select prefijo_presupuesto, coalesce(nombre_fiscal, nombre)
    into v_pref, nombre_base
  from public.profiles where id = owner_id;

  if v_pref is null or length(v_pref) <> 3 then
    v_pref := upper(left(regexp_replace(coalesce(nombre_base, ''), '[^a-zA-Z]', '', 'g'), 3));
    if length(v_pref) < 3 then
      v_pref := rpad(v_pref, 3, 'X');
    end if;
  end if;
  if v_pref = '' then v_pref := 'PRS'; end if;

  select count(*) + 1 into contador
  from public.presupuestos
  where num_presupuesto like v_pref || '%'
    and num_presupuesto ~ ('^' || v_pref || '[0-9]{6}$');

  new.num_presupuesto := v_pref || lpad(contador::text, 6, '0');
  return new;
end;
$$;

-- Cambiar el prefijo del usuario. Si p_retroactivo, renumera también los
-- presupuestos existentes cuya numeración pertenece a este usuario (los que crea
-- o los que se le asignan como empresa colaboradora). Se hace en dos fases para
-- no chocar con el índice único de num_presupuesto durante la renumeración.
create or replace function public.cambiar_prefijo_presupuestos(p_prefijo text, p_retroactivo boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pref text := upper(regexp_replace(coalesce(p_prefijo, ''), '[^A-Za-z]', '', 'g'));
  v_uid  uuid := auth.uid();
begin
  if length(v_pref) <> 3 then
    raise exception 'El prefijo debe tener exactamente 3 letras';
  end if;

  update public.profiles set prefijo_presupuesto = v_pref where id = v_uid;

  if p_retroactivo then
    -- Fase 1: valor temporal único (evita choques con el índice unique).
    update public.presupuestos p
      set num_presupuesto = 'TMP-' || p.id::text
    where (p.empresa_colaboradora_id = v_uid)
       or (p.empresa_colaboradora_id is null and p.creado_por = v_uid);

    -- Fase 2: prefijo nuevo + contador por orden de creación.
    update public.presupuestos p
      set num_presupuesto = v_pref || lpad(s.rn::text, 6, '0')
    from (
      select id, row_number() over (order by created_at, id) as rn
      from public.presupuestos
      where (empresa_colaboradora_id = v_uid)
         or (empresa_colaboradora_id is null and creado_por = v_uid)
    ) s
    where s.id = p.id;
  end if;
end;
$$;

revoke all on function public.cambiar_prefijo_presupuestos(text, boolean) from public, anon;
grant execute on function public.cambiar_prefijo_presupuestos(text, boolean) to authenticated;

notify pgrst, 'reload schema';
