-- 052: qué versión de la app de Android tiene cada móvil, para notificar las nuevas
-- (backend/publicar_app.py). Las dos primeras no la decían: cuentan como la 1.
alter table public.apps_android add column if not exists version int not null default 1;
