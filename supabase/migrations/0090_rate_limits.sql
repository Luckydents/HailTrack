-- Rate limiting básico basado en Postgres (sin dependencias externas).
-- Una fila por clave (p. ej. "extraer:<ip>" o "invitar-cliente:<user_id>").
-- Ventana deslizante simple: cuando la ventana caduca, se reinicia el contador.
create table if not exists public.rate_limits (
  clave text primary key,
  ventana_inicio timestamptz not null default now(),
  contador integer not null default 0
);

-- Sin políticas RLS: la tabla solo es accesible vía la RPC SECURITY DEFINER.
alter table public.rate_limits enable row level security;

-- Consume una unidad del cupo. Devuelve true si se permite la petición,
-- false si se ha superado el límite dentro de la ventana.
create or replace function public.consumir_rate_limit(
  p_clave text,
  p_max integer,
  p_ventana_seg integer
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  fila public.rate_limits%rowtype;
begin
  insert into public.rate_limits (clave, ventana_inicio, contador)
    values (p_clave, now(), 0)
    on conflict (clave) do nothing;

  select * into fila from public.rate_limits where clave = p_clave for update;

  -- Ventana caducada: reiniciar.
  if fila.ventana_inicio < now() - make_interval(secs => p_ventana_seg) then
    update public.rate_limits
      set ventana_inicio = now(), contador = 1
      where clave = p_clave;
    return true;
  end if;

  -- Dentro de la ventana: comprobar el tope.
  if fila.contador >= p_max then
    return false;
  end if;

  update public.rate_limits set contador = contador + 1 where clave = p_clave;
  return true;
end;
$$;

revoke all on function public.consumir_rate_limit(text, integer, integer) from public;
grant execute on function public.consumir_rate_limit(text, integer, integer)
  to anon, authenticated, service_role;
