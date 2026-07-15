-- Nuevo extra técnico por golpe: dificultad extraordinaria (+20%).
-- Fuente: documento "Extras técnicos.docx".

alter table public.presupuesto_lineas
  add column if not exists extra_dificultad_extraordinaria boolean;
