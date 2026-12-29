-- Revisión general: consultas privadas más rápidas y permisos que ya no usa nadie.

-- auth.uid() se calcula una vez por consulta, no una por fila
alter policy "ver porras" on porras using (
  usuario_id = (select auth.uid())
  or exists (select 1 from partidos p where p.id = porras.partido_id and p.fecha <= now())
);
alter policy "salir de una liga" on liga_miembros using (usuario_id = (select auth.uid()));
alter policy "mi monedero" on monederos using (usuario_id = (select auth.uid()));
alter policy "mis movimientos" on movimientos using (usuario_id = (select auth.uid()));
alter policy "mis cartas" on cartas_usuario using (usuario_id = (select auth.uid()));
alter policy "mis tiradas" on tiradas using (usuario_id = (select auth.uid()));
alter policy "mis misiones" on misiones_cobradas using (usuario_id = (select auth.uid()));
alter policy "ver mi porra de temporada" on porras_temporada using (usuario_id = (select auth.uid()));
alter policy "ver boletos" on boletos using (
  exists (select 1 from porras p where p.id = boletos.porra_id and p.usuario_id = (select auth.uid()))
);

-- La porra de marcador ya no existe: todo entra por apostar_boletos (servidor)
drop policy "hacer porra" on porras;
drop policy "cambiar porra" on porras;
revoke insert, update, delete on porras, porras_temporada, cuadros from anon, authenticated;
revoke truncate, references, trigger on all tables in schema public from anon, authenticated;

-- Claves ajenas que se consultan o se borran en cascada
create index if not exists porras_partido_idx on porras (partido_id);
create index if not exists partidos_temporada_idx on partidos (temporada_id);
create index if not exists estadisticas_temporada_idx on estadisticas_jugador (temporada_id);
create index if not exists lesiones_jugador_idx on lesiones (jugador_id);
create index if not exists ronda_resultados_liga_idx on ronda_resultados (liga_id);
create index if not exists ronda_resultados_usuario_idx on ronda_resultados (usuario_id);
create index if not exists tiradas_carta_idx on tiradas (carta_id);
create index if not exists descanso_rondas_partido_idx on descanso_rondas (partido_id);
create index if not exists descanso_trivia_partido_idx on descanso_trivia (partido_id);

-- Al registrarse, el nombre cabe en 20 letras (igual que al cambiarlo en el perfil)
create or replace function public.al_crear_usuario()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  insert into usuarios (id, nombre, email)
  values (
    new.id,
    trim(left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'nombre'), ''), split_part(new.email, '@', 1)), 20)),
    new.email
  )
  on conflict (id) do nothing;
  return new;
end;
$$;
