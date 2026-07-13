-- Instrucción 0.1 del maestro: una empresa colaboradora confirmada,
-- seleccionada en un presupuesto concreto (presupuestos.empresa_colaboradora_id,
-- que apunta directo a auth.users, NO al catálogo "empresas"), debe poder ver
-- ESE presupuesto y los datos necesarios para revisarlo: el coche asociado,
-- sus líneas de daños y sus adjuntos/fotos laterales.
--
-- El catálogo "empresas" sigue sin dar visibilidad a nadie (eso no cambia,
-- ver 0029). Aquí la fuente de visibilidad es exclusivamente la relación
-- real presupuestos.empresa_colaboradora_id = auth.uid().
--
-- El acceso al coche por esta vía se cierra si el coche ya es una
-- reparación activa (es_reparacion_activa): la colaboración todavía no da
-- visibilidad sobre los datos de una reparación en marcha, solo sobre el
-- presupuesto en sí mismo.

drop policy if exists "presupuestos_select_por_rol" on public.presupuestos;
create policy "presupuestos_select_por_rol" on public.presupuestos
  for select
  using (
    exists (
      select 1 from public.coches c
      where c.id = presupuestos.coche_id
        and c.creado_por = auth.uid()
    )
    or empresa_colaboradora_id = auth.uid()
    or public.es_admin()
  );

drop policy if exists "presupuesto_lineas_select_por_rol" on public.presupuesto_lineas;
create policy "presupuesto_lineas_select_por_rol" on public.presupuesto_lineas
  for select
  using (
    exists (
      select 1 from public.presupuestos p
      join public.coches c on c.id = p.coche_id
      where p.id = presupuesto_lineas.presupuesto_id
        and c.creado_por = auth.uid()
    )
    or exists (
      select 1 from public.presupuestos p
      where p.id = presupuesto_lineas.presupuesto_id
        and p.empresa_colaboradora_id = auth.uid()
    )
    or public.es_admin()
  );

drop policy if exists "coches_select_por_rol" on public.coches;
create policy "coches_select_por_rol" on public.coches
  for select
  using (
    creado_por = auth.uid()
    or exists (select 1 from public.profiles where id = auth.uid() and rol = 'admin')
    or (
      not coches.es_reparacion_activa
      and exists (
        select 1 from public.presupuestos p
        where p.coche_id = coches.id
          and p.empresa_colaboradora_id = auth.uid()
      )
    )
  );

drop policy if exists "adjuntos_select_por_rol" on public.adjuntos;
create policy "adjuntos_select_por_rol" on public.adjuntos
  for select
  using (
    (
      coche_id is not null
      and exists (
        select 1 from public.coches c
        where c.id = adjuntos.coche_id
          and (
            c.creado_por = auth.uid()
            or exists (select 1 from public.profiles where id = auth.uid() and rol = 'admin')
          )
      )
    )
    or (
      presupuesto_id is not null
      and exists (
        select 1 from public.presupuestos p
        join public.coches c on c.id = p.coche_id
        where p.id = adjuntos.presupuesto_id
          and (
            c.creado_por = auth.uid()
            or p.empresa_colaboradora_id = auth.uid()
            or exists (select 1 from public.profiles where id = auth.uid() and rol = 'admin')
          )
      )
    )
  );
