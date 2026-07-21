-- Endurecimiento: las funciones de trigger no deben ser invocables directamente
-- por clientes (los triggers las ejecutan con privilegios del owner, sin
-- depender de EXECUTE). Se revoca a public/anon/authenticated.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.generar_num_presupuesto() from public, anon, authenticated;
revoke execute on function public.generar_num_factura() from public, anon, authenticated;
