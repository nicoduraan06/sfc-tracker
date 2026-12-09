-- Últimas cartas legendarias y míticas que han sacado los miembros de una
-- liga (últimos 30 días). Solo lo pueden ver los miembros de la liga.

create or replace function joyas_liga(p_liga uuid)
returns table (
  usuario_id uuid,
  nombre text,
  carta_id text,
  carta_nombre text,
  rareza text,
  tipo text,
  nueva boolean,
  creado_en timestamptz
)
language sql
security definer
stable
set search_path = public
as $$
  select t.usuario_id, u.nombre, c.id, c.nombre, t.rareza, c.tipo, t.nueva, t.creado_en
  from tiradas t
  join liga_miembros m on m.usuario_id = t.usuario_id and m.liga_id = p_liga
  join usuarios u on u.id = t.usuario_id
  join cartas c on c.id = t.carta_id
  where es_miembro(p_liga)
    and t.rareza in ('legendaria', 'mítica')
    and t.creado_en > now() - interval '30 days'
  order by t.creado_en desc
  limit 8;
$$;

revoke all on function joyas_liga(uuid) from public, anon;
grant execute on function joyas_liga(uuid) to authenticated;
