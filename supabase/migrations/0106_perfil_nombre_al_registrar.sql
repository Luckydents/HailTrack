-- El formulario de registro pide un nombre y lo manda en raw_user_meta_data,
-- pero handle_new_user solo insertaba el id: el nombre se perdía y el perfil
-- nacía anónimo. Ahora se copia al perfil.
--
-- IMPORTANTE: solo se lee 'nombre'. El rol NO se toma nunca de los metadatos
-- del usuario porque los controla quien se registra: leerlo de ahí permitiría
-- darse de alta como admin. El rol lo fija el servidor (Edge Functions con
-- service_role) después de crear la cuenta.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, nombre)
  values (new.id, nullif(trim(coalesce(new.raw_user_meta_data->>'nombre', '')), ''));
  return new;
end;
$$;
