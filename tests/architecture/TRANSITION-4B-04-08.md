# TRANSITION-4B-04-08 — verified missing original recovery

**Tested candidate:** `8ad5102019b72b52575a5d76b59294c0276a75e2`. [Final isolated GitHub job](https://github.com/malixse-commits/malix-app/actions/runs/52002814632/job/160786810783), 26 December 2026: 6/6 PASS, disposable Supabase stopped. [Initial targeted job](https://github.com/malixse-commits/malix-app/actions/runs/52002271353/job/160785065092): 5/5 PASS. Earlier approved 04-01–07 tests were not rerun. The version assertions in four earlier test files now read the current manifest generation instead of the formerly fixed generation string; no case was altered. Code commits were marked skip-ci so only the dedicated workflow run was triggered by the following workflow-only commit.

## Verified narrow recovery

Exact legacy build `2cb3175550584e9d1e3e412065f5c569cfb3b702` performs real clean logout. In the 07-A case, ordinary legacy source and owner/base are absent, explicit legacy logout flag remains, and verified marker and recovery copies survive. The new isolated coordinator accepts only this fully missing shape, not partial or foreign sources, journals, pending retirement, unknown metadata or a missing marker.

The trusted loopback bridge's new account-locked command reads the activated transition (attempt, legacy base/version, candidate, activation version and current authoritative row), verifies legacy frozen row and active phase, rechecks authenticated live session. It writes no database state. The browser independently calculates the exact original digest from the frozen base/version and requires the stored marker to match. Initial recovery also requires the activation candidate equal the frozen base and an existing active, same-owner IndexedDB record for the same attempt, clean and exactly equal to its base and current server version; no unreceived recovery. This deliberately does not infer a lost source or automatically recover divergent data.

Ordinary app modules remain blocked during review. A user can decline with no app-data writes, or explicitly confirm after rereading the server evidence and exact stored record/marker/backup state. In one IndexedDB transaction, the record is conditionally rebound to the live session and an owner-bound `missingOriginal` receipt is added, without replacing raw/base or recovery history. No legacy bytes are recreated, no retired marker manufactured, no import/save/initialize caused by the recovery. Later verified login rechecks the retained evidence and reuses the receipt. New logout is a non-destructive authenticated lock for this case; both logout lifecycle and releaseClean refuse to erase a record carrying that receipt. The source and account-specific archives remain protected.

## Actual tests

1. Clean logout -> review, decline, explicit confirm; raw/base, old marker, backup, frozen and authoritative rows and activation receipt preserved; reload idempotent.
2. Foreign login, corrupt digest, partial legacy owner metadata, and missing active IndexedDB record refused; no data replacement.
3. Actual successful read response dropped, then retry; server changes during review; confirmation refuses, local and newer server records preserved.
4. Actual pending new-generation local water data, save transport blocked, old clean logout; recovery refuses, exact dirty IDB record/backup retained.
5. Old clean logout before migration; no invented activation receipt, no empty transactional account, legacy server data unchanged.
6. Actual new-version logout after accepted recovery, SDK session removed, exact IDB record/receipt remains; new same-account login opens safely without replay/import.

## Remaining production gates

The fix is opt-in in the isolated 08 bridge only (`MALIX_RECOVERY_4B0408=1`), release generation `idb-4b-transition-04-08-v2`; no ordinary startup or production migration. Full missing-source recovery with divergent or dirty data, unknown/partial marker, no existing activated IDB record, or pending recovery is not implemented here: it fails closed and needs separate authenticated review/recovery, not destructive cleanup. An explicit IndexedDB abort injection during the new receipt transaction and arbitrary cross-tab race/physical device/hosting cases were not tested. No server-side legacy read/logout barrier was added: the pre-fence client can still clear its local source. The remaining production strategy must address obsolete readers/writers and offline clients before activation. This does not prove that unique data already deleted by an old version can be recovered. No publication; overall 4B and 4C blocked.
