-- Tutorial de bienvenida, regalo de 50 Bilardines y misiones de "Pretemporada".
--
-- * usuarios.tutorial: null = aún no se le ha ofrecido; 'visto' = lo terminó;
--   'saltado' = dijo que ahora no o lo dejó a medias. Sirve para ofrecerlo una
--   sola vez (luego se puede volver a ver desde el perfil).
-- * Regalo de bienvenida: 50 Bilardines, una vez por cuenta (también para los
--   que ya estaban registrados), al llegar al paso del gachapón del tutorial.
-- * Pretemporada: 4 misiones con 10 Bilardines cada una. El servidor comprueba
--   que de verdad están hechas antes de pagar, y cada una se cobra una sola vez.
--     - porra:  haber hecho alguna porra
--     - liga:   estar en alguna liga
--     - tirada: haber tirado alguna vez en el gachapón
--     - avisos: tener las notificaciones activadas (lo comprueba la app con
--               OneSignal desde el servidor, por eso va aparte)
--
-- Ejecutar una vez en Supabase: SQL Editor -> New query -> pegar -> Run.

alter table usuarios add column if not exists tutorial text
  check (tutorial in ('visto', 'saltado'));

create table if not exists misiones_cobradas (
  usuario_id uuid not null references usuarios(id) on delete cascade,
  mision text not null check (mision in ('porra', 'liga', 'tirada', 'avisos')),
  creado_en timestamptz not null default now(),
  primary key (usuario_id, mision)
);
alter table misiones_cobradas enable row level security;
drop policy if exists "mis misiones" on misiones_cobradas;
create policy "mis misiones" on misiones_cobradas for select to authenticated using (usuario_id = auth.uid());
revoke insert, update, delete on misiones_cobradas from anon, authenticated;

-- Premio de cada misión
create or replace function premio_mision() returns int
language sql immutable as $$ select 10 $$;

-- ¿Está hecha esta misión? (sin contar 'avisos', que se mira fuera)
create or replace function mision_hecha(p_usuario uuid, p_mision text) returns boolean
language sql stable
set search_path = public
as $$
  select case p_mision
    when 'porra' then exists (select 1 from porras where usuario_id = p_usuario)
    when 'liga' then exists (select 1 from liga_miembros where usuario_id = p_usuario)
    when 'tirada' then exists (select 1 from tiradas where usuario_id = p_usuario)
    else false
  end
$$;
revoke all on function mision_hecha(uuid, text) from public, anon, authenticated;

-- Paga una misión (una sola vez). Devuelve true si se ha pagado ahora.
create or replace function pagar_mision(p_usuario uuid, p_mision text) returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into misiones_cobradas (usuario_id, mision) values (p_usuario, p_mision)
  on conflict do nothing;
  if not found then
    return false;
  end if;
  perform mover_bilardines(
    p_usuario, premio_mision(), 'mision',
    'Pretemporada: ' || case p_mision
      when 'porra' then 'primera porra'
      when 'liga' then 'entrar en una liga'
      when 'tirada' then 'primera tirada'
      when 'avisos' then 'activar los avisos'
    end,
    'mision:' || p_mision
  );
  return true;
end;
$$;
revoke all on function pagar_mision(uuid, text) from public, anon, authenticated;

-- Estado de todo esto para el usuario con sesión
create or replace function mi_pretemporada()
returns json
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  yo uuid := auth.uid();
begin
  if yo is null then
    return null;
  end if;
  return json_build_object(
    'tutorial', (select tutorial from usuarios where id = yo),
    'regalo', exists (select 1 from movimientos where usuario_id = yo and clave = 'bienvenida'),
    'premio', premio_mision(),
    'misiones', (
      select json_agg(json_build_object(
        'mision', m,
        -- la de avisos la sabe el móvil (null aquí)
        'hecha', case when m = 'avisos' then null else mision_hecha(yo, m) end,
        'cobrada', exists (select 1 from misiones_cobradas c where c.usuario_id = yo and c.mision = m)
      ) order by orden)
      from unnest(array['avisos', 'liga', 'porra', 'tirada']) with ordinality as t(m, orden)
    )
  );
end;
$$;
revoke all on function mi_pretemporada() from public, anon;
grant execute on function mi_pretemporada() to authenticated;

-- Guardar cómo acabó el tutorial ('visto' gana a 'saltado': si alguna vez lo
-- terminó, no se le vuelve a ofrecer)
create or replace function marcar_tutorial(p_estado text) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Hay que iniciar sesión';
  end if;
  if p_estado not in ('visto', 'saltado') then
    raise exception 'estado_no_valido';
  end if;
  update usuarios
  set tutorial = case when tutorial = 'visto' then 'visto' else p_estado end
  where id = auth.uid();
end;
$$;
revoke all on function marcar_tutorial(text) from public, anon;
grant execute on function marcar_tutorial(text) to authenticated;

-- Regalo de bienvenida: 50 Bilardines, una sola vez por cuenta.
-- Devuelve true si se ha dado ahora (false si ya lo tenía).
create or replace function cobrar_regalo_bienvenida() returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Hay que iniciar sesión';
  end if;
  return mover_bilardines(auth.uid(), 50, 'regalo', '¡Bienvenido a PÍSALO!', 'bienvenida');
end;
$$;
revoke all on function cobrar_regalo_bienvenida() from public, anon;
grant execute on function cobrar_regalo_bienvenida() to authenticated;

-- Cobrar una misión hecha (porra, liga o tirada). La de avisos la paga el
-- servidor de la app tras comprobarlo en OneSignal (con pagar_mision).
create or replace function cobrar_mision(p_mision text) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  yo uuid := auth.uid();
begin
  if yo is null then
    raise exception 'Hay que iniciar sesión';
  end if;
  if p_mision not in ('porra', 'liga', 'tirada') then
    raise exception 'mision_no_valida';
  end if;
  if not mision_hecha(yo, p_mision) then
    raise exception 'mision_sin_hacer';
  end if;
  return pagar_mision(yo, p_mision);
end;
$$;
revoke all on function cobrar_mision(text) from public, anon;
grant execute on function cobrar_mision(text) to authenticated;
