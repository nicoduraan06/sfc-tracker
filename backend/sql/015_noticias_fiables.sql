-- Noticias: solo es "oficial" (traspaso) lo que cuenta un medio fiable.
-- Corrige las que ya estaban guardadas como traspaso desde blogs.

update noticias set tipo = 'rumor'
where tipo = 'fichaje'
  and lower(coalesce(fuente, '')) not in ('marca', 'mundo deportivo', 'estadio deportivo', 'sevilla fc');

-- La de Lukebakio no era un traspaso del Sevilla
update noticias set tipo = 'general'
where titulo ilike '%ingresa un millón%Lukebakio%';
