# P3-TESTRELEASE – access foundation candidate (not deployable yet)

Base: f8afa0cdf76855b43f6411336d598c91977246c3. Generation: p3-testrelease-access-v1.
This is the first concrete code candidate, not the complete release. The local
P3-access prototype's deny-by-default routes, protected static assets,
no-store policy, separate test permission and live session checks are adapted
to an external fixed origin and the designated test Supabase project.
No existing prototype or ordinary app startup is changed.

* Dedicated Node entrypoint, no dependencies, no static directory serving.
* Test-project-only API destination; publishable key only. Password sign-in
  is server-side; access tokens remain in bounded volatile server memory.
  Browser receives an opaque Secure, HttpOnly, SameSite=Strict cookie.
  No signup, refresh or app-data operations. Logout invalidates the local
  server session; upstream Auth logout is not implemented in this candidate.
* Each protected request checks Auth and the separate permission RPC.
  SQL is a proposed test-only schema; not applied anywhere. The RPC derives
  identity from the verified JWT, verifies a matching auth.sessions row and
  checks a private approved-tester table. No client table privileges.
* A strict two-file SHA-256 manifest is checked before listening; versioned
  script URL plus browser SRI. HTML, script, manifest and session route
  are all protected. This is not a substitute for trusted deploy provenance.
* The visible Swedish review shell contains no account data. It does NOT
  yet connect the existing P1-R2-GATE or P2-R1 decision/data logic, nor does
  it start the full app. It has no migration/activation operations.

## Actual development evidence
Node 24.24.0: `node --test server.test.cjs` 8/8 pass; generated manifest
matches checked-in manifest. Tests use loopback and fake Auth responses,
not actual Supabase or Render. A targeted GitHub Actions workflow runs only
these tests, no deployment or database initialization.

## Before external deployment
Independent review of this foundation first. Remaining candidate work:
adapt the previously approved P1 and P2 snapshot/decision interfaces to
separate test Auth and trusted synthetic fixtures, including local evidence
handling and stale review invalidation; bind the complete review release
to the manifest. Review SQL permissions in disposable local Supabase with
actual JWT/session revocation and test identities; verify the exact test
project and disable public signup. Add browser tests for access revocation,
account switch, aborted loads, offline/cache and IndexedDB preservation.
Verify Render reverse-proxy host/proto behavior, HTTPS, no auto-deploy,
separate test secrets/config, no production connectivity and zero cost.
The login rate limit is a simple process-wide local guard, not a verified
external abuse control; Supabase Auth rate limits and tester access must
be checked. An already delivered response cannot be remotely revoked.
No service-worker/offline data is introduced here. No actual user data
or credentials entered. No SQL applied, no deployment, no P3-A1–A9 result.
The neutral Render instance must remain neutral until a complete reviewed
test candidate and separate deployment decision. Main/production unchanged.
