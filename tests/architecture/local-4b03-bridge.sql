-- TRANSITION-4B-03: disposable local database ONLY. Never apply to production.
-- A standalone HTTP process can invoke the existing account-locked command,
-- but cannot directly read/write tables or administer users.
create role malix_4b03_bridge nologin nosuperuser nocreatedb nocreaterole noinherit nobypassrls;
grant usage on schema malix_4b6_private to malix_4b03_bridge;
-- Reuse the already reviewed command body exactly; only its execution role
-- differs in this isolated overlay. Owner postgres and fixed search_path.
alter function malix_4b6_private.command(uuid,uuid,bigint,jsonb) security definer;
revoke all on function malix_4b6_private.command(uuid,uuid,bigint,jsonb) from public,anon,authenticated;
grant execute on function malix_4b6_private.command(uuid,uuid,bigint,jsonb) to malix_4b03_bridge;
create function malix_4b6_private.bridge_key_4b03() returns jsonb
language sql stable security definer set search_path='' as $$
 select to_jsonb(signing_key) from malix_4b6_private.gateway_secret where singleton
$$;
create function malix_4b6_private.bridge_state_4b03(uid uuid,which text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if which='user_app_state' then
  return coalesce((select jsonb_build_object('state',state,'version',updated_at) from public.user_app_state where user_id=uid),'null'::jsonb);
 elsif which='malix_4b5_state' then
  return coalesce((select jsonb_build_object('state',state,'version',updated_at) from public.malix_4b5_state where user_id=uid),'null'::jsonb);
 else raise exception 'invalid table';end if;
end $$;
create function malix_4b6_private.bridge_transition_4b03(uid uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce((select jsonb_build_object('attempt',attempt,'phase',phase,'base',legacy_base,'version',legacy_version) from malix_4b6_private.transition where user_id=uid),'null'::jsonb)
$$;
revoke all on function malix_4b6_private.bridge_key_4b03(),malix_4b6_private.bridge_state_4b03(uuid,text),malix_4b6_private.bridge_transition_4b03(uuid) from public,anon,authenticated;
grant execute on function malix_4b6_private.bridge_key_4b03(),malix_4b6_private.bridge_state_4b03(uuid,text),malix_4b6_private.bridge_transition_4b03(uuid) to malix_4b03_bridge;
