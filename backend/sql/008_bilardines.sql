-- Bilardines: la moneda de PÍSALO.
--
-- * Cada usuario tiene un saldo único (monederos) y un historial (movimientos).
-- * Solo el servidor mueve Bilardines: los usuarios pueden ver lo suyo, nunca
--   escribirlo.
-- * Se ganan:
--     - al cerrar cada ronda, el podio de cada liga. El premio depende de los
--       jugadores ACTIVOS de la liga (los que hicieron al menos 3 porras de la
--       ronda): 1º = 10 x activos, 2º = 6 x activos, 3º = 3 x activos (tope 15).
--       Con 2 activos solo cobra el 1º, con 3-4 el 1º y el 2º, con 5+ el podio.
--       Los empatados cobran los dos el premio de ese puesto.
--     - +10 por cada porra exacta (una vez, aunque estés en varias ligas).
--
-- Ejecutar una vez en Supabase: SQL Editor -> New query -> pegar -> Run.

-- 1. Tablas -------------------------------------------------------------------

create table if not exists monederos (
  usuario_id uuid primary key references usuarios(id) on delete cascade,
  saldo int not null default 0 check (saldo >= 0)
);

create table if not exists movimientos (
  id bigint generated always as identity primary key,
  usuario_id uuid not null references usuarios(id) on delete cascade,
  cantidad int not null,                 -- positivo = gana, negativo = gasta
  tipo text not null,                    -- 'ronda', 'exacta', 'tirada', 'repetida'...
  descripcion text not null,
  clave text not null,                   -- evita pagar dos veces lo mismo
  creado_en timestamptz not null default now(),
  unique (usuario_id, clave)
);

create index if not exists movimientos_usuario on movimientos (usuario_id, creado_en desc);

alter table monederos enable row level security;
alter table movimientos enable row level security;

drop policy if exists "mi monedero" on monederos;
create policy "mi monedero" on monederos for select to authenticated using (usuario_id = auth.uid());

drop policy if exists "mis movimientos" on movimientos;
create policy "mis movimientos" on movimientos for select to authenticated using (usuario_id = auth.uid());

-- Todos los usuarios tienen monedero (los nuevos lo reciben con su primer movimiento)
insert into monederos (usuario_id) select id from usuarios on conflict do nothing;

-- 2. Mover Bilardines (solo servidor) ------------------------------------------
-- Devuelve true si se ha apuntado; false si esa clave ya estaba pagada.
-- Si el saldo no llega, falla (check saldo >= 0) y no se apunta nada.

create or replace function mover_bilardines(
  p_usuario uuid, p_cantidad int, p_tipo text, p_descripcion text, p_clave text
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into movimientos (usuario_id, cantidad, tipo, descripcion, clave)
  values (p_usuario, p_cantidad, p_tipo, p_descripcion, p_clave)
  on conflict (usuario_id, clave) do nothing;
  if not found then
    return false;
  end if;

  insert into monederos (usuario_id, saldo) values (p_usuario, p_cantidad)
  on conflict (usuario_id) do update set saldo = monederos.saldo + excluded.saldo;
  return true;
end;
$$;

revoke all on function mover_bilardines(uuid, int, text, text, text) from public, anon, authenticated;

-- 3. Premios de una ronda --------------------------------------------------------

create or replace function premio_ronda(p_posicion int, p_activos int)
returns int
language sql
immutable
as $$
  select case
    when p_activos < 2 then 0
    when p_posicion = 1 then 10 * least(p_activos, 15)
    when p_posicion = 2 and p_activos >= 3 then 6 * least(p_activos, 15)
    when p_posicion = 3 and p_activos >= 5 then 3 * least(p_activos, 15)
    else 0
  end;
$$;

create or replace function repartir_ronda(p_ronda uuid)
returns int                      -- número de premios pagados
language plpgsql
security definer
set search_path = public
as $$
declare
  r rondas%rowtype;
  l record;
  f record;
  pagados int := 0;
  premio int;
begin
  select * into r from rondas where id = p_ronda;
  if r.fin is null then
    raise exception 'La ronda % aún no ha terminado', r.numero;
  end if;

  for l in select id, nombre from ligas loop
    for f in
      with activos as (
        select m.usuario_id, c.puntos
        from liga_miembros m
        join lateral puntos_liga_en_ronda(l.id, r.id) c on c.usuario_id = m.usuario_id
        where m.liga_id = l.id
          and (
            select count(*)
            from porras pr
            join partidos pa on pa.id = pr.partido_id
            where pr.usuario_id = m.usuario_id
              and pa.estado = 'finalizado'
              and pa.competicion <> 'Amistoso'
              and pa.fecha >= greatest(r.inicio, m.unido_en)
              and pa.fecha < r.fin
          ) >= 3
      )
      select
        usuario_id,
        rank() over (order by puntos desc) as posicion,
        count(*) over () as total
      from activos
    loop
      premio := premio_ronda(f.posicion::int, f.total::int);
      if premio > 0 and mover_bilardines(
        f.usuario_id,
        premio,
        'ronda',
        format('%sº en %s · ronda %s', f.posicion, l.nombre, r.numero),
        format('ronda:%s:%s', r.id, l.id)
      ) then
        pagados := pagados + 1;
      end if;
    end loop;
  end loop;
  return pagados;
end;
$$;

revoke all on function repartir_ronda(uuid) from public, anon, authenticated;

-- 4. +10 por porra exacta --------------------------------------------------------
-- Solo partidos desde que existen los Bilardines (no es retroactivo).

create or replace function repartir_exactas()
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  p record;
  pagados int := 0;
begin
  for p in
    select pr.usuario_id, pa.id as partido_id, pa.rival
    from porras pr
    join partidos pa on pa.id = pr.partido_id
    where pr.puntos_obtenidos = 3
      and pa.estado = 'finalizado'
      and pa.fecha >= '2026-12-02'
  loop
    if mover_bilardines(
      p.usuario_id, 10, 'exacta', format('Porra exacta vs %s', p.rival), format('exacta:%s', p.partido_id)
    ) then
      pagados := pagados + 1;
    end if;
  end loop;
  return pagados;
end;
$$;

revoke all on function repartir_exactas() from public, anon, authenticated;
