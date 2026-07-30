-- El bucket "documentos" tenia una sola politica: estar autenticado. Cualquier
-- usuario podia listar, descargar, sobrescribir y borrar los archivos de todos
-- los demas. Las tablas si estaban aisladas; el Storage no.
--
-- Escritura y borrado pasan a ser "solo tu carpeta". La lectura NO se decide
-- aqui: se le pregunta a las tablas, que ya saben quien ve que. Asi la
-- visibilidad entre colaboradores no cambia y sigue a las tablas si cambian.
--
-- Nota sobre los indices: reparaciones.vehiculo_id y presupuestos.vehiculo_id
-- ya tienen indice desde la migracion 0043 (reparaciones_vehiculo_id_idx,
-- presupuestos_vehiculo_id_idx). No se crean aqui indices nuevos con otro
-- nombre sobre la misma columna: serian un duplicado exacto, puro peso extra
-- en cada insert/update sin ningun beneficio de lectura.

-- SECURITY INVOKER a proposito (es el modo por defecto, explicito aqui porque
-- es la propiedad de la que depende todo): las subconsultas corren con la RLS
-- de quien pregunta. Con SECURITY DEFINER las saltaria y abriria el bucket.
create or replace function public.puede_leer_archivo(p_ruta text)
returns boolean
language sql
stable
security invoker
set search_path = public
as $$
  with partes as (
    select
      nullif(split_part(p_ruta, '/', 1), '') as dueno,
      nullif(split_part(p_ruta, '/', 2), '') as tipo,
      nullif(split_part(p_ruta, '/', 3), '') as entidad
  )
  select
    -- lo propio
    (select dueno from partes) = auth.uid()::text
    or public.es_admin()
    -- el logo de un perfil que ya puedo ver (mi contraparte en una colaboracion).
    -- Ojo: el logo repite el id del dueño en el tercer segmento
    -- (<dueño>/perfiles/<dueño>/logo.png), pero aqui se comprueba el dueño
    -- (segmento 1), no el tercero: es el mismo id, y es el que importa. El
    -- "exists" no reimplementa quien puede ver a quien: profiles ya tiene su
    -- propia RLS (own/misma empresa/colaboracion/admin) y, al correr esta
    -- funcion en modo invoker, esa RLS se aplica sola.
    or (
      (select tipo from partes) = 'perfiles'
      and exists (
        select 1 from public.profiles p
        where p.id::text = (select dueno from partes)
      )
    )
    -- archivos de un vehiculo: vale con que vea el vehiculo, su reparacion o su
    -- presupuesto. El reparto entre tecnico, empresa colaboradora, segundo
    -- tecnico y cliente vive en esas dos tablas, no en vehiculos. Por eso no
    -- importa que el segundo segmento sea "reparaciones", "adjuntos" o
    -- "presupuestos": el tercero (el id de vehiculo) es lo unico que se mira,
    -- y las tres tablas ya filtran por su propia RLS al correr en invoker.
    or exists (
      select 1 from public.vehiculos v
      where v.id::text = (select entidad from partes)
    )
    or exists (
      select 1 from public.reparaciones r
      where r.vehiculo_id::text = (select entidad from partes)
    )
    or exists (
      select 1 from public.presupuestos p
      where p.vehiculo_id::text = (select entidad from partes)
    );
    -- Los 27 objetos huerfanos en formato viejo (sin fila que los referencie,
    -- que ninguna migracion borra a proposito) no tienen un uuid real en el
    -- primer segmento ni un id de vehiculo en el tercero: no igualan a
    -- auth.uid(), no entran en la rama "perfiles" (su segundo segmento no es
    -- literalmente esa palabra) y no encuentran fila en vehiculos/reparaciones/
    -- presupuestos. Ninguna rama de arriba los alcanza: quedan ilegibles para
    -- todos salvo admin, que es la politica querida para ellos.
$$;

revoke execute on function public.puede_leer_archivo(text) from public, anon;
grant execute on function public.puede_leer_archivo(text) to authenticated;

drop policy if exists documentos_all_authenticated on storage.objects;

create policy documentos_select on storage.objects
  for select to authenticated
  using (bucket_id = 'documentos' and public.puede_leer_archivo(name));

create policy documentos_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'documentos' and split_part(name, '/', 1) = auth.uid()::text);

create policy documentos_update on storage.objects
  for update to authenticated
  using (bucket_id = 'documentos' and split_part(name, '/', 1) = auth.uid()::text)
  with check (bucket_id = 'documentos' and split_part(name, '/', 1) = auth.uid()::text);

create policy documentos_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'documentos' and split_part(name, '/', 1) = auth.uid()::text);
