-- 025: logros del perfil
--
-- mis_logros() cuenta lo que ha hecho el usuario en la app. Qué logros hay y
-- cuánto pide cada uno está en la web (frontend/src/lib/logros.ts), así se
-- pueden añadir más sin tocar la base de datos. No guarda nada ni da
-- Bilardines: cuenta sobre lo que ya hay, también lo de antes de existir esto.

create or replace function mis_logros()
returns json
language sql
stable
security definer
set search_path = public
as $$
  with yo as (select auth.uid() as id),
  -- Porras ya puntuadas, en orden de partido
  mias as (
    select pr.puntos_obtenidos as puntos, row_number() over (order by pa.fecha, pa.id) as n
    from porras pr join partidos pa on pa.id = pr.partido_id
    where pr.usuario_id = (select id from yo) and pr.puntos_obtenidos is not null
  ),
  -- Rachas sumando puntos: las seguidas comparten el valor de n - orden
  rachas as (
    select count(*) as largo
    from (select n - row_number() over (order by n) as grupo from mias where puntos > 0) x
    group by grupo
  ),
  paginas as (
    select c.pagina, count(*) = count(cu.carta_id) as completa
    from cartas c
    left join cartas_usuario cu on cu.carta_id = c.id and cu.usuario_id = (select id from yo)
    where c.activa
    group by c.pagina
  ),
  -- Hay que dejar a alguien por detrás: ser 2º de 2 no es un podio
  puestos as (
    select r.posicion
    from ronda_resultados r
    where r.usuario_id = (select id from yo) and r.puntos > 0
      and (select count(*) from ronda_resultados o where o.ronda_id = r.ronda_id and o.liga_id = r.liga_id and o.puntos < r.puntos) > 0
  )
  select json_build_object(
    'porras', (select count(*) from porras where usuario_id = (select id from yo)),
    'exactas', (select count(*) from mias where puntos = 3),
    'racha', coalesce((select max(largo) from rachas), 0),
    -- Si ya salió de todas, vale con haber cobrado la misión de entrar en una
    'ligas', greatest(
      (select count(*) from liga_miembros where usuario_id = (select id from yo)),
      (select count(*) from misiones_cobradas where usuario_id = (select id from yo) and mision = 'liga')
    ),
    -- Los que ha reunido en la mayor de las ligas que ha creado
    'reunidos', coalesce((
      select max(n) from (
        select count(*) as n from ligas l join liga_miembros m on m.liga_id = l.id
        where l.creador_id = (select id from yo) group by l.id
      ) x
    ), 0),
    'podios', (select count(*) from puestos where posicion <= 3),
    'victorias', (select count(*) from puestos where posicion = 1),
    'cartas', (select count(*) from cartas_usuario cu join cartas c on c.id = cu.carta_id
               where cu.usuario_id = (select id from yo) and c.activa),
    'totalCartas', (select count(*) from cartas where activa),
    'legendarias', (select count(*) from cartas_usuario cu join cartas c on c.id = cu.carta_id
                    where cu.usuario_id = (select id from yo) and c.rareza = 'legendaria'),
    'miticas', (select count(*) from cartas_usuario cu join cartas c on c.id = cu.carta_id
                where cu.usuario_id = (select id from yo) and c.rareza = 'mítica'),
    'paginas', (select count(*) from paginas where completa),
    'descansos', (select count(distinct partido_id) from descanso_rondas
                  where usuario_id = (select id from yo) and terminada is not null),
    'mejorRonda', coalesce((select max(round(100.0 * puntos / (100 * array_length(juegos, 1)))) from descanso_rondas
                            where usuario_id = (select id from yo) and terminada is not null), 0),
    'trivia', coalesce((select max(aciertos) from descanso_trivia where usuario_id = (select id from yo)), 0),
    'mvps', (select count(*) from mvp_votos where usuario_id = (select id from yo))
  )
  where (select id from yo) is not null
$$;

revoke all on function mis_logros() from public, anon;
grant execute on function mis_logros() to authenticated;
