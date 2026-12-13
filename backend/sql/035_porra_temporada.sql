-- 035: porra de temporada
--
-- Tres preguntas: puesto final del Sevilla en LaLiga, máximo goleador y máximo
-- asistidor del Sevilla (todas las competiciones). Solo quien acierta las tres
-- se lleva el premio (1000 Bilardines). Se abre sola cuando la temporada tiene
-- partidos y se cierra 3 semanas después del primer partido oficial; hasta
-- entonces se puede cambiar. Empieza en la 2027/2028. La resuelve
-- backend/sync_porra_temporada.py al acabar la temporada.

alter table public.temporadas
  add column if not exists porra_cierre timestamptz,   -- si se quiere fijar a mano
  add column if not exists porra_resultado jsonb;      -- {puesto, goleadores, asistidores, ganadores}

create table if not exists public.porras_temporada (
  usuario_id uuid not null references public.usuarios(id) on delete cascade,
  temporada_id uuid not null references public.temporadas(id) on delete cascade,
  puesto int not null check (puesto between 1 and 20),
  goleador_id uuid not null references public.jugadores(id),
  asistidor_id uuid not null references public.jugadores(id),
  acierto boolean,
  actualizado_en timestamptz not null default now(),
  primary key (usuario_id, temporada_id)
);

-- Privada: cada uno ve solo la suya. Se escribe solo con guardar_porra_temporada
alter table public.porras_temporada enable row level security;
drop policy if exists "ver mi porra de temporada" on public.porras_temporada;
create policy "ver mi porra de temporada" on public.porras_temporada
  for select using (usuario_id = auth.uid());

create or replace function public.porra_temporada_desde()
returns text language sql immutable as $$ select '2027/2028'::text $$;

create or replace function public.porra_temporada_premio()
returns int language sql immutable as $$ select 1000 $$;

-- La porra de temporada de ahora: la de la última temporada desde la 2027/2028
create or replace function public.porra_temporada_actual()
returns table (temporada_id uuid, nombre text, cierre timestamptz, abierta boolean, resultado jsonb, premio int)
language sql stable security definer set search_path = public
as $$
  with t as (
    select t.id, t.nombre, t.porra_resultado,
      coalesce(
        t.porra_cierre,
        (select min(p.fecha) from partidos p where p.temporada_id = t.id and p.competicion <> 'Amistoso')
          + interval '21 days'
      ) as cierre
    from temporadas t
    where t.nombre >= porra_temporada_desde()
    order by t.fecha_inicio desc
    limit 1
  )
  select id, nombre, cierre, cierre is not null and now() < cierre, porra_resultado, porra_temporada_premio()
  from t;
$$;

create or replace function public.guardar_porra_temporada(p_puesto int, p_goleador uuid, p_asistidor uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_t record;
begin
  if auth.uid() is null then
    raise exception 'sin_sesion';
  end if;
  select * into v_t from porra_temporada_actual();
  if v_t.temporada_id is null or not v_t.abierta then
    raise exception 'porra_cerrada';
  end if;
  if p_puesto is null or p_puesto < 1 or p_puesto > 20 then
    raise exception 'puesto_no_valido';
  end if;
  if (select count(*) from jugadores where id in (p_goleador, p_asistidor) and activo)
     <> (case when p_goleador = p_asistidor then 1 else 2 end) then
    raise exception 'jugador_no_valido';
  end if;
  insert into porras_temporada (usuario_id, temporada_id, puesto, goleador_id, asistidor_id)
  values (auth.uid(), v_t.temporada_id, p_puesto, p_goleador, p_asistidor)
  on conflict (usuario_id, temporada_id) do update
    set puesto = excluded.puesto,
        goleador_id = excluded.goleador_id,
        asistidor_id = excluded.asistidor_id,
        actualizado_en = now();
end;
$$;

revoke all on function public.guardar_porra_temporada(int, uuid, uuid) from public, anon;
grant execute on function public.guardar_porra_temporada(int, uuid, uuid) to authenticated;
grant execute on function public.porra_temporada_actual() to anon, authenticated;
