-- Sub-proyecto 4, fase A: el técnico/empresa A puede ver y crear los clientes de
-- una empresa colaboradora B con la que tiene colaboración CONFIRMADA. El chequeo
-- va en función SECURITY DEFINER (bypassa RLS de colaboraciones) para no cerrar
-- ciclo de recursión con la policy de clientes (lección 0076).

create or replace function public.es_colaborador_confirmado(otro uuid)
returns boolean
language sql
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.colaboraciones c
    where c.estado = 'confirmada'
      and (
        (c.tecnico_id = auth.uid() and c.empresa_id = otro) or
        (c.empresa_id = auth.uid() and c.tecnico_id = otro)
      )
  );
$$;

grant execute on function public.es_colaborador_confirmado(uuid) to authenticated;

-- SELECT: además de lo propio y admin, los clientes de una colaboradora confirmada.
drop policy if exists "clientes_select_por_rol" on public.clientes;
create policy "clientes_select_por_rol" on public.clientes
  for select
  using (
    creado_por = auth.uid()
    or public.es_admin()
    or public.es_colaborador_confirmado(creado_por)
  );

-- INSERT: además de lo propio y admin, poder crear un cliente en la cuenta de una
-- colaboradora confirmada (creado_por = B).
drop policy if exists "clientes_insert_propio" on public.clientes;
create policy "clientes_insert_propio" on public.clientes
  for insert
  with check (
    creado_por = auth.uid()
    or public.es_admin()
    or public.es_colaborador_confirmado(creado_por)
  );

notify pgrst, 'reload schema';
