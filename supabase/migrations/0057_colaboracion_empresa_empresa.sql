-- Permitir colaboración empresa ↔ empresa. Antes una empresa solo podía invitar
-- a un TÉCNICO; ahora una empresa que también trabaja como técnico (p. ej.
-- LuckyDents) puede colaborar con otras cuentas de empresa, para poder hacerles
-- presupuestos y que esas empresas los vean.
--
-- Se conserva el nombre del parámetro (tecnico_email) para no tocar el frontend
-- que llama a la RPC; solo se relaja el rol admitido del invitado.

create or replace function public.solicitar_colaboracion(tecnico_email text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  mi_rol       text;
  invitado_uid uuid;
begin
  select rol into mi_rol from public.profiles where id = auth.uid();
  if mi_rol is distinct from 'empresa' then
    raise exception 'Solo una cuenta de empresa puede solicitar colaboración.';
  end if;

  select u.id into invitado_uid
  from auth.users u
  join public.profiles p on p.id = u.id
  where lower(u.email) = lower(tecnico_email)
    and p.rol in ('tecnico', 'empresa')
    and u.id <> auth.uid();  -- no colaborar consigo mismo

  if invitado_uid is null then
    raise exception 'No se encontró ningún técnico o empresa con ese email.';
  end if;

  insert into public.colaboraciones (tecnico_id, empresa_id)
  values (invitado_uid, auth.uid())
  on conflict (tecnico_id, empresa_id) do update set estado = 'pendiente'
  where colaboraciones.estado = 'rechazada';
end;
$$;
