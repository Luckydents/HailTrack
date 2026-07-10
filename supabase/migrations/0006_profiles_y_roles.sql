-- FASE 0 (paso 1/4): tabla de perfiles con rol de cada usuario autenticado.
-- 'tecnico' es el valor por defecto seguro: un usuario nuevo (registro público)
-- solo verá sus propias fichas futuras, nunca las de otra empresa/técnico.

create table public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  rol         text not null default 'tecnico' check (rol in ('tecnico', 'empresa', 'admin')),
  nombre      text,
  empresa_id  uuid references public.empresas(id),
  created_at  timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- Cada usuario puede leer y editar su propio perfil (nombre); el rol solo se
-- cambia manualmente por SQL, no hay UI para auto-ascenderse a admin/empresa.
create policy "profiles_select_own" on public.profiles
  for select
  using (id = auth.uid());

create policy "profiles_update_own" on public.profiles
  for update
  using (id = auth.uid())
  with check (id = auth.uid());

-- Auto-crea el perfil cuando se registra un usuario nuevo en Supabase Auth.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id) values (new.id);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Backfill: Pau ya existe como usuario de Auth (creado antes de esta migración,
-- así que el trigger de arriba no le aplicó). Se le da rol admin.
insert into public.profiles (id, rol, nombre)
select id, 'admin', 'Pau'
from auth.users
where email = 'info@luckydents.com'
on conflict (id) do update set rol = 'admin';
