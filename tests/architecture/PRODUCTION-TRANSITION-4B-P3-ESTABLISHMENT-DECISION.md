# P3 – Konkret etableringsförslag (villkorat beslut)
**Datum:** 2026-12-28. **Underlag:** oberoende godkänd F1–F6-rapport [5510d60](https://github.com/malixse-commits/malix-app/commit/5510d60f8e54c6644b4249d01755f993d4d9a055), [P3-PLAN](PRODUCTION-TRANSITION-4B-P3-HTTPS-PLAN.md) och tidigare godkänd lokal åtkomstprototyp. **Status:** för granskning och därefter appägarens separata beslut. Ingen etablering godkänd. Loopia, nuvarande Pages och Supabase-produktion lämnas orörda.

## 1. Ett konkret testmål och kostnadstak
Föreslå **en Render Free Web Service (Node-kompatibel, separat leverantörsadress med HTTPS)** och **ett nytt separat Supabase Free-testprojekt i en separat Free-organisation** med syntetisk testauth. Ingen köpt testdomän, annan värd, Render-databas, betald plan eller förändring av befintligt konto. Ett separat testdeploymål och granskad testrelease krävs, aldrig ordinarie appstart. Render är här ett alternativ för en liten avgränsad testperiod, inte ett val av slutlig produktionshosting. GitHub Pages kan leverera en statisk app med korrekt separat backend/behörighetsmodell; det kan däremot inte köra vår föreslagna Node-grind. Ingen slutsats om varje framtida Pages-lösning.

| Villkor | Offentligt verifierat 2026-12-28 | Kontospecifikt resultat |
|---|---|---|
| Render Free | Node-webbtjänst och TLS; 750 fria instanstimmar per workspace/månad; vila efter 15 min, uppstart kan ta cirka en minut, tillfälligt filsystem, kvot för trafik och byggen. Gratisinstanser är inte för produktion. Vid överskriden inkluderad trafik utan betalningsmetod suspenderas tjänster, vid slut på byggminuter utan betalningsmetod stoppas nya byggen. Hög utgående trafik till t.ex. extern databas kan också leda till suspension. | **Okänt:** inget Render-konto enligt ägaren; möjlighet till registrering utan kort, faktiskt Free-workspace, faktisk kvot och villkor måste först bekräftas. Ingen provperiod, kortverifiering, betalningsmetod, uppgradering, automatisk avgift eller beställning godkänns. |
| Supabase Free | Två aktiva Free-projekt över organisationer där ägaren/admin har sådan behörighet; separata organisationer kan vara Free; kvoter och inaktivitetspaus gäller. | Tidigare läsande översikt visade ett aktivt projekt, sannolikt en ledig plats. Faktisk Free-plats och avgiftsfri organisation/projektetablering **inte bekräftade på nytt**; ingen ändring av befintligt projekt eller fakturering. |
| Ny kostnad | Mål och föreslaget absolut tak **0 kr** för P3, inklusive eventuell trafik, tillägg och etablering. | Noll kronor är ett krav, inte ett löfte. Stopp om kostnadsrisk inte kan uteslutas; inget betalkort eller köp. |

Render Free har ingen beständig lokal disk och ingen privat inkommande nätverksåtkomst; en offentligt nåbar HTTPS-adress är därför inte ett privat nät. Serverkontrollerad åtkomst för namngivna testare krävs även för statiska granskningsfiler. Om denna modell inte kan verifieras eller om tjänstens externa anslutning/kvot inte passar måste etableringen avbrytas, inte förenklas eller uppgraderas.

## 2. Nytt läsande Pages-bevis – distributionsavgränsning
I GitHubs befintliga Actions-listning för `event=dynamic` över repoets grenar (20 senaste, 290 returnerade i totalantalet) är den senaste redovisade Pages-körningen [48767953344](https://github.com/malixse-commits/malix-app/actions/runs/48767953344), 2026-12-11, **success**. Headbranch `main`, exakt byggrevision [19563d93342568dfcf04093ce1053705cac4df32](https://github.com/malixse-commits/malix-app/commit/19563d93342568dfcf04093ce1053705cac4df32). [Byggjobb 149924410106](https://github.com/malixse-commits/malix-app/actions/runs/48767953344/job/149924410106) visar i historiska loggen `source: .`, `build_revision: 19563d93342568dfcf04093ce1053705cac4df32` och Jekyll-källan i repositoryts rot. [Deployjobb 149924615853](https://github.com/malixse-commits/malix-app/actions/runs/48767953344/job/149924615853) har success inklusive själva Pages-deploysteget. Detta är starkare än F1:s CNAME-bevis: **senaste synliga lyckade Pages-deploy byggdes från main/roten på revision 19563d9**, inte dagens main `2cb3175`. Huvudgrenen och reviewgrenen är verifierade inför detta uppdrag.

Begränsning: historisk lyckad publicering bevisar inte exakt vad en användares webbläsare nu serveras eller att Pages Settings är oförändrad efteråt. Anslutningen tillgängliggör inte aktuella Pages Settings. Inga anrop till apporigin görs. Innan etablering ska ägaren eller granskaren läsa av [Settings → Pages](https://github.com/malixse-commits/malix-app/settings/pages) (Build and deployment/Source och senast publicerade körning, utan klick på Save eller ändringar) och jämföra med beviset ovan. Om källan eller publicerad revision inte kan styrkas kvarstår spärren. Ingen produktionsdeploy eller ändrad DNS/Pages-inställning.

## 3. Ansvar och avgränsning före resursstart
Föreslagen ansvarig: **Carina, appägare**, med kontroll över testtjänstens och testprojektets avstängning och avveckling. Rollen är inte accepterad ännu; ägaren ska uttryckligen bekräfta den eller namnge annan mänsklig driftansvarig. Utvecklaren föreslår/utför endast avgränsade godkända åtgärder; oberoende granskare granskar bevis; ägaren beslutar om start/stopp och kostnad. Teståtkomst endast för ägarens uttryckligen godkända testare med syntetiska testidentiteter; ingen publik användarregistrering. Föreslagen testperiod: högst 14 dagar från faktisk start, eller tidigare när underlaget är färdigt; förlängning endast efter nytt beslut. 
Före start: godkänd redigerad resurslista, exakt testrelease och deploymål, separat autentisering/databas/lagring/nycklar, isolerad origin, ingen produktionskoppling eller produktionsdata, begränsade roller, granskningsfunktion endast läsande, dokumenterad paus/avstängning. Verklig Auth, versions- och åtkomstgräns ska verifieras i avsedd miljö; lokal SQLite/syntetisk Auth-server får inte läggas ut oförändrad. Ingen produktionsnyckel eller persondata i test, repo eller loggar. Om Render/GitHub behöver nya behörigheter ska godkänd minsta åtkomst och separat deploymål först styrkas; ingen produktionsdeploybehörighet.
Efter separat etableringstillstånd: första verifieringen endast tom neutral HTTPS-start, ingen appfunktion eller datainnehåll. Separat beslut om avgränsad implementation, testrelease och P3-A1–A9 efter verifierad isolering. Avstängning: stoppa åtkomst och testtjänst, verifiera att endast test är avstängt, bevara redigerade testbevis, avveckla enbart uttryckligen godkända syntetiska testresurser och återkalla testbehörigheter, kontrollera kostnad. Destruktiv avveckling kräver eget uttryckligt beslut; inga produktionsresurser omfattas.

## 4. Testbeslut när etableringen är godkänd
Återanvänd P3-PLAN:s exakt definierade kriterier och historiska testbevis; följande är en kort kör-/bedömningsmatris, inte utförda tester.
| ID | Ny miljöbevisning som krävs för godkänt |
|---|---|
| A1 | Separat testprojekt/origin/deployidentitet och bevisad avgränsning utan produktionskontakt. |
| A2 | Faktisk HTTPS och verifierat serverstyrt åtkomstskydd, även för statiska filer. |
| A3 | Exakt versionsbunden komplett release och manifest med korrekt cachepolicy. |
| A4 | Ofullständig, ändrad eller blandad release, äldre flik och avbrott ger säker paus utan förlust. |
| A5 | Verklig testauth, aktuell session, kontoisolering, begränsade roller och inget obehörigt innehåll. |
| A6 | REDO och avstående i verklig HTTPS; ingen aktivering eller dataskrivning. |
| A7 | Läsande P2-granskning och säker väntan; inget skapande av saknad databas/schema i testat fall. |
| A8 | Avbrott, stopp och kontrollerad omstart utan förändring av syntetiskt underlag. |
| A9 | Redigerade, oberoende verifierbara loggar och före/efter-bevis; inga ändringar i ordinarie app eller produktion. |

Kriterierna bedöms var för sig: godkänd endast vid faktisk styrkt förväntad effekt på exakt testad release; annars underkänd/ej verifierad. Vid avvikelse stoppas arbetet. Använd redan godkända lokala resultat som historiska bevis, inte som nya HTTPS-resultat; inga omkörningar utan konkret ändrat antagande.

## 5. Beslutsgrind och stoppvillkor
| Grind | Status |
|---|---|
| Godkänt tekniskt vägval F1–F6 | Uppfyllt som beslutsunderlag |
| Historisk Pages-publicering styrkt | Uppfyllt för senaste synliga lyckade körning; aktuell Settings-källa återstår |
| Render/Supabase Free-tillgång, inga avgiftsrisker, ingen betalningsmetod | Inte verifierat för faktiska nya resurser |
| Separat resurslista, behörigheter och tillåten release | Föreslaget; konkret konfiguration återstår |
| Namngiven avstängningsansvarig och testare | Föreslagna, ägarbekräftelse återstår |
| Appägarens separata etableringsbeslut | Inte lämnat |

Stopp vid oklart produktionsmål, krav på bred åtkomst eller avgift, nekad gratisplats, saknat isoleringsbevis, osäker aktuell session/behörighet, oklart drift-/stoppansvar eller avvikande säkerhetsresultat. Ingen automatisk skapande-/uppgraderingsåtgärd, alternativa tjänster eller fusk med produktionsdata. Nästa **konkreta** beslut efter oberoende granskning: verifiera återstående Pages Settings, bekräfta ansvar och ge eventuellt separat, snävt tillstånd till kontospecifik gratisförkontroll; skapande av konto/projekt/tjänst eller testrelease kräver separat uttryckligt beslut. Om kraven möts är en neutral teststart det minsta föreslagna etableringssteget. Inga fler allmänna arkitekturrapporter föreslås.

**Källor:** [Render Free](https://render.com/docs/free), [Render villkor](https://render.com/terms), [Supabase billing/projektgräns](https://supabase.com/docs/guides/platform/billing-on-supabase), [Supabase prislista](https://supabase.com/pricing), [GitHub Pages publiceringskälla](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site). GitHub-körningar är lästa historiska loggar, inga nya körningar.
 
Endast en dokumentationsfil tillkommer; inga konton, tjänster, projekt, kostnader, programändringar, tester eller publicering. Main före uppdraget `2cb3175550584e9d1e3e412065f5c569cfb3b702` oförändrad. P3-etablering, P3-A1–A9, P4–P7, övergripande 4B/4C och produktion blockerade. Tidigare godkända moment samt Malixmynten och pokalerna kvarstår.
