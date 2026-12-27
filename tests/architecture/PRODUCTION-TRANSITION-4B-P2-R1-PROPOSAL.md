# Produktionsförberedelser 4B – P2-R1: granskning när äldre original saknas

**Datum:** 2026-12-27. **Status:** avgränsad kartläggning och funktionsförslag för oberoende granskning före implementation. Utgångspunkt: `d5bc9e21eac709b83591458694cc0ab916dbe416`. P1-R2-GATE är slutgodkänd som isolerad, icke-aktiverande prototyp enligt överlämnat granskningsbeslut. Tidigare godkännanden förblir gällande.

## 1. Befintliga skydd och faktisk funktionslucka

| Situation | Befintlig verifiering | Vad som återstår |
|---|---|---|
| Saknat äldre original; exakt ren, bevarad lokal IndexedDB och verifierbar serverversion | TRANSITION-4B-04-08 och 09: ägare, migreringsbevis, versionslikhet, uttrycklig bekräftelse, atomärt återhämtningskvitto samt säker spärr vid ändring/avbrott inom testavgränsningen. | Ingen ny funktion i det redan godkända rena fallet. |
| Saknat original; unika osynkade lokala uppgifter, olika lokal/serverversioner eller väntande återhämtning | 04-08-04 och 04-09-03 visar att öppning nekas när lokalposten är osynkad, även med tidigare återhämtningskvitto. | Ny läsande användargranskning av verifierade versioner; ingen sådan funktion finns för detta fall. |
| Fel ägare, delvis saknad källa, felaktig markör eller saknad aktiv IndexedDB-post | 04-08-02 verifierar att återhämtning nekas; inget ägarövertagande eller påhittad tom post. | Begriplig säker paus för okänt/otillräckligt underlag utan att visa obehörigt innehåll. |
| Bevarad äldre källa eller redan arkiverad import-/synkkonflikt | Tidigare isolerade import-, konflikt- och återställningsvägar erbjuder separat kopia i sina respektive verifierade fall. | De är inte en generell väg för saknat äldre original och divergerande IDB. Ingen ny generell återställningsfunktion. |
| Ingen verifierbar kopia av saknad uppgift | Det finns inget bevis för att den kan återställas. | Ärlig information om begränsningen; bevara allt faktiskt kvarvarande underlag. |

### Kod- och bevisreferenser

- [cloud-sync.js 533–558](https://github.com/malixse-commits/malix-app/blob/d5bc9e21eac709b83591458694cc0ab916dbe416/cloud-sync.js#L533-L558): identifierar den snäva missing-original-situationen, verifierar ägare och historiskt migrationsunderlag, läser den lokala posten, kräver ren lokal version för fortsatt användning.
- [cloud-sync.js 560–593](https://github.com/malixse-commits/malix-app/blob/d5bc9e21eac709b83591458694cc0ab916dbe416/cloud-sync.js#L560-L593): ren versionsgranskning och bekräftelse med omkontroll. [601–607](https://github.com/malixse-commits/malix-app/blob/d5bc9e21eac709b83591458694cc0ab916dbe416/cloud-sync.js#L601-L607) stoppar divergerande eller osynkade uppgifter innan den rena granskningsvyn visas. Den nuvarande spärren är avsiktlig och ska behållas.
- [storage-transaction.js 163–187](https://github.com/malixse-commits/malix-app/blob/d5bc9e21eac709b83591458694cc0ab916dbe416/storage-transaction.js#L163-L187): ägarbunden läsning av befintlig post; acceptans kräver samma rena version och sparar ett villkorat kvitto. Ett historiskt kvitto bevisar inte dagens överensstämmelse. [78–87](https://github.com/malixse-commits/malix-app/blob/d5bc9e21eac709b83591458694cc0ab916dbe416/storage-transaction.js#L78-L87) visar också att normal öppning av databasen kan skapa schema om det saknas; framtida granskningsväg ska därför inte betraktas som helt icke-skrivande enbart därför att transaktionen är läsande.
- [cloud-sync.js 1091–1133](https://github.com/malixse-commits/malix-app/blob/d5bc9e21eac709b83591458694cc0ab916dbe416/cloud-sync.js#L1091-L1133) och [storage-transaction.js 200–228](https://github.com/malixse-commits/malix-app/blob/d5bc9e21eac709b83591458694cc0ab916dbe416/storage-transaction.js#L200-L228): befintlig avgränsad arkiv-/kopiefunktion för andra konfliktfall. Den får inte förväxlas med den föreslagna granskningen.
- [04-08-rapport](TRANSITION-4B-04-08.md), [04-10-riskavstämning](TRANSITION-4B-04-10.md), tidigare faktiska [08-logg](https://github.com/malixse-commits/malix-app/actions/runs/52002814632/job/160786810783) och [09-logg](https://github.com/malixse-commits/malix-app/actions/runs/52005139632/job/160794236816). De tidigare provresultaten gäller sina godkända kandidater; ingen ny körning ingår.
- [P1–P2-krav](PRODUCTION-TRANSITION-4B-P1-P2.md) och [P1-R2-GATE-rapport](PRODUCTION-TRANSITION-4B-P1-R2-GATE-REPORT.md). REDO-prototypen är separat, och P2-R1 ska inte ge REDO, tillåta aktivering eller ändra den.

## 2. Föreslaget användarflöde – en sak i taget

1. **Trygg paus.** Förklara att äldre original inte kunnat hittas och att olika bevarade versioner kan finnas. Säg inte att innehållet är förlorat eller återställt innan det är verifierat. Ordinarie app och synkning startas inte av granskningen.
2. **Verifiera konto och underlag.** Inget innehåll eller uppgifter om främmande konton visas före ägarverifiering. Visa endast källor som säkert hör till samma konto. Om identitet, session, ägarskap eller källunderlag inte kan bekräftas: allmän pausinformation, inga råuppgifter eller kontodetaljer.
3. **Visa verifierade versioner separat.** Använd tydliga rubriker: På den här enheten (bevarad IndexedDB), I molnet (aktuell verifierad serverversion), Tidigare gemensam version (endast om den kan beläggas). Märk historiska kopior och kvitton som historiska. Visa begriplig status per källa och skilj bekräftade skillnader från okända uppgifter. Inget värde får benämnas saknat, raderat eller ersatt enbart på grund av en okänd eller oläsbar källa. Inga kontospecifika uppgifter från en osäker källa, inte heller i sammanfattningar.
4. **Ge användaren tid.** Endast Granska verifierade versioner, Försök kontrollera igen och Vänta – behåll uppgifterna. Inget förvalt val, ingen fråga om att välja hela moln- eller lokalversionen och ingen knapp som tillämpar någon version. Avstående ska inte i sig begära utloggning.
5. **Om något ändras.** Tidigare granskning blir inaktuell. Tydligt besked och ny granskning krävs. I osäkra fall visas inte inaktuellt eller obehörigt innehåll. Appen förblir pausad. Den senare P4-gränsen för ett fördröjt sista serversvar kvarstår; ingen atomär garanti mellan enheter och server utlovas.

### Användartexter (utkast)
- **Paus:** "Vi behöver kontrollera dina uppgifter innan du fortsätter. Det betyder inte att de är borta. Det som finns kvar ska bevaras."
- **Olika versioner:** "Uppgifterna på den här enheten och i molnet skiljer sig åt. Ingen version har ersatt den andra genom granskningen. Du kan titta på de versioner som har kunnat verifieras, eller vänta."
- **Osynkad uppgift:** "Det finns uppgifter på den här enheten som ännu inte har kunnat bekräftas i molnet. Låt dem ligga kvar."
- **Otillräckligt underlag:** "Vi kan inte verifiera uppgifterna på ett säkert sätt. Granskningen har pausats. Radera inte webbläsardata för att försöka lösa problemet."
- **Ingen verifierbar kopia:** "Vi har inte kunnat hitta en verifierad kopia av den saknade uppgiften. Vi kan därför inte återställa den just nu."
- **Avstå:** "Du har valt att vänta. Inga uppgifter har ändrats av ditt val. Appen är fortfarande pausad."

## 3. Bevarande och uttrycklig avgränsning

- Läsning och avstående ska lämna exakt kvarvarande råvärden, lokala original och markörer, själva IndexedDB-posten (inklusive ägare, bas, revision, osynkade uppgifter och historiska kvitton), säkerhetskopior samt serverns befintliga versioner oförändrade. Okända nycklar eller skadat innehåll får inte rensas eller omtolkas till tomma värden. Ingen ny kopia behöver skapas för att granskningen ska kunna avbrytas.
- En separat, begränsad granskningsvy föreslås i isolerad miljö. Verifiering ska ske på både server- och klientsidan där respektive information hör hemma. Använd bara syntetiska konton och verifierade källor. Visa inte okända eller främmande rådata, och undvik att lägga data, lösenord eller identifierande uppgifter i loggar. Inga breda export- eller supportfunktioner.
- Ett befintligt tomt eller saknat underlag får inte initieras eller fyllas i som del av granskningen. Ingen ny skrivbehörighet, återhämtningsacceptans, migration, import, aktivering, konfliktlösning, automatisk synkning, radering, lokal rensning eller påtvingad utloggning föreslås.
- Den befintliga rena återhämtningsvägen från 04-08/09 förblir separat och orörd. Ingen omtolkning av tidigare kvitto. Befintliga skydd för redan lagrade original och arkiv används som krav, inte som en tillåtelse att skapa eller tillämpa nya kopior. Eventuell framtida kopiering, urval, sammanföring eller återställning kräver separat granskat uppdrag.

## 4. Acceptanskriterier för en senare, separat godkänd isolerad prototyp

| Kontroll | Krav |
|---|---|
| P2-R1-A1 | Samma verifierade ägare, saknat äldre original och osynkade unika uppgifter: visa säkert separata verifierade källor och tydlig paus; exakt lokalt och serverinnehåll kvar. |
| P2-R1-A2 | Motstridiga lokala och serverversioner: synlig skillnad utan automatisk ersättning eller aktivering. Historisk bas visas bara om verifierbar. |
| P2-R1-A3 | Vänta/avstå, omladdning och avbruten granskning: inga migrations- eller appdatas­krivningar, inga nya kvitton, ingen lokal rensning eller begärd utloggning. Kontrollera bevarande före/efter. |
| P2-R1-A4 | Fel konto, kontobyte, avslutad session eller otillräckligt ägarskapsunderlag: inga främmande detaljer eller innehåll visas; gammal granskning används inte för nytt konto. |
| P2-R1-A5 | Delvis saknad, skadad eller okänd källa; helt saknad verifierbar kopia: begriplig säker paus. Ingen automatisk initiering, schemaskapande, överskrivning eller påstådd återhämtning. Bevara faktiskt kvarvarande data. |
| P2-R1-A6 | Ändrad lokal post, ändrad serverversion eller avbruten kontroll gör granskningen inaktuell och kräver ny granskning. Inget godkännande av användning eller övergång av sådan granskning. |
| P2-R1-A7 | Bevarandet omfattar exakta syntetiska råvärden, tidigare original, IDB, säkerhetskopior och kvitton som finns i respektive fall; inga nya aktiva förändringar. Den separata prototypen ska endast kunna granska. |

Föreslagen nästa leverans efter granskningsbeslut: en liten icke-aktiverande prototyp av enbart den nya läsande granskningsvägen och riktade tester för ovanstående nya fall. Välj minsta omfattning i samråd med granskaren; återanvänd befintliga testbevis där de räcker. Ingen allmän återställningsfunktion.

## 5. Projektspärrar

Inga nya tester eller programändringar i denna leverans. Ingen ändring av ordinär appstart, tidigare godkända isolerade funktioner, main eller produktionsdatabas. Ingen publicering. P2-R1 är ännu enbart kartläggning och funktionsförslag; P3–P7 och övergripande 4B/4C återstår. P1-R1, P1-R2 och P1-R2-GATE behåller sina tidigare godkännanden inom angivna avgränsningar. Malixmynten och pokalerna kvarstår som eget utvecklingsmoment före publicering.
