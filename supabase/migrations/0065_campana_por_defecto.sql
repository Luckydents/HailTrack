-- Campaña por defecto de cada cliente y empresa. Autorellena la campaña al crear
-- presupuestos y reparaciones para ellos. La campaña guardada en el presupuesto o
-- la reparación es texto (snapshot): cambiar esta por defecto no altera lo ya
-- creado.
alter table public.clientes add column if not exists campana text;
alter table public.empresas add column if not exists campana text;
