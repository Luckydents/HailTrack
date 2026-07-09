-- Políticas de acceso para el bucket de Storage "documentos"
-- Requisito previo (hazlo tú desde el Dashboard, no se puede por SQL):
--   Storage > New bucket > nombre: documentos > Public bucket: NO (privado)
-- Luego ejecuta este script en el SQL Editor.

create policy "documentos_all_authenticated" on storage.objects
  for all
  using (bucket_id = 'documentos' and auth.uid() is not null)
  with check (bucket_id = 'documentos' and auth.uid() is not null);
