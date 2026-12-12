-- 024: MVP del partido
--
-- Cuando queda poco para el final (minuto 80) se abre la votación del mejor
-- jugador del Sevilla, y se cierra 5 h después de empezar el partido (unas 3
-- tras el final). Los candidatos los elige el servidor de la web con las estadísticas de ESPN
-- (lib/mvp.ts): los más destacados y todos los que marcan.
--
-- Un voto por persona y partido; se puede cambiar mientras esté abierta. Todo
-- pasa por el servidor (/api/mvp): nadie puede leer qué ha votado cada uno ni
-- escribir en las tablas. Solo se enseñan los totales, y después de votar.

create table if not exists mvp_candidatos (
  partido_id uuid not null references partidos(id) on delete cascade,
  jugador text not null,                                        -- id del jugador en ESPN
  jugador_id uuid references jugadores(id) on delete set null,  -- su ficha, si está
  nombre text not null,
  dorsal text,
  motivo text not null,                                         -- "2 goles · 1 asistencia"
  orden int not null,
  primary key (partido_id, jugador)
);

create table if not exists mvp_votos (
  usuario_id uuid not null references usuarios(id) on delete cascade,
  partido_id uuid not null,
  jugador text not null,
  votado_en timestamptz not null default now(),
  primary key (usuario_id, partido_id),
  foreign key (partido_id, jugador) references mvp_candidatos(partido_id, jugador) on delete cascade
);

create index if not exists mvp_votos_candidato on mvp_votos (partido_id, jugador);

alter table mvp_candidatos enable row level security;
alter table mvp_votos enable row level security;
revoke all on mvp_candidatos from anon, authenticated;
revoke all on mvp_votos from anon, authenticated;

-- La votación de un partido vista por un usuario (o por nadie: p_usuario null).
-- Los votos de cada candidato solo van si ya ha votado o si está cerrada.
create or replace function estado_mvp(p_usuario uuid, p_partido uuid)
returns json
language sql
stable
security definer
set search_path = public
as $$
  with base as (
    select
      now() < p.fecha + interval '5 hours' as abierta,
      p.fecha + interval '5 hours' as cierra,
      (select jugador from mvp_votos where usuario_id = p_usuario and partido_id = p.id) as mi_voto
    from partidos p
    where p.id = p_partido
  )
  select json_build_object(
    'abierta', b.abierta,
    'cierra', b.cierra,
    'miVoto', b.mi_voto,
    'total', (select count(*) from mvp_votos where partido_id = p_partido),
    'candidatos', coalesce((
      select json_agg(json_build_object(
        'id', c.jugador,
        'nombre', coalesce(j.nombre, c.nombre),
        'dorsal', c.dorsal,
        'foto', j.foto_url,
        'motivo', c.motivo,
        'votos', case when b.mi_voto is not null or not b.abierta then
          (select count(*) from mvp_votos v where v.partido_id = c.partido_id and v.jugador = c.jugador)
        end
      ) order by c.orden, c.nombre)
      from mvp_candidatos c
      left join jugadores j on j.id = c.jugador_id
      where c.partido_id = p_partido
    ), '[]'::json)
  )
  from base b
$$;

create or replace function votar_mvp(p_usuario uuid, p_partido uuid, p_jugador text)
returns json
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from partidos where id = p_partido and now() < fecha + interval '5 hours'
  ) then
    raise exception 'La votación ya está cerrada';
  end if;
  if not exists (select 1 from mvp_candidatos where partido_id = p_partido and jugador = p_jugador) then
    raise exception 'Ese jugador no está en la votación';
  end if;

  insert into mvp_votos (usuario_id, partido_id, jugador)
  values (p_usuario, p_partido, p_jugador)
  on conflict (usuario_id, partido_id)
    do update set jugador = excluded.jugador, votado_en = now();

  return estado_mvp(p_usuario, p_partido);
end;
$$;

revoke all on function estado_mvp(uuid, uuid) from public, anon, authenticated;
revoke all on function votar_mvp(uuid, uuid, text) from public, anon, authenticated;
grant execute on function estado_mvp(uuid, uuid) to service_role;
grant execute on function votar_mvp(uuid, uuid, text) to service_role;
