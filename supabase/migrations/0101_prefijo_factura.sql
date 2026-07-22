-- Prefijo editable de facturas (3 letras), igual que el de presupuestos (0084).
-- Antes el número era siempre FAC + 6 dígitos; ahora el prefijo se guarda en el
-- perfil y se puede cambiar, aplicándolo solo a las futuras o renumerando las
-- existentes (RPC cambiar_prefijo_facturas).

alter table public.profiles add column if not exists prefijo_factura text;

-- Backfill: todo lo emitido hasta ahora usa FAC, así que ese es el prefijo de
-- partida. Sin esto, el primer número tras la migración chocaría con los ya
-- existentes o rompería la continuidad de la numeración.
update public.profiles set prefijo_factura = 'FAC' where prefijo_factura is null;

-- El contador se lleva POR PREFIJO (no por creador a secas): así cambiar de
-- prefijo empieza una serie nueva en 000001 en vez de continuar la anterior,
-- que es lo que se espera de un cambio de serie de facturación.
create or replace function public.generar_num_factura()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pref   text;
  contador int;
begin
  if new.numero is not null and new.numero <> '' then
    return new;
  end if;

  select prefijo_factura into v_pref from public.profiles where id = new.creado_por;

  v_pref := upper(regexp_replace(coalesce(v_pref, ''), '[^A-Za-z]', '', 'g'));
  if length(v_pref) <> 3 then v_pref := 'FAC'; end if;

  select count(*) + 1 into contador
  from public.facturas
  where creado_por = new.creado_por
    and numero ~ ('^' || v_pref || '[0-9]{6}$');

  new.numero := v_pref || lpad(contador::text, 6, '0');
  return new;
end;
$$;

-- Cambiar el prefijo del usuario. Si p_retroactivo, renumera también sus
-- facturas existentes. Dos fases para no chocar con el índice único de
-- facturas.numero durante la renumeración.
create or replace function public.cambiar_prefijo_facturas(p_prefijo text, p_retroactivo boolean)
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

  update public.profiles set prefijo_factura = v_pref where id = v_uid;

  if p_retroactivo then
    -- Fase 1: valor temporal único (evita choques con el índice unique).
    update public.facturas set numero = 'TMP-' || id::text where creado_por = v_uid;

    -- Fase 2: prefijo nuevo + contador por orden de creación.
    update public.facturas f
      set numero = v_pref || lpad(s.rn::text, 6, '0')
    from (
      select id, row_number() over (order by created_at, id) as rn
      from public.facturas
      where creado_por = v_uid
    ) s
    where s.id = f.id;
  end if;
end;
$$;

revoke all on function public.cambiar_prefijo_facturas(text, boolean) from public, anon;
grant execute on function public.cambiar_prefijo_facturas(text, boolean) to authenticated;

notify pgrst, 'reload schema';
