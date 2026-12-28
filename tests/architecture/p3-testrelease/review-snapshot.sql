-- Test-only, after access.sql, never production. Only administrator-created
-- synthetic fixtures; no browser writes. No app schema or migration operations.
begin;
create table p3_test_private.review_fixtures (
 user_id uuid not null references auth.users(id) on delete cascade,
 kind text not null check (kind in ('p1','p2')),
 payload jsonb not null check(jsonb_typeof(payload)='object'),
 primary key(user_id,kind)
);
alter table p3_test_private.review_fixtures enable row level security;
revoke all on p3_test_private.review_fixtures from public,anon,authenticated;
create function public.p3_test_review_snapshot_v2(kind text) returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce((
  select f.payload || jsonb_build_object('ok',true,'owner',auth.uid(),'session',auth.jwt()->>'session_id')
  from p3_test_private.review_fixtures f
  where f.user_id=auth.uid() and f.kind=$1 and public.p3_test_access_v1()
 ),jsonb_build_object('ok',false,'code','unverified'));
$$;
revoke all on function public.p3_test_review_snapshot_v2(text) from public,anon,authenticated;
grant execute on function public.p3_test_review_snapshot_v2(text) to authenticated;
commit;
