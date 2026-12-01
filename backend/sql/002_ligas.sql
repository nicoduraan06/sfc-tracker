-- Ligas privadas de la porra.
-- Cada usuario puede crear ligas o unirse a las de sus amigos con un código (o
-- un enlace con ese código) y estar en varias a la vez. La porra de cada
-- partido es una sola y cuenta en todas sus ligas.
-- Ejecutar una vez en Supabase: SQL Editor -> New query -> pegar -> Run.

create extension if not exists pgcrypto;

-- 1. Tablas ------------------------------------------------------------------

create table if not exists ligas (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (char_length(trim(nombre)) between 2 and 40),
  codigo text not null unique,
  creador_id uuid not null references usuarios(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists liga_miembros (
  liga_id uuid not null references ligas(id) on delete cascade,
  usuario_id uuid not null references usuarios(id) on delete cascade,
  unido_en timestamptz not null default now(),
  primary key (liga_id, usuario_id)
);

create index if not exists liga_miembros_usuario on liga_miembros (usuario_id);

-- 2. Permisos: cada uno solo ve las ligas en las que está ------------------

alter table ligas enable row level security;
alter table liga_miembros enable row level security;

-- "security definer" para poder consultar liga_miembros desde sus propias
-- reglas sin entrar en un bucle
create or replace function es_miembro(p_liga uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from liga_miembros
    where liga_id = p_liga and usuario_id = auth.uid()
  );
$$;

drop policy if exists "ver mis ligas" on ligas;
create policy "ver mis ligas" on ligas
  for select to authenticated using (es_miembro(id));

drop policy if exists "ver miembros de mis ligas" on liga_miembros;
create policy "ver miembros de mis ligas" on liga_miembros
  for select to authenticated using (es_miembro(liga_id));

drop policy if exists "salir de una liga" on liga_miembros;
create policy "salir de una liga" on liga_miembros
  for delete to authenticated using (usuario_id = auth.uid());

-- 3. Crear una liga y unirse a una (siempre a través de estas funciones) -----

create or replace function crear_liga(p_nombre text)
returns ligas
language plpgsql
security definer
set search_path = public
as $$
declare
  v_liga ligas;
  v_codigo text;
begin
  if auth.uid() is null then
    raise exception 'Hay que iniciar sesión';
  end if;

  -- Código de 6 caracteres sin letras que se confundan (0/O, 1/I/L)
  loop
    select string_agg(
             substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + floor(random() * 31)::int, 1),
             '')
      into v_codigo
      from generate_series(1, 6);
    exit when not exists (select 1 from ligas where codigo = v_codigo);
  end loop;

  insert into ligas (nombre, codigo, creador_id)
  values (trim(p_nombre), v_codigo, auth.uid())
  returning * into v_liga;

  insert into liga_miembros (liga_id, usuario_id) values (v_liga.id, auth.uid());
  return v_liga;
end;
$$;

create or replace function unirse_liga(p_codigo text)
returns ligas
language plpgsql
security definer
set search_path = public
as $$
declare
  v_liga ligas;
begin
  if auth.uid() is null then
    raise exception 'Hay que iniciar sesión';
  end if;

  select * into v_liga from ligas where codigo = upper(trim(p_codigo));
  if not found then
    raise exception 'codigo_no_valido';
  end if;

  insert into liga_miembros (liga_id, usuario_id)
  values (v_liga.id, auth.uid())
  on conflict do nothing;
  return v_liga;
end;
$$;

-- Para la página del enlace de invitación: nombre de la liga y cuántos son,
-- sin necesidad de ser miembro todavía
create or replace function ver_invitacion(p_codigo text)
returns table (nombre text, miembros bigint)
language sql
security definer
stable
set search_path = public
as $$
  select l.nombre, count(m.usuario_id)
  from ligas l
  left join liga_miembros m on m.liga_id = l.id
  where l.codigo = upper(trim(p_codigo))
  group by l.id;
$$;

revoke all on function crear_liga(text), unirse_liga(text) from public, anon;
grant execute on function crear_liga(text), unirse_liga(text) to authenticated;
grant execute on function ver_invitacion(text) to anon, authenticated;

-- 4. Registro sin código de invitación ---------------------------------------
-- Se sustituye el disparador que comprobaba el código al registrarse por uno
-- que solo crea la fila del usuario en la tabla `usuarios`.

do $$
declare
  t record;
begin
  for t in
    select tgname from pg_trigger
    where tgrelid = 'auth.users'::regclass and not tgisinternal
  loop
    execute format('drop trigger %I on auth.users', t.tgname);
  end loop;
end;
$$;

create or replace function al_crear_usuario()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into usuarios (id, nombre, email)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'nombre'), ''), split_part(new.email, '@', 1)),
    new.email
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger al_crear_usuario
  after insert on auth.users
  for each row execute function al_crear_usuario();

delete from config_app where clave = 'codigo_invitacion';
