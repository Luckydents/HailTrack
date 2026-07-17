-- Borrado compartido (soft-delete) de reparaciones. Cada parte oculta la ficha
-- de su lado; solo se borra de verdad cuando todos los dueños la han borrado (lo
-- decide el cliente). Aquí solo se añaden los flags y se filtra lo oculto en el
-- SELECT.
alter table public.reparaciones
  add column if not exists oculta_creador boolean not null default false,
  add column if not exists oculta_tecnico boolean not null default false,
  add column if not exists oculta_empresa_colab boolean not null default false;

-- SELECT: cada uno deja de ver la ficha que ha ocultado por su lado.
drop policy if exists "reparaciones_select_por_rol" on public.reparaciones;
create policy "reparaciones_select_por_rol" on public.reparaciones for select using (
  (creado_por = auth.uid() and not oculta_creador)
  or (tecnico_colaborador_id = auth.uid() and not oculta_tecnico)
  or (empresa_colaboradora_id = auth.uid() and not oculta_empresa_colab)
  or (empresa_id = (select empresa_id from public.profiles where id = auth.uid()))
  or public.es_admin()
);
