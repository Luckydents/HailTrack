-- Instrucción 1.4: nombre comercial opcional en el perfil, para mostrar en
-- el encabezado visual del PDF de presupuesto sin sustituir los datos
-- fiscales (que siguen siendo obligatorios y visibles siempre). La
-- numeración de presupuestos sigue basándose en nombre_fiscal, no cambia.

alter table public.profiles add column nombre_comercial text;
alter table public.profiles add column mostrar_nombre_comercial boolean not null default false;
