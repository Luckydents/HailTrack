-- Reparto de comisión (técnico/empresa/taller) snapshoteado en el presupuesto.
-- Se autorrellena de los perfiles/entidades al crear y es editable en la ficha.
alter table public.presupuestos
  add column if not exists comision_tecnico_pct numeric not null default 0,
  add column if not exists comision_empresa_pct numeric not null default 0,
  add column if not exists comision_taller_pct  numeric not null default 0;

-- listar_colaboraciones ahora devuelve también la comisión de la contraparte,
-- para autorrellenar la parte de la empresa colaboradora sin poder leer su perfil
-- por RLS. Se añade contraparte_comision_pct al final (SECURITY DEFINER).
-- Añadir una columna al RETURNS TABLE cambia la firma: hay que DROP antes.
drop function if exists public.listar_colaboraciones();
create or replace function public.listar_colaboraciones()
 returns table(
   id uuid, estado text, created_at timestamp with time zone,
   contraparte_id uuid, contraparte_nombre text, contraparte_nombre_comercial text,
   contraparte_nombre_fiscal text, contraparte_nombre_personal text,
   contraparte_logo_url text, contraparte_email text, soy_invitado boolean,
   contraparte_comision_pct numeric
 )
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select
    c.id,
    c.estado,
    c.created_at,
    case when c.tecnico_id = auth.uid() then c.empresa_id else c.tecnico_id end,
    coalesce(
      nullif(trim(p.nombre_comercial), ''),
      nullif(trim(p.nombre_fiscal), ''),
      nullif(trim(u.raw_user_meta_data->>'nombre'), ''),
      nullif(trim(p.nombre), '')
    ),
    nullif(trim(p.nombre_comercial), ''),
    nullif(trim(p.nombre_fiscal), ''),
    coalesce(nullif(trim(u.raw_user_meta_data->>'nombre'), ''), nullif(trim(p.nombre), '')),
    p.logo_url,
    u.email,
    c.tecnico_id = auth.uid(),
    coalesce(p.comision_pct, 0)
  from public.colaboraciones c
  join public.profiles p
    on p.id = case when c.tecnico_id = auth.uid() then c.empresa_id else c.tecnico_id end
  join auth.users u on u.id = p.id
  where c.tecnico_id = auth.uid() or c.empresa_id = auth.uid();
$function$;

-- PostgREST cachea la firma de las funciones: forzar recarga tras cambiarla.
notify pgrst, 'reload schema';
