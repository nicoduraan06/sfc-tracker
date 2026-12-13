-- Resumen de temporada (tipo Wrapped): todo lo de cada uno en la temporada que
-- acaba de terminar. Sale al jugarse la jornada 38 de LaLiga.

-- Temporada del resumen: la última con las 38 jornadas de LaLiga jugadas
create or replace function public.resumen_temporada_lista()
returns table (temporada_id uuid, nombre text, fin timestamptz)
language sql stable security definer set search_path = public
as $$
  select t.id, t.nombre, max(p.fecha)
  from temporadas t
  join partidos p on p.temporada_id = t.id and p.competicion <> 'Amistoso' and p.estado = 'finalizado'
  group by t.id, t.nombre, t.fecha_inicio
  having count(*) filter (where p.competicion = 'Primera Division') >= 38
  order by t.fecha_inicio desc
  limit 1;
$$;

-- p_temporada solo para probarlo con una temporada a medias
create or replace function public.mi_resumen(p_temporada uuid default null)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  yo uuid := auth.uid();
  t record;
  desde timestamptz;
  hasta timestamptz;
  v_porra jsonb; v_liga jsonb; v_boleto jsonb; v_casi jsonb; v_fetiche jsonb;
  v_mvp jsonb; v_bil jsonb; v_sevilla jsonb; v_temp jsonb;
begin
  if yo is null then
    return null;
  end if;
  if p_temporada is null then
    select r.temporada_id as id, r.nombre, r.fin into t from resumen_temporada_lista() r;
  else
    select tt.id, tt.nombre, coalesce(max(p.fecha), now()) as fin into t
    from temporadas tt left join partidos p on p.temporada_id = tt.id and p.estado = 'finalizado'
    where tt.id = p_temporada group by tt.id, tt.nombre;
  end if;
  if not found then
    return null;
  end if;
  select fecha_inicio - interval '60 days', t.fin + interval '30 days' into desde, hasta from temporadas where id = t.id;

  -- Porra: partidos jugados, puntos, exactos, mejor partido y racha puntuando
  with partidos_t as (
    select p.* from partidos p
    where p.temporada_id = t.id and p.competicion <> 'Amistoso' and p.estado = 'finalizado'
      and p.fecha >= (select created_at from usuarios where id = yo)
  ), mias as (
    select pa.id, pa.fecha, pa.rival, pa.goles_sevilla, pa.goles_rival, pa.es_local, pr.puntos_obtenidos as puntos, pr.exacto
    from partidos_t pa left join porras pr on pr.partido_id = pa.id and pr.usuario_id = yo
  ), islas as (
    select coalesce(puntos, 0) > 0 as puntua,
      row_number() over (order by fecha) - row_number() over (partition by coalesce(puntos, 0) > 0 order by fecha) as g
    from mias
  )
  select jsonb_build_object(
    'posibles', (select count(*) from mias),
    'jugadas', (select count(*) from mias where puntos is not null),
    'puntos', (select coalesce(sum(puntos), 0) from mias),
    'exactos', (select count(*) from mias where exacto),
    'racha', (select coalesce(max(n), 0) from (select count(*) n from islas where puntua group by g) x),
    'mejor', (select jsonb_build_object('rival', rival, 'puntos', puntos, 'goles_sevilla', goles_sevilla,
                'goles_rival', goles_rival, 'es_local', es_local)
              from mias where puntos > 0 order by puntos desc, fecha desc limit 1)
  ) into v_porra;

  -- Liga (la que más gente tiene): clasificación de toda la temporada
  with mi_liga as (
    select l.id, l.nombre from ligas l join liga_miembros m on m.liga_id = l.id and m.usuario_id = yo
    order by (select count(*) from liga_miembros x where x.liga_id = l.id) desc, l.created_at
    limit 1
  ), tabla as (
    select m.usuario_id, u.nombre, coalesce(sum(pr.puntos_obtenidos), 0) as puntos
    from mi_liga l
    join liga_miembros m on m.liga_id = l.id
    join usuarios u on u.id = m.usuario_id
    left join partidos pa on pa.temporada_id = t.id and pa.competicion <> 'Amistoso'
      and pa.estado = 'finalizado' and pa.fecha >= m.unido_en
    left join porras pr on pr.partido_id = pa.id and pr.usuario_id = m.usuario_id
    group by m.usuario_id, u.nombre
  ), puestos as (
    select *, rank() over (order by puntos desc) as puesto from tabla
  )
  select case when l.id is null then null else jsonb_build_object(
    'nombre', l.nombre,
    'miembros', (select count(*) from puestos),
    'puesto', (select puesto from puestos where usuario_id = yo),
    'puntos', (select puntos from puestos where usuario_id = yo),
    'rival', (select jsonb_build_object('nombre', o.nombre, 'diferencia', o.puntos - me.puntos)
              from puestos o, puestos me
              where me.usuario_id = yo and o.usuario_id <> yo
              order by abs(o.puntos - me.puntos), o.puntos desc limit 1),
    'rondas_ganadas', (select count(*) from ronda_resultados rr join rondas r on r.id = rr.ronda_id
                       where rr.liga_id = l.id and rr.usuario_id = yo and rr.posicion = 1
                         and r.inicio between desde and hasta)
  ) end into v_liga
  from (select 1) uno left join mi_liga l on true;

  -- Boletos: el mejor ganado y la combinada que se escapó por una sola
  with mis_boletos as (
    select b.*, coalesce((b.directo->>'cuota')::numeric, b.cuota) as cuota_final, pa.rival, pa.fecha
    from boletos b
    join porras pr on pr.id = b.porra_id and pr.usuario_id = yo
    join partidos pa on pa.id = pr.partido_id and pa.temporada_id = t.id
    where b.ganado is not null
  )
  select
    (select jsonb_build_object('cuota', cuota_final, 'apuesta', apuesta, 'ganado', ganado, 'rival', rival,
              'selecciones', selecciones, 'aciertos', aciertos)
     from mis_boletos where ganado > apuesta order by cuota_final desc, ganado desc limit 1),
    (select jsonb_build_object('cuota', cuota_final, 'apuesta', apuesta, 'rival', rival,
              'selecciones', selecciones, 'aciertos', aciertos)
     from mis_boletos
     where ganado = 0 and jsonb_array_length(selecciones) >= 2
       and (select count(*) from jsonb_array_elements(coalesce(aciertos, '[]')) e where e = 'false'::jsonb) = 1
     order by cuota_final desc limit 1)
  into v_boleto, v_casi;

  -- Jugador fetiche: al que más veces elegiste como goleador
  with elegidos as (
    select distinct pa.id as partido_id, s->>'opcion' as jugador_id, pa.hechos
    from porras pr
    join partidos pa on pa.id = pr.partido_id and pa.temporada_id = t.id and pa.estado = 'finalizado'
    join boletos b on b.porra_id = pr.id
    cross join lateral jsonb_array_elements(b.selecciones) s
    where pr.usuario_id = yo and s->>'mercado' in ('goleador', 'marca_o_asiste')
    union
    select pa.id, pr.goleador_id::text, pa.hechos
    from porras pr join partidos pa on pa.id = pr.partido_id and pa.temporada_id = t.id and pa.estado = 'finalizado'
    where pr.usuario_id = yo and pr.goleador_id is not null
  ), cuenta as (
    select jugador_id, count(*) as veces,
      count(*) filter (where coalesce((hechos->'jugadores'->jugador_id->>'goles')::int, 0) > 0) as marco
    from elegidos group by jugador_id
  )
  select jsonb_build_object('id', c.jugador_id, 'nombre', j.nombre, 'foto', j.foto_url, 'veces', c.veces, 'marco', c.marco)
  into v_fetiche
  from cuenta c join jugadores j on j.id::text = c.jugador_id
  order by c.veces desc, c.marco desc limit 1;

  -- MVP: cuántas veces votaste lo mismo que la mayoría y a quién más
  with votos_t as (
    select v.* from mvp_votos v join partidos pa on pa.id = v.partido_id and pa.temporada_id = t.id
  ), recuento as (
    select partido_id, jugador, count(*) n, max(count(*)) over (partition by partido_id) as top
    from votos_t group by partido_id, jugador
  ), mios as (
    select v.partido_id, v.jugador, c.nombre from votos_t v
    join mvp_candidatos c on c.partido_id = v.partido_id and c.jugador = v.jugador
    where v.usuario_id = yo
  )
  select case when (select count(*) from mios) = 0 then null else jsonb_build_object(
    'votos', (select count(*) from mios),
    'coincidencias', (select count(*) from mios m join recuento r on r.partido_id = m.partido_id
                      and r.jugador = m.jugador and r.n = r.top),
    'favorito', (select jsonb_build_object('nombre', nombre, 'veces', count(*)) from mios
                 group by nombre order by count(*) desc limit 1)
  ) end into v_mvp;

  -- Bilardines y cartas
  select jsonb_build_object(
    'ganados', (select coalesce(sum(cantidad), 0) from movimientos
                where usuario_id = yo and cantidad > 0 and creado_en between desde and hasta),
    'tiradas', (select count(*) from tiradas where usuario_id = yo and creado_en between desde and hasta),
    'mejor_carta', (select jsonb_build_object('id', c.id, 'nombre', c.nombre, 'subtitulo', c.subtitulo, 'rareza', c.rareza)
                    from tiradas ti join cartas c on c.id = ti.carta_id
                    where ti.usuario_id = yo and ti.creado_en between desde and hasta
                    order by array_position(array['mítica','legendaria','épica','muy rara','rara','común'], c.rareza),
                             ti.creado_en desc
                    limit 1),
    'album', (select count(distinct cu.carta_id) from cartas_usuario cu join cartas c on c.id = cu.carta_id and c.activa
              where cu.usuario_id = yo),
    'album_total', (select count(*) from cartas where activa)
  ) into v_bil;

  -- El Sevilla de la temporada
  with ps as (
    select * from partidos where temporada_id = t.id and competicion <> 'Amistoso' and estado = 'finalizado'
  ), goles as (
    select e.jugador_id, sum(e.goles) as goles from estadisticas_jugador e where e.temporada_id = t.id
    group by e.jugador_id
  )
  select jsonb_build_object(
    'puesto', (select posicion from clasificacion_historico where temporada_id = t.id and equipo ilike '%sevilla%'
               order by partidos_jugados desc limit 1),
    'ganados', (select count(*) from ps where goles_sevilla > goles_rival),
    'empatados', (select count(*) from ps where goles_sevilla = goles_rival),
    'perdidos', (select count(*) from ps where goles_sevilla < goles_rival),
    'goleador', (select jsonb_build_object('nombre', j.nombre, 'foto', j.foto_url, 'goles', g.goles)
                 from goles g join jugadores j on j.id = g.jugador_id where g.goles > 0
                 order by g.goles desc limit 1),
    'mejor_partido', (select jsonb_build_object('rival', rival, 'goles_sevilla', goles_sevilla, 'goles_rival', goles_rival,
                        'es_local', es_local, 'competicion', competicion, 'fecha', fecha)
                      from ps where goles_sevilla > goles_rival
                      order by goles_sevilla - goles_rival desc, goles_sevilla desc, fecha desc limit 1)
  ) into v_sevilla;

  select jsonb_build_object('acierto', acierto) into v_temp
  from porras_temporada where usuario_id = yo and temporada_id = t.id;

  return jsonb_build_object(
    'temporada', t.nombre,
    'nombre', (select nombre from usuarios where id = yo),
    'porra', v_porra, 'liga', v_liga, 'boleto', v_boleto, 'casi', v_casi, 'fetiche', v_fetiche,
    'mvp', v_mvp, 'bilardines', v_bil, 'sevilla', v_sevilla, 'porra_temporada', v_temp
  );
end;
$$;

revoke all on function public.mi_resumen(uuid) from public, anon;
grant execute on function public.mi_resumen(uuid) to authenticated;
grant execute on function public.resumen_temporada_lista() to anon, authenticated;
