// pribeh.js – príbehová kampaň a slovenský dabing (texty replík). Tu sa píše príbeh: misie, ciele, kto čo hovorí.
// Hlasy: ak existuje hlasy/<id>.mp3 (a je v hlasy/zoznam.json), hrá sa nahrávka; inak slovenský hlas zariadenia; inak len titulky.

// postavy: farba titulkov, výška a rýchlosť hlasu (pre hlas zariadenia)
export const SPEAKERS = {
  'Major Hudák': { c: '#8fd0ff', p: 0.8, r: 1 },
  'Dr. Varga': { c: '#ff9ad5', p: 1.1, r: 1.02 },
  'Pilot Ďurica': { c: '#ffd23a', p: 0.95, r: 1.1 },
  'Desiatnik Lukáč': { c: '#9be07a', p: 1.15, r: 1.05 },
};

// rozhovory postáv pri spawne (Marko, Palo, ženy): id → [kto, čo]; hlasy/<id>.mp3 robí tools\dabing.py (neurónové hlasy Lukáš a Viktória); „A?“ a „U?“ je interný vtip
export const NPC_TALK = {
  n_ty1: ['Ty', 'Ako sa máš?'], n_marko1: ['Marko', 'Brutal.'],
  n_palo1: ['Palo', 'A?'], n_ty2: ['Ty', 'U?'], n_palo2: ['Palo', 'Ale musím ti niečo povedať. Oddýchni.'],
  n_lenka1: ['Lenka', 'Ahoj, ja som Lenka. Marko mi ešte dlhuje.'], n_lenka2: ['Lenka', 'Zombíci neplatia, tých nechcem.'], n_lenka3: ['Lenka', 'Palo kapucňu nedá dole ani mne.'],
  n_lenka4: ['Lenka', 'Choď strieľať, budem ti držať palce.'], n_lenka5: ['Lenka', 'Keď vyhráš, pozveš ma na kofolu.'],
  n_lenka6: ['Lenka', 'Robím tu už tretiu zimu. Na Karlove je aspoň pokoj.'], n_lenka7: ['Lenka', 'Najlepší zákazník? Ten, čo zaplatí a hneď zaspí.'], n_lenka8: ['Lenka', 'Raz sem prišiel starosta. Tváril sa, že hľadá psa.'],
  n_lenka9: ['Lenka', 'Dievčatá sú dnes nejaké divné. Radšej tu dlho nebuď.'], n_lenka10: ['Lenka', 'Ty si iný ako ostatní. Ty máš aspoň pušku.'],
  n_lenka_co: ['Lenka', 'Čo to bude, zlatko?'], n_lenka_po: ['Lenka', 'No vidíš, a si ako nový. Marko to tak rýchlo nevie.'],
  n_zena1:['Žena', 'Čo chceš, zlatko? Ja tu len čakám na autobus.'], n_zena2: ['Žena', 'Zombíci sem nechodia, boja sa mojej mamy.'], n_zena3: ['Žena', 'Titan je horší ako môj bývalý.'],
  n_zena4: ['Žena', 'Palo tu pozná každého, daj si pozor.'], n_zena5: ['Žena', 'Ja som nič nevidela. Nikdy.'],
  n_ty3: ['Ty', 'Zdravíčko.'], n_robotnik1: ['Robotník', 'Ty hajzel jeden, oddýchni a vypadni.'],
  n_palo3: ['Palo', 'Nič mi nie je. Len ma niečo škrablo pri potoku.'], n_robotnik2: ['Robotník', 'A na ten stĺp dole na ulici nesiahaj, poistky zas blbnú.'], // kampaň Kuzmice: náznak na misie 4 a 5
  n_robotnik3: ['Robotník', 'Kufríky s vežami. Položíš, sám sa rozloží, kábel strčíš do zásuvky v kuchyni a máš pokoj.'], // obchod s vežami
  n_marko6a: ['Marko', 'Bež hore po ten kľúč! Ja držím dvere!'], n_marko6b: ['Marko', 'Dlho to nevydržím!'], n_marko6c: ['Marko', 'Dvere praskajú! Rýchlo!'], // misia 6
  n_obchod0: ['Marko', 'Volala predavačka z obchodu. Zamkla sa vnútri a sú okolo nej. Treba ísť!'], n_obchod1: ['Predavačka', 'Tu som! Držte ich od dverí!'], // misia Obchod
  n_obchod2: ['Predavačka', 'Zlatí ste. Prúd zas vypadol – Marko má doma agregát, ale bez benzínu. Kanistre sú v garážach.'], n_agregat: ['Marko', 'Agregát beží! Máme zase svetlo.'], // misia Benzín
  n_marko8a:['Marko', 'Motor sa ešte len točí! Udržte ich od vrtuľníka!'], // misia 8
  n_lenka7a:['Lenka', 'Haló! Som tu, v dome! Neodchádzajte bez mňa!'], n_lenka7b: ['Lenka', 'Vedela som, že prídeš. Idem za tebou.'], // misia 7
  // kampaň Kuzmice, misia 5: Palo v dome
  n_palo5a: ['Marko', 'Palo? Čo ti je? Daj dole tú kapucňu.'], n_palo5b: ['Palo', 'Nedám. Pohrýzlo ma to pri potoku. Pred tromi dňami.'],
  n_palo5c: ['Palo', 'Ja som to sem priniesol. Prepáč.'], n_palo5d: ['Palo', 'Kľúč od vrtuľníka je hore v komore. Choďte. Hneď.'],
  n_au_m:['Marko', 'Au! Na mňa nestrieľaj!'], n_au_z: ['Žena', 'Au! Na mňa nestrieľaj!'],
  // kapitola 2 „Vráťte nám ženy“ (bez nahrávok, len titulky): doktorka v škole, vzorky, uspávanie a sérum
  c2_doc0: ['Doktorka', 'Konečne! Premena nie je navždy. Viem ich vrátiť, ale potrebujem vzorky.'],
  c2_doc1: ['Doktorka', 'Nechala som ich v zbrojnici, na obecnom úrade a v škôlke. Prines všetky tri.'],
  c2_doc2: ['Doktorka', 'Sérum je hotové. Revolver máš nabitý uspávacími šípkami. Ženy nezabíjaj, len ich uspi.'],
  c2_doc3: ['Doktorka', 'Pri kostole niekoho videli. Uspi ju, kľakni si k nej a podaj sérum.'],
  c2_doc4: ['Doktorka', 'Ostatné sú v Nirvána bare. A s nimi Nevesta. Tú už zachrániť nejde.'],
  c2_doc5: ['Doktorka', 'Armáda je na ceste. Musíme vydržať v škole, kým prídu.'],
  c2_doc6: ['Doktorka', 'Nákaza ide z Domu smútku pri kostole. Polož tam nálož a utekaj.'],
  c2_doc7: ['Doktorka', 'Na obecnom úrade je vysielačka. Drž ju zapnutú, kým sa ozve armáda. Hluk ich ale priláka.'],
  c2_doc8: ['Doktorka', 'Ženám došli sily. Zdravotníci nechali lieky v Pohostinstve. Prines všetky.'],
  c2_doc9: ['Doktorka', 'Vojaci hovoria, že rozbušku má Ženích. Čaká pri kostole a človek to už nie je.'],
  c2_zena: ['Žena', 'Kde to som? Je mi zima… Ďakujem. Idem za doktorkou.'],
};

export const LINES = {
  // kapitola 1 · misia 1
  m1a: ['Major Hudák', 'Haló, počuje ma niekto na sídlisku? Tu major Hudák, krízový štáb Sabinov.'],
  m1b: ['Major Hudák', 'Neviem, čo to je, ale ide to od Orkucian a je toho veľa. Bežte k bytovke s valom, je tam naša hliadka.'],
  m1c: ['Major Hudák', 'Hliadka... tam už nikto nie je. Zostali po nich len zbrane. Vezmite ich a držte bránu!'],
  m1d: ['Major Hudák', 'Dobre. Ste nažive. Zostaňte na základni, ozvem sa na svitaní.'],
  // misia 2
  m2a: ['Dr. Varga', 'Tu doktor Varga z polikliniky. Počúvajte ma. Každý, koho poškriabu, do rána ochorie.'],
  m2b: ['Dr. Varga', 'V dome na konci ulice je lekárnička s protilátkou. Ten dom vám označujem.'],
  m2c: ['Dr. Varga', 'Máte ju? Výborne. Teraz pozor, cítia krv. Prídu ich desiatky.'],
  m2d: ['Dr. Varga', 'Protilátka zaberá. Aspoň na vás dvoch. Ostatným už nepomôžem.'],
  // misia 3
  m3a: ['Major Hudák', 'Potrebujem vás na streche. Anténa je zničená a bez nej vás záchranka nenájde.'],
  m3b: ['Major Hudák', 'Ladím frekvenciu. Potrebujem deväťdesiat sekúnd. Nepustite ich hore!'],
  m3c: ['Pilot Ďurica', 'Tu Ďurica, záchranný vrtuľník. Vidím vás aj tú hordu pod vami.'],
  m3d: ['Pilot Ďurica', 'Priletím, ale potrebujem palivo. Bez neho tu zostaneme všetci.'],
  // misia 4
  m4a: ['Pilot Ďurica', 'Pristál som za sídliskom. V horiacom vraku na ceste je kanister s benzínom. Prineste mi ho.'],
  m4b: ['Pilot Ďurica', 'Mám ho! Tankujem. Dajte mi minútu a nikoho nepustite k vrtuľníku.'],
  m4c: ['Pilot Ďurica', 'Nádrž je plná. Odlietame za svitania. Kto prežije noc, letí s nami.'],
  // misia 5
  m5a: ['Major Hudák', 'Satelit ukazuje niečo obrovské. Ide to rovno na vás. Vydržte pri vrtuľníku!'],
  m5b: ['Pilot Ďurica', 'Rotor sa točí! Všetci dnu, hneď teraz!'],
  m5c: ['Major Hudák', 'Vrtuľník je vo vzduchu. Sabinov sme stratili. Ale vy ste prežili.'],
  m5d: ['Pilot Ďurica', 'Držte sa. Letíme na námestie. Tam to celé začalo.'],
  // kapitola 2 · misia 6
  m6a: ['Pilot Ďurica', 'Pristávam na námestí. Ďalej neletím, dochádza palivo. Major chce, aby ste prešli k radnici.'],
  m6b: ['Major Hudák', 'V radnici je náhradný generátor. Kým ho rozbeháme, budú sa sem schádzať. Vydržte.'],
  m6c: ['Major Hudák', 'Generátor beží. Mám spojenie s doktorom. Počúvajte ho.'],
  // misia 7
  m7a: ['Dr. Varga', 'Zvuk ich priťahuje. Ak rozozvučíte zvon na veži, odlákame ich z ulíc, kde sa skrývajú ľudia.'],
  m7b: ['Dr. Varga', 'Zvoní! Prídu všetci naraz. Vydržte pri veži.'],
  m7c: ['Dr. Varga', 'Ulice sú prázdne. Ľudia utekajú k bránam. Zachránili ste ich.'],
  // misia 8
  m8a: ['Dr. Varga', 'Prvý nakazený zomrel pri morovom stĺpe. Potrebujem vzorku. Je v kufríku pod stĺpom.'],
  m8b: ['Dr. Varga', 'Mám ju. Analyzujem. Dajte mi minútu a nech sa k nám nič nedostane.'],
  m8c: ['Dr. Varga', 'Toto nie je vírus. Je to niečo staršie. Prišlo to spoza hradieb.'],
  // misia 9
  m9a: ['Major Hudák', 'Satelit ich vidí vychádzať z bašty pri hradbách. Choďte tam a zastavte ich.'],
  m9b: ['Major Hudák', 'Je ich tam stovka. Strieľajte, kým to neutíchne.'],
  m9c: ['Major Hudák', 'Bašta je čistá. Ale hore ulicou k námestiu ide niečo veľké.'],
  // misia 10
  m10a: ['Pilot Ďurica', 'Natankoval som z cisterny. Mám palivo na posledný let. Bežte k vrtuľníku!'],
  m10b: ['Major Hudák', 'Tá vec je za vami! Vydržte, kým Ďurica naštartuje!'],
  m10c: ['Pilot Ďurica', 'Rotor beží! Všetci dnu!'],
  m10d: ['Major Hudák', 'Ste vo vzduchu. Sabinov horí pod vami.'],
  m10e: ['Dr. Varga', 'Mám vzorku a mám vás. Ešte nie je koniec.'],
  // kapitola 3 · misia 11
  m11a: ['Pilot Ďurica', 'Major mlčí od polnoci. Ale chytil som iný signál. Niekto volá o pomoc z kostola.'],
  m11b: ['Dr. Varga', 'To môžu byť ľudia, ktorých ste zachránili zvonom. Odveďte ich do radnice, tam ešte beží generátor.'],
  m11c: ['Desiatnik Lukáč', 'Tu desiatnik Lukáč! Sme traja a nemáme zbrane. Kryte nás, pôjdeme za vami.'],
  m11d: ['Desiatnik Lukáč', 'Major nie je v meste. Krízový štáb sedí v kryte civilnej obrany pod bytovkou na sídlisku.'],
  m11e: ['Pilot Ďurica', 'Pod vašou základňou? Celý čas bol priamo pod vami.'],
  // misia 12
  m12a: ['Desiatnik Lukáč', 'Najprv radnica. V archíve je spis s pečiatkou armády. Bez neho nám nikto neuverí.'],
  m12b: ['Dr. Varga', 'Mám ho. Dajte mi minútu, čítam.'],
  m12c: ['Dr. Varga', 'Hlásenie spred tridsiatich rokov. Bašta, rovnaké príznaky, jedenásť mŕtvych. Armáda to zakopala a mlčala.'],
  m12d: ['Desiatnik Lukáč', 'A major to vedel od prvej noci.'],
  // misia 13
  m13a: ['Pilot Ďurica', 'Pristávam pri sídlisku. Ďalej musíte pešo.'],
  m13b: ['Desiatnik Lukáč', 'Vchod do krytu je v pivnici bytovky. Kód poznám len ja, tak ma kryte.'],
  m13c: ['Desiatnik Lukáč', 'Je ich tu plno! Kým ich nevyčistíte, dvere neotvorím.'],
  m13d: ['Major Hudák', 'Lukáč? To ste vy? Dobre, otvorte. Ale rýchlo, kým vás nezačujú.'],
  // misia 14
  m14a: ['Major Hudák', 'Generátor v kryte stojí. Bez prúdu sa pancierové dvere neotvoria. Pri vraku na ceste je ešte kanister.'],
  m14b: ['Desiatnik Lukáč', 'Generátor beží! Dvere idú hore pomaly. Držte ich ďalej!'],
  m14c: ['Major Hudák', 'Prepáčte mi. Vedeli sme to od prvej noci. Rozkaz znel mlčať a nechať mesto tak.'],
  m14d: ['Dr. Varga', 'Tak preto ste nás posielali do tmy. Nikto nemal prežiť a rozprávať.'],
  // misia 15
  m15a: ['Major Hudák', 'V kryte sú štyria ľudia. O piatej armáda bombarduje sídlisko. Vyveďte ich k vrtuľníku.'],
  m15b: ['Pilot Ďurica', 'Motor beží, ale potrebujem minútu! Od Orkucian ide niečo obrovské!'],
  m15c: ['Pilot Ďurica', 'Všetci dnu! Hneď!'],
  m15d: ['Major Hudák', 'Ja ostanem. Hlásenie odchádza von. Celý svet sa dozvie, čo sa stalo v Sabinove.'],
  m15e: ['Dr. Varga', 'Mám vzorku, spis aj svedkov. Teraz poletíme tam, kde to celé začalo.'],
  // obyčajná horda (nie príbeh)
  z_wave: ['Major Hudák', 'Ďalšia vlna! Pripravte sa!'],
  z_boss: ['Major Hudák', 'Niečo veľké sa blíži. Mierte do hlavy!'],
  z_drop: ['Pilot Ďurica', 'Zhadzujem zásoby, hľadajte zelený dym!'],
  z_evac: ['Pilot Ďurica', 'Som nad vami! Bežte k vrtuľníku!'],
};
