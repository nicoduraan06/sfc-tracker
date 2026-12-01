-- Preferencias de avisos de cada usuario, por grupos:
--   directo -> alineación, inicio, goles, expulsiones y final del partido
--   porra   -> porra abierta, última llamada, puntos, ligas y rondas
--   club    -> convocatorias, fichajes oficiales y lesiones
-- Ejecutar una vez en Supabase: SQL Editor -> New query -> pegar -> Run.

alter table usuarios
  add column if not exists avisos_directo boolean not null default true,
  add column if not exists avisos_porra boolean not null default true,
  add column if not exists avisos_club boolean not null default true;

-- Cada uno cambia solo sus propias preferencias (y nada más de su fila)
create or replace function guardar_avisos(p_directo boolean, p_porra boolean, p_club boolean)
returns void
language sql
security definer
set search_path = public
as $$
  update usuarios
  set avisos_directo = p_directo, avisos_porra = p_porra, avisos_club = p_club
  where id = auth.uid();
$$;

create or replace function mis_avisos()
returns table (directo boolean, porra boolean, club boolean)
language sql
security definer
stable
set search_path = public
as $$
  select avisos_directo, avisos_porra, avisos_club from usuarios where id = auth.uid();
$$;

revoke all on function guardar_avisos(boolean, boolean, boolean), mis_avisos() from public, anon;
grant execute on function guardar_avisos(boolean, boolean, boolean), mis_avisos() to authenticated;
