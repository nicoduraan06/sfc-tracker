-- 028: 10 puntos por partido para repartir entre varios boletos
--
-- En cada partido con cuotas, cada usuario tiene 10 puntos para apostar como
-- quiera: todo a un boleto o repartido (una combinada difícil y otra fácil para
-- asegurar...). Cada boleto ganado suma apuesta × cuota; los perdidos, nada. Lo
-- que no se apuesta tampoco suma.
--
-- * boletos: cada apuesta (selecciones, cuota que calcula el servidor, puntos
--   apostados y, al terminar, lo que ganó).
-- * porras: sigue habiendo una fila por usuario y partido, con el comodín (×2 a
--   todo lo ganado en el partido) y el total en puntos_obtenidos, que es lo que
--   usan la clasificación y las ligas.
-- Sustituye a porras.boleto / porras.cuota de la 027 (no llegaron a usarse).

alter table porras drop constraint if exists porras_marcador_o_boleto;
alter table porras drop column if exists boleto;
alter table porras drop column if exists cuota;
-- Marcador completo o ninguno (la fila de un partido con boletos no lo lleva)
alter table porras add constraint porras_marcador_completo
  check ((goles_local is null) = (goles_visitante is null)) not valid;

create table if not exists boletos (
  id uuid primary key default gen_random_uuid(),
  porra_id uuid not null references porras (id) on delete cascade,
  selecciones jsonb not null
    check (jsonb_typeof(selecciones) = 'array' and jsonb_array_length(selecciones) between 1 and 12),
  cuota numeric(8, 2) not null check (cuota between 1.01 and 200),
  apuesta int not null check (apuesta between 1 and 10),
  ganado int,          -- null hasta que se resuelve
  aciertos jsonb,      -- [true, false, null...] una por selección
  creado_en timestamptz not null default now()
);
create index if not exists boletos_porra on boletos (porra_id);

alter table boletos enable row level security;
-- Se ven igual que las porras: las tuyas siempre, las de los demás al empezar el partido
drop policy if exists "ver boletos" on boletos;
create policy "ver boletos" on boletos for select
  using (exists (select 1 from porras p where p.id = boletos.porra_id));
revoke insert, update, delete on boletos from anon, authenticated;
grant select on boletos to authenticated;

drop function if exists guardar_boleto(uuid, uuid, jsonb, numeric, boolean);
drop function if exists borrar_boleto(uuid, uuid);

-- Guarda todos los boletos de un usuario en un partido (sustituye a los que
-- tuviera). p_boletos: [{"selecciones": [...], "cuota": 9.6, "apuesta": 5}, ...]
-- Solo la llama el servidor, que ya ha comprobado quién es y calculado las cuotas.
create or replace function guardar_boletos(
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
  v_porra uuid;
  v_total int;
begin
  if p_partido is distinct from partido_porra_abierta() then
    raise exception 'porra_cerrada';
  end if;
  if not exists (select 1 from partidos where id = p_partido and modelo is not null) then
    raise exception 'sin_cuotas';
  end if;
  if jsonb_typeof(p_boletos) <> 'array' or jsonb_array_length(p_boletos) = 0 then
    raise exception 'sin_boletos';
  end if;
  select sum((b ->> 'apuesta')::int) into v_total from jsonb_array_elements(p_boletos) b;
  if v_total > 10 then
    raise exception 'demasiados_puntos';
  end if;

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

  insert into porras (usuario_id, partido_id, comodin, goles_local, goles_visitante)
  values (p_usuario, p_partido, p_comodin, null, null)
  on conflict (usuario_id, partido_id) do update
    set comodin = excluded.comodin, goles_local = null, goles_visitante = null,
        goleador_id = null, respuestas = '{}'
  returning id into v_porra;

  delete from boletos where porra_id = v_porra;
  insert into boletos (porra_id, selecciones, cuota, apuesta)
  select v_porra, b -> 'selecciones', (b ->> 'cuota')::numeric, (b ->> 'apuesta')::int
  from jsonb_array_elements(p_boletos) b;

  return jsonb_array_length(p_boletos);
end;
$$;

revoke all on function guardar_boletos(uuid, uuid, jsonb, boolean) from public, anon, authenticated;

-- Quitar todos los boletos del partido
create or replace function borrar_boletos(p_usuario uuid, p_partido uuid)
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

revoke all on function borrar_boletos(uuid, uuid) from public, anon, authenticated;
