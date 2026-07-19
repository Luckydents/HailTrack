-- Bug: al editar un presupuesto de granizo (o cualquiera) como empresa/técnico
-- colaborador, guardar rebotaba con
--   "new row violates row-level security policy for table presupuesto_lineas".
-- Causa: las políticas INSERT/UPDATE/DELETE de presupuesto_lineas solo dejaban
-- al creador del vehículo (v.creado_por = auth.uid()). El SELECT ya incluía la
-- rama de la colaboradora (p.empresa_colaboradora_id = auth.uid()), pero las de
-- escritura no, así que quien podía ver y editar el presupuesto no podía guardar
-- sus líneas.
--
-- Se alinean las tres políticas de escritura con el SELECT: puede escribir el
-- creador del vehículo O la empresa/técnico colaborador del presupuesto.

drop policy if exists "presupuesto_lineas_insert_por_rol" on public.presupuesto_lineas;
create policy "presupuesto_lineas_insert_por_rol" on public.presupuesto_lineas
  for insert
  with check (
    public.es_admin()
    or exists (
      select 1 from public.presupuestos p
      where p.id = presupuesto_lineas.presupuesto_id
        and (
          p.empresa_colaboradora_id = auth.uid()
          or exists (
            select 1 from public.vehiculos v
            where v.id = p.vehiculo_id and v.creado_por = auth.uid()
          )
        )
    )
  );

drop policy if exists "presupuesto_lineas_update_por_rol" on public.presupuesto_lineas;
create policy "presupuesto_lineas_update_por_rol" on public.presupuesto_lineas
  for update
  using (
    public.es_admin()
    or exists (
      select 1 from public.presupuestos p
      where p.id = presupuesto_lineas.presupuesto_id
        and (
          p.empresa_colaboradora_id = auth.uid()
          or exists (
            select 1 from public.vehiculos v
            where v.id = p.vehiculo_id and v.creado_por = auth.uid()
          )
        )
    )
  )
  with check (
    public.es_admin()
    or exists (
      select 1 from public.presupuestos p
      where p.id = presupuesto_lineas.presupuesto_id
        and (
          p.empresa_colaboradora_id = auth.uid()
          or exists (
            select 1 from public.vehiculos v
            where v.id = p.vehiculo_id and v.creado_por = auth.uid()
          )
        )
    )
  );

drop policy if exists "presupuesto_lineas_delete_por_rol" on public.presupuesto_lineas;
create policy "presupuesto_lineas_delete_por_rol" on public.presupuesto_lineas
  for delete
  using (
    public.es_admin()
    or exists (
      select 1 from public.presupuestos p
      where p.id = presupuesto_lineas.presupuesto_id
        and (
          p.empresa_colaboradora_id = auth.uid()
          or exists (
            select 1 from public.vehiculos v
            where v.id = p.vehiculo_id and v.creado_por = auth.uid()
          )
        )
    )
  );
