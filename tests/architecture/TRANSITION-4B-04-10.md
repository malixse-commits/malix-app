# TRANSITION-4B-04-10 – samlad riskavstämning

Datum: 2026-12-26. Granskad utvecklingskandidat: `8b3824a9c8e623c58a85780b24086a407eb28e6a`. Rekommendation: avsluta TRANSITION-4B-04 endast som avgränsat isolerat utvecklingsmoment efter oberoende granskning. Inte produktionsgodkännande.

## 1. Verifierat underlag (22 riktade godkända prov)

| Grupp | Antal | Vad de faktiskt verifierar |
|---|---:|---|
| 04-01–06 | 6 | Exakt main-version i redan öppen flik/offlineprofil; gamla HTTP-skrivningar stoppas; ny flik låser när gammal källa ändras; verifierbar sen import när gammal skrivare stängts; offlineåteranslutning och utloggningsförsök bevarar rådata; fel konto nekas; förlorat importresultat tillämpas inte två gånger. |
| 04-07 A–C | 3 | A reproducerar faktisk äldre ren lokal rensning men bevarade serverrader, IDB, kvitto och backup; B nekar gammal utloggning med unik osynkad post trots "Synkad"; C bevarar sen unik ändring trots genomförd serverutloggning och importerar en gång. A är ett verifierat riskfall, inte bevis att äldre rensning förhindras. |
| 04-08-01–06 | 6 | Uttrycklig granskning/avstående/återhämtning för ren 07-A; fel konto, förvanskad markör, delvis källa och saknad IDB nekas; borttappat svar och serverändring stoppar; unika osynkade uppgifter bevaras; ingen påhittad migration före aktivering; ny verklig utloggning och återinloggning bevarar kvitto/IDB. |
| 04-09-01–07 | 7 | Inbyggt IDB-avbrott återställer hela transaktionen; samtidiga flikar kan inte godkänna ändrad post; tidigare kvitto öppnar inte smutsig IDB; stängd flik/kontobyte/omladdning skyddas; inaktuellt svar vid bekräftelse stoppas; parallell utloggning skyddas; hel historisk kvittopost bevaras om servern ändras efter lokal commit men appstarten nekas i det testade fallet. |

Faktiska färdiga integrationsloggar: [04-01–06](https://github.com/malixse-commits/malix-app/actions/runs/51909271361/job/160490546879), [04-07](https://github.com/malixse-commits/malix-app/actions/runs/51944662160/job/160602813027), [04-08](https://github.com/malixse-commits/malix-app/actions/runs/52002814632/job/160786810783), [04-09](https://github.com/malixse-commits/malix-app/actions/runs/52005139632/job/160794236816). Loggarna innehåller tillsammans 22 PASS-rader och avstängning av respektive tillfällig Supabase-miljö. Resultat gäller respektive testade commit, inte en ny sammanlagd körning på senaste head. Tidigare oberoende godkännanden förblir gällande enligt granskarens beslut. [04-09 reproduktion](https://github.com/malixse-commits/malix-app/actions/runs/52004597787/job/160792519106).

## 2. Befintliga skydd och avgränsning

- Serverns gamla skrivspärr stoppar skrivningar efter aktiv migration i testdatabasen; vanlig ny skrivning har versionsvillkor (local-4b6-transition.sql:115–129, 234–257). Det är ingen fjärrspärr mot äldre JavaScripts egna localStorage-operationer.
- En bevarad äldre källa kräver verifierad ägare, gemensam historisk bas och oförändrad källa. Sen import får inte ske med okänd bas; konflikt pausar import och sparar underlag. Vanlig synk har separat konfliktbevarande. Se cloud-sync.js:497–529, 618–653, 1315–1341; SQL 244–257. Detta får inte blandas ihop med den snäva missing-original-vägen.
- Saknad lokal källa hanteras endast för en verifierad aktiverad migration med exakt markeringsformat, utloggningsflagga, egen bevarad IDB-post och oberoende fryst serverbas. Inga äldre bytes återskapas. Första godkännande kräver uttryckligt val; både första och tidigare kvitto kräver ren lokal post, identisk bas och serverversion och inget aktivt återställningsresultat. Före/efter kvittoskrivning kontrolleras bevisen och exakt ägare/session/epoch/revision (cloud-sync.js:533–607; storage-transaction.js:163–186; SQL 188–196). Ny utloggning efter recovery låser utan att frigöra enda verifierade IDB-post (cloud-sync.js:1376–1389).
- Smutsiga (osynkade) eller divergerande IDB-poster med saknat original stannar låsta; inga data skrivs över och ingen generell import eller automatisk konfliktlösning startas. Befintliga godkända konflikt- och återställningsvägar är separata. En helt försvunnen unik uppgift kan inte rekonstrueras ur ett kvitto.

## 3. Återstående risker

| Risk | Läget och senare verifiering |
|---|---|
| Gammal redan nedladdad flik | Ändrar fortfarande egen localStorage; servern kan neka skrivning men inte styra en offlineflik. Förbered uppdaterings-/stoppförfarande och kontroll med faktisk hosting/cache och gamla flikar. |
| Offlineenhet som inte återkommit | Ej möjligt att bevisa att alla unika poster nått servern. Verifierad import fungerar för den bevarade och autentiserbara källan i simulering. Verkliga enheter med långa frånkopplingar, processdöd och återanslutning kräver fysisk provning. |
| Lokal rensning/lagringsförlust | 07-A visar att en gammal klient kan rensa. 08–09 återöppnar bara bevarade rena uppgifter med bevis; om unik lokal uppgift saknar kopia finns ingen verifierad återhämtning. Informera användare före övergång, skydda källor/backuper och tillåt inte automatisk rensning. |
| Saknat original + dirty/konflikt | Säker spärr verifierad, användarens säkra väg ur låsningen återstår. Separat beslut om granskning/import/återställning; ingen destruktiv genväg. |
| Fördröjd sista serverrespons | 09-05 testar fördröjt tidigare svar och 09-07 ändring före den sista läsningen; de bevisar inte samtidighet vid exakt gate-öppning. Server och IDB har ingen gemensam transaktion. Historiskt kvitto får inte vara skrivbehörighet; varje senare serverskrivning måste ha aktuell versionskontroll. |
| Versionsdrift, faktisk serverkonfiguration, mobiler | Isolerad loopback och Chromium bevisar inte produktionscache/CDN, verklig auth/behörighetskonfiguration, lagringskvoter/eviction, mobilt Safari/WebViews eller avbruten uppdatering. Kräver avgränsad produktionslik staging och fysisk verifiering innan beslut om aktivering. |

En konkret ytterligare isolerbar gräns inför senare produktionsbedömning är fördröjning av **det sista** verifieringssvar som redan lästs på servern, med en samtidig ny serverskrivning före svarsmottagning. Kontrollera att efterföljande synk/skrivning inte kan förlora den nyare versionen (version/CAS och konfliktbevarande). Det är inte en omkörning av 09-05 eller 09-07 och ingen ny brist har i detta uppdrag reproducerats. Det skulle inte kunna bevisa absolut atomär server/lokal appöppning; ett sådant strikt krav skulle fordra separat protokollbeslut. Ingen ny test rekommenderas som villkor för **den redan verifierade isolerade avgränsningen**, om granskaren accepterar denna uttryckliga samtidighetsgräns.

## 4. Beslutsvillkor

- Avslut av TRANSITION-4B-04 begränsas till de dokumenterade syntetiska fallen och till bevarande/stopp när verifiering misslyckas; inte generell dataåterhämtning, fullständig offlineinventering eller atomär fjärrstyrning.
- Bevara separat produktionsspärr för dokumenterad uppdaterings-, inventerings-, återgångs- och supportplan (utan osäker äldre skrivning eller rensning), faktisk cache/behörighet och mobiltester, samt säker upplösning av osynkade/motstridiga fall.
- Independent reviewer decides final status; 4B and 4C remain blocked. No program code changed, no prior tests rerun, no new test run, no production database accessed, no publishing. Main remains `2cb3175550584e9d1e3e412065f5c569cfb3b702`; ordinary application startup remains untouched.

## 5. Slutligt granskningsbeslut

2026-12-26: Granskaren har enligt överlämnat beslut slutgodkänt TRANSITION-4B-04-10 och avslutat hela TRANSITION-4B-04 inom den dokumenterade isolerade avgränsningen. Granskad dokumentationscommit: `5ba537ca411b7c432e545816528dad94f972c053`. Totalt 22/22 riktade prov på respektive kandidat. TRANSITION-4B-01–03 behåller sina tidigare godkännanden. Inga ytterligare tester eller programändringar krävs för detta avslut.

Produktionsspärrarna i avsnitt 3–4 kvarstår. Den fördröjda sista serverresponsen är inte testad. Fortsättning sker i den separata [produktionsförberedelseplanen](PRODUCTION-TRANSITION-4B-PLAN.md), som kräver eget granskningsbeslut innan genomförande. Övergripande 4B/4C och produktion är fortfarande blockerade.
