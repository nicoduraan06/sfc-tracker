-- 020 · El Descanso: minijuegos en el descanso de cada partido
-- Durante el descanso se juegan rondas de minijuegos (las que quieras). Cuenta
-- la mejor ronda y se paga en Bilardines al momento: si luego mejoras, solo la
-- diferencia. Tope de 10 por partido (7 por las rondas y 3 por la trivia,
-- que llegará más adelante).
--
-- Que sea el descanso lo comprueba el servidor de la web (/api/descanso)
-- mirando el partido en ESPN, así que estas funciones solo las llama él.
-- Ejecutar entero en el SQL Editor de Supabase.

create table if not exists descanso_rondas (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references usuarios(id) on delete cascade,
  partido_id uuid not null references partidos(id) on delete cascade,
  juegos text[] not null check (array_length(juegos, 1) between 1 and 5),
  empezada timestamptz not null default now(),
  terminada timestamptz,
  puntos int check (puntos between 0 and 500)
);

create index if not exists descanso_rondas_usuario_partido on descanso_rondas (usuario_id, partido_id);

alter table descanso_rondas enable row level security;
revoke all on descanso_rondas from anon, authenticated;

-- Bilardines que da una ronda según sus puntos: 1 por jugarla y hasta 6 más
create or replace function premio_ronda_descanso(p_puntos int, p_maximo int)
returns int
language sql
immutable
as $$
  select least(7, 1 + floor(6.0 * greatest(0, p_puntos) / greatest(1, p_maximo))::int)
$$;

-- Lo que lleva cada usuario en el descanso de un partido
create or replace function estado_descanso(p_usuario uuid, p_partido uuid)
returns json
language sql
stable
security definer
set search_path = public
as $$
  with mejor as (
    select puntos, 100 * array_length(juegos, 1) as maximo
    from descanso_rondas
    where usuario_id = p_usuario and partido_id = p_partido and terminada is not null
    order by premio_ronda_descanso(puntos, 100 * array_length(juegos, 1)) desc, puntos desc
    limit 1
  )
  select json_build_object(
    'rondas', (select count(*) from descanso_rondas
               where usuario_id = p_usuario and partido_id = p_partido and terminada is not null),
    'mejor', (select puntos from mejor),
    'maximo', (select maximo from mejor),
    'ganado', coalesce((select sum(cantidad) from movimientos
                        where usuario_id = p_usuario and clave like 'descanso:' || p_partido || ':%'), 0),
    'tope', 7
  )
$$;

-- Empieza una ronda (máximo 25 por partido, y una cada 20 s)
create or replace function empezar_ronda_descanso(p_usuario uuid, p_partido uuid, p_juegos text[])
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if (select count(*) from descanso_rondas where usuario_id = p_usuario and partido_id = p_partido) >= 25 then
    raise exception 'Ya has jugado muchas rondas en este descanso';
  end if;
  if exists (select 1 from descanso_rondas
             where usuario_id = p_usuario and empezada > now() - interval '20 seconds') then
    raise exception 'Espera un momento antes de empezar otra ronda';
  end if;
  insert into descanso_rondas (usuario_id, partido_id, juegos)
  values (p_usuario, p_partido, p_juegos)
  returning id into v_id;
  return v_id;
end;
$$;

-- Termina una ronda y paga lo que falte hasta el premio de la mejor
create or replace function terminar_ronda_descanso(p_usuario uuid, p_ronda uuid, p_puntos int)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ronda descanso_rondas%rowtype;
  v_maximo int;
  v_premio int;
  v_pagado int;
  v_paga int := 0;
begin
  select * into v_ronda from descanso_rondas where id = p_ronda and usuario_id = p_usuario for update;
  if not found then
    raise exception 'Esa ronda no existe';
  end if;
  if v_ronda.terminada is not null then
    raise exception 'Esa ronda ya está terminada';
  end if;
  -- Cada minijuego dura unos 30-40 s: ni tan rápido ni eternamente
  if now() - v_ronda.empezada < make_interval(secs => 8 * array_length(v_ronda.juegos, 1)) then
    raise exception 'Demasiado rápido';
  end if;
  if now() - v_ronda.empezada > interval '8 minutes' then
    raise exception 'La ronda ha caducado';
  end if;

  v_maximo := 100 * array_length(v_ronda.juegos, 1);
  update descanso_rondas
  set terminada = now(), puntos = least(greatest(p_puntos, 0), v_maximo)
  where id = p_ronda;

  -- Premio de la mejor ronda del partido menos lo ya pagado
  select max(premio_ronda_descanso(puntos, 100 * array_length(juegos, 1))) into v_premio
  from descanso_rondas
  where usuario_id = p_usuario and partido_id = v_ronda.partido_id and terminada is not null;

  select coalesce(sum(cantidad), 0) into v_pagado from movimientos
  where usuario_id = p_usuario and clave like 'descanso:' || v_ronda.partido_id || ':ronda:%';

  if v_premio > v_pagado then
    -- La clave lleva el premio alcanzado: dos llamadas a la vez no pagan doble
    if mover_bilardines(p_usuario, v_premio - v_pagado, 'descanso', 'Minijuegos del descanso',
                        'descanso:' || v_ronda.partido_id || ':ronda:' || v_premio) then
      v_paga := v_premio - v_pagado;
    end if;
  end if;

  return json_build_object(
    'puntos', least(greatest(p_puntos, 0), v_maximo),
    'maximo', v_maximo,
    'premio', v_premio,
    'pagado', v_paga
  );
end;
$$;

revoke all on function premio_ronda_descanso(int, int) from public, anon, authenticated;
revoke all on function estado_descanso(uuid, uuid) from public, anon, authenticated;
revoke all on function empezar_ronda_descanso(uuid, uuid, text[]) from public, anon, authenticated;
revoke all on function terminar_ronda_descanso(uuid, uuid, int) from public, anon, authenticated;
