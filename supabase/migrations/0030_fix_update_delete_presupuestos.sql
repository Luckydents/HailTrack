-- Se me pasó en la 0029: presupuestos_update_por_rol/delete_por_rol y
-- presupuesto_lineas_update_por_rol/delete_por_rol seguían con el mismo
-- fallo que las de SELECT (compartir vía profiles.empresa_id sin que
-- "empresa" signifique nada especial). Esto era más grave que un problema
-- de lectura: permitía editar o borrar presupuestos de otro técnico.

drop policy if exists "presupuestos_update_por_rol" on public.presupuestos;
create policy "presupuestos_update_por_rol" on public.presupuestos
  for update
  using (
    exists (
      select 1 from public.coches c
      where c.id = presupuestos.coche_id
        and c.creado_por = auth.uid()
    )
    or public.es_admin()
  )
  with check (
    exists (
      select 1 from public.coches c
      where c.id = presupuestos.coche_id
        and c.creado_por = auth.uid()
    )
    or public.es_admin()
  );

drop policy if exists "presupuestos_delete_por_rol" on public.presupuestos;
create policy "presupuestos_delete_por_rol" on public.presupuestos
  for delete
  using (
    exists (
      select 1 from public.coches c
      where c.id = presupuestos.coche_id
        and c.creado_por = auth.uid()
    )
    or public.es_admin()
  );

drop policy if exists "presupuesto_lineas_update_por_rol" on public.presupuesto_lineas;
create policy "presupuesto_lineas_update_por_rol" on public.presupuesto_lineas
  for update
  using (
    exists (
      select 1 from public.presupuestos p
      join public.coches c on c.id = p.coche_id
      where p.id = presupuesto_lineas.presupuesto_id
        and c.creado_por = auth.uid()
    )
    or public.es_admin()
  )
  with check (
    exists (
      select 1 from public.presupuestos p
      join public.coches c on c.id = p.coche_id
      where p.id = presupuesto_lineas.presupuesto_id
        and c.creado_por = auth.uid()
    )
    or public.es_admin()
  );

drop policy if exists "presupuesto_lineas_delete_por_rol" on public.presupuesto_lineas;
create policy "presupuesto_lineas_delete_por_rol" on public.presupuesto_lineas
  for delete
  using (
    exists (
      select 1 from public.presupuestos p
      join public.coches c on c.id = p.coche_id
      where p.id = presupuesto_lineas.presupuesto_id
        and c.creado_por = auth.uid()
    )
    or public.es_admin()
  );

-- Comprobación: no debe quedar ninguna mención a profiles.empresa_id en
-- ninguna política salvo profiles_select_own/profiles_update_own (que no
-- la usan) — es decir, cero filas con "empresa_id" en el texto.
select tablename, policyname, cmd, qual
from pg_policies
where tablename in ('empresas', 'coches', 'clientes', 'presupuestos', 'presupuesto_lineas', 'profiles')
  and qual ilike '%empresa_id%'
order by tablename, cmd, policyname;
