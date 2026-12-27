-- P2-R1-PROTOTYP: isolated disposable database only.
create schema malix_p2_review;
revoke all on schema malix_p2_review from public,anon,authenticated;
create role malix_p2_review_reader nologin nosuperuser nocreatedb nocreaterole noinherit nobypassrls;
create function malix_p2_review.snapshot(uid uuid,sid uuid,expires bigint) returns jsonb
language plpgsql security definer set search_path='' as $$
declare answer jsonb;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(uid::text,41606));
 if expires<=extract(epoch from pg_catalog.clock_timestamp()) or not exists(select 1 from auth.sessions s where s.id=sid and s.user_id=uid) then
  return jsonb_build_object('ok',false,'code','session');
 end if;
 select jsonb_build_object('ok',true,'owner',uid,'session',sid,'attempt',t.attempt,
 'legacyVersion',t.legacy_version,'activatedVersion',t.activated_version,'legacyBase',t.legacy_base,
 'remote',n.state,'version',n.updated_at)
 into answer
 from malix_4b6_private.transition t
 join public.user_app_state o on o.user_id=t.user_id
 join public.malix_4b5_state n on n.user_id=t.user_id
 where t.user_id=uid and t.phase='active' and t.attempt is not null and t.activated_version is not null
 and t.legacy_version is not null and t.legacy_base is not null and t.candidate=t.legacy_base
 and o.updated_at=t.legacy_version and o.state=t.legacy_base
 and not exists(select 1 from malix_4b6_private.recovery_results r where r.user_id=uid and not exists(
 select 1 from malix_4b6_private.recovery_preparations p where p.user_id=uid and p.status='applied' and p.prior_result_id=r.id));
 return coalesce(answer,jsonb_build_object('ok',false,'code','unverified'));
end $$;
revoke all on function malix_p2_review.snapshot(uuid,uuid,bigint) from public,anon,authenticated;
grant usage on schema malix_p2_review to malix_p2_review_reader;
grant execute on function malix_p2_review.snapshot(uuid,uuid,bigint) to malix_p2_review_reader;
