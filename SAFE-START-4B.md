# 4B – Isolerad start och migration i befintlig profil
Bas: 7e3557561f0aef2c8a014f2ea8693571dc1c8517.

Ingen ändring av index.html, ordinarie produktionsstart, schema i produktion,
produktregler eller tidigare godkända moduler. Ny väg väljs uttryckligen via
`MALIX_TRANSACTIONAL_TEST.profileMigration` på loopback med lokal Supabase.
Den äldre testklientens spärr/meddelande kräver separat uttrycklig lokal testflagga.

- Verifierad Supabase-session och ägare krävs innan den äldre profilens råvärden
  läses. Okänd ägare, journal, saknad eller felaktig bas stoppar övergång.
- Originalet ligger kvar i samma profil. Markören är en ägarbunden kvittens
  över exakt källa, inte autentisering. Lokal IDB-preparation, serveractivation,
  verifierat återläsningskvitto samt kontroll av oförändrad källa krävs.
  Om svaret tappas efter preparation används serverns befintliga attempt.
  Efter aktivering läses auktoritativt serverläge igen. Ingen automatisk radering.
- Modulskripten laddas i ursprunglig ordning först efter verifierad övergång.
  Äldre appnycklar skyddas mot den nya sidans vanliga Storage-läs- och skriv-API.
  Den uppdaterade lokala äldre klienten spärrar vidare skrivning efter markör
  eller avvisad serveruppdatering och lämnar osynkade uppgifter kvar.
- En separat tidigare frånkopplad testklient kan inte veta om övergången innan
  återanslutning. Den lokala serverfencen avvisar äldre skrivning. Den nya
  testvägen använder befintlig verifierad import/merge via lokal gateway.
  Vid konflikt eller obestyrkt bas öppnas inte appen på den enheten; originalet
  är kvar och gatewayns konfliktarkiv används om merge konstaterar konflikt.
- Testkontopanel för synk och utloggning endast på nya isolerade startvägen.
  Registrering, lösenordsåterställning, full kontopanel, radering av kvarvarande
  arkiv, stöd för kontobyte med ett bevarat främmande äldre original, konflikt-
  återställningsgränssnitt och eventuell automatisk städning av gammal data har
  inte aktiverats. Främmande källa stoppas, inte övertas.
- Begränsning: gammal redan laddad kod utan testflagga kan inte styras retroaktivt.
  Servern lokalt skyddar den nya auktoriteten; en säker driftsatt klientövergång
  och hantering av redan frånkopplade klienter är fortfarande en releasefråga.
  Ingen garanti för alla direktegenskaper på Storage ges av prototype-spärren;
  verifierade moduler använder redan IDB och får inte startas som legacy.
  Fysiska mobiler och produktionsbakend omfattas inte.

Tillkommande testfall (resultat ska hämtas ur kandidatens körning):
START-4B-01, faktisk äldre UI-profil med historik, okända fält, offlinepost,
avbrutna kvittenser vid preparation och activation, fördröjd appstart och
oförändrad källa.
START-4B-02, andra äldre offlineprofilens avvisade synk och bevarade källa,
verifierad import av oberoende ändringar.
START-4B-03, kontopanelens faktiska utloggning och återinloggning utan återspelning.

B4B2-01 och tidigare timeoutproblem kvarstår dokumenterade. Inga gamla tester
tas bort. 4B och 4C förblir blockerade.

Konkret nytt fynd i första kandidatens integrationstest: den äldre receptimporten
utgick från att DOMContentLoaded innebar att alla statiska appskript hade
laddats. Vid den nya uppskjutna starten kunde frukostimporten därför börja före
den kanoniska katalogen. Endast den isolerade startvägen väntar nu på en explicit
statisk skriptbarriär och bekräftad frukostimport innan huvudvyn öppnas. Ingen
receptdata ändras och den ordinarie importvägen har inte ändrats. Misslyckad
profilverifiering håller vyn stängd och tillåter ny uttrycklig inloggning.

Kandidat bbccd8d verifierade START-4B-01, inklusive förlorad preparations- och
aktiveringskvittens. Den andra profilen fick avvisad äldre synkning och tydlig
pausstatus, men övergången stoppades när det lokala test-HTTP-gränssnittet
saknade anslutning för den befintliga verifierade importen. Testbryggan kopplas
därför uttryckligen till gatewayns redan befintliga issueImport/importLegacy.
Detta är inte någon ändring av en produktionsserver. Hela testet måste köras
igen innan START-4B-02/03 kan godkännas.
