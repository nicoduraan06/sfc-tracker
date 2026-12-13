-- 031: las apuestas de cada uno son privadas
--
-- Cada usuario solo ve sus propios boletos, también en las ligas y después del
-- partido. Los demás solo ven los puntos que ha sacado en cada partido.

drop policy if exists "ver boletos" on boletos;
create policy "ver boletos" on boletos for select
  using (exists (
    select 1 from porras p
    where p.id = boletos.porra_id and p.usuario_id = auth.uid()
  ));
