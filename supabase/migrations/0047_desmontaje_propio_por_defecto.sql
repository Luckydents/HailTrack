-- desmontaje_propio no tenía valor por defecto, así que las reparaciones creadas
-- desde un presupuesto (que no lo pasan) quedaban a NULL.
--
-- La fórmula de calculo.ts trata el NULL como "no es propio" y por tanto RESTA el
-- desmontaje antes de aplicar el porcentaje:
--
--   50% x (289,85 - 149,99) = 69,93   en vez de   50% x 289,85 = 144,93
--
-- El formulario de reparación nueva sí lo ponía a true; el resto de caminos, no.
-- Es un error de dinero: infravalora lo que hay que facturar.

alter table public.reparaciones alter column desmontaje_propio set default true;

-- Las filas ya creadas con NULL: el desmontaje se considera propio, que es el
-- valor con el que trabaja el formulario cuando el usuario no toca nada.
update public.reparaciones set desmontaje_propio = true where desmontaje_propio is null;
