-- Fija el search_path de las funciones que no lo tenían (aviso de seguridad de
-- Supabase): así nadie puede colarles otra tabla con el mismo nombre.
alter function public.premio_ronda set search_path = public;
alter function public.premio_mision set search_path = public;
alter function public.hoy_madrid set search_path = public;
alter function public.premio_pagina set search_path = public;
alter function public.premio_ronda_descanso set search_path = public;
alter function public.porra_temporada_desde set search_path = public;
alter function public.porra_temporada_premio set search_path = public;
alter function public.cuota_premio set search_path = public;
