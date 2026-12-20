# 4B.7 – Egenomsorg (isolerad appstart)

Bas: 6ffafbc9202a4036d81751ee64814a90ff46de49.

- `malix-self-care-v1` används av Träning, Vardagsrörelse, Frisk luft, Stilla stund, Mjuka tankar och Reflektion. Alla ordinarie läs- och skrivvägar i self-care.js använder auktoritativ IndexedDB vid den isolerade starten. Min månad läser redan samma projektion. Den äldre, ej monterade evening-meal-mirror.js aktiveras inte.
- `mutateCare` använder befintlig verifierad session och transaktionsarkitektur. Nya poster får unikt ID; tillägg i samma session sker mot aktuell version så att samtidiga tillägg inte försvinner. Redigering och borttagning kräver aktuell läsversion och en entydigt identifierad post; tvetydiga ID avvisas utan ändring. Träningsredigering bevarar äldre datum, ID, extra och okända fält.
- Befintliga aktiviteter, texter, frivilliga fält, gränser och FREE-regler ändras inte. Fel ger inte sparbesked; text finns kvar för återförsök i aktuellt formulär. Osparade utkast är inte beständiga över omladdning. Sessionens förlust eller kontobyte rensar personligt innehåll. Molnsynk och konfliktarkiv återanvänds.
- Riktade testkrav: samtliga sex formulär, verkliga avbrott vid tillägg, träningens historikredigering och borttagning; historik, okända fält, offline/synk/omladdning, samtidiga flikar, konkurrerande oberoende träningsändringar med beständigt konfliktarkiv, utloggning och FREE-kontobyte. Testresultat redovisas separat.
- Ingen ordinarie aktivering, ändring av main eller produktionsdatabas. B4B2-01 och matens intermittenta timeout kvarstår separat. Fysiska mobiler ej verifierade.
