-- Confirmación de colaboración del perito. El creador queda confirmado; las
-- empresas adicionales, pendientes hasta que el perito confirme. Visibilidad del
-- perito por funciones SECURITY DEFINER (sin recursión).

alter table public.colaboraciones_perito
  add column if not exists estado text not null default 'pendiente'
  check (estado in ('pendiente','confirmada','rechazada'));

-- Backfill: las colaboraciones ya existentes (sub-proyecto 3) eran del creador;
-- se marcan confirmadas para no romper lo ya verificado.
update public.colaboraciones_perito set estado = 'confirmada' where estado = 'pendiente';

-- Solo peritos con colaboración confirmada aparecen para asignar.
create or replace function public.listar_peritos_disponibles(p_colaboradora uuid default null)
 returns table(perito_usuario_id uuid, nombre text, email text)
 language sql stable security definer set search_path to 'public'
as $function$
  select distinct on (cp.perito_usuario_id)
    cp.perito_usuario_id,
    coalesce(
      nullif(trim(p.nombre_fiscal), ''),
      nullif(trim(u.raw_user_meta_data->>'nombre'), ''),
      nullif(trim(p.nombre), ''),
      u.email
    ),
    u.email
  from public.colaboraciones_perito cp
  join public.profiles p on p.id = cp.perito_usuario_id
  join auth.users u on u.id = cp.perito_usuario_id
  where cp.estado = 'confirmada'
    and (
      cp.invitador_id = auth.uid()
      or (p_colaboradora is not null
          and public.es_colaborador_confirmado(p_colaboradora)
          and cp.invitador_id = p_colaboradora)
    );
$function$;

-- Solicitudes de colaboración pendientes del perito (con nombre comercial del que solicita).
create or replace function public.mis_solicitudes_perito()
 returns table(colaboracion_id uuid, invitador_nombre text)
 language sql stable security definer set search_path to 'public'
as $function$
  select
    cp.id,
    coalesce(
      nullif(trim(p.nombre_comercial), ''),
      nullif(trim(p.nombre_fiscal), ''),
      nullif(trim(u.raw_user_meta_data->>'nombre'), ''),
      u.email
    )
  from public.colaboraciones_perito cp
  join public.profiles p on p.id = cp.invitador_id
  join auth.users u on u.id = cp.invitador_id
  where cp.perito_usuario_id = auth.uid() and cp.estado = 'pendiente'
  order by cp.created_at desc;
$function$;

-- Empresas/técnicos confirmados que colaboran con el perito.
create or replace function public.mis_empresas_colaboradoras_perito()
 returns table(invitador_id uuid, nombre text)
 language sql stable security definer set search_path to 'public'
as $function$
  select
    cp.invitador_id,
    coalesce(
      nullif(trim(p.nombre_comercial), ''),
      nullif(trim(p.nombre_fiscal), ''),
      nullif(trim(u.raw_user_meta_data->>'nombre'), ''),
      u.email
    )
  from public.colaboraciones_perito cp
  join public.profiles p on p.id = cp.invitador_id
  join auth.users u on u.id = cp.invitador_id
  where cp.perito_usuario_id = auth.uid() and cp.estado = 'confirmada'
  order by 2;
$function$;

-- El perito acepta/deniega una solicitud pendiente suya.
create or replace function public.perito_responder_solicitud(p_colaboracion uuid, p_aceptar boolean)
 returns void
 language plpgsql security definer set search_path to 'public'
as $function$
begin
  update public.colaboraciones_perito
    set estado = case when p_aceptar then 'confirmada' else 'rechazada' end
    where id = p_colaboracion
      and perito_usuario_id = auth.uid()
      and estado = 'pendiente';
end;
$function$;

-- Reparaciones del perito, ahora con el nombre comercial de quien la creó/asignó.
-- Se dropea antes: añade la columna empresa_nombre a la salida y create-or-replace
-- no puede cambiar el tipo de retorno de una función existente.
drop function if exists public.mis_reparaciones_perito();
create or replace function public.mis_reparaciones_perito()
 returns table(
   id uuid, presupuesto_id uuid, num_presupuesto text,
   estado_peritaje text, observaciones text, cliente_snapshot jsonb,
   empresa_nombre text,
   marca text, modelo text, color text, matricula text, bastidor text,
   foto_frontal_url text, foto_trasera_url text, foto_bastidor_url text,
   created_at timestamptz
 )
 language sql stable security definer set search_path to 'public'
as $function$
  select
    r.id, r.presupuesto_id, pr.num_presupuesto,
    r.estado_peritaje, r.observaciones, r.cliente_snapshot,
    coalesce(
      nullif(trim(cp.nombre_comercial), ''),
      nullif(trim(cp.nombre_fiscal), ''),
      nullif(trim(cu.raw_user_meta_data->>'nombre'), ''),
      cu.email
    ) as empresa_nombre,
    v.marca, v.modelo, v.color, v.matricula, v.bastidor,
    v.foto_frontal_url, v.foto_trasera_url, v.foto_bastidor_url,
    r.created_at
  from public.reparaciones r
  left join public.vehiculos v on v.id = r.vehiculo_id
  left join public.presupuestos pr on pr.id = r.presupuesto_id
  left join public.profiles cp on cp.id = r.creado_por
  left join auth.users cu on cu.id = r.creado_por
  where r.perito_usuario_id = auth.uid()
  order by r.created_at desc;
$function$;

grant execute on function public.mis_solicitudes_perito() to authenticated;
grant execute on function public.mis_empresas_colaboradoras_perito() to authenticated;
grant execute on function public.perito_responder_solicitud(uuid, boolean) to authenticated;

notify pgrst, 'reload schema';
