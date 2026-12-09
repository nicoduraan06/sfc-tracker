-- Ranking de coleccionistas de una liga: cuántas cartas distintas tiene cada
-- miembro, cuántas páginas del álbum ha completado y su carta más rara.
-- Solo lo pueden ver los miembros de la liga.

create or replace function coleccion_liga(p_liga uuid)
returns table (
  usuario_id uuid,
  nombre text,
  cartas bigint,
  total bigint,
  paginas bigint,
  mejor_id text,
  mejor_nombre text,
  mejor_rareza text,
  mejor_tipo text
)
language sql
security definer
stable
set search_path = public
as $$
  with miembros as (
    select m.usuario_id, u.nombre
    from liga_miembros m
    join usuarios u on u.id = m.usuario_id
    where m.liga_id = p_liga
      and es_miembro(p_liga)
  ),
  activas as (
    select * from cartas where activa
  ),
  tiene as (
    select cu.usuario_id, a.*
    from cartas_usuario cu
    join activas a on a.id = cu.carta_id
    where cu.usuario_id in (select usuario_id from miembros)
  ),
  por_pagina as (
    select pagina, count(*) as n from activas group by pagina
  ),
  completas as (
    select t.usuario_id, count(*) as paginas
    from (
      select usuario_id, pagina, count(*) as n from tiene group by usuario_id, pagina
    ) t
    join por_pagina p on p.pagina = t.pagina and p.n = t.n
    group by t.usuario_id
  ),
  mejor as (
    select distinct on (usuario_id) usuario_id, id, nombre, rareza, tipo
    from tiene
    order by usuario_id,
      array_position(array['mítica', 'legendaria', 'épica', 'muy rara', 'rara', 'común'], rareza),
      numero
  )
  select
    m.usuario_id,
    m.nombre,
    (select count(*) from tiene t where t.usuario_id = m.usuario_id),
    (select count(*) from activas),
    coalesce(c.paginas, 0),
    b.id, b.nombre, b.rareza, b.tipo
  from miembros m
  left join completas c on c.usuario_id = m.usuario_id
  left join mejor b on b.usuario_id = m.usuario_id
  order by 3 desc, m.nombre;
$$;

revoke all on function coleccion_liga(uuid) from public, anon;
grant execute on function coleccion_liga(uuid) to authenticated;
