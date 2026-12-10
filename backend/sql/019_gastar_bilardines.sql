-- 019 · Arreglo: gastar Bilardines fallaba siempre
-- mover_bilardines hacía «insert ... on conflict do update» con la cantidad.
-- Con una cantidad negativa (una tirada: -50) la fila propuesta ya incumple
-- «saldo >= 0» y Postgres la rechaza antes de mirar el conflicto, aunque el
-- monedero exista y tenga saldo. Ahora se crea el monedero (si falta) a 0 y
-- después se suma o se resta con un update. Si el saldo no llega, sigue
-- fallando el check y no se apunta nada.
-- Ejecutar entero en el SQL Editor de Supabase.

create or replace function mover_bilardines(
  p_usuario uuid, p_cantidad int, p_tipo text, p_descripcion text, p_clave text
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into movimientos (usuario_id, cantidad, tipo, descripcion, clave)
  values (p_usuario, p_cantidad, p_tipo, p_descripcion, p_clave)
  on conflict (usuario_id, clave) do nothing;
  if not found then
    return false;
  end if;

  insert into monederos (usuario_id) values (p_usuario) on conflict do nothing;
  update monederos set saldo = saldo + p_cantidad where usuario_id = p_usuario;
  return true;
end;
$$;

revoke all on function mover_bilardines(uuid, int, text, text, text) from public, anon, authenticated;
