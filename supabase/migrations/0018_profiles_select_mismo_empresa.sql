-- Go-live paso 7/8: el PDF de un presupuesto necesita leer datos_fiscales/
-- logo_url/nombre/tarifa_hora del perfil que lo creó (perfilCreador), pero
-- "profiles_select_own" (migración 0006) es la ÚNICA política de select que
-- existe sobre profiles hasta ahora: ni siquiera admin puede leer el perfil
-- de otro usuario todavía (no hay "profiles_select_admin"). En la práctica
-- eso significa que exportar el PDF de un presupuesto creado por otro
-- usuario (empresa/comercial viendo el de un técnico colaborador, o admin
-- viendo el de cualquiera) hoy vuelve sin datos del técnico.
--
-- Se añaden dos políticas de select: perfiles de la misma empresa_id
-- (coherente con "empresa ve TODO" de sus técnicos) y admin ve todos.
-- Se usa una función security definer para el "¿cuál es mi empresa?" en vez
-- de una subconsulta inline sobre profiles dentro de su propia política:
-- ese patrón inline ya falló de forma sutil en 0010 (ver 0011/0012) y
-- es_admin() es el mismo arreglo ya verificado en producción.

create function public.mi_empresa_id()
returns uuid
language sql
security definer
stable
set search_path = public
as $$
  select empresa_id from public.profiles where id = auth.uid();
$$;

create policy "profiles_select_mismo_empresa" on public.profiles
  for select
  using (
    empresa_id is not null
    and empresa_id = public.mi_empresa_id()
  );

create policy "profiles_select_admin" on public.profiles
  for select
  using (public.es_admin());
