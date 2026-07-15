-- Extras técnicos por golpe y descuento con nombre.
-- Diseño: docs/superpowers/specs/2026-07-15-presupuesto-golpes-colisiones-design.md
-- Fuente: documento "Extras técnicos.docx".

-- ========================= 1. Extras por línea de golpe (nulables, solo golpes)
-- Los extras se marcan por golpe y su porcentaje se aplica sobre el precio base.
-- El precio final ya incluido el extra se sigue guardando en subtotal_panel.

alter table public.presupuesto_lineas
  add column if not exists extra_aluminio       boolean,
  add column if not exists extra_linea_nervio   text,   -- 'leve' | 'medio' | 'grave' | null
  add column if not exists extra_gpr_only        boolean,
  add column if not exists extra_solo_varilla    boolean,
  add column if not exists extra_estirado        boolean,
  add column if not exists extra_acceso_tecnico  boolean;

-- ==================================== 2. Descuento con nombre en el presupuesto
-- Compra-venta (-20%) y referidos (-5%) son excluyentes; se guarda cuál se
-- eligió para poder reconstruirlo al editar. El % libre sigue en descuento_pct,
-- y el total ya calculado en total_facturar. null = ninguno.

alter table public.presupuestos
  add column if not exists descuento_tipo text;  -- 'compra_venta' | 'referidos' | null
