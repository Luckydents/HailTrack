-- Dos extras técnicos nuevos por golpe: doble chapa/refuerzo (+15%) y
-- aislamiento acústico (+15%). Fuente: petición de Pau (15 jul).

alter table public.presupuesto_lineas
  add column if not exists extra_doble_chapa          boolean,
  add column if not exists extra_aislamiento_acustico boolean;
