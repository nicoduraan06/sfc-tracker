-- 021 · Trivia de la 1ª parte en El Descanso
-- 3 preguntas sobre lo que ha pasado en la primera parte. Una sola vez por
-- partido: 1 Bilardín por acierto (con las rondas, tope de 10 por partido).
-- Las preguntas y sus respuestas las genera el servidor de la web con los
-- datos del partido y se guardan aquí: al navegador solo le llegan las
-- preguntas, y las respuestas se corrigen en la base de datos.
-- Ejecutar entero en el SQL Editor de Supabase.

create table if not exists descanso_trivia (
  usuario_id uuid not null references usuarios(id) on delete cascade,
  partido_id uuid not null references partidos(id) on delete cascade,
  preguntas jsonb not null,              -- [{texto, opciones[]}] (sin la respuesta)
  correctas int[] not null,
  respuestas int[],
  aciertos int,
  creada timestamptz not null default now(),
  terminada timestamptz,
  primary key (usuario_id, partido_id)
);

alter table descanso_trivia enable row level security;
revoke all on descanso_trivia from anon, authenticated;

-- Empieza la trivia (o devuelve la misma si ya estaba empezada y sin acabar)
create or replace function empezar_trivia_descanso(
  p_usuario uuid, p_partido uuid, p_preguntas jsonb, p_correctas int[]
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v descanso_trivia%rowtype;
begin
  select * into v from descanso_trivia where usuario_id = p_usuario and partido_id = p_partido;
  if found then
    if v.terminada is not null then
      raise exception 'Ya has jugado la trivia de este partido';
    end if;
    return v.preguntas;
  end if;
  insert into descanso_trivia (usuario_id, partido_id, preguntas, correctas)
  values (p_usuario, p_partido, p_preguntas, p_correctas);
  return p_preguntas;
end;
$$;

-- Corrige y paga (1 por acierto). Fuera de tiempo (más de 4 min) no cuenta.
create or replace function responder_trivia_descanso(p_usuario uuid, p_partido uuid, p_respuestas int[])
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v descanso_trivia%rowtype;
  v_aciertos int := 0;
  v_pagado int := 0;
begin
  select * into v from descanso_trivia
  where usuario_id = p_usuario and partido_id = p_partido for update;
  if not found then
    raise exception 'No has empezado la trivia';
  end if;
  if v.terminada is not null then
    raise exception 'Ya has jugado la trivia de este partido';
  end if;

  if now() - v.creada <= interval '4 minutes' then
    for i in 1 .. array_length(v.correctas, 1) loop
      if p_respuestas[i] is not null and p_respuestas[i] = v.correctas[i] then
        v_aciertos := v_aciertos + 1;
      end if;
    end loop;
  end if;

  update descanso_trivia
  set respuestas = p_respuestas, aciertos = v_aciertos, terminada = now()
  where usuario_id = p_usuario and partido_id = p_partido;

  if v_aciertos > 0 and mover_bilardines(p_usuario, v_aciertos, 'descanso', 'Trivia del descanso',
                                         'descanso:' || p_partido || ':trivia') then
    v_pagado := v_aciertos;
  end if;

  return json_build_object('aciertos', v_aciertos, 'correctas', v.correctas, 'pagado', v_pagado);
end;
$$;

-- El estado del descanso ahora cuenta también la trivia (tope total 10)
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
    'tope', 10,
    'trivia', (select json_build_object('hecha', terminada is not null, 'aciertos', aciertos)
               from descanso_trivia where usuario_id = p_usuario and partido_id = p_partido)
  )
$$;

revoke all on function empezar_trivia_descanso(uuid, uuid, jsonb, int[]) from public, anon, authenticated;
revoke all on function responder_trivia_descanso(uuid, uuid, int[]) from public, anon, authenticated;
revoke all on function estado_descanso(uuid, uuid) from public, anon, authenticated;
