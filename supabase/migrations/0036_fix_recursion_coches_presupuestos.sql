-- URGENTE: la 0033 introdujo un ciclo de RLS. coches_select_por_rol pasó a
-- consultar "presupuestos" (para la rama de colaboradora), y
-- presupuestos_select_por_rol ya consultaba "coches" desde antes (0029) —
-- juntas forman un ciclo A→B→A que Postgres no puede resolver: "infinite
-- recursion detected in policy for relation coches". Rompía la carga de
-- CUALQUIER ficha de coche para todos los usuarios.
--
-- Arreglo: la comprobación "¿hay un presupuesto con este coche_id donde yo
-- soy la colaboradora?" se mueve a una función security definer (mismo
-- patrón que public.es_admin()). Al ejecutarse con los privilegios del
-- dueño de las tablas, esa consulta a "presupuestos" no vuelve a evaluar
-- RLS y por tanto no reingresa en coches_select_por_rol: el ciclo se corta.

create or replace function public.es_colaboradora_de_coche(p_coche_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.presupuestos p
    where p.coche_id = p_coche_id
      and p.empresa_colaboradora_id = auth.uid()
  );
$$;

drop policy if exists "coches_select_por_rol" on public.coches;
create policy "coches_select_por_rol" on public.coches
  for select
  using (
    creado_por = auth.uid()
    or exists (select 1 from public.profiles where id = auth.uid() and rol = 'admin')
    or (not coches.es_reparacion_activa and public.es_colaboradora_de_coche(coches.id))
  );
