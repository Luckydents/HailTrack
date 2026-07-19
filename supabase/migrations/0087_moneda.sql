-- Moneda: el usuario elige su moneda general en el perfil y cada presupuesto
-- puede cambiarla individualmente (se transfiere a la ficha de reparación al
-- crearla). Los importes se guardan en euros y se convierten al mostrar.
alter table public.profiles add column if not exists moneda text not null default 'EUR';
alter table public.presupuestos add column if not exists moneda text not null default 'EUR';
