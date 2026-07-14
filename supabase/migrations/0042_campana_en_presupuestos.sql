-- La campaña vive en el presupuesto y en la reparación, por el mismo motivo que
-- el pagador: una reparación puede existir sin presupuesto en la app (la de una
-- empresa externa que no usa HailTrack) y también hay que poder categorizarla
-- por campaña.
--
-- Al enlazar un presupuesto, la reparación hereda su campaña. Sin presupuesto,
-- se elige en la propia ficha.
--
-- ORDEN: esta migración se saltó por error y se ejecuta DESPUÉS de la 0043, que
-- ya borró las filas "fantasma" de reparaciones (las que nunca fueron una
-- reparación, solo un vehículo con presupuesto). La campaña de esos presupuestos
-- vivía justo en esas filas, así que hay que rescatarla del registro de
-- auditoría, que guarda el contenido de cada fila borrada.

alter table public.presupuestos add column if not exists campana text;

-- 1. Los presupuestos cuya reparación sigue existiendo.
update public.presupuestos p
set campana = r.campana
from public.reparaciones r
where r.id = p.coche_id
  and p.campana is null
  and r.campana is not null;

-- 2. Los presupuestos cuya fila fue borrada por la 0043: se recupera del audit
--    log, que guardó la fila entera en datos_anteriores antes de borrarla.
update public.presupuestos p
set campana = a.datos_anteriores ->> 'campana'
from public.audit_logs a
where a.tabla = 'reparaciones'
  and a.accion = 'DELETE'
  and (a.datos_anteriores ->> 'id')::uuid = p.coche_id
  and p.campana is null
  and nullif(a.datos_anteriores ->> 'campana', '') is not null;

create index if not exists presupuestos_campana_idx on public.presupuestos (campana);
