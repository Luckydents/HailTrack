-- Facturas: pantalla y función nuevas. Una factura puede ser clásica (líneas
-- manuales) o generarse a partir de uno o varios presupuestos. Estado, impuestos
-- por factura, cuenta bancaria elegida.

-- Ajustes de facturación en el perfil.
alter table public.profiles
  add column if not exists factura_impuestos_pct numeric not null default 0,
  add column if not exists factura_email text,
  add column if not exists cuentas_bancarias jsonb not null default '[]'::jsonb;

create table if not exists public.facturas (
  id             uuid primary key default gen_random_uuid(),
  numero         text not null unique,
  creado_por     uuid not null default auth.uid() references auth.users(id),
  cliente_id     uuid references public.clientes(id) on delete set null,
  empresa_id     uuid references public.empresas(id) on delete set null,
  cliente_nombre text,
  estado         text not null default 'sin_enviar'
                   check (estado in ('sin_enviar', 'enviada', 'por_cobrar', 'cobrada')),
  impuestos_pct  numeric not null default 0,
  total_base     numeric not null default 0,
  total          numeric not null default 0,
  cuenta_bancaria text,
  notas          text,
  fecha          date not null default current_date,
  created_at     timestamptz not null default now()
);

create table if not exists public.factura_lineas (
  id               uuid primary key default gen_random_uuid(),
  factura_id       uuid not null references public.facturas(id) on delete cascade,
  concepto         text not null,
  cantidad         numeric not null default 1,
  precio_unitario  numeric not null default 0,
  subtotal         numeric not null default 0
);

create table if not exists public.factura_presupuestos (
  factura_id     uuid not null references public.facturas(id) on delete cascade,
  presupuesto_id uuid not null references public.presupuestos(id) on delete cascade,
  primary key (factura_id, presupuesto_id)
);

-- Numeración por creador: FAC + 6 dígitos.
create or replace function public.generar_num_factura()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  contador int;
begin
  if new.numero is not null and new.numero <> '' then
    return new;
  end if;
  select count(*) + 1 into contador
  from public.facturas
  where creado_por = new.creado_por;
  new.numero := 'FAC' || lpad(contador::text, 6, '0');
  return new;
end;
$$;

drop trigger if exists trg_generar_num_factura on public.facturas;
create trigger trg_generar_num_factura
  before insert on public.facturas
  for each row execute function public.generar_num_factura();

alter table public.facturas enable row level security;
alter table public.factura_lineas enable row level security;
alter table public.factura_presupuestos enable row level security;

drop policy if exists facturas_all_propio on public.facturas;
create policy facturas_all_propio on public.facturas
  for all using (creado_por = auth.uid() or public.es_admin())
  with check (creado_por = auth.uid() or public.es_admin());

drop policy if exists factura_lineas_all_propio on public.factura_lineas;
create policy factura_lineas_all_propio on public.factura_lineas
  for all using (
    exists (select 1 from public.facturas f where f.id = factura_lineas.factura_id
      and (f.creado_por = auth.uid() or public.es_admin()))
  )
  with check (
    exists (select 1 from public.facturas f where f.id = factura_lineas.factura_id
      and (f.creado_por = auth.uid() or public.es_admin()))
  );

drop policy if exists factura_presupuestos_all_propio on public.factura_presupuestos;
create policy factura_presupuestos_all_propio on public.factura_presupuestos
  for all using (
    exists (select 1 from public.facturas f where f.id = factura_presupuestos.factura_id
      and (f.creado_por = auth.uid() or public.es_admin()))
  )
  with check (
    exists (select 1 from public.facturas f where f.id = factura_presupuestos.factura_id
      and (f.creado_por = auth.uid() or public.es_admin()))
  );

notify pgrst, 'reload schema';
