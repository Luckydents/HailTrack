-- Go-live paso 4/8: presupuestos + sus líneas por panel.
-- Sin columnas tecnico_id/empresa_id redundantes en la cabecera: se obtienen
-- vía coches.creado_por/coches.empresa_id, igual que en el resto de la app.

create table public.presupuestos (
  id                uuid primary key default gen_random_uuid(),
  coche_id          uuid not null references public.coches(id) on delete cascade,
  num_presupuesto   text not null unique,
  estado            text not null default 'esperando_aprobacion'
                     check (estado in ('esperando_aprobacion', 'aprobado', 'denegado')),
  trabajo_estado    text check (trabajo_estado in ('en_reparacion', 'reparado', 'entregado')),
  esperando_piezas  boolean not null default false,
  esperando_pintura boolean not null default false,
  tarifa_hora       numeric not null,
  total_horas       numeric not null default 0,
  total_desmontaje  numeric not null default 0,
  total_presupuesto numeric not null default 0,
  total_facturar    numeric not null default 0,
  creado_por        uuid not null references auth.users(id) default auth.uid(),
  created_at        timestamptz not null default now()
);

create table public.presupuesto_lineas (
  id                    uuid primary key default gen_random_uuid(),
  presupuesto_id        uuid not null references public.presupuestos(id) on delete cascade,
  panel                 text not null,
  golpes_s              int not null default 0,
  golpes_m              int not null default 0,
  golpes_l              int not null default 0,
  golpes_xl             int not null default 0,
  factor_aluminum       boolean not null default false,
  factor_push_to_paint  boolean not null default false,
  factor_pegamento      boolean not null default false,
  subtotal_panel        numeric not null default 0
);

-- Numeración automática P-YYYYMMDD-NNN. Cuenta simple, no atómica entre
-- transacciones concurrentes (aceptable: bajo volumen, y el UNIQUE de
-- num_presupuesto evita que una colisión pase desapercibida).
create function public.generar_num_presupuesto()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  hoy text := to_char(now(), 'YYYYMMDD');
  contador int;
begin
  if new.num_presupuesto is not null then
    return new;
  end if;
  select count(*) + 1 into contador
  from public.presupuestos
  where num_presupuesto like 'P-' || hoy || '-%';
  new.num_presupuesto := 'P-' || hoy || '-' || lpad(contador::text, 3, '0');
  return new;
end;
$$;

create trigger trg_generar_num_presupuesto
  before insert on public.presupuestos
  for each row execute function public.generar_num_presupuesto();

alter table public.presupuestos enable row level security;
alter table public.presupuesto_lineas enable row level security;

create policy "presupuestos_select_por_rol" on public.presupuestos
  for select
  using (
    exists (
      select 1 from public.coches c
      where c.id = presupuestos.coche_id
        and (
          c.creado_por = auth.uid()
          or c.empresa_id = (select empresa_id from public.profiles where id = auth.uid())
        )
    )
    or public.es_admin()
  );

create policy "presupuestos_insert_por_rol" on public.presupuestos
  for insert
  with check (
    exists (
      select 1 from public.coches c
      where c.id = presupuestos.coche_id
        and (
          c.creado_por = auth.uid()
          or c.empresa_id = (select empresa_id from public.profiles where id = auth.uid())
        )
    )
    or public.es_admin()
  );

create policy "presupuestos_update_por_rol" on public.presupuestos
  for update
  using (
    exists (
      select 1 from public.coches c
      where c.id = presupuestos.coche_id
        and (
          c.creado_por = auth.uid()
          or c.empresa_id = (select empresa_id from public.profiles where id = auth.uid())
        )
    )
    or public.es_admin()
  )
  with check (
    exists (
      select 1 from public.coches c
      where c.id = presupuestos.coche_id
        and (
          c.creado_por = auth.uid()
          or c.empresa_id = (select empresa_id from public.profiles where id = auth.uid())
        )
    )
    or public.es_admin()
  );

create policy "presupuestos_delete_por_rol" on public.presupuestos
  for delete
  using (
    exists (
      select 1 from public.coches c
      where c.id = presupuestos.coche_id
        and (
          c.creado_por = auth.uid()
          or c.empresa_id = (select empresa_id from public.profiles where id = auth.uid())
        )
    )
    or public.es_admin()
  );

create policy "presupuesto_lineas_select_por_rol" on public.presupuesto_lineas
  for select
  using (
    exists (
      select 1 from public.presupuestos p
      join public.coches c on c.id = p.coche_id
      where p.id = presupuesto_lineas.presupuesto_id
        and (
          c.creado_por = auth.uid()
          or c.empresa_id = (select empresa_id from public.profiles where id = auth.uid())
        )
    )
    or public.es_admin()
  );

create policy "presupuesto_lineas_insert_por_rol" on public.presupuesto_lineas
  for insert
  with check (
    exists (
      select 1 from public.presupuestos p
      join public.coches c on c.id = p.coche_id
      where p.id = presupuesto_lineas.presupuesto_id
        and (
          c.creado_por = auth.uid()
          or c.empresa_id = (select empresa_id from public.profiles where id = auth.uid())
        )
    )
    or public.es_admin()
  );

create policy "presupuesto_lineas_update_por_rol" on public.presupuesto_lineas
  for update
  using (
    exists (
      select 1 from public.presupuestos p
      join public.coches c on c.id = p.coche_id
      where p.id = presupuesto_lineas.presupuesto_id
        and (
          c.creado_por = auth.uid()
          or c.empresa_id = (select empresa_id from public.profiles where id = auth.uid())
        )
    )
    or public.es_admin()
  )
  with check (
    exists (
      select 1 from public.presupuestos p
      join public.coches c on c.id = p.coche_id
      where p.id = presupuesto_lineas.presupuesto_id
        and (
          c.creado_por = auth.uid()
          or c.empresa_id = (select empresa_id from public.profiles where id = auth.uid())
        )
    )
    or public.es_admin()
  );

create policy "presupuesto_lineas_delete_por_rol" on public.presupuesto_lineas
  for delete
  using (
    exists (
      select 1 from public.presupuestos p
      join public.coches c on c.id = p.coche_id
      where p.id = presupuesto_lineas.presupuesto_id
        and (
          c.creado_por = auth.uid()
          or c.empresa_id = (select empresa_id from public.profiles where id = auth.uid())
        )
    )
    or public.es_admin()
  );
