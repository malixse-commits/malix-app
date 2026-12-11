# 2K.3a – säkerhetskopiering och återställning

Status: påbörjad, inte slutgodkänd. Ingen publicering. Dokumentet gäller enbart testbranchen `test-2k3a-restore` och innehåller inga användaruppgifter eller hemligheter.

## Versionsgräns

- Tidigare produktion: `19563d93342568dfcf04093ce1053705cac4df32` (teknisk historik, får inte automatiskt återpubliceras).
- Godkänd säkerhetsversion: `2cb3175550584e9d1e3e412065f5c569cfb3b702`.
- Tidigare verifiering: Actions-run 48726500070, 104 isolerade tester och nio praktiska testgrupper, återanvänds enligt granskarens beslut. Denna uppgift kör endast kompletterande kontroller.
- Ny isolerad körning: [48754637855](https://github.com/malixse-commits/malix-app/actions/runs/48754637855), testcommit `9ab770de85be6fa4c2299260f1ac0ece5191d19d`. Startad, slutresultat ännu inte verifierat vid dokumentets skapande.

## Kostnadsfri metod – kandidat för verifiering

Supabase Free är tidigare verifierad via anslutningen. Automatiska dagliga säkerhetskopior ingår inte; befintlig manuell kopia och datum är ännu okända. Officiell metod: [Database Backups](https://supabase.com/docs/guides/platform/backups) och [Backup and Restore using the CLI](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore). CLI skapar separata roller, schema och data. Standarddumpen är inte en fullständig säkerhetskopia; särskilt Auth-data, eventuella ändringar av hanterade scheman, Storage-objekt, projektkonfiguration och krypteringsnycklar måste beaktas. Produktionskatalog, fullständig omfattning och eventuell Vault/Storage-användning är inte verifierade i detta uppdrag. Tre separata dumpar är inte en atomär ögonblicksbild av hela projektet; inga schemaändringar under backup, håll skrivningar stilla om möjligt utan att rensa osynkade uppgifter. Dokumentera start/sluttid. Nyare data efter backup får aldrig ersättas med en äldre snapshot som del av en kodåterställning.

### Praktiskt test (endast syntetiska uppgifter)

Workflow `.github/workflows/isolated-restore-2k3a.yml` körs enbart på offentlig testbranch med standardrunner. Ingen produktionsanslutning, inga hosted-projekt, inga publiceringssteg, inga GitHub-secrets och inga uppladdade backup-artefakter. Två temporära lokala Supabase-stackar skapas sekventiellt. Webbläsaren får endast lokala origins och en tillfälligt nedladdad SDK. Gamla committen checkas ut separat; godkänd kod ändras inte. Samma browser context/origin övergår från gammal till godkänd kod med en verklig osynkad städuppgift, en synkad städuppgift och en nyare molnmarkör. Kontrollerar faktisk synkning, lokal data och kontoägarskap. Två syntetiska konton utgör backup-fixture. Testet dumpar roller, schema och data med CLI, beräknar SHA-256, återställer till en ny lokal stack, jämför appens kolumner, constraints, RLS, triggers, funktion och effektiva grants, och verifierar kontonas UUID, inloggning, registreringar och åtkomstisolering via riktiga lokala API:er. PLUS-behörighet testas som syntetisk data, ingen förändring av betalmodell. Ett nytt skrivtest i återställd databas är inte en produktionskontroll eller ett test av en separat kodrollback.

Syntetiska fixtures, SQL-dumpar, lokala nycklar och lösenord förvaras i privata temporära filer och får inte skrivas till Actions-logg eller artefakter. Fullständiga SQL-fel hålls lokalt. Rensning sker i always-steget och den tillfälliga runnern tas bort. Testet avser lokalt schema från repot, inte faktisk produktions-RLS eller komplett produktionskonfiguration. De nya testerna får inte betecknas som godkända förrän faktiska stegresultat har verifierats.

## Åtgärdsplan vid produktionsfel

1. Stoppa nästa publicering. Dokumentera fel, tid och publicerad commit utan registreringar, kontouppgifter eller nycklar. Informera appägaren/granskaren.
2. Be användare stänga appflikar utan att logga ut, rensa lagring, byta konto eller tvinga synkning. Stängning på en enhet garanterar inte att andra flikar/enheter stängts.
3. Vid behov föreslå separat godkänd underhållssida som inte laddar appkod, SDK eller databasanslutning och inte ändrar lokal lagring. Den stoppar inte redan öppna/cachade klienter; eventuell serverbaserad avstängning kräver separat beslut och bedömning, ingen ändring av produktionsdatabas i 2K.3a.
4. Återpublicera aldrig automatiskt tidigare osäkra `19563d...`. Behåll den som historik. Om godkänd säkerhetsversion fortfarande är lämplig, verifiera och återpublicera dess exakta kod efter granskarens godkännande. Om felet finns i den versionen, korrigera i separat branch och granska/testa berörda säkerhetsmekanismer innan publicering.
5. Ingen databasrestore vid kodfel. Bevara både lokala och molnlagrade nyare registreringar. Om dataskada misstänks: stoppa osäkra skrivningar, skydda befintliga versioner, ta ny krypterad backup och analysera differenser utan att skicka riktiga data till GitHub/ChatGPT. Eventuell selektiv dataåterställning är separat uppdrag med egen plan och godkännande. Ingen full äldre dump skrivs över produktion.
6. Verifiera publicerad kodversion, inga destruktiva tester med riktiga uppgifter. Granskaren beslutar om återöppning. Bevara godkänd bascommit och dokumentera resultat.

## Appägarens instruktion – endast lokal förvaring

Nu: öppna projektets Database > Backups och meddela endast om en kopia finns och datum. Ingen restore, ingen planändring. Håll gamla appflikar stängda. Rensa inte webbläsardata.

När metoden har verifierats och granskaren godkänt att en verklig läsbackup skapas: använd egen betrodd dator, kostnadsfri Supabase CLI och Docker enligt officiella guiden. Kontrollera CLI-version och db dump --help. Skapa/mounta en lokal krypterad volym (t.ex. VeraCrypt) med tillräckligt utrymme. Använd inte en Git-mapp eller molnsynkad mapp. Skapa en datumstämplad mapp på volymen. Hämta Session pooler-anslutningen i projektets Connect-panel, använd befintligt databaslösenord, TLS, och mata endast in lokalt i terminalen; skicka aldrig kopierad URL/lösenord hit. Återställ inte databaslösenord inom uppdraget om det saknas; stoppa i stället. Använd inga CLI-debugloggar, terminaltranskriptioner eller skärminspelningar.

Med testad CLI-version, i krypterad backupmapp, enligt officiell guide:
```powershell
# $dbUrl har matats in lokalt utan att sparas i kommandoradshistorik.
supabase db dump --db-url $dbUrl --role-only -f roles.sql
supabase db dump --db-url $dbUrl -f schema.sql
supabase db dump --db-url $dbUrl --data-only --use-copy -x storage.buckets_vectors -x storage.vector_indexes -f data.sql
```
Avbryt vid första fel; kör inte restore-kommandon. Kontrollera att alla tre filer finns och att innehållets omfattning (inklusive Auth) är korrekt lokalt, inte genom att ladda upp dem. Spara SHA-256-kontrollsummor i samma krypterade mapp, notera datum, CLI-version, källcommit och status utan hemligheter. Rensa variabeln ur terminalsessionen och stäng terminalen. CLI-argument kan vara synliga för lokala processer medan kommandot körs; använd en betrodd dator, stäng andra användarsessioner. Stäng den krypterade volymen efter kopiering till en andra krypterad, separat förvaringsplats. Förvara krypteringslösenord separat i en säker lösenordshanterare; aldrig i repot. Kontrollera att reservkopian kan öppnas och att kontrollsummor matchar. Kontrollsummor visar filintegritet, inte att en backup är fullständig eller återställningsbar. Rapportera endast datum, metod, verifieringsstatus och eventuella fel utan data eller nycklar. Lokala osynkade webbläsarregistreringar omfattas inte av en serverdump. Behåll webbläsarprofilen, stäng flikarna och gör ingen rensning eller tvingad återställning.

## Kvarstående grindar

- Faktiska resultat från 48754637855 (inte antagna).
- Verklig lokal krypterad backup samt bekräftelse av datum och omfattning från appägaren; ingen riktig data i testmiljön.
- Eventuella avvikelser i restore-metoden måste utredas och testas separat.
- Godkänd incidentplan och granskarens uttryckliga tillstånd före sammanföring till main.
- Ingen ändring av produktionsdatabasen, betalmodell, appfunktioner eller godkänd säkerhetskod.

## Verifierad delrapport 2026-12-11

Appägaren återgav texten från produktionsprojektets Database Backups-sida: Free Plan does not include project backups. Automatiska kopior ingår alltså inte. Ingen tidigare manuell kopia har verifierats. Ingen uppgradering tillåts. Aviserat underhåll 15 december 15:15–16:15 enligt sidans visning; tidszon ej verifierad.

Actions 48754637855 avslutades med failure. Job 149878845380: installation, verklig uppgradering på samma origin med osynkade lokala och nyare molnregistreringar, två syntetiska konton, syntetisk PLUS-behörighet, logisk dump och SHA-256-kontroller passerade enligt logg. Återställning i separat lokal stack misslyckades: FAIL local logical restore. Detaljerad SQL-feltext sparades endast temporärt och rensades; exakt orsak är därför inte verifierad. Cleanup passerade. Strukturjämförelse, återställd Auth och RLS är ännu inte verifierade. Nästa steg: avgränsad syntetisk restore-diagnostik med säkert filtrerade felkategorier, utan att upprepa de tidigare 113 kontrollerna. Ingen produktionsbackup, merge eller publicering godkänd.

## 2K.3b – verifierad diagnostik, 2026-12-11

Run 48757744509, commit `3b0dbf44c0d2367f124f5e03a6f714074f10de62`, job 149889448679: synthetic seed, roles/schema/data dump and SHA-256 passed. Restore failed at stage=roles, SQLSTATE=42501, category=permission. Exact failing statement and role are not yet established. Cleanup reported success and no source/target Supabase containers or volumes remain. Restored Auth, rows, timestamps, RLS, PLUS and post-restore writes not verified. Diagnostic run did not rerun browser upgrade. Next: identify the specific denied role operation in synthetic-only environment before changing restore semantics. Do not ignore SQL errors. No real backup or publication authorized.

## 2K.3b – slutresultat 2026-12-11

Run 48760428589, job 149898607334, commit a4423d29a804b8c3b7ffb0cf566a838fdd047e22: success. Log verifies roles/schema/data dumps and hashes, equivalent role attributes and memberships including grantors before restore, matching app structure/constraints/triggers/RLS/effective grants, unchanged roles afterward, original synthetic account identities and logins, registrations/timestamps, isolation and entitlement restrictions, new authenticated write, and removal of local containers and volumes. Reviewer approved this scenario. Exact original GRANT target remains unknown; no further diagnostic run requested. Role replay is omitted only after catalog equivalence; password hashes and database-specific role settings are not included in comparison. Local stacks do not establish production equivalence. No production restore or new test run.

## 2K.3c – inventory and preparation

Read-only catalog queries and boolean presence checks, no row contents or secrets retrieved: public app tables user_app_state and user_plus_entitlements both RLS enabled; respectively four and one policies. Production includes DELETE policy absent from repository baseline (three policies). Export actual schema, not baseline alone. Auth users, identities, sessions and refresh_tokens tables present. No custom role outside checked system-role filter identified; no Edge Functions, Storage buckets/objects or Vault entries found. Vault extension exists. Auth configuration, database-specific role settings, managed-schema customizations and other project settings require separate local inventory; no claim of full production recovery. No real backup created yet.

Windows workflow, one step at a time: (1) check existing Docker, Supabase CLI, Node/npm and encrypted storage; no installs or purchases yet. (2) If missing, use official free CLI and Docker Personal only if eligible; confirm version and db dump --help, use the tested CLI where compatible. (3) Create local encrypted volume outside Git and cloud sync, preferably VeraCrypt or existing suitable encryption; verify free space and independent encrypted second location. (4) Enter connection details locally only and follow the three read-only dump commands above after verifying exact flags; do not reset passwords or run restore. (5) Verify exit status, file sizes, local schema/data coverage (including Auth and production DELETE policy), checksums and second copy; compare counts locally without sharing rows; capture sanitized pass/fail only. Separately record needed project settings securely locally. Keep credentials and full dumps out of ChatGPT and GitHub. Do not equate checksum success with production restore proof. App owner reports only tool availability first. No production connection from GitHub Actions. Publication remains blocked until real backup and reviewer approval.


## 2K.3d / 2K.3e – Release decision 2026-12-11

Reviewer conditionally approved only 2cb3175550584e9d1e3e412065f5c569cfb3b702. App owner explicitly approved the one-time exception to the independent backup requirement and controlled publication under 2K.3e, acknowledging remaining risks, on 2026-12-11. No actual production backup exists; future backup requirements remain unchanged. Old main 19563d93342568dfcf04093ce1053705cac4df32 has demonstrated weaker logout and local snapshot handling. Prior 104 isolated tests, nine browser groups, upgrade and isolated restore accepted; no reruns required. No schema, RLS, account or payment-model migration in approved diff. First startup may verify owner, recover local journal, pull, insert or conditionally update own state, merge or pause conflict, save sync metadata, copy older time reflections and normalize kitchen names; these may sync to cloud. Without independent backup cloud-wide loss or erroneous overwrite may be irrecoverable. Old tabs, storage loss and untested production states remain risks. Close old tabs without logout or clearing browser data; no production test writes, no automatic downgrade, stop development and preserve state on incident. Planned maintenance previously reported for Dec 15, not Dec 11; project ACTIVE_HEALTHY at preflight. Documentation isolated on test branch, not in release tree. Publication requires exact fast-forward with expected old main and read-only verification afterwards. No production data exported.

### Publication execution – 2026-12-11

Main fast-forward succeeded with force=false and expected old SHA; post-update comparison against approved SHA returned identical, zero differences. No production DB write or new test was initiated. Existing isolated workflow 48726500070 remains successful; it is not evidence of Pages deployment. No Pages build/deployment workflow was returned by the queried event filters. Direct public HTTP verification could not be completed: web retrieval unavailable and execution environment could not resolve app.malix.se. This is a verification limitation, not evidence that the site is down. Live deployment and non-destructive live file checks remain outstanding. No rollback, no next development area until reviewer resolves verification and gives final approval. No real user data accessed or exported.


### Final approval – 2K / 2K.3e (2026-12-11)

Reviewer explicitly approved the release and closed 2K. Developer independently read run 48769366536, job 149929232302: completed successfully, 58 MATCH records, HTTPS certificate validation and first-party byte equality, initial HTML main hidden/inert/aria-hidden, fresh browser login gate visible and main hidden/inert. No actual external API requests observed in browser check; route disallowed production API requests. Main comparison to 2cb3175550584e9d1e3e412065f5c569cfb3b702 is identical. Earlier outstanding live-file verification is resolved. Prior isolated 104 tests, nine browser groups, upgrade and isolated restoration remain accepted without rerun. Production RLS metadata previously verified five policies; no real user accounts used in live test. External Supabase SDK not byte-pinned or compared; no independent production backup. One-time owner exception applies only to this release, not future changes. No claim of complete risk elimination. Normal use permitted by reviewer. Next work: home history and accessibility on separate branch, no publication without review. Evidence: https://github.com/malixse-commits/malix-app/actions/runs/48769366536/job/149929232302
