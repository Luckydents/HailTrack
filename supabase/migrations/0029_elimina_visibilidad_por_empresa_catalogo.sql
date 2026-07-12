-- Corrige la 0028 a fondo: "empresa" (la tabla empresas, catálogo libre por
-- técnico) es solo información — nunca debe dar visibilidad a nadie más,
-- ni siquiera a una cuenta empresa real. Solo la colaboración confirmada
-- (tabla colaboraciones) puede compartir datos entre cuentas, y hoy esa
-- colaboración no da visibilidad sobre coches/presupuestos todavía (solo
-- existe el flujo de solicitud/confirmación). Se elimina por completo el
-- mecanismo antiguo "veo lo de mi empresa vía profiles.empresa_id".

-- empresas: solo lo que uno mismo creó, o admin.
drop policy if exists "empresas_select_por_rol" on public.empresas;
create policy "empresas_select_por_rol" on public.empresas
  for select
  using (
    creado_por = auth.uid()
    or public.es_admin()
  );

-- coches
drop policy if exists "coches_select_por_rol" on public.coches;
create policy "coches_select_por_rol" on public.coches
  for select
  using (
    creado_por = auth.uid()
    or exists (select 1 from public.profiles where id = auth.uid() and rol = 'admin')
  );

-- adjuntos
drop policy if exists "adjuntos_select_por_rol" on public.adjuntos;
create policy "adjuntos_select_por_rol" on public.adjuntos
  for select
  using (
    exists (
      select 1 from public.coches c
      where c.id = adjuntos.coche_id
        and (
          c.creado_por = auth.uid()
          or exists (select 1 from public.profiles where id = auth.uid() and rol = 'admin')
        )
    )
  );

-- clientes
drop policy if exists "clientes_select_por_rol" on public.clientes;
create policy "clientes_select_por_rol" on public.clientes
  for select
  using (
    creado_por = auth.uid()
    or public.es_admin()
  );

-- presupuestos
drop policy if exists "presupuestos_select_por_rol" on public.presupuestos;
create policy "presupuestos_select_por_rol" on public.presupuestos
  for select
  using (
    exists (
      select 1 from public.coches c
      where c.id = presupuestos.coche_id
        and c.creado_por = auth.uid()
    )
    or public.es_admin()
  );

-- presupuesto_lineas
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
    or public.es_admin()
  );

-- profiles: se elimina del todo la visibilidad "mismo grupo de empresa".
drop policy if exists "profiles_select_mismo_empresa" on public.profiles;

-- Ya no se usa en ninguna política.
drop function if exists public.es_empresa();
