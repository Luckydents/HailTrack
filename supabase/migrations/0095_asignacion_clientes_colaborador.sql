-- Fase 1 lógica de colaboradores: el dueño de un cliente ("taller") asigna
-- clientes concretos a un colaborador. El colaborador SOLO ve, al trabajar para
-- ese dueño, los clientes que le han asignado (sin asignaciones → ninguno).
create table if not exists public.cliente_colaborador (
  cliente_id uuid not null references public.clientes(id) on delete cascade,
  colaborador_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (cliente_id, colaborador_id)
);

alter table public.cliente_colaborador enable row level security;

-- La ven el dueño del cliente y el propio colaborador.
drop policy if exists cliente_colaborador_select on public.cliente_colaborador;
create policy cliente_colaborador_select on public.cliente_colaborador for select using (
  colaborador_id = auth.uid()
  or exists (select 1 from public.clientes c where c.id = cliente_id and c.creado_por = auth.uid())
  or es_admin()
);

-- Solo el dueño del cliente asigna/desasigna.
drop policy if exists cliente_colaborador_insert on public.cliente_colaborador;
create policy cliente_colaborador_insert on public.cliente_colaborador for insert with check (
  exists (select 1 from public.clientes c where c.id = cliente_id and c.creado_por = auth.uid())
);
drop policy if exists cliente_colaborador_delete on public.cliente_colaborador;
create policy cliente_colaborador_delete on public.cliente_colaborador for delete using (
  exists (select 1 from public.clientes c where c.id = cliente_id and c.creado_por = auth.uid())
);

-- clientes_de_colaborador ahora solo devuelve los clientes del dueño que están
-- asignados al colaborador que llama (auth.uid()).
create or replace function public.clientes_de_colaborador(colaborador uuid)
returns setof public.clientes
language sql stable security definer set search_path = public as $$
  select c.*
  from public.clientes c
  where c.creado_por = colaborador
    and public.es_colaborador_confirmado(colaborador)
    and exists (
      select 1 from public.cliente_colaborador cc
      where cc.cliente_id = c.id and cc.colaborador_id = auth.uid()
    );
$$;

-- Para la UI: lista los clientes del usuario (dueño) con si están asignados o no
-- a un colaborador dado, para marcar/desmarcar.
create or replace function public.clientes_asignables(p_colaborador uuid)
returns table(id uuid, nombre_comercial text, asignado boolean)
language sql stable security definer set search_path = public as $$
  select c.id, c.nombre_comercial,
    exists(
      select 1 from public.cliente_colaborador cc
      where cc.cliente_id = c.id and cc.colaborador_id = p_colaborador
    ) as asignado
  from public.clientes c
  where c.creado_por = auth.uid()
  order by c.nombre_comercial;
$$;
grant execute on function public.clientes_asignables(uuid) to authenticated;
