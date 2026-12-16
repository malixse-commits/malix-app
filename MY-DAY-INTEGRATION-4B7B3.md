# 4B.7b.3 – Riktad slutkomplettering av säkerhetsgrunden
Datum 2026-12-16. Bas f02dc3d18deecc9ba1dd4e1e004dffe2434e45f9. Endast my-day-review. 4B.7b.2 delgodkänd. Följ granskningsgrinden: ingen 4B.7c, ingen mat-/övrig modulintegration, inget 4C, ingen publicering eller produktionsändring. Detta är delresultat, inte slutgodkännande.

## 1. Grundorsak till tidigare rensningstestets fel – konkret evidens
Tidigare röda integrationskörningar 49798689572, 49799162169 och 49799416042 kvar. Senaste av dessa, job 153430285324, 13 PASS därefter 'active' !== 'empty'. Testet använde waitForFunction med en Promise-returnerande asynkron IndexedDB-predicate. Separat faktisk Chromium-diagnostik i lokal Playwright Python (inte CI-version): Promise som löser false returnerade JSHandle med json_value false efter 57 ms, bara ett predicate-anrop. Ingen faktisk polling av det upplösta booleska värdet. 
5322a8bfc06f1c6ee3f53f6de31907557ecb0ed7: ändrade ENDAST tests/browser/cloud-idb-4b7b.cjs. Reproducerar exakt samma fenomen i pinnad Playwright 1.56.1 i CI genom waitForFunction(()=>Promise.resolve(false)), vars returnerade handle verifieras false. Ny durable()-funktion läser records/active i auktoritativa IDB, väntar på tx.oncomplete och stänger anslutningen. awaitEmpty() inväntar varje verklig evaluate/läsvärde i Node och återläser tills mode empty eller tidsgräns; exakt slutkontroll kvar, dessutom base null, lifecycle undefined, båda serverrader borta och serverns tombstone verifierad. Diagnostik loggar endast struktur/status för syntetiska testdata, inga tokens.

Verklig lokal Supabase-integration 49853755139, job 153619814945, commit 5322a8bfc06f1c6ee3f53f6de31907557ecb0ed7: SUCCESS, 14 PASS. Exakt tidigare 13 moment + avbruten serverradering. Programkoden är IDENTISK med föregående kandidat (cloud-sync.js, storage-transaction.js, my-time-mobile.js, my-day-summary.js oförändrade). Loggen:
- pinned Playwright resolved false async predicate without polling
- server committed before HTTP receipt: mode active, revision 12, lifecycle erase, rawKeys 5, hasBase true, conflicts 0. SDK session fanns vid reload.
- restart after committed server erase: vid 34 ms fortfarande mode active, revision 12, lifecycle erase, rawKeys 5, hasBase true
- vid 136 ms mode empty, revision 13, rawKeys 0, hasBase false, conflicts 0.
- cleanup committed; exakta assert för raw {}, base null, conflicts och lifecycle undefined, båda serverrader null och phase deleted.
- PASS server erase committed, page reload before receipt, tombstone verified and local copy cleared.
- COMPLETE actualCloudModule=true, actualAuth=true, actualLocalSupabase=true, fullApp=false, physicalMobile=false.
Detta fastställer att tidigare slutkontroller observerade data för tidigt, inte att rensning alltid misslyckades. Den faktiska rensningen fungerar i verifierat scenario utan någon programändring. G4B7-06 är inte helt stängd eftersom andra livscykelscenarier återstår.

## 2. Matregression 3A.3 – riktad reproduktion
2317891fab793fe26df427e565866dc4a395f694: lade till .github/workflows/my-day-food-regression-4b7b3.yml samt tests/browser/food-regression-diagnostic-4b7b3.cjs. Exakta källversioner checkades ut read-only i separata jobs med syntetiska konton, faktisk Chromium + lokal Supabase baseline. Samma originaltestblob 7640533b4935208c37df43171cf3b3560ef7fcbe i alla tre versioner. Originaltestet körs helt oförändrat en gång per version. Instrumenterad kopia skapas i testmiljön och körs två gånger per version; bibehåller samtliga assertions; om portionsknappen inte kan klickas loggas faktisk lokal stock/meals/cooked/journal, förväntat ID, synliga knappar/vyer, app readiness, cloudstatus, serverstock och page errors, därefter kastas ursprungliga felet igen. Inga matprogramfiler eller äldre test ändrade.
Run 49853949934: samtliga 3 jobs success, 9/9 försöken godkända.
| Version | Job | Original | Diagnostisk kopia |
|---|---:|---:|---:|
| ff3fbf6384bfe5f83f58adafcba1c30fd9af7e22 (senaste verifierade 3A.3-pass före första fel, run 49796072307) | 153620506433 | 1/1 | 2/2 |
| 4990d06157c7ca594a7ef19e72d6e1eccead79dd (första observerade 3A.3-fail) | 153620505678 | 1/1 | 2/2 |
| 5322a8bfc06f1c6ee3f53f6de31907557ecb0ed7 (aktuell säkerhetskandidat) | 153620506771 | 1/1 | 2/2 |
Alla passerar samma ursprungliga kontroller av exakt stock/meal/cooked, rollback, portionernas faktiska UI, bevarade ingrediensfält och slutlig moln-/andra-enhetens state. Tidigare fel var en UI locator-timeout, inte en bevisad förlorad sparad portion. Felet har också tidigare observerats i regression 49799416161 job 153429660389. Dagens reproduktion visar att felet är intermittent i genomförda körningar, inte fastställt om timing/test/visning/synk. Ingen fel-diagnostik triggade i de nio godkända försöken, alltså ingen bevisad rotorsak. Ingen riktad regressionsrättelse av matkod genomförd. Fortsatt observation vid samlad testning. Ingen integrering av matdelen.

## 3. Regression och modultest på identisk programkod
Commit 5322a8bfc06f1c6ee3f53f6de31907557ecb0ed7:
- 49853754897, samtliga fem modultestjobb success. 45/45, tidigare grupper oförändrade.
- 49853754979, 6/7 jobb, 38/39 sviter. Safety job 153619815590: 11/11 sviter, 104/104 isolerade kontroller och 3A.3 PASS. Historical 1/1, home 10/10, stock 7/7, inspiration 7/7, meal-complete 1/1. Min dag 1/2, job 153619815411: original legacy 4B2 6/8 (boundary, reflectionBoundary FAIL). Tidigare run 49798689343 hade dessutom tabs FAIL lost successful write; det röda resultatet bevaras även om tabs passerade denna gång. B4B2-01 fortsatt blockerande för hela ordinarie legacy-appen; ingen originalteständring. IDB motsvarande grupper godkända i två faktiska isolerade moduler.

## 4. Ytterligare riktade livscykeltester
af2815db5eb1830a73de07ba74e75a3ffa314c90: utökad befintlig testfil och workflow med två separata jobb (full/lifecycle), på SAMMA programkod som 5322a8b. Inga äldre moment ersatta. Följande nya scenarier med faktisk SDK/local Supabase, faktiska UI-moduler, riktade hållpunkter i riktig nätverks- och IDB-kedja:
- eraseDuringMigration: server prepare genomförd, response hålls, extern server erase, aktivering ska avvisas, auto klient ska rensa vid tombstone; gammalt auth REST insert ska ge 403.
- eraseDuringLocalWrite: håll en verklig IDB readwrite tx, observera queued erase-intent före queued UI-save, release, kontrollera durable marker och exakt raw före rensning, inga falska success, server och lokala data borta.
- eraseDuringSyncOtherDevice: faktisk remote save committad, HTTP-kvitto hålls; extern erase före kvitto; krav att gammalt kvitto inte godkänns som ny synkad state; separat faktiskt offline klient återansluter och rensar.
- accountSwitchWhileMigrating: verklig GoTrue suspend mitt i väntande activate response, försök B sign-in nekas så länge operationen pågår, gammalt svar ska avvisas, därefter faktisk B login får inte läsa/adoptera A:s prepared state; A:s återinloggning återupptar egen auktoritet. Detta testar spärrat försök + faktiskt kontobyte efter unwinding, inte samtidig framgångsrik B-inloggning innan gammal migration returnerar.
- interruptedLogout: håll verklig SDK logout-request före serverkall, exakt tom lokal post med logout-intent, reload, verifiera faktisk server-revocation av ursprunglig sid och bevarad molndata.
- reflectionReceiptAccountSwitch: faktisk native IDB reflection commit; oncomplete delivery hålls; verklig A suspend och B login innan gammalt kvitto levereras, ingen A-data i B-vyn, A re-login ser egen exakt reflektion och sync; B data oförändrade.
Körning 49854463512, lifecycle job 153623864291, full job 153623865302; vid dokumentering ännu inte slutförd. Dessa är nya testkrav, inte godkända resultat. Äldre klient testas via verklig REST-auth bypassförsök, inte full äldre app i dessa scenarier. Kompletterad modultest 49854463590, regression 49854463575. Resultat ska läsas från respektive jobb.

## 5. Kvarstående granskningskrav
G4B6-01 ny inloggning/sessionsbyte efter rollback: ej genomfört i detta delsteg.
G4B6-02 beständig betrodd verifiering och aktualitet backup: ej genomfört.
G4B6-03 återfinning/restore av importerade konflikter: ej genomfört.
G4B7-01 Min tid tidigare verifierad, nytillagt dagsreflektion + verkligt A->B-scenario väntar utfall.
G4B7-02/03 tidigare godkända IDB testgrupper bevarade, fysisk mobil kvar.
G4B7-04 beständigt konfliktbevarande åter verifierat i full integration; säker återställning/val av konfliktkopior ej implementerad.
G4B7-05 samtliga tidigare verkliga auto renewal, offline expiry, reconnect, revocation och relogin PASS igen i 49853755139.
G4B7-06 avbruten erase/reload bekräftad godkänd; ytterligare deterministiska tester enligt sektion 4 väntar utfall. Återanslutande äldre full app, fullständig kontorensning inklusive arkiv och alla åtkomliga enheter kvar. Frånkopplade kopior kan inte fjärraderas; servern måste neka återintroduktion och uppgraderad klient verifiera/rensa vid återanslutning.
B4B2-01 öppet för legacy full app. Matregression intermittent, exakta orsak okänd.
Ingen ny arkitektur, ingen ändring av programkod i de här tre commits, inga kostnader initierade, ingen publicering eller produktionsdatabas, mat/hem/närvaro/sömn/kompass orörda. Produktionsbackup/restore, fysisk mobil, fullständigt integrerad app kvarstår.

## 6. Slutförd riktad livscykelkörning och efterföljande rättelse
Run 49854463512, job 153623864291, commit af2815db5eb1830a73de07ba74e75a3ffa314c90: FAILURE, 4/6 grupper. Detaljlogg läst.
- eraseDuringMigration PASS: verklig servererase efter prepare, activation nekad; lokal prepared revision 1 med fem rånycklar rensades till empty revision 2 efter 4302 ms. Legacy REST insert nekades.
- eraseDuringLocalWrite PASS: köad raderingsmarkering vann före lokal UI-skrivning, exakt tidigare raw bevarades fram till faktisk rensning, inga falska sparbesked; empty revision 4 och serverstatus deleted verifierade.
- accountSwitchWhileMigrating PASS: faktisk GoTrue utloggning under väntande activate-kvitto, B-försöket blockerat tills operationen avvecklats, verkligt B-login därefter utan tillgång till A:s staged data, A återupptog egen state. Ej bevis för samtidigt framgångsrikt B-login före gammal operation avslutas.
- reflectionReceiptAccountSwitch PASS: faktisk IDB commit av A-reflektion, leverans av oncomplete hölls, verklig utloggning och B-inloggning före kvitto, ingen A-data i B-vy, A:s reflektion återläst och synkad, B oförändrad.
- eraseDuringSyncOtherDevice FAIL: verklig serverradering efter server-save men före fördröjt HTTP-kvitto; klienten returnerade {ok:true,result:"synced"}. Det är en konstaterad programavvikelse, inte samma testfel som tidigare erase/reload. Efterföljande kontroll av andra offlineenhetens rensning kördes inte eftersom assertionen stoppade gruppen.
- interruptedLogout FAIL: efter hållpunkt före verklig SDK logout-request, lokal state empty med logout-marker, omladdning före serveroperation; ursprungliga server-sessionen kunde fortfarande verifieras efter 30 s. Orsak ännu ej fastställd. Inga assertions ändrade eller försvagade.
Programrättelse a02db22cbd1461be404ba4a02bfe5ce8f653f02d, endast cloud-sync.js: gemensam confirmActive verifierar autentiserad serverstatus på nytt efter activation- och save-kvitto, före lokal resume/settle, avvisar deleted och använder befintlig lokal rensningsväg. Guard både före och efter nätverksanrop. Avgränsning: ingen distribuerad atomäritet mellan sista statuskontroll och lokal commit; tombstone/serverfence och senare återkontroll måste fortsatt verifieras. Samma commit lägger till logoutdiagnostik (antal verkliga logoutrequests, booleskt före/efter SDK-session, lokal mode/intent/rawKeys, revocation) utan att exponera tokens eller ändra exakta assertions. Ingen ytterligare logout-programrättelse innan grundorsaken fastställts.
Ny kandidat a02db22...: modultester 49855765122, full + lifecycle integration 49855765334, regression 49855765093; ännu inte slutförda vid avrapportering. Föregående identiska programkod: moduler 49854463590, alla 5 jobb success; regression 49854463575, 6/7 jobb, endast original legacy my-day job failure. 49854463512 full job 153623865302 ej slutfört vid avrapportering. Ny säkerhetskandidat måste verifieras separat, tidigare gröna resultat får inte räknas som godkännande av ändrad programkod.
G4B7-01 dagsreflektionsscenariot med verkligt kontobyte nu godkänt på föregående programkod; G4B7-06 avbruten erase/reload, erase/migration, erase/queued-write godkända på föregående programkod, stale-receipt korrigerat men ej verifierat, interruptedLogout underkänt och ej löst. G4B6-01/02/03 och säker restore för G4B7-04 fortsatt öppna. Fysiska mobiler och äldre full app efter radering ej verifierade. 4B.7b.3 inte fullständigt slutfört.
