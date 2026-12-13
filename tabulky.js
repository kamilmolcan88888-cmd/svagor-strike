// Kuzmice Survival Z — tabuľky: zbrane, vozidlá, zombíci, obchod. Len údaje a čisté funkcie, nič z prehliadača (testuje ich test.mjs).
// ---------- zbrane, vozidlá, nastavenia ----------
// v = úsťová rýchlosť (m/s), fall = [odkiaľ, pokiaľ, najmenší násobok] poškodenia podľa vzdialenosti, pen = prieraznosť 0–1
export const W = {
  ak47: { n: 'AK-47', s: 'AK-47', dmg: 31, head: 2.2, leg: 0.75, rate: 0.1, mag: 30, rel: 2.4, hip: 0.022, ads: 0.004, move: 0.014, pel: 1, rec: 0.014, zoom: 1.35, spd: 0.97, v: 715, fall: [35, 120, 0.7], pen: 0.7, snd: 'ak' },
  m16: { n: 'M16', s: 'M16', dmg: 28, head: 2.2, leg: 0.75, rate: 0.078, mag: 30, rel: 2.2, hip: 0.018, ads: 0.0025, move: 0.012, pel: 1, rec: 0.01, zoom: 1.4, spd: 1, v: 950, fall: [40, 150, 0.75], pen: 0.6, snd: 'ar' },
  mp5: { n: 'MP5', s: 'MP5', dmg: 20, head: 1.8, leg: 0.8, rate: 0.067, mag: 30, rel: 1.8, hip: 0.02, ads: 0.007, move: 0.005, pel: 1, rec: 0.007, zoom: 1.2, spd: 1.08, v: 400, fall: [15, 50, 0.6], pen: 0.3, snd: 'smg' },
  p90: { n: 'P90', s: 'P90', dmg: 18, head: 1.7, leg: 0.8, rate: 0.06, mag: 50, rel: 2.6, hip: 0.022, ads: 0.008, move: 0.005, pel: 1, rec: 0.006, zoom: 1.2, spd: 1.1, v: 715, fall: [18, 60, 0.6], pen: 0.5, snd: 'smg' },
  scorpion: { n: 'Scorpion EVO', s: 'EVO', dmg: 19, head: 1.7, leg: 0.8, rate: 0.055, mag: 30, rel: 1.7, hip: 0.026, ads: 0.009, move: 0.005, pel: 1, rec: 0.008, zoom: 1.15, spd: 1.12, v: 370, fall: [12, 40, 0.55], pen: 0.25, snd: 'smg' },
  svd: { n: 'SVD Dragunov', s: 'SVD', dmg: 70, head: 2.5, chest: 1.45, leg: 0.8, rate: 0.45, mag: 10, rel: 2.8, hip: 0.06, ads: 0, move: 0.03, pel: 1, rec: 0.05, zoom: 4, spd: 0.94, v: 830, fall: [100, 300, 0.85], pen: 0.85, snd: 'sniper' },
  r870: { n: 'Remington 870', s: '870', dmg: 16, head: 1.3, leg: 0.8, rate: 0.85, mag: 6, rel: 2.4, hip: 0.07, ads: 0.05, move: 0, pel: 9, rec: 0.05, zoom: 1.15, spd: 1.03, v: 400, fall: [8, 25, 0.3], pen: 0.1, snd: 'shotgun' },
  // ťažké guľomety (podľa skutočných: kadencia, zásobník, rýchlosť); pomalé nabíjanie a chôdza, veľký zásobník
  m249: { n: 'M249 SAW', s: 'M249', dmg: 26, head: 2, leg: 0.75, rate: 0.07, mag: 100, rel: 5.6, hip: 0.03, ads: 0.009, move: 0.018, pel: 1, rec: 0.011, zoom: 1.5, spd: 0.88, v: 915, fall: [40, 150, 0.75], pen: 0.6, snd: 'ar' },
  pkm: { n: 'PKM', s: 'PKM', dmg: 34, head: 2.1, leg: 0.75, rate: 0.092, mag: 100, rel: 6.2, hip: 0.032, ads: 0.01, move: 0.02, pel: 1, rec: 0.017, zoom: 1.5, spd: 0.86, v: 825, fall: [50, 170, 0.75], pen: 0.8, snd: 'ak' },
  m60: { n: 'M60', s: 'M60', dmg: 36, head: 2.1, leg: 0.75, rate: 0.109, mag: 100, rel: 6.5, hip: 0.034, ads: 0.011, move: 0.022, pel: 1, rec: 0.019, zoom: 1.5, spd: 0.85, v: 853, fall: [50, 170, 0.75], pen: 0.8, snd: 'ak' },
  mg42: { n: 'MG 42', s: 'MG42', dmg: 29, head: 2, leg: 0.75, rate: 0.05, mag: 50, rel: 5.2, hip: 0.04, ads: 0.013, move: 0.024, pel: 1, rec: 0.014, zoom: 1.4, spd: 0.87, v: 755, fall: [35, 120, 0.7], pen: 0.65, snd: 'ak' },
  // ostreľovačky: jedna rana do hrude zabije (M82 prestrelí aj stenu), pomalé zatváranie závěru
  m24: { n: 'M24 SWS', s: 'M24', dmg: 110, head: 2.5, chest: 1.3, leg: 0.8, rate: 1.3, mag: 5, rel: 3.2, hip: 0.08, ads: 0, move: 0.04, pel: 1, rec: 0.07, zoom: 5, spd: 0.92, v: 790, fall: [150, 400, 0.9], pen: 0.9, snd: 'sniper' },
  awm: { n: 'AWM .338', s: 'AWM', dmg: 135, head: 2.5, chest: 1.3, leg: 0.8, rate: 1.5, mag: 5, rel: 3.4, hip: 0.09, ads: 0, move: 0.045, pel: 1, rec: 0.08, zoom: 6, spd: 0.9, v: 915, fall: [200, 500, 0.92], pen: 0.95, snd: 'sniper' },
  m82: { n: 'Barrett M82 .50', s: 'M82', dmg: 160, head: 2.5, chest: 1.3, leg: 0.8, rate: 0.7, mag: 10, rel: 4.2, hip: 0.1, ads: 0, move: 0.05, pel: 1, rec: 0.12, zoom: 6, spd: 0.82, v: 853, fall: [250, 600, 0.95], pen: 1, snd: 'sniper' },
  revolver: { n: 'Revolver .357', s: '.357', dmg: 55, head: 2, chest: 1.2, leg: 0.8, rate: 0.4, mag: 6, rel: 2.6, hip: 0.02, ads: 0.004, move: 0.01, pel: 1, rec: 0.06, zoom: 1.25, spd: 1.12, v: 440, fall: [20, 60, 0.65], pen: 0.4, snd: 'sniper' },
  knife: { n: 'Nôž', s: '🔪', dmg: 65, rate: 0.55, mag: 0, hip: 0, ads: 0, move: 0, zoom: 1, spd: 1.15, fall: [3, 3, 1] },
  grenade: { n: 'Granát', s: '💣', rate: 1, mag: 0, hip: 0, ads: 0, move: 0, zoom: 1, spd: 1.05, fall: [3, 3, 1] },
  rpg: { n: 'Raketomet', s: '🚀', rate: 2.5, mag: 0, hip: 0, ads: 0, move: 0, zoom: 1.3, spd: 0.9, fall: [200, 200, 1] },
};
export const WKEYS = ['ak47', 'm16', 'mp5', 'p90', 'scorpion', 'r870', 'm249', 'pkm', 'm60', 'mg42', 'svd', 'm24', 'awm', 'm82']; // hlavné zbrane na výber; 2 = revolver, 3 = nôž, 4 = granát, 5 = raketomet
// raketomety na výber (slot 5): rýchlosť, spád, polomer, poškodenie, veľkosť, počet rakiet, pauza; navádzané (hom) hľadajú vozidlo (pozemné / letecké)
export const LNCH = {
  rpg: { n: 'RPG-7', vw: 'rpg', rk: 2, rate: 2.5, len: 0.95, info: 'nenavádzaný, 2 rakety' },
  law: { n: 'M72 LAW', vw: 'law', rk: 3, rate: 1.6, len: 0.75, info: 'ľahký, 3 rakety, rýchly' },
  pzf: { n: 'Panzerfaust 3', vw: 'pzf', rk: 1, rate: 4, len: 1.0, info: 'veľká trieštivá hlavica, 1 raketa' },
  javelin: { n: 'FGM-148 Javelin', vw: 'javelin', rk: 1, rate: 4, len: 0.8, hom: 'ground', info: 'navádzaný na pozemné vozidlá' },
  stinger: { n: 'FIM-92 Stinger', vw: 'stinger', rk: 2, rate: 3, len: 1.0, hom: 'air', info: 'navádzaný na lietadlá' },
};
export const LKEYS = Object.keys(LNCH);
// granáty na výber (slot 4): druh, kusy v ruke, popis
export const NADE = {
  frag: { n: 'M67 trieštivý', vw: 'grenade', k: 2, info: 'klasický, 7 m' },
  mini: { n: 'Mini granáty', vw: 'nmini', k: 2, info: 'hodí 3 malé naraz, každý 4 m' },
  smoke: { n: 'Dymový', vw: 'nsmoke', k: 3, info: 'biely dym 12 s, kryje pred zrakom' },
  fire: { n: 'Zápalný', vw: 'nfire', k: 2, info: 'ohnivá škvrna 9 s' },
  flash: { n: 'Oslepujúci', vw: 'nflash', k: 2, info: 'oslepí a omráči zombíkov i ľudí v dosahu' },
};
export const NKEYS = Object.keys(NADE);
export const SLOTS = ['', 'revolver', 'knife', 'grenade', 'rpg'];
// cez čo guľka prejde a koľko jej ostane (× prieraznosť zbrane); kameň a betón ju zastavia
export const PEN = { crate: 0.6, trunk: 0.6, hedge: 0.95, leaves: 0.95, container: 0.45, garage: 0.45, stairs: 0.4, roof: 0.4, hangar: 0.45, sandbag: 0.2 };
// poškodenie podľa miesta zásahu ako v CoD: hlava a hruď viac, ruky a nohy menej (SVD zabije do hrude jednou ranou, do brucha dvoma)
export const ZONES = new Set(['head', 'chest', 'body', 'armL', 'armR', 'leg']);
export const zoneMul = (w, z) => (z === 'head' ? w.head : z === 'leg' ? w.leg : z === 'chest' ? w.chest ?? 1.1 : z === 'armL' || z === 'armR' ? 0.9 : 1);
export const IMPACT = { crate: 0x9a7040, trunk: 0x7a5a3a, hedge: 0x4f8a3a, leaves: 0x4f8a3a, container: 0xffe08a, garage: 0xffe08a, stairs: 0xffe08a, platform: 0xffe08a, sand: 0xd9c08f, grass: 0x6f8a4a, sandbag: 0xb09a70 };
// arm = násobok poškodenia od guľiek (výbuchy idú naplno); cam = [vzdialenosť, výška] kamery
export const VT = {
  car: { n: 'Auto', hp: 350, arm: 1, h: 1.6, step: 0.6, cam: [7.5, 2.6], seat: 1, w: 'horn' },
  tank: { n: 'Tank', hp: 1500, arm: 0.1, h: 2.4, step: 0.7, cam: [10, 3.6], seat: 1.8, w: 'cannon' },
  heli: { n: 'Vrtuľník', hp: 700, arm: 0.35, h: 2.4, step: 0.6, cam: [12, 3.2], seat: 1.4, w: 'minigun', alt: 'rocket' },
  jet: { n: 'Stíhačka', hp: 500, arm: 0.35, h: 2.2, step: 0.6, cam: [18, 4.5], seat: 1.4, w: 'jetgun', alt: 'missile' },
  mg: { n: 'Ťažký guľomet', hp: 900, arm: 0.3, h: 1.5, step: 0, cam: [3.6, 2.1], seat: 0.1, w: 'hmg' },
  plane: { n: 'Lietadlo', hp: 450, arm: 0.4, h: 2.2, step: 0.6, cam: [16, 4.2], seat: 1.4, w: 'planegun', alt: 'rocket' },
  bomber: { n: 'Bombardér', hp: 1200, arm: 0.3, h: 3.2, step: 0.6, cam: [30, 8], seat: 2.2, w: 'bomb' },
};
export const VDIM = { car: [0.95, 1.6, 2.1], tank: [1.7, 2.4, 3.1], heli: [1.2, 2.5, 3.6], jet: [3.2, 2.2, 5.6], mg: [0.6, 1.5, 0.9], plane: [4, 2.2, 4.4], bomber: [7, 3.4, 8.5] }; // pol-šírka, výška, pol-dĺžka (zásahy)
export const WING = new Set(['jet', 'plane', 'bomber']), AIR = new Set(['heli', 'jet', 'plane', 'bomber']); // lietadlá s krídlami; všetko, čo lieta
export const FLY = { jet: [78, 1.25, 24, 16], plane: [58, 1.6, 18, 13], bomber: [50, 0.75, 22, 8] }; // max rýchlosť, obratnosť, pod touto rýchlosťou padá, zrýchlenie
export const AIRR = { heli: 5.5, jet: 5, plane: 5.5, bomber: 11 }; // polomer na zrážku vo vzduchu (krídla, rotor)
// proj = [rýchlosť, gravitácia, polomer výbuchu, poškodenie, veľkosť]
export const VW = {
  cannon: { n: 'Kanón', s: '💥 TANK', rate: 2.2, proj: [95, 4, 5.5, 160, 0.3], snd: 'cannon' },
  minigun: { n: 'Guľomet', s: '🚁', rate: 0.07, dmg: 14, spread: 0.022, snd: 'smg' },
  rocket: { n: 'Rakety', s: '🚀', rate: 0.8, proj: [80, 0, 5, 110, 0.22], snd: 'rocket' },
  jetgun: { n: 'Kanón', s: '✈', rate: 0.06, dmg: 16, spread: 0.014, snd: 'ar' },
  missile: { n: 'Rakety', s: '🚀', rate: 1.5, proj: [120, 0, 6.5, 150, 0.28], snd: 'rocket' },
  grenade: { n: 'Granát', s: '💣', proj: [19, 9.8, 7, 160, 0.09], snd: 'knife', fuse: 2.5 },
  nmini: { n: 'Mini granát', s: '💣', proj: [18, 9.8, 4, 95, 0.06], snd: 'knife', fuse: 1.8 },
  nsmoke: { n: 'Dymový granát', s: '💨', proj: [18, 9.8, 1, 0, 0.08], snd: 'knife', fuse: 1.6 },
  nfire: { n: 'Zápalný granát', s: '🔥', proj: [17, 9.8, 4, 30, 0.08], snd: 'knife', fuse: 1.6 },
  nflash: { n: 'Oslepujúci granát', s: '✨', proj: [19, 9.8, 9, 0, 0.08], snd: 'knife', fuse: 1.5 },
  rpg: { n: 'Raketomet', s: '🚀', proj: [70, 1.5, 6, 170, 0.2], snd: 'rocket' },
  law: { n: 'M72 LAW', s: '🚀', proj: [105, 0.6, 5, 150, 0.16], snd: 'rocket' },
  pzf: { n: 'Panzerfaust 3', s: '🚀', proj: [165, 0.8, 8, 260, 0.22], snd: 'rocket' },
  javelin: { n: 'Javelin', s: '🚀', proj: [95, 0, 6.5, 320, 0.2], snd: 'rocket' },
  stinger: { n: 'Stinger', s: '🚀', proj: [170, 0, 5.5, 170, 0.18], snd: 'rocket' },
  hmg: { n: 'Guľomet', s: 'HMG', rate: 0.09, dmg: 38, spread: 0.01, snd: 'ar' },
  spit: { n: 'Kyselina', s: '🤮', proj: [22, 6, 2.6, 20, 0.16], snd: 'knife', acid: true },
  planegun: { n: 'Guľomety', s: '🛩', rate: 0.075, dmg: 15, spread: 0.018, snd: 'ar' },
  turak: { n: 'Privarený samopal', s: '🔫', rate: 0.1, dmg: 22, spread: 0.03, snd: 'ar' }, // veže z kufríkov (TUR)
  sonic: { n: 'Nadzvuková raketa', s: '☄', proj: [420, 0, 9, 450, 0.22], snd: 'rocket' },
  bomb: { n: 'Bomby', s: '💣 BOMBA', rate: 0.45, proj: [0, 9.8, 10, 240, 0.5], snd: 'knife', drop: true, life: 14 }, // padá s rýchlosťou lietadla
};
export const ZK = [ // druhy zombíkov: meno, životy, rýchlosť, úder, mierka, farba; 4 = titan (boss vysoký ako 4 poschodia)
  ['Zombík', 100, 2.4, 14, 1, 0x6f8a5a], ['Bežec', 70, 5.4, 10, 0.92, 0x8a7a4a], ['Obor', 550, 1.9, 38, 1.4, 0x4a5a48],
  ['Pľuvač', 80, 2.6, 10, 1, 0x86b03a], ['Titan', 9000, 1.8, 70, 6.5, 0x6a1c1c],
  ['Výbušák', 120, 2.1, 0, 1.15, 0xb3a33a], ['Pancierník', 320, 2.2, 22, 1.08, 0x3d4650], ['Plazivec', 60, 3.6, 12, 0.95, 0x7a6a5a],
];
export const ZCASH = [10, 15, 50, 20, 1000, 25, 40, 15]; // odmena za druh zombíka
export const SHOP = { // obchod v batohu (len proti horde): názov, znak, cena, popis
  nade: ['Granáty a rakety', '💣', 60, 'doplní 2 + 2'], medkit: ['Lekárnička', '🩹', 80, 'do batohu'], morf: ['Morffilum', '💉', 60, 'do batohu'],
  barr: ['Barikáda', '🧱', 120, 'múr z vriec pred teba'], mina: ['Mína', '💥', 90, 'položí sa pod nohy, vybuchne pri zombíkovi (max 6)'],
  jet: ['Jetpack', '🚀', 250, '10 s lietania'], nocne: ['Nočné videnie', '🥽', 100, '30 s'],
  armor: ['Pancier', '🦺', 200, '−40 % zranení do smrti'], dmg: ['Silnejšie náboje', '🔥', 300, '+25 % poškodenie, max 3×'],
  mag: ['Väčší zásobník', '📦', 200, '+50 % nábojov v hlavnej zbrani, max 2×'], box: ['Debna so zbraňou', '🎁', 150, 'náhodná hlavná zbraň'],
};
export const SIEGE = [18, 10, 180, 360]; // kampaň Kuzmice, nápor na dom: zombíkov sólo, navyše vo dvojici, sekúnd na prípravu (aj pred výpadkom prúdu), peniaze na barikády (3 × 120)
// kufrík s vežou od robotníka: názov, znak, cena, dosah m, s medzi výstrelmi, zásobník, s nabíjania, zbraň (VW), otáčanie rad/s, popis
export const TUR = {
  ak: ['Privarený samopal', '🔫', 300, 45, 0.1, 75, 3, 'turak', 6, 'AK-47 privarený k železnej konštrukcii, veľký bubnový zásobník'],
  rak: ['Raketomety 4×', '🚀', 600, 70, 0.25, 4, 5, 'rocket', 3, 'štyri raketomety: salva, potom nabíjanie'],
  sonic: ['Nadzvukové rakety', '☄', 1000, 220, 0, 1, 2.5, 'sonic', 2, 'obrovský dosah, presné, nezostreliteľné, veľký výbuch'],
};
export const TURCAB = [80, 6]; // dĺžka kábla do zásuvky m, najviac veží jedného hráča
export const FUSE = [8, 3, 5]; // kampaň Kuzmice, poistky: sekúnd pri stĺpe, do koľkých metrov sa ráta, najviac zombíkov naraz v tme
export const STORE = [14, 6, 18, 300]; // kampaň Kuzmice, obchod: zombíkov sólo, navyše vo dvojici, do koľkých metrov od obchodu sa útok spustí, odmena 💰 každému
export const BENZ = [3, 3, 6, 6]; // kampaň Kuzmice, agregát: kanistrov v garážach, do koľkých metrov od agregátu sa tankuje, sekúnd tankovania, najviac zombíkov naraz v tme
export const HOLD = [60, 6, 12]; // kampaň Kuzmice, Marko drží dvere: koľko sekúnd vydržia, najviac zombíkov naraz dovtedy, koľko ich vtrhne, keď padnú
export const LENKA = [4, 10]; // kampaň Kuzmice, Lenka: najviac zombíkov naraz počas jej záchrany, do koľkých metrov od vrtuľníka musí byť pri štarte
export const START = [40, 10]; // kampaň Kuzmice, Svitanie: koľko sekúnd štartuje motor vrtuľníka, najviac zombíkov naraz počas štartu
// zručnosti: XP dávajú úrovne (úroveň L od LEVEL·L·(L+1) XP: 50, 150, 300, 500…), každá úroveň = 1 bod; v strome sa odomyká zhora nadol
// [kľúč, názov, ikona, [[zručnosť, popis, účinok, hodnota], …]]; účinky: dmg = poškodenie +, rel = čas nabíjania ×, arm = zranenia ×, regen = život za s +, spd = pohyb ×, cash = peniaze na štart, vest = vesta na štart,
// cheap = ceny v obchode ×, mag = zásobník +, bag = predmet do batohu (5. položka = ktorý), loot = peniaze za zabitie +, xp = získané XP +
export const LEVEL = 25;
export const STAGE_XP = 15; // kampaň: XP za každú splnenú časť misie
export const TREES = [
  ['strelec', 'Strelec', '🎯', [['Pevná ruka', 'poškodenie +6 %', 'dmg', 0.06], ['Rýchle prsty', 'nabíjanie −10 %', 'rel', 0.9], ['Ostré oko', 'poškodenie +6 %', 'dmg', 0.06], ['Cvik zo strelnice', 'nabíjanie −10 %', 'rel', 0.9], ['Kuzmická muška', 'poškodenie +10 %', 'dmg', 0.1]]],
  ['prezitie', 'Prežitie', '❤️', [['Hrubá koža', 'zranenia −6 %', 'arm', 0.94], ['Tuhý koreň', 'život +1 za sekundu', 'regen', 1], ['Dedinský pancier', 'zranenia −6 %', 'arm', 0.94], ['Domáca slivovica', 'život +1 za sekundu', 'regen', 1], ['Vesta od Marka', 'začínaš s vestou', 'vest', 1]]],
  ['svagor', 'Gazda', '💰', [['Úspory', '+100 💰 na začiatku', 'cash', 100], ['Ľahké nohy', 'pohyb +5 %', 'spd', 1.05], ['Výplata', '+150 💰 na začiatku', 'cash', 150], ['Behač', 'pohyb +5 %', 'spd', 1.05], ['Gazdova kasa', '+250 💰 na začiatku', 'cash', 250]]],
  ['technik', 'Technik', '🔧', [['Zľava u známeho', 'obchod −10 %', 'cheap', 0.9], ['Väčší zásobník', 'náboje v hlavnej zbrani +25 %', 'mag', 0.25], ['Dobrá cena', 'obchod −10 %', 'cheap', 0.9], ['Zásobník navyše', 'náboje v hlavnej zbrani +25 %', 'mag', 0.25], ['Kamarát zo železiarstva', 'obchod −15 %', 'cheap', 0.85]]],
  ['zdravotnik', 'Zdravotník', '🩹', [['Lekárnička navyše', '+1 🩹 do batohu', 'bag', 1, 'medkit'], ['Morffilum', '+1 💉 do batohu', 'bag', 1, 'morf'], ['Baterka v tme', '+1 🥽 nočné videnie', 'bag', 1, 'nocne'], ['Druhá lekárnička', '+1 🩹 do batohu', 'bag', 1, 'medkit'], ['Poľná nemocnica', '+2 🩹 do batohu', 'bag', 2, 'medkit']]],
  ['lovec', 'Lovec', '🏹', [['Odmena', 'peniaze za zabitie +15 %', 'loot', 0.15], ['Skúsený', 'XP +10 %', 'xp', 0.1], ['Lovecká odmena', 'peniaze za zabitie +15 %', 'loot', 0.15], ['Veterán', 'XP +10 %', 'xp', 0.1], ['Lovec trofejí', 'peniaze za zabitie +25 %', 'loot', 0.25]]],
];
export const LOCK = 200; // zamknutý dom-úkryt (len proti horde): cena za odomknutie bonusu, platí sa raz za dom
export const STANDS =[['r870', 250], ['m249', 400], ['pkm', 500], ['m82', 600]]; // stojany so zbraňou pri základni (len proti horde): zbraň, cena
export const ZN = 64, WAVES = 20; // najviac zombíkov naraz, počet vĺn (každá piata s titanom)
export const WN = { zombie: ['Zombík', '🧟'], car: ['Auto', '🚗'], tankram: ['Tank', '🛞 TANK'], air: ['Nálet', '✈ NÁLET'], crash: ['Havária', '💥'], fall: ['Pád', '🪂'], drone: ['Dron', '🚀 DRON'], kamikaze: ['Kamikadze dron', '🛸 KAMIKADZE'], bio: ['Jedovatý plyn', '☣ PLYN'], nfire: ['Zápalný granát', '🔥'], napalm: ['Napalm', '🔥 NAPALM'], atom: ['Atómovka', '☢ ATÓMOVKA'], boom: ['Výbuch', '💥'], stomp: ['Titan', '🦶'] };
export const wName = (k) => W[k]?.n || VW[k]?.n || WN[k]?.[0] || 'Výbuch';
export const wShort = (k) => W[k]?.s || VW[k]?.s || WN[k]?.[1] || '💥';
export const DIFF = [{ err: 0.055, react: 0.8 }, { err: 0.032, react: 0.5 }, { err: 0.018, react: 0.3 }];
export const BOT_NAMES = ['Fero', 'Jožo', 'Mišo', 'Dušan', 'Ďuro', 'Ondro', 'Šimon', 'Maťo', 'Kubo', 'Tono'];
export const BOT_COL = [0x6f7f45, 0x8a6f4a, 0x5d6b78, 0x7a5a7a, 0x4f7a6a, 0x9a8a50, 0x6a5040, 0x50607a, 0x7a7040, 0x5a7a50];
export const CAR_COL = [0xc0392b, 0x2e86de, 0xecf0f1, 0xf1c40f, 0x27ae60, 0x34495e];
export const MATCH_TIME = 360;
export const PREFIX = 'svagorstrike-v1-';
