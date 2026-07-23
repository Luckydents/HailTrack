-- Clientes y empresas tenían DOS campos para la calle: la columna
-- `direccion_fiscal` y la clave `calle` dentro de `datos_fiscales`. El
-- formulario mostraba los dos y se rellenaba uno u otro según el día, así que
-- según qué pantalla mirase el PDF salía la dirección o no salía.
--
-- Se queda `direccion_fiscal` como única calle (ver src/lib/direccion.ts). Aquí
-- se rescata lo que solo estaba en `datos_fiscales.calle` y se elimina esa clave
-- para que no quede una segunda fuente de verdad escondida.
--
-- OJO: esto NO toca `profiles.datos_fiscales.calle`. En los perfiles (mi cuenta
-- y los colaboradores) la calle sí vive ahí y su formulario no ha cambiado.

update public.clientes
set direccion_fiscal = datos_fiscales->>'calle'
where coalesce(direccion_fiscal, '') = ''
  and coalesce(datos_fiscales->>'calle', '') <> '';

update public.empresas
set direccion_fiscal = datos_fiscales->>'calle'
where coalesce(direccion_fiscal, '') = ''
  and coalesce(datos_fiscales->>'calle', '') <> '';

update public.clientes
set datos_fiscales = datos_fiscales - 'calle'
where datos_fiscales ? 'calle';

update public.empresas
set datos_fiscales = datos_fiscales - 'calle'
where datos_fiscales ? 'calle';

notify pgrst, 'reload schema';
