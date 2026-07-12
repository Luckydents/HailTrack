-- Fix de seguridad real (confirmado en vivo): la visibilidad "veo lo de mi
-- empresa" en empresas/coches/adjuntos/clientes/presupuestos/presupuesto_lineas
-- comparaba profiles.empresa_id sin comprobar que quien pregunta sea de
-- verdad una cuenta empresa. Un perfil técnico cuyo empresa_id quedara
-- relleno (dato de prueba u origen antiguo) heredaba la misma visibilidad
-- que una cuenta empresa real: veía coches/presupuestos/clientes de OTROS
-- técnicos que usaran esa misma empresa del catálogo. Confirmado con la
-- cuenta de prueba paumestres17@gmail.com (rol tecnico, profiles.empresa_id
-- apuntando a "Andanar"): veía las reparaciones/presupuestos reales de otro
-- técnico que también usa "Andanar" como empresa.
--
-- Arreglo: toda esa visibilidad ahora exige además que el propio rol de
-- quien pregunta sea 'empresa'.

create function public.es_empresa()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (select 1 from public.profiles where id = auth.uid() and rol = 'empresa');
$$;

-- empresas
drop policy if exists "empresas_select_por_rol" on public.empresas;
create policy "empresas_select_por_rol" on public.empresas
  for select
  using (
    creado_por = auth.uid()
    or (public.es_empresa() and id = public.mi_empresa_id())
    or public.es_admin()
  );

-- coches
drop policy if exists "coches_select_por_rol" on public.coches;
create policy "coches_select_por_rol" on public.coches
  for select
  using (
    creado_por = auth.uid()
    or (public.es_empresa() and empresa_id = public.mi_empresa_id())
    or exists (select 1 from public.profiles where id = auth.uid() and rol = 'admin')
  );

-- adjuntos (visibilidad sigue la del coche)
drop policy if exists "adjuntos_select_por_rol" on public.adjuntos;
create policy "adjuntos_select_por_rol" on public.adjuntos
  for select
  using (
    exists (
      select 1 from public.coches c
      where c.id = adjuntos.coche_id
        and (
          c.creado_por = auth.uid()
          or (public.es_empresa() and c.empresa_id = public.mi_empresa_id())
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
    or exists (
      select 1 from public.coches c
      where c.cliente_id = clientes.id
        and public.es_empresa()
        and c.empresa_id = public.mi_empresa_id()
    )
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
        and (
          c.creado_por = auth.uid()
          or (public.es_empresa() and c.empresa_id = public.mi_empresa_id())
        )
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
        and (
          c.creado_por = auth.uid()
          or (public.es_empresa() and c.empresa_id = public.mi_empresa_id())
        )
    )
    or public.es_admin()
  );

-- profiles: visibilidad "mismo grupo de empresa" (para que una empresa vea
-- los perfiles vinculados a ella) solo si YO soy de verdad una cuenta empresa.
drop policy if exists "profiles_select_mismo_empresa" on public.profiles;
create policy "profiles_select_mismo_empresa" on public.profiles
  for select
  using (
    public.es_empresa()
    and empresa_id is not null
    and empresa_id = public.mi_empresa_id()
  );
