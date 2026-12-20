# 4B – Samlad helhetsverifiering (avgränsad, ingen aktivering)

Bas: 6639d8ca38e1287a0bfddd626ffa926dde43058f.
Denna etapp kompletterar befintlig testning. Ingen programlogik, produktregel, ordinarie index-start, produktionsdatabas eller serverkonfiguration ändras. Testresultat redovisas separat från testkraven i detta dokument.

## Start och övergång

- Ordinarie index.html laddar appmodulerna innan cloud-config.js, SDK och cloud-sync.js; storage-transaction.js finns inte i den ordinarie skriptlistan. Modulerna väljer lagringsadapter vid laddning. Att ansluta den nya samordnaren i efterhand är därför inte en verifierad övergång.
- Den befintliga samordnade teststarten använder samma index, DOM och ordning för appmodulerna men placerar transaktionslagret, SDK och den lokala samordnaren först. Ingen produktionskonfiguration läses. Testet håller autentisering och servertrafik på loopback och använder syntetiska konton.
- startTransactionalIntegration och mountForIntegration är uttryckligen begränsade till lokal miljö. Testgateway och SQL-övergången är lokala testartefakter, inte en driftsatt produktionstjänst.
- Den nya startvägen använder verifierad inloggning och ett uttryckligt migreringsanrop till en separat, tom webbläsarkontext. Den gamla starten exporterar ägare, synkad bas och lokal osynkad ändring; det samlade testet jämför hela råkartan före/efter migration, inklusive okända nycklar. Automatisk övergång på plats i existerande webbläsare är inte genomförd.
- Det behövs ett separat granskat driftsförfarande: versionskontroll av klienter och backend, anpassad betrodd produktionsövergång, hantering av äldre offlineenheter och avbruten migration, verifierat läsprov före växling, kontrollerad återställningsväg och först därefter separat beslut om aktivering. Ingen sådan aktivering beställs här.
- Testsamordnaren använder redan befintlig inloggningsvy men kontoregistrering och lösenordsåterställning är uttryckligen inte anslutna. Kontopanelen renderas i den äldre startvägen; nya testflöden anropar samordnarens kontolivscykel-API och inte en produktionsfärdig kontopanel. Även gränssnitt för återställning av konfliktkopior, radering, abonnemang och kontohantering behöver verifieras i verklig start. API-tester är inte likvärdiga med klar användarväg.

## B4B2-01 – avgränsning

| Tidigare kontroll | Relevant äldre väg | Motsvarande ny kontroll |
| --- | --- | --- |
| tabs | Min dag med localStorage och två flikar | modules: tabs |
| boundary | tidsregistreringens äldre kontroll och efterföljande skrivning kan skiljas åt | modules: boundary |
| reflectionBoundary | dagsreflektionens äldre kontroll och efterföljande skrivning kan skiljas åt | modules: reflectionBoundary |

Den äldre baslinjen kör ordinarie appstart. De två gränstesterna använder en deterministisk testsöm, inte bevis för två verkliga incidenter. Den nya vägen samlar kontroll av konto, session, version, beroenden, dagslås och själva skrivningen i en IndexedDB-transaktion. Positivt skrivbesked följer slutförd transaktion. Befintliga modulsviten använder de verkliga tids- och dagsreflektionsmodulerna med syntetisk session; alla tre motsvarande kontroller passerade i fem profiler på basen. De gamla kraven bevaras oförändrade och körs separat. Ingen parallell reparation av den gamla arkitekturen. Stängning av B4B2-01 för hela appen kräver godkänd faktisk övergång och att de gamla skrivvägarna är avskurna i driftsmiljön, inte enbart gröna modultester.

## Tillkommande testkrav

WHOLE-4B-01: fortsätt från redan verifierad hel app med två syntetiska konton. FREE använder flera moduler offline; osynkad rådata skiljer sig från molnet utan överföring till PLUS. Synkronisera, logga ut, logga in på redan migrerat PLUS-konto utan nytt migreringsanrop. Jämför hela råkartor lokalt och i båda molnkontona. Kontrollera existerande historik, egna ord och okända fält.

WHOLE-4B-02: samma kompletta index i 390 px bredd, verifiera representativ navigering och historik i verkliga appvyer. Logga separat observation av kontopanel och logga viewport/scrollbredd. Detta är inte fysisk mobilacceptans eller godkännande av ordinarie kontogränssnitt.

WHOLE-4B-03: en separat normal äldre klient med samma syntetiska konto och lokala server gör en vanlig registrering. Den lokala serverfencen skall avvisa dess synkning; den gamla serverraden, nya auktoritativa råkartan och andra kontots uppgifter skall förbli oförändrade. Kontrollera samtliga observerade appnyckelläsningar i de instrumenterade IDB-kontexterna, inte bara tidigare valda nycklar. Äldre klientens eventuella lokala osynkade uppgifter får inte beskrivas som säkert synkroniserade eller som löst produktionsproblem. En separat klientövergång måste hantera detta.

## Mobilacceptans före publicering

Befintliga fem profiltester gäller tids-/dagsmoduler, inte fysiska enheter. Det samordnade testet kör Chromium och en representativ smal viewport. På verklig iPhone/Safari och Android/Chrome krävs minst: inloggning/utloggning och återinloggning; orientering och verkligt tangentbord inklusive fokus, scroll och zoom; växla appar, stänga och återuppta webbläsaren; nätbortfall via Wi-Fi/mobildata, återanslutning och verifierat skrivkvitto; utgången session offline; lokal lagringsbeständighet efter omstart och OS-minnestryck; datumgränser och lokalt datum; FREE/PLUS-övergång och konflikter mellan fysiska enheter. Testa även distributionsspecifika cache-/uppdaterings- och eventuella installationsflöden i den miljö som senare godkänns. Ingen verklig enhet eller aktiverad produktion används i denna etapp.

## Öppenhetskrav

Matens tidigare intermittenta timeout och Docker-infrastrukturfel dokumenteras separat från B4B2-01. En godkänd körning fastställer inte en intermittent grundorsak. 4B och 4C förblir blockerade tills verifierade resultat och kvarstående drifts- och produktluckor granskats. Ingen ny funktion eller återöppning av de godkända isolerade modulmomenten.
