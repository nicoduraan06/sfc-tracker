-- Cartas y gachapón.
--
-- * cartas: el catálogo (lo rellena 010_catalogo_cartas.sql, que se puede
--   volver a ejecutar cada vez que cambie una carta).
-- * cartas_usuario: la colección de cada uno (una fila por carta conseguida).
-- * tiradas: historial de tiradas (sirve para la tirada gratis diaria y el seguro).
-- * Nadie lee el catálogo directamente: mi_album() lo da con las cartas que
--   no tienes en "misterio" (sin nombre), y tirar() es la única forma de
--   conseguir cartas: cobra, elige la carta en el servidor y paga las repetidas.
--
-- Reglas de la tirada:
--   - De pago: 50 Bilardines. Gratis: una al día (hora de Madrid), solo común,
--     rara o muy rara.
--   - Probabilidades: común 50 %, rara 27 %, muy rara 13 %, épica 7 %,
--     legendaria 2,5 %, mítica 0,5 %.
--   - Seguro: si en las últimas 19 tiradas de pago no ha salido épica o más,
--     la siguiente de pago lo garantiza.
--   - Repetida: se convierte en Bilardines (común 5, rara 10, muy rara 15,
--     épica 25, legendaria 40, mítica 50).
--
-- Ejecutar una vez en Supabase: SQL Editor -> New query -> pegar -> Run.

-- 1. Tablas -------------------------------------------------------------------

create table if not exists cartas (
  id text primary key,                         -- clave, p. ej. 'maradona-d10s'
  numero int not null unique,                  -- nº en el álbum (#001...)
  tipo text not null check (tipo in ('simple', 'momento')),
  rareza text not null check (rareza in ('común', 'rara', 'muy rara', 'épica', 'legendaria', 'mítica')),
  pagina text not null,                        -- 'leyendas', 'juande', 'emery', 'colonia', 'actual', 'momentos'
  nombre text not null,
  subtitulo text,
  activa boolean not null default true
);

create table if not exists cartas_usuario (
  usuario_id uuid not null references usuarios(id) on delete cascade,
  carta_id text not null references cartas(id) on delete cascade,
  veces int not null default 1,                -- cuántas veces le ha salido
  serie int not null,                          -- fue el n-ésimo sevillista en conseguirla
  conseguida_en timestamptz not null default now(),
  primary key (usuario_id, carta_id)
);

create index if not exists cartas_usuario_carta on cartas_usuario (carta_id);

create table if not exists tiradas (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references usuarios(id) on delete cascade,
  carta_id text not null references cartas(id) on delete cascade,
  rareza text not null,
  gratis boolean not null,
  nueva boolean not null,
  devuelto int not null default 0,             -- Bilardines por repetida
  creado_en timestamptz not null default now()
);

create index if not exists tiradas_usuario on tiradas (usuario_id, creado_en desc);

alter table cartas enable row level security;
alter table cartas_usuario enable row level security;
alter table tiradas enable row level security;

-- El catálogo no se lee directamente (así las que faltan siguen siendo un misterio)
drop policy if exists "mis cartas" on cartas_usuario;
create policy "mis cartas" on cartas_usuario for select to authenticated using (usuario_id = auth.uid());

drop policy if exists "mis tiradas" on tiradas;
create policy "mis tiradas" on tiradas for select to authenticated using (usuario_id = auth.uid());

-- 2. Álbum ----------------------------------------------------------------------
-- Todas las cartas en orden; de las que no tienes solo se ve número, página y rareza.

create or replace function mi_album()
returns table (
  id text, numero int, tipo text, rareza text, pagina text,
  nombre text, subtitulo text, veces int, serie int, conseguida_en timestamptz, poseedores int
)
language sql
stable
security definer
set search_path = public
as $$
  select
    case when cu.usuario_id is null then null else c.id end,
    c.numero, c.tipo, c.rareza, c.pagina,
    case when cu.usuario_id is null then null else c.nombre end,
    case when cu.usuario_id is null then null else c.subtitulo end,
    coalesce(cu.veces, 0), cu.serie, cu.conseguida_en,
    (select count(*)::int from cartas_usuario x where x.carta_id = c.id)
  from cartas c
  left join cartas_usuario cu on cu.carta_id = c.id and cu.usuario_id = auth.uid()
  where c.activa
  order by c.numero;
$$;

revoke all on function mi_album() from public, anon;
grant execute on function mi_album() to authenticated;

-- 3. Estado de la máquina -------------------------------------------------------

create or replace function hoy_madrid() returns date
language sql stable as $$ select (now() at time zone 'Europe/Madrid')::date $$;

-- Tiradas de pago seguidas desde la última épica, legendaria o mítica
create or replace function tiradas_sin_epica(p_usuario uuid) returns int
language sql stable set search_path = public as $$
  select count(*)::int from tiradas
  where usuario_id = p_usuario and not gratis
    and creado_en > coalesce((
      select max(creado_en) from tiradas
      where usuario_id = p_usuario and not gratis and rareza in ('épica', 'legendaria', 'mítica')
    ), '-infinity')
$$;

revoke all on function tiradas_sin_epica(uuid) from public, anon, authenticated;

create or replace function estado_gachapon()
returns json
language sql
stable
security definer
set search_path = public
as $$
  select json_build_object(
    'saldo', coalesce((select saldo from monederos where usuario_id = auth.uid()), 0),
    'precio', 50,
    'gratis', not exists (
      select 1 from tiradas
      where usuario_id = auth.uid() and gratis
        and (creado_en at time zone 'Europe/Madrid')::date = hoy_madrid()
    ),
    -- Tiradas de pago que faltan para la épica asegurada (la 20ª la garantiza)
    'seguro', greatest(1, 20 - tiradas_sin_epica(auth.uid()))
  );
$$;

revoke all on function estado_gachapon() from public, anon;
grant execute on function estado_gachapon() to authenticated;

-- 4. Tirada ---------------------------------------------------------------------

create or replace function tirar(p_gratis boolean default false)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  yo uuid := auth.uid();
  v_tirada uuid := gen_random_uuid();
  v_rareza text;
  v_carta cartas%rowtype;
  v_nueva boolean;
  v_serie int;
  v_veces int;
  v_devuelto int := 0;
  v_saldo int;
  r numeric;
begin
  if yo is null then
    raise exception 'Tienes que iniciar sesión';
  end if;

  -- Bloquea el monedero: dos tiradas a la vez del mismo usuario van en fila
  insert into monederos (usuario_id) values (yo) on conflict do nothing;
  select saldo into v_saldo from monederos where usuario_id = yo for update;

  if p_gratis then
    if exists (
      select 1 from tiradas
      where usuario_id = yo and gratis
        and (creado_en at time zone 'Europe/Madrid')::date = hoy_madrid()
    ) then
      raise exception 'Ya has usado la tirada gratis de hoy';
    end if;
    -- Solo común, rara o muy rara (50/27/13 sobre 90)
    r := random() * 90;
    v_rareza := case when r < 50 then 'común' when r < 77 then 'rara' else 'muy rara' end;
  else
    if v_saldo < 50 then
      raise exception 'No tienes Bilardines suficientes';
    end if;
    perform mover_bilardines(yo, -50, 'tirada', 'Tirada del gachapón', 'tirada:' || v_tirada);

    -- ¿Toca el seguro? (19 tiradas de pago seguidas sin épica o más)
    if tiradas_sin_epica(yo) >= 19 then
      r := random() * 10;                       -- épica 7, legendaria 2,5, mítica 0,5
      v_rareza := case when r < 7 then 'épica' when r < 9.5 then 'legendaria' else 'mítica' end;
    else
      r := random() * 100;
      v_rareza := case
        when r < 50 then 'común'
        when r < 77 then 'rara'
        when r < 90 then 'muy rara'
        when r < 97 then 'épica'
        when r < 99.5 then 'legendaria'
        else 'mítica'
      end;
    end if;
  end if;

  select * into v_carta from cartas where activa and rareza = v_rareza order by random() limit 1;
  if not found then
    select * into v_carta from cartas where activa and rareza = 'común' order by random() limit 1;
  end if;

  -- A la colección
  select veces into v_veces from cartas_usuario where usuario_id = yo and carta_id = v_carta.id;
  v_nueva := not found;
  if v_nueva then
    select count(*) + 1 into v_serie from cartas_usuario where carta_id = v_carta.id;
    insert into cartas_usuario (usuario_id, carta_id, serie) values (yo, v_carta.id, v_serie);
  else
    update cartas_usuario set veces = veces + 1
    where usuario_id = yo and carta_id = v_carta.id
    returning serie into v_serie;
    v_devuelto := case v_carta.rareza
      when 'común' then 5 when 'rara' then 10 when 'muy rara' then 15
      when 'épica' then 25 when 'legendaria' then 40 else 50 end;
    perform mover_bilardines(
      yo, v_devuelto, 'repetida', format('Repetida: %s', v_carta.nombre), 'repetida:' || v_tirada
    );
  end if;

  insert into tiradas (id, usuario_id, carta_id, rareza, gratis, nueva, devuelto)
  values (v_tirada, yo, v_carta.id, v_carta.rareza, p_gratis, v_nueva, v_devuelto);

  return json_build_object(
    'id', v_carta.id,
    'numero', v_carta.numero,
    'tipo', v_carta.tipo,
    'rareza', v_carta.rareza,
    'pagina', v_carta.pagina,
    'nombre', v_carta.nombre,
    'subtitulo', v_carta.subtitulo,
    'nueva', v_nueva,
    'serie', v_serie,
    'devuelto', v_devuelto,
    'saldo', (select saldo from monederos where usuario_id = yo)
  );
end;
$$;

revoke all on function tirar(boolean) from public, anon;
grant execute on function tirar(boolean) to authenticated;

-- 5. Imágenes -------------------------------------------------------------------
-- Bucket público "cartas" en Storage. Después se suben a mano los .webp de
-- cartas/web/ (Storage -> cartas -> Upload files), sin carpetas.

insert into storage.buckets (id, name, public)
values ('cartas', 'cartas', true)
on conflict (id) do nothing;
