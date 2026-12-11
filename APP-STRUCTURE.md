# En sak i taget – kodstruktur

Syftet med den här filen är att appen ska utvecklas genom att ändra rätt huvudmodul, inte genom att lägga nya fixskript ovanpå gamla.

## Övergripande designprincip för hela appen

**En sak i taget ska inte hjälpa mig att göra mer. Den ska hjälpa mig att förstå vad jag behöver för att leva min vardag på ett mer hållbart och vänligt sätt.**

**Appen ska avlasta människans minne, inte belasta människans ork.**

Hela appen ska ha ett compassionfokuserat förhållningssätt. Det betyder inte att varje del ska bli en CFT-övning. Det betyder att appens sätt att fråga, återkoppla, visa historik och statistik och hjälpa användaren ska vara vänligt, undersökande, icke-dömande och stödja självförståelse.

Appen ska inte främst fråga **"Hur mycket gjorde du?"** utan hjälpa användaren undersöka **"Hur fungerade det här för dig?"**

En generell undersökande riktning för appen är:

**Vad hände? → Vad märkte jag? → Vad hjälpte? → Vad kostade energi? → Vad behövde jag? → Vad kan jag lära mig om mig själv?**

Detta gäller bland annat:

- **Tid/fyrkanterna:** hjälpa användaren se hur aktiviteter påverkar tid, energi och behov av återhämtning. Färgerna är information, inte betyg.
- **Städning:** lite kan räcka. Appen kan hjälpa användaren upptäcka vad som hjälpte att komma igång, när det räckte och hur det kändes efteråt.
- **Rörelse/Det jag gjort för mig själv:** inte bara samla minuter eller prestation, utan också synliggöra vad aktiviteten gjorde för personen – till exempel energi, lugn, glädje, återhämtning eller något annat.
- **Mat:** inte moralisera kring bra eller dålig mat. Hjälpa användaren lägga märke till måltider, mättnad, upplevelse och vad som fungerar i vardagen utan att skapa nya prestationskrav.
- **Min inre kompass:** färgerna är information, inte värderingar. Målet är att märka, undersöka, förstå mer och välja ett vänligt och hjälpsamt nästa steg.
- **Historik och statistik:** hjälpa användaren upptäcka möjliga mönster utan att bedöma dagen eller veckan. Hellre **"Det här verkar återkomma. Känner du igen det?"** än ett betyg eller en slutsats om vad användaren borde göra.

### Mat & mitt kök – gemensam målbild 3A–3I

Appägarens och granskarens [designkrav för matområdet](FOOD-KITCHEN-DESIGN.md) gäller hela arbetsordningen. Matglädje, inspiration, frivillig kunskap och självmedkänsla; inga kalorimål, matpoäng, näringsbetyg eller registreringstvång. Den föreslagna matmenyn har fyra ingångar: Jag har ätit, Inspirera mig, Mitt kök och Jag ska handla. Säkerhetsarbetet fortsätter först; gränssnittsdesignen granskas före ombyggnad. Appens fyra huvudfyrkanter, sparade uppgifter och fungerande teknik bevaras.

### Skydd mot prestationskrav

Appen riktar sig bland annat till människor som kan ha erfarenhet av att göra för mycket, ställa höga krav på sig själva eller bli överbelastade. Därför får En sak i taget inte själv bli ännu ett prestationsprojekt.

Följande principer ska genomsyra designen:

- **Du behöver inte fylla i allt.**
- **Det är okej att hoppa över.**
- **Tomt är också information.**
- **Lite kan vara tillräckligt.**
- **Historiken är information – inte ett betyg.**
- **Färger beskriver – de värderar inte.**

Var försiktig med streaks, mål, varningar, poäng, prestationsmarkörer och formuleringar som kan skapa känslan att användaren måste använda appen "rätt" eller prestera för appens skull.

### AI-spegling

Om AI-spegling byggs senare ska AI:n vara en spegel, inte ett facit. Den ska inte tala om för användaren vem hen är eller varför hen reagerar.

Lämpliga formuleringar är exempelvis:

- **"Du beskriver…"**
- **"Det verkar som…"**
- **"Du verkar själv ha lagt märke till…"**
- **"Ett möjligt mönster skulle kunna vara…"**
- **"Känner du igen det?"**

Användaren äger alltid tolkningen.

### Kontrollfrågor vid fortsatt utveckling

När en ny funktion, text, statistik eller återkoppling övervägs ska två frågor användas:

1. **Hjälper detta användaren att förstå sig själv bättre?**
2. **Finns det risk att detta får användaren att känna att hen måste prestera mer eller använda appen "rätt"?**

Om något ökar prestationskraven utan att samtidigt hjälpa användaren förstå sig själv behöver lösningen tänkas om.

Den här principen ska styra fortsatt utveckling, men ska inte användas som skäl för att göra om fungerande delar i onödan. Gå igenom appen en del i taget och ändra bara där det finns ett faktiskt behov.

## Ägarskap

- `calm-navigation.js` äger startsidan, de fyra huvudfyrkanterna, kortet Ditt planerade rum idag, ingången till Mitt hem, matens mellanmenyer och den fria handlingslistan (`freeShoppingList`). Kortet på startsidan läser städmodulens API och är inte en femte huvudfyrkant.
- `my-time-mobile.js` äger Min tid, fyrkanter, låsning av dagar och följdtid runt röd tid.
- `my-day-summary.js` äger Min dag och veckosammanfattningen inne i Min tid. Egna dagsuppgifter från städningen ska visas med användarens text, aldrig med interna id:n.
- `inner-compass.js` äger Min inre kompass och Dagens kompass. Den får inte lägga en extra huvudfyrkant på startsidan.
- `self-care.js` äger Ta hand om mig och dess lugna mellanmeny.
- `recipes-malix.js` samlar nyare Malix-recept och vardagsrecept, inklusive korvrätter.
- `desserts-malix.js` samlar efterrätter och klassiska enkla efterrätter.
- `recipe-category-dessert.js` lägger den synliga efterrättskategorin i receptbanken.
- `recipes-extra.js` och `recipes-more.js` innehåller äldre större receptsamlingar och laddas direkt från `index.html` tills de senare kan konsolideras säkert.
- `finder-v2.js` äger funktionen **Vad ska jag äta?**: val av tid, budget, smak, ork och förslag. Den ska inte innehålla receptdata.
- `recipe-serving-suggestions.js` äger serveringsförslag, variationer och smaklyft som visas i receptdetaljen.
- `smart-kitchen.js` äger PLUS-funktionen för kyl, frys och skafferi, den interna PLUS-listan, varumatchning och lagerminskning. Den ska inte äga den fria handlingslistan och får inte lägga kort på startsidan.
- `meal-stock-bridge.js` kopplar loggade måltider och lagade recept till PLUS-köket genom de API:er som `smart-kitchen.js` exponerar. Den ska inte definiera en egen lagerlogik eller bygga PLUS-vyn.
- `cleaning-square.js` äger Dagens städning, En fyrkant i taget, Min hemstruktur och Glöm inte dig själv. Modulen äger städveckan, rumsval, uppgifter, intervall, dagens egna uppgifter, reflektion, avslutning, validering och skrivskydd för städdata.
- `cleaning-reflection-history-edit.js` äger den aktiva städhistoriken och redigering av gamla och nya städreflektioner. Den använder städmodulens läs- och spar-API.
- `cleaning-tips.js` äger städtips, blogglänk och Farmors råd i Mitt hem. `cleaning-home-offer.js` äger den separata länken till arbetsmaterialet, inte appens betalmodell.
- `cleaning-flex-log.js` är en äldre kompatibilitetsmodul för fri städlogg, veckosummering och samlad historik. Den laddas fortfarande, men dess gamla UI-mål finns inte i den granskade huvudvyn. Den är inte huvudägare av den aktiva historiken. Bevara äldre `activityLog`-data; se slutgranskningen före eventuell avveckling.
- `app.js` är grundmotorn för mat och receptdata och ska inte bygga om huvudnavigationen.
- `index.html` innehåller stabila vyer, formulär och synliga filterknappar. Funktionslogik ska inte läggas där.
- Aktiva huvudmoduler laddas direkt från `index.html` i bestämd ordning med versionsparametrar. Den tidigare bootstrapfilen `free-plus-preview.js` finns inte i den granskade kodversionen. Lägg inte till parallell bootstrap eller fixskript.

## Regler vid fortsatt utveckling

1. En vy har en huvudägare. Ändringen görs i den filen.
2. Skapa inte nya `*-fix.js`, `*-patch.js`, `*-bridge.js` eller liknande om funktionen kan ändras i sin huvudfil.
3. Om en gammal modul ersätts ska den först sluta laddas. Filen kan raderas efter att ersättningen är testad.
4. Startsidan ska visa fyra huvudfyrkanter: Mat & mitt kök, Min dag, Mitt hem och Ta hand om mig. Detaljer ligger ett steg längre in.
5. Fyrkanter 🟥 🟨 🟩 🟦 hör till Min tid. Cirklar 🟢 🔵 🔴 hör till Min inre kompass.
6. Röd tid ska kunna skapa gul förberedelsetid före och vald återhämtning/omställning efter. Alla är riktiga Min tid-poster och ska synas i kalendern.
7. Den fria handlingslistan är en grundfunktion. Användaren kan skriva egna varor, kryssa av och ta bort. Recept kan lägga ingredienser på samma lista.
8. PLUS-köket använder lagringsnyckeln `malix-smart-kitchen-v1` och har en separat intern lista för sådant som saknas/tar slut i det inventerade köket.
9. Befintlig `localStorage`-data ska bevaras. Byt inte lagringsnyckel utan migrering.
10. Funktioner ska kommunicera med events eller tydliga `window.malix...`-API:er i stället för att skriva om en annan moduls HTML.
11. Undvik globala överskrivningar av webbläsarfunktioner som `window.prompt`.
12. En huvudmodul ska inte hämtas från en gammal commit via RawGitHack. Den aktiva branchens fil är källan.
13. Nya Malix-recept läggs i `recipes-malix.js`; efterrätter läggs i `desserts-malix.js`. Skapa inte en ny fil per recept.
14. Veckan samlad är historisk överblick och ska bevaras. En framtida sida för Mina mönster ska läsa samma data i stället för att flytta eller duplicera historiken.
15. Det användaren själv registrerar ska kunna tas bort igen i alla fyra huvudområden. Använd samma tydliga `Ta bort`-mönster där en sparad post visas. Befintlig skyddslogik för låsta dagar ska bevaras tills ett separat beslut tas om låsningen.

## Mitt hem – Städa i fyrkanter

**Appen ska avlasta människans minne, inte belasta människans ork.** Hemmet ska kunna tas om hand utan att människan som bor där glöms bort.

### Metodens sex delar

| Del | Användarens perspektiv |
| --- | --- |
| Struktur | Jag vet var jag kan börja. |
| Minnesstöd | Jag behöver inte komma ihåg allt. |
| Handling | Jag gör en sak i taget. |
| Avgränsning | Jag bestämmer när det räcker. |
| Reflektion | Jag ser vad som hjälper mig. |
| Glöm inte dig själv | Jag uppmärksammar det jag gjort och ger mig själv omsorg. |

### Aktiva vyer och navigering (2A–2J)

- Startsidan har fyra huvudfyrkanter: Mat & mitt kök, Min dag, Mitt hem och Ta hand om mig. Under dem finns ett diskret kort, Ditt planerade rum idag, som visar det sparade rumsnamnet eller vilotexten "Idag finns utrymme för vila. Du kan också välja ett rum själv.". Knappen Öppna dagens städning öppnar den befintliga listan via `window.malixOpenCleaning('cleaningToday')`. Kortet läser `window.malixCleaningData.plannedToday()` (datum, planerat rum och vilodag) och skapar inga lagringsposter. Det uppdateras vid öppning, städ-/schemaändring, dagbyte, molnuppdatering, storage-event, fokus och återgång till synlig flik; en 30-sekunderskontroll på aktiv startsida fångar datumbyte. Visa aldrig skuld, ogjorda uppgifter eller prestationsprocent här.
- Mitt hem – Städa i fyrkanter (`homeHub`) har fyra ingångar: Dagens städning (`cleaningToday`), En fyrkant i taget (`cleaningStep`), Min hemstruktur (`cleaningStructure`) och Glöm inte dig själv (`cleaningFinish`). Den sista är tillgänglig även utan föregående städning.
- Städtips och fördjupning är hopfälld från början. Blogglänken och den separata köplänken till arbetsmaterialet bevaras. Länktexten är "Köp arbetsmaterialet – 79 kr"; priset i själva Stripe-kassan är inte direkt verifierat vid slutgranskningen. Farmors råd ligger sist: ”En ren trasa och ett gott vatten gör underverk.”
- Dagens städning läser användarens personliga städvecka. Vila och andra rum kan väljas utan att schemat ändras. Ett alternativt rumsval är tillfälligt under besöket, inte en ändring av städplanen. Datum är lokalt kalenderdatum. En separat lista för dagens egna uppgifter kan läggas till, kryssas av, ångras och tas bort.
- En fyrkant i taget erbjuder en liten uppgift åt gången, med befintliga prioriteringar som stöd. Användaren kan fortsätta, reflektera, välja område eller avsluta även innan något är registrerat. Denna väg ska inte bli ett krav på att genomföra listan.
- Min hemstruktur innehåller städvecka, rum, listor, prioriteringar, valfria städintervall och historik. Radering av ett rum eller en listuppgift raderar inte dess tidigare historik. Nya uppgifter får en ny identitet även om namnet återanvänds.
- Glöm inte dig själv visar dagens faktiskt genomförda uppgifter från alla rum, dagens egna uppgifter och äldre fritextregistreringar för dagen. Oklara registreringar ges inte påhittade namn. Inga ogjorda uppgifter eller prestationsmått visas. Åtta frivilliga återhämtningsval med symboler kan väljas utan text, eller hoppas över helt; de lagras inte. Omsorg är aldrig beroende av städning. Klart leder till Mitt hem. Avslutningstexten är "Du behöver inte göra mer för att få ta hand om dig själv.". Denna funktion ska vara tillgänglig i både GRATIS och PLUS.

### Intervall och genomförandedatum

- Senaste datum beräknas ur hela den sparade historiken för exakt uppgiftsidentitet, endast sanna genomförandemarkeringar, aldrig felaktiga eller framtida datum. Fritext och andra rum är inte underlag för gissningar.
- Intervall är frivilliga: dagligen, var tredje dag, varje vecka, varannan vecka, varje månad, var tredje månad, eget antal dagar (1–3650), vid behov eller inget bestämt intervall. Veckor räknas i kalenderdagar. Månader räknas som kalendermånader med begränsning till sista giltiga dagen i målmånaden.
- **Kan vara dags**: intervallet har nåtts eller passerats. **Det här kan vänta**: intervallet har inte nåtts; listan är hopfälld från början. **När du själv vill**: inget bedömbart intervall eller ingen känd historik. **Gjort idag**: dagens sanna markeringar, fortsatt åtkomliga för ångring.
- Ångring visar rätt grupp och senaste tidigare datum. Fokus följer med kontrollen till dess nya plats; en vanlig NodeList omvandlas till array innan `find` används. Meddelandet om att uppgifter kan vänta visas endast när väntelistan faktiskt innehåller uppgifter och Kan vara dags är tom.
- Gruppering är en beräkning, inte lagrad status. Inga automatiska krav, förseningspoäng eller städskulder skapas.

### Frivillig reflektion

Frågan är "Finns det något du vill ta med dig från dagens uppgifter?". Den är hopfälld från början och får lämnas obesvarad. Flerval: Strukturen hjälpte mig; Det var lättare att börja än jag trodde; Lite var tillräckligt; Det kändes bra efteråt; Jag behövde ta en paus; Jag behöver inte göra allt på en gång; Något annat. Kryss sparas direkt och kan ångras. Vid Något annat visas frivillig fritext, sparad när textfältet lämnas; avmarkering tar även bort den tillhörande texten. Ingen separat sparaknapp för nya reflektioner. Samma funktion används i båda städvägarna och i avslutningen. Den som inte vill reflektera behöver inte göra det.

Äldre reflektionsfält (managed, feeling, helped, notice, note, energy och extra) bevaras och kan fortfarande redigeras. Alla sparade reflektionsdatum visas, även äldre poster som saknar ett eget datumfält. Gamla och nya svar kan samexistera för samma dag. Äldre formulär har fortsatt explicit sparande. Vecko-/dagssammanställningar kan visa nya svar med begripliga texter; redan sparade veckor och månader skrivs inte om.

### Lagring, historik och synkning

Befintlig nyckel: `malix-cleaning-square-v2`. Ingen ny separat städ- eller återhämtningsnyckel.

| Fält | Innebörd |
| --- | --- |
| rooms, schedule | Rum, standard/egna listor, prioriteringar och personlig städvecka. |
| done | Lokalt datum → uppgiftsidentitet → true/false. Befintliga identiteter av formen rum::uppgift bevaras. |
| dailyTasks | Dagens egna uppgifter med id och användarens text. Tillhörande done-id har prefixet Dagens egna::. |
| taskSettings, taskAliases | Valfria metadata, intervall och stabil identitet för nya uppgifter. Alias malix-task@... bevaras även när uppgiften tas bort. |
| reflections | Datum → äldre svar och valfritt takeawaysV1 med choices och eventuell otherText. Datumkartans nyckel är datumet för nya poster. |
| activityLog | Äldre fritextregistreringar, läses separat. Slå inte samman med krysshistorik genom gissningar. |

`window.malixCleaningData` är gemensamt API för validerad läsning/sparning, råversion, uppgiftsnamn, reflektionshjälpare och dagens plan. Standardvärden normaliseras för visning utan att automatiskt skrivas till lagring. Spara enbart faktiska ändringar mot den lästa råversionen; bevara okända och äldre fält. Oläsbara data ska inte behandlas som tomma. Datum- och versionskontroll vid skrivning motverkar inaktuella klick. Detta är inte en atomär låsning mellan flikar eller en fullständig garanti mot samtidiga skrivningar. Dagens kryss kan ångras; historiska poster har de begränsningar som dokumenteras nedan.

Den befintliga `cloud-sync.js` synkar appnycklar som råa värden i en användarspecifik JSONB-post i Supabase. `updated_at` används för villkorliga uppdateringar. SQL-filen i repot anger RLS-policyer för egen läsning, infogning och uppdatering; att dessa är aktiva i drift är inte verifierat i 2K. Städnyckeln saknar fältvis V1-merge: om både lokal och moln ändrats olika jämfört med basen pausas synkningen för hela nyckeln, även om det gäller olika rum eller datum. En ensidig ändring eller identiska ändringar kan förenas. Vid särskild äldre recovery skapas och verifieras en lokal säkerhetskopia av båda versionerna före vald återställning. Det är inte en allmän automatisk säkerhetskopia för varje konflikt.

**Viktigt:** synkmotorns befintliga risker i slutgranskningen nedan måste bedömas separat innan dataskydd kan betraktas som slutgodkänt.

## Teknisk slutgranskning 2K – 2026-12-10

Granskad programversion: commit `6771ba8a55c2a204da37a406813d69896bb570c1` (2J), publiceringskörning 48619015095, rapporterat GitHub Pages Success 19.41 svensk tid. Appägaren har godkänt 2A–2J inklusive manuell 2J-kontroll. 2K är en kod- och testgranskning samt dokumentationsuppdatering, inte en funktionsändring eller ett slutligt säkerhetsgodkännande.

### Verifierat i denna kontroll

62 kontroller: **55 godkända, 7 förväntade fynd/riskfall bekräftade, 0 oväntade testavvikelser**. Detta betyder inte att alla 62 är godkända funktioner. Testerna använde den faktiska koden i isolerade funktioner med testinstrumentering, syntetisk lokal lagring och klocka samt simulerad Supabase-klient. Vid synkbeslut ersattes hashberäkningen med en deterministisk testrepresentation; ingen verklig autentisering, server eller tvåenhetssynkning användes. Statiska källkodskontroller ingår i antalet. Tidigare deluppdrag har dessutom rapporterade isolerade DOM-tester och appägarens manuella godkännanden; dessa har inte alla körts om i 2K. Ingen verklig användardata användes eller ändrades.

| Kontrollområde | Resultat i 2K |
| --- | --- |
| Personlig städvecka, fria rumsval, vila, datumbyte | Godkända logiktester. |
| Lokalt sparande/ångring, gammal råversion, felaktiga data och lagringsfel vid städskrivning | Godkända isolerade tester; befintlig historik och okända fält bevarades. |
| Intervall, senaste datum, rätt identitet och grupper | Godkända tester inkl. skottår, månadsslut, årsgräns och kalenderveckor; dagens gjorda uppgifter och ångring, tom väntelista. |
| Reflektion, gamla/nya svar, historik och avslutning | Godkänd lagrings- och renderingslogik; äldre reflektionsdatum läses. Fynd om övrig historik nedan. |
| Navigering och planerat rum på startsidan | Godkänd källkod och delad planeringslogik. Appägaren rapporterar 2J manuellt godkänt. |
| Mobilanpassning och tillgänglighet | Responsiv CSS, inbyggda kontroller, etiketter, fokusåterställning och vissa live-regioner kontrollerade i kod. Ingen verklig layout-, tangentbords- eller skärmläsarverifiering i 2K. |
| Synkning | Isolerade merge-, push/pull-besluts- och recoverybackup-test godkända för avsedda fall. Tre fel-/utloggningsfall reproducerade; se nedan. |
| Gamla moduler | Laddningslista, utvalda modulreferenser och tidigare UI-mål granskade. Ingen fil avvecklad. |

### Bekräftade fynd och risker

Följande är befintliga brister/risker, inte ändringar i 2K. Godkänn separata avgränsade uppdrag före rättning.

1. **Hög prioritet – utloggning när synkning redan pågår.** `push()` kan returnera undefined när syncing är sant. `signOut()` stoppar bara vissa uttryckliga resultat och kan fortsätta till `clearAppData()`. Isolerat test med osynkad syntetisk lokal data och pågående synkning bekräftade att den lokala nyckeln försvann. Det är inte verifierat att en verklig användare har förlorat data.
2. **Hög prioritet – utloggning vid legacy recovery.** `push()` kan returnera legacy-recovery. Den statusen fångas inte av `signOut()`. Simulerat äldre konfliktfall bekräftade att lokal data rensades utan skapad recoverybackup eller ett bekräftat val av version. Vanlig konflikt blockerade däremot utloggning i test.
3. **Hög prioritet – delvis misslyckad tillämpning av molnsnapshot.** `applySnapshot()` tar först bort befintliga appnycklar och skriver därefter nya värden. Vid simulerat kvotfel under skrivning försvann lokal städnyckel och sluthändelsen uteblev. Molnkopian behöver inte ha förlorats; den lokala kopian riskerar att bli ofullständig. Återställbar, verifierad applicering kräver separat granskning.
4. **Historikvisning.** Aktiva historikmodulen begränsar genomföranden per rum, egna dagsuppgifter, osäkra registreringar och äldre fritext till 14 datum per grupp. Test med 20 sparade datum visade 14, utan radering. Reflektioner har inte denna gräns. Äldre fullständiga historikposter behöver kunna nås.
5. **Historiska korrigeringar.** Aktiva historikvyn redigerar äldre/nya reflektioner, men saknar korrigering/ångring av tidigare dagars städkryss och borttagning av äldre fritextregistreringar. Detta behöver stämmas av mot regeln om att egna registreringar ska kunna tas bort. Dagens kryss och dagsuppgifter kan fortfarande ändras.
6. **Kompatibilitetsmodul.** `cleaning-flex-log.js` laddas och startar en MutationObserver. Dess UI söker #cleaning, #cleanToday, #cleanSchedule och #cleanReflectionHistory, vilka saknas i index och den aktiva städmodulen. Utvalda andra relevanta moduler visade inga nya mål. Detta tyder på inaktiv äldre UI-logik och onödigt observerarbete. Full beroendekontroll innan avladdning; data i activityLog ska alltid bevaras.
7. **Mobil/CSS.** Global regel för input, textarea och select anger width:100% och padding; mobilregeln anger min-height:48px även för input. Kryssrutor har inte en särskild regel i den granskade styles.css. Det kan ge stora kryssrutor eller trång text i flexrader. Detta är ett bekräftat källkodsfynd, inte ett uppmätt layoutfel.

Dessutom finns följande kända begränsningar: osparad fritext kan behöva göras om vid datum- eller molnuppdatering; lagringen är inte atomärt låst mellan flikar; samtidiga ändringar i samma städnyckel är avsiktligt konfliktfall i nuvarande merge. Vid aktiv synkning eller konflikt bör användaren tills vidare inte logga ut eller tvinga fram ersättning av en version. Ingen test av dessa fel ska göras med skarpa registreringar.

### Äldre moduler och ägarskap

- `cleaning-monthly.js` och `cleaning-room-data.js` finns i repot men laddas inte i index.html. Den gamla rumdatamodulen har egen läsning/skrivning av städnyckeln och ska inte återaktiveras utan säker migreringsgranskning. Äldre månadsmodulen har en parallell historiktolkning. Bevara tills beroenden och eventuellt historiskt behov är kontrollerade.
- `cleaning-flex-log.js` är fortfarande laddad enligt ovan. Aktiv historik ligger i `cleaning-reflection-history-edit.js`; dag/vecka i `my-day-summary.js`; månadsöversikten i `my-month.js`. Undvik dubbla skrivare och parallell historiklogik.
- `inner-compass.js` lägger fortfarande in ett extra huvudkort vid initiering. `calm-navigation.js` flyttar/tar bort det genom en observer och den avsedda startsidan har fyra huvudkort. Detta är ett redan befintligt modulägarproblem, inte en ny femte fyrkant från 2J. Separat upprensning, inte ändring av kompassen i 2K.
- `free-plus-preview.js` saknas i granskad kodträdslista; direktladdning i index är den faktiska startordningen. Gamla kommentarer och historiska dokument ska inte tas som källa för aktiva moduler.

### Återstående manuella tester

Genomför med ett särskilt testkonto och påhittade uppgifter, inte genom att riskera appägarens befintliga historik. Säkerhetsbristerna 1–3 ska åtgärdas eller hanteras efter granskarens uttryckliga beslut före destruktiva eller felprovocerande synktester.

- Kontrollera den publicerade appens fyra huvudfyrkanter, startsidans planerade rum, alla fyra hemvägar, vilodag, flera rum och ändrat schema efter omladdning.
- Kontrollera kryss/ångring och fokus vid flytt mellan intervallgrupper, egna uppgifter, historik med äldre data, nya/gamla reflektionssvar och automatisk fritextsparning. Kontrollera avslutning både med och utan städning, valfri återhämtning och direktvägen från Mitt hem.
- Kontrollera vid 320–430 px och större mobil-/datorskärmar, zoom och stor text: inga avklippta rumsnamn, horisontell skroll eller oläsliga texter; tydliga tryckytor, kryssrutor, synligt tangentbordsfokus, logisk tabbordning och begriplig skärmläsaruppläsning av kontroller, grupper och status.
- Verklig synkning: samma testkonto på mobil och dator. Spara en ändring på A, bekräfta synk, hämta på B och jämför; upprepa B → A för kryss/ångring, egna uppgifter, schema, intervall, reflektion och historik. Kontrollera att sparade veckor/månader bevaras. Testa offline/återanslutning och olika samtidiga ändringar först med kontrollerade säkerhetskopior och efter beslut om fynd 1–3. Bekräfta att konflikt pausar utan överskrivning, att återställning kan verifieras och att konton hålls isär. Kontrollera faktisk RLS i testmiljön.
- Kontrollera direkt i Stripe-kassan att 79 kr fortfarande är aktuellt, utan köp. Separat blogglänk ska fungera.
- Utgå från att simulerad synkning **inte** ersätter verklig synkning mellan två enheter. Slutligt tekniskt godkännande återstår hos granskaren; rekommendationen är att hantera dataskyddsfynden innan en bredare lansering.

## Kommande utvecklingsområden – beslutade planeringsprinciper, ej implementerade

### Min resa

Frivilligt motivationssystem för hela appen i både GRATIS och PLUS. Det ska vara ett erbjudande, inte en skyldighet eller bedömning av användarens värde.

Planerade regler enligt appägaren:
- En aktiv dag innebär användning av någon av appens funktioner; även återhämtning räknas. En aktiv dag ger ett Malixcent.
- Läsning av dagens blogginlägg på Malix.se kan ge ett extra Malixcent.
- Första dagen uppmärksammas med en liten animation.
- Brons efter sju dagar, silver efter 30 dagar och guld efter 90 dagar.
- Diamant och tredje pallsteget efter sex månader, andra pallsteget efter nio månader, första pallsteget och en pokal efter ett år.
- Permanent personligt prisskåp.
- Tre fria återställningsliv varje kalendermånad. Ytterligare återställningar kostar sju Malixcent.
- Oanvända liv och Malixcent nollställs vid månadsskiftet. Pågående streak och intjänade medaljer bevaras över månadsskiftet.
- Malixcent har inget verkligt pengavärde.
- Hela motivationssystemet ska kunna stängas av. Inga stressande påminnelser, köpta liv eller tävlingar mot andra.

Detta är en framtidsplan, inte befintlig funktion eller beslutad teknisk lösning. Detaljer om vad som räknas som aktiv dag/bloggläsning, datumzoner, offlineanvändning, dubbletter, återställning, integritet och synkning ska granskas separat. Granska även upplevelsen av förlorade dagar, månadsskifte, animationer (inklusive minskad rörelse), och avstängning. Systemet måste respektera appens grundprincip om frivillighet och inte göra återhämtning, reflektion, grundfunktioner eller tillgång till egna data beroende av belöningar. Ingen implementation, spårning eller ny lagring i 2K.

### GRATIS och PLUS

Planeringsprinciper för framtida betalmodell:
- Hela appen är tänkt att vara kostnadsfri under de första 14 dagarna.
- Inga kortuppgifter eller automatiska betalningar under provperioden.
- En fungerande gratisversion efter provperioden.
- PLUS ska väcka nyfikenhet genom funktionernas faktiska nytta, inte genom upprepade säljtexter eller påhittade tillgängliga funktioner.
- Tidigare registreringar och personliga inställningar ska bevaras.
- Glöm inte dig själv och det framtida frivilliga Min resa ska finnas i både GRATIS och PLUS.
- Slutlig funktionsuppdelning beslutas när hela appen är granskad.

Regler för provperiod, behörigheter, betalning, övergång till GRATIS och långsiktig tillgång till egna data kräver separat beslut och granskning. Befintliga funktioner och rättigheter är oförändrade; detta dokument innebär inte att en ny 14-dagarsperiod, ny prisplan, betalspärr eller automatisk betalning redan finns.

**2K avgränsning:** endast APP-STRUCTURE.md uppdateras. Ingen förändring av programkod, synkmotor, databas, betalmodell, modulernas laddning eller versionsparametrar. Invändningar och kvarstående manuella tester lämnas till granskaren före nästa utvecklingsområde.

## Compassion – kärnprincip

Compassiondelen ska inte främst lära användaren färgerna eller försöka flytta användaren från 🔴 till 🟢. Färgerna är en karta som hjälper användaren att stanna upp och undersöka sin egen erfarenhet.

Den grundläggande processen är:

**Jag märker → jag undersöker → jag förstår mer → jag kan välja hur jag vill agera.**

Reflektionen ska hjälpa användaren att:

1. uppmärksamma vad som hände och vad som blev framträdande,
2. lägga märke till kropp, tankar, känslor och impulser,
3. undersöka behov,
4. möta sig själv med mer förståelse,
5. stanna kvar lite längre och själv undersöka om det finns något mer bakom reaktionen – till exempel en känsla, tanke, rädsla, besvikelse, osäkerhet, skam, ett behov eller något helt annat,
6. se om den ökade förståelsen gör reaktionen mer begriplig,
7. välja ett vänligt och hjälpsamt nästa steg.

Appen ska aldrig tala om för användaren vad som "egentligen" finns bakom en reaktion. Den får ställa öppna frågor och erbjuda exempel som möjligheter, men användaren äger tolkningen. Det ska alltid vara okej att inte veta.

Alla tre systemen används med samma nyfikna syfte:

- 🔴 kan hjälpa användaren undersöka vad hen reagerar på eller försöker skydda sig från.
- 🔵 kan hjälpa användaren undersöka vad som väcker driv och nyfikenhet, och när driv eventuellt börjar bli press.
- 🟢 kan hjälpa användaren undersöka vad som skapar trygghet, lugn och återhämtning.

Historik och Dagens kompass får försiktigt föreslå möjliga återkommande samband, men ska inte fastslå mönster eller förklara vem användaren är. Ett föreslaget samband ska lämnas tillbaka till användaren med en fråga som **"Känner du igen det?"**

Den viktigaste principen är:

**Appen ska inte kategorisera mig. Den ska hjälpa mig att upptäcka och förstå mig själv.**

Kontrollfrågan för nya funktioner i compassiondelen är:

**Hjälper detta användaren att förstå sig själv bättre?**

Om svaret är nej ska funktionen inte automatiskt läggas i compassiondelen.

## Upprensning genomförd

- Äldre bootstrap via `free-plus-preview.js` har ersatts av direktladdning i `index.html`; den gamla filen finns inte längre i den granskade kodversionen.
- `smart-kitchen.js` är ensam ägare av PLUS-lager, varumatchning och lagerminskning.
- `meal-stock-bridge.js` använder kökets publika API i stället för att definiera en parallell lagerfunktion.
- Den dubbla `meal-kitchen-sync.js` är borttagen.
- `finder-v2.js` är ensam ägare av **Vad ska jag äta?** och innehåller inte receptdata.
- Den tillfälliga dubbleringen `food-finder.js` är borttagen.
- Korvrecept ligger i `recipes-malix.js`, inte i finder- eller loggningsmoduler.
- `index.html` laddar inte längre gamla borttagna `v2-dashboard.js`, `calendar-v2.js`, `recipe-navigation.js` eller `low-energy-v2.js` och de direktladdade matmodulerna har ett gemensamt versionsnummer för cachekontroll.
- Gratis handlingslista och PLUS-lista har separata vyer och id:n: `freeShoppingList` respektive `plusShoppingList`.
- PLUS-köket lägger inte längre till ett eget kort på startsidan.
- `fridge-check-routine.js` är kopplad till PLUS-köket i stället för att lyssna globalt på all navigation.
- `meal-stock-bridge.js` skriver inte över `window.prompt` globalt.
- De gamla och oanvända filerna `oil-stock-fix.js`, `bread-unit-fix.js`, `natural-food-units.js`, `cook-from-kitchen.js`, `delete-meals.js`, `evening-same-as-breakfast.js`, `meal-dedupe.js` och `meal-shortcuts.js` är borttagna.
- De små receptfilerna `taco-recipe.js`, `tomato-sauce-addon.js`, `chalaw-rice-addon.js`, `popup-bread-recipe.js`, `pasta-and-leftovers-recipes.js` och `pancake-oven-omelette-recipes.js` är samlade i `recipes-malix.js` och därefter borttagna.
- `my-day-summary.js` översätter nu interna id:n för dagens egna städuppgifter till den text användaren faktiskt skrev.
- `index.html` laddar de aktiva modulerna direkt. Kontrollera laddningsordning och faktiska versionsparametrar där, inte i äldre bootstrapkommentarer.
- Den dubbla bottennavigationen `tab-navigation.js`, `dashboard-cleanup.js`, `evening-reflection.js` och den gamla `my-time.js`-platshållaren är sedan tidigare borttagna.

## Nästa möjliga städpass

Nästa större upprensning bör göras separat efter fortsatt användning. Äldre receptsamlingar och modulberoenden behöver inventeras före eventuell konsolidering. Slutgranskningen av Mitt hem nedan identifierar särskilda kandidater för avveckling; ta inte bort dem utan godkännande och kontroll av äldre data.

## Kompletterande kontoskydd 2K.1a (utvecklingsbranch, ej publicerat)

- `en-sak-i-taget-mat-reflections` är en äldre lokal nyckel utan verifierbart kontoägarskap. Den ligger utanför synkprefixet. Innehållet bevaras exakt på ursprunglig nyckel: ingen automatisk läsning i aktiva reflektioner, migration, tilldelning, synkning, radering eller överskrivning. I aktuell körning av molnmodulen maskeras läsning via Storage.getItem och skrivning/borttagning via Storage.setItem/removeItem blockeras för just denna nyckel. Detta är logisk isolering, inte kryptering eller skydd mot gamla öppna versioner, webbläsarens utvecklarverktyg eller annan kod med direkt åtkomst till samma origin.
- `app.js` lämnar nya uttryckligen inskickade matreflektioner till `window.malixSaveFoodReflection` i `my-day-summary.js`. De tre fälten good, different och keep sparas för lokalt kalenderdatum i befintliga `malix-my-day-v1`; övriga fält för dagen bevaras. Dagens lås och aktuellt konto kontrolleras. Felaktigt formaterade rådata skrivs inte över. Ingen ny synknyckel eller automatisk migrering av den ägarlösa nyckeln skapas.
- `my-day-summary.js` får inte läsa eller migrera äldre matreflektioner. Den befintliga migreringen av tidsreflektioner från `malix-my-time-v1` till `malix-my-day-v1` körs endast för verifierad kontoägare, efter första synkbeslutet och när ingen synkning, återställning, utloggning eller olöst konflikt pågår. Befintliga dagsreflektioner ersätts inte. Reflektionsvyer och veckosnapshotbyggaren väntar på verifierat konto.
- `cloud-sync.js` tillhandahåller `window.malixAccountDataReady(automatic)` och signalen `malix-account-data-ready`. Automatiska skrivningar väntar till en säker tidpunkt. Signalen skickas efter verifierad inloggning och när ny lokal kopia eller avslutad konflikt kräver uppdatering, inte vid varje vanlig push. Huvudvyn är dold och inert från HTML-start tills verifierad inloggning; utebliven molnklient ger inte automatisk åtkomst till tidigare konto. Verifierad lokal kopia kan fortfarande användas vid nätverksfel enligt 2K.1.
- `kitchen-item-cleanup.js` väntar också på detta konto-/synkskydd, kontrollerar råversion före automatisk skrivning och återställer sin interna busy-flagga vid fel. Den kör sin befintliga normalisering när en säker lokal kopia blir tillgänglig; inga nya köksfunktioner.
- Befintliga sammanslagningsregler, databasbehörigheter, gamla lagringsnycklar och städlogik är oförändrade. Äldre matreflektioner som redan före denna ändring eventuellt har kopierats till ett synkat dagskonto kan inte särskiljas säkert i efterhand; ingen automatisk rensning eller omfördelning görs. En eventuell återställningsprocess för ägarlös historik måste granskas separat. Stäng gamla appflikar före en framtida godkänd uppgradering. Den nya versionen har inte publicerats.

### Verifiering av kompletteringen

Den tidigare testsvitens 74 testfall behålls och körs tillsammans med 30 nya fall i `tests/cloud-sync-2k1.cjs`: 104 av 104 passerade mot den slutliga utvecklingskandidaten i isolerad miljö. Testerna använder faktisk synk-/kontologik, dagsreflektionsmodulen, den verkliga submit-hanteraren för det gamla formuläret och köksrensningens startlogik, med syntetisk lagring, tid, DOM och Supabase-svar. Två syntetiska konton testas genom sparning, utloggning, inloggning och återgång till första kontot. Den äldre rånyckeln förblir identisk; endast nya uttryckligen inskickade svar tillhör respektive verifierat konto. Testerna omfattar också utebliven molnklient, konflikt, datumlås, kvotfel och felaktigt formaterade dagsreflektioner. Inga verkliga data eller databaser används. Kör med `node tests/cloud-sync-2k1.cjs`.

Kvar före godkännande: oberoende kodgranskning, verklig webbläsaruppstart (inklusive samtliga laddade moduler, cache och tillgänglighet), samt synkning på två enheter och kontobyte med två särskilda testkonton. Den tidigare rånyckeln bevaras även vid avsiktlig radering av synkade kontouppgifter eftersom ägarskapet är okänt. Äldre data som redan kan ha migrerats fel kan inte identifieras säkert automatiskt. Skyddet är appens logiska kontogräns, inte ett kryptografiskt fleranvändarskydd för hela webbläsarens lagring. Denna kandidat ligger endast på security-2k1.
