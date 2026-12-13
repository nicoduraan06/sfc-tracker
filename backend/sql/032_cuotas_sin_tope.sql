-- Las cuotas ya no tienen tope (antes 200): solo un mínimo de 1,01.
alter table public.boletos drop constraint boletos_cuota_check;
alter table public.boletos alter column cuota type numeric(12, 2);
alter table public.boletos add constraint boletos_cuota_check check (cuota >= 1.01);
