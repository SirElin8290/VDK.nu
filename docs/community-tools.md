# Medlemsverktyg, advent 2026 och hallbesök

Navigationen samlar verktygen under Matcher, Min domarresa/Min hallresa, Gemenskap och Kunskap. Gamla direktlänkar behålls.

## Advent

24 tomma platser. Inga frågor, svarsalternativ eller facit är publicerade. Serverns klocka i Europe/Stockholm avgör tillgänglig dag; klienten kan inte skicka en egen klocka. GET öppnar ingenting. Endast uttryckligt POST på öppnad lucka sparar användarens öppning. Tidigare luckor får öppnas ikapp. Öppning är idempotent per användare, år och dag. Kalendern kontrollerar upplåsning var 30:e sekund men öppnar aldrig automatiskt.

Resultatlistans plats är förberedd; den redovisar inga poäng utan publicerade frågor. Framtida frågeinnehåll och facit ska lagras på servern, aldrig i exporterad offentlig JavaScript. Frågor och facit tas fram tillsammans med Sören innan quizets svarsfunktion och poängberäkning aktiveras.

## Hallbesök

Separat spectator_halls-tabell per medlem. Inga besök skrivs till dömda hallar. Granskad hallkatalog, Aktiva/Legends, karta och brons/silver/guld återanvänds. Delade besöksmärken kräver profilens befintliga uttryckliga delningsval.

## Dagens matcher

Den dagliga 03-hämtningen sparar numera även fullt tillsatta matcher i versionsmärkt lokal snapshot. Återbudsvyn filtrerar fortfarande bort matcher med två domare. Gamla snapshots visas inte som kompletta i dagens matcher. Importerad regional matchbank kompletterar datumurvalet. Sökning och filter körs lokalt; inga externa anrop utlöses av varje sökning. Källans aktualitet och ofullständighet visas. JAS/H18, förbundsserier, blå och grön ingår inte i denna distriktsfeed.
