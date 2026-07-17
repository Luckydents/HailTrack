-- Búsqueda de usuario por email (para la Edge Function invitar-cliente). Devuelve
-- id y rol si existe. Solo la puede ejecutar el service_role (la Edge Function),
-- no cualquier usuario autenticado, para no permitir enumerar emails.
create or replace function public.buscar_usuario_por_email(p_email text)
 returns table(id uuid, rol text)
 language sql stable security definer set search_path to 'public'
as $function$
  select u.id, p.rol
  from auth.users u
  join public.profiles p on p.id = u.id
  where lower(u.email) = lower(trim(p_email));
$function$;

revoke execute on function public.buscar_usuario_por_email(text) from public, anon, authenticated;
grant execute on function public.buscar_usuario_por_email(text) to service_role;

notify pgrst, 'reload schema';
