-- Facturación centralizada: de dónde viene un presupuesto (colaboración entre
-- empresas) y quién ocupa cada rol en la factura (emisor / destinatario).
--
-- origen_tipo:
--   'propio'          El presupuesto se creó aquí. Es el caso de siempre.
--   'importado_pdf'   Escenario 1: la Empresa 1 ya no participa. Solo se tenía
--                     su PDF; el trabajo y el cliente son ya de esta empresa.
--   'subcontrata_pdf' Escenario 1.5: la Empresa 1 existe pero no usa HailTrack.
--                     Se le factura a ella, no al cliente final.
--   'colaboracion'    Escenario 2: ambas empresas usan HailTrack. El enlace vive
--                     en empresa_colaboradora_id (ya existente), no hace falta
--                     duplicarlo aquí; el tipo solo lo etiqueta para la UI.

alter table public.presupuestos
  add column if not exists origen_tipo text not null default 'propio',
  add column if not exists empresa_origen_id uuid references public.empresas(id) on delete set null,
  add column if not exists comision_origen_pct numeric not null default 0,
  add column if not exists pdf_origen_url text;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'presupuestos_origen_tipo_check'
  ) then
    alter table public.presupuestos
      add constraint presupuestos_origen_tipo_check
      check (origen_tipo in ('propio', 'importado_pdf', 'subcontrata_pdf', 'colaboracion'));
  end if;
end $$;

create index if not exists idx_presupuestos_empresa_origen
  on public.presupuestos (empresa_origen_id);

-- Partes de la factura, congeladas en el momento de emitirla: quien la emite y
-- quien la recibe pueden cambiar de datos fiscales después, y la factura no.
alter table public.facturas
  add column if not exists destinatario_tipo text,
  add column if not exists emisor_snapshot jsonb,
  add column if not exists destinatario_snapshot jsonb;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'facturas_destinatario_tipo_check'
  ) then
    alter table public.facturas
      add constraint facturas_destinatario_tipo_check
      check (
        destinatario_tipo is null
        or destinatario_tipo in ('cliente', 'empresa', 'empresa_origen', 'usuario')
      );
  end if;
end $$;

notify pgrst, 'reload schema';
