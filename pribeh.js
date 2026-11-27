// pribeh.js – príbehová kampaň a slovenský dabing (texty replík). Tu sa píše príbeh: misie, ciele, kto čo hovorí.
// Hlasy: ak existuje hlasy/<id>.mp3 (a je v hlasy/zoznam.json), hrá sa nahrávka; inak slovenský hlas zariadenia; inak len titulky.

// postavy: farba titulkov, výška a rýchlosť hlasu (pre hlas zariadenia)
export const SPEAKERS = {
  'Major Hudák': { c: '#8fd0ff', p: 0.8, r: 1 },
  'Dr. Varga': { c: '#ff9ad5', p: 1.1, r: 1.02 },
  'Pilot Ďurica': { c: '#ffd23a', p: 0.95, r: 1.1 },
  'Desiatnik Lukáč': { c: '#9be07a', p: 1.15, r: 1.05 },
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

// miesta, na ktoré môžu misie odkazovať (game.js ich nájde na mape): sídlisko = kapitola 1, námestie v Sabinove = kapitola 2
export const TARGETS = { komenskeho: ['base', 'roof', 'house:1', 'house:2', 'wreck', 'heli'], sabinov: ['lz', 'townhall', 'tower', 'column', 'bastion', 'gate'] };

// ciele: goto (dôjdi, all = všetci), kill (zabi n), hold (vydrž t sekúnd v kruhu), fetch (vezmi vec z from a dones do to),
// escort (preživší „who“ čakajú vo from, keď k nim prídeš, idú za tebou; všetci živí musia dôjsť do to, keď padnú všetci, misia zlyhá)
// spawn: [každých koľko sekúnd príde zombík, najviac naraz]; kinds: druhy zombíkov (0 zombík, 1 bežec, 2 obor, 3 pľuvač, 5 výbušák, 6 pancierník, 7 plazivec); boss: príde titan s družinou
export const CHAPTERS = ['KAPITOLA 1: SÍDLISKO', 'KAPITOLA 2: NÁMESTIE', 'KAPITOLA 3: KRÍZOVÝ ŠTÁB'];
export const CAMPAIGN = [
  {
    chapter: 1, map: 'komenskeho', name: 'Prvá noc', desc: 'Prebudíš sa v cudzom dome. Vonku niečo kričí.', weather: 'night', start: 'house:1', kinds: [0, 0, 1],
    intro: 'Sabinov, 23:47. Z Orkucian prestali chodiť správy.', end: ['m1d'],
    steps: [
      { say: ['m1a', 'm1b'], goal: 'goto', at: 'base', r: 16, text: 'Dostaň sa k základni', spawn: [6, 4], mood: 'tension' },
      { say: ['m1c'], goal: 'kill', n: 12, text: 'Odraz útok na základňu', spawn: [2.2, 9], mood: 'fight' },
    ],
  },
  {
    chapter: 1, map: 'komenskeho', name: 'Lieky', desc: 'Protilátka leží v dome na konci ulice.', weather: 'rain', kinds: [0, 0, 1, 3],
    intro: 'Druhý deň. Prší a vysielačka praská.', end: ['m2d'],
    steps: [
      { say: ['m2a', 'm2b'], goal: 'fetch', from: 'house:2', to: 'base', r: 16, item: 'lekárnička', text: 'Nájdi lekárničku', carry: 'Dones lekárničku na základňu', spawn: [3.5, 7], mood: 'tension' },
      { say: ['m2c'], goal: 'hold', at: 'base', r: 16, t: 60, text: 'Vydrž na základni', spawn: [1.6, 12], mood: 'fight' },
    ],
  },
  {
    chapter: 1, map: 'komenskeho', name: 'Spojenie', desc: 'Bez antény vás nikto nenájde.', weather: 'day', kinds: [0, 1, 1, 3],
    intro: 'Tretí deň. Mesto mlčí.', end: ['m3c', 'm3d'],
    steps: [
      { say: ['m3a'], goal: 'goto', at: 'roof', r: 30, text: 'Vyjdi na strechu základne', spawn: [4, 6], mood: 'tension' },
      { say: ['m3b'], goal: 'hold', at: 'roof', r: 30, t: 90, text: 'Bráň anténu na streche', spawn: [1.3, 14], mood: 'fight' },
    ],
  },
  {
    chapter: 1, map: 'komenskeho', name: 'Palivo', desc: 'Vrtuľník bez benzínu nevzlietne.', weather: 'night', kinds: [0, 1, 2, 3],
    intro: 'Štvrtá noc. Na ceste ešte horí vrak.', end: ['m4c'],
    steps: [
      { say: ['m4a'], goal: 'fetch', from: 'wreck', to: 'heli', r: 8, item: 'kanister', text: 'Nájdi kanister pri vraku', carry: 'Dones kanister k vrtuľníku', spawn: [2.4, 10], mood: 'fight' },
      { say: ['m4b'], goal: 'hold', at: 'heli', r: 12, t: 60, text: 'Chráň vrtuľník pri tankovaní', spawn: [1.4, 14], mood: 'fight' },
    ],
  },
  {
    chapter: 1, map: 'komenskeho', name: 'Posledný let', desc: 'Búrka, horda a niečo obrovské.', weather: 'rain', kinds: [0, 1, 1, 2, 3],
    intro: 'Posledná noc. Z Orkucian ide niečo veľké.', end: ['m5c', 'm5d'],
    steps: [
      { say: ['m5a'], goal: 'hold', at: 'heli', r: 12, t: 90, boss: true, text: 'Vydrž pri vrtuľníku', spawn: [1.2, 16], mood: 'boss' },
      { say: ['m5b'], goal: 'goto', at: 'heli', r: 6, all: true, text: 'Nastúp do vrtuľníka', spawn: [1, 18], mood: 'evac' },
    ],
  },
  // kapitola 2: námestie v Sabinove (lz = miesto pristátia vrtuľníka)
  {
    chapter: 2, map: 'sabinov', name: 'Pristátie', desc: 'Vrtuľník pristane uprostred mŕtveho mesta.', weather: 'night', start: 'lz', kinds: [0, 0, 1],
    intro: 'Námestie, 02:10. Vrtuľník pristál uprostred mŕtveho mesta.', end: ['m6c'],
    steps: [
      { say: ['m6a'], goal: 'goto', at: 'townhall', r: 10, text: 'Dostaň sa k radnici', spawn: [4, 6], mood: 'tension' },
      { say: ['m6b'], goal: 'hold', at: 'townhall', r: 12, t: 60, text: 'Bráň radnicu, kým beží generátor', spawn: [1.6, 12], mood: 'fight' },
    ],
  },
  {
    chapter: 2, map: 'sabinov', name: 'Zvonica', desc: 'Zvon odláka hordu z ulíc plných ľudí.', weather: 'rain', kinds: [0, 1, 1, 3],
    intro: 'Námestie, svitá. Dážď zmýva krv z dlažby.', end: ['m7c'],
    steps: [
      { say: ['m7a'], goal: 'goto', at: 'tower', r: 8, text: 'Bež k veži kostola', spawn: [3.5, 8], mood: 'tension' },
      { say: ['m7b'], goal: 'hold', at: 'tower', r: 12, t: 75, text: 'Vydrž pri zvonici', spawn: [1.2, 16], mood: 'fight' },
    ],
  },
  {
    chapter: 2, map: 'sabinov', name: 'Vzorka', desc: 'Pri morovom stĺpe to celé začalo.', weather: 'day', kinds: [0, 1, 2, 3],
    intro: 'Námestie, poludnie. Pri morovom stĺpe to celé začalo.', end: ['m8c'],
    steps: [
      { say: ['m8a'], goal: 'fetch', from: 'column', to: 'lz', r: 8, item: 'vzorka', text: 'Nájdi kufrík pri morovom stĺpe', carry: 'Dones vzorku k vrtuľníku', spawn: [2.5, 10], mood: 'tension' },
      { say: ['m8b'], goal: 'hold', at: 'lz', r: 12, t: 60, text: 'Chráň doktora pri vrtuľníku', spawn: [1.4, 14], mood: 'fight' },
    ],
  },
  {
    chapter: 2, map: 'sabinov', name: 'Bašta', desc: 'Odkiaľ vychádzajú? Spoza hradieb.', weather: 'night', start: 'gate', kinds: [0, 1, 1, 2, 3, 5],
    intro: 'Mestské hradby. Odtiaľ vychádzajú.', end: ['m9c'],
    steps: [
      { say: ['m9a'], goal: 'goto', at: 'bastion', r: 10, text: 'Dostaň sa k bašte', spawn: [3, 9], mood: 'tension' },
      { say: ['m9b'], goal: 'kill', n: 30, text: 'Vyčisti baštu', spawn: [1, 16], mood: 'fight' },
    ],
  },
  {
    chapter: 2, map: 'sabinov', name: 'Koniec Sabinova', desc: 'Posledná búrka a posledný let.', weather: 'rain', kinds: [0, 1, 1, 2, 3, 5, 6],
    intro: 'Posledná búrka nad Sabinovom.', end: ['m10d', 'm10e'],
    steps: [
      { say: ['m10a'], goal: 'goto', at: 'lz', r: 10, text: 'Bež k vrtuľníku', spawn: [1.4, 12], mood: 'fight' },
      { say: ['m10b'], goal: 'hold', at: 'lz', r: 12, t: 90, boss: true, text: 'Vydrž pri vrtuľníku', spawn: [1, 18], mood: 'boss' },
      { say: ['m10c'], goal: 'goto', at: 'lz', r: 6, all: true, text: 'Nastúp do vrtuľníka', spawn: [1, 18], mood: 'evac' },
    ],
  },
  // kapitola 3: major stíchol; preživší pri hradbách, spis v radnici, kryt civilnej obrany pod základňou na sídlisku
  {
    chapter: 3, map: 'sabinov', name: 'Signál', desc: 'Major stíchol. Z kostola niekto volá o pomoc.', weather: 'night', start: 'lz', kinds: [0, 1, 1, 3, 7],
    intro: 'Nad Sabinovom, 03:30. Major prestal vysielať uprostred vety.', end: ['m11d', 'm11e'],
    steps: [
      { say: ['m11a', 'm11b'], goal: 'goto', at: 'tower', r: 10, text: 'Dostaň sa ku kostolu', spawn: [3.5, 8], mood: 'tension' },
      { say: ['m11c'], goal: 'escort', from: 'tower', to: 'townhall', r: 12, who: ['Lukáč', 'Preživší', 'Preživšia'], text: 'Nájdi preživších pri kostole', carry: 'Odveď preživších do radnice', spawn: [2, 12], mood: 'fight' },
    ],
  },
  {
    chapter: 3, map: 'sabinov', name: 'Archív', desc: 'V radnici leží spis, ktorý mal ostať tajný.', weather: 'day', start: 'lz', kinds: [0, 1, 2, 3, 5],
    intro: 'Námestie, ráno. Radnica ešte stojí.', end: ['m12c', 'm12d'],
    steps: [
      { say: ['m12a'], goal: 'fetch', from: 'townhall', to: 'lz', r: 10, item: 'spis', text: 'Nájdi spis v radnici', carry: 'Dones spis k vrtuľníku', spawn: [2.6, 10], mood: 'tension' },
      { say: ['m12b'], goal: 'hold', at: 'lz', r: 12, t: 60, text: 'Chráň vrtuľník, kým doktor číta', spawn: [1.4, 14], mood: 'fight' },
    ],
  },
  {
    chapter: 3, map: 'komenskeho', name: 'Návrat', desc: 'Späť na sídlisko. Tentoraz pod zem.', weather: 'night', start: 'heli', kinds: [0, 1, 1, 2, 3, 5, 7],
    intro: 'Sídlisko, 22:15. Na základni nesvieti ani jedno okno.', end: ['m13d'],
    steps: [
      { say: ['m13a', 'm13b'], goal: 'escort', from: 'heli', to: 'base', r: 16, who: ['Lukáč'], text: 'Nájdi Lukáča pri vrtuľníku', carry: 'Odveď Lukáča k základni', spawn: [2.4, 10], mood: 'tension' },
      { say: ['m13c'], goal: 'kill', n: 20, text: 'Vyčisti základňu', spawn: [1.4, 14], mood: 'fight' },
    ],
  },
  {
    chapter: 3, map: 'komenskeho', name: 'Kryt', desc: 'Major žije. Zamknutý pod zemou.', weather: 'rain', kinds: [0, 1, 2, 3, 6],
    intro: 'Sídlisko, dážď. Z pivnice sa ozýva búchanie.', end: ['m14c', 'm14d'],
    steps: [
      { say: ['m14a'], goal: 'fetch', from: 'wreck', to: 'base', r: 16, item: 'kanister', text: 'Nájdi kanister pri vraku', carry: 'Dones kanister na základňu', spawn: [2.4, 10], mood: 'fight' },
      { say: ['m14b'], goal: 'hold', at: 'base', r: 16, t: 60, text: 'Vydrž, kým sa otvoria dvere krytu', spawn: [1.5, 12], mood: 'fight' }, // pri 75 s a 15 zombíkoch bola ťažšia než finále s titanom
    ],
  },
  {
    chapter: 3, map: 'komenskeho', name: 'Rozkaz', desc: 'Za svitania zrovnajú sídlisko so zemou.', weather: 'rain', kinds: [0, 1, 1, 2, 3, 5, 6, 7],
    intro: 'Posledná noc na sídlisku. O piatej prídu bombardéry.', end: ['m15d', 'm15e'],
    steps: [
      { say: ['m15a'], goal: 'escort', from: 'base', to: 'heli', r: 12, who: ['Preživší', 'Preživšia', 'Preživší', 'Preživšia'], text: 'Vyveď ľudí z krytu', carry: 'Odveď ľudí k vrtuľníku', spawn: [1.6, 14], mood: 'fight' },
      { say: ['m15b'], goal: 'hold', at: 'heli', r: 12, t: 60, boss: true, text: 'Vydrž pri vrtuľníku', spawn: [1.1, 18], mood: 'boss' },
      { say: ['m15c'], goal: 'goto', at: 'heli', r: 6, all: true, text: 'Nastúp do vrtuľníka', spawn: [1, 18], mood: 'evac' },
    ],
  },
];
