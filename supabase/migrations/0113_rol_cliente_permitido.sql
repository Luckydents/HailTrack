-- 'cliente' faltaba en profiles_rol_check desde siempre, pero la app lo usa:
-- RutaProtegida le da una vista reducida (/mis-presupuestos) y parteDeRol lo
-- mapea a 'taller'. La Edge Function invitar-cliente hace
-- `update profiles set rol = 'cliente'` despues de crear la cuenta, y ese
-- update fallaba contra el check SIN comprobarse: la cuenta se quedaba con el
-- rol por defecto ('tecnico'), que da acceso al panel completo.
--
-- Es decir: cada cliente invitado nacia como tecnico con acceso de tecnico.
-- No llego a pasarle a nadie (0 clientes invitados a fecha de hoy), pero la
-- funcion lleva dias desplegada.
--
-- Se anade el rol que falta. El resto de la lista se deja igual.
alter table public.profiles drop constraint if exists profiles_rol_check;

alter table public.profiles add constraint profiles_rol_check
  check (rol = any (array[
    'tecnico'::text,
    'empresa'::text,
    'admin'::text,
    'comercial'::text,
    'perito'::text,
    'taller'::text,
    'cliente'::text
  ]));
