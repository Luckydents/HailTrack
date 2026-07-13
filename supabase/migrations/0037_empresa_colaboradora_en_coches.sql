-- Instrucción 1.8: el buscador de "empresa" en la ficha de reparación debe
-- poder mostrar también empresas colaboradoras (cuentas reales
-- confirmadas), identificadas como tales, en el mismo cuadro de búsqueda.
--
-- coches.empresa_id sigue apuntando solo al catálogo libre "empresas" (sigue
-- siendo simple información, sin ninguna implicación de visibilidad — eso
-- no cambia). Para no mezclar dos conceptos distintos en una misma columna
-- (rompería la separación de seguridad de las migraciones 0028-0030), se
-- añade una columna independiente para la colaboradora real, igual que ya
-- existe en presupuestos. Son mutuamente excluyentes: cada coche usa como
-- mucho una de las dos.
--
-- Esta columna es puramente informativa: no se referencia desde ninguna
-- política RLS (a propósito, para no repetir el ciclo de recursión de la
-- 0033/0036).

alter table public.coches add column empresa_colaboradora_id uuid references auth.users(id);
