# Mat & mitt kök – inledande kodinventering (3A–3I föreslagna)
Datum 2026-12-11. Bas e80b7bd389cf1b7ebc73d830c3891053db79c19b, slutgodkänd Mitt hem. Endast dokumentation; ingen funktion ändrad. Källkodsinventering, inte praktiska funktionstester.

## Befintliga ägare och funktioner
- index.html: laddningsordning och grundvyer. recipe-catalog.js laddar även recipe-wikibooks-pilot.js, recipe-wikibooks-batch2.js och recipe-breakfast-expansion.js dynamiskt. Denna importkedja verifierades vid 2L.5.
- recipe-schema.js, ingredient-catalog.js, recipe-legacy-adapter.js, recipe-canonical-catalog.js och user-recipes.js: befintlig receptstruktur, ingrediensidentiteter och egna recept. Bevara. recipe-canonical-ingredient-resolution.js / missing-analysis / missing-presentation / missing-plus-action: befintlig analys och listkoppling. Ingen parallell implementation.
- calm-navigation.js: foodHub, foodToday, foodHelpHub, foodPlanRecipeHub, kitchenHub och fri handlingslista (malix-shopping-list-v1). Separat PLUS-lista är avsiktlig enligt APP-STRUCTURE.md. Ingen ändring av betalmodell.
- finder-v2.js: stegvis stöd för matval. smart-week-plan.js: fast sjudagars exempelmeny som ersätter index.html:s veckomeny; ingen sparad personlig plan i denna modul. Kräver ägarbeslut före ändring.
- smart-kitchen.js: malix-smart-kitchen-v1, lager, PLUS-lista, matchning, enhetsomvandling och lager-API. meal-stock-bridge.js: loggning av lagat recept och lagerkoppling. kitchen-item-cleanup.js: befintlig skyddad normalisering. fridge-check-routine.js: stöd för inventering.
- app.js, diary.js, meal-log-polish.js, food-history.js, food-day-lock.js: måltidsregistrering, redigering, historik och låsning. my-day-summary.js äger dagsreflektion. Nutrition- och preferensmoduler finns, inga nya näringsmål föreslås.
- cloud-sync.js: befintlig kontoägarskapsgräns och synkning, villkorliga uppdateringar och konflikthantering. Lokal modulvalidering och fler-nyckelskrivningar måste granskas separat. Ingen ändring av synkmotor i inventeringen.
- Äldre överlapp: app.js lagerfunktioner kontra smart-kitchen; två fasta veckomenyer; flera måltidsregistreringsvägar; diary.js läser malix-day-finalized-DATUM medan food-day-lock.js använder malix-food-day-locks-v1. Verifiera aktiva flöden och äldre data innan avveckling. Icke direktladdade filer är inte automatiskt oanvända. APP-STRUCTURE.md:s äldre receptfilreferenser behöver jämföras med aktuell repo/laddningskedja.

## Konkreta kodfynd
F1 Hög: app.js rad 66 skriver malix-meals med slice(0,100), meal-stock-bridge.js rad 171 med slice(0,500); äldre historik kan försvinna vid ny registrering. Cooked history kapas till 100 (app.js rad 23 och bridge rad 159). Testa alla faktiska skrivvägar innan ändring.
F2 Hög: smart-kitchen.js rader 3–4 returnerar tomt lager/lista vid läsfel, reducerar objekt till stock/shopping och skriver direkt utan exakt läsversion. Risk för förlust av okända fält och överskrivning. calm-navigation.js rader 9–10 och user-recipes.js rader 5–6 har också fallback/direktsparande; kartlägg samtliga ägare. Befintligt globalt kontoägarskapsskydd ska bevaras; ingen konstaterad produktionsincident.
F3 Hög: smart-kitchen.js rad 91 ersätter befintlig mängd med ny när combineAmounts inte kan förena grupper. Separera eller låt användaren välja; inga gissningar om omvandling.
F4 Hög: meal-log-polish.js rad 172 anropar commitKitchenDraft före måltidsformulärets ordinarie sparning i app.js. Kontrollera delvis lyckad skrivning, avbrott, dubbla klick och efterföljande redigering med syntetiska data.
F5 Hög: smart-kitchen.js rad 98 interpolerar lagrade item/place/amount direkt i innerHTML; app.js rad 67 interpolerar meal/food/portion; diary.js rad 30 interpolerar valda mängder. Granska samtliga dynamiska textytor och rendera som text. Testa utan verkliga användaruppgifter.
F6: smart-week-plan.js rader 2–10, 20–28 fast meny, ingen personlig lagring. Inte ett fel om funktionen avses som exempel. Beslut hos appägaren.
F7: flera lagrings- och renderingsvägar, äldre lager och dagslås. Kartlägg vilka som faktiskt är aktiva, och om måltidsdatum och låsning är konsekventa. Inga borttagningar utan verifiering.
F8: tillgänglighet: globala formulärregler, täta val, dialoger och många steg behöver riktade tester vid 320/390 px och textförstoring; ingen fysisk mobil/skärmläsare verifierad. Kontrollera hela matflödet, inte bara enstaka element.

## Föreslagen arbetsordning (granskarens godkännande krävs)
3A säker lagring, fritext och historikbevarande; 3B ingredienser/mängder/enheter; 3C lager; 3D recept–lager–inköp och samordnad sparning; 3E receptbank/matstöd; 3F veckomat (ägaren beslutar innehåll); 3G måltidshistorik/reflektioner; 3H tillgänglighet/förenkling; 3I samlad integration. Mat ska inte moraliseras, inga prestationsmått eller nya näringsmål. Avlasta minnet utan dokumentationskrav.

## Begränsningar och publiceringsspärr
Inventeringen bygger på faktisk källkod i utvalda huvudmoduler, inte uttömmande dynamisk testning eller komplett säkerhetsrevision. 2L.5 visar uppstart/receptimport men inte hela matfunktionaliteten. Inga produktionsdata lästa, ingen ny kostnad, ingen publicering. Mitt hem-branchen lämnas på godkänd SHA. Oberoende verifierad produktionsbackup saknas; 2K-undantaget gäller inte. Nästa steg först efter granskarens beslut.

## Utökad ägarbeställning – hela kretsloppet

Mål: inventera huvudsakligen en gång; inköp, matlagning och måltider håller förrådet aktuellt. Råvara, tillagad mat och rest måste kunna särskiljas. Förbrukad rest försvinner utan inköpspost; inga dubbla råvaruavdrag. Inga gissade mängder eller obligatorisk dubbelregistrering. Bevara gratis/PLUS-gränser tills separat ägarbeslut.

Källkodsfynd F9: smart-kitchen.js finalizeEmptyStock lägger alla tömda lagerposter på PLUS-listan utan restundantag. F10: meal-log-polish.js commitKitchenDraft drar lager före ordinarie måltidssparning, inklusive vid redigering; diary.js justerar dessutom lager efter sparning med separata vägar. diary.js använder lagringsindex för edit/delete, och delete återställer inte lager. Reproduktion av dubbla avdrag och felaktig indexidentitet återstår. F11: faktisk aktiv diary.js skrivväg kapar måltider till 500; app.js fallback 100. F12: PLUS inköpsknapp frågar mängd och plats; gratislistans kryss uppdaterar inte lager. F13: smart-kitchen.js har ingen uttrycklig flyttknapp i lagerraden; receptscore räknar namnmatchningar, inte säker tillgänglig mängd. F14: meal-stock-bridge.js registrerar lagat recept som måltid och drar receptets ingredienser, utan verifierad batchmodell för faktiskt tillagad mängd, uppätna portioner och rester.

Minsta antal interaktioner enligt kod, exklusive navigation: inventering: öppna formulär, vara, plats, mängd, spara (5); PLUS-inköp: handlat, mängd, plats (3); gratisinköp: kryss (1), därefter separat lagerinmatning om så önskas; logga identifierad rest: måltidstyp, söktext, välj lagerpost, mängd, spara (5); flytt saknar direkt väg; redigering kräver val/sparning och kan ge ytterligare lagerdialoger. Faktiska klick och avbrott måste mätas i webbläsartester.

3A: bevara måltidshistorik, validera läsning/sparning, skydda fritext och konto; prioritera även säkra samordnade skrivningar före automatisering. 3B: identitet, enheter och råvara/tillagad/rest; 3C: engångsinventering, påfyllning, flytt; 3D: hela matlagningskretsloppet med faktisk mängd, restförbrukning, exakt en avdragshändelse, slutregler, rättelser och inköpskoppling; 3E–3I enligt tidigare ordning, med mätning av vardagssteg och slutlig end-to-end-verifiering. Ingen ny betalmodell. Baseline audit körs före beteendeförändring; kvarstående flöden behöver kompletterande tester. Ingen publicering.

## 3A.1 – Baseline and corrective changes

Reviewer verified run 48838963200 job 150173341713: compatible stock addition and PLUS purchase worked; unknown root fields lost; free list did not replenish; selected leftover stayed at two portions; 521 expected meals became 500 (21 older rows lost); timeout on exhaustion. Remaining baseline cases unverified. Local DB stopped. Rest consumption and coordinated stock writes remain separate work. Removed identified destructive meal/cooked-history caps in app.js, diary.js and meal-stock-bridge.js. Escaped identified stored text surfaces in app.js, diary.js and smart-kitchen.js; preserve kitchen root fields. Diary edit/delete checks account and raw snapshot. This does not yet resolve every stale-control or multi-key transaction risk, corrupt kitchen storage, or all possible text sinks. Targeted integration test food-safety-3a1.cjs created; results must be verified before approval. Remaining lifecycle cases should run independently rather than rely on successful rest exhaustion. No publication.

## 3A.1 – Slutgodkänt

Reviewer approval received for f00fa9af70b8beec87cd709328152086e49d0eff, run 48840813401 job 150179949130: all six groups passed, including full preservation of 520 meals and 120 cooked records. Remaining stale controls, invalid storage and day locks assigned to 3A.2; coordinated meal/stock transactions and leftovers assigned to 3A.3. No publication. No prior tests rerun without specific reason.

## Gemensam målbild – 3A–3I

Se [FOOD-KITCHEN-DESIGN.md](FOOD-KITCHEN-DESIGN.md), appägarens och granskarens designkrav 2026-12-11. Säkerhetsarbete 3A.2 och 3A.3 fortsätter enligt plan. Ingen omfattande gränssnittsändring före separat designgranskning. Målbilden ersätter inte tidigare godkännanden, testkrav eller publiceringsspärr.

## 3A.2 – Slutgodkänt

Reviewer approval received for 2f243958c8596a5d02788378f30a311d34de9d2b, run 48850866367 job 150215599212, eight PASS groups. Earlier 3A.2 run 48847505172 passed 31 checks; 3A.2a run 48848774673 passed free list, PLUS purchase/addition and quota UI before recipe visibility failure; 3A.2b run 48850109999 passed individual stock metadata and visible/stale recipe editor before wrong lock view timeout. 3A.2c passed remaining shared lock, actual reflection save, time lock, quota, stale controls, strict-ready cleanup, real account switch and controlled owner transition. Local databases stopped. No publication; independent production backup remains required. 3A.3 authorized for coordinated meal/cooked/stock persistence and leftovers.

## 3A.3 – Godkänd utvecklingsetapp

Reviewer approval: d83dc4dee8d532a40845ee077c1aac81ba67ae19, run 48861932225. Rest lifecycle run 48857144629, remaining safety run 48860196373, ordinary adjustments run 48861183844. Approved for tested scenarios only. Same-origin stale draft remained while account readiness temporarily blocked saving; test after readiness returns, truly overlapping writes and actual interrupted writes remain release-gate requirements. Simulated journal recovery is not a real crash test. Independent production backup remains required. 3B authorized; no publication.

## 3D – kvarstående receptmatchning (granskarens uppdrag)

Receptförslagens äldre `recipeScore`/`matches` i smart-kitchen.js och övriga förslagsvyer ska granskas och ersättas med typ-, identitets- och mängdmedveten matchning inom 3D. Namnlikhet eller en restpost får inte räknas som tillgänglig råvara. Hantera osäkra mängder och flera förvaringsplatser utan gissningar. Detta är inte godkänt inom 3B. Faktisk 3B-körning 48941774174 på 2f524f7a8181c6d1ed58db0f30fce3eac6fc185a: fem praktiska testgrupper passerade; tillägg av synlig varutyp testas separat.

## 3B – Godkänd utvecklingsetapp

Granskaren godkände fe1635b35414a660568ef0705e6481a468b5a3d6 efter körningarna 48941774174 och 48942164293 (fem grundgrupper och fyra kompletterande kontroller). Receptförslag i Rädda maten/Vad finns hemma kvarstår i 3D. 3A:s publiceringsvillkor och krav på oberoende produktionsbackup kvarstår. 3C avser förråd, påfyllning, förflyttning och medveten korrigering. GRATIS-listan är fortsatt separat från PLUS-lagret; avprickning ensam är inte ett bekräftat lagerinköp.

## 3C – Godkänd utvecklingsetapp

Granskaren godkände b9755b1ed9117c12626895d52d90abe21a3070f1 efter körningarna 48943443797 och 48944725072. Fem grundgrupper och tre kompletterande formulärgrupper godkända. 3D påbörjas på food-kitchen-review. Inga publiceringsbeslut. Tidigare säkerhetskontroller och oberoende produktionsbackup kvarstår.

## 3D – Godkänd utvecklingsetapp

Granskaren godkände 756f0811d0f718af87c94e296e03850ad198124c efter körningarna 49073703130, 49084822505 och 49086114383. Godkännandet gäller verifierade funktioner, inte allergisäkerhet eller publicering. Tidigare publiceringskontroller och oberoende produktionsbackup kvarstår. 3E påbörjas på food-kitchen-review med receptkvalitet och frivillig matinspiration utan kalorimål, viktmål eller matbetyg. Ingen betald AI.

## 3E – Godkänd utvecklingsetapp
Granskaren godkände ad78a635f76e560eaa13561c547a660a087d4819 efter körningarna 49135169097, 49135912734, 49138171447 och 49138751567. Strukturkontroll: 173 recept, 151 med kvarstående brister, 22 utan flaggade brister, 44 förändrade, 134 ursprungsversioner (129 med brister), 0 angiven aktiv tid. Övriga 39 granskades i tillgänglig version. Ingen individuell provlagning eller allergigaranti. 3F påbörjas: frivillig personlig planering, skild från historik och lager; endast bekräftade inköp. Ingen publicering; tidigare säkerhets- och backupkrav kvarstår.

## 3F – Godkänd utvecklingsetapp
Granskaren godkände d3e39018ee4c89415dff1b856d6bb421754cb545 efter körningarna 49140535825, 49142656925 (två grupper) och 49143206819. Verifierat i testade format: 775 ml mjölk och 150 ml laktosfri mjölk, planering utan lager- eller historikpåverkan, kontoskydd. Inte alla tänkbara motstridiga receptuppgifter. 3G påbörjas: historik och frivillig reflektion. Samlad regressionstestning och säkerhetskopieringskrav kvarstår; ingen publicering.

## 3G – Godkänd utvecklingsetapp
Granskaren godkände 3e28480cadc78be43f80e143b3dc9b4d55fecf93 efter körning 49151947744 (tre grupper) och 49217353056 (historik och rättelse). Min matstund, äldre data, osparad text, kontoskydd, lås och historiska rättelser verifierade i testade scenarier. 3H påbörjas enligt FOOD-KITCHEN-DESIGN.md: fyra bildingångar, mindre genvägar, mobil och tillgänglighet. Samlad regressionstestning och säkerhetskopieringskrav kvarstår. Ingen publicering.

## 3H.1 – Slutgodkänd utvecklingsetapp
Granskaren godkände de testade funktionerna på food-kitchen-review i 1becb4fdc035ea5db91642a186b32f864ba84d27. Chromium och lokal Supabase, 5 av 5 grupper godkända i [körning 49227605128](https://github.com/malixse-commits/malix-app/actions/runs/49227605128/job/151443619323). [Bildpaket 16723297528](https://github.com/malixse-commits/malix-app/actions/runs/49227605128/artifacts/16723297528). Övergripande visuell granskning, samlad regressionstestning och oberoende verifierad säkerhetskopia återstår före publicering.

## 3H.2 – Under utveckling
Inspirera mig visar högst tre förslag i taget. calm-navigation.js äger ingångarna, finder-v2.js väljer förslag från befintlig receptbank. Råvarusökning är fri. Förslag från sparat förråd kräver PLUS. Ingen måltidsregistrering krävs.

## 3H.2 – Godkänd utvecklingsetapp
Granskaren godkände 286fb8ee869d680d370ff6ba47b52432b7756c1e för fortsatt utveckling efter åtta PASS-kontroller i [körning 49256464792](https://github.com/malixse-commits/malix-app/actions/runs/49256464792/job/151539283583) och visuell granskning av [bildpaket 16736141971](https://github.com/malixse-commits/malix-app/actions/runs/49256464792/artifacts/16736141971). Receptkort, förrådsmatchning, PLUS/FREE, 320 px och förstorad text godkända i testade flöden. Inför slutgranskning 3H: sidhuvudet täcker delvis rubriken i narrow-stock-improved.png; kontrollera återgång från receptdetalj, tangentbordsfokus och tillgänglighet. Fysisk mobil och faktisk skärmläsare ej verifierade. Samlad regression och oberoende produktionsbackup kvarstår; ingen publicering.

## 3H.3 – Under utveckling
Mitt kök och Jag ska handla: tydligare platsgrupper, färdiglagat och rester, separata manuella och PLUS-listor. Samma lagringsnycklar, lagerberäkning och bekräftade skrivvägar. Smart-kitchen äger förråd och PLUS-lista; calm-navigation äger den manuella listan och navigeringen. Ingen ny betalmodell, ingen databasändring eller publicering.

### 3H.3 – Komplettering efter granskning
Granskaren godkände visuell inriktning och verifierade tolv PASS-kontroller för 0446e46af3358a7f31d56528255c345646244a1a i [körning 49259624008](https://github.com/malixse-commits/malix-app/actions/runs/49259624008/job/151550014019), [bildpaket 16735829702](https://github.com/malixse-commits/malix-app/actions/runs/49259624008/artifacts/16735829702). Slutgodkännande inväntas. Två riktade kompletteringar: behåll vald plats vid upprepade registreringar; ersätt separat förrådsrankning i PLUS-köket med direkt ingång till befintlig 3H.2-sida Det jag har hemma. Ingen ny lagringsnyckel eller skrivväg. 3H.4 påbörjas först efter godkännande. Tillgänglighetskontroller och produktionsbackup kvarstår.

Kompletteringens första körning [49261046094](https://github.com/malixse-commits/malix-app/actions/runs/49261046094/job/151554826549) för 453c3c5f6236f9693a950a9956e0cce3b5e731ec: 13 PASS, 1 utebliven PASS (fokus efter lagerregistrering). Gemensam inspirationssida godkänd i test, men hela körningen misslyckades. Namnfältet hämtas uttryckligen via namedItem('item') för att undvika kollision med HTMLFormControlsCollection.item-metoden. Samma fokuskrav kvarstår och sparbekräftelse kontrolleras. Ny isolerad körning krävs; slutgodkännande inväntas.

## 3H.3 – Slutgodkänd utvecklingsetapp
Granskaren godkände 1d0458c894207b80ef77da1e7af507d0b1578ef2; 14 PASS verifierade i [körning 49262082667](https://github.com/malixse-commits/malix-app/actions/runs/49262082667/job/151558335032), [bildpaket 16739096292](https://github.com/malixse-commits/malix-app/actions/runs/49262082667/artifacts/16739096292). Inte varje ny bild granskad. Ingen publicering.

## 3H.4 – Under utveckling
Kartläggning: index.html hade gamla näringskort och Vardagskunskap; calm-navigation hade separat ordmatchning/växtantal i Dagens översikt; nutrition-summary uppskattade energi och mikronäring från fritext, nutrition-details visade härledda källor; nutrition-plus visade dag-/måltidstotaler och frivilliga kopplingar; recipe-nutrition-v1 visade recept-/portionstotaler. app.js hade gammal näringsplatshållare. Ersätter personliga sammanställningar och recepttotaler i gränssnittet med neutralt minnesstöd och en gemensam fri kunskapsvy. Befintliga databasreferenser, beräknings-API:er och PLUS-kopplingar bevaras; ingen automatisk gramfråga. Kunskapen är inte härledd från användarens registreringar. Källor per ämne: Livsmedelsverkets näringsämnessidor (https://www.livsmedelsverket.se/livsmedel-och-innehall/naringsamne), avsvalning (https://www.livsmedelsverket.se/livsmedel-och-innehall/tillagning-forvaring-hallbarhet/avsvalning/). Egna korta texter, dekorativa lokala symboler; inga externa bildanrop. Praktiska kökstips och Malix egna matlagningstexter bevaras, variation utan räkning. Samlad regression, ytterligare tillgänglighetskontroller och oberoende produktionsbackup kvarstår. Ingen publicering.

### 3H.4 – Komplettering efter kod- och bildgranskning
Granskaren godkände visuell riktning och 16 PASS för 5b4dab54bd7179bf46a03e6df306d389afec23f4 ([körning 49263977988](https://github.com/malixse-commits/malix-app/actions/runs/49263977988/job/151564819322)). Alla direktladdade lokala JS-filer i index och de tre dynamiskt laddade receptfilerna (recipe-breakfast-expansion, recipe-wikibooks-batch2, recipe-wikibooks-pilot) genomsökta efter närings-/bedömningstermer och dynamisk skriptladdning. Näringsdatafilen är en referensdatabas; dess data bevaras. Kvarvarande gamla HTML-renderare i nutrition-plus och recipe-nutrition tas bort eller görs neutrala, beräknings-API:er bevaras för kompatibilitet. Vattenregistreringens förlorade monteringspunkt återställs som frivillig separat ingång utan mål; befintlig nyckel bevaras, läs-/skrivskydd och kontoklarhet kontrolleras. Kunskapslayout och kökstips oförändrade, C-vitamin och kalciumtext förtydligade efter källkontroll. Ämnessidor verifierade 2026-12-14 på Livsmedelsverket: C-vitamin (brosk/ben, järnupptag), D-vitamin (kalcium), B12 (nervsystem/blodbildning, berikning), folat (cellbildning), järn (syretransport), kalcium (ben/tänder och cellfunktion), protein (byggstenar), fibrer (tarmfunktion), kolhydrater (energi, stärkelse/socker), fett (energi, celler, fettlösliga vitaminer). Externa källor kan ändras över tid. Matglädje-/närvarotext är redaktionell, inte individbedömning. Nya praktiska tester med tomt konto och äldre syntetiska SLV-referenser, både FREE/PLUS, Dagens översikt, Min mat idag, historik, egna och Malix-recept, vattenregistrering och kontoavskiljning. Ny isolerad körning krävs. Ingen publicering; tillgänglighetsgranskning, 3I och produktionsbackup kvarstår.

### 3H.4 – Receptbank och dryck, fortsatt komplettering
Granskaren verifierade 17/18 PASS i [49277480581](https://github.com/malixse-commits/malix-app/actions/runs/49277480581/job/151611319843). knowledgeLegacy stannade vid öppning av sparat eget recept: knappen saknades i receptbanken. Kodfynd: listan byggdes innan kontodata var redo och saknade uppdatering vid kontodata/synk samt vid ingång via calm-navigation. Listan uppdateras nu via befintlig ägare user-recipes, med aktuellt lagringstoken och kontoavskiljning. PLUS-referenser får bara renderas för det öppnade egna receptet i rätt konto. Dryckens tidigare klickyta ersätts med riktig knapp, aria-expanded, fokus vid öppning/stängning och bevarad mängd vid skrivfel. Ny oberoende testgrupp: snabbregistrering, korrigering, egen mängd, tangentbord, molnsynk, omladdning, kontobyte och oförändrade övriga data. Tidigare 18 kontroller bevaras, inklusive tidigare sparat eget recept i FREE/PLUS. Ingen publicering; slutgodkännande inväntas.

### 3H.4 – Egen dryckesmängd, avgränsad rättelse
Granskaren verifierade 18/19 PASS i [49478274225](https://github.com/malixse-commits/malix-app/actions/runs/49478274225/job/152315134206) för e055a8bc0636360bcae6de164900105f8c7e83d8. Egna recept och tidigare näringskopplingar godkända i testade flöden. waterRegression stannade vid egen mängd (förväntat 780, faktiskt 450 i syntetisk testdata): min=1 och step=10 gjorde 330 ogiltigt. Ändrat till step=1, explicit kontroll av positiva säkra heltal, tillgängligt felmeddelande och fokus. Formuläret behåller inmatningen om skrivning misslyckas; återställs först vid lyckad sparning eller kontobyte. Testgruppen kompletterad med giltiga heltal, tomt/noll/negativt/decimal/osäkert heltal, injicerat skrivfel, oförändrad lagring och försök igen. Alla tidigare 19 testgrupper och avslutande synk-, omladdnings- och kontobyteskontroller bevarade. Ingen produktionsändring eller publicering. Ny slutlogg och granskarens godkännande krävs; 3H.5 har inte påbörjats.
