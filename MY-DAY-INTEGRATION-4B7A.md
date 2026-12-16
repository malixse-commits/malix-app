# 4B.7a – Första integrerade modulsnittet och verifieringsgrind
2026-12-16. Bas 6aaff098fd221805828f65dd851f569235865f66. 4B.6 godkänd med kvarvarande integrationskrav: rättad körning 49737444364, job 153217836955, åtta PASS, verklig äldre appstart och synkning, verkligt utgången GoTrue-token. Migrationskvot 49737094630 godkänd. IndexedDB är beslutad riktning, ingen ny generell teknikjämförelse. Endast my-day-review. 4B.7 är PÅBÖRJAD, inte komplett.

## 1. Integrationsordning och faktiskt utfört
Granskaren godkände gemensamt lagringsgränssnitt, auth/moln/kontolivscykel, Min dag, Mat och lås, Mitt hem/närvaro/sömn/kompass, äldre/indirekta skrivvägar. Detta delsteg implementerar det första gränssnittet och använder två faktiska Min dag-moduler som avgränsat tidigt integrationsprov (steg 3 före slutfört steg 2, uttrycklig avvikelse från föreslagen sekvens). Fullständig autentisering och molnsynkning måste integreras innan full appstart kan aktiveras. Ingen ordinarie appstart eller produktionskonfiguration aktiverar denna lagring. Det är inte en fullständigt integrerad app och ingen release.

- storage-transaction.js (ny): samma princip som 4B.4: en authoritative IDB active-post med ägare/session/epoch/revision, råvärdesmap/base/dirty; exakt raw-check och commit i samma readwrite-transaktion, success endast oncomplete. Synkron read-only minnesprojektion av senaste bekräftade version, ej andra aktiva datakällan; aldrig skrivning till localStorage. BroadcastChannel för invalidation och omläsning över flikar, inte lås eller sanningskälla. Same-document event först efter commit. Kvot/abort/open fel ger inget success. Lås- och datumberoenden valideras i transaktion, kräv exakt revision/token och ändrade nycklars expected raw; DATE-scope, ID, dubblett, bevara andra dagar och okända DAY-fält. Begränsat write API auktoriserar endast TIME, TIME lock, DAY, inte övriga modulers skrivningar. Inga nätverksanrop inuti IDB.
- my-time-mobile.js: verklig UI-kod för create/edit/delete/follow/time-lock använder gemensam awaited transaction i explicit mount; befintlig färgbetydelse, fält, datum, befintlig låsmodell och renderfunktioner behålls. Sparbekräftelse och utkasttömning efter commit; stale/reject ger möjlighet att kontrollera aktuell version. Samma fliks moduler uppdateras efter commit. Den gamla synkrona vägen är fortfarande kvar i ORDINARIE legacy-starten, inte fallback i IDB-läget.
- my-day-summary.js: verklig saveDay/saveReflection och äldre TIME-reflektionsöverföring ansluten i mount; beroenden DAY/TIME/time-lock/food-lock/legacy lock; okända fält bevaras, exakta textvärden inklusive ledande newline. Utkast kvar vid avvisning. Legacy food-form API avvisar uttryckligen skrivning i isolerat läge tills matdelens anrop inväntar transaktion; inga falska success. Automatiska snapshots/vecko-/månadsskrivare inte integrerade.
- tests/browser/my-day-idb-4b7.cjs: loopback-sida som laddar de TVÅ faktiska appmodulerna och nya core; inga gamla appskript, inte index.html, ingen verklig auth/Supabase i detta modultest. Syntetiska sessionsobjekt och data. Mount kräver loopback, separat testdatabasnamn, ingen befintlig malixFoodStorage/MALIX_CLOUD/activeStorage, ingen äldre aktiv malix-data i localStorage. Appens normala start laddar inte den nya core, får inte aktiveras innan övriga steg. Avvisad operation i mount går aldrig till legacy. Test kontrollerar localStorage helt tomt.
- .github/workflows/my-day-idb-4b7.yml: pinned Playwright 1.56.1, fem browserprofiler, public repo/branch guard, inga hosted-projekt eller hemligheter. Tidigare testfiler oförändrade.

## 2. Versions- och testhistorik (inga röda resultat borttagna)
Core commit e1cb99f63e832228d71a2b577e82bb64eda9fefb. Tid 65045e660d3acd067dee22b1edd96f7c8457cbc2. Reflektion 7e70e1aed9430c35b6a95821390be015443e58d9. Core draft owner 8fa8885f2c7ab989fb0902afcf3b09630bac3626. Första modultest e6d75fa68514b434875166e83e1ccd4e50ea0f41. Första workflow b52ffc12f681cc95cd99f66cb9e010fdd1d1f9a0, run 49753659322, samtliga fem jobb failure; lock efter annan modul sparat (samma-fliks invalidation saknades), boundary-testets förberedelse blockerade den avsedda seam, abort-testet saknade bevis att injektionen hade träffat före återställning.
- f28d02bbe7fef6763e26ddb9114ad353d5f5d18c, run 49753756360: deterministisk faktisk IDB transaction-start observeras, konkurrenten skrivs före den köade transaktionens get. Samtliga fem jobb fortfarande failure (normal/lock efter annan modul kvar). WebKit 6/7; de två boundary-grupperna, tabs, lockRace, sessionRace, abort passerade.
- 22492648c23877d865793525a743c370da9d2d4e: samma-dokument commit notification och obligatoriska beroenden/date scope i transaktion.
- dbaf39620a5f9a7dba5a2b4c99d4703271c116a3: exakta textarea-rawvärden och migration cleanup.
- 76a1fc45f977128d7f2d97984b7fc0e005b98e43: slutlig verifierad modulkandidat; abort måste ha faktiskt träffad IDB-put och avbruten transaktion, exakt ledande newline och okända fält, missing-dependency/outside-date/invalid-date kontroller.

## 3. Verifierade resultat på samma modulkandidat
Run 49754142883, commit 76a1fc45f977128d7f2d97984b7fc0e005b98e43: success i samtliga fem jobb, detaljerad logg läst i varje. 8/8 per profil, 40/40 sammanlagt.
| Profil | Jobb | Gruppresultat |
|---|---|---:|
| Chromium | 153272880985 | 8/8 |
| Firefox | 153272879795 | 8/8 |
| WebKit | 153272880717 | 8/8 |
| Android-emulerad | 153272880741 | 8/8 |
| iOS-emulerad | 153272880472 | 8/8 |

normal: faktisk UI create, edit, delete, follow, lock, reflection, exact text/newline/unknown fields och okänd felaktig rånyckel bevarad. boundary: verklig konkurrerande readwrite tx äger write lock, faktisk UI-write köas (observerat transaction-anrop), ingen success medan väntar, vinnande event/revision bevaras, stale draft kvar. reflectionBoundary: motsvarande konkurrerande skrivning av annan dagsreflektion; nyare date bevarad, gammal draft kvar, ingen success. tabs: 12 rundor per profil, växelvis två/tre verkliga tabs, alla readwrite transactions i kö före frigörande av en hållande IDB-tx, exakt en vinnare, explicit retry av resterande utkast, exakt 30 event per profil efter retries; 60 rundor och 150 syntetiska event totalt. lockRace: lock köas först, save efter; lås bevarat och sen save avvisas. sessionRace: A pending, syntetisk B session före transaktionens start, ingen mutation; ny A session kan inte återanvända gammal proof. dependencyGuard: saknade låsberoenden, ändring av annat datum, ogiltigt datum nekas. abort: verklig IDB tx.abort efter put-injektion, exakt träff verifierad, originalet kvar och retry fungerar. Ingen localStorage-skrivning i mount.

Deterministisk boundary-test motsvarar det gamla setter-seamens säkerhetskrav i nya dataauktoriteten: en verklig konkurrerande skrivning sker efter UI-kontroll men före den köade transaktionens kontroll, vilket avvisar stale. Originalet tests/browser/my-day-verification-4b2.cjs finns kvar oförändrat. De nya testerna bevisar säkerhet i just detta integrerade modulsnitt, inte alla appskrivare. Ingen faktisk normal-app-start med IDB, ingen molnsynk/auth/migrationslifecycle i modultest. Ingen fysisk mobil.

## 4. Regressioner
Första fulla äldre regressionskörning efter moduländringar: 49753607080, commit e6d75fa68514b434875166e83e1ccd4e50ea0f41. 38/39 testsviter PASS, 1 FAIL (tests/browser/my-day-verification-4b2.cjs). Tidigare 37 tidigare regressioner + my-day-safety-4b PASS; original 4B2 5/8 (tabs, boundary och reflectionBoundary underkända), logg 153270820501. Detta är ordinarie legacy-appen; bevisar inte full integrerad säkerhet. Ny regressionskörning på samma commit som godkända modultestet: 49754142939, pågår vid dokumentets skapande. Även den kör legacy-starten, inte en full IDB-app. Slutlig regression ska avse en enda FULL integrerad programversion; kravet ej uppfyllt.

## 5. Kvarvarande integration per modul och skrivväg
| Område | Status | Nästa konkreta beroende |
|---|---|---|
| Gemensam adapter | Delvis implementerad, riktat modultest grönt | Verifierad bootstrap/migration från 4B.6, hela livscykeln, full write API och kontroll av oauktoriserade skrivvägar |
| cloud-sync.js, auth, kontolivscykel | Ej ändrad | Ersätt snapshot/journal/base/push/pull/recovery/clear/logout/delete och auth-session generation med samma authority; koppla 4B.6:s per-konto gate till riktig appstart och local Supabase |
| my-time-mobile.js | Riktat integrerat, 8/8 grupper i varje miljö | Full auth/cloud och appstart; faktisk migrering |
| my-day-summary.js | Riktat integrerat | Legacy mat-API, week/month frozen snapshot, faktisk sync/auth/migration, ytterligare test av automatisk TIME-migration |
| app.js / diary.js / food-history.js | Ej ändrad | malixFoodStorage read/write/commit och forms, måltider, reflektion, stock/recipe; await hela commit före UI-kvitto |
| food-day-lock.js | Ej ändrad | Gemensam låsadapter, modern/legacy lock och UI event, matlås-/reflektionrace utan ändrad modell; tidslåsets del i my-time är ansluten |
| meal-stock-bridge.js, meal-log-polish.js, kitchen-item-cleanup.js, smart-kitchen.js, smart-week-plan.js, user-recipes.js, calm-navigation.js | Ej ändrade | Indirekta food store/commit, multi-key, shopping/stock/plan, gamla matformulär |
| cleaning-square.js / cleaning-room-data.js / cleaning-flex-log / cleaning-monthly / cleaning-reflection-history-edit | Ej ändrade | Direkta skrivare, gemensamma tokens, städ/historik |
| inner-compass.js, presence-care.js, presence-done.js, sleep-care.js, self-care.js, water-tracker.js, evening-meal-mirror.js, food-preferences.js | Ej ändrade | Alla egna direkta writes och owner-scoped snapshots |
| calm-ready.js / my-month.js | Ej ändrade | Frysta veckor/månader, riktning, bevara fält/perioder |
| Legacy forms, auto migrations, recovery/erase/clear, index.html | Ej ändrade | Ingen legacy-aktiv skrivväg får finnas kvar när full app byter authority. Säker migrering och kontroll av cache/äldre flikar. |

Inventeringens exakta gamla skrivvägar i MY-DAY-WRITE-COORDINATION-4B3.md. Fortsatt statisk audit och dynamiska checks behövs för alla direkta/indirekta writes, även cached setters/clear/named properties. I normala appen är localStorage fortfarande aktivt, i den isolerade mounten är ENDAST IndexedDB aktivt. Ingen dual write, ingen migration av verkliga data. Utformningen är medvetet inte ett komplett API för mat/hem/cloud än.

## 6. Granskarens kvarvarande fynd och krav
G4B6-01: verifierad ny session efter rollback/byte telefon saknas. G4B6-02: senaste checkpoint vs senare osynkade uppgifter fortfarande ej fullverifierat i integrerad app. G4B6-03: sökbar/återställningsbar konflikthantering saknas. Beständig signing, verkligt kontobyte under migration, deterministisk erase/migration, full rensning anslutna klienter och tombstone på återanslutande gamla offlineklienter, cache/kompatibilitet, fullständigt offline- och synkflöde kvar. Frånkopplade lokala browserkopior kan inte fjärraderas; först vid återanslutning kan servern neka återintroduktion och uppgraderad klient verifiera/rensa. Ingen faktisk full lifecycle på detta snitt, 4B.6-resultat endast tidigare underlag. B4B2-01: båda motsvarande nya boundary-tester godkända i modulsnittet, fortsatt öppet i ordinarie legacy-appen. Stäng inte förrän hela appen är integrerad och samma kandidat genomfört regressionerna. Inga tidigare tester försvagade.

Ingen ändring av skyddade grenar, produktionsdatabas, UI-layout, färgers betydelse eller FREE/PLUS-regler. Ingen publicering eller ny kostnad initierad. Produktionens backup och oberoende restore, fysisk mobilverifiering kvar. 4B.7a lämnas som verifierat delsteg, inte fullföljt 4B.7-uppdrag. 4B ej slutgodkänd, inget 4C.

## 7. Samma revisions äldre regressionskörning – status vid överlämning
Run 49754142939, commit 76a1fc45f977128d7f2d97984b7fc0e005b98e43. 37 godkända och 1 underkända sviter i slutförda jobb.
- browser (meal-complete): in_progress, job 153273226409.
- browser (safety): success, 11 PASS, 0 FAIL, job 153273226899.
- browser (stock-recipe): success, 7 PASS, 0 FAIL, job 153273226978.
- browser (history-home): success, 10 PASS, 0 FAIL, job 153273227027.
- browser (historical-audit): success, 1 PASS, 0 FAIL, job 153273227080.
- browser (inspiration-plan): success, 7 PASS, 0 FAIL, job 153273227157.
- browser (my-day): failure, 1 PASS, 1 FAIL, job 153273227256.
Den ursprungliga 4B2-verifieringen gav 6/8; exakt boundary och reflectionBoundary underkända i legacy-starten. Samma revisions nya isolerade IDB-modultest gav 40/40. Detta är inte samlad regression av en fullständigt integrerad app. Status avser avläst jobbutfall, inte förväntat framtida utfall.
