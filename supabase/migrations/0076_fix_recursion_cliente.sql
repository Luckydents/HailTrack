-- FIX crítico: las políticas del usuario Cliente sobre profiles y vehiculos leían
-- presupuestos, cuya política a su vez lee profiles/vehiculos → recursión RLS
-- infinita → cargarPerfil fallaba y profile quedaba null para TODOS los usuarios.
-- Se quitan esas dos políticas recursivas y se sustituyen por funciones
-- SECURITY DEFINER (sin RLS dentro) para lo que el cliente necesita.
drop policy if exists "profiles_select_creador_para_cliente" on public.profiles;
drop policy if exists "vehiculos_select_cliente" on public.vehiculos;
-- (Se conservan, por seguras: presupuestos cliente_usuario_id, lineas_select_cliente,
--  clientes_select_cliente — son comprobaciones que no cierran ciclo.)

-- Lista reducida de presupuestos del usuario Cliente (con datos del coche).
create or replace function public.mis_presupuestos()
 returns table(
   id uuid, num_presupuesto text, estado text, trabajo_estado text,
   observaciones text, cliente_id uuid, created_at timestamptz,
   marca text, modelo text, color text, matricula text, bastidor text,
   foto_frontal_url text, foto_trasera_url text, foto_bastidor_url text
 )
 language sql stable security definer set search_path to 'public'
as $function$
  select
    p.id, p.num_presupuesto, p.estado::text, p.trabajo_estado::text,
    p.observaciones, p.cliente_id, p.created_at,
    v.marca, v.modelo, v.color, v.matricula, v.bastidor,
    v.foto_frontal_url, v.foto_trasera_url, v.foto_bastidor_url
  from public.presupuestos p
  left join public.vehiculos v on v.id = p.vehiculo_id
  where p.cliente_usuario_id = auth.uid()
  order by p.created_at desc;
$function$;

-- Perfil (fiscal) del creador de un presupuesto del cliente, para el PDF.
create or replace function public.perfil_creador_de_presupuesto(p_id uuid)
 returns setof public.profiles
 language sql stable security definer set search_path to 'public'
as $function$
  select pr.*
  from public.presupuestos p
  join public.profiles pr on pr.id = p.creado_por
  where p.id = p_id and p.cliente_usuario_id = auth.uid();
$function$;

grant execute on function public.mis_presupuestos() to authenticated;
grant execute on function public.perfil_creador_de_presupuesto(uuid) to authenticated;

notify pgrst, 'reload schema';
