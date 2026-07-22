-- Borrado compartido: cada parte oculta la ficha por su lado (0071). El problema
-- es que ocultarla es un UPDATE, y la política coches_update_propio solo deja
-- escribir al creador, al admin y al técnico CON permiso de edición. Una empresa
-- colaboradora (o un técnico sin permiso) veía la ficha pero no podía ocultarla:
-- el UPDATE se rechazaba en silencio (0 filas, sin error) y el botón "Eliminar"
-- no hacía nada.
--
-- En vez de abrir la política de UPDATE (daría permiso sobre TODAS las columnas),
-- se expone una función que solo permite marcar la bandera que te corresponde.

create or replace function public.ocultar_reparacion(p_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid  uuid := auth.uid();
  v_rep  record;
begin
  select creado_por, tecnico_colaborador_id, segundo_tecnico_id, empresa_colaboradora_id
    into v_rep
  from public.reparaciones
  where id = p_id;

  if not found then
    raise exception 'La reparación no existe';
  end if;

  if v_rep.creado_por = v_uid then
    update public.reparaciones set oculta_creador = true where id = p_id;
    return 'creador';
  end if;

  if v_rep.tecnico_colaborador_id = v_uid or v_rep.segundo_tecnico_id = v_uid then
    update public.reparaciones set oculta_tecnico = true where id = p_id;
    return 'tecnico';
  end if;

  if v_rep.empresa_colaboradora_id = v_uid then
    update public.reparaciones set oculta_empresa_colab = true where id = p_id;
    return 'empresa_colab';
  end if;

  raise exception 'No participas en esta reparación';
end;
$$;

revoke all on function public.ocultar_reparacion(uuid) from public, anon;
grant execute on function public.ocultar_reparacion(uuid) to authenticated;

-- El borrado definitivo lo hace la última parte que borra. Si esa parte es el
-- técnico colaborador, la política de DELETE (solo creador/admin) se lo impedía
-- y la fila quedaba invisible para todos pero viva en la base de datos.
drop policy if exists coches_delete_propio on public.reparaciones;
create policy coches_delete_propio on public.reparaciones for delete using (
  creado_por = auth.uid()
  or public.es_admin()
  -- El técnico solo puede rematar el borrado si el creador ya la ocultó: nunca
  -- puede borrarle la ficha a la empresa por su cuenta.
  or ((tecnico_colaborador_id = auth.uid() or segundo_tecnico_id = auth.uid()) and oculta_creador)
);

notify pgrst, 'reload schema';
