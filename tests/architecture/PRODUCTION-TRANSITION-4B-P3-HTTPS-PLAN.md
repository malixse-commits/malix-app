# Produktionsförberedelser 4B – P3: separat HTTPS-testmiljö

**Datum:** 2026-12-27. **Status:** kartläggning och kravspecifikation för oberoende granskning. Utgångspunkt: `9f13eeea2ad9b6954799184322f18c8d2a1e4d74`. P3-planen föreslår en testmiljö men godkänner varken etablering, driftsättning, kontomigrering eller publicering. P0 och P1–P2:s tidigare godkännanden förblir gällande inom respektive avgränsning.

## 1. Befintligt verifierat underlag och miljögap

Utgångspunkt är den godkända [produktionsplanen](PRODUCTION-TRANSITION-4B-PLAN.md), särskilt P3–P7, och de senare godkända underlagen:

| Underlag | Återanvänds | Ny P3-verifiering |
|---|---|---|
| TRANSITION-4B-02–03 | Verifierade manifest, programgeneration, integritetskontroll, server- och sessionsgräns i isolerad miljö. | Verklig HTTPS, hosting, cache, proxy och faktisk driftkonfiguration. |
| [P1-R2-GATE](PRODUCTION-TRANSITION-4B-P1-R2-GATE-REPORT.md), test `9e50887` | 7/7 testade kontovis granskningsbeslut; REDO är inte aktivering. | Separat hosted granskningsvy med syntetiska källor; samma avgränsning och ingen aktiveringsväg. |
| [P2-R1-PROTOTYP](PRODUCTION-TRANSITION-4B-P2-R1-PROTOTYPE-REPORT.md), test `54d685a` | 7/7 riktade läsande kontroller; separata versioner, avstående, säker paus. | Separat hosted granskningsvy, syntetiska lokala källor, verklig cache/inloggning och övergång mellan sessioner. Ingen tillämpning av versioner. |
| [TRANSITION-4B-04-10](TRANSITION-4B-04-10.md) | 22/22 tidigare riktade prov; bevarande, äldre klientrisker och snäv återhämtning. | Fortfarande ingen garanti att gamla frånkopplade enheter kan upptäckas eller att raderat unikt innehåll kan återskapas. |

Kodkartläggning på exakt utgångspunkt:
- [profile-release.js](https://github.com/malixse-commits/malix-app/blob/9f13eeea2ad9b6954799184322f18c8d2a1e4d74/profile-release.js) kräver loopback `127.0.0.1`, online och ingen styrande service worker. Före exekvering kontrolleras programfiler mot manifest och SHA-256. De verifierade bytesen återanvänds, i stället för en andra okontrollerad hämtning. Ordinarie appstart använder inte denna laddare.
- [profile-release-manifest.json](https://github.com/malixse-commits/malix-app/blob/9f13eeea2ad9b6954799184322f18c8d2a1e4d74/profile-release-manifest.json) identifierar generation `idb-4b-transition-04-09-v1`, 60 programfiler, inklusive tre dynamiska receptimporter. SDK kontrolleras separat i nuvarande isolerade laddning.
- [production-bridge-4b03.cjs](https://github.com/malixse-commits/malix-app/blob/9f13eeea2ad9b6954799184322f18c8d2a1e4d74/tests/architecture/production-bridge-4b03.cjs) använder loopback, kontrollerar levererat manifest, begränsar HTTP-kommandon och verifierar session. Den är inte en härdad hosted tjänst och innehåller även migrations-/ändringskommandon för tidigare isolerade prov. Den får inte exponeras oförändrad på HTTPS.
- REDO- och P2-prototyperna har egna loopback-servrar, egna generationer och separata roller. P3 får inte ansluta dem till ordinarie appstart. Befintliga godkännanden ska inte öppnas igen endast på grund av ny plan.

## 2. Föreslagen arkitektur (inte etablerad)

Förstahandsförslag: en privat, avgränsad stagingmiljö med riktig HTTPS på en **egen, separat origin** (helst helt separat testdomän), ett nytt isolerat testdatabasprojekt inklusive egen autentisering, en särskild serverprocess och kontrollerad distribution av versionslåsta filer. Ingen undermapp på den ordinarie appens origin. En konkret leverantör, domän, projekt-ID, budget, ansvarig och åtkomstlista väljs först vid separat beslut. Inga resurser beställs, skapas eller publiceras här.

| Del | Obligatorisk skiljelinje mot produktion |
|---|---|
| Hosting och nätverk | Egen testhost, giltigt TLS-certifikat och begränsad åtkomst för namngivna testare. Ingen publik app, indexering eller omdirigering från produktionsappen. Tillåt endast fastställda stagingdestinationer; stäng vid okänd miljö/origin. Separat deploymål och dokumenterad stopprätt. |
| Databas | Nytt isolerat projekt med eget schema, egen auth och separata resurser. Endast syntetiska testfixturer från granskad testkod. Ingen kopia, dump, replikering, delad tabell, produktionsbackup, produktionsanslutning eller koppling till riktiga konton. |
| Konton och nycklar | Separata syntetiska testidentiteter och separata credentials. Privilegierade nycklar endast på betrodd serversida i avskild hemlighetsförvaring; aldrig klient, URL, repo, logg eller cache. Administration och fixtures från separat begränsad drift-/testroll. Ingen normal serverprocess med administratörsroll. |
| Webbläsare | Skild origin för testlagring, separata testprofiler. Ingen läsning från användarens produktions-localStorage eller IndexedDB. Om flera separata granskningsorigins används skapas egna syntetiska underlag på respektive origin; ingen flytt av riktiga data. Utgå inte från att olika URL-sökvägar är olika lagringsmiljöer. |
| Drift och automation | Separat tillåten branch/release, miljö, hemligheter och mål; inga triggers för produktionsdeploy. Åtkomst och konfiguration verifieras före start. Avstängning och återkallelse av endast stagingens egna credentials ska vara möjlig. Inga produktionshemligheter överförs eller inspekteras. |

**Isoleringsbevis före etablering och innan teststart:** dokumentera avsedda miljöidentiteter, resurser, tillåtna destinationer och roller (redigerat utan hemligheter), styrkt av miljöägare; efter eventuell separat godkänd etablering inspektera den faktiska stagingkonfigurationen och loggar. Visa att en oväntad destination eller miljö nekas med kontrollerade syntetiska inställningar, utan att skicka testanrop till produktion. Separat origin är inte i sig nätverksisolering. Om teknisk separation inte kan styrkas avbryts arbetet. Produktionsmiljön behöver inte och får inte kontaktas för att bevisa stagingisoleringen inom detta uppdrag.

## 3. Versionshantering, cache och säker uppdatering

- Ny separat staging-startpunkt, uttryckligen tillåten testorigin och HTTPS. Behåll tidigare loopback-laddare och godkända prototyper oförändrade. Inget generellt borttagande av miljöspärrar. Staging får en egen granskad miljökonfiguration, inte fri ompekning från klienten.
- Binda granskad commit, releasegeneration och fast manifest till exakt HTML-start, loader, SDK, program- och dynamiskt laddade filer samt relevanta övriga resurser. Publicera färdig versionsbunden release som en helhet först efter separat beslut; en ofullständig release får inte bli valbar. Klienten verifierar programfilernas innehåll före exekvering; ursprung och betrodd start/manifest måste också verifieras. Hashkontroll ersätter inte betrodd leveranskedja eller TLS. Separata generations- och startidentiteter för de olika granskningsvyerna.
- Föreslagen cachepolicy: HTML/bootstrap, miljöconfig, session, API-/granskningssvar ska inte lagras som delad användarcache; känsliga svar inte cachas. Versionsbundna, oföränderliga statiska resurser får cachas när det bevisats säkert; aldrig återanvända samma versionsadress för nya bytes. SDK och dynamiska importer ska ingå i samma integritets- och versionskontrakt. Hostens verkliga cachehuvuden, faktisk respons och beteende på gamla öppna flikar dokumenteras. Första P3-vägarna bör sakna styrande service worker; om en sådan finns ska start stoppas eller frågan få separat granskat stöd. Ingen automatisk rensning av användarlagring.
- Fel eller osäkerhet vid manifest, filhämtning, avbrott, TLS, version, miljö, session eller serverrespons: tydligt stopp och säker paus, ingen skrivbehörighet, ingen fallback, ingen automatisk omstart i äldre lagring. Om runtimefel uppstår efter partiell skriptstart måste inaktiverad appdataåtkomst och bevarande faktiskt verifieras; enbart hashkontroll före start räcker inte. Ingen rensning av IndexedDB, localStorage, säkerhetskopior eller kvitton för att reparera en uppdatering. Efter en ny verifierad release krävs ny granskning av uppgifterna.
- Gammal redan nedladdad kod/offlineklient kan inte fjärrstoppas genom cachepolicy. Staging ska inte utge detta för bevis. Före faktisk övergång krävs särskilt kontovis beslut, gammal skrivspärr och P1/P2/P4–P6:s återstående produktionsvillkor.

## 4. Inloggning och kontoisolering

Separat testauth med enbart syntetiska konton; verifiera identitet och levande session på serversidan, och bind samtliga granskningsresultat till ägare, aktuell session, underlag och generation. Vid kontobyte, avstående, utgången/återkallad session eller ändrat aktuellt underlag ska tidigare resultat inte kunna användas för en annan session eller visa tidigare ägares innehåll. Ingen automatisk appstart eller påtvingad utloggning som följd av granskningsval. Inga produktionstokens som testinput.

Använd begränsad DB-roll och avgränsade granskningstjänster även under HTTPS. REDO och P2 får bara granska; pröva separat att de inte kan starta en migration eller ändra appdata. För serverdrift ska faktisk roll-/behörighetskonfiguration, sessionkontroll och skydd av hemligheter granskas, inte bara klientens gränssnitt. Verifiera origin/host/proxykonfiguration och säkra sessionövergångar; host- eller originuppgift ensam är inte behörighetsbevis. Inga autentiseringsfaktorer eller persondata i testloggar. Stäng vid felkonfiguration.

## 5. Stegvis verifiering utan ordinarie appstart

| Föreslagen fas | Tillåten omfattning | Kräver beslut |
|---|---|---|
| P3-PLAN | Detta kravunderlag; ingen resurs eller ändring. | Oberoende granskning av planen. |
| P3-ETABLERING | Föreslagen nästa avgränsning: välj och styrk eget testprojekt/host, privat åtkomst, hemlighetsgräns, syntetiska data, kontroll av och stopp vid felaktig miljö. Initialt ingen appdatafunktion eller aktiv migration. | Separat uttryckligt tillstånd med miljöidentiteter, ansvarig, budget och drifts-/avstängningsvillkor. |
| P3-VERIFIERING | Versionsbunden HTTPS-teststart med separata REDO/P2-vyer; riktade miljötester A1–A9 nedan. Syntetiska fixtures skapas genom separat testuppställning; ingen appstyrd migrering. | Granskad etablering och separat tillstånd för exakt testrelease/testomfattning. |
| P3-GRANSKNING | Faktiska loggar och jämförelser, fel och begränsningar; beslut om testmiljön får användas för senare P4–P6. | Oberoende beslut. Inte produktionsgodkännande. |

Ingen integrering med ordinarie index.html, ingen publicering och ingen verklig auktoritetsväxling i dessa föreslagna P3-faser. Om senare prov behöver tidigare isolerade skriv-/migrationsfunktioner på staging måste detta beslutas som ett eget avgränsat uppdrag med syntetiska konton. En stagingmiljö som inte kan representera relevant driftkonfiguration tillräckligt får inte beskrivas som fullständig produktionsverifiering.

## 6. Föreslagna acceptanskriterier (inte körda)

| ID | Riktad kontroll före godkänd användning av testmiljön | Krav på bevis |
|---|---|---|
| P3-A1 | Miljö/identitet/nätisolering, separata konton och databas, inget produktionsunderlag. | Dokumenterad faktiska stagingidentiteter, separata roller, deploymål och tillåtna destinationer; kontrollerat felaktigt testmål nekas. Inga produktionsanrop. Inga hemligheter i bevis. |
| P3-A2 | Praktisk HTTPS/privat testhost, TLS, kontrollerad origin, proxy och åtkomst. | Verifierad stagingadress/certifikat, faktisk auth-/åtkomstkonfiguration, begränsad testarpublik; otillåten eller okänd miljö stoppas. |
| P3-A3 | Sammanhållen release, full manifest- och SDK-integritet inklusive dynamiska filer och versionerade cacheadresser. | Exakt commit/manifest/generation, levererade resurser och cachehuvuden; verifierad korrekt komplett release. |
| P3-A4 | Ofullständig, ändrad eller blandad release, avbruten nedladdning, felaktig cache, gammal flik och styrande service worker. | Riktade prov i faktisk hostingmiljö; tydligt stopp utan osäker fallback. Jämför syntetiska lokala raw/base, serverversion, backup och kvitton före/efter. |
| P3-A5 | Säker auth och rätt konto, session/återkallelse, kontobyte, begränsade serverroller. | Riktade miljöprov med separata syntetiska konton; inget obehörigt innehåll eller skrivåtkomst, inga hemligheter i klient, svar, delad cache eller logg. |
| P3-A6 | REDO-vyn i HTTPS-miljö. | Riktat miljöprov på REDO och avstå/blockerat underlag: samma icke-aktiverande funktion, inga appdatas­krivningar, inga automatiska startanrop. Tidigare sju prov räknas inte som nya HTTPS-resultat. |
| P3-A7 | P2-vyn i HTTPS-miljö. | Riktat miljöprov med separata syntetiska versioner, väntan och osäkert/saknat underlag. Granskning bevarar exakt underlag; ingen skapad DB/schema i testat saknat fall. Inget användarinnehåll i cache. |
| P3-A8 | Driftavbrott/felaktig uppdatering och säkert stopp. | Stoppa stagingens testväg utan dataförlust, återstart endast efter verifierad konfiguration/komplett release och ny granskning. Dokumentera avstängningsansvar, utfall och bevarat underlag. Ingen auktoritetsväxling. |
| P3-A9 | Bevis och arbetsavgränsning. | Oberoende verifierbara loggar med faktisk testad commit, generation, host, databasidentitet utan hemligheter, webbläsare, före/efter-jämförelser, faktiska fel/resultat och kvarstående begränsningar. Ingen publicering; inga ändringar i main, ordinarie appstart eller produktion. |

Testa bara nya frågor om verklig hosting, cache, session-/driftgräns och avbrott. Tidigare kontroller återanvänds som historiska bevis. Om ny montering faktiskt ändrar ett tidigare säkerhetsantagande motiveras ett avgränsat regressionstest; ingen generell omkörning. Vid konstaterat avvikande ägarskap, förlust, osäker fallback, felaktig behörighet eller kontakt med otillåtet mål: stopp, bevara underlag och nytt granskningsbeslut före fortsättning.

## 7. Risker och senare spärrar – P4–P7

| Risk | Läget efter en eventuell godkänd P3 | Återstående uppdrag |
|---|---|---|
| Fördröjt sista serversvar, samtidig server-/lokal ändring | HTTPS och versionsladdning skapar ingen gemensam atomär transaktion. | P4: avgränsat slutrespons-/samtidighetsprov och skydd mot förlust av nyare data. |
| Databas försvinner mellan inventering och öppning (P2-A5) | Ej injicerat i tidigare godkända P2-test. Behåll risk; riktat nytt prov i senare godkänt avbrotts-/samtidighetsuppdrag. | P4/P6 enligt separat beslut, inte omkörning av sju P2-tester. |
| Gammal offlineenhet/gammal kod, okänd eller försvunnen unik data | Staging med syntetiska källor kan inte bevisa komplett inventering eller återskapande. REDO är fortfarande inte aktivering; allmän konfliktlösning saknas. | Kontovis konservativt beslut, produktkrav och P5–P7; fysisk/offlineverifiering i P6. |
| Paus kontra verklig återgång | Att stänga en stagingrelease är inte återgång av användardata eller auktoritet. | P5: särskild verifierad återgångsplan, syntetisk övning, kopior och kvitton samt bevarad exklusiv auktoritet. |
| Mobilplattformar, cache/eviction och processdöd | Hosted Chromium-test ersätter inte verklig iOS/Android; driftlikhet behöver bedömas. | P6: faktiska stödda fysiska enheter, dataföre/efter och dokumenterad plattformsmatris. |
| Verklig driftkonfiguration, underhåll, driftbudget, övervakning och support | Staging är inte produktion, och dess konfiguration får inte tolkas som bevis för ännu ogranskad produktionsmiljö. | P7: separat beslut med verifierad P1–P6, ansvar, stopp, återgång, minimalt scope och bevis; inga automatiska aktiveringar. |

## 8. Beslut och status

Rekommendation: godkänn **kravspecifikationen P3-PLAN**, inte en redan fungerande testmiljö. Nästa beslut behöver ange exakt tillåten stagingmiljö, miljöägare, åtkomst, eventuell kostnad/budget och avstängningsansvar innan etablering. Om dessa uppgifter eller verifierad separation saknas, förblir P3 blockerat. Inga sådana resurser har valts eller skapats i detta uppdrag.

Endast denna dokumentationsfil tillkommer; inga nya programfiler, tester, driftåtgärder, Supabase-anslutningar, produktionsinspektioner eller publicering. Main, ordinarie appstart och produktionsdatabas orörda. P1-R1, P1-R2, P1-R2-GATE och P2-R1-PROTOTYP förblir tidigare godkända inom sina isolerade avgränsningar. P3-PLAN inväntar granskning; P3:s etablering och verifiering samt P4–P7 återstår. Övergripande 4B och 4C blockerade. Malixmynten och pokalerna kvarstår som separat planerat utvecklingsmoment före publicering enligt produktionsplanen.
