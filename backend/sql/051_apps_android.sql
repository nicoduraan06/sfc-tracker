-- 051: de qué cuenta es cada móvil con la app de Android
--
-- La sesión vive en la web, y la app no la ve. Al abrirse pregunta aquí de quién es
-- (api/vincular-app) y entra en OneSignal con esa cuenta: si no, OneSignal la
-- desvincula en cada apertura y no llegarían los avisos hasta que cargase la web.

create table if not exists public.apps_android (
  movil uuid primary key, -- suscripción de OneSignal de la app
  usuario_id uuid not null references auth.users (id) on delete cascade,
  vinculado timestamptz not null default now()
);
create index if not exists apps_android_usuario on public.apps_android (usuario_id);
-- Solo la usa el servidor
alter table public.apps_android enable row level security;
revoke all on public.apps_android from anon, authenticated;
