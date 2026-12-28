-- Candidate only; DO NOT apply to production or remotely before separate approval.
-- Intended exclusively for MALIX-TEST-P3. No app data tables or migration functions.
begin;
create schema p3_test_private;
revoke all on schema p3_test_private from public, anon, authenticated;
create table p3_test_private.approved_testers (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table p3_test_private.approved_testers enable row level security;
revoke all on p3_test_private.approved_testers from public, anon, authenticated;
create function public.p3_test_access_v1() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(
    auth.uid() is not null
    and (auth.jwt()->>'exp')::bigint > extract(epoch from statement_timestamp())
    and exists (select 1 from auth.sessions s
      where s.id::text = auth.jwt()->>'session_id' and s.user_id = auth.uid())
    and exists (select 1 from p3_test_private.approved_testers t where t.user_id = auth.uid()),
    false
  );
$$;
revoke all on function public.p3_test_access_v1() from public, anon, authenticated;
grant execute on function public.p3_test_access_v1() to authenticated;
commit;
