-- El técnico colaborador solo puede editar la reparación si la empresa le dio el
-- permiso puede_editar_presupuestos (mismo permiso que para el presupuesto).
create or replace function public.tecnico_puede_editar_reparacion(p_reparacion_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.reparaciones r
    join public.colaboraciones c
      on c.empresa_id = r.creado_por and c.tecnico_id = auth.uid()
    where r.id = p_reparacion_id
      and (r.tecnico_colaborador_id = auth.uid() or r.segundo_tecnico_id = auth.uid())
      and c.estado = 'confirmada'
      and c.puede_editar_presupuestos
  );
$$;

-- Antes: el técnico colaborador podía editar sin condición. Ahora, solo con permiso.
drop policy if exists coches_update_propio on public.reparaciones;
create policy coches_update_propio on public.reparaciones for update
using ((creado_por = auth.uid()) or es_admin() or public.tecnico_puede_editar_reparacion(id))
with check ((creado_por = auth.uid()) or es_admin() or public.tecnico_puede_editar_reparacion(id));

-- Booleanos para la UI: ¿puede el usuario actual editar este presupuesto / esta
-- reparación? Reflejan exactamente las policies UPDATE (creador, admin, o técnico
-- con permiso). Se usan para ocultar botones y poner la ficha en solo lectura.
create or replace function public.puedo_editar_presupuesto(p_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select
    exists (
      select 1 from public.presupuestos p
      join public.vehiculos v on v.id = p.vehiculo_id
      where p.id = p_id and v.creado_por = auth.uid()
    )
    or es_admin()
    or public.tecnico_puede_editar_presupuesto(p_id);
$$;
grant execute on function public.puedo_editar_presupuesto(uuid) to authenticated;

create or replace function public.puedo_editar_reparacion(p_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select
    exists (select 1 from public.reparaciones r where r.id = p_id and r.creado_por = auth.uid())
    or es_admin()
    or public.tecnico_puede_editar_reparacion(p_id);
$$;
grant execute on function public.puedo_editar_reparacion(uuid) to authenticated;

notify pgrst, 'reload schema';
