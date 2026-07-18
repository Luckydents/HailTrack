-- Sub-proyecto 4, fase B: prueba que sobrevive a que B cancele/borre.
-- Snapshot (foto del momento) de los datos de cliente y empresa colaboradora,
-- y ruta del PDF guardado en Storage.

alter table public.presupuestos add column if not exists cliente_snapshot jsonb;
alter table public.presupuestos add column if not exists empresa_colaboradora_snapshot jsonb;
alter table public.presupuestos add column if not exists pdf_path text;

alter table public.reparaciones add column if not exists cliente_snapshot jsonb;
alter table public.reparaciones add column if not exists empresa_colaboradora_snapshot jsonb;

notify pgrst, 'reload schema';
