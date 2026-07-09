-- Fechas de envío y de cobro (opcionales, se autorrellenan al marcar enviado/pagado)
alter table public.coches add column if not exists fecha_enviado timestamptz;
alter table public.coches add column if not exists fecha_pagado timestamptz;
