-- Desmontaje por golpe: escala de esfuerzo con importe fijo por nivel.
-- Fuente: documento "desmontajes.txt". Sustituye al selector de acceso del golpe
-- (la columna acceso se conserva para datos antiguos, pero deja de usarse).

alter table public.presupuesto_lineas
  add column if not exists desmontaje text;  -- 'ninguno'|'simple'|'parcial'|'plus'|'completo'|'extraordinario'|null
