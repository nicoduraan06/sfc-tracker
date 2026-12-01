-- Partidos de Copa, competiciones europeas y amistosos, que vienen de ESPN
-- (football-data.org gratis solo da LaLiga).
-- Ejecutar una vez en Supabase: SQL Editor -> New query -> pegar -> Run.

alter table partidos add column if not exists espn_id text unique;
alter table partidos add column if not exists rival_escudo text;
