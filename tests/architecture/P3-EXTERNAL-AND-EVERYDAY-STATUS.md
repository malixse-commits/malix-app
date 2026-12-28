# P3 – kvarvarande externa kontroller och isolerad vardagsstart

Utgångspunkt: `5a82d7ec8dbbeb51fd05263793d983dd79fa34bd`. P3 delgodkänd, inte produktionsgodkänd.
Render-deploy `dep-dcp8seijnfac73cgpug0` visade **Deploy succeeded | Live** för exakt denna revision. Build var versionslåst, Render Free; ingen ändring av ordinarie appstart. Appägarens mobilbild visar "Teståtkomst verifierad. Ingen migrering kan starta." Det bekräftar ett lyckat användarförsök, inte alla externa testfall. En läsande kontroll efter deploy gav 2 syntetiska fixture-rader och oförändrad checksumma `2501892440df5af82671a3004593bf92`. Ingen verklig användardata användes.

| Kriterium | Verifierat hittills / exakt kvarvarande extern kontroll |
|---|---|
| A1 | Separat testprojekt och Render Free etablerade, fixture-checksumma oförändrad. Slutlig dokumenterad destinations- och miljökontroll återstår för vardagsversionen. |
| A2 | Lyckad HTTPS-mobilåtkomst observerad. Oberoende verifiering av TLS, proxy/cache och testbehörighet i aktuell externa release återstår. |
| A3 | Exakt deploy och lokala manifestkontroller godkända. Levererade autentiserade resursers version och cachehuvuden återstår, liksom komplett vardagsrelease. |
| A4 | Tidigare isolerade versionsfeltest godkända; extern avbruten laddning, gammal flik och cache/service worker samt före/efter-bevis återstår. |
| A5 | Godkänd mobilåtkomst och lokala real-Auth-tester. Externa kontobyten, återkallelse, rätt konto och sekretesskontroll återstår. |
| A6 | Blockerad P1 observerad i tidigare externa version. Positiv REDO, uttryckligt avstående och oförändrade underlag på aktuell extern version återstår. |
| A7 | Säker paus observerad i äldre extern version. Positiv separat P2-visning, väntan, saknad lokal databas och databevarande på aktuell extern version återstår. |
| A8 | Manuell version låst och uppdaterad. Externt avbrott och verifierad säker återstart med bevarande återstår; ingen produktionsåtergång. |
| A9 | GitHub 11/11 och Render-deploy verifierade. Samlat extern-bevis per kriterium saknas; P3 fortsatt delgodkänd. |

## Befintlig automatisering
`.github/workflows/p3-testrelease-access.yml` kör två jobb: Node-enhetstester samt verklig Auth i en disponibel lokal Supabase med Chromium och en lokal HTTPS-proxy. Integrationsprovet blockerar extern nätverksåtkomst och använder syntetiska identiteter skapade i den lokala databasen. Det får inte räknas som ett externt test. Att peka samma test mot Render är inte en säker konfigurationsändring: autentisering, temporär databas, proxy, testdata och livscykel är olika. Ingen säker färdig credential-koppling för externa prov har verifierats. Webbläsaråtkomst stoppades tidigare av verktygspolicy; ingen kringgång eller automatiserad extern körning görs här. Om extern automatisering ska tas fram krävs en separat godkänd testväg med tillåtna destinationer och isolerade testkonton, utan att publicera hemligheter eller försvaga åtkomstskyddet. Inga nya externa resurser.

## Första isolerade vardagsinkoppling
Det nya riktade provet `p3-everyday-local.cjs` använder den tidigare godkända begränsade 4B03-bryggan och den ordinarie appens verkliga filer genom den befintliga SHA-256-verifierade 4B02-startvägen. Detta är en separat loopback-start med en disponibel syntetisk databas, inte den externa P3-granskningsservern. Inga tidigare filer ändras. Den nya workflowen avser enbart denna integration. Den kontrollerar verklig mobilnavigation till tid/fyrkanter, städning, recept, inre kompass, närvaro och Min månad samt en vattenregistrering med bevarande av befintligt original. Desktopnavigation kontrolleras också. Inga produktionsdata, nycklar eller externa deploymål. Den befintliga externa P3-läsgränsen förblir oförändrad och fri från migrations- och skrivfunktioner.

Kodkandidaten ska verifieras i GitHub Actions. Lokalt syntaxprov är inte ett webbläsarresultat. Ingen extern driftsättning av vardagsfunktioner. Fortsatt arbete: separat säker gräns mellan externa P3-granskningen och den framtida skrivande testappen, relevanta miljöspecifika och kontospecifika tester, oberoende granskning samt appägarens tillstånd. Malixmynt och pokaler kvarstår som eget moment. Main, ordinarie appstart och produktion orörda.
