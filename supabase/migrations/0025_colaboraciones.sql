-- Fase 2.5: colaboración entre una cuenta empresa y un técnico.
-- La empresa solicita por email; el técnico confirma. Solo entonces cada
-- uno ve al otro en su pantalla correspondiente (Colaboradores / Empresas
-- colaboradoras). No cambia el catálogo "empresas" existente (texto libre
-- por técnico) ni el desplegable de presupuestos: eso queda para una
-- decisión aparte una vez esté rodado este flujo de solicitud/confirmación.

create table public.colaboraciones (
  id          uuid primary key default gen_random_uuid(),
  tecnico_id  uuid not null references auth.users(id) on delete cascade,
  empresa_id  uuid not null references auth.users(id) on delete cascade,
  estado      text not null default 'pendiente' check (estado in ('pendiente', 'confirmada', 'rechazada')),
  created_at  timestamptz not null default now(),
  unique (tecnico_id, empresa_id)
);

alter table public.colaboraciones enable row level security;

create policy "colaboraciones_select_propio" on public.colaboraciones
  for select
  using (tecnico_id = auth.uid() or empresa_id = auth.uid() or public.es_admin());

create policy "colaboraciones_update_tecnico" on public.colaboraciones
  for update
  using (tecnico_id = auth.uid() or public.es_admin())
  with check (tecnico_id = auth.uid() or public.es_admin());

create policy "colaboraciones_delete_propio" on public.colaboraciones
  for delete
  using (tecnico_id = auth.uid() or empresa_id = auth.uid() or public.es_admin());

-- Para poder mostrar el nombre de la otra parte (técnico ve nombre de la
-- empresa solicitante, empresa ve nombre del técnico), sin esto las políticas
-- de profiles existentes (propio/misma empresa/admin) lo bloquearían.
create policy "profiles_select_colaboracion" on public.profiles
  for select
  using (
    exists (
      select 1 from public.colaboraciones c
      where (c.tecnico_id = auth.uid() and c.empresa_id = profiles.id)
         or (c.empresa_id = auth.uid() and c.tecnico_id = profiles.id)
    )
  );

-- La empresa no tiene permiso para leer auth.users ni profiles de otros
-- usuarios (RLS se lo impide, con razón), así que la búsqueda del técnico
-- por email y el insert de la solicitud van en una función security
-- definer, mismo patrón que public.es_admin() / generar_num_presupuesto().
create function public.solicitar_colaboracion(tecnico_email text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  mi_rol      text;
  tecnico_uid uuid;
begin
  select rol into mi_rol from public.profiles where id = auth.uid();
  if mi_rol is distinct from 'empresa' then
    raise exception 'Solo una cuenta de empresa puede solicitar colaboración.';
  end if;

  select u.id into tecnico_uid
  from auth.users u
  join public.profiles p on p.id = u.id
  where lower(u.email) = lower(tecnico_email) and p.rol = 'tecnico';

  if tecnico_uid is null then
    raise exception 'No se encontró ningún técnico con ese email.';
  end if;

  insert into public.colaboraciones (tecnico_id, empresa_id)
  values (tecnico_uid, auth.uid())
  on conflict (tecnico_id, empresa_id) do update set estado = 'pendiente'
  where colaboraciones.estado = 'rechazada';
end;
$$;
