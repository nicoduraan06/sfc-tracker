-- 049: a qué hora recibe cada móvil cada aviso
--
-- OneSignal solo dice que Google o Apple aceptaron el aviso, no cuándo llegó.
-- El móvil lo apunta al recibirlo (OneSignalSDKWorker.js → api/aviso-recibido),
-- aunque la app esté cerrada. Se consulta con backend/ver_avisos.py.

create table if not exists public.recibos_avisos (
  aviso uuid not null,          -- id del aviso en OneSignal
  movil text not null check (length(movil) = 16), -- final de su dirección de avisos
  llegado timestamptz not null default now(),
  primary key (aviso, movil)
);
create index if not exists recibos_avisos_llegado on public.recibos_avisos (llegado);
alter table public.recibos_avisos enable row level security;
revoke all on public.recibos_avisos from anon, authenticated;

-- Solo la llama el servidor. Guarda 30 días y, como el móvil la usa sin sesión,
-- con un tope por hora para que nadie pueda llenar la base de datos.
create or replace function public.apuntar_recibo(p_aviso uuid, p_movil text)
returns void language plpgsql security definer set search_path = public as $$
begin
  delete from recibos_avisos where llegado < now() - interval '30 days';
  if (select count(*) from recibos_avisos where llegado > now() - interval '1 hour') >= 2000 then
    return;
  end if;
  insert into recibos_avisos (aviso, movil) values (p_aviso, p_movil) on conflict do nothing;
end $$;
revoke all on function public.apuntar_recibo(uuid, text) from public, anon, authenticated;
grant execute on function public.apuntar_recibo(uuid, text) to service_role;
