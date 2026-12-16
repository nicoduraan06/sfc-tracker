-- Cuando un móvil no consigue darse de alta en los avisos, la app apunta aquí
-- en qué estado se quedó (permiso, trabajador, suscripción, navegador) para
-- poder saber por qué sin tener el móvil delante.
create table if not exists public.fallos_avisos (
  id bigint generated always as identity primary key,
  usuario uuid references auth.users (id) on delete cascade default auth.uid(),
  detalle jsonb not null,
  creado_en timestamptz not null default now()
);

alter table public.fallos_avisos enable row level security;

-- Cada uno solo puede apuntar fallos suyos; leerlos, solo desde el servidor
create policy "apuntar fallos propios" on public.fallos_avisos
  for insert to authenticated with check (usuario = (select auth.uid()));
