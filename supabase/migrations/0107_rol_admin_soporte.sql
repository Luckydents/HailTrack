-- Cuenta de soporte admin@pdrtrack.com: rol 'admin'.
--
-- El rol ya estaba permitido por profiles_rol_check pero no lo usaba nadie.
-- Es el rol que da acceso absoluto y habilita el selector de usuario para
-- entrar a ver los datos de cualquier cuenta y resolver incidencias.
--
-- Se identifica por email en auth.users para no clavar un uuid en el repo.
update public.profiles p
set rol = 'admin',
    nombre = coalesce(nullif(trim(p.nombre), ''), 'Administrador')
from auth.users u
where u.id = p.id
  and u.email = 'admin@pdrtrack.com';
