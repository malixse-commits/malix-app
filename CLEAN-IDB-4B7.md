# 4B.7 – Mitt hem (isolerad appstart)
Bas: 91d7fba62368e37a0a257de4920c13af9d429246. Ingen aktivering i ordinarie appstart.

- `cleaning-square.js`: Dagens städning, En fyrkant i taget, avslut/reflektion, rum, veckoschema, intervall och prioritet; använder befintlig transaktionsprojektion i den isolerade starten. Standardvärden för visning sparas inte automatiskt.
- `cleaning-reflection-history-edit.js`: historikens separata kategorier, rättelser och äldre reflektioner använder samma post. CLEAN-003–005D:s befintliga modell, gruppering och paginering ändras inte.
- `cleaning-flex-log.js`: den gamla fristående vyn aktiveras inte i den transaktionella starten. Äldre activityLog läses fortsatt i den aktuella historiken.
- `storage-transaction.js`: separat städkommando, exakt läst version, befintlig kontobunden transaktion. Dagens FREE-ändringar begränsas till aktuell dag; struktur/historik kräver verifierad PLUS. Okända rotfält och oförändrade äldre fält bevaras. Samtidig ändring avvisas vid inaktuell version och ska läsas om före nytt försök. Konflikt mellan enheter använder befintlig molnkonfliktmodell, inte en ny automatisk sammanslagning av städposten.
- Översiktens och månadens läsare använder redan transaktionsprojektionen. Ingen ändring av produktregler eller layout beställd.
- Fullständiga appkontroller utökade med verklig navigation, rum, dagsuppgift, steg, historikredigering, historiska och okända fält, offline, synkronisering, omladdning, två flikar och FREE-kontobyte. Lokalt saknas fungerande webbläsarbinär och Docker; GitHub Actions behövs för faktisk webbläsar- och Supabase-verifiering.
- B4B2-01 och tidigare intermittent mat-timeout kvarstår separat. Fysiska mobiler och produktionsaktivering inte verifierade.
