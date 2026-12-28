# P3 vardag – sammanhängande kandidat inför separat granskning

Utgångspunkt bd344f9 (4/4 pakettester), tidigare 2fff4d0 (3/3 lokal vardagsstart).
Återanvänder samtliga 55 vardagsmoduler, transaktionslagrets implementation,
receptimporterna och P3:s serververifierade sessions-/testbehörighetskontroll.
Ingen ändring av ordinarie appstart, root-programfiler, main eller produktion.

Den manuella kandidatingången `everyday-server.cjs` kräver exakt befintligt
testprojekt och ett uttryckligt testläge. Den tidigare P3-ingången har inte
aktiverats för vardagsfunktioner. För driftsättning krävs separat beslut,
granskad SQL endast i testprojektet, förberedda syntetiska användarrader och
manuell pinning till granskad commit. Inga nya resurser. Uteslut produktionsnycklar.
Den nya SQL-kandidaten använder en privat tabell med separata ägarrader och
oförändrat original, sessionskontrollerad läsning och versionsvillkor vid en
uppdatering. Användaren kan inte skapa rader, ändra original eller migrera data.
Ett otillgängligt eller ännu inte provisionerat konto stoppas.

Två minimala testderivat av verifierade programbytes skapas i releasebygget:
en host- och kontobunden monteringsingång till den befintliga transaktionsmodulen
(den ordinarie loopback-ingången förändras inte) samt receptkatalogens
startbarriär, så att de tre receptimporterna hämtas ur verifierade bytes.
Inga ordinarie appfiler skrivs om. Vardagsmodulerna laddas först när det
separata kontot och lokala transaktionslagret är redo. Lokala ändringar
sparas i egen konto-IDB och synkas med versionskontroll. Vid konflikt eller
avbrott sker säker paus; inget konfliktunderlag raderas. Testet avser
syntetiska uppgifter, inte produktion, och statusen för offentlig 4B/4C ändras inte.

Den nya GitHub-sviten kör verklig Auth, databas och Chromium mot endast en
tillfällig loopback-miljö. Extern Render/HTTPS-kontroll, fysisk mobil och
P3-A1–A9 återstår efter godkänd kandidat. Full produktionsmigrering, GDPR,
backup, återgång och Malixmynt/pokaler ligger kvar före offentlig lansering.
