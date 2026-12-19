-- =====================================================================
-- AgendaFlow · 12 · Storage: logos, portadas y fotos de profesionales
-- =====================================================================
-- Ruta obligatoria:  {negocio_id}/logo.webp
--                    {negocio_id}/profesionales/{profesional_id}.webp
-- Lectura pública (son imágenes de marca); escritura solo admins del negocio.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('negocios-media', 'negocios-media', true, 2097152,
        array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

-- Upsert necesita INSERT + SELECT + UPDATE
create policy negocios_media_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'negocios-media'
    and (storage.foldername(name))[1] in (select id::text from private.mis_negocios_admin() as a(id))
  );

create policy negocios_media_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'negocios-media'
    and (storage.foldername(name))[1] in (select id::text from private.mis_negocios_gestionables() as g(id))
  );

create policy negocios_media_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'negocios-media'
    and (storage.foldername(name))[1] in (select id::text from private.mis_negocios_gestionables() as g(id))
  )
  with check (
    bucket_id = 'negocios-media'
    and (storage.foldername(name))[1] in (select id::text from private.mis_negocios_gestionables() as g(id))
  );

create policy negocios_media_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'negocios-media'
    and (storage.foldername(name))[1] in (select id::text from private.mis_negocios_gestionables() as g(id))
  );
