-- Separación vehículo / presupuesto / reparación — FASE 2: SEGURIDAD Y REGLAS
--
-- El frontend ya escribe contra el modelo nuevo (vehiculo_id, reparacion_id,
-- presupuesto_id). Faltan dos cosas sin las cuales la app NO funciona:
--
-- 1. El check de "adjuntos" exige que se rellene coche_id, y el frontend ya no
--    lo rellena: cualquier subida de foto fallaría.
-- 2. Las políticas RLS siguen preguntando por coches.coche_id y por
--    es_reparacion_activa, campos que ya no describen el modelo. Sin esto, los
--    usuarios no verían sus propios datos.
--
-- Se conserva coche_id como opción válida en el check para no invalidar las
-- filas viejas, que todavía lo tienen. Desaparece en la Fase 3.

-- ================================================== 0. Cortar las cadenas viejas

-- CUIDADO. Dos trampas que había que desactivar antes de tocar nada más:
--
-- a) presupuestos.coche_id sigue siendo NOT NULL. El frontend nuevo ya no lo
--    rellena, así que crear un presupuesto fallaría siempre.
-- b) presupuestos.coche_id apunta a reparaciones con ON DELETE CASCADE. Borrar
--    las filas fantasma (paso 5) habría arrastrado los presupuestos con ellas.
--
-- Se rompe la cadena, pero la columna y sus datos se conservan hasta la Fase 3
-- por si hubiera que volver atrás.
alter table public.presupuestos drop constraint if exists presupuestos_coche_id_fkey;
alter table public.presupuestos alter column coche_id drop not null;

-- =========================================================== 1. Check de adjuntos

-- La Fase 1 rellenó vehiculo_id / reparacion_id pero dejó coche_id puesto, así
-- que ahora mismo muchas filas cuelgan de DOS sitios. Se limpia el viejo antes
-- de exigir que haya exactamente uno.
--
-- Además, esto evita que borrar las filas fantasma (paso 5) se lleve por delante
-- sus adjuntos en cascada.
update public.adjuntos
set coche_id = null
where coche_id is not null
  and num_nonnulls(vehiculo_id, reparacion_id, presupuesto_id) = 1;

alter table public.adjuntos drop constraint if exists adjuntos_coche_o_presupuesto;

alter table public.adjuntos add constraint adjuntos_un_solo_dueno
  check (num_nonnulls(coche_id, vehiculo_id, reparacion_id, presupuesto_id) = 1);

create index if not exists adjuntos_vehiculo_id_idx on public.adjuntos (vehiculo_id);
create index if not exists adjuntos_reparacion_id_idx on public.adjuntos (reparacion_id);
create index if not exists reparaciones_vehiculo_id_idx on public.reparaciones (vehiculo_id);
create index if not exists presupuestos_vehiculo_id_idx on public.presupuestos (vehiculo_id);

-- ============================================================== 2. Reparaciones

-- Una fila de "reparaciones" YA ES una reparación: desaparece la rama de
-- es_reparacion_activa. La colaboradora ve presupuestos, no reparaciones, así
-- que su rama también sale de aquí (sigue viva en "presupuestos" y "vehiculos").
drop policy if exists "coches_select_por_rol" on public.reparaciones;
drop policy if exists "reparaciones_select_por_rol" on public.reparaciones;
create policy "reparaciones_select_por_rol" on public.reparaciones
  for select
  using (
    creado_por = auth.uid()
    or empresa_id = (select empresa_id from public.profiles where id = auth.uid())
    or public.es_admin()
  );

-- ============================================================== 3. Presupuestos

-- Antes preguntaban por la fila del coche (coches.coche_id). Ahora, por el
-- vehículo. La colaboradora sigue viendo el presupuesto que se le compartió.
drop policy if exists "presupuestos_select_por_rol" on public.presupuestos;
create policy "presupuestos_select_por_rol" on public.presupuestos
  for select
  using (
    exists (
      select 1 from public.vehiculos v
      where v.id = presupuestos.vehiculo_id
        and v.creado_por = auth.uid()
    )
    or empresa_id = (select empresa_id from public.profiles where id = auth.uid())
    or empresa_colaboradora_id = auth.uid()
    or public.es_admin()
  );

drop policy if exists "presupuestos_insert_por_rol" on public.presupuestos;
create policy "presupuestos_insert_por_rol" on public.presupuestos
  for insert
  with check (
    exists (
      select 1 from public.vehiculos v
      where v.id = presupuestos.vehiculo_id
        and v.creado_por = auth.uid()
    )
    or public.es_admin()
  );

drop policy if exists "presupuestos_update_por_rol" on public.presupuestos;
create policy "presupuestos_update_por_rol" on public.presupuestos
  for update
  using (
    exists (
      select 1 from public.vehiculos v
      where v.id = presupuestos.vehiculo_id
        and v.creado_por = auth.uid()
    )
    or public.es_admin()
  )
  with check (
    exists (
      select 1 from public.vehiculos v
      where v.id = presupuestos.vehiculo_id
        and v.creado_por = auth.uid()
    )
    or public.es_admin()
  );

drop policy if exists "presupuestos_delete_por_rol" on public.presupuestos;
create policy "presupuestos_delete_por_rol" on public.presupuestos
  for delete
  using (
    exists (
      select 1 from public.vehiculos v
      where v.id = presupuestos.vehiculo_id
        and v.creado_por = auth.uid()
    )
    or public.es_admin()
  );

-- ================================================================= 4. Adjuntos

-- Un adjunto puede colgar de tres sitios. Se es dueño del adjunto si se es dueño
-- de aquello de lo que cuelga. Se mantiene la rama de coche_id para las filas
-- viejas, que todavía existen hasta la Fase 3.
--
-- Security definer en la comprobación de la colaboradora (igual que en la 0036):
-- consultar "presupuestos" desde una política que "presupuestos" consulta a su
-- vez provocaría recursión infinita.

drop policy if exists "adjuntos_select_por_rol" on public.adjuntos;
create policy "adjuntos_select_por_rol" on public.adjuntos
  for select
  using (
    public.es_admin()
    or exists (
      select 1 from public.vehiculos v
      where v.id = adjuntos.vehiculo_id and v.creado_por = auth.uid()
    )
    or exists (
      select 1 from public.reparaciones r
      where r.id = adjuntos.reparacion_id
        and (
          r.creado_por = auth.uid()
          or r.empresa_id = (select empresa_id from public.profiles where id = auth.uid())
        )
    )
    or exists (
      select 1 from public.presupuestos p
      where p.id = adjuntos.presupuesto_id
        and (
          p.empresa_colaboradora_id = auth.uid()
          or exists (
            select 1 from public.vehiculos v
            where v.id = p.vehiculo_id and v.creado_por = auth.uid()
          )
        )
    )
    or exists (
      select 1 from public.reparaciones r
      where r.id = adjuntos.coche_id and r.creado_por = auth.uid()
    )
  );

drop policy if exists "adjuntos_insert_propio" on public.adjuntos;
create policy "adjuntos_insert_propio" on public.adjuntos
  for insert
  with check (
    public.es_admin()
    or exists (
      select 1 from public.vehiculos v
      where v.id = adjuntos.vehiculo_id and v.creado_por = auth.uid()
    )
    or exists (
      select 1 from public.reparaciones r
      where r.id = adjuntos.reparacion_id and r.creado_por = auth.uid()
    )
    or exists (
      select 1 from public.presupuestos p
      join public.vehiculos v on v.id = p.vehiculo_id
      where p.id = adjuntos.presupuesto_id and v.creado_por = auth.uid()
    )
  );

drop policy if exists "adjuntos_delete_propio" on public.adjuntos;
create policy "adjuntos_delete_propio" on public.adjuntos
  for delete
  using (
    public.es_admin()
    or exists (
      select 1 from public.vehiculos v
      where v.id = adjuntos.vehiculo_id and v.creado_por = auth.uid()
    )
    or exists (
      select 1 from public.reparaciones r
      where r.id = adjuntos.reparacion_id and r.creado_por = auth.uid()
    )
    or exists (
      select 1 from public.presupuestos p
      join public.vehiculos v on v.id = p.vehiculo_id
      where p.id = adjuntos.presupuesto_id and v.creado_por = auth.uid()
    )
    or exists (
      select 1 from public.reparaciones r
      where r.id = adjuntos.coche_id and r.creado_por = auth.uid()
    )
  );

-- ============================================== 5. Las reparaciones fantasma

-- Las filas con es_reparacion_activa = false NUNCA fueron reparaciones: eran
-- vehículos con presupuesto. Su vehículo y su presupuesto ya existen por
-- separado (Fase 1), así que estas filas ya no representan nada y ensuciarían la
-- lista de reparaciones, que ya no filtra por esa bandera.
--
-- Es seguro borrarlas SOLO porque los pasos 0 y 1 han cortado antes las dos
-- cascadas que colgaban de ellas (presupuestos.coche_id y adjuntos.coche_id).
-- Si se ejecuta este delete sin esos pasos, se pierden los presupuestos.
delete from public.reparaciones where es_reparacion_activa = false;
