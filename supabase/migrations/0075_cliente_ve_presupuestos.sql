-- Usuarios Cliente (fase C): el usuario Cliente ve los presupuestos a su nombre
-- (cliente_usuario_id) y puede cambiar los dos estatus, pero nada más.

-- SELECT presupuestos: añade la rama del usuario Cliente.
drop policy if exists "presupuestos_select_por_rol" on public.presupuestos;
create policy "presupuestos_select_por_rol" on public.presupuestos for select using (
  (exists (select 1 from public.vehiculos v where v.id = presupuestos.vehiculo_id and v.creado_por = auth.uid()))
  or (empresa_id = (select empresa_id from public.profiles where id = auth.uid()))
  or (empresa_colaboradora_id = auth.uid())
  or (cliente_usuario_id = auth.uid())
  or public.es_admin()
);

-- Para poder generar el PDF y ver el coche, el usuario Cliente lee lo relacionado
-- con SUS presupuestos (aditivas, se suman a las políticas existentes).
create policy "vehiculos_select_cliente" on public.vehiculos for select using (
  exists (select 1 from public.presupuestos p where p.vehiculo_id = vehiculos.id and p.cliente_usuario_id = auth.uid())
);
create policy "lineas_select_cliente" on public.presupuesto_lineas for select using (
  exists (select 1 from public.presupuestos p where p.id = presupuesto_lineas.presupuesto_id and p.cliente_usuario_id = auth.uid())
);
create policy "clientes_select_cliente" on public.clientes for select using (
  usuario_id = auth.uid()
);
-- El cliente puede leer el perfil (fiscal) del técnico que creó su presupuesto,
-- para el encabezado del PDF.
create policy "profiles_select_creador_para_cliente" on public.profiles for select using (
  exists (
    select 1 from public.presupuestos p
    join public.vehiculos v on v.id = p.vehiculo_id
    where p.cliente_usuario_id = auth.uid() and v.creado_por = profiles.id
  )
);

-- El usuario Cliente cambia solo estado y trabajo_estado de SU presupuesto.
create or replace function public.cliente_cambiar_estatus(
  p_id uuid, p_estado text, p_trabajo_estado text
)
 returns void language plpgsql security definer set search_path to 'public'
as $function$
begin
  update public.presupuestos
    set estado = coalesce(nullif(p_estado, ''), estado),
        trabajo_estado = nullif(p_trabajo_estado, '')
  where id = p_id and cliente_usuario_id = auth.uid();
end
$function$;

revoke execute on function public.cliente_cambiar_estatus(uuid, text, text) from public, anon;
grant execute on function public.cliente_cambiar_estatus(uuid, text, text) to authenticated;

notify pgrst, 'reload schema';
