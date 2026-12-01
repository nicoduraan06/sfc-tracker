-- Rondas de las ligas y porra de un único partido a la vez.
--
-- * La porra solo está abierta para el siguiente partido oficial (no amistoso),
--   y el siguiente no se abre hasta que ese termina.
-- * Las ligas compiten por rondas de N partidos. Al acabar una ronda se guarda
--   la clasificación final de cada liga (para repartir los Bilardines) y todo el
--   mundo vuelve a 0 en la siguiente.
-- * Quien entra en una liga empieza con 0 puntos: solo cuentan los partidos que
--   empiezan después de unirse.
--
-- Ejecutar una vez en Supabase: SQL Editor -> New query -> pegar -> Run.

-- 1. Rondas -------------------------------------------------------------------

create table if not exists rondas (
  id uuid primary key default gen_random_uuid(),
  numero int not null unique,
  inicio timestamptz not null,
  fin timestamptz,                               -- null = ronda en curso
  partidos_objetivo int not null default 5       -- partidos oficiales por ronda
);

alter table rondas enable row level security;
drop policy if exists "rondas públicas" on rondas;
create policy "rondas públicas" on rondas for select to anon, authenticated using (true);

-- La primera ronda empieza ahora: todos arrancan de 0
insert into rondas (numero, inicio) values (1, now()) on conflict (numero) do nothing;

-- Clasificación final de cada liga en cada ronda terminada
create table if not exists ronda_resultados (
  ronda_id uuid not null references rondas(id) on delete cascade,
  liga_id uuid not null references ligas(id) on delete cascade,
  usuario_id uuid not null references usuarios(id) on delete cascade,
  posicion int not null,
  puntos int not null,
  primary key (ronda_id, liga_id, usuario_id)
);

alter table ronda_resultados enable row level security;
drop policy if exists "resultados de mis ligas" on ronda_resultados;
create policy "resultados de mis ligas" on ronda_resultados
  for select to authenticated using (es_miembro(liga_id));

-- 2. Puntos de una liga en una ronda -----------------------------------------
-- Suma de las porras de cada miembro en los partidos terminados de la ronda
-- que empezaron después de que se uniera a la liga.

create or replace function puntos_liga_en_ronda(p_liga uuid, p_ronda uuid)
returns table (usuario_id uuid, nombre text, puntos bigint, exactos bigint)
language sql
security definer
stable
set search_path = public
as $$
  select
    m.usuario_id,
    u.nombre,
    coalesce(sum(pr.puntos_obtenidos), 0) as puntos,
    count(*) filter (where pr.puntos_obtenidos = 3) as exactos
  from liga_miembros m
  join usuarios u on u.id = m.usuario_id
  cross join rondas r
  left join partidos pa
    on pa.estado = 'finalizado'
   and pa.competicion <> 'Amistoso'
   and pa.fecha >= greatest(r.inicio, m.unido_en)
   and pa.fecha < coalesce(r.fin, 'infinity')
  left join porras pr
    on pr.partido_id = pa.id and pr.usuario_id = m.usuario_id
  where m.liga_id = p_liga and r.id = p_ronda
  group by m.usuario_id, u.nombre;
$$;

-- Solo el servidor (sincronización) la usa directamente
revoke all on function puntos_liga_en_ronda(uuid, uuid) from public, anon, authenticated;

-- Versión para la web: clasificación de la ronda en curso, solo para miembros
create or replace function clasificacion_liga(p_liga uuid)
returns table (usuario_id uuid, nombre text, puntos bigint, exactos bigint)
language sql
security definer
stable
set search_path = public
as $$
  select c.*
  from rondas r,
       lateral puntos_liga_en_ronda(p_liga, r.id) c
  where r.fin is null
    and es_miembro(p_liga)
  order by r.numero desc;
$$;

revoke all on function clasificacion_liga(uuid) from public, anon;
grant execute on function clasificacion_liga(uuid) to authenticated;

-- 3. Porra de un solo partido -------------------------------------------------
-- El partido de la porra es el siguiente oficial sin terminar. Si ya ha
-- empezado, no hay porra abierta hasta que termine. Los que llevan más de 6 h
-- "sin terminar" (aplazados con la fecha antigua) se ignoran para no bloquearla.

create or replace function partido_porra_abierta()
returns uuid
language sql
security definer
stable
set search_path = public
as $$
  select case when fecha > now() then id end
  from partidos
  where estado <> 'finalizado'
    and competicion <> 'Amistoso'
    and fecha > now() - interval '6 hours'
  order by fecha
  limit 1;
$$;

grant execute on function partido_porra_abierta() to anon, authenticated;

-- Se rehacen las reglas de la tabla porras con la nueva condición
do $$
declare
  pol record;
begin
  for pol in select policyname from pg_policies where schemaname = 'public' and tablename = 'porras'
  loop
    execute format('drop policy %I on porras', pol.policyname);
  end loop;
end;
$$;

alter table porras enable row level security;

-- Tus porras siempre; las de los demás, cuando el partido ya ha empezado
create policy "ver porras" on porras for select to authenticated
  using (
    usuario_id = auth.uid()
    or exists (select 1 from partidos p where p.id = partido_id and p.fecha <= now())
  );

create policy "hacer porra" on porras for insert to authenticated
  with check (usuario_id = auth.uid() and partido_id = partido_porra_abierta());

create policy "cambiar porra" on porras for update to authenticated
  using (usuario_id = auth.uid() and partido_id = partido_porra_abierta())
  with check (usuario_id = auth.uid() and partido_id = partido_porra_abierta());
