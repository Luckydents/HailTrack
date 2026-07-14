-- Se me quedaron fuera de la 0043: las políticas de "presupuesto_lineas" seguían
-- llegando al dueño a través de presupuestos.coche_id, que en los presupuestos
-- nuevos ya viene nulo. Resultado: crear un presupuesto guardaba la cabecera y
-- rebotaba las líneas con "new row violates row-level security policy".
--
-- Ahora el dueño se busca por el vehículo, igual que en el resto.
--
-- Se añade además la rama de la colaboradora en el SELECT: si se le comparte un
-- presupuesto, tiene que poder ver su desglose, no solo el total. La 0033 ya lo
-- arregló para presupuestos, pero las líneas se quedaron sin esa rama.

drop policy if exists "presupuesto_lineas_select_por_rol" on public.presupuesto_lineas;
create policy "presupuesto_lineas_select_por_rol" on public.presupuesto_lineas
  for select
  using (
    public.es_admin()
    or exists (
      select 1 from public.presupuestos p
      where p.id = presupuesto_lineas.presupuesto_id
        and (
          p.empresa_colaboradora_id = auth.uid()
          or p.empresa_id = (select empresa_id from public.profiles where id = auth.uid())
          or exists (
            select 1 from public.vehiculos v
            where v.id = p.vehiculo_id and v.creado_por = auth.uid()
          )
        )
    )
  );

drop policy if exists "presupuesto_lineas_insert_por_rol" on public.presupuesto_lineas;
create policy "presupuesto_lineas_insert_por_rol" on public.presupuesto_lineas
  for insert
  with check (
    public.es_admin()
    or exists (
      select 1 from public.presupuestos p
      join public.vehiculos v on v.id = p.vehiculo_id
      where p.id = presupuesto_lineas.presupuesto_id
        and v.creado_por = auth.uid()
    )
  );

drop policy if exists "presupuesto_lineas_update_por_rol" on public.presupuesto_lineas;
create policy "presupuesto_lineas_update_por_rol" on public.presupuesto_lineas
  for update
  using (
    public.es_admin()
    or exists (
      select 1 from public.presupuestos p
      join public.vehiculos v on v.id = p.vehiculo_id
      where p.id = presupuesto_lineas.presupuesto_id
        and v.creado_por = auth.uid()
    )
  )
  with check (
    public.es_admin()
    or exists (
      select 1 from public.presupuestos p
      join public.vehiculos v on v.id = p.vehiculo_id
      where p.id = presupuesto_lineas.presupuesto_id
        and v.creado_por = auth.uid()
    )
  );

drop policy if exists "presupuesto_lineas_delete_por_rol" on public.presupuesto_lineas;
create policy "presupuesto_lineas_delete_por_rol" on public.presupuesto_lineas
  for delete
  using (
    public.es_admin()
    or exists (
      select 1 from public.presupuestos p
      join public.vehiculos v on v.id = p.vehiculo_id
      where p.id = presupuesto_lineas.presupuesto_id
        and v.creado_por = auth.uid()
    )
  );
