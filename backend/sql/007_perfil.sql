-- Perfil: cambiar el nombre que ven los demás.
-- Ejecutar una vez en Supabase: SQL Editor -> New query -> pegar -> Run.

create or replace function cambiar_nombre(p_nombre text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Hay que iniciar sesión';
  end if;
  if char_length(trim(p_nombre)) not between 2 and 20 then
    raise exception 'nombre_no_valido';
  end if;
  update usuarios set nombre = trim(p_nombre) where id = auth.uid();
  -- También en los datos de la cuenta, que es de donde lo lee la cabecera
  update auth.users
  set raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('nombre', trim(p_nombre))
  where id = auth.uid();
end;
$$;

revoke all on function cambiar_nombre(text) from public, anon;
grant execute on function cambiar_nombre(text) to authenticated;
