# TRANSITION-4B-04 – deployment boundary and user guidance

**Scope:** isolated test only; no authorization to deploy. Exact legacy commit: `2cb3175550584e9d1e3e412065f5c569cfb3b702`. Previously approved release: `idb-4b-transition-02-v1`, bridge from `ff327b8`. Test replaces only the legacy cloud config with disposable local anonymous credentials; Chromium routes legacy resources from the exact checkout, then uses the verified loader over the same loopback origin. Synthetic writes use the real legacy Storage API and sync path, not physical devices or ordinary entry forms.

The old deployed JavaScript has no profile migration fence. Server CAS/RLS can deny old writes after activation, but cannot stop already downloaded code from changing its own localStorage, especially offline. The new profile must refuse changed originals while open, and must verify identity and common base before importing; a lost response must not replay a merge. Never interpret a legacy status string or an HTTP 2xx with zero updated rows as a successful write. Existing RETIRE-4B-01, START-4B and 4B6 cover newer guarded legacy tabs, prepare/activate loss and base conflicts; this test targets real pre-fence code. A server role is not a local browser write lock.

## Later deployment gate (not implemented)
- Confirm a supported update and recovery path before account activation, including physical mobile browsers, genuine hosting/caching, dormant tabs, offline profiles, and unknown bases. Stop old writers before verified import. Do not rely on every old client seeing newer JavaScript.
- Reconcile exact original bytes, authoritative version, pending entries and receipts; unknown or conflicting sources remain protected for review. Never forcibly clear a browser, localStorage or IndexedDB, or silently fall back.
- Keep production deployment blocked until a safe user-visible upgrade/retirement and rollback plan is independently accepted. A test passing does not prove that every old offline client can be identified or recovered; old local concurrency bugs remain.

## Draft user guidance for later review
"Det finns en ny appversion. Om du har arbetat utan internet eller haft en gammal flik öppen kan det finnas uppgifter som ännu inte har sparats i molnet. Radera inte webbläsardata och logga inte ut eller byt konto innan uppgifterna har kontrollerats. Sluta lägga in nya uppgifter i den gamla fliken. Anslut till internet och följ den verifierade uppdateringsvägen när den erbjuds. Om appen säger att övergången är pausad, låt de lokala uppgifterna vara kvar och kontakta support. Välj inte att ersätta en version innan båda har granskats."

Do not promise that this notice can be displayed by presently offline or already loaded old code. No production activation, no main changes.
