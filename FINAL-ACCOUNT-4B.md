# 4B – Permanent kontoradering och äldre importkonflikter

Endast den isolerade profilstarten och den disponibla lokala Supabase-gatewayn.
Ingen produktionsaktivering, inga administrativa nycklar i webbläsaren.

Kontoradering: uttryckligt val och bekräftelse, kontroll av verifierat konto,
befintlig appdata-tombstone och lokal IDB-rensning först. Inloggningsidentitet
tas därefter bort i den privata gatewayns transaktion efter ytterligare
bekräftelse och kontroll av aktuell session. Kontorelaterade serverrader
omfattas av verifierade FK-regler; testet kontrollerar att login och gammal
session inte finns kvar och att ett annat konto är oförändrat.
En sessionsbunden lokal markering gör att ett avbrott mellan stegen kan
återupptas efter verifiering. Vid förlorad slutkvittens utlovas inte framgång.

Kvarvarande äldre original eller andra återställningsdata på samma enhet
blockerar fortfarande radering. Ingen ägarosäker rensning genomförs. Separat
verifierad hantering av dessa original återstår. Frånkopplade enheter och
otillgängliga externa säkerhetskopior kan inte påstås vara raderade.
Produktionsauth, verkliga backuper och fysisk mobil är inte verifierade.

Importkonflikt: verifierad import lämnar appstarten pausad. Gränssnittet
visar båda versionerna och gemensam bas med textContent. Vald kopia sparas
separat i lokal serverdatabas, upprepade val idempotenta; den aktiva raden
och originalen ändras inte. Automatisk konfliktlösning eller aktivering
beställs inte. Om återställning inte går att bekräfta är övergången pausad.
En användarväg för att tillämpa en kopia på aktiv version återstår separat.

Riktade testfall FINAL-4B-01 och FINAL-4B-02; testresultat hämtas från CI.
B4B2-01 och kända intermittenta timeoutfel kvarstår. 4B och 4C blockerade.

Första CI-kandidaten cb26008: FINAL-4B-01 godkänd. FINAL-4B-02 nådde
pausvyn men den gamla sömnformens syntetiska testregistrering hade tom
behovstext trots inmatningen. Detta är inte godkänt som textbevarande.
Importtestet utgår därför uttryckligen från två syntetiska, redan sparade
äldre offlineposter med kontrollerad exakt text och okända fält. Ingen
ändring av den godkända sömnmodulen eller gamla regressioner görs.
Den observerade äldre formulärvägen behöver separat bedömning.
