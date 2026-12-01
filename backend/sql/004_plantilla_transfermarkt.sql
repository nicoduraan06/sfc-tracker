-- Datos completos de la plantilla desde Transfermarkt: fotos, ficha personal,
-- valor de mercado, trayectoria, estadísticas por competición y bajas
-- (lesiones y sanciones) automáticas.
-- Ejecutar una vez en Supabase: SQL Editor -> New query -> pegar -> Run.

-- 1. Ficha del jugador --------------------------------------------------------

alter table jugadores
  add column if not exists tm_id text unique,
  add column if not exists nombre_completo text,
  add column if not exists posicion_detalle text,      -- p. ej. "Centre-Back"
  add column if not exists posiciones_secundarias text[],
  add column if not exists nacionalidades text[],
  add column if not exists fecha_nacimiento date,
  add column if not exists lugar_nacimiento text,
  add column if not exists altura int,                  -- en cm
  add column if not exists pie text,
  add column if not exists capitan boolean not null default false,
  add column if not exists llegada date,
  add column if not exists procedencia text,
  add column if not exists contrato_hasta date,
  add column if not exists valor_mercado bigint,        -- en euros
  add column if not exists valor_historial jsonb,       -- [{fecha, valor, club}]
  add column if not exists trayectoria jsonb,           -- [{fecha, temporada, desde, hacia, coste}]
  add column if not exists actualizado timestamptz;

-- 2. Estadísticas por competición: además de goles y asistencias ---------------

alter table estadisticas_jugador
  add column if not exists partidos int not null default 0,
  add column if not exists minutos int not null default 0,
  add column if not exists amarillas int not null default 0,
  add column if not exists rojas int not null default 0;

-- 3. Bajas: lesiones y sanciones ---------------------------------------------

alter table lesiones
  add column if not exists tipo text not null default 'lesion',  -- 'lesion' | 'sancion'
  add column if not exists desde date;
