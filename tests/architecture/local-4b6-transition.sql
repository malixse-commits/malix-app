-- 4B.6 DISPOSABLE LOCAL SUPABASE ONLY. Not a production migration.
-- Depends on baseline schema and isolated 4B.5 table. No exposed privileged RPC.
create schema malix_4b6_private;
revoke all on schema malix_4b6_private from public, anon, authenticated;
grant usage on schema malix_4b6_private to authenticated;
create table malix_4b6_private.transition (
 user_id uuid primary key references auth.users(id) on delete cascade,
 phase text not null check(phase in ('prepared','active','legacy','deleted')),
 attempt uuid, legacy_version timestamptz, legacy_base jsonb, candidate jsonb,
 activated_version timestamptz, legacy_session uuid, legacy_after timestamptz
);
alter table malix_4b6_private.transition enable row level security;
revoke all on malix_4b6_private.transition from public, anon, authenticated;
grant select(user_id,phase,legacy_session) on malix_4b6_private.transition to authenticated;
create policy own_phase on malix_4b6_private.transition for select to authenticated using ((select auth.uid())=user_id);
create table malix_4b6_private.imports (
 user_id uuid not null references auth.users(id) on delete cascade,
 attempt uuid not null, digest text not null, envelope jsonb not null,
 outcome jsonb not null, primary key(user_id,attempt,digest)
);
create table malix_4b6_private.checkpoints (
 user_id uuid not null references auth.users(id) on delete cascade,
 seq bigint generated always as identity, manifest jsonb not null,
 bundle jsonb not null, primary key(user_id,seq)
);
-- Separate immutable copies of authenticated import-conflict versions.
create table malix_4b6_private.import_recoveries (
 user_id uuid not null references auth.users(id) on delete cascade,
 attempt uuid not null, digest text not null,
 choice text not null check(choice in ('local','remote','base')),
 raw jsonb not null, primary key(user_id,attempt,digest,choice),
 foreign key(user_id,attempt,digest) references malix_4b6_private.imports(user_id,attempt,digest) on delete cascade
);
alter table malix_4b6_private.import_recoveries enable row level security;
revoke all on malix_4b6_private.import_recoveries from public, anon, authenticated;
-- Immutable preparation content; cancellation or application ends the receipt.
-- All application actions below exist only in the isolated local gateway.
create table malix_4b6_private.recovery_preparations (
 user_id uuid not null references auth.users(id) on delete cascade,
 id uuid not null default gen_random_uuid(),
 attempt uuid not null, digest text not null, choice text not null,
 copy_hash text not null check(length(copy_hash)=64), raw jsonb not null,
 server_version timestamptz not null, prepared_session uuid not null,
 created_at timestamptz not null default now(),
 status text not null default 'prepared' check(status in ('prepared','cancelled','applied')),
 cancelled_at timestamptz, cancelled_session uuid, predecessor uuid, prior_result_id uuid,
 primary key(user_id,id),
 foreign key(user_id,predecessor) references malix_4b6_private.recovery_preparations(user_id,id) on delete cascade,
 check((status in ('prepared','applied') and cancelled_at is null and cancelled_session is null) or (status='cancelled' and cancelled_at is not null and cancelled_session is not null)),
 foreign key(user_id,attempt,digest,choice) references malix_4b6_private.import_recoveries(user_id,attempt,digest,choice) on delete cascade
);
-- One initial receipt and one successor per cancelled or applied receipt.
-- Only a newly confirmed generation can consume a prior result.
create unique index recovery_one_root on malix_4b6_private.recovery_preparations(user_id) where predecessor is null;
create unique index recovery_one_successor on malix_4b6_private.recovery_preparations(user_id,predecessor) where predecessor is not null;
create unique index recovery_one_applied_successor on malix_4b6_private.recovery_preparations(user_id,prior_result_id) where status='applied' and prior_result_id is not null;
create unique index recovery_one_pending on malix_4b6_private.recovery_preparations(user_id) where status='prepared';
alter table malix_4b6_private.recovery_preparations enable row level security;
revoke all on malix_4b6_private.recovery_preparations from public, anon, authenticated;
-- Exact confirmed intent, bound to one live session and preparation. An
-- expired intent cannot be refreshed by retries; cancel and prepare anew.
create table malix_4b6_private.recovery_confirmations (
 user_id uuid not null, preparation_id uuid not null, id uuid not null default gen_random_uuid(),
 session_id uuid not null, confirmed_at timestamptz not null, expires_at timestamptz not null,
 expected_version timestamptz not null, copy_hash text not null,
 primary key(user_id,preparation_id), unique(user_id,preparation_id,id),
 foreign key(user_id,preparation_id) references malix_4b6_private.recovery_preparations(user_id,id) on delete cascade,
 check(expires_at>confirmed_at)
);
create table malix_4b6_private.recovery_originals (
 user_id uuid not null, preparation_id uuid not null, id uuid not null default gen_random_uuid(),
 server_version timestamptz not null, raw jsonb not null, created_at timestamptz not null default now(),
 primary key(user_id,preparation_id), unique(user_id,preparation_id,id),
 foreign key(user_id,preparation_id) references malix_4b6_private.recovery_preparations(user_id,id) on delete cascade
);
create table malix_4b6_private.recovery_results (
 user_id uuid not null, preparation_id uuid not null, id uuid not null default gen_random_uuid(),
 confirmation_id uuid not null, backup_id uuid not null,
 applied_version timestamptz not null, raw jsonb not null, applied_at timestamptz not null default now(),
 primary key(user_id,preparation_id),
 foreign key(user_id,preparation_id,confirmation_id) references malix_4b6_private.recovery_confirmations(user_id,preparation_id,id) on delete cascade,
 foreign key(user_id,preparation_id,backup_id) references malix_4b6_private.recovery_originals(user_id,preparation_id,id) on delete cascade
);
alter table malix_4b6_private.recovery_confirmations enable row level security;
alter table malix_4b6_private.recovery_originals enable row level security;
alter table malix_4b6_private.recovery_results enable row level security;
revoke all on malix_4b6_private.recovery_confirmations,malix_4b6_private.recovery_originals,malix_4b6_private.recovery_results from public, anon, authenticated;
-- Secret stays inside this disposable trusted database. Restarting a gateway
-- process over the SAME database must not invalidate previously sealed data.
create table malix_4b6_private.gateway_secret (
 singleton boolean primary key check(singleton), signing_key text not null check(length(signing_key)=64)
);
insert into malix_4b6_private.gateway_secret values(true,replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-',''));
alter table malix_4b6_private.gateway_secret enable row level security;
revoke all on malix_4b6_private.gateway_secret from public, anon, authenticated;
alter table malix_4b6_private.imports enable row level security;
alter table malix_4b6_private.checkpoints enable row level security;
revoke all on malix_4b6_private.imports,malix_4b6_private.checkpoints from public, anon, authenticated;
-- Narrow boolean check only: the caller cannot read auth.sessions. A refreshed
-- old JWT keeps its original session_id, so refreshing does not bypass this.
-- The explicitly verified rollback session and genuinely later sessions are
-- the only exceptions. The statement trigger acquires the account lock first.
create function malix_4b6_private.legacy_session_allowed() returns boolean
language sql stable security definer set search_path='' as $$
 select exists (
  select 1 from auth.sessions s join malix_4b6_private.transition t on t.user_id=s.user_id
  where s.user_id=auth.uid() and s.id::text=auth.jwt()->>'session_id'
   and (s.id=t.legacy_session or s.created_at>t.legacy_after)
 );
$$;
revoke all on function malix_4b6_private.legacy_session_allowed() from public, anon, authenticated;
grant execute on function malix_4b6_private.legacy_session_allowed() to authenticated;
-- All legacy authenticated mutations take the same transaction lock before
-- row locks. Gateway transactions acquire it first too. No client header trust.
create function malix_4b6_private.legacy_fence() returns trigger
language plpgsql security invoker set search_path='' as $$
declare uid uuid; p text; allowed_session uuid;
begin
 if current_user='postgres' then return null; end if;
 uid:=auth.uid();
 if uid is null then raise exception '4b6 unauthorized' using errcode='42501';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(uid::text,41606));
 select phase,legacy_session into p,allowed_session from malix_4b6_private.transition where user_id=uid;
 if coalesce(p,'legacy') not in ('legacy','prepared') then raise exception '4b6 legacy fenced' using errcode='42501';end if;
 if allowed_session is not null and not malix_4b6_private.legacy_session_allowed() then raise exception '4b6 rollback session fenced' using errcode='42501';end if;
 return null;
end $$;
revoke all on function malix_4b6_private.legacy_fence() from public, anon, authenticated;
create trigger malix_4b6_legacy_fence before insert or update or delete on public.user_app_state
 for each statement execute function malix_4b6_private.legacy_fence();
-- Only the trusted, loopback test gateway can mutate the new endpoint.
revoke insert, update, delete on public.malix_4b5_state from public, anon, authenticated;
-- private command is invoked by a test runner with a local DB connection.
-- Auth is verified at the gateway against GoTrue; recheck session and expiry
-- under the account lock. No public grants, no security definer.
create function malix_4b6_private.command(uid uuid,sid uuid,expires bigint,c jsonb) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare t malix_4b6_private.transition%rowtype;
 oldrow public.user_app_state%rowtype; newrow public.malix_4b5_state%rowtype;
 cp malix_4b6_private.checkpoints%rowtype; rp malix_4b6_private.recovery_preparations%rowtype; prior jsonb; out jsonb;
 rc malix_4b6_private.recovery_confirmations%rowtype;
 ro malix_4b6_private.recovery_originals%rowtype;
 rr malix_4b6_private.recovery_results%rowtype;
 action text:=c->>'action'; aid uuid; seqno bigint; prior_result uuid;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(uid::text,41606));
 if expires<=extract(epoch from pg_catalog.clock_timestamp()) or not exists(select 1 from auth.sessions s where s.id=sid and s.user_id=uid) then
  return jsonb_build_object('ok',false,'code','session');
 end if;
 select * into t from malix_4b6_private.transition where user_id=uid;
 select * into oldrow from public.user_app_state where user_id=uid;
 select * into newrow from public.malix_4b5_state where user_id=uid;
 if action='status' then
  select r.* into rr from malix_4b6_private.recovery_results r where r.user_id=uid and not exists(
   select 1 from malix_4b6_private.recovery_preparations p where p.user_id=uid and p.status='applied' and p.prior_result_id=r.id);
  return jsonb_build_object('ok',true,'phase',coalesce(t.phase,'legacy'),'attempt',t.attempt,'legacy_version',oldrow.updated_at,'new_version',newrow.updated_at)||case when rr.id is null then '{}'::jsonb else jsonb_build_object('recovery_result_id',rr.id) end;
 end if;
 -- Final identity removal is permitted only after the app-data tombstone.
 -- The private local gateway has already verified the live owner session.
 if action='delete-identity' then
  if t.phase is distinct from 'deleted' then return jsonb_build_object('ok',false,'code','data-not-erased');end if;
  delete from auth.users where id=uid;
  if exists(select 1 from auth.users where id=uid) then raise exception 'identity not removed';end if;
  return jsonb_build_object('ok',true,'phase','identity-deleted');
 end if;
 if t.phase='deleted' then
  return jsonb_build_object('ok',action='erase','code','deleted');
 end if;
 -- Preserve the same cutoff for gateway mutations, including a subsequent
 -- migration. Status remains a read-only operation; inactive save retains
 -- its existing stale response. The session row was verified above.
 if t.legacy_session is not null and action<>'status' and not (action='save' and t.phase<>'active') and not exists(
  select 1 from auth.sessions s where s.id=sid and s.user_id=uid and (s.id=t.legacy_session or s.created_at>t.legacy_after)
 ) then return jsonb_build_object('ok',false,'code','rollback-session');end if;
 if action='initialize' then
  -- New accounts with no earlier authority only. No client-supplied state.
  -- Same per-account lock as legacy writers and migration; never replace a row,
  -- a pending transition or a deleted account.
  if not exists(select 1 from auth.users u where u.id=uid and u.email_confirmed_at is not null) then
   return jsonb_build_object('ok',false,'code','email-unconfirmed');
  end if;
  if t.user_id is not null or oldrow.user_id is not null or newrow.user_id is not null then
   return jsonb_build_object('ok',false,'code','existing-authority');
  end if;
  insert into public.malix_4b5_state(user_id,state) values(uid,'{}'::jsonb) returning * into newrow;
  insert into malix_4b6_private.transition(user_id,phase,activated_version) values(uid,'active',newrow.updated_at);
  return jsonb_build_object('ok',true,'phase','active','state',newrow.state,'version',newrow.updated_at);
 elsif action='missing-original-review' then
  -- Read-only account-locked evidence. Never infer a missing local source
  -- from client input. Only an activated migration with a frozen base.
  if t.phase is distinct from 'active' or t.attempt is null or t.activated_version is null or t.legacy_version is null or t.legacy_base is null or t.candidate is null or oldrow.user_id is null or newrow.user_id is null or oldrow.updated_at is distinct from t.legacy_version or oldrow.state is distinct from t.legacy_base then
   return jsonb_build_object('ok',false,'code','missing-original-evidence');
  end if;
  select r.* into rr from malix_4b6_private.recovery_results r where r.user_id=uid and not exists(
   select 1 from malix_4b6_private.recovery_preparations p where p.user_id=uid and p.status='applied' and p.prior_result_id=r.id);
  return jsonb_build_object('ok',true,'owner',uid,'attempt',t.attempt,'legacyVersion',t.legacy_version,'activatedVersion',t.activated_version,'legacyBase',t.legacy_base,'candidate',t.candidate,'state',newrow.state,'version',newrow.updated_at,'recovery',case when rr.id is null then null else jsonb_build_object('id',rr.id,'version',rr.applied_version) end);
 elsif action='prepare' then
  aid:=(c->>'attempt')::uuid;
  if t.phase='prepared' and t.attempt=aid then
   if t.legacy_version=(c->>'legacy_version')::timestamptz and t.candidate=c->'candidate' then
    return jsonb_build_object('ok',true,'phase','prepared','attempt',aid);
   end if;
   return jsonb_build_object('ok',false,'code','attempt-mismatch');
  end if;
  if t.phase='active' or oldrow.user_id is null or oldrow.updated_at is distinct from (c->>'legacy_version')::timestamptz or oldrow.state is distinct from c->'legacy_base' then
   return jsonb_build_object('ok',false,'code','legacy-stale');
  end if;
  insert into malix_4b6_private.transition(user_id,phase,attempt,legacy_version,legacy_base,candidate)
   values(uid,'prepared',aid,oldrow.updated_at,oldrow.state,c->'candidate')
   on conflict(user_id) do update set phase='prepared',attempt=excluded.attempt,legacy_version=excluded.legacy_version,legacy_base=excluded.legacy_base,candidate=excluded.candidate,activated_version=null;
  return jsonb_build_object('ok',true,'phase','prepared','attempt',aid);
 elsif action='activate' then
  aid:=(c->>'attempt')::uuid;
  if t.phase='active' and t.attempt=aid then return jsonb_build_object('ok',true,'phase','active','state',newrow.state,'version',newrow.updated_at,'already',true);end if;
  if t.phase is distinct from 'prepared' or t.attempt is distinct from aid or t.candidate is distinct from c->'verified_raw' or oldrow.updated_at is distinct from t.legacy_version or oldrow.state is distinct from t.legacy_base then
   return jsonb_build_object('ok',false,'code','activation-stale');
  end if;
  insert into public.malix_4b5_state(user_id,state) values(uid,t.candidate)
   on conflict(user_id) do update set state=excluded.state returning * into newrow;
  update malix_4b6_private.transition set phase='active',activated_version=newrow.updated_at where user_id=uid;
  return jsonb_build_object('ok',true,'phase','active','state',newrow.state,'version',newrow.updated_at);
 elsif action in ('sync-read','read-recovery-reception') then
  if t.phase is distinct from 'active' or newrow.user_id is null then return jsonb_build_object('ok',false,'code','phase');end if;
  select r.* into rr from malix_4b6_private.recovery_results r where r.user_id=uid and not exists(
   select 1 from malix_4b6_private.recovery_preparations p where p.user_id=uid and p.status='applied' and p.prior_result_id=r.id);
  if action='sync-read' then
   return jsonb_build_object('ok',true,'state',newrow.state,'version',newrow.updated_at,'recovery',case when rr.id is null then null else jsonb_build_object('id',rr.id,'version',rr.applied_version) end);
  end if;
  if rr.id is null then return jsonb_build_object('ok',false,'code','result-not-found');end if;
  select * into rp from malix_4b6_private.recovery_preparations where user_id=uid and id=rr.preparation_id;
  select * into ro from malix_4b6_private.recovery_originals where user_id=uid and preparation_id=rr.preparation_id and id=rr.backup_id;
  if rp.status is distinct from 'applied' or ro.id is null or rr.raw is distinct from rp.raw then raise exception 'invalid recovery result';end if;
  return jsonb_build_object('ok',true,'result',to_jsonb(rr),'backup',to_jsonb(ro),'preparation',to_jsonb(rp),'version',newrow.updated_at,'state',newrow.state);
 elsif action='save' then
  if t.phase is distinct from 'active' or newrow.updated_at is distinct from (c->>'expected')::timestamptz then return jsonb_build_object('ok',false,'code','stale');end if;
  -- Old clients cannot merge into a restored version merely by re-reading
  -- its new version number. Only a client that received the durable result
  -- can proceed; expected version still controls every subsequent write.
  select r.* into rr from malix_4b6_private.recovery_results r where r.user_id=uid and not exists(
   select 1 from malix_4b6_private.recovery_preparations p where p.user_id=uid and p.status='applied' and p.prior_result_id=r.id);
  if rr.id is not null and rr.id::text is distinct from c->>'receivedRecovery' then return jsonb_build_object('ok',false,'code','recovery-reception-required');end if;
  update public.malix_4b5_state set state=c->'state' where user_id=uid returning * into newrow;
  return jsonb_build_object('ok',true,'state',newrow.state,'version',newrow.updated_at);
 elsif action='import' then
  if t.phase is distinct from 'active' or t.attempt is distinct from (c->>'attempt')::uuid then return jsonb_build_object('ok',false,'code','phase');end if;
  select outcome into prior from malix_4b6_private.imports where user_id=uid and attempt=t.attempt and digest=c->>'digest';
  if found then return prior||jsonb_build_object('already',true);end if;
  if exists(select 1 from malix_4b6_private.recovery_results where user_id=uid) then return jsonb_build_object('ok',false,'code','recovery-reception-required');end if;
  if t.legacy_base is distinct from c->'base' or newrow.updated_at is distinct from (c->>'expected')::timestamptz then return jsonb_build_object('ok',false,'code','stale');end if;
  if c->>'decision'='merged' then
   update public.malix_4b5_state set state=c->'merged' where user_id=uid returning * into newrow;
   out:=jsonb_build_object('ok',true,'status','merged','state',newrow.state,'version',newrow.updated_at);
  elsif c->>'decision'='conflict' then
   out:=jsonb_build_object('ok',true,'status','conflict','state',newrow.state,'version',newrow.updated_at);
  else return jsonb_build_object('ok',false,'code','decision');end if;
  insert into malix_4b6_private.imports values(uid,t.attempt,c->>'digest',c->'envelope',out);
  return out;
 elsif action='save-import-copy' then
  if t.phase is distinct from 'active' or c->>'choice' not in ('local','remote','base') or not exists(
   select 1 from malix_4b6_private.imports i where i.user_id=uid and i.attempt=(c->>'attempt')::uuid and i.digest=c->>'digest' and i.outcome->>'status'='conflict'
  ) then return jsonb_build_object('ok',false,'code','archive-not-found');end if;
  insert into malix_4b6_private.import_recoveries(user_id,attempt,digest,choice,raw)
   values(uid,(c->>'attempt')::uuid,c->>'digest',c->>'choice',c->'raw')
   on conflict(user_id,attempt,digest,choice) do nothing;
  if not exists(select 1 from malix_4b6_private.import_recoveries r where r.user_id=uid and r.attempt=(c->>'attempt')::uuid and r.digest=c->>'digest' and r.choice=c->>'choice' and r.raw=c->'raw') then
   return jsonb_build_object('ok',false,'code','copy-mismatch');end if;
  return jsonb_build_object('ok',true,'saved',true);
 elsif action in ('prepare-recovery','renew-recovery','start-next-recovery') then
  -- Same account lock and live session check as ordinary saves.
  if t.phase is distinct from 'active' or newrow.user_id is null or newrow.updated_at is distinct from (c->>'expected')::timestamptz then
   return jsonb_build_object('ok',false,'code','stale');
  end if;
  if not exists(select 1 from malix_4b6_private.import_recoveries r where r.user_id=uid and r.attempt=(c->>'attempt')::uuid and r.digest=c->>'digest' and r.choice=c->>'choice' and r.raw=c->'raw') then
   return jsonb_build_object('ok',false,'code','archive-not-found');
  end if;
  select r.* into rr from malix_4b6_private.recovery_results r where r.user_id=uid and not exists(
   select 1 from malix_4b6_private.recovery_preparations p where p.user_id=uid and p.status='applied' and p.prior_result_id=r.id);
  if action in ('renew-recovery','start-next-recovery') then
   select * into rp from malix_4b6_private.recovery_preparations where user_id=uid and id=(c->>'predecessor')::uuid;
   if not found then return jsonb_build_object('ok',false,'code','preparation-not-found');end if;
   if action='start-next-recovery' then
    if rp.status<>'applied' or rr.preparation_id is distinct from rp.id or rr.id is null or rr.id::text is distinct from c->>'receivedRecovery' then
     return jsonb_build_object('ok',false,'code','recovery-generation');end if;
    prior_result:=rr.id;
   else
    if rp.status<>'cancelled' then return jsonb_build_object('ok',false,'code','preparation-not-cancelled');end if;
    prior_result:=rp.prior_result_id;
    if rr.id is distinct from prior_result or (prior_result is not null and prior_result::text is distinct from c->>'receivedRecovery') then
     return jsonb_build_object('ok',false,'code','recovery-generation');end if;
   end if;
   select * into rp from malix_4b6_private.recovery_preparations where user_id=uid and predecessor=(c->>'predecessor')::uuid;
  else
   if rr.id is not null then return jsonb_build_object('ok',false,'code','recovery-generation');end if;
   select * into rp from malix_4b6_private.recovery_preparations where user_id=uid and predecessor is null;
  end if;
  if found then
   if rp.prior_result_id is distinct from prior_result or rp.server_version is distinct from newrow.updated_at or rp.attempt is distinct from (c->>'attempt')::uuid or rp.digest is distinct from c->>'digest' or rp.choice is distinct from c->>'choice' or rp.copy_hash is distinct from c->>'copyHash' or rp.raw is distinct from c->'raw' then
    return jsonb_build_object('ok',false,'code','preparation-conflict');
   end if;
  else
   if exists(select 1 from malix_4b6_private.recovery_preparations where user_id=uid and status='prepared') then
    return jsonb_build_object('ok',false,'code','preparation-conflict');
   end if;
   insert into malix_4b6_private.recovery_preparations(user_id,attempt,digest,choice,copy_hash,raw,server_version,prepared_session,predecessor,prior_result_id)
    values(uid,(c->>'attempt')::uuid,c->>'digest',c->>'choice',c->>'copyHash',c->'raw',newrow.updated_at,sid,case when action in ('renew-recovery','start-next-recovery') then (c->>'predecessor')::uuid else null end,prior_result) returning * into rp;
  end if;
  return jsonb_build_object('ok',true,'receipt',to_jsonb(rp),'current',rp.status='prepared');
 elsif action='cancel-recovery-preparation' then
  select * into rp from malix_4b6_private.recovery_preparations where user_id=uid and id=(c->>'id')::uuid;
  if not found then return jsonb_build_object('ok',false,'code','preparation-not-found');end if;
  if rp.status='applied' then return jsonb_build_object('ok',false,'code','already-applied');end if;
  if rp.status='prepared' then
   update malix_4b6_private.recovery_preparations set status='cancelled',cancelled_at=pg_catalog.clock_timestamp(),cancelled_session=sid where user_id=uid and id=rp.id returning * into rp;
  end if;
  return jsonb_build_object('ok',true,'receipt',to_jsonb(rp),'current',false);
 elsif action in ('confirm-recovery-apply','apply-recovery','read-recovery-result') then
  -- The account lock is already held. Recheck the live session and keep its
  -- row stable through the transaction; no client-supplied owner or raw data.
  perform 1 from auth.sessions where user_id=uid and id=sid for key share;
  if not found or expires<=extract(epoch from pg_catalog.clock_timestamp()) or not exists(
   select 1 from auth.users where id=uid and email_confirmed_at is not null
  ) then return jsonb_build_object('ok',false,'code','session');end if;
  select * into rp from malix_4b6_private.recovery_preparations where user_id=uid and id=(c->>'id')::uuid;
  if not found then return jsonb_build_object('ok',false,'code','preparation-not-found');end if;
  select * into rr from malix_4b6_private.recovery_results where user_id=uid and preparation_id=rp.id;
  if action='read-recovery-result' or (action='apply-recovery' and rr.preparation_id is not null) then
   if rr.preparation_id is null then return jsonb_build_object('ok',false,'code','result-not-found');end if;
   if action='apply-recovery' then
    select * into rc from malix_4b6_private.recovery_confirmations where user_id=uid and preparation_id=rp.id;
    if rc.session_id is distinct from sid or rc.id is distinct from (c->>'confirmationId')::uuid or
       rc.expected_version is distinct from (c->>'expected')::timestamptz or rc.copy_hash is distinct from c->>'copyHash' or c->'confirm' is distinct from 'true'::jsonb then
     return jsonb_build_object('ok',false,'code','confirmation-mismatch');end if;
   end if;
   select * into ro from malix_4b6_private.recovery_originals where user_id=uid and preparation_id=rp.id and id=rr.backup_id;
   if not found then raise exception 'missing recovery original';end if;
   -- This is a historical receipt, not a claim about a newer active version.
   return jsonb_build_object('ok',true,'result',to_jsonb(rr),'backup',to_jsonb(ro));
  end if;
  if rp.status is distinct from 'prepared' then return jsonb_build_object('ok',false,'code','preparation-not-current');end if;
  select r.* into rr from malix_4b6_private.recovery_results r where r.user_id=uid and not exists(
   select 1 from malix_4b6_private.recovery_preparations p where p.user_id=uid and p.status='applied' and p.prior_result_id=r.id);
  if rr.id is distinct from rp.prior_result_id then return jsonb_build_object('ok',false,'code','recovery-generation');end if;
  if c->'confirm' is distinct from 'true'::jsonb or rp.copy_hash is distinct from c->>'copyHash' or rp.server_version is distinct from (c->>'expected')::timestamptz then
   return jsonb_build_object('ok',false,'code','confirmation-mismatch');end if;
  if t.phase is distinct from 'active' or newrow.user_id is null or newrow.updated_at is distinct from rp.server_version then
   return jsonb_build_object('ok',false,'code','stale');end if;
  if not exists(select 1 from malix_4b6_private.import_recoveries r where r.user_id=uid and r.attempt=rp.attempt and r.digest=rp.digest and r.choice=rp.choice and r.raw=rp.raw) then
   return jsonb_build_object('ok',false,'code','archive-not-found');end if;
  select * into rc from malix_4b6_private.recovery_confirmations where user_id=uid and preparation_id=rp.id;
  if action='confirm-recovery-apply' then
   if not found then
    insert into malix_4b6_private.recovery_confirmations(user_id,preparation_id,session_id,confirmed_at,expires_at,expected_version,copy_hash)
     values(uid,rp.id,sid,pg_catalog.clock_timestamp(),pg_catalog.clock_timestamp()+interval '2 minutes',rp.server_version,rp.copy_hash) returning * into rc;
   end if;
   if rc.session_id is distinct from sid then return jsonb_build_object('ok',false,'code','confirmation-mismatch');end if;
   if rc.expires_at<=pg_catalog.clock_timestamp() then return jsonb_build_object('ok',false,'code','confirmation-expired');end if;
   return jsonb_build_object('ok',true,'confirmation',to_jsonb(rc));
  end if;
  if not found or rc.session_id is distinct from sid or rc.id is distinct from (c->>'confirmationId')::uuid or rc.expected_version is distinct from rp.server_version or rc.copy_hash is distinct from rp.copy_hash then
   return jsonb_build_object('ok',false,'code','confirmation-mismatch');end if;
  if rc.expires_at<=pg_catalog.clock_timestamp() then return jsonb_build_object('ok',false,'code','confirmation-expired');end if;
  -- Single statement transaction: first preserve the exact previous active
  -- version, then replace it, mark preparation consumed and record outcome.
  -- Any exception rolls back every one of these writes.
  insert into malix_4b6_private.recovery_originals(user_id,preparation_id,server_version,raw)
   values(uid,rp.id,newrow.updated_at,newrow.state) returning * into ro;
  update public.malix_4b5_state set state=rp.raw where user_id=uid and updated_at=rp.server_version returning * into newrow;
  if not found or newrow.state is distinct from rp.raw or newrow.updated_at is not distinct from rp.server_version then raise exception 'recovery readback mismatch';end if;
  update malix_4b6_private.recovery_preparations set status='applied' where user_id=uid and id=rp.id;
  insert into malix_4b6_private.recovery_results(user_id,preparation_id,confirmation_id,backup_id,applied_version,raw)
   values(uid,rp.id,rc.id,ro.id,newrow.updated_at,newrow.state) returning * into rr;
  return jsonb_build_object('ok',true,'result',to_jsonb(rr),'backup',to_jsonb(ro));
 elsif action='latest-recovery-preparation' then
  -- The leaf, not a client remembered ID, is authoritative for renewal.
  if t.phase is distinct from 'active' or newrow.user_id is null then return jsonb_build_object('ok',false,'code','phase');end if;
  select * into rp from malix_4b6_private.recovery_preparations p where p.user_id=uid and not exists(
   select 1 from malix_4b6_private.recovery_preparations child where child.user_id=uid and child.predecessor=p.id);
  if not found then return jsonb_build_object('ok',true,'receipt',null,'current',false,'version',newrow.updated_at);end if;
  -- The owner may rediscover a completed preparation after a lost response.
  -- Applied receipts are historical and never current for another apply.
  return jsonb_build_object('ok',true,'receipt',to_jsonb(rp),'current',coalesce(rp.status='prepared' and newrow.updated_at=rp.server_version,false),'version',newrow.updated_at);
 elsif action='read-recovery-preparation' then
  select * into rp from malix_4b6_private.recovery_preparations where user_id=uid and id=(c->>'id')::uuid;
  if not found then return jsonb_build_object('ok',false,'code','preparation-not-found');end if;
  return jsonb_build_object('ok',true,'receipt',to_jsonb(rp),'current',coalesce(rp.status='prepared' and t.phase='active' and newrow.updated_at=rp.server_version,false));
 elsif action='list-import-copies' then
  return jsonb_build_object('ok',true,'copies',coalesce((select jsonb_agg(jsonb_build_object('owner',r.user_id,'attempt',r.attempt,'digest',r.digest,'choice',r.choice,'raw',r.raw) order by r.attempt,r.digest,r.choice) from malix_4b6_private.import_recoveries r where r.user_id=uid),'[]'::jsonb));
 elsif action='list-import-conflicts' then
  return jsonb_build_object('ok',true,'entries',coalesce((select jsonb_agg(jsonb_build_object('attempt',i.attempt,'digest',i.digest,'envelope',i.envelope,'outcome',i.outcome) order by i.attempt,i.digest) from malix_4b6_private.imports i where i.user_id=uid and i.outcome->>'status'='conflict'),'[]'::jsonb));
 elsif action='checkpoint' then
  if t.phase is distinct from 'active' or newrow.updated_at is distinct from (c->>'expected')::timestamptz then return jsonb_build_object('ok',false,'code','stale');end if;
  -- A delayed export for the same device epoch cannot become the newest
  -- accepted backup by being submitted again after a later revision.
  select * into cp from malix_4b6_private.checkpoints where user_id=uid
   and manifest->'token'->>'epoch'=c->'manifest'->'token'->>'epoch' order by seq desc limit 1;
  if found and (cp.manifest->'token'->>'revision')::bigint >= (c->'manifest'->'token'->>'revision')::bigint then
   return jsonb_build_object('ok',false,'code','stale-checkpoint');end if;
  insert into malix_4b6_private.checkpoints(user_id,manifest,bundle) values(uid,c->'manifest',c->'bundle') returning seq into seqno;
  return jsonb_build_object('ok',true,'seq',seqno);
 elsif action='latest' then
  select * into cp from malix_4b6_private.checkpoints where user_id=uid order by seq desc limit 1;
  if not found then return jsonb_build_object('ok',false,'code','no-checkpoint');end if;
  return jsonb_build_object('ok',true,'seq',cp.seq,'manifest',cp.manifest,'bundle',cp.bundle);
 elsif action='rollback' then
  if exists(select 1 from malix_4b6_private.recovery_results where user_id=uid) then return jsonb_build_object('ok',false,'code','recovery-reception-required');end if;
  select * into cp from malix_4b6_private.checkpoints where user_id=uid order by seq desc limit 1;
  if t.phase is distinct from 'active' or cp.seq is distinct from (c->>'seq')::bigint or cp.manifest is distinct from c->'manifest' or newrow.updated_at is distinct from (c->>'expected')::timestamptz or cp.bundle->'state'->'raw' is distinct from c->'verified_raw' then
   return jsonb_build_object('ok',false,'code','rollback-stale');
  end if;
  if (c->>'rollback_session')::uuid is null or (c->>'rollback_session')::uuid=sid or not exists(select 1 from auth.sessions s where s.id=(c->>'rollback_session')::uuid and s.user_id=uid) then return jsonb_build_object('ok',false,'code','rollback-session');end if;
  update public.user_app_state set state=c->'verified_raw' where user_id=uid returning * into oldrow;
  delete from public.malix_4b5_state where user_id=uid;
  update malix_4b6_private.transition set phase='legacy',candidate=null,legacy_base=null,legacy_version=null,activated_version=null,legacy_session=(c->>'rollback_session')::uuid,legacy_after=pg_catalog.clock_timestamp() where user_id=uid;
  return jsonb_build_object('ok',true,'phase','legacy','state',oldrow.state,'version',oldrow.updated_at);
 elsif action='erase' then
  delete from public.malix_4b5_state where user_id=uid;
  delete from public.user_app_state where user_id=uid;
  delete from malix_4b6_private.imports where user_id=uid;
  delete from malix_4b6_private.checkpoints where user_id=uid;
  insert into malix_4b6_private.transition(user_id,phase) values(uid,'deleted')
   on conflict(user_id) do update set phase='deleted',attempt=null,legacy_version=null,legacy_base=null,candidate=null,activated_version=null,legacy_session=null,legacy_after=null;
  return jsonb_build_object('ok',true,'phase','deleted');
 end if;
 return jsonb_build_object('ok',false,'code','unknown-action');
end $$;
revoke all on function malix_4b6_private.command(uuid,uuid,bigint,jsonb) from public, anon, authenticated;
