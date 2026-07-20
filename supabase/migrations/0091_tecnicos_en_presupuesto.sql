-- Los técnicos colaboradores se asignan en el PRESUPUESTO (no en la reparación).
-- Asignar un técnico le da acceso de lectura al presupuesto (y a su coche y
-- líneas). El segundo técnico puede además hacer de desmontador en esa reparación.
alter table public.presupuestos
  add column if not exists tecnico_colaborador_id uuid references auth.users(id),
  add column if not exists segundo_tecnico_id uuid references auth.users(id),
  add column if not exists segundo_tecnico_desmontador boolean not null default false;

-- Reparación: el segundo técnico pasa a un simple flag "desmontador".
-- Se sustituye el modo/porcentaje anterior (0089), sin uso en datos reales.
alter table public.reparaciones
  add column if not exists segundo_tecnico_desmontador boolean not null default false;
alter table public.reparaciones drop column if exists modo_dos_tecnicos;
alter table public.reparaciones drop column if exists desmontador_desmontaje_pct;

-- Acceso de los técnicos asignados a leer el presupuesto.
drop policy if exists presupuestos_select_por_rol on public.presupuestos;
create policy presupuestos_select_por_rol on public.presupuestos for select using (
  (exists (
    select 1 from public.vehiculos v
    where v.id = presupuestos.vehiculo_id and v.creado_por = auth.uid()
  ))
  or empresa_id = (select p.empresa_id from public.profiles p where p.id = auth.uid())
  or empresa_colaboradora_id = auth.uid()
  or tecnico_colaborador_id = auth.uid()
  or segundo_tecnico_id = auth.uid()
  or cliente_usuario_id = auth.uid()
  or es_admin()
);

-- Acceso de los técnicos asignados a leer las líneas del presupuesto.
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
        or exists (
          select 1 from public.vehiculos v
          where v.id = p.vehiculo_id and v.creado_por = auth.uid()
        )
      )
  )
);

-- El helper de acceso al coche incluye ahora a los técnicos asignados a
-- cualquier presupuesto de ese vehículo (además de la empresa colaboradora).
create or replace function public.es_colaboradora_de_vehiculo(p_vehiculo_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.presupuestos p
    where p.vehiculo_id = p_vehiculo_id
      and (
        p.empresa_colaboradora_id = auth.uid()
        or p.tecnico_colaborador_id = auth.uid()
        or p.segundo_tecnico_id = auth.uid()
      )
  );
$$;
