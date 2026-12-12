-- 023: foto de perfil
--
-- Cada usuario puede poner su foto en lugar de la inicial. Las fotos se guardan
-- en el bucket público "avatares" (imágenes pequeñas, 320x320) y en
-- usuarios.foto va su dirección.
--
-- Solo las sube el servidor (/api/foto), que comprueba la sesión y la imagen:
-- no hay reglas para que un usuario escriba en el bucket ni en la columna.

alter table usuarios add column if not exists foto text;

-- Se ve igual que el nombre (a los demás se les enseña en las ligas)
grant select (foto) on usuarios to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatares', 'avatares', true, 400000, array['image/jpeg'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;
