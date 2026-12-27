# Produktionsförberedelser 4B – P2-R1-PROTOTYP

**Datum:** 2026-12-27. **Status:** avgränsad isolerad prototyp och riktade tester slutförda; inväntar oberoende granskning. Utgångspunkt: `c82530d6918537963e6d3a9a9677e63be8f08275`. Testkandidat: [`54d685ad231fbc8e312622a302cb4c438234e5fd`](https://github.com/malixse-commits/malix-app/commit/54d685ad231fbc8e312622a302cb4c438234e5fd).

## 1. Genomförd funktion

En separat, icke-aktiverande granskningsvy visar verifierade lokala IndexedDB-uppgifter, den aktuella serverversionen och en verifierbar tidigare gemensam version var för sig. Användaren kan granska, vänta eller kontrollera igen. Ingen version tillämpas. Granskningen är pausad även när underlaget har verifierats. Verifierad kontoidentitet, giltig session, historiskt migreringsunderlag och en befintlig ägarbunden post krävs. En ändrad källa eller session gör tidigare resultat inaktuellt.

Den separata testservern är endast avsedd för granskning och saknar operationer för ändring av appdata. Den avgränsade databasrollen kan endast läsa verifieringsunderlag. Den isolerade vyn öppnar inte ordinarie appstart eller den tidigare godkända återhämtningen; den använder befintlig lokal databas enbart för en läsande transaktion. Vid saknad databas stoppas granskningen; ett eventuellt skapande under öppningen avbryts. Ingen lokal post eller historiskt kvitto skapas, ändras, återanvänds för aktivering eller raderas.

## 2. Faktiska testresultat

[GitHub Actions – fullständig logg](https://github.com/malixse-commits/malix-app/actions/runs/52075841800/job/161020924974). Jobb 161020924974: success. Loggen visar exakt kandidat, sju PASS-resultat och avstängning av tillfällig Supabase.

| Acceptanskriterium | Verifiering | Resultat |
|---|---|---|
| A1 | Unika osynkade uppgifter visas separat; exakt befintlig lokal post, backup, historiskt kvitto, serverrad och historisk bas kvar. | Godkänd |
| A2 | Faktiskt olika syntetiska lokal-/serverversioner och verifierad historisk bas visas var för sig. | Godkänd |
| A3 | Avstå, omladdning och avbruten granskning lämnar lokala och serverlagrade uppgifter oförändrade. | Godkänd |
| A4 | Fel konto, faktiskt kontobyte, ny session och återkallad session stoppar obehörig granskning och återanvändning av gammalt granskningsunderlag. | Godkänd |
| A5 | Saknad databas, fel schema, saknad post, skadade/partiella/främmande uppgifter och okänd bas ger paus utan att skapa schema eller rensa befintliga uppgifter. | Godkänd |
| A6 | Faktisk ändring av syntetisk serverversion och lokal post medför att den tidigare synliga granskningen ogiltigförklaras. | Godkänd |
| A7 | Prototypen kan inte starta övergång eller annan appdataändring; bevarade syntetiska uppgifter och historiska kvitton kvar, ingen påtvingad utloggning. | Godkänd |

**7/7 nya riktade kontroller, 1/1 GitHub-jobb.** Testmiljön använde Chromium och separat tillfällig Supabase på loopback. Testkonton och motsvarande historiska rader/pointer skapades som syntetiska testfixturer; inga verkliga konton eller faktiska migreringar användes. Test A2 och A6 gör avsiktliga syntetiska dataändringar från testuppställningen för att verifiera gränsen; prototypen gör inte dessa förändringar. Tidigare testsviter har inte körts om.

## 3. Exakt ändringsomfattning

Sex nya filer, inga ändrade tidigare programfiler:

| Fil | Syfte |
|---|---|
| `tests/architecture/profile-missing-review.js` | Avgränsad granskningsvy och läsande kontroll av befintligt lokalt underlag. |
| `tests/architecture/missing-review-server-p2-r1.cjs` | Separat testserver. |
| `tests/architecture/missing-review-gateway-p2-r1.cjs` | Ägarbunden servergranskning och kontroll av aktuellt underlag. |
| `tests/architecture/local-p2-r1-review.sql` | Läsande funktion och begränsad roll enbart i testdatabasen. |
| `tests/architecture/missing-review-p2-r1.cjs` | Riktade prov A1–A7. |
| `.github/workflows/production-p2-r1-review.yml` | Avgränsad testkörning och avstängning. |

Separat prototypgeneration: `idb-4b-p2-r1-review-v1`. Ordinarie appstart, tidigare 4B-programgeneration, tidigare godkänd återhämtning och REDO-prototyp är oförändrade.

## 4. Kvarvarande begränsningar

- Prototypen hanterar en snäv, verifierbar historisk situation med saknat äldre original, exakt identifierbar migrering och en befintlig lokal post. Lokal bas måste stämma med den belagda aktiveringsbasen eller aktuell serverversion. Okända mellanliggande baser, pågående återhämtning, skadat underlag och andra format stoppas konservativt. Den läser inte in eller rekonstruerar en saknad databas. 
- Webbläsaren saknar heltäckande kontroll över verkliga äldre eller frånkopplade enheter. Test A5 verifierar saknad databas, alternativt befintligt schema och tom post i Chromium; alla verkliga webbläsare, kapplöpning vid databasskapande och processdöd är inte täckta. Implementationen avbryter skapandetransaktion om en databas försvunnit efter inventering, men det specifika kapplöpningsfallet är inte injicerat i testet.
- Prototypen visar råa verifierade versioner med enkla källrubriker; en tillgänglig, begriplig modulvis presentation för verkliga konton behöver separat produktbeslut. Säkerhetskopior och kvitton visas inte som aktiva versioner. Kvarvarande byteexakta testkopior och historiska kvitton bevaras, inte tillämpas.
- Ändringar upptäcks vid omkontroll och granskningen pausas; server och lokal databas har ingen gemensam atomär transaktion. Fördröjt sista svar och verkliga samtidiga produktionshändelser återstår, inklusive P4. Ingen produktionsgaranti eller skrivbehörighet baseras på granskningsstatus.
- Ingen generell konfliktlösning, återställning, import, aktivering, val av hel version, ny backupskrivning eller migration. Om en uppgift helt saknar verifierbar kopia kan prototypen inte återskapa den. Paus är ett säkert slutläge i denna avgränsning.

Rekommendation: överlämna till oberoende granskning som avgränsad isolerad granskningsprototyp, inte som färdig produktionsfunktion. Ingen publicering. Main, ordinarie appstart och produktionsdatabas orörda. P3–P7, övergripande 4B/4C återstår. Malixmynten och pokalerna kvarstår i planeringen före publicering.
