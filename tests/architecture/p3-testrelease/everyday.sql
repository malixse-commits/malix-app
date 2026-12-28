-- Candidate only: apply exclusively to the explicitly verified MALIX-TEST-P3
-- project after separate deployment approval. Never apply to production.
begin;
create table p3_test_private.everyday_state (
 user_id uuid primary key references auth.users(id),
 version uuid not null default gen_random_uuid(),
 raw jsonb not null default '{}'::jsonb,
 original jsonb not null default '{}'::jsonb
);
alter table p3_test_private.everyday_state enable row level security;
revoke all on p3_test_private.everyday_state from public, anon, authenticated;
create function public.p3_everyday_snapshot_v1() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if not public.p3_test_access_v1() then raise exception 'test access required' using errcode='42501'; end if;
 select jsonb_build_object('owner',user_id,'version',version,'raw',raw) into result
 from p3_test_private.everyday_state where user_id=auth.uid();
 if result is null then raise exception 'synthetic account not provisioned' using errcode='42501'; end if;
 return result;
end $$;
create function public.p3_everyday_save_v1(expected_version uuid, next_raw jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare saved jsonb;
begin
 if not public.p3_test_access_v1() then raise exception 'test access required' using errcode='42501'; end if;
 if next_raw is null or jsonb_typeof(next_raw)<>'object' or octet_length(next_raw::text)>524288 then raise exception 'invalid test snapshot'; end if;
 if exists(select 1 from jsonb_each(next_raw) e where e.key not like 'malix-%' or e.key like 'malix-cloud-meta%' or e.key='malix-explicit-logout-v1' or jsonb_typeof(e.value)<>'string') then raise exception 'invalid test snapshot'; end if;
 -- No inserts, deletes, migration, original changes or cross-account writes.
 update p3_test_private.everyday_state set raw=next_raw,version=gen_random_uuid()
 where user_id=auth.uid() and version=expected_version and public.p3_test_access_v1()
 returning jsonb_build_object('owner',user_id,'version',version,'raw',raw) into saved;
 if saved is null then return jsonb_build_object('conflict',true); end if;
 return saved;
end $$;
revoke all on function public.p3_everyday_snapshot_v1() from public,anon,authenticated;
revoke all on function public.p3_everyday_save_v1(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.p3_everyday_snapshot_v1() to authenticated;
grant execute on function public.p3_everyday_save_v1(uuid,jsonb) to authenticated;
commit;
