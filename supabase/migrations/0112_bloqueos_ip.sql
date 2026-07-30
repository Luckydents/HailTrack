-- Rate limiting solo devuelve 429: quien lo supera puede seguir intentandolo
-- indefinidamente, solo que mas despacio. Esto bloquea de verdad, con duracion
-- creciente por reincidencia.
--
-- Un aviso aislado (un 429 suelto, un cuerpo truncado por la red) NO bloquea:
-- un usuario legitimo no debe ver un bloqueo jamas por un fallo de red suyo.
-- Los avisos se cuentan con la misma maquinaria del rate limit general
-- (consumir_rate_limit('abuso:'||ip, 3, 900)): hacen falta mas de 3 avisos en
-- 15 minutos para que el aviso se convierta en bloqueo real. `veces` en
-- bloqueos_ip cuenta bloqueos EFECTIVOS, no avisos, y es lo que gobierna el
-- escalado 15 min -> 1 h -> 24 h. Ese escalado decae: si el bloqueo anterior
-- ya caduco hace mas de 24 h, la reincidencia se olvida y se vuelve a
-- empezar en 15 minutos, para que una IP compartida (oficina, CGNAT) no
-- quede castigada 24 h para siempre. Desbloqueo manual disponible siempre.
create table if not exists public.bloqueos_ip (
  ip text primary key,
  motivo text not null,
  hasta timestamptz not null,
  veces int not null default 1,
  creado_en timestamptz not null default now()
);

alter table public.bloqueos_ip enable row level security;
-- Sin policy a proposito, igual que rate_limits: solo se toca por RPC.

create or replace function public.ip_bloqueada(p_ip text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.bloqueos_ip b where b.ip = p_ip and b.hasta > now());
$$;

-- Registra un AVISO de esta IP. Un aviso aislado no bloquea: solo cuando se
-- acumulan mas de 3 avisos en 15 minutos (via consumir_rate_limit, la misma
-- maquinaria del rate limit general) el aviso se convierte en un bloqueo
-- real. Devuelve NULL cuando el aviso no llega a bloquear (no se escribe
-- nada en bloqueos_ip); devuelve `hasta` cuando si bloquea.
--
-- Duracion creciente por bloqueo EFECTIVO (no por aviso): 15 min -> 1 h ->
-- 24 h. Con decaimiento: si el bloqueo anterior ya caduco hace mas de 24 h,
-- se olvida la reincidencia y se vuelve a empezar en 15 minutos.
create or replace function public.registrar_abuso(p_ip text, p_motivo text)
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  v_permitido boolean;
  v_fila public.bloqueos_ip%rowtype;
  v_veces int;
  v_dur interval;
  v_hasta timestamptz;
begin
  -- El aviso se cuenta aqui. Si todavia no se han superado 3 avisos en 15
  -- minutos, consumir_rate_limit devuelve true y no hay bloqueo que hacer.
  v_permitido := public.consumir_rate_limit('abuso:' || p_ip, 3, 900);
  if v_permitido then
    return null;
  end if;

  select * into v_fila from public.bloqueos_ip where ip = p_ip;

  if v_fila.ip is null or v_fila.hasta < now() - interval '24 hours' then
    -- Sin bloqueo previo, o el ultimo ya caduco hace mas de 24h: se olvida
    -- la reincidencia y se empieza de cero.
    v_veces := 1;
  else
    v_veces := coalesce(v_fila.veces, 0) + 1;
  end if;

  v_dur := case when v_veces >= 3 then interval '24 hours'
                when v_veces = 2 then interval '1 hour'
                else interval '15 minutes' end;
  v_hasta := now() + v_dur;

  insert into public.bloqueos_ip (ip, motivo, hasta, veces)
  values (p_ip, p_motivo, v_hasta, v_veces)
  on conflict (ip) do update
    set motivo = excluded.motivo, hasta = excluded.hasta, veces = excluded.veces;

  return v_hasta;
end;
$$;

create or replace function public.desbloquear_ip(p_ip text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.es_admin() then
    raise exception 'Solo un admin puede desbloquear una IP';
  end if;
  delete from public.bloqueos_ip where ip = p_ip;
end;
$$;

create or replace function public.listar_bloqueos_ip()
returns table (ip text, motivo text, hasta timestamptz, veces int)
language sql
stable
security definer
set search_path = public
as $$
  select b.ip, b.motivo, b.hasta, b.veces
  from public.bloqueos_ip b
  where public.es_admin()
  order by b.hasta desc;
$$;

revoke execute on function public.desbloquear_ip(text) from public, anon;
revoke execute on function public.listar_bloqueos_ip() from public, anon;
grant execute on function public.desbloquear_ip(text) to authenticated;
grant execute on function public.listar_bloqueos_ip() to authenticated;
