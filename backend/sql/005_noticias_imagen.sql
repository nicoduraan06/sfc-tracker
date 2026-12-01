-- Noticias: imagen de portada y categorías nuevas.
-- Ejecutar una vez en Supabase: SQL Editor -> New query -> pegar -> Run.

-- Imagen de portada de cada noticia (la que publica el propio medio en su RSS)
alter table noticias add column if not exists imagen text;

-- Categorías: además de fichaje, rumor, lesión y general, ahora también
-- partido, club y cantera
alter table noticias drop constraint if exists noticias_tipo_check;
alter table noticias add constraint noticias_tipo_check
  check (tipo in ('fichaje', 'rumor', 'lesion', 'partido', 'club', 'cantera', 'general'));
