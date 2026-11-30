# Medlemsverktyg, advent 2026 och hallbesök

Navigationen samlar verktygen under Matcher, Min domarresa/Min hallresa, Gemenskap och Kunskap. Gamla direktlänkar behålls.

## Advent

24 luckor, varav lucka 1–4 har godkänts. Frågebanken lagras i separata Cloudflare-hemligheter ADVENT_QUESTION_DAY_1 till ADVENT_QUESTION_DAY_24 (äldre ADVENT_QUESTIONS_JSON läses som reserv under övergången); den får inte läggas i det offentliga GitHub-repot, klientfiler eller testfixturer. Tester använder en fristående fiktiv bank.

Serverns klocka i Europe/Stockholm avgör tillgänglig dag. GET öppnar ingenting. Endast ett uttryckligt klick (POST) sparar öppningen per användare, år och dag. Tidigare luckor får öppnas ikapp. Endast ett bekräftat slutligt svar sparas per medlem/lucka; samma svar kan skickas igen utan dubbla poäng men ändring nekas.

Resultat per lucka publiceras tidigast nästa svenska kalenderdag. Resultat och egen publicerad poäng beräknas på svar mottagna före innevarande dags midnatt. Därmed kommer sena svar med först vid nästa dygnsskifte. Facit returneras endast efter resultatdatum och endast till den medlem som själv har låst sitt svar. Ingen cron krävs för dygnsgränsen. Kalendern läser om publicerat läge var 15:e sekund utan att automatiskt öppna någon lucka.

## Hallbesök

Separat spectator_halls-tabell per medlem. Inga besök skrivs till dömda hallar. Granskad hallkatalog, Aktiva/Legends, karta och brons/silver/guld återanvänds. Delade besöksmärken kräver profilens befintliga uttryckliga delningsval.

## Dagens matcher

Den dagliga 03-hämtningen sparar numera även fullt tillsatta matcher i versionsmärkt lokal snapshot. Återbudsvyn filtrerar fortfarande bort matcher med två domare. Gamla snapshots visas inte som kompletta i dagens matcher. Importerad regional matchbank kompletterar datumurvalet. Sökning och filter körs lokalt; inga externa anrop utlöses av varje sökning. Källans aktualitet och ofullständighet visas. JAS/H18, förbundsserier, blå och grön ingår inte i denna distriktsfeed.
