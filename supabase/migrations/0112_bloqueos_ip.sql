-- Rate limiting solo devuelve 429: quien lo supera puede seguir intentandolo
-- indefinidamente, solo que mas despacio. Esto bloquea de verdad, con duracion
-- creciente por reincidencia.
--
-- Los umbrales son deliberadamente altos: un usuario normal no roza el limite
-- de 10 peticiones cada 15 minutos, asi que hacen falta 3 excesos para que
-- salte. El primer bloqueo dura 15 minutos y hay desbloqueo manual.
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

-- Duracion creciente: 15 min -> 1 h -> 24 h, y de ahi no sube.
create or replace function public.registrar_abuso(p_ip text, p_motivo text)
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  v_veces int;
  v_dur interval;
  v_hasta timestamptz;
begin
  select coalesce(veces, 0) into v_veces from public.bloqueos_ip where ip = p_ip;
  v_veces := coalesce(v_veces, 0) + 1;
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
