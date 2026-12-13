-- 029: los 10 Bilardines pasan del resultado exacto a los boletos de cuota alta
--
-- En los partidos con boletos (desde la ronda 2), quien gane un boleto con
-- cuota 10 o más se lleva 10 Bilardines. Uno por partido, aunque gane varios,
-- para que no compense repartir los puntos en muchos boletos de 1. Un boleto
-- anulado (faltaron datos para resolverlo) no cuenta.
-- En los partidos con la porra de antes, sigue el premio del resultado exacto.

create or replace function cuota_premio() returns numeric
language sql immutable as $$ select 10::numeric $$;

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
    select pr.usuario_id, pa.id as partido_id, pa.rival, max(b.cuota) as cuota
    from porras pr
    join partidos pa on pa.id = pr.partido_id
    join boletos b on b.porra_id = pr.id
    where pa.estado = 'finalizado'
      and b.cuota >= cuota_premio()
      and b.ganado > 0
      and not (b.aciertos @> '[null]'::jsonb)   -- anulado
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
