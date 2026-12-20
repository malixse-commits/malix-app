# 4B.7 – Närvaro (isolerad appstart)

Bas: 1b24b98fa781814cab306a187b6d38d9f5dcb37f.

- `malix-presence-done-v1`: val av en av de sex befintliga övningarna (inte ett krav att fullfölja eller reflektera). Tidigare regel om de senaste 100 valen bevaras. Den äldre klicklyssnaren i presence-done.js startas inte parallellt.
- `malix-presence-reflections-v1`: frivilliga reflektioner, historiska datum och exakt borttagning från den visade versionen. Ingen omformning av befintliga poster eller okända fält.
- I isolerad start använder presence-care.js endast auktoritativ IndexedDB för båda nycklarna. mutatePresence kräver verifierad kontobunden transaktion. Tillägg i samma verifierade session sker mot aktuell version så att samtidiga tillägg inte försvinner; borttagning kräver aktuell version. Befintlig molnsynk och konfliktarkiv för oberoende sessioner återanvänds.
- De sex övningarnas texter, frivillighet, FREE och befintlig räkning i vecka och månad ändras inte. Misslyckad skrivning ger inte sparbesked; osparad text finns kvar i aktuellt formulär för återförsök, inte i beständig utkastlagring efter omladdning. Vid sessionsförlust eller kontobyte rensas personligt innehåll.
- Riktade testkrav: samtliga sex val, tom frivillig reflektion, verkliga transaktionsavbrott vid val, reflektion och historisk borttagning, återförsök, äldre och okända fält, offline/synk/omladdning, historik och översikter, samtidiga flikar, oberoende sessioner och beständigt konfliktarkiv, sessionssuspension, utloggning och FREE-kontobyte. Resultat redovisas separat från kartläggningen.
- Ingen ordinarie aktivering, ändring av main eller produktionsdatabas. B4B2-01 och intermittenta mat-timeout kvarstår separat. Fysiska mobiler ej verifierade.
