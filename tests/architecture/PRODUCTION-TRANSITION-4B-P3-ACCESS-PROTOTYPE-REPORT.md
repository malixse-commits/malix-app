# Produktionsförberedelser 4B – P3-ÅTKOMST-PROTOTYP

**Datum:** 2026-12-27. **Status:** lokal prototyp och riktade tester färdiga, inväntar oberoende granskning. Utgångspunkt: `ff70f5ea04d6028dba7e919898c7c5ad1f087b4c`. Testkandidat: [`9d776bccbf2cce42eb31e0b2aa7745b903b288a9`](https://github.com/malixse-commits/malix-app/commit/9d776bccbf2cce42eb31e0b2aa7745b903b288a9). [P3-ÅTKOMST](PRODUCTION-TRANSITION-4B-P3-ACCESS-DECISION.md) och P3-PLAN ligger till grund.

## 1. Genomfört

Ny, separat **loopback-HTTPS-server** i testmappen (127.0.0.1, tillfällig port, lokalt genererat certifikat med explicit tillit i testklienten). Endast serverns neutrala inloggning är offentlig inom testuppställningen. All skyddad HTML, JavaScript, manifest och läsande dataåtkomst passerar samma servergrind. Ingen generell filserver, ingen ordinarie appstart eller åtkomst till tidigare lokala bryggor. Den separata testautentiseringen är en syntetisk identitetsadapter med individuellt genererade lösenord och levande sessionsstatus. En fristående serverkontrollerad testlista ger åtkomst endast till avsedd ägare och källa. Inloggning räcker inte utan aktuell tilldelning; aktuell identitet, session och tilldelning kontrolleras per begäran. Sessionscookie är hostbunden, Secure, HttpOnly och SameSite Strict; omstart, utloggning, kontobyte, utgången/återkallad session eller ändrad tilldelning stoppar fortsatt skyddad åtkomst. Åtkomstfel ger neutral paus, utan fallback. Inga appdatas­krivande operationer exponeras.

Den enda datakällan är en ny, tillfällig, syntetisk SQLite-fixture med individuella ägarbundna rader. Prototypen öppnar den med readOnly och använder en avgränsad läsfråga bunden till serverns ägare och källa. Det finns ingen extern databasanslutning, ingen administratörsnyckel och ingen produktionskonfiguration. Testuppställningen förbereder separat syntetiskt original, lokal-/serverversion, backup och historiskt kvitto. Varje test jämför hela databasfilens exakta bytes efter att servern stoppats. Fixtures, testcertifikat och temporära kataloger tas om hand i testens teardown. Läsande visning innehåller enbart den egna syntetiska källans uppgifter; backup och kvitto bevaras men lämnas inte ut via vyn.

## 2. Faktiska testresultat

[GitHub Actions – fullständig logg](https://github.com/malixse-commits/malix-app/actions/runs/52134988707/job/161210350619). Jobb 161210350619, workflow 52134988707, slutsats **success**. Loggen visar exakt `9d776bccbf2cce42eb31e0b2aa7745b903b288a9`, Node v24.22.3, sju godkända riktade tester, noll fel. Samma sju kontroller passerade lokalt med Node v24.24.0 före commit.

| ID | Riktad kontroll | Resultat |
|---|---|---|
| 01 | Neutral inloggningssida; oinloggad nekas skyddad sida, programfil, manifest och data. | Godkänd |
| 02 | Giltig syntetisk identitet utan separat godkännande nekas. Godkänd identitet kan läsa avgränsad sida, fil, manifest och data. | Godkänd |
| 03 | Ägarbunden läsning, ändrad tilldelning och återkallad syntetisk session; levande identitetskontroll på varje skyddad resurstyp. | Godkänd |
| 04 | Kontobyte, borttagen testbehörighet, utloggning och sessionsutgång stoppar fortsatt åtkomst via tidigare session. | Godkänd |
| 05 | Endast uttryckligen listade resurser levereras. Tidigare skyddad statisk resurs och manifest nekas när testbehörighet tas bort. | Godkänd |
| 06 | Avgränsade ändringsoperationer saknas; readOnly-fixture och ingen normal skrivväg, även för en godkänd testare. | Godkänd |
| 07 | Simulerade fel i behörighets-/identitetsadapter och osäkert källunderlag ger säker paus och ogiltig session; exakt syntetisk databas bevarad. | Godkänd |

**7/7 lokalt; 7/7 i ett GitHub-jobb.** Testerna gör riktiga HTTPS-begäranden mot lokal ny server, inte externa tjänster. Inga tidigare godkända testsviter omkörda. GitHub visar en kompatibilitetsvarning om den befintliga pinnade checkout-actionens Node 20-runtime (plattformen körde Node 24); jobbet passerade.

## 3. Exakt omfattning

Fem nya filer mellan föregående godkända commit och testkandidaten (fem commits):

| Fil | Syfte |
|---|---|
| `tests/architecture/p3-access-prototype/server.cjs` | Avgränsad lokal servergrind, sessionslivscykel, kontrollerad läsning. |
| `tests/architecture/p3-access-prototype/review.html` | Minimal skyddad läsande testvy. |
| `tests/architecture/p3-access-prototype/review.js` | Minimal visning av egen syntetisk data; paus vid fel; ingen appdatas­krivning. |
| `tests/architecture/p3-access-prototype/access.test.cjs` | Sju riktade HTTPS-prov, syntetiska identiteter och readOnly-fixture, verifierat bevarande i varje prov. |
| `.github/workflows/production-p3-access-prototype.yml` | Endast det nya lokala provet, separat path-filter och läsbehörighet för repo. |

Denna rapport tillkommer efter kandidatens test. Separat prototypgeneration `p3-access-local-v1`; ordinarie programgeneration och alla befintliga programfiler oförändrade.

## 4. Kvarvarande begränsningar och nästa beslut

- Detta bevisar den föreslagna servergrindens **princip i den lokala syntetiska miljön**. Det är ingen verifierad Supabase Auth-integration (identitetsadapter i testuppställning, inte ett riktigt Auth-projekt) eller verifiering av PostgreSQL-/Supabase-roller, API-konfiguration, nätisolering eller verkliga inloggningsflöden. SQLite-anslutningens readOnly och serverns avgränsade funktioner ersätter inte framtida verifiering av faktisk begränsad DB-roll.
- Inga tidigare REDO- eller P2-vyer har monterats; den skyddade testvyn och dess filer demonstrerar åtkomstgränsen. Lokala HTTP-klientprov verifierar inte webbläsarens faktiska cookie-, cache-, historik- eller sessionsbeteende, verkliga offentliga certifikat, proxyskydd, hosting eller fysisk mobil. Manifestet är ett litet skyddat syntetiskt manifest, inte ett nytt bevis på full produktionslik generationsladdning. Inget redan levererat innehåll kan garanteras fjärrtas tillbaka från en tidigare behörig enhet. Kontinuerlig klientvisning och samtidighet mellan server och klient måste bedömas separat. P3-A1–A9 är **inte utförda** som HTTPS-miljötester.
- Identiteter, tilldelningar och webbsessioner är tillfälliga testuppställningar i minnet. Inga driftverktyg, reella kontoinbjudningar, persistent auth-/sessionstjänst, driftövervakning eller produktionssäkerhetsgaranti ingår. Lokal gräns för inloggningsförsök är inte en härdad publikt exponerad skyddstjänst. Testservern ska aldrig publiceras oförändrad.
- Separat beslut krävs före kontospecifik gratis-/isolationsförkontroll och extern etablering. Render Free + Supabase Free är fortfarande endast villkorat förstahandsval, 0 kr-mål. Ingen extern hosting eller Supabase-resurs skapad, inget betalningskort eller kostnadsåtagande.

Överlämna den lokala prototypen till oberoende granskning. Main, ordinarie appstart, tidigare godkända funktioner och produktionsdatabas lämnas orörda. Ingen publicering. P3-ETABLERING, P3-A1–A9, P4–P7, övergripande 4B och 4C förblir blockerade. Malixmynten och pokalerna kvarstår som separat planerat utvecklingsmoment före publicering.
