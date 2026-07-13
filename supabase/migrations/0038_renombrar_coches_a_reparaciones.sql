-- Instrucción 2 (Fase 2): renombrar la tabla "coches" a "reparaciones" —
-- un registro de esta tabla siempre ha representado un trabajo/reparación
-- (con o sin presupuesto todavía), no solo "datos de un coche".
--
-- Postgres seguirá automáticamente el nuevo nombre en todo lo que se
-- referencia por OID (foreign keys, políticas RLS, índices, triggers), así
-- que NO hace falta tocar esas políticas. Lo único que SÍ hay que
-- recrear es la función de auditoría fn_audit_coches(), porque el cuerpo
-- de una función plpgsql es texto literal — no se reescribe solo — y
-- tenía hardcodeado el string 'coches' como valor de la columna "tabla"
-- en audit_logs.
--
-- Las columnas FK de otras tablas (presupuestos.coche_id,
-- adjuntos.coche_id) y las carpetas ya existentes en Storage
-- ("coches/{id}/...") se dejan tal cual a propósito, para no ampliar
-- el alcance de esta migración — ver resumen enviado a Pau.

alter table public.coches rename to reparaciones;

drop trigger if exists trg_audit_coches on public.reparaciones;
drop function if exists public.fn_audit_coches();

create function public.fn_audit_reparaciones()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.audit_logs (tabla, registro_id, accion, usuario_id, datos_anteriores, datos_nuevos)
  values (
    'reparaciones',
    coalesce(new.id, old.id),
    tg_op,
    auth.uid(),
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) else null end,
    case when tg_op in ('UPDATE', 'INSERT') then to_jsonb(new) else null end
  );
  return coalesce(new, old);
end;
$$;

create trigger trg_audit_reparaciones
  after insert or update or delete on public.reparaciones
  for each row execute function public.fn_audit_reparaciones();

-- ALTER FUNCTION ... RENAME TO conserva el OID de la función, así que la
-- política reparaciones_select_por_rol (que la usa en su USING) sigue
-- funcionando sin tocarla — a diferencia de un drop+create, que le daría
-- un OID nuevo y rompería esa referencia.
alter function public.es_colaboradora_de_coche(uuid) rename to es_colaboradora_de_reparacion;
