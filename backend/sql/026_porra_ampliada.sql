-- 026: porra ampliada
--
-- Además del marcador, cada porra puede llevar:
--   * goleador_id: un jugador del Sevilla que crees que marcará (+2 si marca)
--   * respuestas: las 2 preguntas rápidas del partido, al estilo de las casas de
--     apuestas (+1 cada acierto). Salen de `preguntas_porra`, 2 por partido.
--   * comodin: duplica los puntos de ese partido. Uno por ronda.
--
-- Marcador: exacto 3, misma diferencia de goles 2, solo el ganador (o empate) 1.
-- Los puntos los calcula sync_puntos.py con lo que pasó en el partido, que se
-- guarda en partidos.hechos (sacado de ESPN).

-- 1. Columnas nuevas ----------------------------------------------------------
alter table porras
  add column if not exists goleador_id uuid references jugadores(id) on delete set null,
  add column if not exists respuestas jsonb not null default '{}'::jsonb,
  add column if not exists comodin boolean not null default false,
  -- Si clavó el marcador: antes era "puntos = 3", pero ahora 3 puntos se pueden
  -- sumar de muchas formas
  add column if not exists exacto boolean not null default false,
  -- Desglose de los puntos, para enseñarlo: {"marcador":2,"goleador":2,...}
  add column if not exists detalle jsonb;

update porras set exacto = true where puntos_obtenidos = 3 and not exacto;

alter table partidos add column if not exists hechos jsonb;

-- 2. Preguntas rápidas --------------------------------------------------------
-- En los textos, {rival} se cambia en la web por el nombre del rival
create table if not exists preguntas_porra (
  clave text primary key,
  enunciado text not null,
  opciones jsonb not null,           -- [{"valor": "si", "texto": "Sí"}, ...]
  activa boolean not null default true
);

alter table preguntas_porra enable row level security;
drop policy if exists "preguntas públicas" on preguntas_porra;
create policy "preguntas públicas" on preguntas_porra for select to anon, authenticated using (true);
revoke insert, update, delete on preguntas_porra from anon, authenticated;

insert into preguntas_porra (clave, enunciado, opciones) values
  ('ambos_marcan', '¿Marcan los dos equipos?',
   '[{"valor":"si","texto":"Sí"},{"valor":"no","texto":"No"}]'),
  ('goles_25', '¿Más o menos de 2,5 goles en el partido?',
   '[{"valor":"mas","texto":"Más (3 o más)"},{"valor":"menos","texto":"Menos (0 a 2)"}]'),
  ('porteria_cero', '¿Deja el Sevilla su portería a cero?',
   '[{"valor":"si","texto":"Sí"},{"valor":"no","texto":"No"}]'),
  ('descanso', '¿Cómo va el partido al descanso?',
   '[{"valor":"sevilla","texto":"Gana el Sevilla"},{"valor":"empate","texto":"Empate"},{"valor":"rival","texto":"Gana {rival}"}]'),
  ('primer_gol', '¿Quién marca primero?',
   '[{"valor":"sevilla","texto":"Sevilla"},{"valor":"rival","texto":"{rival}"},{"valor":"nadie","texto":"Nadie (0-0)"}]'),
  ('penalti', '¿Habrá penalti?',
   '[{"valor":"si","texto":"Sí"},{"valor":"no","texto":"No"}]'),
  ('roja', '¿Habrá alguna expulsión?',
   '[{"valor":"si","texto":"Sí"},{"valor":"no","texto":"No"}]'),
  ('gol_final', '¿Habrá gol del minuto 75 en adelante?',
   '[{"valor":"si","texto":"Sí"},{"valor":"no","texto":"No"}]'),
  ('amarillas', '¿Más o menos de 4,5 tarjetas amarillas?',
   '[{"valor":"mas","texto":"Más (5 o más)"},{"valor":"menos","texto":"Menos (0 a 4)"}]')
on conflict (clave) do update set enunciado = excluded.enunciado, opciones = excluded.opciones;

-- Las 2 de cada partido: siempre las mismas para ese partido, sin guardarlas
create or replace function preguntas_partido(p_partido uuid)
returns setof preguntas_porra
language sql
stable
security definer
set search_path = public
as $$
  select * from preguntas_porra
  where activa
  order by md5(clave || p_partido::text)
  limit 2;
$$;

grant execute on function preguntas_partido(uuid) to anon, authenticated;

-- 3. Comprobaciones al guardar la porra ---------------------------------------
create or replace function validar_porra()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_clave text;
  v_valor jsonb;
begin
  -- Los procesos del servidor (puntos) no pasan por aquí
  if auth.uid() is null then
    return new;
  end if;

  if new.goleador_id is not null
     and not exists (select 1 from jugadores where id = new.goleador_id and activo) then
    raise exception 'goleador_no_valido';
  end if;

  if jsonb_typeof(new.respuestas) <> 'object' then
    raise exception 'respuestas_no_validas';
  end if;
  for v_clave, v_valor in select * from jsonb_each(new.respuestas) loop
    if not exists (
      select 1 from preguntas_partido(new.partido_id) q
      where q.clave = v_clave
        and exists (select 1 from jsonb_array_elements(q.opciones) o where o -> 'valor' = v_valor)
    ) then
      raise exception 'respuestas_no_validas';
    end if;
  end loop;

  -- Un comodín por ronda
  if new.comodin and exists (
    select 1
    from porras pr
    join partidos pa on pa.id = pr.partido_id
    join rondas r on r.fin is null
    where pr.usuario_id = new.usuario_id
      and pr.comodin
      and pr.partido_id <> new.partido_id
      and pa.fecha >= r.inicio
  ) then
    raise exception 'comodin_usado';
  end if;

  return new;
end;
$$;

revoke execute on function validar_porra() from public, anon, authenticated;

drop trigger if exists validar_porra on porras;
create trigger validar_porra
  before insert or update on porras
  for each row execute function validar_porra();

-- Lo nuevo que puede escribir cada usuario en su porra (los puntos, no)
grant insert (goleador_id, respuestas, comodin) on porras to authenticated;
grant update (goleador_id, respuestas, comodin) on porras to authenticated;

-- 4. Los exactos se cuentan con la columna nueva --------------------------------
do $$
declare
  f text;
begin
  select pg_get_functiondef('puntos_liga_en_ronda(uuid, uuid)'::regprocedure) into f;
  execute replace(f, 'filter (where pr.puntos_obtenidos = 3)', 'filter (where pr.exacto)');

  select pg_get_functiondef('repartir_exactas()'::regprocedure) into f;
  execute replace(f, 'where pr.puntos_obtenidos = 3', 'where pr.exacto');

  select pg_get_functiondef('mis_logros()'::regprocedure) into f;
  f := replace(f, 'select pr.puntos_obtenidos as puntos,', 'select pr.puntos_obtenidos as puntos, pr.exacto,');
  f := replace(f, 'from mias where puntos = 3', 'from mias where exacto');
  execute f;
end;
$$;
