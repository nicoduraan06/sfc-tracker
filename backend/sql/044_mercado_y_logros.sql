-- Mercado de fichajes (cuándo abre y cierra, y los movimientos oficiales) y
-- logros con todo lo nuevo de la app.

-- Las fechas salen de las normas de la RFEF de cada temporada (artículo
-- «Periodos de solicitud de licencias»). La de cierre puede faltar hasta que se
-- publiquen: entonces no se avisa del cierre.
create table if not exists mercados (
  id text primary key,
  nombre text not null check (nombre in ('invierno', 'verano')),
  abre timestamptz not null,
  cierra timestamptz check (cierra > abre)
);
alter table mercados enable row level security;
create policy "mercados para todos" on mercados for select using (true);
revoke insert, update, delete, truncate, references, trigger on mercados from anon, authenticated;

insert into mercados (id, nombre, abre, cierra) values
  ('invierno-2027', 'invierno', '2027-01-02 00:00 Europe/Madrid', '2027-02-01 23:59 Europe/Madrid'),
  ('verano-2027', 'verano', '2027-07-01 00:00 Europe/Madrid', null)
on conflict (id) do nothing;

-- Fichajes, cesiones, salidas y renovaciones que anuncia el club en su web
create table if not exists fichajes (
  slug text primary key, -- el de la noticia en sevillafc.es
  tipo text not null check (tipo in ('fichaje', 'cesion', 'salida', 'salida_cedido', 'renovacion')),
  nombre text not null,
  club text,
  mas_adelante boolean not null default false, -- llega para la temporada que viene
  jugador_id uuid references jugadores (id) on delete set null,
  fecha timestamptz not null,
  creado_en timestamptz not null default now()
);
create index if not exists fichajes_jugador_idx on fichajes (jugador_id);
create index if not exists fichajes_fecha_idx on fichajes (fecha);
alter table fichajes enable row level security;
create policy "fichajes para todos" on fichajes for select using (true);
revoke insert, update, delete, truncate, references, trigger on fichajes from anon, authenticated;

-- Lo nuevo que cuentan los logros: apuestas, comodín, porra de temporada,
-- tutorial, Pretemporada, foto de perfil y tiradas
do $$
declare
  f text;
  nueva text;
begin
  select pg_get_functiondef('mis_logros()'::regprocedure) into f;
  -- Un boleto anulado devuelve lo apostado (ganado > 0) sin haber acertado: solo
  -- cuentan los que tienen algún acierto y ningún fallo
  nueva := replace(f, $x$  puestos as ($x$, $x$  aciertos as (
    select jsonb_array_length(jsonb_path_query_array(b.aciertos, '$[*] ? (@ == true)')) as n,
      -- La cuota cobrada de verdad (sin las selecciones anuladas)
      b.ganado::numeric / b.apuesta as cuota
    from boletos b join porras p on p.id = b.porra_id
    where p.usuario_id = (select id from yo) and b.ganado > 0
      and b.aciertos @> '[true]' and not b.aciertos @> '[false]'
  ),
  puestos as ($x$);
  nueva := replace(nueva, $x$    'ligas', greatest($x$, $x$    'boletos', (select count(*) from aciertos),
    'combinada', coalesce((select max(n) from aciertos), 0),
    'cuota', coalesce((select floor(max(cuota)) from aciertos), 0),
    'mejorPorra', coalesce((select max(puntos) from mias), 0),
    'comodines', (select count(*) from porras
                  where usuario_id = (select id from yo) and comodin and puntos_obtenidos > 0),
    'temporadas', (select count(*) from porras_temporada where usuario_id = (select id from yo)),
    'temporadasAcertadas', (select count(*) from porras_temporada where usuario_id = (select id from yo) and acierto),
    'tutorial', (select count(*) from usuarios where id = (select id from yo) and tutorial = 'visto'),
    'misiones', (select count(*) from misiones_cobradas where usuario_id = (select id from yo)),
    'foto', (select count(*) from usuarios where id = (select id from yo) and foto is not null),
    'mejoradas', (select count(*) from tiradas where usuario_id = (select id from yo) and mejorada),
    'ligas', greatest($x$);
  if nueva not like '%aciertos as (%' or nueva not like '%mejorPorra%' then raise exception 'mis_logros ha cambiado: no se encuentra el sitio'; end if;
  execute nueva;
end;
$$;
