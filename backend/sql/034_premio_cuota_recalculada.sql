-- 034: el premio de cuota alta mira la cuota con la que se paga el boleto:
-- si una parte no contó (un jugador suplente), la recalculada sin ella
-- (boletos.directo->>'cuota'). Un boleto con una parte anulada pero ganado con
-- su cuota recalculada sí cuenta; uno que solo devuelve lo apostado, no.

create or replace function repartir_exactas()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  p record;
  pagados int := 0;
begin
  -- Porra de antes: resultado exacto
  for p in
    select pr.usuario_id, pa.id as partido_id, pa.rival
    from porras pr
    join partidos pa on pa.id = pr.partido_id
    where pr.exacto
      and pa.estado = 'finalizado'
      and pa.fecha >= '2026-12-02'
      and not exists (select 1 from boletos b where b.porra_id = pr.id)
  loop
    if mover_bilardines(
      p.usuario_id, 10, 'exacta', format('Porra exacta vs %s', p.rival), format('exacta:%s', p.partido_id)
    ) then
      pagados := pagados + 1;
    end if;
  end loop;

  -- Boletos: ganar uno de cuota alta
  for p in
    select pr.usuario_id, pa.id as partido_id, pa.rival, max(coalesce((b.directo->>'cuota')::numeric, b.cuota)) as cuota
    from porras pr
    join partidos pa on pa.id = pr.partido_id
    join boletos b on b.porra_id = pr.id
    where pa.estado = 'finalizado'
      and coalesce((b.directo->>'cuota')::numeric, b.cuota) >= cuota_premio()
      -- Ganado de verdad: no vale uno anulado que solo devuelve lo apostado
      and b.ganado > b.apuesta
    group by pr.usuario_id, pa.id, pa.rival
  loop
    if mover_bilardines(
      p.usuario_id, 10, 'cuota', format('Boleto a %s vs %s', replace(p.cuota::text, '.', ','), p.rival),
      format('cuota:%s', p.partido_id)
    ) then
      pagados := pagados + 1;
    end if;
  end loop;
  return pagados;
end;
$$;
