# 4B.7 – Sömn (isolerad appstart)

Bas: b76642d344090d463b048898bfa6d209ecbf5a8f.

- `malix-sleep-reflection-v1`: morgonreflektion med frivillig upplevelse av uppvaknande och natt, kropp, drömminne/drömtext och behov. Befintliga texter, val, drömlänk, FREE och regeln en registrering per lokal kalenderdag bevaras. Min månad använder redan auktoritativ IndexedDB för sömn och drömmar.
- Vid isolerad appstart används endast IndexedDB för läsning och skrivning i sleep-care.js. Befintlig localStorage-väg körs endast utan testlagringen. `mutateSleep` använder befintlig verifierad session och transaktionsarkitektur. Den aktuella lokala dagen kontrolleras inne i skrivtransaktionen, så två samtidiga registreringar inte kan skapa två nya poster samma dag. Borttagning kräver aktuell version och exakt visad historik.
- Historiken visar fortfarande de senaste sju posterna; äldre poster rensas inte. En befintlig post kan tas bort och dagens reflektion göras om, som tidigare. Historiska datum, okända datafält och övriga poster bevaras exakt. Molnsynk och konfliktarkiv för oberoende sessioner återanvänds utan ny konfliktalgoritm.
- Sparbesked lämnas först efter skrivkvitto. Vid skrivfel finns aktuellt formulärutkast kvar för återförsök; utkast är inte beständiga över omladdning. Sessionens förlust eller kontobyte rensar personligt innehåll.
- Riktade testkrav: alla val och frivillighet, avbruten registrering och borttagning, återförsök, exakt äldre historik, omladdning, månadsvy, offline/synk, samtidiga flikar och en-per-dag-regel, oberoende sessionskonflikt efter omladdning, utloggning och FREE-kontobyte. Testresultat redovisas separat.
- Ingen ordinarie aktivering, ändring av main eller produktionsdatabas. B4B2-01 och matens intermittenta timeout kvarstår separat. Fysiska mobiler ej verifierade.
