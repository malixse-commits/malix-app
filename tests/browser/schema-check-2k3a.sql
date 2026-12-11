-- Structural fingerprint of the two app tables; no user rows.
WITH objects AS (
 SELECT 'table' AS kind,c.relname AS name,concat_ws('|',c.relrowsecurity,c.relforcerowsecurity) AS detail
 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname IN ('user_app_state','user_plus_entitlements')
 UNION ALL
 SELECT 'column',c.relname||'.'||a.attname,concat_ws('|',a.attnum,format_type(a.atttypid,a.atttypmod),a.attnotnull,pg_get_expr(d.adbin,d.adrelid),a.attidentity,a.attgenerated)
 FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid JOIN pg_namespace n ON n.oid=c.relnamespace LEFT JOIN pg_attrdef d ON d.adrelid=c.oid AND d.adnum=a.attnum
 WHERE n.nspname='public' AND c.relname IN ('user_app_state','user_plus_entitlements') AND a.attnum>0 AND NOT a.attisdropped
 UNION ALL
 SELECT 'constraint',c.relname||'.'||x.conname,pg_get_constraintdef(x.oid,true)
 FROM pg_constraint x JOIN pg_class c ON c.oid=x.conrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname IN ('user_app_state','user_plus_entitlements')
 UNION ALL
 SELECT 'policy',tablename||'.'||policyname,concat_ws('|',permissive,roles::text,cmd,qual,with_check)
 FROM pg_policies WHERE schemaname='public' AND tablename IN ('user_app_state','user_plus_entitlements')
 UNION ALL
 SELECT 'trigger',c.relname||'.'||t.tgname,pg_get_triggerdef(t.oid,true)
 FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname IN ('user_app_state','user_plus_entitlements') AND NOT t.tgisinternal
 UNION ALL
 SELECT 'function',p.proname,pg_get_functiondef(p.oid)
 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='set_user_app_state_updated_at'
 UNION ALL
 SELECT 'grant',c.relname||'.'||r.role_name||'.'||v.privilege,has_table_privilege(r.role_name,c.oid,v.privilege)::text
 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
 CROSS JOIN (VALUES ('anon'),('authenticated'),('service_role')) r(role_name)
 CROSS JOIN (VALUES ('SELECT'),('INSERT'),('UPDATE'),('DELETE'),('TRUNCATE'),('REFERENCES'),('TRIGGER')) v(privilege)
 WHERE n.nspname='public' AND c.relname IN ('user_app_state','user_plus_entitlements')
)
SELECT coalesce(jsonb_agg(to_jsonb(objects) ORDER BY kind,name,detail),'[]'::jsonb) FROM objects;
