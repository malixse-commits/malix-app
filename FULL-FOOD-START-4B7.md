# Samordnad matkontroll med full startsida

Körs sist i remaining i det befintliga lokala Supabase-jobbet. Endast syntetiska konton och lokal konfiguration. Samma SDK som i övriga integrationstester. Externa anrop blockeras och service workers är avstängda.

1. Ordinarie index och skriptordning. Logga in, läs historik, ändra listan offline och läs ut ägare, journal, basversion och aktuella värden. Stäng källan.
2. Ny webbläsarkontext med samma DOM. Testet laddar transaktionslagret och samordnaren före appmodulerna. Migreringen anropas explicit. Följ matflödet offline, återanslut, ladda om och byt konto via samordnarens utloggning och inloggningsformuläret.

Kontrollerna gäller den körda vägen. De observerar Storage-metoder, lokal nyckeluppsättning, gamla molntabellen och slutförda ändringar av aktiv IndexedDB-post. SDK:ns tillfälliga lagringsprov kräver matchande setItem och removeItem på samma slumpnyckel från SDK-skriptet samt tomt lager. Min månad och vatten har bindande kontroller i samma körning.

Kvar att integrera är bland annat städning, inre kompass, närvaro, egenomsorg och sömn. Den separata food-monthly.js laddas inte. Ingen automatisk uppgradering på plats, fysisk mobil eller ordinarie aktivering omfattas.

B4B2-01 kvarstår som äldre baslinje. Tidigare timeout i food-transaction-3a3.cjs respektive food-meal-3h1.cjs följs separat. Godkänd omkörning fastställer inte orsaken.

## G4B7-05–08

- Min månad använder aktiv lagring för måltider, tidsregistrering, städning, kompass, sömn, närvaro, egenomsorg, riktning och läsning av sparad månad. Gemensamma vecko- och månadssammanställningar går via det befintliga API:t med transaktionskvitto i testläget. Automatisk lagring har inte aktiverats. Övriga moduler har fortfarande egna skrivvägar. En saknad nyckel i ett verifierat konto betyder tom historik. Otillgängligt konto eller oläsbar datakälla får inte ge en ny sammanställning med nollor.
- Vatten summeras i en skrivtransaktion per tryck inom samma konto, session och lagringsepok. Två flikar arbetar offline. 350 ml plus två glas, minus ett glas och plus 125 ml ska ge 675 ml även efter synkning. Andra datum och andra konton kontrolleras separat.
- finishLogout kräver först en lyckad serverbekräftelse och anropar därefter SDK:ns signOut för lokal städning. Testet granskar ordningsföljden, eventuell felkod på andra anropet, avslutad session och kontobyte. Inga autentiseringsuppgifter loggas.
- my-time-mobile.js schemalägger init efter 350 ms. Kontots klartecken garanterar inte att vyn är monterad. tabs mäter detta i båda flikarna och kräver både monterad och synlig vy före de ursprungliga samtidiga skrivningarna. Det tidigare synlighetsfelet har ingen säkerställd enskild orsak.

### Öppen uppföljning av vatten efter flikstängning

Kandidat c7293a6 visade att översikten kan bli otillgänglig när den andra fliken stängs offline. Den sparade mängden var oförändrad. Det experimentella ändringsförsöket i autentiseringssamordnaren löste inte detta och har återställts. Kontroll av kontinuerlig tillgänglighet vid denna fokusövergång kvarstår öppen. Körningen loggar observationen och kräver bevarad rådata och korrekt synkning efter återanslutning. Ingen ändring av sessionens säkerhetskrav.

### Fortsatt kontroll av offlinefokus

Bakgrundskontroller startas seriellt och kontrollerar nätstatus före en ny verifiering. Expirationskontroll, serveravvisning och kontoisolering har samma krav som tidigare. Full-start-testet kräver nu att vattnets aktuella mängd, Min månad, måltider och äldre historik är tillgängliga efter flikstängning också före återanslutning och efter nästa periodiska kontroll. Testet loggar enbart syntetiska händelsekategorier och nätstatus. Resultatet avgör om den kvarvarande tillgänglighetsbristen kan stängas.

Kandidat 0e3ab27 reproducerade felet även med seriella bakgrundskontroller. Flikstängningen gav en online-händelse trots att transporten fortfarande var nere. SDK rapporterade ett återförsökbart transportfel utan HTTP-svar i bakgrundskontrollen. Den aktuella ändringen skiljer detta från ett serveravslag endast under en påbörjad offlineperiod med befintligt verifierat, giltigt konto och läsbart aktivt lager. Ingen ny session godkänns och befintligt sessionsbevis, behörighet och sluttid ändras inte vid transportfelet. Serveravvisning och utgången session behåller sina tidigare spärrar.
