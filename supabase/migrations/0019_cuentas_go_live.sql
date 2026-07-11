-- Go-live paso 10/10: asigna rol y empresa a las cuentas de técnico/comercial
-- de Andanar. Las cuentas de Auth ya existen (creadas vía signup con la
-- anon key); esto solo completa el perfil que el trigger `handle_new_user`
-- creó con el rol por defecto 'tecnico' y sin empresa_id.
--
-- Se busca por email en auth.users porque desde aquí (SQL editor, sin pasar
-- por RLS) es más simple y fiable que depender de un uuid copiado a mano.

update public.profiles
set rol = 'tecnico',
    empresa_id = 'b768629b-190b-420a-a25f-a58423f2ef73',
    nombre = 'Técnico 1'
where id = (select id from auth.users where email = 'paumestres98@gmail.com');

update public.profiles
set rol = 'tecnico',
    empresa_id = 'b768629b-190b-420a-a25f-a58423f2ef73',
    nombre = 'Técnico 2'
where id = (select id from auth.users where email = 'luxorpdr@gmail.com');

update public.profiles
set rol = 'comercial',
    empresa_id = 'b768629b-190b-420a-a25f-a58423f2ef73',
    nombre = 'Comercial Andanar'
where id = (select id from auth.users where email = 'paumestres17@gmail.com');
