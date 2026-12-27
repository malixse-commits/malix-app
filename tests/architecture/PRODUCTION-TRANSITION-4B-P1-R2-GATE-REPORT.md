# Produktionsförberedelser 4B – P1-R2-GATE: isolerad prototyp

**Datum:** 2026-12-27. **Status:** utveckling och riktade tester slutförda; inväntar oberoende granskning. Utgångspunkt: `889b1c29857a811fff8a5fac436c1bbae92727cf`. Testkandidat: [`9e5088729d4654ed52649dbc3e2430bfe69d5563`](https://github.com/malixse-commits/malix-app/commit/9e5088729d4654ed52649dbc3e2430bfe69d5563).

## 1. Vad prototypen gör

Den separata granskningsvyn visar information om den planerade övergången och ger användaren möjlighet att verifiera konto, granska underlaget, bekräfta granskningen eller avstå. Statusarna är EJ GRANSKAD, AVVAKTAR ANVÄNDARE, VÄNTAR PÅ KÄLLA, BLOCKERAD och REDO FÖR SEPARAT AKTIVERINGSBESLUT.

Prototypen startar inte ordinarie app, migreringsfunktion, äldre lagring eller IndexedDB. Den separata servern använder en särskild begränsad läsroll i en tillfällig lokal databas. Appen och servern kan inte aktivera övergången, inte ens vid REDO. Servern bedömer kontots syntetiska verifieringsunderlag oberoende av visningen i klienten. Enbart en ren aktuell enhet eller en användardeklaration räcker inte. Ett beslut gäller rätt konto och session, aktuellt verifieringsunderlag, serverversion och prototypgeneration. Inaktuellt underlag kräver ny granskning. Beslut lagras endast tillfälligt i testserverns minne; omladdning påbörjar ny granskning. Användarens avstående ändrar inte appdata eller lagringsläge.

## 2. Faktiska testresultat

[GitHub Actions – fullständig logg](https://github.com/malixse-commits/malix-app/actions/runs/52070377283/job/161003598562). Jobb 161003598562: godkänt. Loggen visar exakt testcommit, sju PASS-resultat samt avstängning av den tillfälliga Supabase-miljön.

| ID | Riktad kontroll | Resultat |
|---|---|---|
| 01 | Verifiering, två syntetiska granskade källor och uttryckligt godkännande ger REDO, utan appstart, lokal lagringsförändring eller serverövergång. | Godkänd |
| 02 | Känd frånkopplad källa ger väntestatus. Osynkad, motstridig, ej verifierad, ej bevarad, främmande eller ofullständig källa blockeras. | Godkänd |
| 03 | Avstående bevarar exakt original och backup. Ingen utloggning eller IndexedDB-initiering. Ny granskning krävs efter avstående och omladdning. | Godkänd |
| 04 | Kontobyte i webbläsaren, fel ägare, annan session och avslutad session kan inte använda tidigare beslut; främmande källinnehåll visas inte. | Godkänd |
| 05 | Ändrad syntetisk inventering, ändrat källunderlag och en verklig ändring av syntetisk serverversion ogiltigförklarar tidigare beslut. | Godkänd |
| 06 | Servern godkänner inte aktivering eller andra ändringsoperationer, inte heller vid REDO. Den särskilda databasrollen saknar motsvarande privilegier. | Godkänd |
| 07 | En ändrad granskningsfil stoppas innan den körs; ingen alternativ appstart eller IndexedDB-initiering. | Godkänd |

**7/7 riktade kontroller, 1/1 GitHub-jobb.** Den ordinarie 4B-programgenerationen är oförändrad. Prototypens separata generation är `idb-4b-p1-r2-gate-v1`. Chromium och tillfällig Supabase användes; inga verkliga konton. Tidigare godkända testsviter kördes inte om. I test 05 gjordes avsiktligt en vanlig ändring av syntetiska äldre serveruppgifter för att verifiera att ett tidigare granskningsbeslut blev inaktuellt; ingen migrering utfördes.

## 3. Exakt kodomfattning

Samtliga sex filer är nya:

| Fil | Funktion |
|---|---|
| `tests/architecture/profile-readiness-gate.js` | Separat granskningsvy, användarval och läsande kontroll av lokalt underlag. |
| `tests/architecture/readiness-server-p1-r2.cjs` | Separat loopback-server; endast granskningsfunktioner, ingen app- eller migrationsväg. |
| `tests/architecture/readiness-gateway-p1-r2.cjs` | Kontovis granskning, status, tillfälligt beslut och ny kontroll av underlag. |
| `tests/architecture/local-p1-r2-gate.sql` | Begränsad läsroll och syntetiskt inventeringsunderlag i testdatabasen. |
| `tests/architecture/readiness-gate-p1-r2.cjs` | Sju riktade webbläsar- och serverkontroller. |
| `.github/workflows/production-p1-r2-gate.yml` | Avgränsad körning med tillfällig lokal databas och Chromium. |

Befintliga programfiler, ordinarie start, tidigare isolerade startväg och tidigare testfiler har inte ändrats. Det här är uttryckligen en separat prototyp, inte en ändring som redan skyddar den tidigare isolerade migreringsstarten.

## 4. Kvarvarande begränsningar och rekommendation

- Inventeringen är ett av testet kontrollerat syntetiskt underlag, inte en färdig upptäckt av verkliga enheter. Testet visar beslutsgränsen givet verifierat underlag, inte att samtliga verkliga offlineenheter kan hittas eller att varje källas livlighet kan bevisas. Den lokala kontrollen är begränsad till en ren äldre källa; klientens läsande källbeskrivning är inget självständigt bevis för hela kontot. Eventuella befintliga IndexedDB-databaser i denna prototyp blockeras, inte öppnas eller granskas.
- Testerna jämför befintliga exakta syntetiska lokalsträngar, original och backup samt serverns befintliga lagringsläge. De syntetiska kontona är inte migrerade och har inga verkliga historiska återhämtningskvitton; tidigare kvittoskydd har inte omtestats. Prototypen har ingen skrivväg till sådana uppgifter.
- Granskning är ett tillfälligt ögonblicksresultat. Ändringar som observeras genom aktuell kontroll, session och underlag kan ogiltigförklara beslut. Ingen garanti om atomär övergång, verklig inventering eller alla samtidiga händelser efter sista kontrollen lämnas. P3–P7 kvarstår, inklusive P4.
- P2-R1 för osynkade och motstridiga uppgifter är separat; prototypen löser inte dessa konflikter. Ingen framtida aktiveringsmekanism tillkom.

Rekommendation: godkänn eller begär komplettering av den begränsade prototypen som isolerat utvecklingsmoment. Gå därefter vidare enligt granskarens separat avgränsade beslut om P2-R1. Ingen publicering. Main, ordinarie appstart och produktionsdatabas är orörda. Övergripande 4B och 4C förblir blockerade. Malixmynten och pokalerna kvarstår i planen före publicering.
