-- Premio en Bilardines por completar una página del álbum (una sola vez por
-- página) y por completar el álbum entero. Se cobra en la misma tirada que
-- consigue la última carta que faltaba. Sustituye a tirar() de 009 para que
-- devuelva también los premios ganados.

-- Cuánto da cada página
create or replace function premio_pagina(p_pagina text)
returns int
language sql
immutable
as $$
  select case p_pagina
    when 'leyendas' then 300
    when 'juande' then 250
    when 'emery' then 250
    when 'colonia' then 250
    when 'budapest' then 350
    when 'actual' then 200
    when 'momentos' then 1000
    when 'album' then 2500
    else 250
  end;
$$;

-- Comprueba si el usuario ha completado la página (y el álbum) y, si es la
-- primera vez, le paga. Devuelve la lista de premios cobrados ahora mismo:
-- [{"pagina": "juande", "premio": 250}, ...]
create or replace function cobrar_paginas(p_usuario uuid, p_pagina text)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_premios json[] := '{}';
  v_premio int;
begin
  if not exists (
    select 1 from cartas c
    where c.activa and c.pagina = p_pagina
      and not exists (select 1 from cartas_usuario cu where cu.usuario_id = p_usuario and cu.carta_id = c.id)
  ) then
    v_premio := premio_pagina(p_pagina);
    if mover_bilardines(p_usuario, v_premio, 'pagina', format('Página completa: %s', case p_pagina
      when 'leyendas' then 'Leyendas' when 'juande' then 'Era Juande' when 'emery' then 'Era Emery'
      when 'colonia' then 'Colonia' when 'budapest' then 'Budapest' when 'actual' then 'Actual'
      when 'momentos' then 'Momentos' else p_pagina end), 'pagina:' || p_pagina) then
      v_premios := v_premios || json_build_object('pagina', p_pagina, 'premio', v_premio);
    end if;

    if not exists (
      select 1 from cartas c
      where c.activa
        and not exists (select 1 from cartas_usuario cu where cu.usuario_id = p_usuario and cu.carta_id = c.id)
    ) then
      v_premio := premio_pagina('album');
      if mover_bilardines(p_usuario, v_premio, 'pagina', 'Álbum completo', 'pagina:album') then
        v_premios := v_premios || json_build_object('pagina', 'album', 'premio', v_premio);
      end if;
    end if;
  end if;

  return array_to_json(v_premios);
end;
$$;

revoke all on function cobrar_paginas(uuid, text) from public, anon, authenticated;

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
  v_premios json;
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

revoke all on function tirar(boolean) from public, anon;
grant execute on function tirar(boolean) to authenticated;

