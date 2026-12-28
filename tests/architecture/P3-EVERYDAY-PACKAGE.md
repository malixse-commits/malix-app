# P3 vardag – versionspaket, första avgränsade kodsteg

Utgångspunkt: 2fff4d00a8fb0a924c1f25d2153c41701fbc88a2 (3/3 tidigare godkända lokala delprov).
Den tidigare servern och appstarten är oförändrade.

**Kod:** `everyday-package.cjs` verifierar den granskade källgenerationens
manifest, HTML, CSS och samtliga 60 programfiler före paketbildning. Paketet
bevarar 55 vardagsmoduler, tre dynamiska receptimporter och den befintliga
transaktionsmodulen. Det utesluter ordinarie molnkonfiguration,
molnkoordinatorn, gamla startskript och CDN-SDK. HTML-underlaget är inaktivt
och returneras som en textmall, inte som en webbsida. Paketet har ingen
extern route och kan inte initiera ett konto eller göra skrivningar.
Den granskade lokala transaktionsmonteringen är fortsatt begränsad till
loopback; den har inte öppnats för Render.

**Ny verifiering:** den riktade CI-sviten kontrollerar komplett, korrekt
versionspaket, frånvaro av ordinarie startkonfiguration, oföränderliga
verifierade bytes och säker stopp vid ofullständig eller blandad release.
Ingen databas eller extern tjänst behövs för dessa tester.

**Kvarstår innan en fungerande extern vardagskandidat:** en separat
P3-sessionbunden startkoordinator med syntetiskt, kontoisolerat testlager,
serverkontrollerade skrivvillkor, återkallad session, offline och
återställningskontroller. Paketet ensamt ger inte ett fungerande vardagsflöde.
P3-A1–A9 är inte avslutade genom detta arbete. Ingen extern driftsättning
eller ändring i tidigare godkänd kod, main, produktionen eller Render.
