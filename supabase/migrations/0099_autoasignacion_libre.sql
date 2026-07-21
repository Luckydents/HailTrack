-- Modo 'libre': el técnico se autoasigna presupuestos SIN asignar de una empresa
-- con la que colabora en modo libre, entre los clientes que le han asignado.
create or replace function public.presupuestos_autoasignables()
returns table(
  id uuid, num_presupuesto text, cliente_nombre text, empresa_nombre text, total_facturar numeric
)
language sql stable security definer set search_path = public as $$
  select p.id, p.num_presupuesto,
    cl.nombre_comercial as cliente_nombre,
    coalesce(nullif(trim(pe.nombre_comercial), ''), nullif(trim(pe.nombre_fiscal), ''), ue.email) as empresa_nombre,
    p.total_facturar
  from public.presupuestos p
  join public.clientes cl on cl.id = p.cliente_id
  join public.colaboraciones c on c.empresa_id = cl.creado_por and c.tecnico_id = auth.uid()
  join public.cliente_colaborador cc on cc.cliente_id = p.cliente_id and cc.colaborador_id = auth.uid()
  left join public.profiles pe on pe.id = cl.creado_por
  left join auth.users ue on ue.id = cl.creado_por
  where p.tecnico_colaborador_id is null
    and c.estado = 'confirmada'
    and c.modo_asignacion = 'libre'
  order by p.created_at desc;
$$;
grant execute on function public.presupuestos_autoasignables() to authenticated;

create or replace function public.autoasignarme_presupuesto(p_presupuesto_id uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_ok boolean;
begin
  select exists (
    select 1 from public.presupuestos p
    join public.clientes cl on cl.id = p.cliente_id
    join public.colaboraciones c on c.empresa_id = cl.creado_por and c.tecnico_id = auth.uid()
    join public.cliente_colaborador cc on cc.cliente_id = p.cliente_id and cc.colaborador_id = auth.uid()
    where p.id = p_presupuesto_id
      and p.tecnico_colaborador_id is null
      and c.estado = 'confirmada'
      and c.modo_asignacion = 'libre'
  ) into v_ok;
  if not v_ok then return false; end if;
  update public.presupuestos set tecnico_colaborador_id = auth.uid() where id = p_presupuesto_id;
  return true;
end;
$$;
revoke all on function public.autoasignarme_presupuesto(uuid) from public;
grant execute on function public.autoasignarme_presupuesto(uuid) to authenticated;
