-- ISOLATED TEST ONLY: applied to disposable loopback Supabase by 4B.5 CI.
-- Not a production migration. New endpoint tests isolation from old clients.
create table public.malix_4b5_state (
 user_id uuid primary key references auth.users(id) on delete cascade,
 state jsonb not null default '{}'::jsonb,
 updated_at timestamptz not null default clock_timestamp()
);
alter table public.malix_4b5_state enable row level security;
revoke all on public.malix_4b5_state from public, anon, authenticated;
grant select,insert,update,delete on public.malix_4b5_state to authenticated;
create policy "4b5 own select" on public.malix_4b5_state for select to authenticated using ((select auth.uid())=user_id);
create policy "4b5 own insert" on public.malix_4b5_state for insert to authenticated with check ((select auth.uid())=user_id);
create policy "4b5 own update" on public.malix_4b5_state for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create policy "4b5 own delete" on public.malix_4b5_state for delete to authenticated using ((select auth.uid())=user_id);
create trigger malix_4b5_updated before update on public.malix_4b5_state for each row execute function public.set_user_app_state_updated_at();
-- Fence is installed separately during the test after the old client is logged in.
-- Direct privileges to the legacy endpoint must be revoked, not just a version header.
