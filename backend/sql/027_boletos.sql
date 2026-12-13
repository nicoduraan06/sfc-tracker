-- 027: la porra pasa a ser un boleto de apuestas con cuotas
--
-- Desde la ronda 2 (Villarreal - Sevilla, 3 de enero de 2027) cada usuario hace
-- un boleto por partido: una apuesta o varias combinadas (quién gana, resultado
-- exacto, goleador, más/menos goles, penalti...). Si acierta todo suma
-- cuota × 10 puntos (×2 con el comodín); si falla algo, 0.
--
-- * partidos.modelo: los datos con los que se calculan las cuotas (goles
--   esperados, opciones de cada jugador de marcar...). Lo guarda la
--   sincronización al abrirse la porra y ya no cambia: todos juegan con las
--   mismas cuotas. Si un partido no tiene modelo, su porra es la de antes.
-- * porras.boleto: las apuestas elegidas, [{"mercado": "1x2", "opcion": "sevilla"}, ...]
-- * porras.cuota: la cuota del boleto. La calcula el servidor (/api/boleto) con
--   el modelo del partido, nunca la app, y la guarda con guardar_boleto().

alter table partidos add column if not exists modelo jsonb;

alter table porras
  add column if not exists boleto jsonb,
  add column if not exists cuota numeric(8, 2);

-- En un boleto el marcador no es obligatorio
alter table porras alter column goles_local drop not null;
alter table porras alter column goles_visitante drop not null;
alter table porras drop constraint if exists porras_marcador_o_boleto;
alter table porras add constraint porras_marcador_o_boleto check (
  (goles_local is not null and goles_visitante is not null)
  or (boleto is not null and jsonb_typeof(boleto) = 'array' and jsonb_array_length(boleto) between 1 and 12
      and cuota between 1.01 and 200)
) not valid;

-- Guarda (o cambia) el boleto de un usuario. Solo la llama el servidor, que
-- antes ha comprobado quién es y ha calculado la cuota.
create or replace function guardar_boleto(
  p_usuario uuid,
  p_partido uuid,
  p_boleto jsonb,
  p_cuota numeric,
  p_comodin boolean
)
returns porras
language plpgsql
security definer
set search_path = public
as $$
declare
  v porras;
begin
  if p_partido is distinct from partido_porra_abierta() then
    raise exception 'porra_cerrada';
  end if;
  if not exists (select 1 from partidos where id = p_partido and modelo is not null) then
    raise exception 'sin_cuotas';
  end if;

  -- Un comodín por ronda
  if p_comodin and exists (
    select 1
    from porras pr
    join partidos pa on pa.id = pr.partido_id
    join rondas r on r.fin is null
    where pr.usuario_id = p_usuario
      and pr.comodin
      and pr.partido_id <> p_partido
      and pa.fecha >= r.inicio
  ) then
    raise exception 'comodin_usado';
  end if;

  insert into porras (usuario_id, partido_id, boleto, cuota, comodin, goles_local, goles_visitante)
  values (p_usuario, p_partido, p_boleto, p_cuota, p_comodin, null, null)
  on conflict (usuario_id, partido_id) do update
    set boleto = excluded.boleto, cuota = excluded.cuota, comodin = excluded.comodin,
        goles_local = null, goles_visitante = null, goleador_id = null, respuestas = '{}'
  returning * into v;
  return v;
end;
$$;

revoke all on function guardar_boleto(uuid, uuid, jsonb, numeric, boolean) from public, anon, authenticated;

-- Quitar el boleto (el usuario se arrepiente): también desde el servidor
create or replace function borrar_boleto(p_usuario uuid, p_partido uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_partido is distinct from partido_porra_abierta() then
    raise exception 'porra_cerrada';
  end if;
  delete from porras where usuario_id = p_usuario and partido_id = p_partido;
end;
$$;

revoke all on function borrar_boleto(uuid, uuid) from public, anon, authenticated;
