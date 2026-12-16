-- Cuadro de cada competición de eliminatorias en la que juega el Sevilla (Copa,
-- Supercopa y competiciones europeas): rondas, cruces, resultados y, en Europa,
-- la clasificación de la fase de liga. Lo rellena backend/sync_cuadros.py.
create table if not exists public.cuadros (
  temporada_id uuid not null references public.temporadas (id) on delete cascade,
  slug text not null, -- competición en ESPN: esp.copa_del_rey, uefa.europa...
  competicion text not null,
  datos jsonb not null,
  actualizado timestamptz not null default now(),
  primary key (temporada_id, slug)
);

alter table public.cuadros enable row level security;

create policy "cuadros visibles para todos" on public.cuadros for select using (true);
