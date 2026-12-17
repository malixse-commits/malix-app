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
