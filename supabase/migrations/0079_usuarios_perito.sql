-- Sub-proyecto 3: usuarios Perito. El perito se asigna a una reparación y solo
-- cambia su estado de peritaje. Accede a sus datos por funciones SECURITY DEFINER
-- (sin policies recursivas, lección 0076). Visibilidad cruzada de peritos con una
-- empresa colaboradora vía es_colaborador_confirmado (0077).

-- Columnas en reparaciones
alter table public.reparaciones
  add column if not exists perito_usuario_id uuid references auth.users(id);
alter table public.reparaciones
  add column if not exists estado_peritaje text not null default 'pendiente'
  check (estado_peritaje in ('pendiente','aprobado','rechazado'));

-- Enlace perito ↔ técnico/empresa que colabora con él (espejo de colaboraciones_cliente)
create table if not exists public.colaboraciones_perito (
  id                uuid primary key default gen_random_uuid(),
  invitador_id      uuid not null references auth.users(id) on delete cascade default auth.uid(),
  perito_usuario_id uuid not null references auth.users(id) on delete cascade,
  created_at        timestamptz not null default now(),
  unique (invitador_id, perito_usuario_id)
);
alter table public.colaboraciones_perito enable row level security;
create policy "colab_perito_select" on public.colaboraciones_perito
  for select using (invitador_id = auth.uid() or perito_usuario_id = auth.uid() or public.es_admin());
create policy "colab_perito_insert" on public.colaboraciones_perito
  for insert with check (invitador_id = auth.uid() or public.es_admin());
create policy "colab_perito_delete" on public.colaboraciones_perito
  for delete using (invitador_id = auth.uid() or public.es_admin());

-- Peritos disponibles para asignar: los míos, y (si hay colaboradora confirmada)
-- los de esa empresa colaboradora.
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
  where cp.invitador_id = auth.uid()
     or (p_colaboradora is not null
         and public.es_colaborador_confirmado(p_colaboradora)
         and cp.invitador_id = p_colaboradora);
$function$;

-- Reparaciones asignadas al perito (datos reducidos + coche + presupuesto).
create or replace function public.mis_reparaciones_perito()
 returns table(
   id uuid, presupuesto_id uuid, num_presupuesto text,
   estado_peritaje text, observaciones text, cliente_snapshot jsonb,
   marca text, modelo text, color text, matricula text, bastidor text,
   foto_frontal_url text, foto_trasera_url text, foto_bastidor_url text,
   created_at timestamptz
 )
 language sql stable security definer set search_path to 'public'
as $function$
  select
    r.id, r.presupuesto_id, pr.num_presupuesto,
    r.estado_peritaje, r.observaciones, r.cliente_snapshot,
    v.marca, v.modelo, v.color, v.matricula, v.bastidor,
    v.foto_frontal_url, v.foto_trasera_url, v.foto_bastidor_url,
    r.created_at
  from public.reparaciones r
  left join public.vehiculos v on v.id = r.vehiculo_id
  left join public.presupuestos pr on pr.id = r.presupuesto_id
  where r.perito_usuario_id = auth.uid()
  order by r.created_at desc;
$function$;

-- Datos para el PDF (solo si la reparación es del perito).
create or replace function public.presupuesto_de_reparacion_perito(p_reparacion uuid)
 returns setof public.presupuestos
 language sql stable security definer set search_path to 'public'
as $function$
  select pr.* from public.reparaciones r
  join public.presupuestos pr on pr.id = r.presupuesto_id
  where r.id = p_reparacion and r.perito_usuario_id = auth.uid();
$function$;

create or replace function public.lineas_de_reparacion_perito(p_reparacion uuid)
 returns setof public.presupuesto_lineas
 language sql stable security definer set search_path to 'public'
as $function$
  select l.* from public.reparaciones r
  join public.presupuesto_lineas l on l.presupuesto_id = r.presupuesto_id
  where r.id = p_reparacion and r.perito_usuario_id = auth.uid();
$function$;

create or replace function public.perfil_creador_de_reparacion_perito(p_reparacion uuid)
 returns setof public.profiles
 language sql stable security definer set search_path to 'public'
as $function$
  select pf.* from public.reparaciones r
  join public.presupuestos pr on pr.id = r.presupuesto_id
  join public.profiles pf on pf.id = pr.creado_por
  where r.id = p_reparacion and r.perito_usuario_id = auth.uid();
$function$;

-- El perito cambia SOLO su estado de peritaje, y solo en sus reparaciones.
create or replace function public.perito_cambiar_estado_peritaje(p_reparacion uuid, p_estado text)
 returns void
 language plpgsql security definer set search_path to 'public'
as $function$
begin
  if p_estado not in ('pendiente','aprobado','rechazado') then
    raise exception 'Estado de peritaje no válido';
  end if;
  update public.reparaciones
    set estado_peritaje = p_estado
    where id = p_reparacion and perito_usuario_id = auth.uid();
end;
$function$;

grant execute on function public.listar_peritos_disponibles(uuid) to authenticated;
grant execute on function public.mis_reparaciones_perito() to authenticated;
grant execute on function public.presupuesto_de_reparacion_perito(uuid) to authenticated;
grant execute on function public.lineas_de_reparacion_perito(uuid) to authenticated;
grant execute on function public.perfil_creador_de_reparacion_perito(uuid) to authenticated;
grant execute on function public.perito_cambiar_estado_peritaje(uuid, text) to authenticated;

notify pgrst, 'reload schema';
