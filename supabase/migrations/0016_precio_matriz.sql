-- Go-live paso 3/8: matriz de precios para presupuestos.
--
-- Se guarda como HORAS por panel (precio de la tabla del documento / 80€/h),
-- no como precio. Así una sola matriz sirve para cualquier tarifa_hora:
-- precio = horas × tarifa_hora_del_usuario. Simplificación deliberada frente
-- al precio_matriz.empresa_id del documento (ver plan de ejecución).
-- Cantidades intermedias se interpolan en el código (src/lib/precioMatriz.ts),
-- no aquí.

create table public.precio_matriz (
  id        uuid primary key default gen_random_uuid(),
  tamano    text not null check (tamano in ('S', 'M', 'L', 'XL')),
  cantidad  int not null check (cantidad > 0),
  horas     numeric not null check (horas >= 0),
  unique (tamano, cantidad)
);

alter table public.precio_matriz enable row level security;

create policy "precio_matriz_select_authenticated" on public.precio_matriz
  for select
  using (auth.uid() is not null);

create policy "precio_matriz_admin_write" on public.precio_matriz
  for all
  using (public.es_admin())
  with check (public.es_admin());

insert into public.precio_matriz (tamano, cantidad, horas) values
('S', 1, 0.42),
('M', 1, 0.505),
('L', 1, 0.560875),
('XL', 1, 0.7645),
('S', 10, 1.328125),
('M', 10, 1.707875),
('L', 10, 2.029125),
('XL', 10, 2.727625),
('S', 20, 1.87825),
('M', 20, 2.474125),
('L', 20, 3.0145),
('XL', 20, 4.0125),
('S', 30, 2.300375),
('M', 30, 3.075875),
('L', 30, 3.8075),
('XL', 30, 5.03225),
('S', 40, 2.656375),
('M', 40, 3.59125),
('L', 40, 4.497875),
('XL', 40, 5.911),
('S', 50, 2.969875),
('M', 50, 4.050625),
('L', 50, 5.12125),
('XL', 50, 6.698125),
('S', 100, 4.2),
('M', 100, 5.896),
('L', 100, 7.68725),
('XL', 100, 9.885625),
('S', 200, 5.93975),
('M', 200, 8.601),
('L', 200, 11.592125),
('XL', 200, 14.61025),
('S', 300, 7.274625),
('M', 300, 10.738375),
('L', 300, 14.7725),
('XL', 300, 18.37275),
('S', 400, 8.4),
('M', 400, 12.576),
('L', 400, 17.562125),
('XL', 400, 21.622375),
('S', 500, 9.3915),
('M', 500, 14.21925),
('L', 500, 20.094875),
('XL', 500, 24.537875);
