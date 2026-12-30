-- 048: cada liga lleva sus propias rondas, desde la 1
--
-- Había una sola ronda para toda la app: una liga recién creada empezaba en la
-- "Ronda 2" y, si se creaba a mitad, con menos partidos por jugar. Ahora la
-- ronda 1 de cada liga empieza al crearla y dura sus 5 partidos.
--
-- La ronda sin liga (liga_id null) queda para el comodín: la porra es la misma
-- en todas tus ligas, así que hay un comodín cada 5 partidos, igual para todos.

alter table rondas add column if not exists liga_id uuid references ligas(id) on delete cascade;
alter table rondas drop constraint if exists rondas_numero_key;
alter table rondas add constraint rondas_liga_numero_key unique nulls not distinct (liga_id, numero);

-- Las dos rondas que había son las de la única liga que las jugó: se quedan con
-- ella, con sus resultados y premios. El comodín sigue con la fecha que llevaba.
update rondas set liga_id = 'b6b2c126-3ebe-4e0d-a8b3-a56ac4331b50' where liga_id is null;
insert into rondas (liga_id, numero, inicio, partidos_objetivo)
select null, numero, inicio, partidos_objetivo from rondas
where liga_id = 'b6b2c126-3ebe-4e0d-a8b3-a56ac4331b50' and fin is null;

-- Las demás ligas empiezan por la primera
insert into rondas (liga_id, numero, inicio)
select l.id, 1, greatest(l.created_at, c.inicio)
from ligas l, rondas c
where c.liga_id is null and c.fin is null
  and not exists (select 1 from rondas r where r.liga_id = l.id);

-- Cada uno ve las rondas de sus ligas (y la del comodín)
drop policy if exists "rondas públicas" on rondas;
create policy "ronda del comodín" on rondas for select to anon, authenticated using (liga_id is null);
create policy "rondas de mis ligas" on rondas for select to authenticated
  using (liga_id is not null and es_miembro(liga_id));

-- Al crear una liga, su ronda 1. El resto de funciones solo cambian qué ronda miran.
do $$
declare
  c record;
  v_antes text;
  v_despues text;
begin
  for c in
    select * from (values
      ('crear_liga', 'insert into liga_miembros (liga_id, usuario_id) values (v_liga.id, auth.uid());',
       'insert into liga_miembros (liga_id, usuario_id) values (v_liga.id, auth.uid());' || chr(10) ||
       '  insert into rondas (liga_id, numero, inicio) values (v_liga.id, 1, v_liga.created_at);'),
      ('clasificacion_liga', 'where r.fin is null', 'where r.fin is null and r.liga_id = p_liga'),
      ('repartir_ronda', 'from ligas loop', 'from ligas where id = r.liga_id loop'),
      ('validar_porra', 'on r.fin is null', 'on r.fin is null and r.liga_id is null'),
      ('apostar_boletos', 'on r.fin is null', 'on r.fin is null and r.liga_id is null')
    ) x(funcion, viejo, nuevo)
  loop
    select pg_get_functiondef(oid) into strict v_antes
    from pg_proc where proname = c.funcion and pronamespace = 'public'::regnamespace;
    v_despues := replace(v_antes, c.viejo, c.nuevo);
    if v_despues = v_antes then
      raise exception 'no se pudo cambiar %', c.funcion;
    end if;
    execute v_despues;
  end loop;
end $$;
