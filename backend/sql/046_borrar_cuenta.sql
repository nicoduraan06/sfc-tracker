-- Borrar la cuenta desde el perfil (la llama /api/cuenta, con la clave del
-- servidor). Se va todo lo del usuario; las ligas que creó siguen vivas y pasan
-- a su miembro más antiguo (sin esto, se borraría la liga de todos).

create or replace function borrar_cuenta(p_usuario uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update ligas l
  set creador_id = otro.usuario_id
  from (
    select distinct on (liga_id) liga_id, usuario_id
    from liga_miembros
    where usuario_id <> p_usuario
    order by liga_id, unido_en
  ) otro
  where otro.liga_id = l.id and l.creador_id = p_usuario;

  delete from porras where usuario_id = p_usuario; -- y sus boletos, en cascada
  delete from clasificacion_porra_historico where usuario_id = p_usuario;
  delete from auth.users where id = p_usuario; -- lo demás se va en cascada
end;
$$;
revoke all on function borrar_cuenta(uuid) from public, anon, authenticated;
grant execute on function borrar_cuenta(uuid) to service_role;

-- Permisos de tabla que no usa nadie (las políticas ya no dejaban pasar; así son dos cierres)
revoke all on usuarios from anon;
revoke all on fallos_avisos from anon;
revoke select, update, delete on fallos_avisos from authenticated;
