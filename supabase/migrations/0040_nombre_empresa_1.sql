-- La cuenta de empresa hailtrack.empresa.1 no tenía ningún nombre relleno, así
-- que aparecía por su email en los selectores de colaboradoras. Se rellenó a
-- mano en la base de datos; esto lo deja registrado para que una base levantada
-- desde cero no vuelva a quedarse sin nombre.
--
-- Solo rellena los campos vacíos: si el nombre se cambia más adelante desde el
-- perfil, volver a ejecutar esta migración no lo pisa. Si la cuenta no existe
-- (base nueva sin ese usuario), no hace nada.
update public.profiles p
set
  nombre = coalesce(nullif(trim(p.nombre), ''), 'Empresa 1'),
  nombre_fiscal = coalesce(nullif(trim(p.nombre_fiscal), ''), 'Empresa1 SL'),
  nombre_comercial = coalesce(nullif(trim(p.nombre_comercial), ''), 'Empresa1 PDR')
from auth.users u
where u.id = p.id
  and u.email = 'hailtrack.empresa.1@gmail.com';
