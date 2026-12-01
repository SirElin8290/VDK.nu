// Story only: no question text or answer keys belong in public assets.
export const adventPrologue='Snön ligger djup utanför hallen. Tomtarnas IF i rött och Pepparkakornas IK i vitt samlas till årets julmatch. Men julstjärnan över mittpunkten har slocknat. På sekretariatsbordet ligger ett brev: ”24 ögonblick. 24 beslut. Visselpipan är din.”';
const chapters=[
['Ett brev vid sargen','Du viker ihop brevet. På läktaren tystnar bjällrorna när bollen sätts i spel. Julstjärnans första strimma sveper över planen: vad händer om matchen tar just den här vägen?'],
['Sekretariatets önskelista','Sekreteraren skjuter undan en burk pepparkakor och drar fram sitt protokoll. ”Här gäller det att hålla ordning”, viskar hon. Från julstjärnan faller en ny gnista.'],
['En plats vid bordet','Tomtemor har kommit med varm choklad till sekretariatet. Någon pekar på protokollet, någon annan på planen. I den här hallen är det inte bara bollen man behöver följa.'],
['Klockmakarens besök','En liten nisse putsar glaset på matchklockan. ”Alla sekunder ser likadana ut”, säger han. ”Men det betyder inte att de berättar samma sak.” Sedan slocknar hans ficklampa.'],
['Ett sus på läktaren','Publiken reser sig som en våg. En tomteluva ramlar ner över sargen och fångas upp innan den når planen. Bakom dig börjar julstjärnan surra igen.'],
['Chokladen får vänta','I korridoren står muggarna redan framdukade. Men ingen lämnar hallen. Klockan, bollen och visselpipan verkar ha var sin uppfattning om när det är dags att vila.'],
['Linjalnissen','Materialförvaltaren bär fram en liten väska och lägger den på bordet. På locket står det ”Mät två gånger”. Lagkaptenerna närmar sig från varsitt håll.'],
['Alla håller andan','Trumman på läktaren tystnar. En ensam bjällra klirrar till i taket. ”Vänta nu”, säger någon bakom båset. Ingen vet riktigt vem som sa det.'],
['Vägen genom hallen','Bollen vandrar mellan klubborna och julstjärnans ljus följer den över golvet. Du tar några snabba steg för att få fri sikt. Något är på väg att hända.'],
['Skon vid bänken','En nisse vid materialbänken har knutit rosetter på alla reservskor. ”Man vet aldrig när de behövs”, säger han nöjt. På planen fortsätter Julmatchen.'],
['En oväntad studs','Bollen studsar och det glimmar till mellan golvbrädorna. På läktaren börjar två pepparkaksbagare diskutera så ivrigt att de glömmer bort sina kaffemuggar.'],
['Bindeln med guldkant','I omklädningsrummet hänger en kaptensbindel med en liten julstjärna broderad på insidan. ”Den där bär man med ansvar”, säger hallvärden när du passerar.'],
['Ett enda steg','Snön virvlar mot fönstren. Du ser hur ljuset från julstjärnan stannar vid en av linjerna på golvet. Sedan rullar bollen vidare och du måste flytta blicken.'],
['Vid mittlinjen','Hallvärden har rätat till granen, publiken har satt sig och spelarna samlas igen. Tomtarnas och Pepparkakornas lagkaptener tycks fortfarande ha mycket att prata om.'],
['En plats på bänken','En mössa, ett par handskar och en hopvikt handduk ligger på utvisningsbänken. Sekretariatets nisse räknar platserna en gång till. ”Det här ordnar vi”, säger han.'],
['Ännu ett försök','Någon har hängt en lyckobringande pepparkaka på dörren till hallen. Den får sitta kvar. Här inne räknar spelarna sina steg och publiken sina andetag.'],
['Klangen från stolpen','En ren utanför fönstret lyfter på huvudet när det klingar från planen. Julstjärnan blixtrar till, som om den vill att du ska titta lite extra noga.'],
['En fulltecknad önskelista','Sekretariatets papper ligger i prydliga högar. Rött bläck, vitt papper, guldfärgade gem. Det finns gott om julstämning, men du har ett domslut att reda ut först.'],
['Mitt i händelserna','Du hinner precis vända dig när bollen kommer genom hallen. ”Se upp!” ropar någon. Julstjärnan surrar ovanför dig; den här gången står du verkligen mitt i berättelsen.'],
['Tiden under granen','Under läktargranen ligger ett paket märkt ”Öppnas senare”. Nissen som vaktar det tittar omväxlande på paketet och matchklockan. Sedan skakar han på huvudet och ler.'],
['Materialnisse på språng','Materialnissen har ordnat klubborna efter längd och skorna efter storlek. Det var fint så länge det varade. Nu tar han ett djupt andetag och skyndar fram mot sargen.'],
['Ett oväntat klädbyte','På en krok hänger en extra målvaktströja. Den har fått sällskap av en tomteluva som absolut inte hör till matchutrustningen. Du hör ett förvånat skratt från båset.'],
['Kvällen före avgörandet','Nästan hela julstjärnan lyser nu. Vid sekretariatet ligger det sista oanvända guldfärgade gemet. Lagkaptenerna kommer fram och du gör plats vid bordet.'],
['Matchen som inte ville ta slut','Julaftonsljuset faller in genom hallens höga fönster. Julstjärnan väntar på sitt sista ögonblick. Du tar visselpipan i handen. En sista gång får du följa vad som händer på planen.']
];
export function adventChapter(day){const n=Math.max(1,Math.min(24,Number(day)||1));const [title,text]=chapters[n-1];return {day:n,title,text};}
export const adventStoryNote='Julstjärnan vrider ibland tillbaka klockan: luckorna visar 24 möjliga förlopp i samma magiska julmatch. Spelreglerna är alltid verkliga.';
