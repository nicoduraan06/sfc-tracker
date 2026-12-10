-- REVISIÓN (no cambia nada, solo consulta). Ejecútala en Supabase y pásame el
-- resultado. Lista lo que podría estar abierto de más:
--   · tablas sin seguridad por filas (RLS)
--   · reglas que dejan escribir (insertar, cambiar o borrar)
--   · permisos de escritura de los usuarios sobre cada tabla
--   · funciones con permisos de administrador que puede llamar cualquiera sin sesión

select 'sin RLS' as tipo, c.relname as objeto, '' as detalle
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity

union all
select 'regla de escritura', tablename, policyname || ' · ' || cmd || ' · ' || array_to_string(roles, ',')
  || ' · ' || coalesce(qual, '') || ' · ' || coalesce(with_check, '')
from pg_policies
where schemaname = 'public' and cmd in ('INSERT', 'UPDATE', 'DELETE', 'ALL')

union all
select 'puede escribir', table_name, grantee || ' · ' || string_agg(privilege_type, ',')
from information_schema.role_table_grants
where table_schema = 'public' and grantee in ('anon', 'authenticated')
  and privilege_type in ('INSERT', 'UPDATE', 'DELETE')
group by table_name, grantee

union all
select 'función abierta sin sesión', p.proname, pg_get_function_identity_arguments(p.oid)
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.prosecdef and has_function_privilege('anon', p.oid, 'execute')

order by 1, 2;
