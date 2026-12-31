-- Aviso diario de la tirada gratis del gachapón, con su propio interruptor.
-- Lo manda /api/avisos-directo a las 10:00 a quien aún no la ha usado ese día.
-- Se puede ejecutar más de una vez.

alter table usuarios add column if not exists avisos_gachapon boolean not null default true;

-- p_gachapon es opcional: la web que alguien tenga abierta sin recargar manda solo tres
drop function if exists guardar_avisos(boolean, boolean, boolean);
create or replace function guardar_avisos(p_directo boolean, p_porra boolean, p_club boolean, p_gachapon boolean default null)
returns void
language sql security definer set search_path = public as $$
  update usuarios
  set avisos_directo = p_directo, avisos_porra = p_porra, avisos_club = p_club,
      avisos_gachapon = coalesce(p_gachapon, avisos_gachapon)
  where id = auth.uid();
$$;

drop function if exists mis_avisos();
create function mis_avisos()
returns table (directo boolean, porra boolean, club boolean, gachapon boolean)
language sql security definer stable set search_path = public as $$
  select avisos_directo, avisos_porra, avisos_club, avisos_gachapon from usuarios where id = auth.uid();
$$;

revoke all on function guardar_avisos(boolean, boolean, boolean, boolean), mis_avisos() from public, anon;
grant execute on function guardar_avisos(boolean, boolean, boolean, boolean), mis_avisos() to authenticated;

-- Quién quiere el aviso y aún no ha usado la tirada gratis de hoy (hora de Madrid)
create or replace function sin_tirada_gratis() returns setof uuid
language sql stable security definer set search_path = public as $$
  select u.id from usuarios u
  where u.avisos_gachapon and not exists (
    select 1 from tiradas t
    where t.usuario_id = u.id and t.gratis
      and (t.creado_en at time zone 'Europe/Madrid')::date = hoy_madrid()
  );
$$;
revoke all on function sin_tirada_gratis() from public, anon, authenticated;
grant execute on function sin_tirada_gratis() to service_role;
