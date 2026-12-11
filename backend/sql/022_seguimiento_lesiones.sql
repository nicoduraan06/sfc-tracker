-- Seguimiento de las lesiones con lo que cuentan las noticias.
-- Transfermarkt solo se mira una vez al día y su fecha de vuelta tarda en
-- cambiar; aquí se apunta lo último que se sabe de cada lesionado:
--   baja  -> sigue de baja (con la fecha de vuelta que digan las noticias, si la hay)
--   grupo -> ya entrena con el grupo
--   alta  -> recibe el alta / vuelve a estar disponible
-- La tabla `lesiones` se rehace cada mañana, por eso esto va aparte.
-- Ejecutar una vez en Supabase: SQL Editor -> New query -> pegar -> Run.

create table if not exists seguimiento_lesiones (
  jugador_id uuid primary key references jugadores(id) on delete cascade,
  desde date,                         -- inicio de la lesión que se sigue
  estado text not null default 'baja' check (estado in ('baja', 'grupo', 'alta')),
  vuelta_estimada date,               -- según las noticias (manda sobre la de Transfermarkt)
  noticia_titulo text,
  noticia_url text,
  noticia_fecha timestamptz,          -- la última noticia que se ha tenido en cuenta
  actualizado timestamptz not null default now()
);

alter table seguimiento_lesiones enable row level security;

drop policy if exists "seguimiento de lesiones público" on seguimiento_lesiones;
create policy "seguimiento de lesiones público" on seguimiento_lesiones
  for select to anon, authenticated using (true);

revoke insert, update, delete on seguimiento_lesiones from anon, authenticated;
