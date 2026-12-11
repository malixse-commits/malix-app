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
