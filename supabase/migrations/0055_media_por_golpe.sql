-- Fotos y vídeo por golpe (línea de presupuesto): 2 fotos + 1 vídeo.
-- Se guardan las RUTAS en el bucket privado "documentos" (como el resto de *_url).

alter table public.presupuesto_lineas
  add column if not exists foto1_url text,
  add column if not exists foto2_url text,
  add column if not exists video_url text;
