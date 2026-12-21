# 4B – Kontolivscykel och återställning

Avgränsat till den isolerade profilstarten och lokal Supabase.
Utgår från fc39fc3966c387acf42eb107f5ae98b98128838a.
Ingen ändring av index.html, produktion eller tidigare godkända moduler.

- Registrering kräver verifierad e-post innan appdata öppnas. Den lokala
  testgatewayn får bara skapa en ny auktoritet för ett tomt verifierat konto.
- Lösenordsåterställning använder separat icke-beständig auth-klient och
  e-postkod. Appåtkomst kräver därefter ny vanlig verifierad inloggning.
- Kontopanelen visar verifierad FREE/PLUS, synkstatus, utloggning samt
  konflikt- och återställningskopior. En vald version kopieras separat;
  original, aktiv data och båda konfliktversionerna bevaras.
- Radering av appdata återanvänder befintlig verifierad tombstone och stoppas
  om äldre lokala original eller återställningsmaterial finns kvar. Automatisk
  radering av dessa är inte godkänd. Auth-identiteten raderas inte; fullständig
  kontoradering inklusive Auth och separat verifierad originalhantering återstår.
- Befintliga IDB-konflikter kan granskas och kopieras. Konflikt vid import
  från äldre klient fortsätter att blockera öppning i väntan på separat
  verifierad hantering; inget gammalt original raderas eller skrivs över.
- E-postleverans och gatewaykonfiguration är endast lokala testinställningar.
  Produktion, redan frånkopplade äldre klienter och fysiska enheter återstår.

Riktade kontroller i full-food-start-4b7.cjs (resultat ska verifieras i CI):
ACCOUNT-4B-01 kvarvarande original stoppar radering.
ACCOUNT-4B-02 oberoende enheter, konfliktvisning och beständig separat kopia.
ACCOUNT-4B-03 registrering med verklig lokal bekräftelse, FREE och offline/synk.
ACCOUNT-4B-04 verifierad FREE/PLUS, kontobyte och återinloggning.
ACCOUNT-4B-05 lokal återställningskod, nytt lösenord och bevarad historik.
ACCOUNT-4B-06 radering av appdata med avbruten kvittens, ingen återuppståndelse.

B4B2-01 och tidigare intermittenta timeoutfel kvarstår. 4B och 4C blockerade.
