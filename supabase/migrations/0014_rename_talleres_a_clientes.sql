-- Renombra talleres -> clientes (el documento de negocio usa "cliente" como
-- concepto genérico: taller, concesionario, etc.). Postgres actualiza
-- automáticamente FKs y políticas RLS que dependen de estos nombres
-- (se referencian por OID/attnum internamente, no por texto).

alter table public.talleres rename to clientes;
alter table public.coches rename column taller_id to cliente_id;

alter policy "talleres_select_por_rol" on public.clientes rename to "clientes_select_por_rol";
alter policy "talleres_insert_propio" on public.clientes rename to "clientes_insert_propio";
alter policy "talleres_update_propio" on public.clientes rename to "clientes_update_propio";
alter policy "talleres_delete_propio" on public.clientes rename to "clientes_delete_propio";
