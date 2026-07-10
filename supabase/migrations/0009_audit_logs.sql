-- FASE 0 (paso 4/4): auditoría de cambios en coches (trazabilidad legal/financiera).

create table public.audit_logs (
  id               uuid primary key default gen_random_uuid(),
  tabla            text not null,
  registro_id      uuid not null,
  accion           text not null check (accion in ('INSERT', 'UPDATE', 'DELETE')),
  usuario_id       uuid,
  datos_anteriores jsonb,
  datos_nuevos     jsonb,
  created_at       timestamptz not null default now()
);

alter table public.audit_logs enable row level security;

create policy "audit_logs_select_admin" on public.audit_logs
  for select
  using (exists (select 1 from public.profiles where id = auth.uid() and rol = 'admin'));

create function public.fn_audit_coches()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.audit_logs (tabla, registro_id, accion, usuario_id, datos_anteriores, datos_nuevos)
  values (
    'coches',
    coalesce(new.id, old.id),
    tg_op,
    auth.uid(),
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) else null end,
    case when tg_op in ('UPDATE', 'INSERT') then to_jsonb(new) else null end
  );
  return coalesce(new, old);
end;
$$;

create trigger trg_audit_coches
  after insert or update or delete on public.coches
  for each row execute function public.fn_audit_coches();
