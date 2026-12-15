// 3I: restore the exact recipe-specific table from 047278c; no generic defaults or old personal nutrient cards.
(() => {
  if(typeof recipes==='undefined'||!Array.isArray(recipes))return;
  const exactOverrides={
    'risgryn':{
      servings:4,time:240,prepTime:5,cookTime:235,
      ingredients:[
        '4 dl grötris',
        '7,5 dl vatten',
        '9 dl mjölk',
        '50 g smör',
        '2 msk socker',
        '1 kanelstång',
        '1 tsk salt',
        '1–2 dl grädde'
      ],
      steps:[
        'Häll grötris, vatten, mjölk, smör, socker, kanelstång och salt i slowcookern.',
        'Tillaga på låg värme i cirka 4 timmar. Rör om då och då och fyll på med mer mjölk om gröten verkar bli torr.',
        'Rör ner 1–2 dl grädde mot slutet och låt gröten stå kvar tills grädden blivit varm.',
        'Stäng av innan gröten blivit för tjock – den fortsätter att tjockna efteråt.'
      ],
      tip:'Stäng av innan gröten känns helt färdigtjock – den fortsätter att tjockna efteråt.',
      doneness:'Gröten är klar när riset är mjukt och gröten är krämig men fortfarande lite lös. Stäng av innan den blir för tjock – den fortsätter att tjockna efteråt.'
    },
    'kebab-ris':{
      doneness:'Kebaben är klar när den är ordentligt genomvarm.'
    },
    'pastacapri':{
      servings:4,time:30,prepTime:10,cookTime:20,
      ingredients:[
        '320 g pasta',
        '400 g benfri kotlett',
        '1 lök',
        'svartpeppar efter smak',
        'basilika efter smak',
        'oregano efter smak',
        '3 dl Tomatsås à la Malix',
        'en skvätt grädde – valfritt'
      ],
      steps:[
        'Koka pastan.',
        'Skär den benfria kotletten i mindre bitar eller strimlor och stek den.',
        'Tillsätt lök och låt den mjukna. Krydda med svartpeppar, basilika och oregano.',
        'Häll på Tomatsås à la Malix och låt såsen gå ihop. Tillsätt en skvätt grädde om du vill ha en mildare och krämigare sås.',
        'Vänd ihop med pastan och servera.'
      ],
      swaps:'Tomatsås à la Malix är basen. En skvätt grädde är valfritt om du vill ha en mildare och krämigare sås.',
      tip:'Tomatsås à la Malix är grunden i Pasta Capri. Tillsätt en skvätt grädde om du vill runda av smaken.'
    },
    'pastamexicana':{
      ingredients:[
        '320 g pasta',
        '400 g Tomatsås à la Malix',
        '600 g fläskkött eller nötkött i bitar',
        '1 lök i bitar',
        '2 paprikor i bitar',
        '2 vitlöksklyftor',
        'chili efter smak',
        'svartpeppar efter smak',
        '1 buljongtärning',
        'majs – om du vill'
      ],
      steps:[
        'Koka pastan.',
        'Skär köttet i bitar och bryn det.',
        'Lägg i lök och paprika i bitar och stek vidare. Tillsätt rikligt med vitlök, chili och svartpeppar.',
        'Häll på Tomatsås à la Malix. Smula ner buljongtärningen och rör om. Lägg i majs om du vill.',
        'Låt allt puttra ihop och servera med pastan.'
      ]
    },
    'ugnsomelett-malix':{
      ingredients:[
        '4 ägg',
        '3 dl mjölk',
        '1 msk Maizena/majsstärkelse för glutenfri variant – eller 1½ msk vetemjöl om du tål gluten',
        '½ tsk salt',
        'svartpeppar efter smak',
        '1 msk smör till formen'
      ],
      steps:[
        'Sätt ugnen på cirka 200 grader och smörj en ugnsform.',
        'Värm mjölken. Gör en slät redning av 1 msk Maizena/majsstärkelse och lite kall mjölk för glutenfri variant – eller 1½ msk vetemjöl om du tål gluten. Vispa ner redningen i den varma mjölken och låt koka upp under omrörning. Ta kastrullen från värmen.',
        'Låt mjölkblandningen svalna något. Vispa upp äggen försiktigt med salt och peppar.',
        'Vispa ner mjölkblandningen i äggen.',
        'Häll i formen och grädda tills omeletten har stannat och blivit luftig.'
      ]
    },
    'veg-biffar':{
      servings:4,time:30,prepTime:10,cookTime:20,
      ingredients:[
        '690 g vita bönor, avrunnen vikt',
        '1 ägg',
        '2 msk potatismjöl',
        '1 msk spiskummin',
        '1 klyfta vitlök, krossad',
        'salt efter smak',
        'svartpeppar efter smak',
        'tzatziki till servering'
      ],
      steps:[
        'Spola hastigt av bönorna med kallt vatten och låt dem rinna av.',
        'Mixa bönorna i en matberedare eller med stavmixer.',
        'Tillsätt spiskummin, den krossade vitlöken, ägget och potatismjölet. Smaka av med salt och svartpeppar.',
        'Klicka ut rejäla matskedar av smeten i en het stekpanna och stek biffarna minst 4–5 minuter per sida.'
      ],
      serving:'Servera bönbiffarna nystekta med tzatziki.',
      tip:'Tzatziki finns som eget recept i appen.',
      doneness:'Biffarna är klara när de är genomvarma och har fått fin stekyta på båda sidor.'
    },
    'potatissallad-varm':{
      servings:4,time:25,prepTime:10,cookTime:15,
      ingredients:['cirka 800 g kokt potatis','1 rödlök','1 msk dijonsenap','cirka 2 msk olja','vinäger – lite i taget efter smak','örter','salt efter smak','svartpeppar efter smak'],
      steps:['Koka/dela potatisen och använd den varm eller ljummen.','Skiva rödlöken.','Blanda senap och olja och smaka fram vinägern lite i taget.','Vänd försiktigt ihop potatisen med dressingen, löken och örterna.'],
      serving:'Servera varm eller ljummen till fisk, kyckling eller bönbiffar.',
      tip:'Tillsätt vinägern lite i taget och smaka dig fram.'
    },
    'dillkött':{
      servings:4,time:120,prepTime:20,cookTime:100,
      ingredients:[
        'cirka 600 g grytkött',
        'morötter',
        '1 gul lök',
        'vatten och buljong till kokningen',
        'dill efter smak',
        'ättika – lite i taget efter smak',
        'Maizena/majsstärkelse till redning',
        'lite kallt vatten till redningen',
        'grädde – valfritt',
        'salt efter smak',
        'svartpeppar efter smak',
        'kokt potatis till servering'
      ],
      steps:[
        'Skala lök och morötter och skär dem.',
        'Lägg kött, lök och morötter i en gryta med vatten och buljong. Låt sjuda tills köttet är riktigt mört.',
        'Spara kokspadet och använd det som grund till såsen.',
        'Gör såsen av kokspadet. Grädde är valfritt.',
        'Rör ut Maizena i lite kallt vatten. Tillsätt redningen lite i taget och låt såsen koka upp.',
        'Smaksätt med dill. Tillsätt ättika lite i taget och smaka mellan gångerna. Smaka av med salt och svartpeppar.',
        'Lägg tillbaka kött och grönsaker och låt allt bli varmt tillsammans.'
      ],
      serving:'Servera med kokt potatis.',
      tip:'Smaka dig fram med ättikan. Börja med lite och tillsätt mer efter hand.',
      doneness:'Dillköttet är klart när köttet är riktigt mört, morötterna är mjuka, såsen är sammanhållen och smaken av dill och ättika är balanserad.'
    },
    'kottgrotta':{
      ingredients:[
        'efter behov: köttfärssmet',
        '200 g pikant- eller vitlöksfärskost/flødeost',
        '1 paket bacon',
        'valfri mängd valfria tillbehör'
      ]
    },
    'kalops':{
      servings:4,time:135,prepTime:15,cookTime:120,
      ingredients:[
        'cirka 600 g grytbitar av nötkött','1 gul lök','2–3 morötter','5 dl vatten','1 buljongtärning',
        'lite extra vatten vid behov under kokningen','8–10 hela kryddpepparkorn','2 lagerblad',
        'salt efter smak','svartpeppar efter smak','cirka 1–1,5 msk Maizena/majsstärkelse','lite kallt vatten till redningen'
      ],
      steps:[
        'Skala och hacka löken. Skala morötterna och skär dem i bitar.',
        'Bryn köttet tillsammans med löken så att köttet får färg.',
        'Lägg ner morötterna. Tillsätt 5 dl vatten, buljongtärningen, kryddpepparkornen och lagerbladen.',
        'Låt kalopsen sjuda under lock på låg värme i cirka 1½–2 timmar, tills köttet är riktigt mört. Kontrollera grytan ibland och tillsätt lite extra vatten om det behövs.',
        'När köttet är mört, smaka av med salt och svartpeppar.',
        'Rör ut Maizena i lite kallt vatten. Rör ner redningen lite i taget i grytan tills såsen har den konsistens du vill ha. All redning behöver inte användas.',
        'Låt kalopsen koka upp efter redningen. Kontrollera konsistensen och smaka av en sista gång.'
      ],
      serving:'Servera kalopsen med kokt potatis och rödbetor.',
      tip:'Låt köttet bestämma tiden. Efter ungefär 1½ timme kan man börja känna efter. Är köttet fortfarande segt får kalopsen sjuda vidare. Tillsätt lite mer vatten om det behövs.',
      doneness:'Kalopsen är klar när köttet är riktigt mört, morötterna är mjuka och såsen är lätt redd och sammanhållen.'
    },
    'kycklingmalix':{
      servings:4,time:45,prepTime:15,cookTime:30,
      ingredients:[
        '600 g kycklingfilé','cirka 1 dl Maizena/majsstärkelse','lite extra Maizena vid behov','rikligt med olja till tillagningen',
        '1 hel burk färdig satésås/jordnötssås','cirka 2,5 dl kokosgrädde','cirka 2 nävar jordnötter, grovt hackade',
        '1 förpackning grönkål eller svartkål','1 paket bacon','vitpeppar efter smak','salt endast vid behov'
      ],
      steps:[
        'Skär kycklingfilén i mindre strimlor. Lägg cirka 1 dl Maizena på en tallrik. Vänd och gnid in kycklingstrimlorna i Maizenan så att alla bitar får ett ordentligt lager. Använd lite extra Maizena om det behövs.',
        'Skär baconet i bitar och stek det i en panna. Låt baconet få färg och släppa sitt fett. Lägg grönkålen eller svartkålen i samma panna och stek tillsammans tills kålen har mjuknat men fortfarande har lite struktur. Krydda med vitpeppar. Smaka innan du eventuellt tillsätter salt. Ställ åt sidan och håll varmt.',
        'Värm den färdiga satésåsen tillsammans med cirka 2,5 dl kokosgrädde i en kastrull. Grovhacka cirka två nävar jordnötter, rör ner dem och låt såsen bli genomvarm. Håll den varm på låg värme.',
        'Hetta upp rikligt med olja i en stekpanna, nästan som vid grundfritering. Tillaga kycklingen i omgångar så att pannan inte blir överfull.',
        'Stek kycklingstrimlorna tills de har fått en krispig yta och är helt genomstekta. Ta upp den färdiga omgången och lägg åt sidan medan nästa tillagas.',
        'Servera den nygjorda krispiga kycklingen tillsammans med den varma jordnötssåsen och grönkålen eller svartkålen med bacon.'
      ],
      serving:'Servera den nygjorda krispiga kycklingen tillsammans med den varma jordnötssåsen och grönkålen eller svartkålen med bacon.',
      swaps:'Vill du ha kålen mer såsig kan du tillsätta cirka 1–2 dl grädde när kålen har stekt tillsammans med baconet. Låt grädden koka ihop en kort stund med kålen och baconet.',
      tip:'Stek kycklingen i omgångar. Fyller du pannan med för mycket kyckling på en gång blir det svårare att få den krispiga ytan. Låt hellre varje omgång få ordentligt med plats.',
      doneness:'Kycklingen ska vara krispig utanpå och helt genomstekt. Jordnötssåsen ska vara varm och sammanhållen, och kålen ska ha mjuknat men fortfarande ha lite struktur.'
    },
    'stektkalbacon':{
      servings:4,time:20,prepTime:5,cookTime:15,
      ingredients:['1 förpackning grönkål eller svartkål','1 paket bacon','vitpeppar efter smak','salt endast vid behov'],
      steps:[
        'Skär baconet i bitar.',
        'Stek baconet i en stekpanna tills det börjar få färg och har släppt sitt fett.',
        'Lägg grönkålen eller svartkålen i samma panna. Stek kålen tillsammans med baconet och låt den ta smak av baconfettet.',
        'Fortsätt steka tills kålen har mjuknat men fortfarande har lite struktur.',
        'Krydda med vitpeppar. Smaka innan du tillsätter salt – baconet ger redan mycket sälta.'
      ],
      serving:'Servera varmt som tillbehör till många olika rätter.',
      swaps:'Vill du ha kålen mer såsig kan du tillsätta cirka 1–2 dl grädde. Låt grädden koka ihop en kort stund med kålen och baconet.',
      tip:'Smaka innan du saltar. Baconet ger både fett, smak och sälta till kålen, så ofta behövs inget extra salt alls.',
      doneness:'Kålen ska ha mjuknat men fortfarande ha lite struktur, och baconet ska vara stekt och ha fått färg. Gör du den såsiga varianten ska grädden ha kokat ihop med kålen och baconet.'
    },
    'köttfärspaj':{
      servings:4,
      time:85,
      prepTime:20,
      cookTime:35,
      ingredients:[
        '2,5 dl glutenfri mjölmix, till exempel Leilas',
        '1 krm salt',
        '125 g smör',
        '2 msk kallt vatten, lite mer vid behov',
        '500 g köttfärs',
        '1 st gul lök, hackad',
        '1 msk tomatpuré',
        '1 buljongtärning, gärna umami',
        '1 dl mjölk',
        'cirka 1,5 msk majsstärkelse',
        'svartpeppar efter smak',
        'salt vid behov efter avsmakning',
        '2 st tomater, skivade',
        '1 st gul lök, skuren i tunna ringar',
        'cirka 75 g riven ost'
      ],
      steps:[
        'Blanda glutenfri mjölmix och salt. Arbeta in smöret. Tillsätt 2 msk kallt vatten och arbeta snabbt ihop till en deg. Om degen fortfarande är för smulig, tillsätt bara lite mer vatten tills den precis går ihop. Låt vila kallt i minst 30 minuter.',
        'Sätt ugnen på 200 °C över-/undervärme. Tryck ut degen i en pajform och nagga botten. Förgrädda cirka 10 minuter.',
        'Stek köttfärsen tillsammans med den hackade löken. Rör ner tomatpuré och buljongtärning. Krydda med svartpeppar och smaka av med salt först efter att buljongen kommit i.',
        'Rör ut majsstärkelsen i mjölken. Häll ner blandningen i köttfärsen och låt fyllningen tjockna. Den ska vara sammanhållen och krämig, inte rinnig.',
        'Lägg köttfärsfyllningen i det förgräddade pajskalet.',
        'Lägg på skivade tomater och lökringar. Strö över den rivna osten.',
        'Grädda ytterligare cirka 20–25 minuter, tills pajskalet är färdiggräddat och osten har smält och fått fin färg.'
      ],
      oven:'200 °C över-/undervärme',
      tip:'Paj är bra matlådemat och smakar gott även dagen efter.',
      serving:'Servera gärna köttfärspajen med en grönsallad eller pizzasallad.',
      timeNote:'30 minuters vilotid för pajdegen ingår i totaltiden.',
      doneness:'Pajen är klar när pajskalet är färdiggräddat, fyllningen är varm och fast och osten har smält och fått fin färg.'
    },
    'spenatpaj':{
      servings:4,
      time:90,
      prepTime:20,
      cookTime:40,
      ingredients:[
        '2,5 dl glutenfri mjölmix, till exempel Leilas',
        '1 krm salt',
        '125 g smör',
        '2 msk kallt vatten, lite mer vid behov',
        '300 g spenat – färsk eller fryst fungerar',
        '150 g fetaost',
        '1 st gul lök',
        '3 st ägg',
        '2,5 dl mjölk',
        'krydda efter smak'
      ],
      steps:[
        'Blanda glutenfri mjölmix och salt. Arbeta in smöret. Tillsätt 2 msk kallt vatten och arbeta snabbt ihop till en deg. Om den fortfarande är för smulig, tillsätt bara lite mer vatten tills den precis går ihop. Låt vila kallt i minst 30 minuter.',
        'Sätt ugnen på 200 °C över-/undervärme. Tryck ut degen i en pajform och nagga botten. Förgrädda cirka 10 minuter.',
        'Hacka löken och fräs den tillsammans med spenaten. Färsk spenat får sjunka ihop. Fryst spenat ska bli genomvarm och överflödig vätska ska få ånga bort. Krydda efter smak.',
        'Fördela spenat och lök i pajskalet och smula över 150 g fetaost.',
        'Vispa ihop 3 ägg och 2,5 dl mjölk och häll äggstanningen jämnt över fyllningen.',
        'Grädda cirka 25–30 minuter, tills äggstanningen har stannat även i mitten och pajen fått fin färg.'
      ],
      oven:'200 °C över-/undervärme',
      serving:'Servera gärna med en enkel grönsallad eller pizzasallad.',
      tip:'Både färsk och fryst spenat fungerar. Använder du fryst spenat, låt överflödig vätska ånga bort så att pajen inte blir blöt.',
      timeNote:'30 minuters vilotid för pajdegen ingår i totaltiden.',
      doneness:'Pajen är klar när äggstanningen har stannat även i mitten, pajskalet är färdiggräddat och pajen har fått fin färg.'
    },
    'malix-appelpaj-pa-en-hoft':{
      servings:4,
      time:50,
      prepTime:15,
      cookTime:35,
      ingredients:[
        'ca 300 g smör',
        'ca 1,5 dl socker',
        'rikligt med havregryn',
        'glutenfritt mjöl, lite i taget tills degen går ihop',
        'vaniljsocker om du vill',
        'kokos om du tycker om det',
        '5–6 äpplen, beroende på storlek och vad du har hemma',
        'kanel efter smak',
        'socker efter smak'
      ],
      oven:'175 °C över-/undervärme',
      serving:'Gott som det är eller med vaniljsås, glass eller grädde.',
      tip:'Ser äpplena lite tråkiga ut? Gör en paj av dem. De behöver inte vara perfekta för att bli goda i en paj.',
      swaps:'Päron kan användas ungefär som äpplen med kanel och lite socker efter smak, men päronen ska fortfarande vara fina och fräscha. För blåbär eller rabarber används så mycket att det blir ett ordentligt lager. Sockra efter smak. Vid saftig fyllning används lite potatismjöl.',
      steps:[
        'Sätt ugnen på 175 °C över-/undervärme.',
        'Smält smöret i en kastrull.',
        'Blanda ner socker och rikligt med havregryn. Tillsätt glutenfritt mjöl lite i taget tills allt går ihop till en mjuk deg som går att platta ut. Degen ska hålla ihop men inte bli hård. Tillsätt vaniljsocker och kokos om du vill.',
        'Tryck ut en del av degen i botten av pajformen. Spara resten till toppen.',
        'För äppelversionen: skala och klyfta 5–6 äpplen. Lägg dem i en påse med kanel och socker efter smak och skaka så att äppelbitarna täcks. Fördela över pajbotten.',
        'För blåbär/rabarber: fördela fyllningen över botten och sockra efter smak. Pudra potatismjölet lätt över fyllningen. Lägg potatismjölet i en tesil och sikta ett tunt, jämnt lager över bären eller rabarbern.',
        'Lägg, tryck eller smula resten av degen över fyllningen.',
        'Grädda mitt i ugnen cirka 30–45 minuter. Låt framför allt färgen avgöra när pajen är färdig.'
      ],
      doneness:'Pajen är klar när pajskalet och degen ovanpå har blivit gyllenbruna. Fyllningen ska vara varm och inte safta sig alltför mycket.'
    },
    'fruktsoppa-klassisk':{
      servings:4,
      time:40,
      prepTime:10,
      cookTime:30,
      ingredients:[
        '250 g blandad torkad frukt, till exempel katrinplommon, aprikoser, russin och äpple',
        '1,25 liter vatten',
        '1 kanelstång',
        'socker efter smak',
        'cirka 2 msk potatismjöl',
        'lite kallt vatten till redningen'
      ],
      doneness:'Fruktbitarna ska vara mjuka men fortfarande finnas kvar. Vätskan ska vara lätt redd, simmig och krämig – inte mixad och inte tjock som kräm.'
    },
    'gulaschsoppa':{
      time:90,
      prepTime:15,
      cookTime:75,
      ingredients:[
        '500 g nötkött i grytbitar – eller',
        '500 g köttfärs',
        '800 g potatis',
        '2 st paprika',
        '1 st gul lök',
        '2 st vitlöksklyftor',
        '400 g tomat',
        '1 tsk paprikapulver',
        '5 dl buljong'
      ],
      steps:[
        'Bryn nötköttet och löken. Använder du köttfärs, bryn färsen tills den är genomstekt.',
        'Tillsätt paprika, kryddor och tomat.',
        'Häll på buljongen. Använder du nötkött i grytbitar, låt köttet sjuda tills det börjar bli mört innan potatisen läggs i. Använder du köttfärs kan potatisen läggas i direkt.',
        'Koka tills potatisen är mjuk och, om du använder grytbitar, köttet är mört.'
      ],
      doneness:'Potatisen ska vara mjuk. Använder du nötkött i grytbitar ska köttet vara genomlagat och mört. Använder du köttfärs ska färsen vara helt genomstekt.'
    },
    'brödpudding-mat':{
      time:35,
      prepTime:10,
      cookTime:25,
      ingredients:[
        '8 skivor torrt bröd',
        '4 st ägg',
        '3 dl mjölk',
        '150 g ost',
        'cirka 2–3 dl tomat eller andra grönsaker'
      ],
      steps:[
        'Riv eller bryt brödet i mindre bitar och lägg det i en ugnsform.',
        'Fördela ost och tomat eller andra grönsaker över brödet. Låt mycket blöta grönsaker rinna av först.',
        'Vispa ihop ägg och mjölk och häll äggstanningen jämnt över brödet.',
        'Gratinera tills äggstanningen har stannat även i mitten och ytan fått lite färg.'
      ],
      doneness:'Brödpuddingen är klar när äggstanningen har stannat även i mitten och ytan fått lite färg.'
    },
    'pasta-tonfisk':{
      time:20,
      prepTime:5,
      cookTime:15,
      ingredients:[
        '320 g pasta',
        '1 burk tonfisk, avrunnen',
        '1 st citron',
        '2 st vitlöksklyftor',
        '2 dl crème fraîche eller tjock yoghurt',
        '250 g ärtor'
      ],
      steps:[
        'Koka pasta och ärtor.',
        'Rör ihop tonfisk med citron, vitlök och crème fraîche eller yoghurt.',
        'Vänd ner den varma pastan och ärtorna i tonfiskblandningen.',
        'Smaka av med peppar.'
      ],
      doneness:'Pastan och ärtorna ska vara kokta och allt ska vara jämnt blandat till en krämig pasta.'
    },
    'tonfiskmacka':{
      time:10,
      prepTime:10,
      cookTime:0,
      ingredients:[
        '2 burkar tonfisk, avrunna',
        '1 dl tjock yoghurt – eller',
        '0,5 dl majonnäs',
        '0,5 st citron',
        'gurka eller sallad till topping',
        '8 skivor bröd'
      ],
      steps:[
        'Låt tonfisken rinna av och blanda den med yoghurt eller majonnäs och saften från citronen.',
        'Fördela tonfiskröran på brödet.',
        'Toppa med gurka eller sallad.'
      ],
      doneness:'Röran ska vara jämnt blandad och krämig men inte rinnig.'
    },
    'carbonara':{
      time:25,
      prepTime:10,
      cookTime:15,
      ingredients:[
        '320 g pasta',
        '1 st gul lök',
        '200 g bacon',
        '2 dl grädde',
        '2 st ägg',
        '0,5 tsk svartpeppar',
        '100 g parmesan'
      ],
      steps:[
        'Koka pastan enligt anvisningen på förpackningen.',
        'Hacka löken och skär baconet i bitar. Stek lök och bacon i en stor stekpanna tills löken mjuknat och baconet fått färg.',
        'Vänd ner den kokta pastan i stekpannan. Häll över grädden, tillsätt svartpeppar och låt allt bli varmt.',
        'Vispa upp äggen lätt och rör ner dem i pastan. Fortsätt röra på svag värme tills ägget har tillagats och såsen blivit lätt grynig och krämig.',
        'Ta från värmen och strö över parmesan.'
      ],
      tip:'Spara lite pastavatten och späd med en skvätt om carbonaran blir för tjock.',
      swaps:'Parmesan kan bytas mot annan lagrad hårdost.',
      doneness:'Carbonaran är klar när allt är genomvarmt, ägget har tillagats och grädden och ägget bildat en lätt grynig, krämig sås runt pastan.'
    },
    'pastamurklor':{
      time:30,
      prepTime:10,
      cookTime:20,
      ingredients:[
        '320 g pasta',
        '1 burk konserverade murklor, väl avrunna',
        '1 st gul lök',
        '1–2 st vitlöksklyftor',
        '2–3 dl grädde',
        'cirka 75 g Riddarost eller parmesan',
        'grovkornig svartpeppar efter smak',
        'salt efter smak'
      ],
      steps:[
        'Koka pastan enligt anvisningen på förpackningen.',
        'Hacka lök och vitlök och låt murklorna rinna av ordentligt.',
        'Stek lök, vitlök och murklor i en stor stekpanna.',
        'Vänd ner den färdigkokta pastan och tillsätt först cirka 2 dl grädde.',
        'Krydda med salt och grovkornig svartpeppar. Tillsätt mer grädde vid behov, upp till cirka 3 dl.',
        'Tillsätt Riddarost eller parmesan och vänd runt tills osten har smält och pastan blivit varm och krämig.'
      ],
      tip:'Riddarost eller parmesan fungerar bra. Väljer du en mer smakrik ost kan du ta lite mindre så att osten inte tar över smaken från murklorna.',
      serving:'Något grönt passar bra till. Spenat, grönkål eller svartkål kan också vändas ner i pastan som variation.',
      swaps:'Murklor kan bytas mot annan matsvamp. Om den varianten ska göras matigare kan tunt strimlad benfri kotlett, oxfilé eller entrecôte användas som tillägg. Annan ost fungerar också. En mer smakrik ost används i mindre mängd så att den inte tar över svampsmaken.',
      doneness:'Pastan ska vara varm och krämig, osten ska ha smält och murklor och lök ska vara jämnt fördelade i pastan.'
    },
    'pulledpork':{
      time:480,
      prepTime:10,
      cookTime:470,
      ingredients:[
        '600 g fläskkött för långkok',
        '1 st gul lök',
        '2 st vitlöksklyftor',
        '1 dl cola',
        'kryddor efter smak',
        '1 dl BBQ-sås eller ketchup'
      ],
      steps:[
        'Lägg fläskkött, lök och vitlök i slowcookern. Tillsätt cola, kryddor och BBQ-sås eller ketchup.',
        'Tillaga på låg värme i cirka 8 timmar, tills köttet är genomlagat och så mört att det lätt går att dra isär.',
        'Dra isär köttet med två gafflar och blanda det med såsen i slowcookern.'
      ],
      doneness:'Köttet ska vara genomlagat och så mört att det lätt går att dra isär med två gafflar.'
    },
    'quesadilla-rester':{
      time:15,
      prepTime:5,
      cookTime:10,
      ingredients:[
        '4 st tortillas',
        '150 g ost',
        'cirka 3 dl valfri fyllning, till exempel tillagad kyckling, bönor eller grönsaker'
      ],
      tip:'Lite av mycket räcker fint i en quesadilla.',
      steps:[
        'Fördela ost och valfri fyllning på ena halvan av varje tortilla.',
        'Vik tortillas över fyllningen.',
        'Stek på båda sidor tills tortillan fått färg, osten smält och fyllningen blivit varm.'
      ],
      doneness:'Quesadillan är klar när tortillan fått färg på båda sidor, osten har smält och fyllningen är varm.'
    },
    'kyckling-senap':{ingredients:[
      '600 g kyckling',
      '1 st gul lök',
      '1 msk dijonsenap',
      '1 tsk dragon',
      '3 dl grädde',
      '5 dl buljong',
      '3 dl okokt ris – eller',
      '800 g potatis'
    ]},
    'kyckling-pesto':{ingredients:[
      '600 g kyckling',
      'efter behov: pesto',
      '400 g tomater',
      '150 g mozzarella eller ost',
      '320 g pasta – eller',
      '800 g potatis'
    ]},
    'falukorv-ugn':{ingredients:[
      '500 g falukorv',
      '400 g tomat',
      '1 msk senap',
      '150 g ost',
      '4 portioner potatismos – eller',
      '800 g potatis',
      '300 g grönsaker'
    ]},
    'kycklingwok':{ingredients:[
      '600 g kyckling',
      '300 g wokgrönsaker',
      '2 msk soja',
      '2 st vitlöksklyftor',
      '1 msk ingefära',
      '3 dl okokt ris – eller',
      '300 g nudlar'
    ]},
    'torsk-tomat':{ingredients:[
      '600 g torsk eller annan vit fisk',
      '400 g krossade tomater',
      '2 st vitlöksklyftor',
      '1 st gul lök',
      '2 msk örter',
      '800 g potatis – eller',
      '3 dl okokt ris'
    ]},
    fiskpanetter:{servings:4,prepTime:10,cookTime:20,equipment:['kastrull med lock','stekpanna eller ugnsplåt','skål','kniv','mått'],ingredients:['8 st fiskpanetter','3 dl okokt ris','2 dl gröna ärtor','1,5 dl majs','1 st röd paprika','2 dl filmjölk','2 msk majonnäs','2 msk bostongurka','2 msk hackad dill','0,5 st citron'],doneness:'Fiskpanetterna ska vara genomvarma och riset mjukt med lite tuggmotstånd.'},
    tzatziki:{servings:6,prepTime:15,cookTime:0,equipment:['rivjärn','sil eller durkslag','skål','mått'],ingredients:['1 kg turkisk yoghurt','1 st gurka','7 st vitlöksklyftor','1 msk olivolja','0,5 tsk salt','0,25 tsk svartpeppar','0,5 st citron – valfritt'],doneness:'Tzatzikin är klar när gurkan är väl avrunnen och allt är jämnt blandat.'},
    fetaostkram:{servings:4,prepTime:10,cookTime:0,equipment:['skål','gaffel','vitlökspress'],ingredients:['2 dl turkisk yoghurt','150 g fetaost','2 st vitlöksklyftor'],doneness:'Krämen ska vara jämn och krämig. Smaka av innan servering.'},
    pannkakor:{servings:4,prepTime:10,cookTime:20,equipment:['skål','visp','stekpanna','mått'],ingredients:['2,5 dl vetemjöl','6 dl mjölk','3 st ägg','0,5 tsk salt','2 msk smör eller olja till stekning'],doneness:'Pannkakorna ska ha stannat helt och fått lätt färg på båda sidor.'},
    'pannkakor-grund':{servings:4,prepTime:10,cookTime:20,equipment:['skål','visp','stekpanna','mått'],ingredients:['2,5 dl vetemjöl','6 dl mjölk','3 st ägg','0,5 tsk salt','2 msk smör eller annat matfett till stekning'],doneness:'Pannkakorna ska ha stannat helt och fått lätt färg på båda sidor.'},
    ugnspannkaka:{servings:4,prepTime:10,cookTime:30,oven:'225 °C över-/undervärme',equipment:['skål','visp','ugnsform cirka 20 × 30 cm','mått'],ingredients:['3 dl vetemjöl','6 dl mjölk','4 st ägg','0,5 tsk salt','1 msk smör till formen','140 g bacon eller 2 st äpplen – valfritt'],doneness:'Ugnspannkakan ska vara genomgräddad, ha stannat i mitten och fått färg.'},
    'ugnspannkaka':{servings:4,prepTime:10,cookTime:30,oven:'225 °C över-/undervärme',equipment:['skål','visp','ugnsform cirka 20 × 30 cm','mått'],ingredients:['3 dl vetemjöl','6 dl mjölk','4 st ägg','0,5 tsk salt','1 msk smör till formen','140 g bacon eller 2 st äpplen – valfritt'],doneness:'Ugnspannkakan ska vara genomgräddad, ha stannat i mitten och fått färg.'},
    'klassisk-chokladpudding':{servings:4,prepTime:5,cookTime:15,equipment:['kastrull','visp','mått','4 portionsskålar'],ingredients:['5 dl mjölk','3 msk kakao','3 msk strösocker','3 msk majsstärkelse','1 tsk vaniljsocker'],doneness:'Puddingen är klar när den har tjocknat jämnt utan klumpar. Den sätter sig mer när den kallnar.'},
    'klassisk-vaniljpudding':{servings:4,prepTime:5,cookTime:15,equipment:['kastrull','visp','mått','4 portionsskålar'],ingredients:['5 dl mjölk','3 msk strösocker','3 msk majsstärkelse','2 tsk vaniljsocker'],doneness:'Puddingen är klar när den har tjocknat jämnt. Den sätter sig mer när den kallnar.'},
    mannagrynspudding:{servings:4,prepTime:15,cookTime:25,oven:'200 °C över-/undervärme',equipment:['kastrull','skål','visp','ugnsform','mått'],ingredients:['5 dl mjölk','0,75 dl mannagryn','2 st ägg','2 msk strösocker','1 tsk vaniljsocker – valfritt','1 tsk smör till formen'],doneness:'Puddingen ska ha stannat i mitten och fått lätt färg.'},
    saffranspannkaka:{servings:6,prepTime:10,cookTime:45,oven:'200 °C över-/undervärme',equipment:['skål','visp','ugnsform','mått'],ingredients:['1 l färdig risgrynsgröt','3 st ägg','2 dl mjölk','0,5 g saffran','2 msk strösocker','0,5 dl hackad mandel – valfritt'],doneness:'Saffranspannkakan ska ha stannat i mitten och fått lätt färg.'},
    risgrynspudding:{servings:4,prepTime:10,cookTime:35,oven:'200 °C över-/undervärme',equipment:['skål','visp','ugnsform','mått'],ingredients:['8 dl färdig risgrynsgröt','2 st ägg','1 dl mjölk','2 msk strösocker','1 tsk vaniljsocker – valfritt'],doneness:'Puddingen ska ha stannat i mitten och fått lätt färg.'},
    'klassisk-chokladpudding':{servings:4,prepTime:5,cookTime:15,equipment:['kastrull','visp','mått','4 portionsskålar'],ingredients:['5 dl mjölk','3 msk kakao','3 msk strösocker','3 msk majsstärkelse','1 tsk vaniljsocker'],doneness:'Puddingen är klar när den har tjocknat jämnt utan klumpar. Den sätter sig mer när den kallnar.'},
    'farmors-appelmos':{servings:4,prepTime:2,cookTime:0,equipment:['4 portionsskålar'],ingredients:['4 dl äppelmos','2 dl ovispad grädde','0,5 tsk kanel'],doneness:'Efterrätten är klar när den är upplagd. Grädden ska vara rinnande, inte vispad.'}
  };

  // Keep the explicit, existing recipe-specific edits, but never invent missing quantities or times.
  recipes.forEach(r=>{
    if(r.recipeStandard===2)return;
    const o=exactOverrides[r.id];
    if(o)Object.assign(r,o);
    // No generic portion, ingredient, time or temperature defaults.
    // Do not mark an incomplete recipe as standardized.
  });
  window.malixRecipeSpecificOverrideFields=id=>Object.keys(exactOverrides[id]||{});
  window.malixRecipeStandardInfo={total:recipes.length,standardized:recipes.filter(r=>r.recipeStandard===2).length};
})();

// 3H.4: replaced the personal detail cards with one general, read-only knowledge view.
(() => {
 const root=document.querySelector('#foodKnowledge');if(!root)return;
 const base='https://www.livsmedelsverket.se/livsmedel-och-innehall/naringsamne/';
 const topics=[
 ['vitamins','Vitaminer och mineraler','Små ämnen med olika uppgifter','🍊',[
 ['C-vitamin','Medverkar till att bygga upp brosk och ben och underlättar upptaget av järn.','Paprika, apelsin och brysselkål.','vitaminer-och-antioxidanter/c-vitamin/'],
 ['D-vitamin','Hjälper kroppen att ta upp kalcium.','Lax, ägg och D-vitaminberikade produkter.','vitaminer-och-antioxidanter/d-vitamin/'],
 ['B12','Behövs bland annat för nervsystemet och blodbildningen.','Fisk, ägg, mjölk och B12-berikade produkter.','vitaminer-och-antioxidanter/vitamin-b12'],
 ['Folat','Medverkar när nya celler bildas.','Bönor, linser och gröna bladgrönsaker.','vitaminer-och-antioxidanter/folat'],
 ['Järn','Ingår i blodets transport av syre.','Kött, bönor, linser och fullkorn.','salt-och-mineraler1/jarn/'],
 ['Kalcium','Ingår i skelett och tänder och har uppgifter i kroppens celler.','Mjölk, ost och kalciumberikade växtdrycker.','salt-och-mineraler1/kalcium']]],
 ['protein','Protein','En av kroppens byggstenar','🥚',[['Protein','Kroppen använder protein för att bygga och förnya vävnader.','Ägg, bönor, fisk, tofu, yoghurt och kyckling.','protein/']]],
 ['fiber','Fibrer','Kunskap om magen','🌾',[['Fibrer','Fibrer passerar till stor del vidare till tjocktarmen och hjälper tarmen att fungera.','Havregryn, fullkornsbröd, frukt, grönsaker och linser.','fibrer']]],
 ['carbs','Kolhydrater','En del av kroppens energi','🥔',[['Kolhydrater','Kolhydrater i maten ger kroppen energi. Stärkelse och socker är olika former.','Potatis, bröd, ris, pasta och frukt.','kolhydrater/']]],
 ['fat','Fett','Smak och viktiga uppgifter','🫒',[['Fett','Fett ger energi, ingår i cellerna och hjälper kroppen att ta upp vissa vitaminer.','Rapsolja, olivolja, nötter, frön, fisk och smör.','fett/']]],
 ['joy','Matglädje, variation och närvaro','En stund för dig','☕',[
 ['Smak och konsistens','Om du vill kan du lägga märke till doften, smaken eller konsistensen. Du behöver inte göra någon övning.','',''],
 ['Variation','Olika livsmedel bidrar med olika näringsämnen och smaker. Bekant mat och nya smaker får båda plats.','',''],
 ['En matstund','En enkel måltid, en favorit eller en stund tillsammans kan också ge matglädje.','','']]]
 ];
 const colors=['#f5e1ca','#e9dfc4','#e4e9d4','#f4e3bf','#e3e8d2','#eedad0'];
 root.innerHTML='<p class="note">Här kan du läsa av nyfikenhet. Du behöver inte registrera mat. Kunskapen är allmän; det du sparar i appen säger inte vad kroppen behöver.</p><div class="knowledge-cover"></div><section class="knowledge-page" hidden></section>';
 const cover=root.querySelector('.knowledge-cover'),page=root.querySelector('.knowledge-page');
 const close=()=>{page.hidden=true;page.replaceChildren();cover.hidden=false};
 cover.innerHTML=topics.map(([id,title,sub,icon],i)=>'<button type="button" class="knowledge-card" data-knowledge-topic="'+id+'"><span class="knowledge-art" aria-hidden="true" style="background:'+colors[i]+'">'+icon+'</span><strong>'+title+'</strong><small>'+sub+'</small></button>').join('');
 cover.querySelectorAll('button').forEach(button=>button.onclick=()=>{
  const entry=topics.find(x=>x[0]===button.dataset.knowledgeTopic);if(!entry)return;
  const [id,title,sub,icon,items]=entry;cover.hidden=true;page.hidden=false;
  page.innerHTML='<button type="button" class="secondary" data-knowledge-back>← Välj annat ämne</button><h3 tabindex="-1">'+title+'</h3><p>'+sub+'</p><div class="knowledge-lessons">'+items.map(([name,body,examples,url])=>'<article class="recipe-card"><h4>'+name+'</h4><p>'+body+'</p><details><summary>'+(url?'Exempel och källa':'En stund till')+'</summary>'+(examples?'<p>'+examples+'</p>':'<p>Du kan välja det som känns bra för stunden.</p>')+(url?'<p><a href="'+base+url+'" target="_blank" rel="noopener noreferrer">Livsmedelsverket – '+name+'</a></p>':'')+'</details></article>').join('')+'</div>';
  page.querySelector('[data-knowledge-back]').onclick=()=>{close();button.focus()};page.querySelector('h3').focus();
 });
})();
