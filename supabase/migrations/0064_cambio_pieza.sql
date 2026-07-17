-- Cambio de pieza (servicio externo): en vez de contar impactos, se introduce el
-- COSTE de la pieza y se le aplica una comisión por gestionarla. Vale para
-- granizo y para golpes y colisiones.
--
-- La comisión es un porcentaje. Cada técnico fija su valor por defecto en el
-- perfil (comision_pieza_pct) y puede editarlo por pieza. El modo decide cómo se
-- muestra en el PDF: 'incluida' = una sola línea "Pieza — total"; 'aparte' = dos
-- líneas (coste de la pieza + gestión). El modo se snapshotea en el presupuesto
-- para que cambiarlo luego en el perfil no altere los presupuestos ya hechos.

alter table public.profiles
  add column if not exists comision_pieza_pct numeric not null default 0,
  add column if not exists comision_pieza_modo text not null default 'incluida'
    check (comision_pieza_modo in ('incluida', 'aparte'));

alter table public.presupuestos
  add column if not exists comision_pieza_modo text not null default 'incluida'
    check (comision_pieza_modo in ('incluida', 'aparte'));

alter table public.presupuesto_lineas
  add column if not exists es_cambio_pieza boolean,
  add column if not exists pieza_coste numeric,
  add column if not exists pieza_comision_pct numeric;
