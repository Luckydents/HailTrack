-- País del vehículo (para el modelo de matrícula). Campo opcional en la ficha
-- del vehículo, se rellena al crear el presupuesto y en la ficha de reparación.
alter table public.vehiculos add column if not exists pais text;
