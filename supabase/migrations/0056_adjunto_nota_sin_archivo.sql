-- La descripción breve de la sección "Observaciones y adjuntos" debe poder
-- guardarse como nota suelta, sin necesidad de subir un archivo. Para eso,
-- archivo_url pasa a ser nulable (un adjunto puede ser solo texto).

alter table public.adjuntos
  alter column archivo_url drop not null;
