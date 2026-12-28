# P3-TESTRELEASE – connected read-only review candidate

Base f4b0082; generation `p3-testrelease-review-v2`. No deployment authorized.
Existing main, app startup and approved P1/P2 prototypes are untouched.

* `gate.cjs` and `conflict.cjs` retain the approved gateway decision logic,
  with the local psql transport replaced by a narrow authenticated read RPC.
  `evidence.js` retains the approved browser evidence and IndexedDB read-only
  checks. No browser fixture seeding is included in the release.
* The two views use a shared authenticated server session and same-origin
  protected POSTs. Each review request is bound to the session's opaque
  view identifier and program generation. The browser clears displayed
  versions on offline, storage change, page hide, wait or verification failure,
  and rechecks session and evidence; a previously loaded tab cannot silently
  adopt a new session. No app data mutation, migration, restoration or activation.
* `review-snapshot.sql` adds a separate synthetic fixture table, private to
  the test schema. Only the authenticated and currently approved owner may
  obtain their own synthetic fixture via the narrow RPC, including by direct
  RPC; no client writes or access to other accounts. This does not inspect
  real production tables, attest a real device inventory or establish a
  production-authority transition. Test fixtures must be independently
  provisioned for each account and local browser before a useful review.
* Versioned SRI scripts and manifest checked at startup; generation bound
  to requests. The server makes requests only to the designated test project;
  a separate explicitly loopback-only adapter is used by CI. The access token
  is kept in server memory. No real credentials checked in.
* Existing 8 tests updated only for the new manifest and identity contract.
  New integrated test uses real GoTrue identities and a disposable local
  Supabase, seeded synthetic fixtures, actual access/permission/session
  checks and both review paths. Browser requests connect through a local self-signed HTTPS proxy at the
  fixed test origin, mapped to loopback, not actual
  public HTTPS. The browser test seeds its own local fixture outside app
  code. CI logs determine actual results; local executor lacks Supabase.
* External HTTPS, proxy/cache, real Render runtime, device verification and
  separately authorized fixture provisioning remain unverified. Local logout
  removes the opaque server session; CI also checks upstream session
  revocation in the disposable database. Do not deploy before review.
  No SQL was applied to the hosted test project or production.

Browser integration first attempt and local HTTPS retry both reached real
Auth and passed both server review checks, but the form stopped at /login.
The candidate now uses same-origin referrer policy (rather than no-referrer)
so a same-origin form can send its required Origin header; cross-origin
referrers remain suppressed and strict Origin checking is unchanged.
The next CI run must verify the hypothesis; do not treat it as proven yet.


## External P3 follow-up (v3 candidate, not deployed)
The reported shared-link failure was reproduced locally (403 instead of 200).
The public sign-in document alone now accepts ordinary UTM links and top-level
navigation from a shared link; protected routes, host, origin and session checks
are unchanged. P2 missing/unverified local evidence now has a specific Swedish
pause message; it remains a fail-closed read-only flow. Manifest v3 was rebuilt.
The test-only fixture-inputs module provides the same explicit synthetic values
used by the disposable local integration test; it is not served and does not
write anything. The browser test now also checks the missing-evidence message
before constructing a P2 fixture in its disposable context. Never seed the
owner's ordinary browser or treat synthetic evidence as real device evidence.
External positive P1/P2 checks still require a separately approved deployment
and a disposable test context with the verified matching synthetic account.
No external database writes, deployment, or production inspection in this step.
