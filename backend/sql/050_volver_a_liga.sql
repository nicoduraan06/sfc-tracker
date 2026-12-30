-- 050: si sales de una liga y vuelves a entrar, los demás reciben otra vez el aviso
--
-- El aviso de "se ha unido" sale una vez por persona y liga (clave union:…). Al
-- salir se olvida esa marca; si no, la segunda entrada no se avisaba a nadie.

create or replace function public.olvidar_union()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  delete from notificaciones_enviadas where clave = 'union:' || old.liga_id || ':' || old.usuario_id;
  return null;
end $$;
revoke all on function public.olvidar_union() from public, anon, authenticated;
create or replace trigger olvidar_union after delete on public.liga_miembros
  for each row execute function public.olvidar_union();
