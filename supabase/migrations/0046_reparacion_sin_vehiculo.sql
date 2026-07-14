-- Corrección de modelo: el vehículo de una reparación lo DETERMINA el
-- presupuesto enlazado, no al revés.
--
-- Enlazar un presupuesto trae consigo su coche: marca, modelo, matrícula, fotos.
-- Desenlazarlo se los lleva. Es lo que hace útil la función: si te equivocaste de
-- presupuesto, la ficha se había llenado con los datos del coche equivocado y hay
-- que poder soltarlos y enlazar otro, sea de la matrícula que sea.
--
-- Por eso una reparación puede quedarse temporalmente SIN vehículo: justo después
-- de desenlazar, y hasta que se enlaza otro presupuesto o se teclean los datos a
-- mano (presupuesto externo).
--
-- Lo que NO se va al desenlazar son las observaciones y los adjuntos de la ficha:
-- los escribe el técnico delante del coche, en tiempo real, así que siempre son
-- válidos. Por eso cuelgan de reparacion_id y no del vehículo.

alter table public.reparaciones alter column vehiculo_id drop not null;

-- Y si un vehículo desaparece, la reparación no se va con él: se queda sin coche,
-- que es un estado legítimo. Antes era ON DELETE CASCADE, heredado de cuando la
-- reparación ERA el coche.
alter table public.reparaciones drop constraint if exists reparaciones_vehiculo_id_fkey;
alter table public.reparaciones
  add constraint reparaciones_vehiculo_id_fkey
  foreign key (vehiculo_id) references public.vehiculos(id) on delete set null;
