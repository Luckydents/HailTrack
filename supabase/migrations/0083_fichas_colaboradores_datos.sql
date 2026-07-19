-- Continuación de 0082: las fichas de clientes colaboradores y de las empresas
-- colaboradoras (vista del perito) también deben mostrar teléfono y persona de
-- contacto, además del email.

drop function if exists public.listar_clientes_usuario();
create function public.listar_clientes_usuario()
returns table (
  cliente_usuario_id uuid,
  nombre             text,
  email              text,
  telefono           text,
  persona_contacto   text
)
language sql
security definer
set search_path = public
stable
as $$
  select
    cc.cliente_usuario_id,
    coalesce(
      nullif(trim(p.nombre_fiscal), ''),
      nullif(trim(u.raw_user_meta_data->>'nombre'), ''),
      nullif(trim(p.nombre), ''),
      u.email
    ),
    u.email,
    nullif(trim(p.telefono), ''),
    nullif(trim(p.persona_contacto), '')
  from public.colaboraciones_cliente cc
  join public.profiles p on p.id = cc.cliente_usuario_id
  join auth.users u on u.id = cc.cliente_usuario_id
  where cc.invitador_id = auth.uid();
$$;

drop function if exists public.mis_empresas_colaboradoras_perito();
create function public.mis_empresas_colaboradoras_perito()
returns table (
  invitador_id     uuid,
  nombre           text,
  email            text,
  telefono         text,
  persona_contacto text
)
language sql
security definer
set search_path = public
stable
as $$
  select
    cp.invitador_id,
    coalesce(
      nullif(trim(p.nombre_comercial), ''),
      nullif(trim(p.nombre_fiscal), ''),
      nullif(trim(u.raw_user_meta_data->>'nombre'), ''),
      u.email
    ),
    u.email,
    nullif(trim(p.telefono), ''),
    nullif(trim(p.persona_contacto), '')
  from public.colaboraciones_perito cp
  join public.profiles p on p.id = cp.invitador_id
  join auth.users u on u.id = cp.invitador_id
  where cp.perito_usuario_id = auth.uid() and cp.estado = 'confirmada'
  order by 2;
$$;

notify pgrst, 'reload schema';
