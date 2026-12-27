-- P1-R2-GATE: disposable isolated database only. Never production.
-- A trusted test fixture is NOT a real-world device inventory. Browser roles
-- and the read-only prototype role cannot author or alter fixture evidence.
create schema malix_p1_gate;
revoke all on schema malix_p1_gate from public,anon,authenticated;
create role malix_p1_gate_reader nologin nosuperuser nocreatedb nocreaterole noinherit nobypassrls;
create table malix_p1_gate.inventory (
 owner uuid primary key references auth.users(id) on delete cascade,
 complete boolean not null,
 sources jsonb not null check(jsonb_typeof(sources)='array')
);
alter table malix_p1_gate.inventory enable row level security;
revoke all on malix_p1_gate.inventory from public,anon,authenticated,malix_p1_gate_reader;
-- Only a read-only snapshot for an authenticated live account/session.
-- Read all related values in one SQL statement under the existing account lock.
create function malix_p1_gate.snapshot(uid uuid,sid uuid,expires bigint) returns jsonb
language plpgsql security definer set search_path='' as $$
declare answer jsonb;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(uid::text,41606));
 if expires<=extract(epoch from pg_catalog.clock_timestamp()) or not exists(
   select 1 from auth.sessions s where s.id=sid and s.user_id=uid
 ) then return jsonb_build_object('ok',false,'code','session');end if;
 select jsonb_build_object('ok',true,'owner',uid,'session',sid,
   'phase',coalesce(t.phase,'legacy'),'version',o.updated_at,
   'raw',o.state,'newVersion',n.updated_at,
   'complete',coalesce(i.complete,false),'sources',i.sources)
 into answer
 from (select uid as owner) a
 left join malix_4b6_private.transition t on t.user_id=a.owner
 left join public.user_app_state o on o.user_id=a.owner
 left join public.malix_4b5_state n on n.user_id=a.owner
 left join malix_p1_gate.inventory i on i.owner=a.owner;
 return answer;
end $$;
revoke all on function malix_p1_gate.snapshot(uuid,uuid,bigint) from public,anon,authenticated;
grant usage on schema malix_p1_gate to malix_p1_gate_reader;
grant execute on function malix_p1_gate.snapshot(uuid,uuid,bigint) to malix_p1_gate_reader;
-- This role has no permission to invoke the 4B6 command, see protected
-- tables, alter fixtures, or acquire a migration/activation capability.
