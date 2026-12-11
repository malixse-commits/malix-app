# Mitt hem – 2L

## 2L.1 – Godkänt utvecklingssteg 2026-12-11

Commit 6201e90e264350552a674a5c7fec6cab8f2b98ca. Run 48770272139 / job 149932307419 passed seven synthetic history groups: 14/28/35 dates, descending unique order, Enter/Space, focus and open group retained, exact storage unchanged, zero save calls, reflection buttons retained. Reviewer approved. Test uses real browser but stubbed storage API; full app integration and actual reflection editing remain for 2L.5. Cache version must be updated before release. Main unchanged. No publication. One-time backup exception from 2K does not extend to 2L.

## 2L.2 / 2L.2a – Slutgodkända 2026-12-11

Reviewer approved runs 48804047131 and 48812430769 (job 150079722229). Actual integration: historical correction and restoration, exact identity and unknown fields, quota failure and stale storage, real account switch with identical data, separate unmarked view, last date and interval, day/week counts, two-session conflict preserving local and cloud versions. Retained old DOM control tested separately with synthetic owner provider. Temporary DB stopped. No reruns required. Main unchanged. 2L.3 authorized only on development branch; no release.

## 2L.3 – Slutgodkänt

Reviewer approved runs 48814219234 (job 150085435686) and 48814994403 (job 150088183827). Real app/local DB: cancel, single duplicate deletion, preservation, sync, quota, stale confirmation and account switch passed. Controlled browser fixture: initial render, pagination, confirmation and correction race tests all retained changed storage byte-for-byte, zero save calls. Latest snapshot API integration remains for 2L.5. No publication; backup exception does not extend to 2L.
