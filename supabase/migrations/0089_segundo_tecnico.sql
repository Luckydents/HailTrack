-- Dos técnicos por reparación: además del técnico colaborador, un segundo
-- técnico. Modo 50/50 (trabajan a medias) o técnico + desmontador (el segundo
-- desmonta/monta y cobra su parte del desmontaje).
alter table public.reparaciones
  add column if not exists segundo_tecnico_id uuid references auth.users(id),
  add column if not exists modo_dos_tecnicos text
    check (modo_dos_tecnicos in ('50_50', 'tecnico_desmontador')),
  add column if not exists desmontador_desmontaje_pct numeric not null default 50;
