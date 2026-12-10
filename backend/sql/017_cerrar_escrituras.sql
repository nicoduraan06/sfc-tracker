-- Seguridad: la app nunca escribe directamente en estas tablas (lo hacen las
-- funciones de la base de datos o los procesos del servidor, que no necesitan
-- estos permisos). Hoy ya las protegen sus reglas (RLS), pero se quitan los
-- permisos de escritura por si algún día se añade una regla de más.

do $$
declare
  t text;
begin
  foreach t in array array[
    'cartas', 'cartas_usuario', 'clasificacion_historico', 'clasificacion_porra_historico',
    'config_app', 'estadisticas_jugador', 'jugadores', 'lesiones', 'liga_miembros', 'ligas',
    'monederos', 'movimientos', 'noticias', 'notificaciones_enviadas', 'partidos',
    'ronda_resultados', 'rondas', 'temporadas', 'tiradas', 'usuarios'
  ] loop
    execute format('revoke insert, update, delete on %I from anon, authenticated', t);
  end loop;
end;
$$;

-- Salir de una liga: lo único que la app borra directamente
grant delete on liga_miembros to authenticated;

-- usuarios: la regla "editar propio perfil" dejaba a cada uno cambiar cualquier
-- columna de su fila (por ejemplo sus puntos de la temporada). El nombre y los
-- avisos ya se cambian con funciones que lo comprueban, así que sobra.
drop policy if exists "editar propio perfil" on usuarios;

-- Funciones que solo usan los disparadores o las reglas: nadie sin sesión
-- tiene por qué llamarlas
revoke execute on function al_crear_usuario() from public, anon, authenticated;
revoke execute on function crear_perfil() from public, anon, authenticated;
revoke execute on function validar_invitacion() from public, anon, authenticated;
revoke execute on function es_miembro(uuid) from public, anon;
grant execute on function es_miembro(uuid) to authenticated;
