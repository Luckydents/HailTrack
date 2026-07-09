-- Migración inicial: tablas "coches" y "adjuntos"
-- Ejecutar en el SQL Editor de Supabase (Dashboard > SQL Editor > New query > Run)

create extension if not exists "pgcrypto";

-- =========================
-- Tabla: coches
-- =========================
create table if not exists public.coches (
  id                  uuid primary key default gen_random_uuid(),
  created_at          timestamptz not null default now(),

  campana             text,
  tipo_trabajo        text not null default 'granizo'
                       check (tipo_trabajo in ('granizo', 'golpe de parking', 'colisión')),

  marca               text,
  modelo              text,
  color               text,
  matricula           text,
  bastidor            text,

  -- Datos del presupuesto: null hasta que se añada uno
  num_presupuesto     text,
  precio_desmontaje   numeric,
  precio_total        numeric,

  desmontaje_propio   boolean,
  desmontado_por      text,
  observaciones       text,

  porcentaje          numeric not null default 50,

  facturado           boolean not null default false,
  num_factura         text,
  enviado             boolean not null default false,
  pagado              boolean not null default false,

  foto_frontal_url    text,
  foto_trasera_url    text,
  foto_bastidor_url   text,
  presupuesto_url     text
);

-- Filtro por campaña (usado en la lista y en los totales)
create index if not exists coches_campana_idx on public.coches (campana);

-- =========================
-- Tabla: adjuntos
-- =========================
create table if not exists public.adjuntos (
  id            uuid primary key default gen_random_uuid(),
  coche_id      uuid not null references public.coches (id) on delete cascade,
  archivo_url   text not null,
  descripcion   text,
  created_at    timestamptz not null default now()
);

create index if not exists adjuntos_coche_id_idx on public.adjuntos (coche_id);

-- =========================
-- Seguridad (RLS)
-- App de un solo usuario: cualquier usuario autenticado (Pau) tiene acceso completo.
-- =========================
alter table public.coches enable row level security;
alter table public.adjuntos enable row level security;

create policy "coches_all_authenticated" on public.coches
  for all
  using (auth.uid() is not null)
  with check (auth.uid() is not null);

create policy "adjuntos_all_authenticated" on public.adjuntos
  for all
  using (auth.uid() is not null)
  with check (auth.uid() is not null);
