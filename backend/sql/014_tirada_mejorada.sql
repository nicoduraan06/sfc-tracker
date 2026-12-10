-- 014 · Tirada mejorada
-- Cada 20 tiradas de pago ganas una «tirada mejorada»: se guarda y la usas
-- cuando quieras. No cuesta Bilardines y da épica (70 %), legendaria (25 %) o
-- mítica (5 %). Sustituye al seguro de «épica en la tirada 20».
-- Ejecutar entero en el SQL Editor de Supabase.

alter table tiradas add column if not exists mejorada boolean not null default false;

-- Tiradas de pago hechas (las gratis y las mejoradas no cuentan)
create or replace function tiradas_de_pago(p_usuario uuid) returns int
language sql stable set search_path = public as $$
  select count(*)::int from tiradas where usuario_id = p_usuario and not gratis and not mejorada
$$;

-- Mejoradas ganadas (una cada 20 de pago) menos las ya usadas
create or replace function mejoradas_disponibles(p_usuario uuid) returns int
language sql stable set search_path = public as $$
  select greatest(0, tiradas_de_pago(p_usuario) / 20
    - (select count(*)::int from tiradas where usuario_id = p_usuario and mejorada))
$$;

revoke all on function tiradas_de_pago(uuid) from public, anon, authenticated;
revoke all on function mejoradas_disponibles(uuid) from public, anon, authenticated;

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
    -- Tiradas mejoradas guardadas y cuántas de pago faltan para la siguiente
    'mejoradas', mejoradas_disponibles(auth.uid()),
    'seguro', 20 - (tiradas_de_pago(auth.uid()) % 20)
  );
$$;

revoke all on function estado_gachapon() from public, anon;
grant execute on function estado_gachapon() to authenticated;

-- La tirada admite ahora la mejorada (la versión anterior tenía un solo parámetro)
drop function if exists tirar(boolean);

create or replace function tirar(p_gratis boolean default false, p_mejorada boolean default false)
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
  v_premios json;
  r numeric;
begin
  if yo is null then
    raise exception 'Tienes que iniciar sesión';
  end if;
  if p_gratis and p_mejorada then
    raise exception 'Elige gratis o mejorada, no las dos';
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
  elsif p_mejorada then
    if mejoradas_disponibles(yo) < 1 then
      raise exception 'No tienes tiradas mejoradas';
    end if;
    -- Épica 70, legendaria 25, mítica 5
    r := random() * 100;
    v_rareza := case when r < 70 then 'épica' when r < 95 then 'legendaria' else 'mítica' end;
  else
    if v_saldo < 50 then
      raise exception 'No tienes Bilardines suficientes';
    end if;
    perform mover_bilardines(yo, -50, 'tirada', 'Tirada del gachapón', 'tirada:' || v_tirada);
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

  insert into tiradas (id, usuario_id, carta_id, rareza, gratis, mejorada, nueva, devuelto)
  values (v_tirada, yo, v_carta.id, v_carta.rareza, p_gratis, p_mejorada, v_nueva, v_devuelto);

  -- Si la carta es nueva, puede que complete su página (o el álbum entero)
  v_premios := case when v_nueva then cobrar_paginas(yo, v_carta.pagina) else '[]'::json end;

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
    'premios', v_premios,
    'saldo', (select saldo from monederos where usuario_id = yo)
  );
end;
$$;

revoke all on function tirar(boolean, boolean) from public, anon;
grant execute on function tirar(boolean, boolean) to authenticated;
