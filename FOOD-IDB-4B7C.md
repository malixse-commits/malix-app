# 4B.7c – första avgränsade integrationsdelen

Bas: 19f2b9f514248267d37b17c614ba5c036b20ce31. Endast my-day-review.
Ingen aktivering av hela appens IndexedDB-start.

## Första skrivvägen: receptfavoriter

Den befintliga favoritknappen använder nu samma delade kod i den ordinarie
legacy-vyn och i den isolerade integrationsmiljön. Den isolerade vägen har
ett särskilt transaktionskommando som endast får ändra favoritnyckeln, med
exakt tidigare råvärde, ägare, sessionsidentitet, revision och kontolivscykel.
Ingen reservskrivning. Okända fält i kvarvarande rader bevaras; samtidig
ändring av samma nyckel på olika enheter följer befintlig konfliktpolicy.
Favoriter har ingen datum- eller daglåssemantik och befintlig åtkomst
för verifierade konton ändras inte. Knappens tillstånd uppdateras efter
slutförd skrivning; ingen ny funktion eller ny betalgräns införs.
Den ordinarie appen använder fortfarande legacy-lagringen.

## Kvarvarande inventering (inte verifierad som fullständig)

| Område | Befintlig skrivägare / beroende | Status |
| --- | --- | --- |
| Favoriter | food-favorites.js, meal-stock-bridge.js, läsare finder-v2.js/meal-log-polish.js/smart-week-plan.js | Isolerad kandidat |
| Måltider och reflektion | app.js, diary.js, meal-log-polish.js, food-history.js, my-day-summary.js; äldre migrationsvägar | Kvar |
| Tillagning, portioner, lager och inköp | meal-stock-bridge.js, smart-kitchen.js, app.js, kitchen-item-cleanup.js, fridge-check-routine.js, recipe-canonical-missing-plus-action.js; sammanhängande fler-nyckelskrivning | Kvar |
| Handlingslista FREE/PLUS | calm-navigation.js, smart-kitchen.js, meal-stock-bridge.js | Kvar |
| Planering och egna recept | smart-week-plan.js, user-recipes.js | Kvar |
| Övrig matinspiration, rädda maten, preferenser | finder-v2.js, rescue-plus.js, food-preferences.js, nutrition-moduler | Kvar |
| Daglås och historik | food-day-lock.js, food-history.js, diary.js | Kvar |

Denna kandidat är inte hela 4B.7c. Övriga matflöden är inte anslutna och
de 26 matgrupperna kan ännu inte köras som integrerad matdel. Den nya
riktade riktiga Supabase-körningen är en separat matfavoritsvit; tidigare
4B-körningar och legacy-regression är fortsatt separata. Inga
produktions-, publicerings- eller slutgodkännanden följer av detta delsteg.

## 4B.7c.2 – isolerad måltids- och reflektionskandidat

Bas: 8e6d5efbf59b5f1630a18c1b60a08a66e79ab14e.
Det befintliga måltidsformuläret, förenklade matloggen och matkalendern
kan nu monteras tillsammans med den isolerade lagringsmotorn. Skrivningarna
har avgränsade kommandon för registrering, historisk rättelse, borttagning
och matreflektion. Kontot, sessionen, revisionen, råvärdet och båda typerna
av daglås kontrolleras i den auktoritativa transaktionen. En matreflektion
ändrar endast sitt eget fält i Min dag. Befintliga äldre poster utan tydligt
datum visas men ges ingen ny datumtolkning eller skrivväg.

Nya måltider är begränsade till konton med verifierad FREE-behörighet i
den isolerade körningen; PLUS och okänd behörighet avvisas innan skrivning.
Historiska rättelser/borttagningar spelar enligt befintligt beslut inte om
lageravdrag. Inget lager- eller receptbankflöde aktiveras halvvägs.
Följande måste integreras innan PLUS-registrering öppnas: smart-kitchen
lageravdrag, manuell lagerjustering, PLUS-lista, tillagnings- och
portionskopplingar samt receptbankens direkta måltidsskrivningar.
Övriga läsare, receptvyer och den fullständiga daglåsskrivningen återstår.
Ingen ny ordinarie appstart eller localStorage-reservväg finns i kandidaten.

Testmiljön laddar befintlig HTML från index, de faktiska tre matmodulerna,
Min dag, molnmodulen och IndexedDB-adaptern. Den särskilda måltidssviten
använder endast lokal Supabase och syntetiska konton, även ett PLUS-konto.
Äldre matregression och de riktade integrationsfallen redovisas separat.

## 4B.7c.3 – påbörjad kandidat, ej komplett
Bas 3052de597af73e48767da3fa1102d852e348e796.
Det befintliga förrådsformuläret och PLUS-listans manuella köp/justeringar
har en isolerad IndexedDB-skrivväg med revisions- och sessionskontroll.
Lager och PLUS-lista ligger i samma ursprungliga köksobjekt och sparas
tillsammans. Behörighet hämtas på nytt från lokal Supabase före varje sådan
skrivning; offline/okänd behörighet stoppar skrivningen. Inga ändringar av
ordinarie appstart. Externa synkrona köksskrivare är fortsatt blockerade i
den isolerade körningen; nya PLUS-måltider och tillagning har ännu inte
aktiverats. Den befintliga molnkonfliktpolicyn är oförändrad.

## 4B.7c.3 – sammanhängande kandidatarbete
Bas 8c76d1e40d4c2b06d40e99ae8d1e02e967adc385.
Förråds-/PLUS-transaktioner använder fortsatt samma IDB-post. Vid tillagning
och PLUS-måltid används ett avgränsat kommando som återspelar de bekräftade
avdragen på den auktoritativa förrådsversionen, med befintliga enhetsregler.
Kokhistorik, måltid, rester och berörd inköpslista skrivs samtidigt.
Historisk rättelse går fortsatt genom den separata måltidsvägen utan avdrag.
Befintlig receptpanels beräknade saknade varor sparas genom kökskommandot.
Vid explicit offline tillåts endast tidigare verifierad plan inom samma
oavbrutna, ännu giltiga sessionsbevis i minnet. Ingen offlinebehörighet
återställs från localStorage eller vid omladdning utan ny verifiering.
Nya nätanslutna skrivningar kontrollerar plan på nytt; tidigare accepterade
lokala uppgifter raderas inte vid indragen plan och synkas eller bevaras
som konflikt enligt befintlig konfliktpolicy. Inget aktiveras i ordinarie
appstart. Veckoplanering och egna recept är fortsatt utanför denna kandidat.

## 4B.7c.4 – veckoplanering och egna recept (kandidat)
Bas: ba5ea032058236d81ee52cab3ee3d709b185f807. Endast my-day-review och den isolerade teststarten.

- `smart-week-plan.js`: läsning av veckoplan, recept/favoriter, förråd och
  preferensrevision; nya separata kommandon för tillägg, ändring/flytt och
  borttagning. Planering är inte en måltidsregistrering, reserverar inte
  förråd och ändrar inte historik eller daglås. PLUS krävs fortsatt vid
  val av rester och inköpsberäkning. Referenser kontrolleras mot aktuell
  transaktion; saknade äldre recept kan fortfarande visas och tas bort.
- `user-recipes.js`: läsning, eget receptformulär, detalj, redigering,
  borttagning och frivillig näringskoppling väljer den aktiva IDB-vägen
  när den isolerade monte­ringen är aktiv. Receptvalideringen återanvänds
  och ändring av en post byter inte ut övriga rader. Äldre fält, källor,
  media och skapandedatum bevaras; nutrition ändrar endast en ingrediens
  och kräver verifierad PLUS-plan. Befintliga receptreferenser i
  historik, favoriter och veckoplan raderas inte tillsammans med receptet.
- `recipe-nutrition-v1.js`: befintliga frivilliga kopplingskontroller
  använder aktiv sessionsidentitet, exakt receptversion och inväntar
  sparbeskedet. Ingen ny näringsberäkning.
- `smart-kitchen.js`: veckans beräknade inköpsbehov använder samma
  beräkningsmotor och befintligt avgränsat kökskommando. Ingen råvaru­
  förbrukning vid planering. Samma IDB-revision skyddar alla beroenden.
- Den befintliga konservativa molnkonfliktpolicyn används även för dessa
  nycklar; konflikt innebär bevarande av båda versionerna, inte blind
  sammanslagning. Offlinebehörigheten följer den verifierade sessionen.
- Redaktionella läsare: inspirationslistan hämtar egna recept via
  `MalixUserRecipes.list`, receptdetalj via `getById`; favoriter och
  kokpanel återanvänder de tidigare delmomentens gränssnitt.

Testsviten `planning` monterar faktiska recept- och veckoplanformulär,
schema och ingredienskatalog, köksmodul samt befintlig lokal Supabase-
och IDB-testmiljö med syntetiska konton. Näringskopplingens skrivkommando
testas via modulens befintliga API, inte hela Livsmedelsverkets sökvy.
Ingen ändring av `index.html`, ordinarie appstart eller produktionsdata.
FREE-handlingslista, automatisk köksrensning, matdelens egna låskontroller,
övriga legacy-läsare och fullständig appstart är ännu inte helt anslutna.
Detta är en kandidat, inte slutgodkänd innan körning och granskning.


## 4B.7c.5 – återstående matvägar, första avgränsade kandidat
Bas: c4629c2c3dcf68068289fc191cd06b20ef34d388. Endast my-day-review,
isolerad teststart och befintlig transaktionsmotor.

| Läs-/skrivväg | Kandidatens omfattning |
| --- | --- |
| FREE-handlingslista, calm-navigation.js | Tillägg (samma dubblettregel), avprickning och borttagning i egna listnyckeln, exakt revision/session, kvitto före bekräftelse; ingen lagerpåverkan. |
| Automatisk köksrensning, kitchen-item-cleanup.js | Återanvänder exakt befintlig namnnormalisering för äldre identitetslösa rader. Endast namn får ändras. I IDB-kandidaten krävs verifierad PLUS innan automatisk ändring av köksdata; sparade PLUS-uppgifter för FREE lämnas orörda. |
| Matens dagslås, food-day-lock.js | Endast matens låsnyckel får ändras; gamla datumflaggor/okända fält bevaras. Ett separat tidslås kan aldrig låsas upp här. Den auktoritativa måltidsvägen kontrollerar båda låsen. |
| Näringskoppling i måltidsutkast, nutrition-plus.js | Faktiska lokala SLV-sök- och gramdialoger; samma sessions-/datumgräns som måltidsutkastet. Befintlig transaktion sparar uppgifterna; nya/ändrade näringskopplingar kräver PLUS även på historisk redigering. Tidigare sparade uppgifter får ligga kvar. Inga nya personliga näringstotaler. |
| Matinställningar, food-preferences.js | Två befintliga val skrivs avgränsat med exakt revision, och äldre fält bevaras. |
| Mat i startsidans översikt, calm-navigation.js | Läser den aktiva IDB-projektionen i den isolerade monteringen; äldre otydliga/odaterade måltider tilldelas inte dagens datum. |

Kvarvarande vägar, inte godkända genom denna kandidat: äldre app.js
(inventory-vyn, reservskrivare, uppskattade måltider och tillagad-historik
för inspiration), diary.js äldre direkta recept-till-matlogg API,
finder-v2.js och rescue-plus.js (läsvägar/ägargräns), diary-history.js,
food-monthly.js (ej ordinarie monterad i index), evening-meal-mirror.js
(självomsorgsdata), samt samordning av den fullständiga appstarten.
Övriga statiska recept-, food-bank-, näringsdata-, mängd- och
fridge-check-moduler i kartläggningen saknar egna beständiga mat-skrivare.
Ingen aktivering av dem eller ny produktregel beställs här.
Testsviten `remaining` är tillagd utan att ta bort någon tidigare svit.
Kandidatstatus ska avgöras av GitHub-körning och oberoende granskning.

## 4B.7c.5 – fortsatt integration efter 54e9d87

Denna tabell ersätter listan över återstående matvägar i föregående avsnitt.
Allt nedan avser den uttryckligen monterade testmiljön. Ordinarie appstart
ligger kvar på tidigare lagring tills hela övergången har granskats.

| Funktion | Läsning och skrivning i den isolerade monteringen |
| --- | --- |
| Matinspiration | app.js läser egna recept via modulen för egna recept, tidigare tillagningar och uppskattade måltider från aktuell version i IndexedDB. finder-v2.js och rescue-plus.js utgår från samma session. Förrådsförslag kräver PLUS. Fritextsökning i inspiration finns kvar för FREE. |
| Matöversikt | calm-navigation.js läser dagens daterade måltider i båda vyerna. Testet kontrollerar även att odaterade och äldre poster finns kvar och att ingen lokal kopia skapats. |
| Mathistorik | food-history.js är ordinarie kalender i testet. diary-history.js använder samma måltider och dagar. Dess tidigare värdpanel flyttas enbart i testet eftersom navigationen tar bort panelen. food-monthly.js är en valfri PLUS-läsare som bara monteras i testet. |
| Äldre förråd | app.js läser malix-inventory-v1 och använder mutateLegacyInventory med verifierad PLUS, exakt session, revision och ursprungsvärde. Befintlig första namnträff, enhet och plats styr summering. Borttagning är bunden till den visade versionen även för poster utan id. Ingen överföring till malix-smart-kitchen-v1 och ingen ny meny. |
| Recept direkt till måltid | diary.js använder logRecipeMeal för det äldre uttryckliga anropet. Samma datum, måltidstyp och matnamn ger ingen dubblett. Lås kontrolleras i transaktionen. Detta API testas direkt. Enbart visning, planering eller tillagning anropar det inte. |
| Reservfunktioner | Den gamla synkrona matadaptern, måltidsformulärets extra lyssnare, receptets gamla reservskrivare och det bortkopplade reflektionsformuläret aktiveras inte i IDB-läget. diary.js, meal-stock-bridge.js och food-history.js ansvarar för respektive ordinarie flöde. |

Kvar utanför denna montering är den fullständiga starten, ordinarie konto-
och migreringsflöde, fysisk mobiltestning samt övriga modulers äldre lagring.
evening-meal-mirror.js hanterar aktivitet och rörelse i malix-self-care-v1.
Den filen är inte en måltidslagring och monteras inte här. Ingen
produktionskonfiguration eller produktionsdatabas används. Det äldre
förrådet och månadsvyn får inga nya ingångar i den ordinarie appen.

I befintliga jobbet remaining följer en separat testmontering efter de sex
tidigare kontrollerna. Den använder lokal Supabase, syntetiska konton och
Chromium. Samtidighet prövas med två flikar från samma revision för FREE,
matinställningar, äldre förråd och matlås, och på två oberoende enheter med
olika offlineändringar i äldre förråd. Jämför faktisk logg för resultat.

### Två tidigare tidsgränser följs upp separat

- [food-transaction-3a3.cjs](https://github.com/malixse-commits/malix-app/actions/runs/50461844533/job/155702992671)
  väntade på posten för rester i måltidsväljaren efter två återställningsfall.
  Följ upp om samma post åter visas efter varje återställning.
- [food-meal-3h1.cjs](https://github.com/malixse-commits/malix-app/actions/runs/50462110624/job/155704004593)
  väntade i kitchenFollowup på resultat i inspirationsvyn. Följ upp både
  öppningen från förrådet och visningen efter lagerändring.

Båda passerade på 54e9d87. Orsakerna är fortfarande öppna. Vid återfall
ska testnamn, version, jobb och sista lyckade steg jämföras. Inga
väntetider eller förväntningar har lättats. B4B2-01 gäller separat
samtidighet och skrivgränser i den gamla lagringen.

### Uppföljning av 05f56e5

Alla 18 kontroller i remaining och de 26 grupperna i food-meal-3h1
passerade. Även food-transaction-3a3 passerade. De två tidigare
tidsgränserna förblir under observation.

- Jobb 156091969918 fick 11 fel när den isolerade äldre testmiljön
  inte längre kunde hitta raden med formulärets submit-lyssnare.
  Villkoret har flyttats runt hela kompatibilitetsblocket. Samtliga
  104 oförändrade kontroller passerade därefter lokalt.
- Jobb 156091969435 fick en avvisad inaktuell skrivning i Min tid vid
  övergång till offline efter automatisk förnyelse. Testet läste
  serverraden före nästa utkast men kontrollerade inte att kvittot
  hade hunnit sparas lokalt. Det är en möjlig ordningskonflikt.
  Kontrollera nu även i IndexedDB att ägare, sparad bas, aktuell tidsdata,
  exakt en registrering och avslutad synkning stämmer före övergången.
  Appens versionskontroll och testet av fördröjda kvitton är oförändrade.
