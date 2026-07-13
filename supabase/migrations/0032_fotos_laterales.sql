-- Instrucción 5: fotos de lateral izquierdo/derecho, en ficha de
-- presupuesto y de reparación. Se reutiliza la tabla "adjuntos" ya
-- existente (galería con descripción, eliminar, etc.) en vez de columnas
-- de array de URLs: una columna "categoria" separa estas fotos de los
-- adjuntos generales, sin duplicar la lógica de subida/borrado.

alter table public.adjuntos add column categoria text
  check (categoria in ('lateral_izquierdo', 'lateral_derecho'));
