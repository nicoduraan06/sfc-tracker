-- 045 · Ventas con precio, MVP que cierra antes, logros que no se pierden y
-- tiradas gratis que cuentan para la mejorada. Se puede ejecutar más de una vez.

-- 1. Mercado: una venta es una salida con traspaso, y se guarda el precio
alter table fichajes drop constraint if exists fichajes_tipo_check;
alter table fichajes add constraint fichajes_tipo_check
  check (tipo in ('fichaje', 'cesion', 'venta', 'salida', 'salida_cedido', 'renovacion'));
alter table fichajes add column if not exists importe numeric;  -- en millones de euros
alter table fichajes add column if not exists importe_prensa boolean not null default false;

-- 2. Gachapón: todas las tiradas menos las propias mejoradas cuentan para la siguiente
create or replace function tiradas_que_cuentan(p_usuario uuid) returns int
language sql stable set search_path = public as $$
  select count(*)::int from tiradas where usuario_id = p_usuario and not mejorada
$$;
revoke all on function tiradas_que_cuentan(uuid) from public, anon, authenticated;

create or replace function mejoradas_disponibles(p_usuario uuid) returns int
language sql stable set search_path = public as $$
  select greatest(0, tiradas_que_cuentan(p_usuario) / 20
    - (select count(*)::int from tiradas where usuario_id = p_usuario and mejorada))
$$;

create or replace function estado_gachapon() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'saldo', coalesce((select saldo from monederos where usuario_id = auth.uid()), 0),
    'precio', 50,
    'gratis', not exists (
      select 1 from tiradas
      where usuario_id = auth.uid() and gratis
        and (creado_en at time zone 'Europe/Madrid')::date = hoy_madrid()
    ),
    -- Tiradas mejoradas guardadas y cuántas faltan para la siguiente
    'mejoradas', mejoradas_disponibles(auth.uid()),
    'seguro', 20 - (tiradas_que_cuentan(auth.uid()) % 20)
  );
$$;
drop function if exists tiradas_de_pago(uuid);

-- 3. MVP: la votación puede cerrarse antes de las 5 h, y se guarda también el
-- mejor del partido según FotMob (backend/sync_mvp.py)
create table if not exists mvp_resultados (
  partido_id uuid primary key references partidos(id) on delete cascade,
  cerrado_en timestamptz,
  oficial jsonb  -- {nombre, equipo, nota, del_sevilla}
);
alter table mvp_resultados enable row level security;
revoke all on mvp_resultados from anon, authenticated;
grant all on mvp_resultados to service_role;

-- Cierra si, con el partido acabado, ya han votado todos; o, desde una hora
-- después del final (3 h tras empezar), el 80 % de los que participan (hicieron
-- la porra del partido o han votado algún MVP en el último mes), con 3 votos como mínimo
create or replace function cerrar_mvp(p_partido uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  p partidos%rowtype;
  v_votos int;
  v_todos int;
  v_participan int;
begin
  select * into p from partidos where id = p_partido;
  if p.id is null or p.estado <> 'finalizado' then return false; end if;
  if exists (select 1 from mvp_resultados where partido_id = p_partido and cerrado_en is not null) then return true; end if;
  select count(*) into v_votos from mvp_votos where partido_id = p_partido;
  select count(*) into v_todos from usuarios;
  select count(*) into v_participan from (
    select usuario_id from porras where partido_id = p_partido
    union
    select usuario_id from mvp_votos where votado_en > now() - interval '30 days'
  ) x;
  if v_votos >= 3 and (v_votos >= v_todos
      or (now() > p.fecha + interval '3 hours' and v_votos >= ceil(0.8 * v_participan))) then
    insert into mvp_resultados (partido_id, cerrado_en) values (p_partido, now())
    on conflict (partido_id) do update set cerrado_en = coalesce(mvp_resultados.cerrado_en, now());
    return true;
  end if;
  return false;
end;
$$;

create or replace function estado_mvp(p_usuario uuid, p_partido uuid) returns json
language sql stable security definer set search_path = public as $$
  with base as (
    select
      now() < p.fecha + interval '5 hours' and r.cerrado_en is null as abierta,
      coalesce(r.cerrado_en, p.fecha + interval '5 hours') as cierra,
      r.oficial,
      (select jugador from mvp_votos where usuario_id = p_usuario and partido_id = p.id) as mi_voto
    from partidos p left join mvp_resultados r on r.partido_id = p.id
    where p.id = p_partido
  )
  select json_build_object(
    'abierta', b.abierta,
    'cierra', b.cierra,
    'miVoto', b.mi_voto,
    -- Como los votos: no se enseña antes de votar, para no influir
    'oficial', case when b.mi_voto is not null or not b.abierta then b.oficial end,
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

create or replace function votar_mvp(p_usuario uuid, p_partido uuid, p_jugador text) returns json
language plpgsql security definer set search_path = public as $$
begin
  if not exists (
    select 1 from partidos p left join mvp_resultados r on r.partido_id = p.id
    where p.id = p_partido and now() < p.fecha + interval '5 hours' and r.cerrado_en is null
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
  perform cerrar_mvp(p_partido);

  return estado_mvp(p_usuario, p_partido);
end;
$$;

revoke all on function cerrar_mvp(uuid) from public, anon, authenticated;
revoke all on function estado_mvp(uuid, uuid) from public, anon, authenticated;
revoke all on function votar_mvp(uuid, uuid, text) from public, anon, authenticated;
grant execute on function cerrar_mvp(uuid) to service_role;
grant execute on function estado_mvp(uuid, uuid) to service_role;
grant execute on function votar_mvp(uuid, uuid, text) to service_role;

-- 4. Logros: la racha de ahora (para el progreso) y lo que ya se ganó no se
-- pierde por quitar la foto, salir de una liga o que haya cartas nuevas
create table if not exists logros_marcas (
  usuario_id uuid not null references usuarios(id) on delete cascade,
  dato text not null,
  valor int not null,
  primary key (usuario_id, dato)
);
alter table logros_marcas enable row level security;
revoke all on logros_marcas from anon, authenticated;

do $do$
declare f text; nueva text;
begin
  if to_regprocedure('contar_logros()') is null then
    alter function mis_logros() rename to contar_logros;
  end if;
  select pg_get_functiondef('contar_logros()'::regprocedure) into f;
  if f not like '%rachaActual%' then
    nueva := replace(f, $x$    'boletos', (select count(*) from aciertos),$x$,
      $x$    'rachaActual', (select count(*) from mias where n > coalesce((select max(n) from mias where puntos = 0), 0)),
    'boletos', (select count(*) from aciertos),$x$);
    -- Una porra cuenta con boletos o ya puntuada: no los pronósticos sueltos del
    -- sistema antiguo para partidos que aún no han llegado
    nueva := replace(nueva, $x$    'porras', (select count(*) from porras where usuario_id = (select id from yo)),$x$,
      $x$    'porras', (select count(*) from porras po where usuario_id = (select id from yo)
                 and (puntos_obtenidos is not null or exists (select 1 from boletos b where b.porra_id = po.id))),$x$);
    if nueva not like '%rachaActual%' or nueva not like '%b.porra_id = po.id%' then
      raise exception 'contar_logros ha cambiado: no se encuentra el sitio';
    end if;
    execute nueva;
  end if;
end $do$;
revoke all on function contar_logros() from public, anon, authenticated;

create or replace function mis_logros() returns json
language plpgsql security definer set search_path = public as $$
declare
  yo uuid := auth.uid();
  c jsonb := contar_logros()::jsonb;
begin
  if c is null then return null; end if;
  c := c || jsonb_build_object('album', ((c->>'totalCartas')::int > 0 and (c->>'cartas')::int >= (c->>'totalCartas')::int)::int);
  insert into logros_marcas (usuario_id, dato, valor)
  select yo, d, (c->>d)::int from unnest(array['foto', 'ligas', 'reunidos', 'paginas', 'album']) d where (c->>d)::int > 0
  on conflict (usuario_id, dato) do update set valor = excluded.valor where logros_marcas.valor < excluded.valor;
  select c || coalesce(jsonb_object_agg(dato, valor), '{}') into c from logros_marcas where usuario_id = yo;
  -- El progreso del álbum son las cartas; completo una vez, completo siempre
  return c || jsonb_build_object('album', case when (c->>'album')::int = 1 then c->'totalCartas' else c->'cartas' end);
end;
$$;
revoke all on function mis_logros() from public, anon;
grant execute on function mis_logros() to authenticated;
