// Festive copy only. Questions and answer keys remain private on the server.
export const adventPrologue='Snön faller utanför hallens höga fönster. Inne doftar det gran och varm choklad, och längs sargen väntar klubbor, paket och nyputsade skor. Tomten har parkerat släden och dragit på sig matchstället: i kväll möter Tomtarnas IF i rött Pepparkakornas IK i vitt. På läktaren trängs nissar och vänner medan domarna gör sig redo. Någon provar ett skott, någon knyter skorna och vid sekretariatet skramlar en burk pepparkakor. Snart ljuder visselpipan och årets julmatch kan börja. Här i kalendern väntar varje dag ett julklappstips med rim och en klurig regelfråga från den juliga innebandyvärlden.';
const rhymes=[
['Målvaktshjälm','När skotten kommer tätt och hårt,\nkan livet mellan stolparna bli svårt.\nNär bollen kommer farande med fart,\när skydd för näsan ganska smart.'],
['Målvaktströja','När bollen kommer i full fart,\nvill du stå redo för nästa start.\nMed denna på är du rätt klädd,\noch inför nästa skott beredd.'],
['Målvaktsbyxor','När du på knä ska rädda mål,\nbehövs ett plagg som slitaget tål.\nHär finns plats för skydd att bära,\nnär golvet kommer lite nära.'],
['Innebandystrumpor','De kommer alltid två och två,\noch före match ska båda på.\nDe följer dig när du tar fart,\nfrån första steget vid matchens start.'],
['Innebandyklubba','Med denna kan du skjuta hårt,\nmen sikta rätt kan vara svårt.\nDen följer med i varje pass,\npå planen får du visa klass.'],
['Innebandyskaft','Här får du något för din kraft,\nden långa delen kallas skaft.\nEtt blad behövs att sätta på,\nsen kan du ut på planen gå.'],
['Innebandyblad','Här får din klubba något nytt,\nnär det gamla blivit bytt.\nDu böjer det på eget sätt,\nmen hooken måste vara rätt.'],
['Visselpipa','Du blåser till, det hörs ett ljud,\noch spelet stannar på ditt bud.\nDu behöver inte ropa mer,\nnär alla hör signalen du ger.'],
['Rött kort','Det här är litet, tunt och rött,\noch visas inte för att någon blivit trött.\nNär det får lämna fickans vrå,\nfår spelaren lämna planen då.'],
['Domarkläder','När andra väljer sida här,\nska du stå fri i det du bär.\nI dessa är du rätt klädd,\nför nästa match är du beredd.'],
['Innebandyskor','När du ska vända och ta fart,\när grepp om golvet ganska smart.\nDe hjälper dig att stadigt stå,\nnär matchen snabbt ska rulla på.'],
['Innebandymål','Här finns ett nät som fångar boll,\nmen jag kan inte hålla noll.\nDet jobbet får din målvakt ta,\nmedan skytten hoppas att det går bra.'],
['Innebandysarg','Jag står runt planen, bit för bit,\noch får ta emot en hel del slit.\nDu kan slå bollen hit till mig,\noch få en pass tillbaka till dig.'],
['Taktiktavla','Här kan du rita varje drag,\noch visa planen för ditt lag.\nMen när du ritat färdigt här,\nska spelarna förstå vad pilarna är.'],
['Svettband','När svetten rinner på din kind,\noch nästan gör dig tillfälligt blind,\nkan detta hjälpa med ett drag,\nså ser du åter boll och lag.'],
['Hårband','När luggen hänger framför din blick,\noch kommer tillbaka på ett litet kick,\nkan detta hålla håret på sin plats,\nså du kan se när skytten tar sats.'],
['Pulsklocka','Jag räknar när ditt hjärta slår,\noch följer varje steg du går.\nMen om ditt domslut varit rätt,\nkan jag inte mäta på mitt sätt.'],
['Headset','Du hör kollegans röst så klar,\noch kan ge ett lugnt och tydligt svar.\nNär ni står långt ifrån varann,\nnår orden ändå fram minsann.'],
['Spotify-lista','Här finns musik till varje steg,\nsom väcker kroppen när den känns seg.\nTryck på spela, låt rytmen gå,\nså kan uppvärmningen börja då.'],
['Innebandyboll','Jag har många hål men ingen hatt,\noch den som jagar mig kan snart bli matt.\nNär jag får vila i ett nät,\nhar någon skjutit ganska rätt.'],
['Klubbag','När du ska resa till en hall,\nfår klubborna följa med i alla fall.\nHär bär du dem på ett smidigt sätt,\noch håller reda på dem ganska lätt.'],
['Vattenflaska','När du har sprungit dig riktigt varm,\noch svetten rinner längs din arm,\nkan du få vatten här av mig,\nså ta en klunk och svalka dig.'],
['Knäskydd','När golvet kommer nära dig,\nkan du få lite hjälp av mig.\nJag dämpar stöten mot ditt knä,\nnär du får landa på hårt trä.'],
['Målvaktshandskar','För händerna finns dessa två,\nsom du före matchen kan dra på.\nDe följer med i varje kast,\noch hjälper dig att hålla fast.']
];
export function adventRhyme(day){const n=Math.max(1,Math.min(24,Number(day)||1));const [title,text]=rhymes[n-1];return {day:n,title,text};}
