-- Asignar un cliente a un técnico = el técnico puede VER/buscar los presupuestos
-- de ese cliente (los del dueño). No implica crear/editar/enviar (flags aparte).
create or replace function public.tecnico_ve_cliente(p_cliente_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select p_cliente_id is not null and exists (
    select 1 from public.cliente_colaborador cc
    where cc.colaborador_id = auth.uid() and cc.cliente_id = p_cliente_id
  );
$$;

drop policy if exists presupuestos_select_por_rol on public.presupuestos;
create policy presupuestos_select_por_rol on public.presupuestos for select using (
  (exists (select 1 from public.vehiculos v where v.id = presupuestos.vehiculo_id and v.creado_por = auth.uid()))
  or empresa_id = (select p.empresa_id from public.profiles p where p.id = auth.uid())
  or empresa_colaboradora_id = auth.uid()
  or tecnico_colaborador_id = auth.uid()
  or segundo_tecnico_id = auth.uid()
  or cliente_usuario_id = auth.uid()
  or public.tecnico_ve_cliente(cliente_id)
  or es_admin()
);

drop policy if exists presupuesto_lineas_select_por_rol on public.presupuesto_lineas;
create policy presupuesto_lineas_select_por_rol on public.presupuesto_lineas for select using (
  es_admin() or exists (
    select 1 from public.presupuestos p
    where p.id = presupuesto_lineas.presupuesto_id
      and (
        p.empresa_colaboradora_id = auth.uid()
        or p.tecnico_colaborador_id = auth.uid()
        or p.segundo_tecnico_id = auth.uid()
        or p.empresa_id = (select pr.empresa_id from public.profiles pr where pr.id = auth.uid())
        or public.tecnico_ve_cliente(p.cliente_id)
        or exists (select 1 from public.vehiculos v where v.id = p.vehiculo_id and v.creado_por = auth.uid())
      )
  )
);

-- El helper del coche incluye también los clientes asignados (para ver el coche).
create or replace function public.es_colaboradora_de_vehiculo(p_vehiculo_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.presupuestos p
    where p.vehiculo_id = p_vehiculo_id
      and (
        p.empresa_colaboradora_id = auth.uid()
        or p.tecnico_colaborador_id = auth.uid()
        or p.segundo_tecnico_id = auth.uid()
        or public.tecnico_ve_cliente(p.cliente_id)
      )
  );
$$;
