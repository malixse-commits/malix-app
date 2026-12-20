# Samordnad matkontroll med full startsida

Körs sist i remaining i det befintliga lokala Supabase-jobbet. Endast syntetiska konton och lokal konfiguration. Samma SDK som i övriga integrationstester. Externa anrop blockeras och service workers är avstängda.

1. Ordinarie index och skriptordning. Logga in, läs historik, ändra listan offline och läs ut ägare, journal, basversion och aktuella värden. Stäng källan.
2. Ny webbläsarkontext med samma DOM. Testet laddar transaktionslagret och samordnaren före appmodulerna. Migreringen anropas explicit. Följ matflödet offline, återanslut, ladda om och byt konto via samordnarens utloggning och inloggningsformuläret.

Kontrollerna gäller den körda vägen. De observerar Storage-metoder, lokal nyckeluppsättning, gamla molntabellen och slutförda ändringar av aktiv IndexedDB-post. SDK:ns tillfälliga lagringsprov kräver matchande setItem och removeItem på samma slumpnyckel från SDK-skriptet samt tomt lager. Separat diagnostik för Min månad och vatten redovisas i loggen som dependency probe och ingår inte i godkända matkontroller.

Kvar att granska före aktivering är bland annat allmänna Min månad (my-month.js), vatten (water-tracker.js), städning, inre kompass, närvaro och sömn som fortfarande innehåller äldre lagringsanrop. Den separata food-monthly.js laddas inte. Ingen automatisk uppgradering på plats, fysisk mobil eller ordinarie aktivering omfattas.

B4B2-01 kvarstår som äldre baslinje. Tidigare timeout i food-transaction-3a3.cjs respektive food-meal-3h1.cjs följs separat. Godkänd omkörning fastställer inte orsaken.
