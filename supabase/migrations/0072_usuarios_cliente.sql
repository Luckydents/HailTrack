-- Usuarios Cliente (fase A): enlaces entre presupuestos/clientes-catálogo y la
-- cuenta de usuario del cliente.
-- - presupuestos.cliente_usuario_id: el usuario Cliente para quien es el
--   presupuesto (lo ve en su pantalla reducida).
-- - clientes.usuario_id: ata una ficha de cliente catálogo a su cuenta de usuario.
alter table public.presupuestos
  add column if not exists cliente_usuario_id uuid references auth.users(id);
alter table public.clientes
  add column if not exists usuario_id uuid references auth.users(id);
