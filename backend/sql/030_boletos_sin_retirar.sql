-- 030: un boleto apostado ya no se puede retirar ni cambiar
--
-- Como en una casa de apuestas: cada boleto se guarda al apostarlo y queda
-- fijo. Mientras la porra siga abierta se pueden apostar más boletos con los
-- puntos que queden (10 por partido en total). El comodín, una vez activado en
-- un partido, tampoco se quita.
-- Sustituye a guardar_boletos / borrar_boletos de la 028.

drop function if exists guardar_boletos(uuid, uuid, jsonb, boolean);
drop function if exists borrar_boletos(uuid, uuid);

-- p_boletos: los boletos NUEVOS [{"selecciones": [...], "cuota": 9.6, "apuesta": 5}, ...]
-- (puede ir vacío si solo se activa el comodín). Devuelve los puntos que quedan.
create or replace function apostar_boletos(
  p_usuario uuid,
  p_partido uuid,
  p_boletos jsonb,
  p_comodin boolean
)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_porra porras;
  v_apostado int;
  v_nuevos int;
begin
  if p_partido is distinct from partido_porra_abierta() then
    raise exception 'porra_cerrada';
  end if;
  if not exists (select 1 from partidos where id = p_partido and modelo is not null) then
    raise exception 'sin_cuotas';
  end if;
  if jsonb_typeof(p_boletos) <> 'array' then
    raise exception 'sin_boletos';
  end if;

  -- Una fila por usuario y partido; se bloquea para que dos apuestas a la vez no
  -- se salten el límite de puntos
  insert into porras (usuario_id, partido_id, comodin, goles_local, goles_visitante)
  values (p_usuario, p_partido, false, null, null)
  on conflict (usuario_id, partido_id) do nothing;
  select * into v_porra from porras
  where usuario_id = p_usuario and partido_id = p_partido
  for update;
  if v_porra.goles_local is not null then
    raise exception 'ya_tienes_porra';
  end if;

  select coalesce(sum(apuesta), 0) into v_apostado from boletos where porra_id = v_porra.id;
  select coalesce(sum((b ->> 'apuesta')::int), 0) into v_nuevos from jsonb_array_elements(p_boletos) b;
  if v_apostado + v_nuevos > 10 then
    raise exception 'demasiados_puntos';
  end if;
  if v_apostado + v_nuevos = 0 then
    raise exception 'sin_boletos';
  end if;

  -- El comodín solo se puede encender
  if p_comodin and not v_porra.comodin then
    if exists (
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
    update porras set comodin = true where id = v_porra.id;
  end if;

  insert into boletos (porra_id, selecciones, cuota, apuesta)
  select v_porra.id, b -> 'selecciones', (b ->> 'cuota')::numeric, (b ->> 'apuesta')::int
  from jsonb_array_elements(p_boletos) b;

  return 10 - v_apostado - v_nuevos;
end;
$$;

revoke all on function apostar_boletos(uuid, uuid, jsonb, boolean) from public, anon, authenticated;

-- Que tampoco se pueda quitar desde la app: con boletos, la fila de la porra
-- (comodín incluido) ya no la toca el usuario
drop policy if exists "cambiar porra" on porras;
create policy "cambiar porra" on porras for update
  using (
    usuario_id = auth.uid() and partido_id = partido_porra_abierta()
    and not exists (select 1 from boletos b where b.porra_id = porras.id)
  )
  with check (usuario_id = auth.uid() and partido_id = partido_porra_abierta());
