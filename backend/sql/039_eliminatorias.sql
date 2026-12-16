-- Prórroga, penaltis y eliminatorias (Copa, Supercopa y rondas europeas):
-- goles_sevilla/goles_rival siguen siendo el marcador del partido (con la
-- prórroga, sin la tanda); la porra se puntúa con el de los 90 (hechos).
alter table public.partidos
  add column if not exists prorroga boolean not null default false,
  add column if not exists penaltis_sevilla int,
  add column if not exists penaltis_rival int,
  -- Global de la eliminatoria (solo en la vuelta de una ida y vuelta)
  add column if not exists global_sevilla int,
  add column if not exists global_rival int,
  -- ¿Pasa el Sevilla de ronda? null si el partido no decide una eliminatoria
  add column if not exists pasa boolean;
