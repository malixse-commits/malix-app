# Produktionsförberedelser 4B – P1-R2-GATE: avgränsat funktionsförslag

Datum: 2026-12-27. Status: för granskning före implementation. Utgångspunkt: 0130e66bb7c904904a48ba824498c0980ee80efe. P1-R2 är slutgodkänt som säkerhetsundersökning enligt det överlämnade beslutet. Detta dokument definierar endast den föreslagna användarvägen; inget konto aktiveras.

## Syfte

Ge användaren en lugn och begriplig granskning av uppgifterna inför en framtida övergång till säkrare lagring. En granskad enhet representerar inte nödvändigtvis hela kontot. Användaren får fortsätta granskningen, vänta eller uttryckligen bekräfta sitt val. Ett godkännande av granskningen innebär aldrig att en övergång genomförs.

## Föreslaget användarflöde – en sak i taget

1. **Information.** Förklara varför övergången förbereds, att inget ännu ändras och varför även uppgifter på andra mobiler, datorer och webbläsarprofiler behöver uppmärksammas.
2. **Granskning.** Visa endast verifierad information för rätt konto. Skilj den aktuella enhetens status från andra kända enheter och från uppgifter som ännu inte kunnat granskas. Användaren kan ange att en annan källa finns, men självdeklarationen ersätter inte verifiering.
3. **Väntan.** Om en enhet är frånkopplad, en uppgift osynkad eller underlaget otillräckligt: erbjud att vänta. Vid konflikt hänvisas användaren till den framtida separata P2-R1-granskningen; ingen automatisk sammanföring eller ersättning.
4. **Bekräftelse.** När samtliga kända källor och övrigt erforderligt underlag har verifierats visas en sammanfattning och två likvärdigt tillgängliga val: Bekräfta granskningen / Avstå – låt uppgifterna vara kvar. Bekräftelsen gäller det som faktiskt granskats. Den utgör ingen framtida aktiveringsfullmakt.
5. **Resultat.** Visa att kontot är REDO för ett separat beslut, eller att granskningen är pausad. Ändras uppgifter eller konto behöver granskningen göras på nytt. En faktisk övergång kräver en separat godkänd process och ett senare uttryckligt val.

## Status och förväntat beteende

| Status | Användarens besked | Konsekvens |
|---|---|---|
| EJ GRANSKAD | Vi har ännu inte kontrollerat dina uppgifter. | Ingen övergång. |
| AVVAKTAR ANVÄNDARE | Du kan fortsätta granskningen eller vänta. | Ingen övergång vid avstående eller inaktivitet. |
| VÄNTAR PÅ KÄLLA | Uppgifter på en annan känd enhet behöver granskas. | Paus tills underlaget är tillräckligt. |
| BLOCKERAD | Vi kan inte bekräfta att allt är redo. | Bevara allt; erbjud trygg väg till ytterligare granskning. |
| REDO FÖR SEPARAT AKTIVERINGSBESLUT | Granskningen är klar. Ingen övergång har startats. | Endast ett granskningsresultat, inte aktivering. |

En ren aktuell enhet eller användarens uppgift om andra enheter kan inte ensam motivera REDO. Okänd eller otillgänglig källa får inte antas vara tom. Verklig inventering av äldre enheter behöver ett separat godkänt underlag; ingen heltäckande garanti utlovas.

## Bevarande och information

- Granskning eller avstående får inte förändra användarens befintliga uppgifter, original, säkerhetskopior, tidigare kvitton eller aktiva lagringsläge.
- Vid osäkra eller motstridiga uppgifter ska alla åtkomliga versioner lämnas kvar. Inga automatiska överskrivningar, nollställningar eller påtvingade utloggningar.
- Användarens val måste vara begripligt, frivilligt och möjligt att avstå från. Inga förvalda godkännanden, nedräkningar eller krav på att rensa webbläsardata.
- Visa inte uppgifter från andra konton; tillgänglig information ska begränsas till vad som faktiskt behövs för granskningen.

### Förslag till användartexter

**Inledning:** Vi förbereder en säkrare lagring i En sak i taget. Innan vi går vidare behöver vi kontrollera dina uppgifter. Har du använt appen på en annan enhet eller utan internet? Då kan det finnas uppgifter där som vi ännu inte kunnat granska.

**Väntan:** Vi behöver kontrollera fler uppgifter innan du kan fortsätta. Låt dem ligga kvar. Du kan välja att vänta.

**Avstå:** Du har valt att vänta. Ingen övergång startas av ditt val.

**Bekräftelse:** Du har granskat det verifierade underlaget. Ingen övergång har genomförts. Ett nytt beslut krävs senare.

## Föreslagna acceptanskriterier för oberoende granskning

- Användaren kan förstå skillnaden mellan en verifierad enhet och hela kontots status.
- Känd otillgänglig källa, osynkade uppgifter, konflikter eller otillräckligt underlag förhindrar REDO.
- Avstående, avbrott och inaktivitet lämnar befintliga uppgifter och lagringsläge oförändrade.
- Förändrat konto eller granskat underlag kräver ny granskning.
- REDO innebär endast granskad beredskap inför ett separat beslut. Ingen övergång före detta beslut.
- Riktad verifiering planeras först efter granskarens godkännande av funktionsförslaget. Tidigare slutgodkända moment öppnas inte igen utan konkret behov.

## Avgränsning

Endast dokumentation. Ingen implementation, ny testkörning, ny programgeneration eller produktionsändring. P2-R1 behandlas separat efter granskning. P3–P7, övergripande 4B och 4C förblir blockerade. Main, ordinarie appstart och produktionsdatabas förblir orörda. Ingen publicering. Malixmynten och pokalerna kvarstår som separat planerat utvecklingsmoment före publicering.
