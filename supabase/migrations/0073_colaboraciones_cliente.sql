-- Colaboración cliente↔usuario (fase B). Añadido directo (sin aceptación): un
-- técnico/empresa invita a un usuario Cliente y este pasa a ver los presupuestos
-- a su nombre. La creación de cuentas/emails la hace la Edge Function
-- invitar-cliente (service-role); aquí solo el enlace y su listado.
create table if not exists public.colaboraciones_cliente (
  id                 uuid primary key default gen_random_uuid(),
  invitador_id       uuid not null references auth.users(id) default auth.uid(),
  cliente_usuario_id uuid not null references auth.users(id),
  created_at         timestamptz not null default now(),
  unique (invitador_id, cliente_usuario_id)
);

alter table public.colaboraciones_cliente enable row level security;

create policy "colab_cliente_select" on public.colaboraciones_cliente
  for select using (
    invitador_id = auth.uid() or cliente_usuario_id = auth.uid() or public.es_admin()
  );
create policy "colab_cliente_insert" on public.colaboraciones_cliente
  for insert with check (invitador_id = auth.uid() or public.es_admin());
create policy "colab_cliente_delete" on public.colaboraciones_cliente
  for delete using (invitador_id = auth.uid() or public.es_admin());

-- Usuarios Cliente con los que colabora quien llama (para la sección "Clientes
-- con usuario"). SECURITY DEFINER para poder leer nombre/email de otro perfil.
create or replace function public.listar_clientes_usuario()
 returns table(cliente_usuario_id uuid, nombre text, email text)
 language sql stable security definer set search_path to 'public'
as $function$
  select
    cc.cliente_usuario_id,
    coalesce(
      nullif(trim(p.nombre_fiscal), ''),
      nullif(trim(u.raw_user_meta_data->>'nombre'), ''),
      nullif(trim(p.nombre), ''),
      u.email
    ),
    u.email
  from public.colaboraciones_cliente cc
  join public.profiles p on p.id = cc.cliente_usuario_id
  join auth.users u on u.id = cc.cliente_usuario_id
  where cc.invitador_id = auth.uid();
$function$;

notify pgrst, 'reload schema';
