-- Seguridad de la porra: hasta ahora la regla de la tabla dejaba a cada usuario
-- escribir en CUALQUIER columna de su porra (por ejemplo puntos_obtenidos) con
-- una llamada directa a Supabase. Ahora solo puede poner sus goles.

revoke insert, update, delete on porras from anon, authenticated;
grant insert (usuario_id, partido_id, goles_local, goles_visitante) on porras to authenticated;
grant update (goles_local, goles_visitante) on porras to authenticated;

-- Resultados con sentido (0-20 goles). "not valid": no revisa las porras viejas
alter table porras drop constraint if exists porras_goles_validos;
alter table porras add constraint porras_goles_validos
  check (goles_local between 0 and 20 and goles_visitante between 0 and 20) not valid;
