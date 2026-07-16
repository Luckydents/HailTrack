-- PTP (push to paint, -15%) por golpe en golpes/colisiones, y RSV (reserva de
-- pintura, marca 0%) tanto en golpes como en paneles de granizo.

alter table public.presupuesto_lineas
  add column if not exists extra_ptp boolean,  -- golpes: -15% sobre base+extras
  add column if not exists rsv       boolean;  -- marca informativa (0%), ambos modelos
