-- De dónde sale cada baja: Transfermarkt (la copia diaria, que las reemplaza
-- todas) o la web oficial del club (partes médicos y crónicas de entrenamiento),
-- que la copia diaria no debe borrar.
alter table lesiones add column if not exists fuente text not null default 'transfermarkt'
  check (fuente in ('transfermarkt', 'oficial'));
