// Call of Švagor — hra (Three.js + PeerJS). Mapy, kolízie a cesty botov sú v logic.js.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createMusic } from './hudba.js?v=2612042304';
import { LINES, SPEAKERS, NPC_TALK } from './pribeh.js?v=2612042304';
import { near, MAPS, VEH_R, buildMap, buildGrid, findPath, randomFree, moveBody, rayBox, rayMap, bodyFree, withExtra, flowField, flowStep, rayHit, rayExit, blockedAt, inPoly, distSeg, openSpots, onLand, waterGrid, ISLANDS, carveBox, addBox, indexBoxes, ringSpots } from './logic.js?v=2612042304';

const $ = (id) => document.getElementById(id);
// úložisko: ak ho prehliadač blokuje (súkromný režim, prísne nastavenia, vstavané prehliadače), hra beží s dočasnou pamäťou namiesto pádu
const store = (() => { try { localStorage.setItem('_t', '1'); localStorage.removeItem('_t'); return localStorage; } catch { const m = {}; return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: (k) => { delete m[k]; } }; } })();
const TOUCH = matchMedia('(pointer: coarse)').matches || location.search.includes('touch'); // ?touch = dotykové rozhranie aj na počítači (test)
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const angDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const dirOf = (yaw, pitch) => [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
const CR = 0.5; // o koľko je čupiaci hráč nižší
const eye = (e) => [e.x, e.y + 1.6 - (e.crouch ? CR : 0), e.z];
const r2 = (v) => Math.round(v * 100) / 100;

// ---------- zbrane, vozidlá, nastavenia ----------
// v = úsťová rýchlosť (m/s), fall = [odkiaľ, pokiaľ, najmenší násobok] poškodenia podľa vzdialenosti, pen = prieraznosť 0–1
const W = {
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
const WKEYS = ['ak47', 'm16', 'mp5', 'p90', 'scorpion', 'r870', 'm249', 'pkm', 'm60', 'mg42', 'svd', 'm24', 'awm', 'm82']; // hlavné zbrane na výber; 2 = revolver, 3 = nôž, 4 = granát, 5 = raketomet
// raketomety na výber (slot 5): rýchlosť, spád, polomer, poškodenie, veľkosť, počet rakiet, pauza; navádzané (hom) hľadajú vozidlo (pozemné / letecké)
const LNCH = {
  rpg: { n: 'RPG-7', vw: 'rpg', rk: 2, rate: 2.5, len: 0.95, info: 'nenavádzaný, 2 rakety' },
  law: { n: 'M72 LAW', vw: 'law', rk: 3, rate: 1.6, len: 0.75, info: 'ľahký, 3 rakety, rýchly' },
  pzf: { n: 'Panzerfaust 3', vw: 'pzf', rk: 1, rate: 4, len: 1.0, info: 'veľká trieštivá hlavica, 1 raketa' },
  javelin: { n: 'FGM-148 Javelin', vw: 'javelin', rk: 1, rate: 4, len: 0.8, hom: 'ground', info: 'navádzaný na pozemné vozidlá' },
  stinger: { n: 'FIM-92 Stinger', vw: 'stinger', rk: 2, rate: 3, len: 1.0, hom: 'air', info: 'navádzaný na lietadlá' },
};
const LKEYS = Object.keys(LNCH);
// granáty na výber (slot 4): druh, kusy v ruke, popis
const NADE = {
  frag: { n: 'M67 trieštivý', vw: 'grenade', k: 2, info: 'klasický, 7 m' },
  mini: { n: 'Mini granáty', vw: 'nmini', k: 2, info: 'hodí 3 malé naraz, každý 4 m' },
  smoke: { n: 'Dymový', vw: 'nsmoke', k: 3, info: 'biely dym 12 s, kryje pred zrakom' },
  fire: { n: 'Zápalný', vw: 'nfire', k: 2, info: 'ohnivá škvrna 9 s' },
  flash: { n: 'Oslepujúci', vw: 'nflash', k: 2, info: 'oslepí a omráči zombíkov i ľudí v dosahu' },
};
const NKEYS = Object.keys(NADE);
const SLOTS = ['', 'revolver', 'knife', 'grenade', 'rpg'];
// cez čo guľka prejde a koľko jej ostane (× prieraznosť zbrane); kameň a betón ju zastavia
const PEN = { crate: 0.6, trunk: 0.6, hedge: 0.95, leaves: 0.95, container: 0.45, garage: 0.45, stairs: 0.4, roof: 0.4, hangar: 0.45, sandbag: 0.2 };
// poškodenie podľa miesta zásahu ako v CoD: hlava a hruď viac, ruky a nohy menej (SVD zabije do hrude jednou ranou, do brucha dvoma)
const ZONES = new Set(['head', 'chest', 'body', 'armL', 'armR', 'leg']);
const zoneMul = (w, z) => (z === 'head' ? w.head : z === 'leg' ? w.leg : z === 'chest' ? w.chest ?? 1.1 : z === 'armL' || z === 'armR' ? 0.9 : 1);
const IMPACT = { crate: 0x9a7040, trunk: 0x7a5a3a, hedge: 0x4f8a3a, leaves: 0x4f8a3a, container: 0xffe08a, garage: 0xffe08a, stairs: 0xffe08a, platform: 0xffe08a, sand: 0xd9c08f, grass: 0x6f8a4a, sandbag: 0xb09a70 };
// arm = násobok poškodenia od guľiek (výbuchy idú naplno); cam = [vzdialenosť, výška] kamery
const VT = {
  car: { n: 'Auto', hp: 350, arm: 1, h: 1.6, step: 0.6, cam: [7.5, 2.6], seat: 1, w: 'horn' },
  tank: { n: 'Tank', hp: 1500, arm: 0.1, h: 2.4, step: 0.7, cam: [10, 3.6], seat: 1.8, w: 'cannon' },
  heli: { n: 'Vrtuľník', hp: 700, arm: 0.35, h: 2.4, step: 0.6, cam: [12, 3.2], seat: 1.4, w: 'minigun', alt: 'rocket' },
  jet: { n: 'Stíhačka', hp: 500, arm: 0.35, h: 2.2, step: 0.6, cam: [18, 4.5], seat: 1.4, w: 'jetgun', alt: 'missile' },
  mg: { n: 'Ťažký guľomet', hp: 900, arm: 0.3, h: 1.5, step: 0, cam: [3.6, 2.1], seat: 0.1, w: 'hmg' },
  plane: { n: 'Lietadlo', hp: 450, arm: 0.4, h: 2.2, step: 0.6, cam: [16, 4.2], seat: 1.4, w: 'planegun', alt: 'rocket' },
  bomber: { n: 'Bombardér', hp: 1200, arm: 0.3, h: 3.2, step: 0.6, cam: [30, 8], seat: 2.2, w: 'bomb' },
};
const VDIM = { car: [0.95, 1.6, 2.1], tank: [1.7, 2.4, 3.1], heli: [1.2, 2.5, 3.6], jet: [3.2, 2.2, 5.6], mg: [0.6, 1.5, 0.9], plane: [4, 2.2, 4.4], bomber: [7, 3.4, 8.5] }; // pol-šírka, výška, pol-dĺžka (zásahy)
const WING = new Set(['jet', 'plane', 'bomber']), AIR = new Set(['heli', 'jet', 'plane', 'bomber']); // lietadlá s krídlami; všetko, čo lieta
const FLY = { jet: [78, 1.25, 24, 16], plane: [58, 1.6, 18, 13], bomber: [50, 0.75, 22, 8] }; // max rýchlosť, obratnosť, pod touto rýchlosťou padá, zrýchlenie
const AIRR = { heli: 5.5, jet: 5, plane: 5.5, bomber: 11 }; // polomer na zrážku vo vzduchu (krídla, rotor)
// proj = [rýchlosť, gravitácia, polomer výbuchu, poškodenie, veľkosť]
const VW = {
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
  bomb: { n: 'Bomby', s: '💣 BOMBA', rate: 0.45, proj: [0, 9.8, 10, 240, 0.5], snd: 'knife', drop: true, life: 14 }, // padá s rýchlosťou lietadla
};
const ZK = [ // druhy zombíkov: meno, životy, rýchlosť, úder, mierka, farba; 4 = titan (boss vysoký ako 4 poschodia)
  ['Zombík', 100, 2.4, 14, 1, 0x6f8a5a], ['Bežec', 70, 5.4, 10, 0.92, 0x8a7a4a], ['Obor', 550, 1.9, 38, 1.4, 0x4a5a48],
  ['Pľuvač', 80, 2.6, 10, 1, 0x86b03a], ['Titan', 9000, 1.8, 70, 6.5, 0x6a1c1c],
  ['Výbušák', 120, 2.1, 0, 1.15, 0xb3a33a], ['Pancierník', 320, 2.2, 22, 1.08, 0x3d4650], ['Plazivec', 60, 3.6, 12, 0.95, 0x7a6a5a],
];
const ZCASH = [10, 15, 50, 20, 1000, 25, 40, 15]; // odmena za druh zombíka
const SHOP = { // obchod v batohu (len proti horde): názov, znak, cena, popis
  nade: ['Granáty a rakety', '💣', 60, 'doplní 2 + 2'], medkit: ['Lekárnička', '🩹', 80, 'do batohu'], morf: ['Morffilum', '💉', 60, 'do batohu'],
  barr: ['Barikáda', '🧱', 120, 'múr z vriec pred teba'], mina: ['Mína', '💥', 90, 'položí sa pod nohy, vybuchne pri zombíkovi (max 6)'],
  jet: ['Jetpack', '🚀', 250, '10 s lietania'], nocne: ['Nočné videnie', '🥽', 100, '30 s'],
  armor: ['Pancier', '🦺', 200, '−40 % zranení do smrti'], dmg: ['Silnejšie náboje', '🔥', 300, '+25 % poškodenie, max 3×'],
};
const ZN = 64, WAVES = 20; // najviac zombíkov naraz, počet vĺn (každá piata s titanom)
const WN = { zombie: ['Zombík', '🧟'], car: ['Auto', '🚗'], tankram: ['Tank', '🛞 TANK'], air: ['Nálet', '✈ NÁLET'], crash: ['Havária', '💥'], fall: ['Pád', '🪂'], drone: ['Dron', '🚀 DRON'], kamikaze: ['Kamikadze dron', '🛸 KAMIKADZE'], bio: ['Jedovatý plyn', '☣ PLYN'], nfire: ['Zápalný granát', '🔥'], napalm: ['Napalm', '🔥 NAPALM'], atom: ['Atómovka', '☢ ATÓMOVKA'], boom: ['Výbuch', '💥'], stomp: ['Titan', '🦶'] };
const wName = (k) => W[k]?.n || VW[k]?.n || WN[k]?.[0] || 'Výbuch';
const wShort = (k) => W[k]?.s || VW[k]?.s || WN[k]?.[1] || '💥';
const DIFF = [{ err: 0.055, react: 0.8 }, { err: 0.032, react: 0.5 }, { err: 0.018, react: 0.3 }];
const BOT_NAMES = ['Fero', 'Jožo', 'Mišo', 'Dušan', 'Ďuro', 'Ondro', 'Šimon', 'Maťo', 'Kubo', 'Tono'];
const BOT_COL = [0x6f7f45, 0x8a6f4a, 0x5d6b78, 0x7a5a7a, 0x4f7a6a, 0x9a8a50, 0x6a5040, 0x50607a, 0x7a7040, 0x5a7a50];
const CAR_COL = [0xc0392b, 0x2e86de, 0xecf0f1, 0xf1c40f, 0x27ae60, 0x34495e];
const MATCH_TIME = 360;
const PREFIX = 'svagorstrike-v1-';

const cfg = Object.assign({ q: 'auto', name: '', sens: 1, autoFire: TOUCH, mode: 'zombie', bots: 5, diff: 1, limit: 20, weapon: 'ak47', map: 'komenskeho', weather: 'day', btn: 1, music: 0.6, voice: true, ff: true, padSens: 1, padInvert: false, launcher: 'rpg', nade: 'frag', autoReload: true, navArrow: true }, (() => { try { return JSON.parse(store.getItem('svagor_cfg') || '{}') || {}; } catch { return {}; } })()); // nový hráč začína hordou na sídlisku
if (!MAPS[cfg.map] || MAPS[cfg.map].hidden) cfg.map = 'mesto';
if (!WKEYS.includes(cfg.weapon)) cfg.weapon = 'ak47';
if (!LNCH[cfg.launcher]) cfg.launcher = 'rpg';
if (!NADE[cfg.nade]) cfg.nade = 'frag';
const saveCfg = () => store.setItem('svagor_cfg', JSON.stringify(cfg));
const myName = () => cfg.name || 'Hráč';

// ---------- hodnosti: XP za zabitia a výhry, vyššia hodnosť odomyká zbrane (uložené v tomto prehliadači) ----------
const RANKS = ['Vojak', 'Slobodník', 'Desiatnik', 'Čatár', 'Rotmajster', 'Poručík', 'Kapitán', 'Major', 'Plukovník', 'Generál švagor'];
const UNLOCK = { ak47: 0, mp5: 0, m16: 0, scar: 1, ump45: 1, r870: 1, g36: 2, vector: 2, scorpion: 2, aug: 3, p90: 3, spas12: 3, svd: 4, m14: 4, m249: 5, pkm: 5, m24: 5, mg42: 6, m60: 6, awm: 7, m82: 8 }; // od ktorej hodnosti (v nastaveniach sa dá vypnúť)
const GG = ['mp5', 'scorpion', 'p90', 'ak47', 'm16', 'r870', 'svd']; // preteky zbraní: každé zabitie = ďalšia zbraň
let xp = Math.max(0, Math.floor(+store.getItem('svagor_xp')) || 0), xpGain = 0;
const rankAt = (r) => 30 * r * (r + 1); // XP potrebné na hodnosť r: 60, 180, 360, 600, 900…
const rankOf = (x) => { let r = 0; while (r < RANKS.length - 1 && x >= rankAt(r + 1)) r++; return r; };
const locked = (k) => !cfg.allGuns && (UNLOCK[k] || 0) > rankOf(xp); // zbraň čaká na hodnosť, pokiaľ nie je zapnuté „všetky zbrane“
if (locked(cfg.weapon)) cfg.weapon = 'ak47';
function addXp(n) {
  const r0 = rankOf(xp);
  xp += n; xpGain += n; store.setItem('svagor_xp', xp);
  const r = rankOf(xp);
  if (r > r0) { pop('⭐ POVÝŠENIE · ' + RANKS[r].toUpperCase()); sfx('ready'); for (const k of WKEYS) if (UNLOCK[k] > r0 && UNLOCK[k] <= r) pop('🔓 ' + W[k].n.toUpperCase()); renderRank(); }
}
function renderRank() { // riadok s hodnosťou v menu + tlačidlá zbraní so zámkami
  const r = rankOf(xp);
  $('rank').textContent = `⭐ ${RANKS[r]} · ${xp} XP` + (r < RANKS.length - 1 ? ` · ${RANKS[r + 1]} o ${rankAt(r + 1) - xp} XP` : '');
  for (const box of document.querySelectorAll('.wsel')) box.innerHTML = WKEYS.map((k) => `<button class="wbtn${k === cfg.weapon ? ' sel' : ''}${locked(k) ? ' lock' : ''}" data-w="${k}" title="${esc(W[k].n)}${locked(k) ? ' 🔒 ' + RANKS[UNLOCK[k]] : ''}"><img class="wic" alt="" src="${weaponIcon(k)}"><small>${esc(TOUCH ? W[k].s : W[k].n)}</small></button>`).join('')
    + '<div class="lsel">' + LKEYS.map((k) => `<button class="lbtn${k === cfg.launcher ? ' sel' : ''}" data-l="${k}" title="${esc(LNCH[k].info)}"><img class="wic" alt="" src="${weaponIcon('L_' + k)}"><small>${esc(LNCH[k].n)}</small></button>`).join('') + '</div>'
    + '<div class="lsel">' + NKEYS.map((k) => `<button class="lbtn nbtn${k === cfg.nade ? ' sel' : ''}" data-n="${k}" title="${esc(NADE[k].info)}"><img class="wic" alt="" src="${weaponIcon('grenade')}"><small>${esc(NADE[k].n)}</small></button>`).join('') + '</div>';
}
const myGun = () => (match.mode === 'gun' ? GG[Math.min(me.kills, GG.length - 1)] : cfg.weapon);
function setGun(e) { // preteky zbraní: zbraň podľa počtu zabití
  const g = GG[Math.min(e.kills, GG.length - 1)];
  if (e.primary === g) return;
  Object.assign(e, { weapon: g, primary: g, slot: 0, ammo: W[g].mag, reloadEnd: 0, ammoBy: {} });
  if (e === me) { buildVM(g); setControls(); pop('🔫 ' + W[g].n.toUpperCase()); }
}

// ---------- stav ----------
let role = 'solo'; // solo | host | guest
let state = 'menu'; // menu | lobby | play | end
let paused = false, me = null, now = 0, timeLeft = 0, uavUntil = 0, killer = null, roomCode = '';
let streakReady = [false, false];
const multi = { n: 0, t: -9 };
const match = { mode: 'ffa', limit: 20, diff: 1, map: 'mesto' };
const ents = new Map(), vehicles = new Map();
const owns = (e) => (role === 'guest' ? e.id === 'g' : e.id !== 'g');
const myVeh = () => (me?.inVeh ? vehicles.get(me.inVeh) : null);
// vozidlo počíta ten, komu patrí vodič; prázdne počíta hostiteľ
function simV(v) { const d = v.driver && ents.get(v.driver); return d ? owns(d) : role !== 'guest'; }

// ---------- scéna ----------
const canvas = $('c');
const renderer = (() => {
  try { return new THREE.WebGLRenderer({ canvas, antialias: !TOUCH, powerPreference: 'high-performance' }); }
  catch (e) { document.body.insertAdjacentHTML('afterbegin', '<div style="position:fixed;inset:0;z-index:99;display:flex;align-items:center;justify-content:center;padding:24px;text-align:center;background:#0b0f14;color:#fff;font:18px system-ui">Tento prehliadač nepodporuje WebGL 2. Skús aktualizovať Safari, Chrome, Firefox alebo Edge, prípadne zapnúť hardvérové zrýchlenie.</div>'); throw e; }
})();
renderer.shadowMap.enabled = true;
renderer.shadowMap.autoUpdate = false;
let frameN = 0;
renderer.autoClear = false;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xa9c9e2);
scene.fog = new THREE.Fog(0xa9c9e2, 45, 130);
const camera = new THREE.PerspectiveCamera(78, 1, 0.05, 700);
camera.rotation.order = 'YXZ';
const hemi = new THREE.HemisphereLight(0xe8f2ff, 0x6b5f4f, 1.7);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff1d6, 2.4);
sun.castShadow = true;
Object.assign(sun.shadow.camera, { left: -55, right: 55, top: 55, bottom: -55, near: 1, far: 170 });
sun.shadow.mapSize.set(TOUCH ? 1024 : 2048, TOUCH ? 1024 : 2048);
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.04;
scene.add(sun, sun.target);
// baterka na zbrani (sídlisko v noci a v búrke), svetlo najbližšieho ohňa a najbližšej lampy; svetlá sú v scéne stále, aby sa shadery neprekladali
const torch = new THREE.SpotLight(0xfff1d8, 0, 42, 0.46, 0.6, 1.2), fireLight = new THREE.PointLight(0xff7a2a, 0, 18, 1.5), lampLight = new THREE.PointLight(0xffc46a, 0, 14, 1.5);
scene.add(torch, torch.target, fireLight, lampLight);
// obloha: kupola s prechodom od obzoru (farba hmly) k tmavšiemu zenitu + slnko; ide s kamerou
const sky = new THREE.Mesh(new THREE.SphereGeometry(600, 16, 10), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
sky.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(sky.geometry.attributes.position.count * 3), 3));
sky.renderOrder = -1; sky.frustumCulled = false;
const sunDisc = new THREE.Mesh(new THREE.CircleGeometry(26, 20), new THREE.MeshBasicMaterial({ color: 0xfff6d0, fog: false, depthWrite: false }));
sunDisc.position.set(28, 60, 18).normalize().multiplyScalar(560); sunDisc.lookAt(0, 0, 0);
sky.add(sunDisc); scene.add(sky);
renderer.shadowMap.type = THREE.PCFSoftShadowMap; // mäkšie okraje tieňov
// oblaky: veľké mäkké škvrny vysoko nad mapou, pomaly plávajú (spoločná textúra, 12 spritov; vytvoria sa pri prvom snímku, keď existuje glowTex)
let clouds = null;
function tickClouds(dt) {
  if (!clouds) {
    clouds = new THREE.Group();
    for (let i = 0; i < 12; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false, fog: false })); s.scale.set(rnd(90, 180), rnd(28, 50), 1); s.position.set(rnd(-450, 450), rnd(150, 230), rnd(-450, 450)); clouds.add(s); }
    scene.add(clouds);
  }
  clouds.visible = weather === 'day';
  for (const s of clouds.children) { s.position.x += 3 * dt; if (s.position.x > 480) s.position.x = -480; }
  clouds.position.set(camera.position.x * 0.9, 0, camera.position.z * 0.9);
}function setSky(hex) {
  const p = sky.geometry.attributes.position, c = sky.geometry.attributes.color, h = new THREE.Color(hex), z = new THREE.Color(hex).multiply(new THREE.Color(0.42, 0.6, 0.95)), t = new THREE.Color();
  for (let i = 0; i < p.count; i++) { t.lerpColors(h, z, Math.sqrt(Math.min(1, Math.max(0, p.getY(i) / 600)))); c.setXYZ(i, t.r, t.g, t.b); }
  c.needsUpdate = true;
}
// počasie: deň, noc (mesiac, krátka hmla), dážď (sivá obloha, čiarky dažďa okolo kamery = 1 vykreslenie)
const RAIN_VOL = 0.085; // hlasitosť dažďa: tichší než predtým (0,12 ostrého šumu), aby nezakrýval reč
const RAIN_N = 500, rain =new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xc8d4e0, transparent: true, opacity: 0.4, fog: false, depthWrite: false }));
{
  const p = new Float32Array(RAIN_N * 12); // každá čiarka dvakrát o 20 m nad sebou, aby sa pád dal plynule opakovať
  for (let i = 0; i < RAIN_N; i++) { const x = rnd(-16, 16), y = rnd(-10, 10), z = rnd(-16, 16); p.set([x, y, z, x + 0.05, y - 0.7, z, x, y + 20, z, x + 0.05, y + 19.3, z], i * 12); }
  rain.geometry.setAttribute('position', new THREE.BufferAttribute(p, 3));
  rain.frustumCulled = false; rain.visible = false; scene.add(rain);
}
const WEATHER = { // [obloha, najďalšia hmla, svetlo oblohy, slnko, farba slnka, kotúč]
  day: [null, 1e9, 1.7, 2.4, 0xfff1d6, 0xfff6d0], night: [0x0c1424, 75, 0.5, 0.55, 0x9fb4ff, 0xe8ecf5], rain: [0x8b959d, 85, 1.25, 0.9, 0xdfe6ea, 0x9aa3aa],
};
// sídlisko proti horde má vlastnú hororovú náladu: šero s krvavým slnkom, tmavá noc s mesiacom, búrka s bleskami; hustá hmla od pár metrov
// [obloha a hmla, najďalšia hmla, svetlo oblohy, slnko/mesiac, ich farba, kotúč, farba oblohy, farba zeme, baterka]
const HW = {
  day: [0xbfdcef, 190, 1.7, 2.0, 0xfff1d6, 0xfff6d0, 0xe8f2ff, 0x7d8f5a, 0], // svetlý slnečný deň (predtým šero s krvavým slnkom)
  night: [0x06090d, 52, 0.38, 0.45, 0x8aa0c8, 0xd6dbe4, 0x90a2bc, 0x141210, 1],
  rain: [0x262c2f, 62, 0.62, 0.4, 0xa8b0b8, 0x7a8288, 0x9fabb2, 0x1c1a18, 1],
};
let weather = 'day';
const horrorOn = () => !!MAP && MAP.zombie; // hororová nálada: mapa sídliska
function applyWeather(w = weather) {
  if (!MAP) return;
  weather = WEATHER[w] ? w : 'day';
  const H = horrorOn() ? HW[weather] : null, [skyC, far, hi, si, sc, disc] = H || WEATHER[weather], col = skyC ?? MAP.sky;
  scene.background.setHex(col); scene.fog.color.setHex(col); setSky(col); sky.material.color.setScalar(1);
  scene.fog.far = Math.min(MAP.fog[1], far); scene.fog.near = H ? far * 0.12 : Math.min(MAP.fog[0], scene.fog.far * 0.35);
  hemi.intensity = hi; sun.intensity = si; sun.color.setHex(sc); sunDisc.material.color.setHex(disc);
  sunDisc.position.set(28, H ? 8 : 60, 18).normalize().multiplyScalar(560); sunDisc.lookAt(sky.position); // na sídlisku visí krvavé slnko (mesiac) nízko nad obzorom
  hemi.color.setHex(H ? H[6] : 0xe8f2ff); hemi.groundColor.setHex(H ? H[7] : 0x6b5f4f);
  vmHemi.intensity = (2.2 * hi) / 1.7; vmSun.intensity = (1.6 * si) / 2.4 + (H?.[8] ? 0.5 : 0); // zbraň v ruke nesvieti do tmy
  Object.assign(horror, { torch: !!H?.[8], hemi: hi, fog: col, boltAt: now + 6 });
  ash.material.color.setHex(weather === 'night' ? 0x4e5258 : 0x9c988f);
  firePoolMat.opacity = weather === 'day' ? 0.4 : 0.85;
  if (amb) amb.rain.gain.value = weather === 'rain' ? RAIN_VOL : 0;
  rain.visible = weather === 'rain';
  const dark = weather !== 'day'; // lampy svietia v noci a v daždi
  for (const m of lampFx) m.visible = dark;
  bulbMat.color.setHex(dark ? 0xfff0c0 : 0xd8d8cc);
  poolMat.opacity = weather === 'night' ? 0.55 : 0.3; haloMat.opacity = weather === 'night' ? 1 : 0.6;
}
// dážď pod strechou: výška najvyššej veci nad každým štvorcom 0,5 × 0,5 m; čiarka pod ňou zmizne (dnu v dome, pod strechou, v stene)
const rainBase = rain.geometry.attributes.position.array.slice();
let roofH = null;
function buildRoofH() {
  const o = MAP.half, n = o * 4, h = new Uint8Array(n * n), cl = (v) => Math.max(0, Math.min(n - 1, v));
  for (const b of BOXES) {
    if (b.max[1] <= 0.3 || b.k === 'outer') continue;
    const v = Math.min(255, Math.ceil(b.max[1] * 2)), i1 = cl(Math.floor((b.max[0] + o) * 2 - 1e-6)), j0 = cl(Math.floor((b.min[2] + o) * 2)), j1 = cl(Math.floor((b.max[2] + o) * 2 - 1e-6));
    for (let i = cl(Math.floor((b.min[0] + o) * 2)); i <= i1; i++) for (let j = j0; j <= j1; j++) if (h[i * n + j] < v) h[i * n + j] = v;
  }
  roofH = { h, n, o, map: MAP };
}
function rainMask() {
  if (roofH?.map !== MAP) buildRoofH();
  const p = rain.geometry.attributes.position, a = p.array, { h, n, o } = roofH, { x: rx, y: ry, z: rz } = rain.position;
  for (let k = 0; k < RAIN_N * 12; k += 12) {
    const ci = Math.floor((rainBase[k] + rx + o) * 2), cj = Math.floor((rainBase[k + 2] + rz + o) * 2), top = ci < 0 || cj < 0 || ci >= n || cj >= n ? 0 : h[ci * n + cj] / 2;
    for (let q = k; q < k + 12; q += 6) { const hide = ry + rainBase[q + 4] < top; a[q + 1] = hide ? -9999 : rainBase[q + 1]; a[q + 4] = hide ? -9999 : rainBase[q + 4]; } // dve kópie čiarky nad sebou
  }
  p.needsUpdate = true;
}
// ---------- kvalita ----------
const IPHONE = TOUCH && devicePixelRatio >= 3; // iPhone 15 / 15 Pro Max: 3× displej s výkonným čipom, stačí 1,5–2× (nie plných 3×)
const QL = [[TOUCH ? (IPHONE ? 1 : 0.8) : 1, false], [TOUCH ? (IPHONE ? 1.5 : 1.15) : 1.5, true], [TOUCH ? (IPHONE ? 2 : 1.5) : 2, true]]; // [max. pixel ratio, tiene]
const QN = ['nízka', 'stredná', 'vysoká'];
let qLevel = -1, qBad = 0, fps = 60, vw = 0, vh = 0; // vw, vh = skutočná veľkosť plátna na stránke
function setQuality(l) {
  if (l === qLevel) return;
  qLevel = l;
  renderer.setPixelRatio(Math.min(devicePixelRatio, QL[l][0]));
  renderer.setSize(vw || innerWidth, vh || innerHeight, false); // false = veľkosť plátna na stránke určuje CSS (100 %), nie pevné pixely
  sun.castShadow = QL[l][1];
}
const applyQ = () => setQuality(cfg.q === 'auto' ? 2 : +cfg.q);
// shortcut: auto kvalita ide len nadol (žiadne kmitanie), späť hore až po znovunačítaní stránky alebo ručnej voľbe
function autoQuality(dt) {
  if (dt > 0.2 || document.hidden) return; // zaseknutá karta nie je slabý telefón
  fps += (1 / dt - fps) * 0.05;
  qBad = fps < 40 ? qBad + dt : 0;
  if (cfg.q === 'auto' && qBad > 2 && qLevel > 0) { setQuality(qLevel - 1); qBad = 0; fps = 60; }
}
function followSun(x, z) { const sx = Math.round(x / 4) * 4, sz = Math.round(z / 4) * 4; sun.position.set(sx + 28, 60, sz + 18); sun.target.position.set(sx, 0, sz); }

function canvasTex(size, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function grain(g, s, n, a) {
  for (let i = 0; i < n; i++) { g.fillStyle = Math.random() < 0.5 ? `rgba(0,0,0,${a})` : `rgba(255,255,255,${a})`; g.fillRect(Math.random() * s, Math.random() * s, 2, 2); }
}
const TEX = {
  concrete: canvasTex(128, (g, s) => { g.fillStyle = '#9a9a94'; g.fillRect(0, 0, s, s); grain(g, s, 2500, 0.07); g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 2; g.strokeRect(0, 0, s, s); }),
  wall: canvasTex(128, (g, s) => {
    g.fillStyle = '#c9b99a'; g.fillRect(0, 0, s, s); grain(g, s, 2000, 0.06); g.fillStyle = 'rgba(0,0,0,.13)';
    for (let y = 0; y < s; y += 32) { g.fillRect(0, y, s, 2); for (let x = ((y / 32) % 2) * 32; x < s; x += 64) g.fillRect(x, y, 2, 32); }
  }),
  metal: canvasTex(64, (g, s) => { g.fillStyle = '#7d8288'; g.fillRect(0, 0, s, s); grain(g, s, 600, 0.08); g.fillStyle = 'rgba(0,0,0,.2)'; for (let i = 0; i < s; i += 16) g.fillRect(i, 0, 3, s); }),
  container: canvasTex(64, (g, s) => { for (let x = 0; x < s; x += 8) { g.fillStyle = '#fff'; g.fillRect(x, 0, 4, s); g.fillStyle = '#c4c4c4'; g.fillRect(x + 4, 0, 4, s); } grain(g, s, 300, 0.08); }),
  crate: canvasTex(64, (g, s) => { g.fillStyle = '#a07040'; g.fillRect(0, 0, s, s); g.fillStyle = 'rgba(0,0,0,.25)'; for (let y = 0; y < s; y += 16) g.fillRect(0, y, s, 2); g.strokeStyle = '#5c3d1e'; g.lineWidth = 6; g.strokeRect(3, 3, s - 6, s - 6); grain(g, s, 400, 0.1); }),
  windows: canvasTex(256, (g, s) => { // jedno poschodie (3 m): dve okná s rámom, priečkami, záclonou a parapetom
    g.fillStyle = '#f2efe8'; g.fillRect(0, 0, s, s); grain(g, s, 4000, 0.045);
    for (let x = 0; x < 2; x++) {
      const X = x * 128 + 36, Y = 52;
      g.fillStyle = '#e2ddd0'; g.fillRect(X - 8, Y - 8, 72, 116);
      g.fillStyle = '#26384a'; g.fillRect(X, Y, 56, 96);
      g.fillStyle = 'rgba(235,225,200,.5)'; g.fillRect(X, Y, x ? 18 : 56, x ? 96 : 26);
      g.fillStyle = 'rgba(255,255,255,.16)'; g.beginPath(); g.moveTo(X + 30, Y); g.lineTo(X + 56, Y); g.lineTo(X + 56, Y + 40); g.fill();
      g.fillStyle = '#f7f5ef'; g.fillRect(X + 26, Y, 4, 96); g.fillRect(X, Y + 30, 56, 4);
      g.fillStyle = '#b9b2a2'; g.fillRect(X - 12, Y + 100, 80, 8);
    }
    g.fillStyle = 'rgba(0,0,0,.14)'; g.fillRect(0, s - 6, s, 6);
  }),
  sand: canvasTex(128, (g, s) => { g.fillStyle = '#d9c08f'; g.fillRect(0, 0, s, s); grain(g, s, 5000, 0.06); g.strokeStyle = 'rgba(120,90,40,.12)'; for (let y = 8; y < s; y += 22) { g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(40, y - 6, 80, y + 6, s, y); g.stroke(); } }),
  leaves: canvasTex(64, (g, s) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, s, s); grain(g, s, 1500, 0.25); }),
};
const glowTex = canvasTex(64, (g, s) => {
  const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,.75)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, s, s);
});
// druh boxu → [textúra, farba, metrov na opakovanie textúry]
const KIND = {
  floor: ['concrete', 0xffffff, 4], asphalt: ['concrete', 0x6a6e73, 6], sand: ['sand', 0xffffff, 8], runway: ['concrete', 0x4a4d52, 6], sidewalk: ['concrete', 0xc9c5bc, 3],
  outer: ['wall', 0xbfb6a8, 3], wall: ['wall', 0xffffff, 3], roof: ['metal', 0x8a8f96, 2], platform: ['metal', 0xa0a6ad, 2], pillar: ['concrete', 0xbbbbbb, 2],
  stairs: ['metal', 0xb0b4b8, 1], low: ['concrete', 0xd8d2c4, 2], crate: ['crate', 0xffffff, 1.2], container: ['container', 0xffffff, 2.6],
  building: ['windows', 0xffffff, 3], rock: ['concrete', 0xb59a74, 5], hedge: ['leaves', 0x4f8a3a, 2], leaves: ['leaves', 0x3f7a30, 3], trunk: ['crate', 0x7a5a3a, 1],
  crane: ['metal', 0xe0b020, 2], concrete: ['concrete', 0xb8b4aa, 3], hangar: ['metal', 0x9aa0a6, 3],
  grass: ['sand', 0x86a85a, 8], hesco: ['wall', 0xb7a47c, 2], sandbag: ['sand', 0xb09a70, 1.5],
  water: ['water', 0xffffff, 24],
  house: ['plaster', 0xffffff, 3], houseup: ['windows', 0xffffff, 3], // dom-úkryt: omietka s ozajstnými otvormi, horné poschodie s namaľovanými oknami
};
const FLAT = new Set(['floor', 'asphalt', 'sand', 'runway', 'sidewalk', 'grass', 'water']);
TEX.water = canvasTex(128, (g, s) => { // more: tyrkysová s vlnkami
  g.fillStyle = '#2b8db3'; g.fillRect(0, 0, s, s); grain(g, s, 900, 0.04);
  g.strokeStyle = 'rgba(255,255,255,.16)'; g.lineWidth = 2;
  for (let y = 10; y < s; y += 21) { g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(32, y - 5, 64, y + 5, s, y); g.stroke(); }
});
TEX.panel = canvasTex(128, (g, s) => { // panelák: jedno poschodie 3 m, okná a balkón
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, s, s); grain(g, s, 1200, 0.05);
  g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, 0, s, 3); g.fillRect(0, 0, 3, s);
  g.fillStyle = '#34485c'; g.fillRect(18, 34, 38, 52); g.fillRect(74, 34, 38, 52);
  g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(18, 34, 38, 8); g.fillRect(74, 34, 38, 8);
  g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(12, 88, 50, 22);
});
TEX.garage = canvasTex(64, (g, s) => { g.fillStyle = '#cfcfcf'; g.fillRect(0, 0, s, s); g.fillStyle = '#7b8791'; g.fillRect(6, 10, s - 12, s - 10); g.fillStyle = 'rgba(0,0,0,.2)'; for (let y = 14; y < s; y += 7) g.fillRect(6, y, s - 12, 1); });
TEX.plaster = canvasTex(64, (g, s) => { g.fillStyle = '#f2efe8'; g.fillRect(0, 0, s, s); grain(g, s, 700, 0.05); }); // rovnaký podklad ako steny s oknami
const texRep = (name, m) => { const t = TEX[name].clone(); t.repeat.set(1 / m, 1 / m); t.needsUpdate = true; return t; };

// ---- vykreslenie reálnej mapy (OSM): presné pôdorysy budov, cesty, plochy ----
const HOUSE_COL = [0xf0e2b6, 0xe9c9a0, 0xd9e2c4, 0xf2d7c9, 0xcfdbe6, 0xf3efe3, 0xe6b98a];
const PANEL_COL = [0xe9dfb5, 0xcfe0c3, 0xeccdb0, 0xcad8e6, 0xeeeeee, 0xe3c7d0];
const AREA = { square: [0xcbbfa8, 0.05], pedestrian: [0xc4b9a4, 0.05], parking: [0x62666b, 0.04], grass: [0x7fa653, 0.02], park: [0x6f9c4c, 0.03], field: [0xc8b060, 0.02], meadow: [0x93ad5c, 0.02], forest: [0x4b7038, 0.03], water: [0x4f86ad, 0.06], playground: [0xc49a6a, 0.04], sports: [0x5f9a66, 0.04] };
function flatGeo(poly, y) { const g = new THREE.ShapeGeometry(new THREE.Shape(poly.map(([x, z]) => new THREE.Vector2(x, -z)))).toNonIndexed(); g.rotateX(-Math.PI / 2); g.translate(0, y, 0); return g; }
function wallGeo(poly, h) {
  const pos = [], uv = [], nor = [];
  for (let i = 0; i < poly.length; i++) {
    const [ax, az] = poly[i], [bx, bz] = poly[(i + 1) % poly.length], l = Math.hypot(bx - ax, bz - az) || 1, nx = (bz - az) / l, nz = -(bx - ax) / l;
    pos.push(ax, 0, az, bx, 0, bz, bx, h, bz, ax, 0, az, bx, h, bz, ax, h, az);
    uv.push(0, 0, l / 3, 0, l / 3, h / 3, 0, 0, l / 3, h / 3, 0, h / 3);
    for (let k = 0; k < 6; k++) nor.push(nx, 0, nz);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}
function obb(poly) { // obdĺžnik okolo pôdorysu natočený podľa najdlhšej steny
  let a = 0, bl = 0;
  for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l > bl) { bl = l; a = Math.atan2(q[1] - p[1], q[0] - p[0]); } }
  const c = Math.cos(a), s = Math.sin(a);
  let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
  for (const [x, z] of poly) { const u = x * c + z * s, v = -x * s + z * c; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
  let L = u1 - u0, Wd = v1 - v0;
  const uc = (u0 + u1) / 2, vc = (v0 + v1) / 2;
  if (Wd > L) { [L, Wd] = [Wd, L]; a += Math.PI / 2; }
  return { a, L, W: Wd, x: uc * c - vc * s, z: uc * s + vc * c };
}
function roofGeo(o, y, rh, k) { // hrebeň pozdĺž dlhšej strany; k = 1 sedlová, menej = valbová (kratší hrebeň)
  const a = o.L / 2, b = o.W / 2, r = a * k, A = [-a, 0, -b], B = [a, 0, -b], C = [a, 0, b], D = [-a, 0, b], E = [-r, rh, 0], F = [r, rh, 0];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([A, E, F, A, F, B, C, F, E, C, E, D, B, F, C, D, E, A].flat(), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(36), 2));
  g.computeVertexNormals(); g.rotateY(-o.a); g.translate(o.x, y, o.z);
  return g;
}
function renderOsm(J, group) {
  const bins = new Map(); // materiál → geometrie
  const put = (key, mat, geo) => { if (!bins.has(key)) bins.set(key, { mat: mat(), geos: [] }); bins.get(key).geos.push(geo); };
  const lam = (o) => () => new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, ...o });
  for (const a of J.areas || []) { const A = AREA[a.kind]; if (A && a.poly.length > 2) put('a' + a.kind, lam({ color: A[0] }), flatGeo(a.poly, A[1])); }
  for (const r of J.roads || []) {
    const foot = /foot|path|track/.test(r.kind), w = r.w / 2, pos = [];
    for (let i = 0; i + 1 < r.pts.length; i++) {
      const [ax, az] = r.pts[i], [bx, bz] = r.pts[i + 1], l = Math.hypot(bx - ax, bz - az) || 1, px = ((bz - az) / l) * w, pz = (-(bx - ax) / l) * w, y = foot ? 0.07 : 0.08;
      pos.push(ax + px, y, az + pz, bx + px, y, bz + pz, bx - px, y, bz - pz, ax + px, y, az + pz, bx - px, y, bz - pz, ax - px, y, az - pz);
    }
    if (!pos.length) continue;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
    put(foot ? 'rf' : 'rr', lam({ color: foot ? 0xb9b2a4 : 0x4c4f54 }), g);
  }
  const cbox = (hex, w, h, d, x, y, z, ry = 0) => { const g = new THREE.BoxGeometry(w, h, d).toNonIndexed(); if (ry) g.rotateY(ry); put('c' + hex, lam({ color: hex }), g.translate(x, y, z)); };
  const edges = (b, min, f) => { for (let i = 0; i < b.poly.length; i++) { const p = b.poly[i], q = b.poly[(i + 1) % b.poly.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l >= min) f(p, q, l, Math.atan2(q[0] - p[0], q[1] - p[1]) + Math.PI / 2); } };
  const GOLD = 0xd9b84a, DARKW = 0x22262c, TH = J.pois?.townHall;
  const cross = (x, y, z) => { cbox(GOLD, 0.7, 0.7, 0.7, x, y, z); cbox(GOLD, 0.16, 2.2, 0.16, x, y + 1.4, z); cbox(GOLD, 1.1, 0.16, 0.16, x, y + 1.8, z); };
  for (const b of J.buildings) {
    if (b.custom) continue; // dom postavený ručne z boxov (Karlov v Kuzmiciach)
    if (b.enter) { const o = obb(b.poly); put('rti', lam({ color: 0xa8492f }), roofGeo(o, b.h, o.W * 0.4, Math.max(0, 1 - o.W / o.L))); continue; } // dom-úkryt: steny sú boxy, tu len strecha
    const k = b.kind, hall = TH && inPoly(b.poly, TH[0], TH[1]), sacral = k === 'church' || k === 'tower';
    const pal = k === 'bytovka' ? PANEL_COL : HOUSE_COL, col = b.col ?? (hall ? 0xe9cf7a : k === 'garage' ? 0xffffff : sacral ? 0xf3ecd9 : k === 'industrial' ? 0xb9bec4 : pal[Math.abs(b.id) % pal.length]);
    const tex = k === 'bytovka' ? 'panel' : k === 'garage' ? 'garage' : 'windows';
    if (sacral) put('wplain' + col, lam({ color: col }), wallGeo(b.poly, b.h)); // kostol a veža: hladká omietka, okná sú nižšie ako kvádre
    else put('w' + tex + col, lam({ map: texRep(tex, 1), color: col }), wallGeo(b.poly, b.h));
    const flat = k === 'bytovka' || k === 'garage' || k === 'industrial' || b.roof === 'flat';
    put(flat ? 'rfl' : 'rti', lam({ color: flat ? 0x4a4d50 : 0xa8492f }), flatGeo(b.poly, b.h));
    if (flat) continue;
    if (k === 'tower' || b.roof === 'spire') { // ihlan nad obrysom
      const xs = b.poly.map((p) => p[0]), zs = b.poly.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), rh = Math.max(8, (x1 - x0) * 1.8);
      const c = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4).toNonIndexed();
      c.rotateY(Math.PI / 4); c.scale(x1 - x0, rh, z1 - z0); c.translate((x0 + x1) / 2, b.h + rh / 2, (z0 + z1) / 2);
      put('rsp', lam({ color: 0x3f6b5c }), c);
      if (b.roof === 'spire') { // zvonica: hodiny, okná zvonov, kríž
        cross((x0 + x1) / 2, b.h + rh, (z0 + z1) / 2);
        edges(b, 4, (p, q, l, ry) => { const mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2; cbox(0xf2f2ea, 2.2, 2.2, 0.3, mx, b.h - 3, mz, ry); cbox(DARKW, 0.3, 0.3, 0.4, mx, b.h - 3, mz, ry); cbox(DARKW, 1.3, 3.2, 0.3, mx, b.h - 8, mz, ry); });
      }
      continue;
    }
    // strecha natočená podľa domu: kostol strmá sedlová, ostatné valbová
    const o = obb(b.poly), ch = k === 'church', rh = ch ? Math.min(14, o.W * 0.9) : o.W * 0.4, top = b.h + rh;
    put('rti', lam({ color: 0xa8492f }), roofGeo(o, b.h, rh, ch ? 1 : Math.max(0, 1 - o.W / o.L)));
    if (ch) { // vysoké okná, oporné piliere, vežička s krížom na hrebeni
      edges(b, 5, (p, q, l, ry) => {
        const n = Math.floor(l / 4.5);
        for (let i = 0; i < n; i++) {
          const t = (i + 0.5) / n; cbox(0x2a3040, 1, b.h * 0.5, 0.2, p[0] + (q[0] - p[0]) * t, b.h * 0.5, p[1] + (q[1] - p[1]) * t, ry);
          if (i) cbox(0xd6cfbc, 0.7, b.h * 0.75, 1.2, p[0] + ((q[0] - p[0]) * i) / n, b.h * 0.375, p[1] + ((q[1] - p[1]) * i) / n, ry);
        }
      });
      const c = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4).toNonIndexed(); c.scale(2.2, 6, 2.2); c.rotateY(Math.PI / 4 - o.a); c.translate(o.x, top + 2.5, o.z);
      put('rsp', lam({ color: 0x3f6b5c }), c);
      cross(o.x, top + 5.5, o.z);
    }
    if (hall) { // radnica: vežička s hodinami a zástava
      cbox(0xf3ecd9, 3.2, 4.5, 3.2, o.x, top + 1.2, o.z, -o.a);
      const c = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4).toNonIndexed(); c.scale(3.8, 3, 3.8); c.rotateY(Math.PI / 4 - o.a); c.translate(o.x, top + 4.95, o.z);
      put('rsp', lam({ color: 0x3f6b5c }), c);
      for (let i = 0; i < 4; i++) { const ry = -o.a + (i * Math.PI) / 2; cbox(0xf2f2ea, 1.6, 1.6, 0.1, o.x + Math.sin(ry) * 1.62, top + 2.2, o.z + Math.cos(ry) * 1.62, ry); }
      cbox(DARKW, 0.1, 5, 0.1, o.x, top + 8.9, o.z);
      [0xf2f2ea, 0x0b4ea2, 0xee1c25].forEach((hex, i) => cbox(hex, 1.8, 0.34, 0.05, o.x + 0.95, top + 11.2 - i * 0.34, o.z));
    }
  }
  const T = J.pois?.churchTower; // veža kostola je to, podľa čoho Sabinov spoznáš
  if (T && !J.buildings.some((b) => b.kind === 'tower')) {
    const t = new THREE.BoxGeometry(7, 40, 7).toNonIndexed(); t.translate(T[0], 20, T[1]);
    put('wwindows' + 0xf3ecd9, lam({ map: texRep('windows', 1), color: 0xf3ecd9 }), t);
    const c = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4).toNonIndexed(); c.rotateY(Math.PI / 4); c.scale(7.6, 16, 7.6); c.translate(T[0], 48, T[1]);
    put('rsp', lam({ color: 0x3f6b5c }), c);
  }
  for (const { mat, geos } of bins.values()) { const m = new THREE.Mesh(mergeGeometries(geos), mat); m.castShadow = m.receiveShadow = true; group.add(m); geos.forEach((g) => g.dispose()); }
}
const mats = new Map();
const matFor = (tex, col) => { const k = tex + col; if (!mats.has(k)) mats.set(k, new THREE.MeshLambertMaterial({ map: TEX[tex], color: col })); return mats.get(k); };

// box s UV v metroch, aby sa textúry nenaťahovali
function boxGeo(sx, sy, sz, sc) {
  const g = new THREE.BoxGeometry(sx, sy, sz), uv = g.attributes.uv;
  const dims = [[sz, sy], [sz, sy], [sx, sz], [sx, sz], [sx, sy], [sx, sy]];
  for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) { const i = f * 4 + v; uv.setXY(i, (uv.getX(i) * dims[f][0]) / sc, (uv.getY(i) * dims[f][1]) / sc); }
  return g;
}

let MAP = null, BOXES = [], GRID = null, DYN = [], RAY = [], mapGroup = null, MINI = [], WIDE = null; // RAY = mapa + barikády (lúče striel)
const mapData = {};
async function loadMap(id) {
  if (MAP?.id === id) return;
  let data;
  if (MAPS[id].osm) {
    try { data = mapData[id] ||= await (await fetch(`${id}.json?v=2612042304`)).json(); }
    catch { toast('Mapa sa nenačítala, dávam Mestečko'); id = 'mesto'; if (MAP?.id === id) return; }
  }
  if (mapGroup) { scene.remove(mapGroup); mapGroup.traverse((o) => o.geometry?.dispose()); }
  touched.length = 0; carves.length = 0;
  MAP = buildMap(id, data);
  BOXES = DYN = RAY = MAP.boxes; boxN0 = BOXES.length;
  GRID = waterGrid(buildGrid(BOXES, MAP.half), MAP.id);
  { const O = openSpots(GRID, MAP.playerSpawns?.[0] || MAP.spawns[0]); MAP.open = O.spots; MAP.D = O.D; WIDE = { g: O.D.map((d) => (d < 2 ? 1 : 0)), n: GRID.n, half: GRID.half }; } // priestranstvá pre titana a hordu; WIDE = mriežka len so širokými ulicami
  clearDecals();
  mapGroup = new THREE.Group();
  if (MAP.render) renderOsm(MAP.render, mapGroup);
  for (const [cx, cz, rx, rz] of ISLANDS[MAP.id] || []) { // ostrov: piesočná pláž a tráva navrchu (len vzhľad; zem je pod hladinou mora)
    for (const [k, y, col] of [[1, 0.04, 0xe8d6a8], [0.86, 0.08, 0x7aa35a]]) { // výšky od seba, aby v diaľke neblikali (dráha je ešte vyššie)
      const m = new THREE.Mesh(new THREE.CircleGeometry(1, 64).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: TEX.sand, color: col }));
      m.scale.set(rx * k, 1, rz * k); m.position.set(cx, y, cz); m.receiveShadow = true; mapGroup.add(m);
    }
  }
  const groups = new Map(); // boxy s rovnakým materiálom zlúčené do jednej siete = málo draw callov aj na veľkej mape
  for (const b of BOXES) {
    if (b.hide) continue; // kolízia budov z OSM, vykresľuje ich renderOsm
    const K = KIND[b.k] || KIND.low, col = b.c ?? K[1], key = b.k + ':' + col;
    if (!groups.has(key)) groups.set(key, { k: b.k, tex: K[0], col, boxes: [] });
    (b.grp = groups.get(key)).boxes.push(b);
  }
  mapGroups = [...groups.values()];
  for (const gr of mapGroups) {
    const m = gr.mesh = new THREE.Mesh(groupGeo(gr), matFor(gr.tex, gr.col));
    m.castShadow = !FLAT.has(gr.k);
    m.receiveShadow = true;
    mapGroup.add(m);
  }
  decorate(mapGroup);
  scene.add(mapGroup);
  applyWeather();
  MINI = BOXES.filter((b) => !FLAT.has(b.k) && b.max[1] > 0.9).map((b) => [b.min[0], b.min[2], b.max[0] - b.min[0], b.max[2] - b.min[2]]);
}

// ---- ničenie prostredia: debny, živé ploty a stromy rozstrieľaš, múrik zničí len výbuch ----
const DESTR = { crate: [80, 1], hedge: [150, 1], trunk: [300, 1], low: [300, 0] }; // životy, násobok poškodenia od guliek
const touched = []; // poškodené a zničené boxy, na začiatku zápasu sa vrátia
let mapGroups = [];
// boxy jedného materiálu sú jedna sieť; po zničení boxu sa sieť poskladá znova bez neho
function groupGeo(gr) {
  const geos = gr.boxes.filter((b) => !b.o).map((b) => boxGeo(b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2], (KIND[b.k] || KIND.low)[2]).translate((b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, (b.min[2] + b.max[2]) / 2));
  const g = geos.length ? mergeGeometries(geos) : new THREE.BufferGeometry();
  geos.forEach((q) => q.dispose());
  return g;
}
let gridDirty = false;
function refreshGroups() {
  for (const gr of mapGroups) if (gr.dirty) { gr.dirty = false; gridDirty = true; gr.mesh.geometry.dispose(); gr.mesh.geometry = groupGeo(gr); }
  if (gridDirty) { gridDirty = false; GRID = waterGrid(buildGrid(BOXES, MAP.half), MAP.id); } // boti a zombíci hneď vedia, že kryt zmizol
}
const canBreak = (b) => !!b && !!DESTR[b.k] && !b.hide && !b.fix && !b.o;
function breakBox(b, net = true) {
  if (!b || b.o || !b.grp) return;
  const q = { min: b.min, max: b.max }, c = [0, 1, 2].map((i) => (b.min[i] + b.max[i]) / 2);
  b.o = [b.min, b.max]; b.min = [c[0], -99, c[2]]; b.max = [c[0], -99, c[2]]; // shortcut: box ostáva v indexe mapy, len sa zmrští pod zem; mriežka botov ho stále obchádza
  if (!touched.includes(b)) touched.push(b);
  b.grp.dirty = true;
  burst(c, IMPACT[b.k] || 0xb8b0a0, 14, 4, 0.14, 0.9); burst(c, 0x9a948a, 4, 1, 0.6, 1, -0.5, 1.5);
  if (me) sfx('knife', distVol(c[0], c[2], 1));
  if (net) send({ t: 'brk', i: BOXES.indexOf(b) });
  for (const o of near(BOXES, q.min[0], q.min[2], q.max[0], q.max[2])) // čo na ňom stálo, padne s ním (debna na debne, koruna stromu); druhý hráč si to dopočíta sám
    if (!o.o && !o.hide && (DESTR[o.k] || o.k === 'leaves') && Math.abs(o.min[1] - q.max[1]) < 0.05 && o.min[0] < q.max[0] && o.max[0] > q.min[0] && o.min[2] < q.max[2] && o.max[2] > q.min[2]) breakBox(o, false);
}
// shortcut: životy boxu si počíta každý hráč zvlášť (zničenie sa posiela), stačí pre dvoch hráčov
function damageBox(b, dmg, bullet) {
  if (!canBreak(b)) return;
  const D = DESTR[b.k];
  if (b.hp === undefined) { b.hp = D[0]; touched.push(b); }
  b.hp -= dmg * (bullet ? D[1] : 1);
  if (b.hp <= 0) breakBox(b);
}
function resetBreaks() {
  for (const b of touched) { if (b.o) { [b.min, b.max] = b.o; delete b.o; delete b.cut; b.grp.dirty = true; } delete b.hp; }
  touched.length = 0;
  if (MAP && BOXES.length > boxN0) { // kusy múrov po dierach zmiznú, múry sú znova celé
    for (const q of BOXES.splice(boxN0)) { q.grp.boxes.splice(q.grp.boxes.indexOf(q), 1); q.grp.dirty = true; }
    indexBoxes(BOXES, MAP.half);
  }
  carves.length = 0;
  refreshGroups();
}
// ťažký výbuch vyrazí do múru dieru: z boxu ostanú kusy okolo diery (dá sa ňou prejsť aj strieľať), kusy múru odletia
// dieru počíta hostiteľ a posiela ju hosťovi, aby nové boxy mali u oboch rovnaké poradie
const HOLE = { kamikaze: 1.4, law: 1.1, pzf: 1.9, javelin: 1.2, stinger: 0.9, rpg: 1.3, cannon: 1.2, missile: 1.2, rocket: 0.9, bomb: 2.2, air: 1.8, drone: 1.8 }; // polovica šírky diery v metroch
const CARVE = new Set(['wall', 'house', 'houseup', 'building', 'concrete', 'hesco', 'container', 'hangar', 'sandbag', 'pillar']); // okraj mapy (outer) nie
const carves = []; // [stred, r] v poradí vzniku (hosť, ktorý sa pripojí neskôr, ich zopakuje)
let boxN0 = 0; // koľko boxov má mapa bez dier
function blast(c, r) {
  let hit = false, osmN = 0;
  for (const b of near(BOXES, c[0] - r, c[2] - r, c[0] + r, c[2] + r)) {
    const osm = b.hide && (b.k === 'bld' || b.k === 'garage');
    if (b.o || (!osm && (b.hide || !CARVE.has(b.k)))) continue;
    if (osm) { // panelák a garáž z OSM (kreslené inak): len úlomky, múr ostane
      const p = [clamp(c[0], b.min[0], b.max[0]), clamp(c[1], 0.3, b.max[1]), clamp(c[2], b.min[2], b.max[2])];
      if (osmN < 2 && Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) < r) { debrisAt(p, c, 7, 0xb9b4a8); osmN++; }
      continue;
    }
    const parts = carveBox(b, c, r);
    if (!parts || !b.grp) continue;
    const a0 = [0, 1, 2].map((i) => Math.max(b.min[i], c[i] - r)), a1 = [0, 1, 2].map((i) => Math.min(b.max[i], c[i] + r)); // vyrezaná časť
    b.o = [b.min, b.max]; b.cut = true; b.min = b.max = [(a0[0] + a1[0]) / 2, -99, (a0[2] + a1[2]) / 2]; // shortcut: pôvodný box ostane v indexe pod zemou ako pri breakBox
    touched.push(b); b.grp.dirty = true;
    for (const q of parts) { Object.assign(q, { k: b.k, c: b.c, grp: b.grp }); b.grp.boxes.push(q); addBox(BOXES, q); }
    const col = b.c ?? (KIND[b.k] || KIND.low)[1], vol = (a1[0] - a0[0]) * (a1[1] - a0[1]) * (a1[2] - a0[2]);
    for (let n = clamp(Math.round(vol * 6), 3, 12), i = 0; i < n; i++) debrisAt([rnd(a0[0], a1[0]), rnd(a0[1], a1[1]), rnd(a0[2], a1[2])], c, 1, col === 0xffffff ? 0xb8b0a0 : col);
    burst([(a0[0] + a1[0]) / 2, (a0[1] + a1[1]) / 2, (a0[2] + a1[2]) / 2], 0x9a948a, 10, 3, 1.2, 2.2, -0.6, 2.5); // oblak prachu z múru
    hit = true;
  }
  if (hit) carves.push([c, r]);
  return hit;
}
function debrisAt(p, c, n, col) { // kusy letia od stredu výbuchu von a hore
  for (let i = 0; i < n; i++) {
    const dx = p[0] - c[0], dy = p[1] - c[1], dz = p[2] - c[2], d = Math.hypot(dx, dy, dz) || 1, v = rnd(5, 13), s = rnd(0.15, 0.5);
    chunk(p[0] + rnd(-0.3, 0.3), p[1] + rnd(-0.3, 0.3), p[2] + rnd(-0.3, 0.3), (dx / d) * v + rnd(-2, 2), (dy / d) * v + rnd(2, 6), (dz / d) * v + rnd(-2, 2), s, s * rnd(0.4, 1), s * rnd(0.5, 1.2), col, rnd(5, 9));
  }
}

// ---- barikády proti horde: kúpiš v obchode, zombíci ich musia rozbiť (životy počíta hostiteľ) ----
const barrs = [];
let barN = 0;
function syncBarrs() { RAY = barrs.length ? withExtra(BOXES, barrs.map((b) => b.box)) : BOXES; }
function addBarr(id, a) {
  if (barrs.length >= 8 || barrs.some((b) => b.id === id) || !Array.isArray(a) || a.length !== 6 || !a.every(Number.isFinite)) return;
  const box = { min: a.slice(0, 3), max: a.slice(3), k: 'sandbag' }, s = [0, 1, 2].map((i) => box.max[i] - box.min[i]);
  if (s.some((v) => v <= 0 || v > 4)) return;
  const m = new THREE.Mesh(boxGeo(s[0], s[1], s[2], KIND.sandbag[2]), matFor('sand', KIND.sandbag[1]));
  m.position.set((a[0] + a[3]) / 2, (a[1] + a[4]) / 2, (a[2] + a[5]) / 2); m.castShadow = true; scene.add(m);
  barrs.push({ id, box, hp: 500, m }); syncBarrs();
}
function removeBarr(id) {
  const i = barrs.findIndex((b) => b.id === id);
  if (i < 0) return;
  const b = barrs.splice(i, 1)[0];
  burst([b.m.position.x, b.m.position.y, b.m.position.z], 0xb09a70, 16, 4, 0.12, 0.8);
  scene.remove(b.m); b.m.geometry.dispose(); syncBarrs();
  if (me) sfx('knife', distVol(b.m.position.x, b.m.position.z, 1));
}
function clearBarrs() { for (const b of barrs) { scene.remove(b.m); b.m.geometry.dispose(); } barrs.length = 0; syncBarrs(); }
function hitBarr(b, d) { b.hp -= d; burst([b.m.position.x, b.m.position.y + 0.4, b.m.position.z], 0xb09a70, 4, 2, 0.08, 0.5); if (b.hp <= 0) { removeBarr(b.id); send({ t: 'barx', id: b.id }); } }
// mína: položí sa pod nohy, vybuchne, keď sa k nej priblíži živý zombík (výbuch rozošle doBoom všetkým)
const mines = [], mineGeo = new THREE.CylinderGeometry(0.28, 0.32, 0.1, 10), mineMat = new THREE.MeshLambertMaterial({ color: 0x3a3a34, emissive: 0x330000 });
function placeMine() {
  if (mines.length >= 6) { toast('Najviac 6 mín naraz'); return false; }
  if (!me.onGround || me.inVeh) { toast('Postav sa na zem'); return false; }
  const m = new THREE.Mesh(mineGeo, mineMat); m.position.set(me.x, me.y + 0.06, me.z); scene.add(m);
  mines.push({ x: me.x, y: me.y, z: me.z, m, at: now + 1.5 }); // 1,5 s sa zbrojí, aby nevybuchla pod tebou
  return true;
}
function clearMines() { for (const q of mines) scene.remove(q.m); mines.length = 0; }
function tickMines() {
  for (let i = mines.length - 1; i >= 0; i--) {
    const q = mines[i]; q.m.material = now < q.at || Math.floor(now * 2) % 2 ? mineMat : mineRedMat;
    if (now < q.at) continue;
    const hit = [...ents.values()].some((e) => e.isZombie && e.alive && Math.hypot(e.x - q.x, e.z - q.z) < 2.2 && Math.abs(e.y - q.y) < 2);
    if (hit) { mines.splice(i, 1); scene.remove(q.m); doBoom(q.x, q.y + 0.3, q.z, 5.5, 170, me?.id, 'boom', true); }
  }
}
const mineRedMat = new THREE.MeshLambertMaterial({ color: 0x8a2a20, emissive: 0xaa1100 });
function fixBarr(id) { const b = barrs.find((q) => q.id === id); if (b) b.hp = Math.min(500, b.hp + 250); }
function repairNear() { // F pri barikáde: oprava za 25 💰 (+250 životov)
  const b = barrs.map((q) => [q, Math.hypot(q.m.position.x - me.x, q.m.position.z - me.z)]).filter((x) => x[1] < 3).sort((a, c) => a[1] - c[1])[0]?.[0];
  if (!b) return false;
  if (b.hp >= 500) { toast('Barikáda je v poriadku'); return true; }
  if (match.mode === 'zombie' && cash < 25) { toast('Oprava stojí 25 💰'); return true; }
  if (match.mode === 'zombie') cash -= 25;
  if (role === 'guest') send({ t: 'barfix', id: b.id }); else fixBarr(b.id);
  pop('🔧 BARIKÁDA OPRAVENÁ'); sfx('ready');
  return true;
}
function placeBarr() {
  if (barrs.length >= 6) { toast('Najviac 6 barikád naraz'); return false; }
  if (!me.onGround || me.inVeh) { toast('Postav sa na zem'); return false; }
  const sx = Math.sin(me.yaw), cz = Math.cos(me.yaw), wide = Math.abs(cz) > Math.abs(sx); // múr kolmo na smer pohľadu
  const x = me.x - sx * 1.6, z = me.z - cz * 1.6, hx = wide ? 1.6 : 0.4, hz = wide ? 0.4 : 1.6;
  const a = [x - hx, me.y, z - hz, x + hx, me.y + 1.2, z + hz].map(r2);
  for (const e of ents.values()) if (e.alive && e.x + 0.4 > a[0] && e.x - 0.4 < a[3] && e.z + 0.4 > a[2] && e.z - 0.4 < a[5] && Math.abs(e.y - me.y) < 1.5) { toast('Niekto tam stojí'); return false; }
  const id = me.id + ++barN;
  addBarr(id, a); send({ t: 'bar', id, a });
  return true;
}

// ---- ozdoby mapy: lampy, čiary na ceste, dvere, komíny, stromy, kríky. Len na pohľad (bez kolízií), spolu dve siete. ----
const vcMat = new THREE.MeshLambertMaterial({ vertexColors: true });
const flatMat = new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
const shade = (hex, k) => new THREE.Color(hex).multiplyScalar(k).getHex();
const AWN = [0xb03a2e, 0x2e6fb0, 0x3f8f4f, 0xd9a520, 0x7a4fa0], TREE = [0x3f7a30, 0x4a8a3a, 0x356b2c], YEL = 0xd9b520, WHITE = 0xe8e8e0, DOOR = 0x4a3020;
// lampy v noci a v daždi: žiarovka svieti sama, okolo nej žiara a pod ňou svetlý kruh na zemi (bez skutočných svetiel = lacné aj na mobile)
const bulbMat = new THREE.MeshBasicMaterial({ color: 0xd8d8cc });
const haloMat = new THREE.PointsMaterial({ map: glowTex, color: 0xffd98a, size: 2.6, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
const poolMat = new THREE.MeshBasicMaterial({ map: glowTex, color: 0xffc46a, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
const firePoolMat = new THREE.MeshBasicMaterial({ map: glowTex, color: 0xff7a30, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
let lampFx = [], lampFlick = null, FIRES = [], LAMPS = []; // lampFlick = materiály blikajúcich lámp; FIRES = ohne na mape (sudy, vraky); LAMPS = [x, y, z, bliká] svietiacich lámp
function decorate(group) {
  let seed = 7;
  const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const J = MAP.render, solid = [], flat = [], LS = { bulbs: [], lit: [] }, LF = { bulbs: [], lit: [] }, fy = J ? 0.11 : 0.03, C = [-51, -17, 17, 51];
  FIRES = []; LAMPS = [];
  const box = (hex, w, h, d, x, y, z, ry = 0) => { const g = new THREE.BoxGeometry(w, h, d); if (ry) g.rotateY(ry); solid.push(colGeo(g.translate(x, y, z), hex)); };
  const ball = (hex, r, x, y, z, sy = 1) => solid.push(colGeo(new THREE.SphereGeometry(r, 6, 4).scale(1, sy, 1).translate(x, y, z), hex));
  const mark = (hex, w, l, x, z, ry = 0, y = fy) => flat.push(colGeo(new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2).rotateY(ry).translate(x, y, z), hex));
  const free = (x, z, r = 0.5) => Math.abs(x) < MAP.half - 1 && Math.abs(z) < MAP.half - 1 && !blockedAt(BOXES, x, z, r)
    && !(MAP.houses || []).some(([a, c, e, f]) => x > a - 0.6 && x < e + 0.6 && z > c - 0.6 && z < f + 0.6); // nie dnu v dome-úkryte
  const dash = (x0, z0, x1, z1, hex = WHITE, step = 6, len = 3, w = 0.18) => {
    const L = Math.hypot(x1 - x0, z1 - z0) || 1, ux = (x1 - x0) / L, uz = (z1 - z0) / L, ry = Math.atan2(ux, uz);
    for (let t = step / 2; t < L; t += step) mark(hex, w, len, x0 + ux * t, z0 + uz * t, ry);
  };
  const lamp = (x, z, dx, dz) => { // stĺp, rameno a svetlo naklonené smerom (dx, dz)
    if (!free(x, z, 0.3)) return;
    const ry = Math.atan2(dx, dz), hx = x + dx * 1.1, hz = z + dz * 1.1;
    box(0x4a4f55, 0.14, 5.2, 0.14, x, 2.6, z); box(0x4a4f55, 0.1, 0.1, 1.3, x + dx * 0.6, 5.2, z + dz * 0.6, ry);
    const st = MAP.zombie ? R() : 1; // sídlisko: štvrtina lámp je rozbitá, pätina bliká
    if (st < 0.25) { box(0x55554f, 0.3, 0.08, 0.5, hx, 5.13, hz, ry); return; }
    const L = st < 0.45 ? LF : LS;
    L.bulbs.push(new THREE.BoxGeometry(0.3, 0.08, 0.5).rotateY(ry).translate(hx, 5.13, hz)); L.lit.push(hx, 5.05, hz); LAMPS.push([hx, 5.05, hz, L === LF]);
  };
  const tree = (x, z) => { // kmeň s konármi a štyri koruny rôznych odtieňov
    const k = 0.8 + R() * 0.5, c = TREE[Math.floor(R() * 3)], th = 3 + R() * 1.2;
    solid.push(colGeo(new THREE.CylinderGeometry(0.14, 0.26, th, 7).translate(x, th / 2, z), 0x6a4a2a));
    box(0x6a4a2a, 0.09, 1.2, 0.09, x + 0.45, th - 0.2, z, 0.7); box(0x6a4a2a, 0.09, 1.0, 0.09, x - 0.4, th - 0.4, z + 0.2, -0.7);
    ball(c, 1.9 * k, x, th + 0.9, z, 0.8); ball(shade(c, 1.15), 1.3 * k, x + 0.6, th + 1.8, z - 0.3, 0.8); ball(shade(c, 0.85), 1.4 * k, x - 0.8, th + 0.6, z + 0.5, 0.8); ball(shade(c, 1.25), 0.9 * k, x + 0.1, th + 2.6, z + 0.2, 0.9);
  };
  for (const b of BOXES) { // domy z boxov: sokel, atika, dvere s markízou, vzduchotechnika a komín na streche
    if (b.k !== 'building' || b.hide) continue;
    const [x0, , z0] = b.min, [x1, h, z1] = b.max, w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, dk = shade(b.c ?? 0xffffff, 0.72);
    box(dk, w + 0.1, 0.5, d + 0.1, cx, 0.25, cz);
    box(dk, w + 0.3, 0.3, 0.3, cx, h + 0.15, z0 + 0.05); box(dk, w + 0.3, 0.3, 0.3, cx, h + 0.15, z1 - 0.05); box(dk, 0.3, 0.3, d, x0 + 0.05, h + 0.15, cz); box(dk, 0.3, 0.3, d, x1 - 0.05, h + 0.15, cz);
    if (h >= 20 && w < 8) { solid.push(colGeo(new THREE.ConeGeometry(Math.SQRT1_2, 1, 4).rotateY(Math.PI / 4).scale(w + 0.4, 9, d + 0.4).translate(cx, h + 4.5, cz), 0x3f6b5c)); continue; } // veža kostola
    if (w > 6 && d > 6) { box(0xb8bcc2, 1.6, 0.9, 1.2, cx + (R() - 0.5) * (w - 4), h + 0.45, cz + (R() - 0.5) * (d - 4)); box(0x7a6a5a, 0.7, 1.4, 0.7, cx + (R() - 0.5) * (w - 4), h + 0.7, cz + (R() - 0.5) * (d - 4)); }
    const aw = AWN[Math.floor(R() * AWN.length)];
    for (const [px, pz, ry, len] of [[cx, z0, 0, w], [cx, z1, 0, w], [x0, cz, Math.PI / 2, d], [x1, cz, Math.PI / 2, d]]) {
      if (len < 5) continue;
      const o = (R() - 0.5) * (len - 4), dx = ry ? 0 : o, dz = ry ? o : 0;
      box(DOOR, 1.2, 2.2, 0.16, px + dx, 1.1, pz + dz, ry); box(aw, 2, 0.12, 1.3, px + dx, 2.45, pz + dz, ry);
    }
  }
  if (MAP.id === 'mesto') {
    const rd = [-34, 0, 34], cut = [-78, -34, 0, 34, 78];
    for (const c of rd) for (let i = 0; i < 4; i++) { dash(c, cut[i] + 8, c, cut[i + 1] - 8); dash(cut[i] + 8, c, cut[i + 1] - 8, c); }
    for (const a of rd) for (const b of rd) for (let k = -4; k <= 4; k += 1.3) for (const s of [-6.5, 6.5]) { mark(WHITE, 0.6, 2.6, a + s, b + k, Math.PI / 2); mark(WHITE, 0.6, 2.6, a + k, b + s); } // priechody
    for (const cx of C) for (const cz of C) { lamp(cx - 11.5, cz - 11.5, -1, 0); lamp(cx + 11.5, cz + 11.5, 1, 0); }
  } else if (MAP.id === 'sklad') {
    for (const s of [-1, 1]) { mark(YEL, 21, 0.2, 0, s * 10.5); mark(YEL, 0.2, 21, s * 10.5, 0); mark(YEL, 64, 0.2, 0, s * 32); mark(YEL, 0.2, 64, s * 32, 0); }
    for (let t = -28; t <= 28; t += 14) for (const s of [-1, 1]) { box(0xfff2b0, 0.7, 0.16, 0.25, t, 4.2, s * 34.85); box(0xfff2b0, 0.25, 0.16, 0.7, s * 34.85, 4.2, t); } // svetlá na múre
  } else if (MAP.id === 'pristav') {
    dash(0, -62, 0, -9, YEL); dash(0, 9, 0, 58, YEL); dash(-76, 0, -9, 0, YEL); dash(9, 0, 76, 0, YEL);
    mark(YEL, 176, 0.3, 0, 60.5);
    for (let z = -52.5; z < 56; z += 18) { lamp(-8.2, z, 1, 0); lamp(8.2, z + 9, -1, 0); }
  } else if (MAP.id === 'karibik') {
    for (const s of [-1, 1]) { // letiská: stredová čiara dráhy, prahy a modré svetlá na okrajoch (len farba, bez kolízie)
      for (let x = -190; x < 170; x += 28) mark(WHITE, 0.8, 14, (x + 7) * s, -316 * s, Math.PI / 2, 0.18);
      for (let k = -4; k <= 4; k++) for (const x of [-196, 176]) mark(WHITE, 0.8, 7, x * s, (-316 + k * 2.6) * s, Math.PI / 2, 0.18);
      for (let x = -200; x <= 180; x += 20) for (const z of [-330.3, -301.7]) box(0x7fd0ff, 0.25, 0.2, 0.25, x * s, 0.2, z * s);
      mark(0x6a6e73, 12, 58, 0, -60 * s, 0, 0.1); for (let z = 35; z <= 85; z += 6) mark(WHITE, 0.25, 3, 0, -z * s, 0, 0.13); // hrádza na stredný ostrovček
      for (let z = -86; z <= -34; z += 4) for (const x of [-6.2, 6.2]) box(0x8a8f96, 0.15, 0.9, 0.15, x, 0.45, z * s); // zábradlie
    }
  } else if (MAP.id === 'zakladna') {
    for (const s of [-1, 1]) { // pristávacia dráha: stredová čiara, prahy a svetlá na okraji
      dash(-78 * s, -104 * s, 58 * s, -104 * s, WHITE, 12, 6, 0.5);
      for (let k = -3; k <= 3; k++) for (const x of [-76, 56]) mark(WHITE, 0.7, 6, x * s, (-104 + k * 1.5) * s, Math.PI / 2);
      for (let x = -80; x <= 60; x += 10) for (const z of [-110.3, -97.7]) box(0x7fd0ff, 0.2, 0.16, 0.2, x * s, 0.08, z * s);
    }
    for (let i = 0; i < 300; i++) { // kamene a suché kríky
      const x = (R() * 2 - 1) * 118, z = (R() * 2 - 1) * 94;
      if (free(x, z)) R() < 0.5 ? ball(0xa58a64, 0.2 + R() * 0.4, x, 0.1, z, 0.6) : ball(0x8f8a4a, 0.35 + R() * 0.35, x, 0.25, z, 0.7);
    }
  }
  if (J) {
    const segs = [];
    for (const rd of J.roads || []) {
      const drive = !/foot|path|track/.test(rd.kind);
      let acc = 0, side = 1;
      for (let i = 0; i + 1 < rd.pts.length; i++) {
        const [ax, az] = rd.pts[i], [bx, bz] = rd.pts[i + 1], L = Math.hypot(bx - ax, bz - az) || 1, ux = (bx - ax) / L, uz = (bz - az) / L, o = rd.w / 2 + 0.7;
        segs.push([rd.pts[i], rd.pts[i + 1], rd.w]);
        if (!drive) continue;
        if (rd.w >= 6) dash(ax, az, bx, bz);
        for (let t = 36 - acc; t < L; t += 36) { side = -side; lamp(ax + ux * t + uz * o * side, az + uz * t - ux * o * side, -uz * side, ux * side); } // lampa každých 36 m, striedavo po stranách
        acc = (acc + L) % 36;
      }
    }
    const roadD = (x, z) => { let d = 1e9; for (const s of segs) d = Math.min(d, distSeg(x, z, s[0], s[1]) - s[2] / 2); return d; };
    let bal = 0;
    for (const b of J.buildings) {
      if (b.kind === 'garage' || b.custom) continue;
      const xs = b.poly.map((p) => p[0]), zs = b.poly.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      if (b.kind === 'bytovka' && bal < 560 && Math.hypot(cx - (J.pois?.base?.[0] ?? 0), cz - (J.pois?.base?.[1] ?? 0)) < 170) { // balkóny: dosky so zábradlím na dvoch dlhých stenách panelákov, na 2. a 3. poschodí
        const es = b.poly.map((p, i) => [p, b.poly[(i + 1) % b.poly.length]]).filter(([p, q]) => Math.hypot(q[0] - p[0], q[1] - p[1]) > 12).sort((a, c) => Math.hypot(c[1][0] - c[0][0], c[1][1] - c[0][1]) - Math.hypot(a[1][0] - a[0][0], a[1][1] - a[0][1])).slice(0, 2);
        for (const [p, q] of es) {
          const L = Math.hypot(q[0] - p[0], q[1] - p[1]), ux = (q[0] - p[0]) / L, uz = (q[1] - p[1]) / L, nx = uz, nz = -ux, ry = Math.atan2(ux, uz) + Math.PI / 2, out = (x, z) => inPoly(b.poly, x + nx * 0.8, z + nz * 0.8);
          const sg = out((p[0] + q[0]) / 2, (p[1] + q[1]) / 2) ? -1 : 1; // nahor od budovy
          for (let t = 4; t < L - 3 && bal < 560; t += 6) for (const fy of [4.4, 7.4]) {
            const mx = p[0] + ux * t + nx * 0.75 * sg, mz = p[1] + uz * t + nz * 0.75 * sg;
            box(0xb9bdc2, 1.8, 0.14, 1.4, mx, fy, mz, ry); box(0x7d848c, 1.8, 0.8, 0.05, mx + nx * 0.68 * sg, fy + 0.47, mz + nz * 0.68 * sg, ry); bal += 2;
          }
        }
      }
      if (b.kind === 'bytovka' || b.kind === 'industrial' || b.roof === 'flat') { // strojovňa výťahu a anténa (nie na základni, tam sa po streche chodí)
        if (b.id !== J.pois?.baseBuildingId && x1 - x0 > 6 && z1 - z0 > 6 && inPoly(b.poly, cx, cz)) { box(0x8a8d90, 3, 2, 3, cx, b.h + 1, cz); box(0x3a3d42, 0.06, 3, 0.06, cx + 1, b.h + 3.5, cz + 1); }
      } else if (b.roof !== 'spire' && b.kind !== 'tower') { const rh = Math.min(x1 - x0, z1 - z0) * 0.4; box(0x8a4a3a, 0.6, rh * 0.1 + 1.2, 0.6, cx + (x1 - x0) * 0.25, b.h + rh * 0.45 + 0.5, cz); } // komín
      let best = null, bd = 40; // dvere na stene najbližšie k ceste
      for (let i = 0; i < b.poly.length; i++) {
        const p = b.poly[i], q = b.poly[(i + 1) % b.poly.length];
        if (Math.hypot(q[0] - p[0], q[1] - p[1]) < 2.5) continue;
        const mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2, d = roadD(mx, mz);
        if (d < bd) { bd = d; best = [mx, mz, Math.atan2(q[0] - p[0], q[1] - p[1]) + Math.PI / 2]; }
      }
      if (best && !b.enter) box(DOOR, 1.2, 2.2, 0.16, best[0], 1.1, best[1], best[2]); // dom-úkryt má ozajstné dvere
    }
    for (const [x, z] of J.trees || []) tree(x, z);
    for (const a of J.areas || []) { // kríky v parkoch a na trávnikoch
      if (!/park|grass/.test(a.kind) || a.poly.length < 3) continue;
      const xs = a.poly.map((p) => p[0]), zs = a.poly.map((p) => p[1]), x0 = Math.min(...xs), z0 = Math.min(...zs), w = Math.max(...xs) - x0, d = Math.max(...zs) - z0;
      for (let i = Math.min(14, Math.round((w * d) / 150)); i > 0; i--) {
        const x = x0 + R() * w, z = z0 + R() * d;
        if (inPoly(a.poly, x, z) && free(x, z) && roadD(x, z) > 0.8) ball(TREE[i % 3], 0.5 + R() * 0.4, x, 0.3, z, 0.7);
      }
    }
    for (const a of J.areas || []) { // polia: brázdy striedavo hnedé a zelené; lúky: kvety
      if (a.poly.length < 3) continue;
      const xs = a.poly.map((p) => p[0]), zs = a.poly.map((p) => p[1]), x0 = Math.min(...xs), z0 = Math.min(...zs), x1 = Math.max(...xs), z1 = Math.max(...zs);
      if (a.kind === 'field') {
        let n = 0;
        for (let x = x0 + 1.5; x < x1 && n < 90; x += 2.6, n++) { // pruhy rovnobežné s osou z, orezané polygónom po krokoch
          let s = null;
          for (let z = z0; z <= z1 + 2; z += 2) {
            const ins = z <= z1 && inPoly(a.poly, x, z) && roadD(x, z) > 1;
            if (ins && s === null) s = z;
            if ((!ins || z + 2 > z1) && s !== null) { const e = ins ? z : z - 2; if (e - s > 3) mark(n % 2 ? 0xb89a4a : 0x8fa244, 1.3, e - s, x, (s + e) / 2, 0, 0.05); s = null; }
          }
        }
      } else if (a.kind === 'meadow' || a.kind === 'grass') {
        for (let i = Math.min(30, Math.round(((x1 - x0) * (z1 - z0)) / 300)); i > 0; i--) { const x = x0 + R() * (x1 - x0), z = z0 + R() * (z1 - z0); if (inPoly(a.poly, x, z) && roadD(x, z) > 1) mark([0xffffff, 0xffe066, 0xff9ad0, 0x9ac8ff][i % 4], 0.35, 0.35, x, z, 0, 0.06); }
      }
    }
    const P = J.pois || {};
    if (P.plagueColumn) ball(0xd9b84a, 0.5, P.plagueColumn[0], 8.4, P.plagueColumn[1]); // pozlátená socha na stĺpe
    if (P.fountain) mark(0x4f86ad, 4.2, 4.2, P.fountain[0], P.fountain[1], 0, 0.55); // voda vo fontáne
    if (MAP.zombie) { // horor: vyhorené autá, horiace sudy, krv a odpadky na cestách okolo základne
      for (const p of MAP.props || []) {
        if (p.t === 'barrel') {
          solid.push(colGeo(new THREE.CylinderGeometry(0.3, 0.28, 1, 10).translate(p.x, 0.5, p.z), 0x5a3220), colGeo(new THREE.CylinderGeometry(0.31, 0.31, 0.06, 10).translate(p.x, 0.98, p.z), 0x1e1c1a));
          FIRES.push({ x: p.x, y: 1, z: p.z, s: 0.6, burn: true });
          continue;
        }
        const c = Math.cos(p.yaw), s = Math.sin(p.yaw), at = (lx, lz) => [p.x + lx * c + lz * s, p.z - lx * s + lz * c];
        const part = (hex, w, h, d, lx, ly, lz, rx = 0) => { const [x, z] = at(lx, lz), g = new THREE.BoxGeometry(w, h, d); if (rx) g.rotateX(rx); solid.push(colGeo(g.rotateY(p.yaw).translate(x, ly, z), hex)); };
        part(0x2b2725, 1.9, 0.55, 4.2, 0, 0.42, 0); part(0x1d1b1a, 1.6, 0.5, 2.2, 0, 0.92, 0.25); part(0x4a2a1e, 1.85, 0.08, 1.3, 0, 0.74, -1.4, 0.12); // podvozok, kabína bez okien, pokrčená kapota
        for (const [wx, wz] of [[-0.9, -1.35], [0.9, -1.35], [-0.9, 1.35], [0.9, 1.35]]) part(0x151515, 0.22, 0.5, 0.5, wx, 0.25, wz); // ohorené disky
        const [fx, fz] = at(0, -1.3);
        FIRES.push({ x: fx, y: 0.85, z: fz, s: 1, burn: p.fire });
      }
      const segs = (J.roads || []).flatMap((r) => r.pts.slice(1).map((q, i) => [r.pts[i], q, r.w])), B0 = MAP.base || [0, 0];
      const spot = () => { // náhodné miesto na ceste alebo pri nej do 130 m od základne
        for (let k = 0; k < 30 && segs.length; k++) {
          const [p, q, w] = segs[Math.floor(R() * segs.length)], t = R(), o = (R() - 0.5) * (w + 3), l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
          const x = p[0] + (q[0] - p[0]) * t + ((q[1] - p[1]) / l) * o, z = p[1] + (q[1] - p[1]) * t - ((q[0] - p[0]) / l) * o;
          if (Math.hypot(x - B0[0], z - B0[1]) < 130 && free(x, z, 0.4)) return [x, z];
        }
        return null;
      };
      const blot = (x, z, r) => { for (let k = 0; k < 4; k++) flat.push(colGeo(new THREE.CircleGeometry(r * (0.4 + R() * 0.6), 9).rotateX(-Math.PI / 2).translate(x + (R() - 0.5) * r, fy + 0.012, z + (R() - 0.5) * r), [0x3a0505, 0x4a0808, 0x2c0404][k % 3])); };
      for (let i = 0; i < 28; i++) { const s = spot(); if (s) blot(s[0], s[1], 0.5 + R() * 0.7); } // kaluže krvi
      for (let i = 0; i < 8; i++) { const s = spot(); if (!s) continue; const a = R() * 6.28, L = 4 + R() * 5; for (let t = 0; t < L; t += 0.45) blot(s[0] + Math.cos(a) * t, s[1] + Math.sin(a) * t, 0.18 + R() * 0.1); } // stopa ťahaného tela
      for (let i = 0; i < 26; i++) { const s = spot(); if (!s) continue; if (R() < 0.5) ball(0x16181a, 0.28 + R() * 0.15, s[0], 0.2, s[1], 0.75); else flat.push(colGeo(new THREE.PlaneGeometry(0.22, 0.3).rotateX(-Math.PI / 2).rotateY(R() * 3).translate(s[0], fy + 0.015, s[1]), 0xcfcab8)); } // vrecia s odpadkami, papiere
      for (let i = 0; i < 6; i++) { const s = spot(); if (s) box(0x2f5a3a, 0.62, 0.62, 0.95, s[0], 0.31, s[1], R() * 6.28); } // prevrátené smetiaky
    }
  }
  for (const [geos, mat, shadow] of [[solid, vcMat, true], [flat, flatMat, false]]) {
    if (!geos.length) continue;
    const m = new THREE.Mesh(mergeGeometries(geos), mat);
    m.castShadow = shadow; m.receiveShadow = true;
    group.add(m); geos.forEach((g) => g.dispose());
  }
  lampFx = []; lampFlick?.forEach((m) => m.dispose()); lampFlick = null;
  for (const L of [LS, LF]) { // svietiace a blikajúce lampy (blikajúce majú vlastné materiály, tickHorror im mení jas)
    if (!L.bulbs.length) continue;
    const mats = L === LF ? [bulbMat.clone(), poolMat.clone(), haloMat.clone()] : [bulbMat, poolMat, haloMat], pools = [];
    for (let i = 0; i < L.lit.length; i += 3) pools.push(new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2).translate(L.lit[i], fy + 0.03, L.lit[i + 2]));
    const heads = new THREE.Mesh(mergeGeometries(L.bulbs), mats[0]), pool = new THREE.Mesh(mergeGeometries(pools), mats[1]);
    const halo = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(L.lit, 3)), mats[2]);
    pool.renderOrder = 1; halo.renderOrder = 2;
    group.add(heads, pool, halo); lampFx.push(pool, halo);
    if (L === LF) lampFlick = mats;
    [...L.bulbs, ...pools].forEach((g) => g.dispose());
  }
  const fp = FIRES.filter((f) => f.burn).map((f) => new THREE.PlaneGeometry(7 * f.s, 7 * f.s).rotateX(-Math.PI / 2).translate(f.x, fy + 0.05, f.z)); // žiara ohňa na zemi
  if (fp.length) { const m = new THREE.Mesh(mergeGeometries(fp), firePoolMat); m.renderOrder = 1; group.add(m); fp.forEach((g) => g.dispose()); }
}

// ---------- vojaci ----------
const limbM = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0);
function limbGeo(a, b, t) { // kváder medzi dvoma bodmi
  const q = new THREE.BoxGeometry(t, t, Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
  q.applyMatrix4(limbM.lookAt(new THREE.Vector3(...a), new THREE.Vector3(...b), UP));
  return q.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
}
const colC = new THREE.Color();
function colGeo(geo, hex) { // zafarbí všetky vrcholy geometrie
  colC.setHex(hex);
  const n = geo.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = colC.r; a[i * 3 + 1] = colC.g; a[i * 3 + 2] = colC.b; }
  return geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
}
// vojak: prilba, vesta, batoh, ruky na zbrani; zombík: holá hlava, ruky pred sebou. Časti sa zlúčia podľa materiálu (málo vykreslení).
const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff3318, fog: false }); // hmla ich neschová: v tme sa blížia len oči
// look = postava z fotky (loadLook): telo, hlava a nohy sú diely AI modelu, ruky so zbraňou ostávajú z kvádrov vo farbe rukávov
function makeSoldier(color, zombie, look) {
  const g = new THREE.Group();
  g.rotation.order = 'YXZ';
  // farby sú vo vrcholoch, takže každá časť tela je jedno vykreslenie; zombíkovi farbu druhu dáva material (zombieLook)
  const material = new THREE.MeshLambertMaterial({ color: zombie ? color : 0xffffff, vertexColors: true });
  const DARK = 0x2f3329, SKIN = 0xd8a47a, mat = zombie ? 0xffffff : look ? look.sleeve : color;
  const dk = zombie ? DARK : new THREE.Color(color).multiplyScalar(0.5).getHex(); // prilba, vesta, batoh
  const legL = new THREE.Group(), legR = new THREE.Group(), head = new THREE.Group(), arms = new THREE.Group(), gun = new THREE.Group();
  let armL, armR; // len zombík má ruky zvlášť
  legL.position.set(-0.13, 0.85, 0); legR.position.set(0.13, 0.85, 0); head.position.set(0, 1.62, 0); arms.position.set(0, 1.36, 0);
  gun.position.set(0.06, 0.04, -0.3); // model zbrane dopĺňa animEnts
  arms.add(gun);
  g.add(legL, legR, head, arms);
  const bins = new Map();
  const put = (p, hex, geo) => (bins.get(p) || bins.set(p, []).get(p)).push(colGeo(geo, hex));
  const box = (p, m, w, h, d, x, y, z) => put(p, m, new THREE.BoxGeometry(w, h, d).translate(x, y, z));
  const limb = (p, m, a, b, t) => put(p, m, limbGeo(a, b, t));
  const shins = [];
  for (const L of [legL, legR]) {
    const S = new THREE.Group(); S.position.set(0, -0.43, 0); L.add(S); shins.push(S); // lýtko sa ohýba v kolene
    if (look) continue;
    box(L, mat, 0.19, 0.46, 0.22, 0, -0.22, 0); box(S, mat, 0.17, 0.36, 0.19, 0, -0.17, 0);
    box(S, DARK, 0.19, 0.12, 0.3, 0, -0.37, -0.04);
    if (!zombie) box(L, DARK, 0.18, 0.1, 0.06, 0, -0.43, -0.1); // chránič kolena
  }
  if (!look) {
    box(g, mat, 0.5, 0.2, 0.28, 0, 0.93, 0); box(g, DARK, 0.52, 0.07, 0.3, 0, 1.02, 0); box(g, mat, 0.52, 0.48, 0.28, 0, 1.24, 0);
    box(g, mat, 0.16, 0.12, 0.2, -0.33, 1.42, 0); box(g, mat, 0.16, 0.12, 0.2, 0.33, 1.42, 0); box(g, SKIN, 0.12, 0.1, 0.12, 0, 1.5, 0);
    box(head, SKIN, 0.24, 0.26, 0.25, 0, 0, 0);
  }
  if (look) {
    limb(arms, mat, [0.26, 0.04, 0], [0.3, -0.2, -0.12], 0.12); limb(arms, mat, [0.3, -0.2, -0.12], [0.08, -0.02, -0.27], 0.1); box(arms, SKIN, 0.08, 0.09, 0.1, 0.07, -0.02, -0.29);
    limb(arms, mat, [-0.26, 0.04, 0], [-0.27, -0.17, -0.24], 0.12); limb(arms, mat, [-0.27, -0.17, -0.24], [0.03, -0.01, -0.54], 0.1); box(arms, SKIN, 0.08, 0.09, 0.1, 0.04, -0.01, -0.56);
    for (const [n, p] of [['torso', g], ['head', head], ['legL', legL], ['legR', legR], ['shinL', shins[0]], ['shinR', shins[1]]]) {
      const m = look.parts[n]?.clone();
      if (m) { m.castShadow = p !== head; p.add(m); }
    }
  } else if (zombie) {
    box(head, DARK, 0.13, 0.04, 0.02, 0, -0.07, -0.13); box(head, DARK, 0.05, 0.04, 0.02, -0.06, 0.04, -0.13); box(head, DARK, 0.05, 0.04, 0.02, 0.06, 0.04, -0.13);
    head.add(new THREE.Mesh(mergeGeometries([-0.06, 0.06].map((x) => new THREE.BoxGeometry(0.056, 0.032, 0.02).translate(x, 0.04, -0.137))), eyeMat)); // oči svietia v tme a hmle
    for (const s of [-1, 1]) { // jedna ruka ovisnutá; každá ruka je zvlášť, aby sa dala ustreliť
      const A = new THREE.Group(), dy = s < 0 ? -0.14 : 0.02;
      arms.add(A); if (s < 0) armL = A; else armR = A;
      limb(A, mat, [s * 0.3, 0.04, 0], [s * 0.24, dy, -0.5], 0.11); box(A, SKIN, 0.09, 0.09, 0.1, s * 0.24, dy, -0.55);
    }
    const BLOOD = 0x7a1515;
    box(head, DARK, 0.25, 0.05, 0.26, 0, 0.14, 0.01); box(head, BLOOD, 0.14, 0.05, 0.02, 0, -0.115, -0.13); // vlasy, krv na brade
    box(g, BLOOD, 0.2, 0.16, 0.02, 0.08, 1.2, -0.145); box(g, BLOOD, 0.12, 0.1, 0.02, -0.13, 1.36, -0.145); box(g, DARK, 0.16, 0.22, 0.02, -0.1, 1.12, -0.145); // rany a roztrhané tričko
  } else {
    for (const s of [-1, 1]) box(g, dk, 0.2, 0.07, 0.24, s * 0.33, 1.5, 0); // chrániče pliec
    box(g, DARK, 0.07, 0.16, 0.05, 0.17, 1.36, -0.2); box(g, DARK, 0.015, 0.3, 0.015, 0.19, 1.58, -0.2); // vysielačka s anténou
    box(legR, DARK, 0.06, 0.2, 0.12, 0.12, -0.2, 0); // puzdro na stehne
    box(head, DARK, 0.28, 0.1, 0.08, 0, 0, 0.02); box(head, DARK, 0.255, 0.03, 0.16, 0, -0.115, -0.02); box(head, DARK, 0.06, 0.05, 0.04, 0, 0.14, -0.185); // slúchadlá, remienok, držiak na prilbe
    box(g, dk, 0.46, 0.38, 0.06, 0, 1.25, -0.16); box(g, dk, 0.46, 0.38, 0.06, 0, 1.25, 0.16); box(g, dk, 0.34, 0.38, 0.16, 0, 1.26, 0.26); // vesta a batoh
    for (const x of [-0.14, 0, 0.14]) box(g, DARK, 0.11, 0.12, 0.06, x, 1.12, -0.21); // sumky
    put(head, dk, new THREE.SphereGeometry(0.19, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.05, 0)); // prilba
    box(head, dk, 0.36, 0.035, 0.38, 0, 0.06, 0); box(head, DARK, 0.22, 0.05, 0.02, 0, 0.03, -0.13);
    limb(arms, mat, [0.31, 0.04, 0], [0.3, -0.2, -0.12], 0.12); limb(arms, mat, [0.3, -0.2, -0.12], [0.08, -0.02, -0.27], 0.1); box(arms, DARK, 0.08, 0.09, 0.1, 0.07, -0.02, -0.29);
    limb(arms, mat, [-0.31, 0.04, 0], [-0.27, -0.17, -0.24], 0.12); limb(arms, mat, [-0.27, -0.17, -0.24], [0.03, -0.01, -0.54], 0.1); box(arms, DARK, 0.08, 0.09, 0.1, 0.04, -0.01, -0.56);
  }
  for (const [p, geos] of bins) {
    const mesh = new THREE.Mesh(mergeGeometries(geos), material);
    mesh.castShadow = p === g || p === legL || p === legR; // tieň vrhá len trup a nohy
    p.add(mesh); geos.forEach((q) => q.dispose());
  }
  return { g, legL, legR, shins, head, arms, armL, armR, mat: look ? look.mat : material, gun, gunK: '' };
}
// postavy z fotiek (tools\postava.py): kto má v mene „kamil“, je Kamil, druhý živý hráč švagor; boti a zombíci ostávajú z kvádrov
const LOOKS = {}, SLEEVE = { kamil: 0x56585b, svagor: 0xb4b2aa };
const lookFile = (e) => (e.isBot || e.isZombie || e.npc ? null : /kamil/i.test(e.name) ? 'kamil' : 'svagor');
function loadLook(f) {
  return (LOOKS[f] ||= new GLTFLoader().loadAsync(`modely/hra/${f}.glb?v=2612042304`).then((gl) => {
    const parts = {};
    let map;
    gl.scene.traverse((o) => { if (o.isMesh) { parts[o.name] = o; map = o.material.map; } });
    // matný ako zvyšok hry (AI materiál pôsobí ako kov a je tmavý); obojstranný, lebo po odrezaných rukách sú v modeli diery
    const mat = new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide });
    for (const n in parts) parts[n].material = mat;
    return { parts, mat, sleeve: SLEEVE[f] };
  }).catch(() => null)); // verejná verzia modely nemá: ostane vojak z kvádrov
}
// postavy pri spawne každej mapy: Kamil a švagor z fotiek + 6 vymyslených žien z kvádrov (jedna je Lenka) + robotník na vozíku z fotky
// F / tlačidlo HOVORIŤ = ďalšia replika, pri reči sa otočí k hráčovi a hýbe rukami a hlavou; majú kolíziu (box v DYN aj RAY), po zásahu sa zapotácajú
const GIRL_LINES = ['n_zena1', 'n_zena2', 'n_zena3', 'n_zena4', 'n_zena5']; // texty a hlasy replík: NPC_TALK v pribeh.js
const NPC_DEF = [ // say = pevný rozhovor (replika a odpoveď); postavy sa volajú Marko (ruky vbok) a Palo (kapucňa)
  { f: 'kamil', name: 'Marko', ax: 0.24, say: ['n_ty1', 'n_marko1'] },
  { f: 'svagor', name: 'Palo', ax: 0.235, say: ['n_palo1', 'n_ty2', 'n_palo2'] },
  { name: 'Lenka', top: 0xd81b60, skirt: 0x151515, hair: 0x3b2314, legs: 0x2a2226, lines: ['n_lenka1', 'n_lenka2', 'n_lenka3', 'n_lenka4', 'n_lenka5', 'n_lenka6', 'n_lenka7', 'n_lenka8', 'n_lenka9', 'n_lenka10'] },
  { name: 'Jessica', top: 0x8e24aa, skirt: 0xe0e0e0, hair: 0xf1d27a, legs: 0xd8a47a },
  { name: 'Vanesa', top: 0x151515, skirt: 0xc62828, hair: 0x101010, legs: 0x1a1a1a },
  { name: 'Mery', top: 0xff7043, skirt: 0x1e3a8a, hair: 0xa0522d, legs: 0xd8a47a },
  { name: 'Dajana', top: 0x00acc1, skirt: 0x222222, hair: 0xd84315, legs: 0x2a2226 },
  { name: 'Sindy', top: 0xfdd835, skirt: 0x6a1b9a, hair: 0xeeeeee, legs: 0xd8a47a },
  { glb: 'robotnik_vozik', name: 'Robotník', r: 0.45, say: ['n_ty3', 'n_robotnik1'] }, // sedí na vozíku s dvoma raketometmi, kostra a klipy idle / talk / walk (tools\vozik.py), r = polovica kolízneho boxu
];
function makeGirl(d) { // vymyslený model z kvádrov v štýle vojakov: lodičky, sukňa, top, vlasy; hlava a ruky zvlášť, aby sa hýbali
  const g = new THREE.Group(), head = new THREE.Group(), armL = new THREE.Group(), armR = new THREE.Group();
  const SKIN = 0xd8a47a, mat = new THREE.MeshLambertMaterial({ vertexColors: true }), bins = new Map();
  head.position.set(0, 1.47, 0); armL.position.set(-0.2, 1.36, 0); armR.position.set(0.2, 1.36, 0);
  g.add(head, armL, armR);
  const box = (p, c, w, h, dd, x, y, z) => (bins.get(p) || bins.set(p, []).get(p)).push(colGeo(new THREE.BoxGeometry(w, h, dd).translate(x, y, z), c));
  for (const s of [-1, 1]) {
    box(g, 0x111111, 0.09, 0.07, 0.18, s * 0.09, 0.06, -0.03); box(g, 0x111111, 0.03, 0.1, 0.03, s * 0.09, 0.05, 0.05); // lodičky s opätkom
    box(g, d.legs, 0.1, 0.72, 0.11, s * 0.09, 0.46, 0);
  }
  box(g, d.skirt, 0.34, 0.3, 0.24, 0, 0.88, 0); box(g, d.top, 0.32, 0.4, 0.2, 0, 1.2, 0); box(g, d.top, 0.28, 0.1, 0.06, 0, 1.25, -0.11);
  box(g, SKIN, 0.3, 0.06, 0.18, 0, 1.03, 0); box(g, SKIN, 0.08, 0.08, 0.08, 0, 1.43, 0); // brucho a krk
  box(head, SKIN, 0.2, 0.23, 0.2, 0, 0.12, 0); box(head, 0xb0172a, 0.07, 0.02, 0.01, 0, 0.04, -0.1);
  for (const s of [-1, 1]) box(head, 0x1a1a1a, 0.04, 0.025, 0.01, s * 0.05, 0.14, -0.1);
  box(head, d.hair, 0.23, 0.07, 0.23, 0, 0.26, 0.01); box(head, d.hair, 0.23, 0.36, 0.06, 0, 0.07, 0.11); box(head, d.hair, 0.03, 0.26, 0.2, -0.11, 0.12, 0.02); box(head, d.hair, 0.03, 0.26, 0.2, 0.11, 0.12, 0.02);
  for (const [A, s] of [[armL, -1], [armR, 1]]) {
    (bins.get(A) || bins.set(A, []).get(A)).push(colGeo(limbGeo([0, 0, 0], [s * 0.05, -0.56, 0.02], 0.075), SKIN));
    box(A, SKIN, 0.07, 0.09, 0.08, s * 0.05, -0.6, 0.02);
  }
  for (const [p, geos] of bins) { const m = new THREE.Mesh(mergeGeometries(geos), mat); m.castShadow = true; p.add(m); geos.forEach((q) => q.dispose()); }
  return { m: g, head, armL, armR };
}
function lookNpc(look, ax) { // AI model (tools\postava.py ... npc): diely v kĺboch ako v postava.py (krk 1,50, ramená 1,42)
  const g = new THREE.Group(), j = (n, x, y) => { const p = new THREE.Group(), m = look.parts[n].clone(); p.position.set(x, y, 0); m.castShadow = m.receiveShadow = true; p.add(m); g.add(p); return p; };
  return { m: g, body: j('body', 0, 0), head: j('head', 0, 1.5), armL: j('armL', -ax, 1.42), armR: j('armR', ax, 1.42) };
}
// postava s kostrou (tools\kostra.py): jeden diel, 22 kostí, klipy idle / talk / walk; keď súbor nie je, ostáva model z dielov
const RIGS = {};
function loadRig(file) { // file = modely/hra/<file>.glb; model bez klipov tu tiež prejde (stojí, mixer nič nerobí)
  return (RIGS[file] ||= new GLTFLoader().loadAsync(`modely/hra/${file}.glb?v=2612042304`).then((gl) => {
    gl.scene.traverse((o) => { if (o.isMesh) { o.material = new THREE.MeshLambertMaterial({ map: o.material.map, color: o.material.color, side: THREE.DoubleSide }); o.castShadow = true; o.frustumCulled = false; } }); // kosti hýbu vrcholmi mimo pôvodného obalu
    const mixer = new THREE.AnimationMixer(gl.scene), act = {};
    for (const c of gl.animations) act[c.name] = mixer.clipAction(c);
    act.idle?.play();
    return { m: gl.scene, mixer, act, cur: 'idle' };
  }).catch(() => null));
}
let npcs = [], npcAt = null;
function placeNpcs(h) { // h = kde sa hráč na začiatku zápasu objavil (spawn sa vyberá náhodne)
  for (const n of npcs) n.m.removeFromParent();
  npcs = []; boom?.m.removeFromParent(); boom = null;
  const grp = mapGroup;
  // miesta sa vyberú hneď a v pevnom poradí (nie až keď sa načíta model), aby obaja hráči mali postavy na tom istom mieste
  const spots = [];
  NPC_DEF.forEach((d, i) => {
    spots[i] = MAP.npcSpots?.[i] || null; // mapa môže mať postavy na pevných miestach (Kuzmice: pred domom na Karlove)
    for (const r of [3, 4.5, 6, 8, 10]) for (let k = 0; k < 16 && !spots[i]; k++) {
      const a = (k / 16) * Math.PI * 2 + i * 0.8, x = h[0] + Math.cos(a) * r, z = h[1] + Math.sin(a) * r;
      if (bodyFree(BOXES, x, 0.05, z, 0.5) && !spots.some((q) => q && Math.hypot(q[0] - x, q[1] - z) < 1.3)) spots[i] = [x, z];
    }
  });
  const put = (d, i, v) => {
    if (mapGroup !== grp || !spots[i] || npcs.some((n) => n.name === d.name)) return; // medzitým sa načítala iná mapa
    const [x, z] = spots[i];
    v.m.rotation.order = 'YXZ'; v.m.position.set(x, 0, z); v.m.rotation.y = Math.atan2(x - h[0], z - h[1]); // tvárou k miestu spawnu (dopredu = -z)
    grp.add(v.m);
    const n = { ...v, x, z, name: d.name, lines: d.lines || GIRL_LINES, say: d.say, girl: !d.f && !d.glb, n: 0, talk: 0, hitT: -9, ouchT: -9, ph: i * 1.7 };
    const r = d.r || 0.28;
    n.box = { min: [x - r, 0, z - r], max: [x + r, 1.8, z + r], npc: n };
    npcs.push(n);
    if (d.name === 'Marko') { // malý reprák na zemi vedľa Marka
      const a = v.m.rotation.y, m = boomMesh();
      boom = { m, x: x + Math.cos(a) * 0.6, z: z - Math.sin(a) * 0.6, t: 0, step: 0 };
      m.position.set(boom.x, 0, boom.z); m.rotation.y = a; grp.add(m);
    }
  };
  const parts = (d, i) => loadLook(d.f + '_npc').then((look) => look?.parts.armL && put(d, i, lookNpc(look, d.ax)));
  NPC_DEF.forEach((d, i) => (d.glb ? loadRig(d.glb).then((v) => v && put(d, i, v))
    : d.f ? loadRig(d.f + '_rig').then((rig) => (rig ? put(d, i, rig) : parts(d, i))) : put(d, i, makeGirl(d))));
}
function animNpcs(dt) {
  for (const n of npcs) {
    n.m.visible = !me || Math.hypot(n.x - me.x, n.z - me.z) < 80; // ďaleko sa nekreslia (šetrí telefón)
    if (!n.m.visible) continue;
    const t = now + n.ph, talk = now < n.talk, k = Math.min(1, dt * 6), hit = Math.max(0, n.hitT + 0.5 - now);
    if (talk && me) { const d = Math.atan2(n.x - me.x, n.z - me.z) - n.m.rotation.y; n.m.rotation.y += Math.atan2(Math.sin(d), Math.cos(d)) * k; }
    n.m.rotation.x = Math.sin(hit * 12) * hit * 0.5; // zásah: zapotáca sa
    if (n.mixer) { // postava s kostrou: klipy sa prelínajú (walk zatiaľ len na skúšku cez n.walkT)
      const want = talk ? 'talk' : n.walkT > now ? 'walk' : 'idle';
      if (want !== n.cur && n.act[want]) { n.act[want].reset().fadeIn(0.25).play(); n.act[n.cur]?.fadeOut(0.25); n.cur = want; }
      n.mixer.update(dt);
      continue;
    }
    n.head.rotation.x += ((talk ? Math.sin(t * 7) * 0.12 : 0) - n.head.rotation.x) * k;
    n.head.rotation.y += ((talk ? Math.sin(t * 2.3) * 0.3 : Math.sin(t * 0.5) * 0.15) - n.head.rotation.y) * k;
    n.armR.rotation.x += ((talk ? -0.5 + Math.sin(t * 5) * 0.45 : 0) - n.armR.rotation.x) * k;
    n.armL.rotation.x += ((talk ? -0.15 + Math.sin(t * 4 + 1) * 0.3 : 0) - n.armL.rotation.x) * k;
    n.armR.rotation.z += ((talk ? 0.15 + Math.sin(t * 3) * 0.15 : 0) - n.armR.rotation.z) * k;
  }
}
function npcHit(n) {
  n.hitT = now;
  if (now - n.ouchT > 1.5) { n.ouchT = now; npcSay(n.girl ? 'n_au_z' : 'n_au_m', n.name); }
}
function npcSay(id, name) { // titulok + nahrávka z hlasy/ (bez efektu vysielačky, postava stojí pri hráčovi)
  const [who, s] = NPC_TALK[id];
  toast(`💬 ${name || who}: ${s}`);
  if (cfg.voice && voiceFiles.has(id)) voicePlay(id, false);
}
// robotník na vozíku: po premene žien sa otáča za najbližšou zombie a páli po nej striedavo z dvoch raketometov (rozhoduje hostiteľ, hosť dostane raketu správou).
// Nestrieľa na zombie bližšie než 1,5 m od seba (výbuch mu neublíži), bližšie než 7 m od hráča (výbuch by ho zranil) a cez múr.
function npcMove(n, x, z) { // posunie postavu aj jej kolízny box
  const r = (n.box.max[0] - n.box.min[0]) / 2;
  n.x = x; n.z = z; n.m.position.set(x, 0, z);
  n.box.min[0] = x - r; n.box.max[0] = x + r; n.box.min[2] = z - r; n.box.max[2] = z + r;
}
function tickGunner(dt) {
  const n = npcs.find((q) => q.name === 'Robotník');
  if (!n || role === 'guest' || !MAP.turn || !Z.on || state !== 'play') return;
  const all = [...ents.values()].filter((e) => e.alive);
  let t = null, bd = 150, shot = false; // cieľ: najbližšia zombie, na ktorú sa dá strieľať; keď taká nie je, ide aspoň za najbližšou
  for (const e of all) {
    if (!e.isZombie) continue;
    const d = Math.hypot(e.x - n.x, e.z - n.z), ok = d >= 1.5 && d < 70 && !all.some((h) => !h.isZombie && Math.hypot(h.x - e.x, h.z - e.z) < 7);
    if (ok === shot ? d < bd : ok) { bd = d; t = e; shot = ok; }
  }
  if (!t) return;
  n.walkT = now + 0.6; // klip pohybu: ruky a nohy pracujú, kým mieri a jazdí
  const ry = n.m.rotation.y, d = Math.atan2(n.x - t.x, n.z - t.z) - ry, turn = Math.atan2(Math.sin(d), Math.cos(d));
  n.m.rotation.y += clamp(turn, -2.5 * dt, 2.5 * dt);
  const go = bd > 6 ? 1 : 0; // ide na vozíku za zombie, kým nie je na 6 m; prekážku skúsi obísť šikmo
  if (go && Math.abs(turn) < 0.6) { // (shortcut: bez hľadania cesty, za roh domu sa nedostane)
    const free = (x, z) => bodyFree(BOXES, x, 0.2, z, 0.5) && !all.some((h) => Math.hypot(h.x - x, h.z - z) < 1.2) && !npcs.some((q) => q !== n && Math.hypot(q.x - x, q.z - z) < 1.1)
      && ![...vehicles.values()].some((v) => { const b = vehBox(v); return v.y < 4 && x > b.min[0] - 0.5 && x < b.max[0] + 0.5 && z > b.min[2] - 0.5 && z < b.max[2] + 0.5; });
    for (const o of [0, 0.9, -0.9]) {
      const x = n.x - Math.sin(ry + o) * 2.4 * go * dt, z = n.z - Math.cos(ry + o) * 2.4 * go * dt;
      if (free(x, z)) { npcMove(n, x, z); break; }
    }
  }
  if (now > (n.netT || 0)) { n.netT = now + 0.25; send({ t: 'rob', p: [n.x, n.z, n.m.rotation.y].map(r2) }); } // hosť vidí, kde robotník je
  if (Math.abs(turn) > 0.08 || now < (n.fireT || 0) || !shot) return;
  n.fireT = now + 0.5; // prekážku skúša dvakrát za sekundu
  n.side = -(n.side || 1);
  const a = [n.x + Math.cos(ry) * 0.4 * n.side - Math.sin(ry) * 0.65, 0.7, n.z - Math.sin(ry) * 0.4 * n.side - Math.cos(ry) * 0.65];
  if (covered(a[0], a[1], a[2], t.x, t.y + 1, t.z)) return;
  const v = [t.x - a[0], t.y + 1 - a[1], t.z - a[2]], l = Math.hypot(...v), vel = v.map((q) => r2((q / l) * VW.rocket.proj[0]));
  n.fireT = now + 2.6;
  launch('rocket', a, vel, me.id, null, true);
  send({ t: 'p', k: 'rocket', a: a.map(r2), d: vel, by: me.id });
}
const nearNpc = () => {
  if (!me?.alive || me.inVeh) return null;
  let best = null, bd = 2.5;
  for (const n of npcs) { const d = Math.hypot(n.x - me.x, n.z - me.z); if (d < bd) { bd = d; best = n; } }
  return best;
};
function talkNpc(n) {
  if (n.name === 'Lenka' && !bagOpen) { // Lenka má ponuku: porozprávať sa / ísť s ňou; ponuka sa správa ako batoh (uvoľní myš, zastaví ovládanie)
    n.talk = now + 4; bagOpen = true; $('talk').classList.remove('hidden'); document.exitPointerLock?.(); Object.assign(input, { fire: false, fwd: 0, str: 0 });
    npcSay('n_lenka_co'); return;
  }
  n.talk = now + 2.6 + (n.say ? (n.say.length - 1) * 1.3 : 0);
  if (n.say) { n.say.forEach((id, i) => setTimeout(() => npcSay(id), i * 1300)); return; } // pevný rozhovor: replika a odpoveď
  npcSay(n.lines[n.n++ % n.lines.length], n.name);
}
$('talk').addEventListener('click', (e) => {
  const k = e.target.closest('button')?.dataset.t, n = npcs.find((q) => q.name === 'Lenka');
  if (!k) return;
  if (!n || k !== 'sleep') { toggleBag(false); if (n && k === 'talk') { n.talk = now + 3.5; npcSay(n.lines[n.n++ % n.lines.length], n.name); } return; }
  // „vyspať sa“: obrazovka stmavne, bijú srdiečka, po 6 s sa hráč zobudí zdravý (nič sa neukazuje); počas scény je nezraniteľný a neovláda sa (bagOpen ostáva)
  me.spawnProt = Math.max(me.spawnProt || 0, now + 7);
  $('talk').classList.add('hidden'); $('love').classList.remove('hidden');
  setTimeout(() => { $('love').classList.add('hidden'); bagOpen = false; if (state !== 'play') return; lockMouse(); me.hp = 100; me.bleed = me.bleedFx = 0; n.talk = now + 3.5; npcSay('n_lenka_po'); }, 6000);
});
// ---- reprák pri Markovi: tri jednoduché pesničky zo syntézy (bez súborov); počuť ho len zblízka a z tej strany, kde stojí, soundtrack sa pri ňom stíši ----
const BOOM_SONGS = [ // tempo, 4 akordy [základný tón MIDI, tercia], melódia po osminách na 2 takty (index tónu akordu, -1 = pauza)
  { bpm: 132, ch: [[57, 3], [53, 4], [60, 4], [55, 4]], mel: [3, -1, 4, 3, 2, -1, 3, 4, 5, -1, 4, 3, 4, 3, 2, -1] },
  { bpm: 104, ch: [[60, 4], [55, 4], [57, 3], [53, 4]], mel: [2, 3, 4, -1, 4, 3, 2, 1, 2, -1, 2, 3, 4, -1, 3, -1] },
  { bpm: 120, ch: [[62, 3], [58, 4], [53, 4], [60, 4]], mel: [4, 4, 3, 4, 5, -1, 4, 3, 2, 2, 3, 2, 1, -1, 2, -1] },
];
let boom = null, boomFx = null; // boom = { m, x, z, t, step }; boomFx = zvukové uzly (vzniknú raz)
function boomMesh() {
  const g = new THREE.Group(), body = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.11), new THREE.MeshLambertMaterial({ color: 0x1c1c1c }));
  body.position.y = 0.07; body.castShadow = true; g.add(body);
  for (const s of [-1, 1]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.01, 12), new THREE.MeshLambertMaterial({ color: 0x8a8a8a })); c.rotation.x = Math.PI / 2; c.position.set(s * 0.065, 0.07, -0.056); g.add(c); }
  return g;
}
function tickBoom() {
  if (!AC || !music || !me) return;
  const dx = boom ? boom.x - me.x : 0, dz = boom ? boom.z - me.z : 0, d = Math.hypot(dx, dz), near = !!boom && state === 'play' && d < 28;
  if (!near && !boomFx?.near) return;
  if (!boomFx) { // malý reproduktor: bez hĺbok a najvyšších výšok
    const hp = AC.createBiquadFilter(), lp = AC.createBiquadFilter(), out = AC.createGain(), pan = AC.createStereoPanner?.();
    hp.type = 'highpass'; hp.frequency.value = 260; lp.type = 'lowpass'; lp.frequency.value = 4800; out.gain.value = 0;
    hp.connect(lp).connect(out); if (pan) out.connect(pan).connect(AC.destination); else out.connect(AC.destination);
    boomFx = { in: hp, out, pan };
  }
  const T = AC.currentTime, k = near ? (1 - d / 28) ** 2 : 0;
  boomFx.out.gain.setTargetAtTime(k * cfg.music * 1.4, T, 0.15);
  if (near) { boomFx.pan?.pan.setTargetAtTime(((dx * Math.cos(me.yaw) - dz * Math.sin(me.yaw)) / (d + 0.5)) * 0.8, T, 0.1); music.duck(true, 1 - k * 0.92); }
  else music.duck(false);
  boomFx.near = near;
  if (!near) return;
  if (boom.t < T) boom.t = T + 0.05;
  while (boom.t < T + 0.25) { // plánuje štvrť sekundy dopredu po osminách
    const S = BOOM_SONGS[(boom.step >> 7) % BOOM_SONGS.length], e = 30 / S.bpm, s = boom.step & 7, [root, t3] = S.ch[(boom.step >> 3) & 3], t = boom.t, m = S.mel[boom.step & 15];
    const note = (type, f, len, vol, f2) => { const o = AC.createOscillator(), g = AC.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); o.connect(g).connect(boomFx.in); o.start(t); o.stop(t + len); };
    const hz = (n) => 440 * 2 ** ((n - 69) / 12);
    note('triangle', hz(root - 12 + (s & 1) * 12), e * 0.9, 0.5); // basa skáče o oktávu
    if (s & 1) for (const q of [0, t3, 7]) note('sawtooth', hz(root + 12 + q), e * 0.6, 0.06); // akord na ľahkú dobu
    else note('sine', 600, 0.12, 0.7, 120); // kopák
    if (m >= 0) note('square', hz(root + 12 + [0, t3, 7, 12, 12 + t3, 19][m]), e * 1.5, 0.1);
    boom.t += e; boom.step++;
  }
}
function turnGirls(zs, duo) { // Kuzmice (MAP.turn): ženy zmiznú a hostiteľ na ich mieste oživí silných zombíkov; hosť (bez zs) len schová postavy
  const g = npcs.filter((q) => q.girl), free = (zs || []).filter((e) => !e.alive);
  npcs = npcs.filter((q) => !q.girl);
  g.forEach((q, i) => { q.m.removeFromParent(); if (free[i]) raise(free[i], [1, 6, 1, 2, 1, 6][i % 6], q.x, q.z, 12, duo); });
  pop('⚠ ŽENY SA PREMENILI NA ZOMBIE', 'red'); sfx('sting');
}
function dress(e) {
  const f = lookFile(e);
  if (f) loadLook(f).then((look) => {
    if (!look || ents.get(e.id) !== e) return;
    scene.remove(e.view.g);
    e.view = makeSoldier(e.color, false, look);
    e.view.g.add(e.tag);
    scene.add(e.view.g);
  });
}
function makeTag(name) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false }));
  s.scale.set(1.6, 0.4, 1);
  s.position.y = 2.15;
  s.userData = { c, t, name, col: '' };
  return s;
}
function paintTag(s, col) {
  if (s.userData.col === col) return;
  s.userData.col = col;
  const g = s.userData.c.getContext('2d');
  g.clearRect(0, 0, 256, 64);
  g.font = 'bold 34px system-ui, sans-serif'; g.textAlign = 'center'; g.lineWidth = 6;
  g.strokeStyle = 'rgba(0,0,0,.75)'; g.strokeText(s.userData.name, 128, 44);
  g.fillStyle = col; g.fillText(s.userData.name, 128, 44);
  s.userData.t.needsUpdate = true;
}

function addEnt(d) {
  const e = Object.assign({ x: 0, y: 0, z: 0, vy: 0, kx: 0, kz: 0, yaw: 0, pitch: 0, onGround: true, hp: 100, alive: false, wasAlive: false, weapon: 'ak47', ammo: 30, reloadEnd: 0, nextShot: 0,
    kills: 0, deaths: 0, streak: 0, lastHurt: -99, spawnProt: 0, respawnAt: 0, lastShot: -99, flashT: -9, moving: false, walk: 0, deadAt: -99, inVeh: null,
    tx: 0, ty: 0, tz: 0, tyaw: 0, tpitch: 0, fresh: true, burst: 0 }, d);
  e.name = String(e.name).slice(0, 14);
  e.view = makeSoldier(e.color, e.isZombie);
  e.tag = makeTag(e.name);
  e.view.g.add(e.tag);
  scene.add(e.view.g);
  ents.set(e.id, e);
  dress(e);
  return e;
}
function removeEnt(id) {
  const e = ents.get(id);
  if (!e) return;
  scene.remove(e.view.g);
  e.view.g.traverse((o) => o.geometry?.dispose());
  ents.delete(id);
}
function clearEnts() { for (const id of [...ents.keys()]) removeEnt(id); me = null; }
const desc = (e) => ({ id: e.id, name: e.name, team: e.team, color: e.color, isBot: !!e.isBot, isZombie: !!e.isZombie, npc: !!e.npc, kills: e.kills, deaths: e.deaths, weapon: e.weapon });

function spawn(e) {
  const half = MAP.spawns.filter((s) => (e.team === 'A' ? s[1] < 0 : s[1] >= 0)); // tímy bez vlastných spawnov: každý tím na svojej polovici mapy
  const list = match.mode === 'zombie' ? MAP.playerSpawns : match.mode === 'tdm' ? MAP.teamSpawns?.[e.team] || (half.length ? half : MAP.spawns) : MAP.spawns; // proti horde sa oživuješ v základni
  let best = list[0], bd = -1;
  for (const s of list) {
    let d = 1e9;
    for (const o of ents.values()) if (o !== e && o.alive && o.team !== e.team) d = Math.min(d, Math.hypot(o.x - s[0], o.z - s[1]));
    d += Math.random() * 8;
    if (d > bd) { bd = d; best = s; }
  }
  Object.assign(e, { x: best[0] + rnd(-1, 1), y: 0.05, z: best[1] + rnd(-1, 1), vy: 0, chute: false, ride: null, hp: 100, alive: true, spawnProt: now + 1.5, pitch: 0, reloadEnd: 0, inVeh: null, crouch: false,
    ammo: W[e.weapon].mag, primary: e.weapon, slot: 0, ammoBy: {}, nades: (NADE[e.gk] || NADE.frag).k, rockets: (LNCH[e.lk] || LNCH.rpg).rk, kx: 0, kz: 0, nextShot: 0, lastHurt: -99, path: null, vis: false, target: null, goal: null, burst: 0 });
  e.yaw = Math.atan2(e.x, e.z); // tvárou do stredu mapy
  const av = e.isBot && airFor(e);
  if (av) { e.x = av.x; e.y = av.y; e.z = av.z; e.airOk = null; tryEnter(av, e.id); } // pilot sa oživí v kabíne
}

// ---------- vozidlá ----------
const taper = (geo, kz, kx = 1) => { // zúži hornú polovicu kvádra (kabína, korba, veža)
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setXYZ(i, p.getX(i) * kx, p.getY(i), p.getZ(i) * kz);
  geo.computeVertexNormals();
  return geo;
};
const sweep = (geo, k) => { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + Math.abs(p.getX(i)) * k); return geo; }; // šípové krídlo
// farby sú vo vrcholoch a časti sa zlúčia: vozidlo = 1 vykreslenie na pohyblivú časť
const bloodMat = new THREE.MeshLambertMaterial({ color: 0x7a0c0c });
function vehModel(type, col) {
  const g = new THREE.Group();
  g.rotation.order = 'YXZ';
  const V = { g }, bins = new Map(), dk = shade(col, 0.62), DARK = 0x1c1e21, GLASS = 0x7fa6c0, METAL = 0x5a5f65;
  const put = (p, hex, geo, x = 0, y = 0, z = 0) => (bins.get(p) || bins.set(p, []).get(p)).push(colGeo(geo.translate(x, y, z), hex));
  const box = (p, hex, w, h, d, x, y, z) => put(p, hex, new THREE.BoxGeometry(w, h, d), x, y, z);
  const cyl = (p, hex, r, l, ax, x, y, z, r2 = r) => { const c = new THREE.CylinderGeometry(r2, r, l, 8); if (ax === 'x') c.rotateZ(Math.PI / 2); else if (ax === 'z') c.rotateX(-Math.PI / 2); put(p, hex, c, x, y, z); }; // 'z': horný koniec (r2) mieri dopredu
  const sub = (x, y, z, parent = g) => { const o = new THREE.Group(); o.position.set(x, y, z); parent.add(o); return o; };
  if (type === 'car') {
    box(g, col, 1.9, 0.5, 4.2, 0, 0.62, 0); box(g, DARK, 1.92, 0.14, 4.0, 0, 0.36, 0);
    put(g, GLASS, taper(new THREE.BoxGeometry(1.7, 0.52, 2.9), 0.6, 0.88), 0, 1.13, 0.2); box(g, col, 1.5, 0.06, 1.76, 0, 1.41, 0.2);
    box(g, col, 1.72, 0.5, 0.1, 0, 1.12, 0.15); // stĺpik medzi dverami
    for (const s of [-1, 1]) {
      box(g, DARK, 1.94, 0.2, 0.14, 0, 0.5, s * 2.12);
      box(g, 0xfff6c0, 0.42, 0.14, 0.06, s * 0.62, 0.74, -2.11); box(g, 0xc0202a, 0.42, 0.12, 0.06, s * 0.62, 0.76, 2.11);
      box(g, col, 0.14, 0.09, 0.12, s * 1.0, 0.93, -0.75); box(g, DARK, 0.03, 0.03, 0.14, s * 0.96, 0.78, 0.0); // zrkadlo, kľučka
    }
    box(g, DARK, 0.7, 0.14, 0.05, 0, 0.72, -2.11); box(g, 0xe8e8e0, 0.42, 0.11, 0.05, 0, 0.6, 2.2);
    const wg = mergeGeometries([colGeo(new THREE.CylinderGeometry(0.38, 0.38, 0.3, 12), DARK), colGeo(new THREE.CylinderGeometry(0.17, 0.17, 0.32, 8), 0xb8bcc2), colGeo(new THREE.BoxGeometry(0.56, 0.31, 0.08), 0x8a8f96), colGeo(new THREE.BoxGeometry(0.08, 0.31, 0.56), 0x8a8f96)]);
    // krv po zrazení: tri stupne (nárazník a kapota, boky, strecha a sklo), zapína animVehicles
    V.blood = [
      [[0.5, 0.25, 0.03, -0.4, 0.66, -2.125], [0.35, 0.18, 0.03, 0.5, 0.58, -2.125], [0.6, 0.02, 0.5, 0.2, 0.885, -1.6]],
      [[0.4, 0.02, 0.7, -0.45, 0.885, -1.3], [0.03, 0.3, 0.8, 0.965, 0.6, -1.4], [0.03, 0.22, 0.6, -0.965, 0.66, -1.1], [0.7, 0.2, 0.03, 0.1, 0.72, -2.13]],
      [[0.5, 0.02, 0.6, 0.1, 1.445, 0.1], [0.9, 0.02, 0.9, 0, 0.89, -1.5], [0.03, 0.35, 1.2, 0.965, 0.62, 0.2], [0.03, 0.3, 1.0, -0.965, 0.6, 0.4], [0.3, 0.02, 0.4, -0.5, 1.445, 0.6]],
    ].map((l) => { const m = new THREE.Mesh(mergeGeometries(l.map(([w, h, d, x, y, z]) => new THREE.BoxGeometry(w, h, d).translate(x, y, z))), bloodMat); m.visible = false; g.add(m); return m; });
    V.wheels = [];
    for (const [x, z] of [[-0.9, -1.35], [0.9, -1.35], [-0.9, 1.35], [0.9, 1.35]]) {
      const w = new THREE.Mesh(wg, vcMat);
      w.rotation.order = 'ZXY'; w.rotation.z = Math.PI / 2; w.position.set(x, 0.38, z); w.castShadow = true; g.add(w); V.wheels.push(w);
    }
  } else if (type === 'tank') {
    put(g, col, taper(new THREE.BoxGeometry(3.2, 0.9, 6.2), 0.86), 0, 1.0, 0);
    for (const s of [-1, 1]) {
      box(g, DARK, 0.75, 0.8, 6.6, s * 1.55, 0.42, 0); box(g, dk, 0.92, 0.08, 6.5, s * 1.55, 0.88, 0);
      for (let z = -2.6; z <= 2.61; z += 1.04) cyl(g, METAL, 0.36, 0.08, 'x', s * 1.95, 0.42, z);
      cyl(g, dk, 0.28, 1.0, 'x', s * 0.75, 1.25, 3.05); // sudy s palivom
    }
    box(g, 0xfff6c0, 0.3, 0.14, 0.06, -1.2, 1.0, -3.1); box(g, 0xfff6c0, 0.3, 0.14, 0.06, 1.2, 1.0, -3.1);
    const t = sub(0, 1.45, 0.3), b = sub(0, 0.45, -1.3, t);
    put(t, col, taper(new THREE.BoxGeometry(2.4, 0.8, 3.0), 0.8, 0.84), 0, 0.4, 0);
    box(t, dk, 1.6, 0.4, 0.5, 0, 0.4, 1.6); cyl(t, METAL, 0.32, 0.1, 'y', 0.5, 0.85, 0.5); box(t, DARK, 0.06, 0.06, 0.7, 0.5, 1.0, 0.15); box(t, DARK, 0.03, 1.6, 0.03, -0.8, 1.6, 1.1); // debna, poklop, guľomet, anténa
    box(b, dk, 0.7, 0.5, 0.5, 0, 0, -0.15); cyl(b, METAL, 0.11, 3.8, 'z', 0, 0, -1.9); cyl(b, dk, 0.15, 0.6, 'z', 0, 0, -2.2); cyl(b, DARK, 0.16, 0.4, 'z', 0, 0, -3.65);
    V.turret = t; V.barrel = b;
  } else if (type === 'heli') {
    put(g, col, taper(new THREE.BoxGeometry(1.8, 1.7, 4.2), 0.8, 0.8), 0, 1.45, 0);
    put(g, GLASS, taper(new THREE.BoxGeometry(1.62, 1.15, 1.6), 0.5, 0.75), 0, 1.5, -2.35);
    box(g, DARK, 0.9, 0.3, 0.9, 0, 0.72, -1.9); box(g, dk, 1.0, 0.4, 2.2, 0, 2.3, 0.3); cyl(g, METAL, 0.08, 0.3, 'y', 0, 2.5, 0);
    box(g, col, 0.5, 0.5, 2.7, 0, 1.8, 3.2); box(g, col, 0.34, 0.34, 2.8, 0, 1.82, 5.7); box(g, col, 0.12, 1.4, 0.9, 0, 2.3, 6.8); box(g, col, 1.8, 0.08, 0.5, 0, 1.85, 6.0);
    box(g, METAL, 2.9, 0.2, 0.5, 0, 1.0, -0.4); // krídelká s raketnicami
    for (const s of [-1, 1]) {
      box(g, DARK, 0.12, 0.12, 4, s * 0.8, 0.12, 0); box(g, DARK, 0.1, 0.6, 0.1, s * 0.8, 0.4, -1); box(g, DARK, 0.1, 0.6, 0.1, s * 0.8, 0.4, 1);
      cyl(g, DARK, 0.2, 1.1, 'z', s * 1.3, 0.85, -0.4); cyl(g, DARK, 0.14, 0.5, 'z', s * 0.38, 2.3, 1.55);
      box(g, GLASS, 0.04, 0.5, 0.9, s * 0.82, 1.75, -0.6); // bočné okno
    }
    const r = sub(0, 2.6, 0), tr = sub(0.3, 2.3, 6.8);
    box(r, DARK, 11, 0.06, 0.35, 0, 0, 0); box(r, DARK, 0.35, 0.06, 11, 0, 0, 0); cyl(r, METAL, 0.22, 0.14, 'y', 0, 0, 0);
    box(tr, DARK, 0.05, 1.8, 0.2, 0, 0, 0); box(tr, DARK, 0.05, 0.2, 1.8, 0, 0, 0);
    V.rotor = r; V.trotor = tr;
  } else if (type === 'mg') { // trojnožka, štít a ťažký guľomet
    box(g, DARK, 0.9, 0.08, 0.9, 0, 0.04, 0); box(g, METAL, 0.1, 0.9, 0.1, 0, 0.5, 0);
    const t = sub(0, 1.0, 0), b = sub(0, 0, 0, t);
    box(b, DARK, 0.16, 0.18, 0.7, 0, 0, -0.1); cyl(b, METAL, 0.03, 1.1, 'z', 0, 0.02, -0.95); cyl(b, DARK, 0.045, 0.12, 'z', 0, 0.02, -1.5);
    box(b, col, 0.36, 0.6, 0.04, -0.27, 0.1, -0.5); box(b, col, 0.36, 0.6, 0.04, 0.27, 0.1, -0.5); box(b, col, 0.9, 0.22, 0.04, 0, 0.29, -0.5); // štít s priezorom
    box(b, 0x4a5236, 0.22, 0.2, 0.3, -0.2, -0.05, 0); box(b, DARK, 0.3, 0.04, 0.04, 0, -0.02, 0.3);
    V.turret = t; V.barrel = b;
  } else if (type === 'plane' || type === 'bomber') { // vrtuľové lietadlo a veľký štvormotorový bombardér
    const B = type === 'bomber', s = B ? 2 : 1, prop = (x, y, z) => { const p = sub(x, y, z); box(p, DARK, 0.18 * s, 2.6 * s, 0.08, 0, 0, 0); box(p, DARK, 2.6 * s, 0.18 * s, 0.08, 0, 0, 0); (V.props ||= []).push(p); };
    box(g, col, 1.1 * s, 1.1 * s, 7.6 * s, 0, 1.3 * s, 0.3 * s); cyl(g, col, 0.55 * s, 1.6 * s, 'z', 0, 1.3 * s, -4.2 * s, 0.35 * s); // trup a nos
    put(g, GLASS, taper(new THREE.BoxGeometry(0.8 * s, 0.6 * s, 1.8 * s), 0.6, 0.8), 0, 1.95 * s, (B ? -3 : -0.8) * s); // kabína
    box(g, col, (B ? 13 : 11.5) * s, 0.16 * s, 1.9 * s, 0, 1.2 * s, -0.6 * s); // krídla
    box(g, col, 4 * s, 0.12 * s, 1.1 * s, 0, 1.45 * s, 3.9 * s); box(g, col, 0.12 * s, 1.7 * s, 1.3 * s, 0, 2.2 * s, 4 * s); // chvost
    if (B) {
      for (const x of [-3.2, -6.4, 3.2, 6.4]) { cyl(g, dk, 0.55, 2.4, 'z', x, 2.3, -1.6); prop(x, 2.3, -2.95); } // 4 motory na krídlach
      box(g, DARK, 1.2, 0.2, 5, 0, 0.55, 0.4); box(g, GLASS, 1.4, 1.2, 1.1, 0, 2.6, -8.9); // šachta na bomby, presklený nos
      V.gear = sub(0, 1.7, 0); // podvozok sa vo vzduchu zatiahne do trupu (animVehicles)
      for (const sd of [-1, 1]) { box(V.gear, dk, 0.2, 1.2, 0.3, sd * 1.2, -0.6, -1); cyl(V.gear, DARK, 0.42, 0.5, 'x', sd * 1.2, -1.2, -1); }
    } else {
      prop(0, 1.3, -5.05); // vrtuľa
      V.gear = sub(0, 0.9, 0);
      for (const sd of [-1, 1]) { box(V.gear, dk, 0.08, 0.7, 0.08, sd * 0.9, -0.35, -1); cyl(V.gear, DARK, 0.22, 0.16, 'x', sd * 0.9, -0.68, -1); }
      for (const sd of [-1, 1]) cyl(g, 0xdcdcdc, 0.08, 1.2, 'z', sd * 2.6, 1.0, -0.9, 0.02); // rakety pod krídlami
    }
  } else { // stíhačka
    box(g, col, 1.2, 1.1, 8, 0, 1.3, 0.6); cyl(g, col, 0.62, 3.6, 'z', 0, 1.3, -5.2, 0.08);
    put(g, GLASS, taper(new THREE.BoxGeometry(0.76, 0.55, 2.4), 0.55, 0.7), 0, 2.05, -2.5);
    put(g, col, sweep(new THREE.BoxGeometry(10, 0.12, 2.8), 0.5), 0, 1.15, 0.2); put(g, col, sweep(new THREE.BoxGeometry(4.6, 0.1, 1.4), 0.45), 0, 1.4, 3.9);
    for (const s of [-1, 1]) {
      box(g, dk, 0.45, 0.7, 2.4, s * 0.8, 1.2, -1.2); box(g, col, 0.1, 1.9, 1.6, s * 0.5, 2.3, 4.2);
      cyl(g, 0xdcdcdc, 0.09, 1.7, 'z', s * 3, 0.98, 1.9, 0.02); cyl(g, 0xdcdcdc, 0.09, 1.7, 'z', s * 4.4, 0.98, 2.6, 0.02); // rakety
    }
    cyl(g, DARK, 0.45, 0.8, 'z', 0, 1.3, 4.9);
    V.gear = sub(0, 0.75, 0);
    for (const [x, z] of [[0, -3.4], [-1.1, 1.2], [1.1, 1.2]]) { box(V.gear, METAL, 0.1, 0.55, 0.1, x, -0.28, z); cyl(V.gear, DARK, 0.2, 0.15, 'x', x, -0.55, z); }
    V.glow = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 0.3), new THREE.MeshBasicMaterial({ color: 0xff8a3a }));
    V.glow.position.set(0, 1.3, 5.45); g.add(V.glow);
  }
  for (const [p, geos] of bins) { const m = new THREE.Mesh(mergeGeometries(geos), vcMat); m.castShadow = true; p.add(m); geos.forEach((q) => q.dispose()); }
  return V;
}
function resetVeh(v) {
  const d = v.home;
  // trochu nad zemou a nechať dopadnúť (chodník, pista) – zapustené do boxu by ho pri vzlete stlačilo pod mapu
  Object.assign(v, { x: d.x, y: (d.y || 0) + 0.3, z: d.z, vx: 0, vy: 0, vz: 0, yaw: d.yaw, pitch: 0, roll: 0, tur: d.yaw, tup: 0, speed: 0, slip: 0, blood: 0, hp: VT[v.type].hp, alive: true, driver: null,
    next: 0, next2: 0, onGround: false, respawnAt: 0, rot: 0, fresh: true, lastHit: null, lastHitT: -99, nx: d.x, ny: 0, nz: d.z, nyaw: d.yaw, npitch: 0, nroll: 0, ntur: d.yaw, ntup: 0,
    falling: false, fall: null, killer: null, flares: 6, flareT: 0, airT: 0, wet: 0 });
}
function makeVehicles() {
  clearVehicles();
  MAP.vehicles.forEach((d, i) => {
    const col = d.type === 'car' ? d.col ?? CAR_COL[i % CAR_COL.length] : d.type === 'jet' ? 0x8a9099 : d.type === 'plane' ? 0x7d8f5a : d.type === 'bomber' ? 0x667080 : MAP.id === 'zakladna' ? 0xb59a6a : 0x5a6b3c;
    const v = { id: 'v' + i, type: d.type, home: d, r: VEH_R[d.type], h: VT[d.type].h, step: VT[d.type].step, view: vehModel(d.type, col) };
    resetVeh(v);
    scene.add(v.view.g);
    vehicles.set(v.id, v);
  });
}
function clearVehicles() { for (const v of vehicles.values()) { scene.remove(v.view.g); v.view.g.traverse((o) => o.geometry?.dispose()); } vehicles.clear(); }
function vehBox(v) {
  const [w, h, l] = VDIM[v.type], c = Math.abs(Math.cos(v.yaw)), s = Math.abs(Math.sin(v.yaw)), hx = c * w + s * l, hz = s * w + c * l;
  return { min: [v.x - hx, v.y, v.z - hz], max: [v.x + hx, v.y + h, v.z + hz] };
}
// zničené vozidlo ostáva ako zhorený vrak (kryt), kým sa neobnoví; zostrelené lietadlo najprv horiace padá (falling), vrakom je až po dopade
const isWreck = (v) => !v.alive && !v.falling;
const wreckMat = new THREE.MeshLambertMaterial({ vertexColors: true, color: 0x33302c });
// prekážky pre vozidlo: mapa, vozidlá a vraky okolo; lietadlá vo vzduchu nie (tie rieši airCollide)
const colFor = (v) => withExtra(BOXES, [...vehicles.values()].filter((o) => o !== v && (o.alive || isWreck(o)) && !(AIR.has(o.type) && o.y > 3 && o.alive) && Math.abs(o.x - v.x) < 25 && Math.abs(o.z - v.z) < 25 && Math.abs(o.y - v.y) < 6).map(vehBox));

// nastupovanie riadi hostiteľ, aby si do jedného auta nesadli dvaja naraz
function setDriver(v, id) { onDriver(v, id); send({ t: 'veh', v: v.id, d: id }); }
function onDriver(v, id) {
  const old = v.driver && ents.get(v.driver);
  if (old && old.inVeh === v.id) old.inVeh = null;
  v.driver = id || null;
  if (id) v.lastDriver = id;
  const e = id && ents.get(id);
  if (e) e.inVeh = v.id;
  if (e && e === me) { me.yaw = v.yaw; me.pitch = -0.12; adsT = 0; sfx('ready', 0.5); }
  if ((e && e === me) || old === me) setControls();
}
// spolujazdci: auto aj tank majú vodiča + 3 miesta (auto vnútri, na tanku na veži a korme); spolujazdec strieľa zo svojej zbrane
const SEATS = { car: [[0.55, 0.85, 0.2], [-0.55, 0.85, -0.7], [0.55, 0.85, -0.7]], tank: [[0.9, 0, 0.6], [-0.9, 0, 0.6], [0, 0, -1.8]] }; // [vpravo, hore, dopredu] od stredu; tank: hore = výška korby
const riders = (v) => [...ents.values()].filter((e) => e.ride === v.id && e.alive).sort((a, b) => (a.id < b.id ? -1 : 1));
const seatFree = (v) => !!SEATS[v.type] && riders(v).length < 3;
function seatPos(v, e) {
  const i = Math.max(0, riders(v).findIndex((r) => r === e)), s = SEATS[v.type][Math.min(i, 2)], c = Math.cos(v.yaw), sn = Math.sin(v.yaw);
  return [v.x + c * s[0] - sn * s[2], v.y + (v.type === 'tank' ? v.h + 0.15 : s[1] - 0.8), v.z - sn * s[0] - c * s[2]];
}
function onRide(v, id, on) {
  const e = ents.get(id);
  if (!e || !v) return;
  e.ride = on ? v.id : null;
  if (e === me) { if (on) { me.yaw = v.yaw; adsT = 0; sfx('ready', 0.5); pop('🪖 SPOLUJAZDEC'); } else { [me.x, me.y, me.z] = exitSpot(v); me.vy = 0; } setControls(); }
}
function setRide(v, id, on) { onRide(v, id, on); send({ t: 'ride', v: v.id, id, on: on ? 1 : 0 }); }
function tryEnter(v, id) {
  const e = ents.get(id);
  if (!v || !v.alive || !e?.alive || e.inVeh || e.ride) return;
  if (!v.driver) setDriver(v, id); else if (seatFree(v)) setRide(v, id, true);
}
function nearVehicle() {
  let best = null, bd = 1e9;
  for (const v of vehicles.values()) {
    if (!v.alive || (v.driver && !seatFree(v))) continue;
    const b = vehBox(v), d = Math.hypot(Math.max(b.min[0] - me.x, 0, me.x - b.max[0]), Math.max(b.min[2] - me.z, 0, me.z - b.max[2])); // od okraja (bombardér má krídla 26 m)
    if (d < 2.5 && Math.abs(v.y - me.y) < 3 && d < bd) { bd = d; best = v; }
  }
  return best;
}
function useVehicle() {
  if (!me?.alive || state !== 'play') return;
  if (me.inVeh) { exitVehicle(); return; }
  if (me.ride) { const rv = vehicles.get(me.ride); if (rv) setRide(rv, me.id, false); else me.ride = null; return; }
  const v = nearVehicle();
  if (!v) { const n = nearNpc(); if (n) talkNpc(n); else repairNear(); return; }
  if (v.home.key && !hasKey) { toast('🔒 Zamknuté. Kľúč je niekde v dome.'); sfx('knife', 0.4); return; }
  if (role === 'guest') send({ t: 'enter', v: v.id }); else tryEnter(v, me.id);
}
function exitSpot(v) { // kde vystúpi hráč aj bot
  const c = Math.cos(v.yaw), s = Math.sin(v.yaw), around = BOXES.concat([vehBox(v)]);
  let spot = [v.x, v.y + v.h + 0.1, v.z]; // vystúp vľavo, vpravo, vzadu, inak na strechu
  for (const off of [v.r + 0.9, v.r + 2.2]) {
    const f = [[-c * off, s * off], [c * off, -s * off], [s * (off + 1.5), c * (off + 1.5)]].find(([dx, dz]) => bodyFree(around, v.x + dx, v.y, v.z + dz));
    if (f) { spot = [v.x + f[0], v.y, v.z + f[1]]; break; }
  }
  const L = MAP.half - 2; // zo stíhačky nad okrajom vyskočíš späť do mapy
  return [clamp(spot[0], -L, L), spot[1], clamp(spot[2], -L, L)];
}
function exitVehicle() {
  const v = myVeh();
  if (!v) return;
  me.inVeh = null;
  [me.x, me.y, me.z] = exitSpot(v);
  me.vy = 0;
  if (AIR.has(v.type) && v.y > 8) { me.chute = true; pop('🪂 PADÁK'); } // z lietadla či vrtuľníka vysoko nad zemou vyskočíš s padákom
  if (role === 'guest') { v.driver = null; send({ t: 'exit', v: v.id, s: vehPack(v) }); setControls(); }
  else setDriver(v, null);
}

function hitVeh(v, dmg, by, w, expl) {
  if (simV(v)) applyVehHit(v, dmg, by, w, expl);
  else send({ t: 'vh', v: v.id, d: Math.round(dmg), by, w, x: expl ? 1 : 0 });
}
function applyVehHit(v, dmg, by, w, expl) {
  if (!v.alive) return;
  v.hp -= dmg * (expl ? 1 : VT[v.type].arm);
  if (by && by !== v.driver && by !== v.lastDriver) { v.lastHit = by; v.lastHitT = now; }
  if (me && v.driver === me.id) {
    hurtFlash = Math.min(1, hurtFlash + 0.35);
    const att = ents.get(by);
    if (att && att !== me) { dmgFrom = [att.x, att.z]; dmgT = 1; }
  }
  if (v.hp <= 0) destroyVeh(v, by, w);
}
function destroyVeh(v, by, w) {
  v.alive = false; v.hp = 0;
  const d = v.driver && ents.get(v.driver);
  const k = by && by !== v.driver ? by : v.lastHit && now - v.lastHitT < 10 ? v.lastHit : by; // havária po zásahu = zabitie pre strelca
  doBoom(v.x, v.y + 1, v.z, 7, 120, k, w, true);
  if (AIR.has(v.type) && v.y > 3) burst([v.x, v.y + 1, v.z], 0x2e2e2e, 14, 13, 0.4, 2.6, 9); // úlomky trupu
  if (d && owns(d)) { d.inVeh = null; d.spawnProt = 0; if (d === me) setControls(); applyHit(d, 999, k, false, w); } // ochrana po oživení nezachráni pred výbuchom vlastného vozidla
  if (role === 'guest') send({ t: 'vd', v: v.id, by: k }); else vehDead(v, k);
}
// lietadlo zničené vo vzduchu padá horiace k zemi (fallVeh) a vybuchne až pri dopade; vozidlo v mori sa potopí
function vehDead(v, by) {
  v.alive = false; v.respawnAt = now + 25;
  if (AIR.has(v.type) && v.y > 3) {
    const d = dirOf(v.yaw, v.pitch), sp = WING.has(v.type) ? v.speed : 0, loc = simV(v); // let hosťa pozná hostiteľ len z rýchlosti a smeru
    v.fall = [d[0] * sp + (loc ? v.vx : 0), d[1] * sp + (loc ? v.vy : 0), d[2] * sp + (loc ? v.vz : 0)].map((c) => c || 0);
    v.falling = true; v.killer = by; v.spin = rnd(1.2, 2.6) * (Math.random() < 0.5 ? -1 : 1);
  } else if (v.y < 3 && !onLand(MAP.id, v.x, v.z)) v.y = -20;
  if (v.driver) setDriver(v, null);
}

// --- jazda ---
let aimPt = [0, 0, -100], vehOnTarget = false;
function driveVeh(v, dt, idle) {
  const f = idle ? 0 : input.fwd, s = idle ? 0 : input.str;
  if (idle && v.onGround && Math.abs(v.speed) < 0.05 && Math.abs(v.vx) + Math.abs(v.vz) < 0.05 && !WING.has(v.type)) return; // stojí, netreba počítať
  if (v.type === 'mg') { v.vy = Math.max(v.vy - 22 * dt, -40); moveBody(v, 0, v.vy * dt, 0, BOXES); if (!idle) aimTurret(v, dt, 5, -0.6, 0.6, 1.2); }
  else if (v.type === 'car' || v.type === 'tank') groundVeh(v, dt, f, s, idle);
  else if (v.type === 'heli') heliVeh(v, dt, f, s, idle);
  else jetVeh(v, dt, f, idle);
  if (v.alive && v.y < -8) destroyVeh(v, v.lastDriver, 'crash');
  if (idle || !v.alive) return;
  if (AIR.has(v.type)) {
    airCollide(v);
    if (!v.alive) return;
    if (WING.has(v.type) ? input.up : incoming(v, 180)) dropFlares(v); // stíhačka: tlačidlo SVETLICE, vrtuľník ich hodí sám
  }
  const T = VT[v.type];
  if (input.fire) vehFire(v, T.w);
  if (input.alt && T.alt) vehFire(v, T.alt);
  me.x = v.x; me.y = v.y + T.seat; me.z = v.z;
}
function groundVeh(v, dt, thr, steer, idle) {
  const tank = v.type === 'tank', max = tank ? 11 : 30, acc = tank ? 6 : 15, sp0 = v.speed, mine = !!me && v.driver === me.id; // !mine = šoféruje bot
  const hb = mine && !tank && !idle && input.up; // ručná brzda (SKOK / medzerník): zadok sa šmykne
  if (hb) v.speed *= Math.max(0, 1 - 1.6 * dt);
  else if (thr) v.speed += thr * acc * dt * (thr * v.speed < 0 ? 2.5 : 1 - 0.6 * Math.abs(v.speed) / max); // čím rýchlejšie, tým pomalšie zrýchľuje
  else v.speed *= Math.max(0, 1 - (idle ? 2 : 0.7) * dt);
  v.speed = clamp(v.speed, -max * 0.4, max);
  // riadenie: v rýchlosti sa volant stáča menej; auto má zotrvačnosť do strany (šmyk), tank nie
  const turn = steer * dt * (tank ? 1 : (hb ? 2.8 : 2.4 - 1.2 * Math.abs(v.speed) / max) * clamp(v.speed / 6, -1, 1));
  v.yaw -= turn;
  v.slip = tank ? 0 : ((v.slip || 0) - (turn / Math.max(dt, 1e-3)) * v.speed * dt * 0.9) * Math.max(0, 1 - (hb ? 1.2 : 5) * dt);
  if (Math.abs(v.slip) > 3 && v.onGround && Math.random() < dt * 30) burst([v.x + Math.sin(v.yaw) * 1.6, v.y + 0.1, v.z + Math.cos(v.yaw) * 1.6], 0xc8c0b0, 1, 0.5, 0.5, 0.7, -0.4, 1.2); // dym spod kolies
  if (mine && !idle && !tank && Math.abs(v.speed) > 3) me.yaw += angDiff(me.yaw, v.yaw) * Math.min(1, dt * 2.2); // kamera sa sama stáča za autom
  v.vy = Math.max(v.vy - 22 * dt, -40);
  const sp = v.speed, sy = Math.sin(v.yaw), cy = Math.cos(v.yaw), sl = v.slip || 0;
  if (moveBody(v, (-sy * sp + cy * sl) * dt, v.vy * dt, (-cy * sp - sy * sl) * dt, colFor(v))) {
    v.slip = 0;
    let smashed = false; // auto prerazí debny a živé ploty, tank aj múriky a stromy
    if (Math.abs(sp) > 8) for (const o of near(BOXES, v.x - 5, v.z - 5, v.x + 5, v.z + 5)) {
      if (!canBreak(o) || (!tank && (o.k === 'low' || o.k === 'trunk')) || o.min[1] > v.y + 1.5) continue;
      if (Math.hypot(Math.max(o.min[0] - v.x, 0, v.x - o.max[0]), Math.max(o.min[2] - v.z, 0, v.z - o.max[2])) < v.r + 1.3) { breakBox(o); smashed = true; }
    }
    if (!smashed && Math.abs(sp) > 14) applyVehHit(v, Math.abs(sp) * 4, v.lastDriver, 'crash', true);
    v.speed = smashed ? sp * 0.7 : -sp * 0.25;
  }
  v.roll = lerp(v.roll, tank ? 0 : clamp(steer * clamp(sp / 30, -1, 1) * 0.08 - sl * 0.012, -0.14, 0.14), Math.min(1, dt * 5));
  v.pitch = lerp(v.pitch, tank ? 0 : clamp((sp - sp0) / Math.max(dt, 1e-3) * 0.004, -0.06, 0.06), Math.min(1, dt * 6)); // pruženie: pri rozjazde si sadne, pri brzdení sa predkloní
  if (idle) return;
  if (tank) aimTurret(v, dt, 1.5, -0.12, 0.4, 2.3);
  if (Math.hypot(sp, sl) > 4) ram(v, tank ? 'tankram' : 'car');
}
// veža/guľomet mieri tam, kam kamera
function aimTurret(v, dt, rate, lo, hi, eyeH) {
  const dx = aimPt[0] - v.x, dz = aimPt[2] - v.z, dy = aimPt[1] - (v.y + eyeH);
  v.tur += clamp(angDiff(v.tur, Math.atan2(-dx, -dz)), -rate * dt, rate * dt);
  v.tup = lerp(v.tup, clamp(Math.atan2(dy, Math.hypot(dx, dz)), lo, hi), Math.min(1, dt * 4 * rate));
}
function ram(v, w) {
  const b = vehBox(v), d = ents.get(v.driver) || me; // šofér: hráč alebo bot
  for (const e of ents.values()) {
    if (!e.alive || e.inVeh || e === d || e.team === d.team || now < (e.rammed || 0)) continue;
    if (e.x > b.min[0] - 0.6 && e.x < b.max[0] + 0.6 && e.z > b.min[2] - 0.6 && e.z < b.max[2] + 0.6 && e.y < b.max[1] + 0.5 && e.y + 1.8 > b.min[1]) {
      e.rammed = now + 0.3;
      e.imp = [-Math.sin(v.yaw) * v.speed * 0.6, 4, -Math.cos(v.yaw) * v.speed * 0.6]; e.impT = now; // zrazený odletí v smere jazdy
      hitEnt(e, 400, d.id, false, w);
      bloodHit(e, [e.x, e.y + 1, e.z], true); burst([e.x, e.y + 1, e.z], 0x8a0a0a, 14, 5, 0.14, 0.8, 12);
      v.blood = Math.min(3, (v.blood || 0) + 1); if (d === me) sfx('knife', 1); // auto ostane od krvi, kým sa neobnoví
      const big = e.isZombie && (e.zk === 2 || e.zk === 4); // obra a bossa nezrazíš: auto zastane ako o stenu, on odletí kúsok
      v.speed *= big ? 0.25 : 0.92;
      if (big) { v.slip = 0; if (d === me) shake = Math.max(shake, 0.6); }
    }
  }
}
function clampAir(v, L) {
  if (Math.abs(v.x) > L) { v.x = Math.sign(v.x) * L; v.vx = 0; }
  if (Math.abs(v.z) > L) { v.z = Math.sign(v.z) * L; v.vz = 0; }
}
// up = stúpanie -1…1, wy = kam sa natočiť (hráč: kamera, bot: cieľ)
function heliVeh(v, dt, f, s, idle, up = (input.up ? 1 : 0) - (input.down ? 1 : 0), wy = me?.yaw) {
  if (idle) {
    v.vx *= 1 - dt; v.vz *= 1 - dt;
    v.vy = v.onGround ? 0 : Math.max(v.vy - 9 * dt, -16); // bez pilota padá a rozbije sa
  } else {
    v.yaw += angDiff(v.yaw, wy) * Math.min(1, dt * 2.5);
    const sy = Math.sin(v.yaw), cy = Math.cos(v.yaw), k = Math.min(1, dt * 1.4);
    v.vx = lerp(v.vx, (-sy * f + cy * s) * 24, k);
    v.vz = lerp(v.vz, (-cy * f - sy * s) * 24, k);
    v.vy = lerp(v.vy, up > 0 ? 10 * up : up * 7, Math.min(1, dt * 3));
    if (v.y > 90 && v.vy > 0) v.vy = 0;
  }
  const fall = -v.vy, hsp = Math.hypot(v.vx, v.vz);
  const blocked = moveBody(v, v.vx * dt, v.vy * dt, v.vz * dt, colFor(v));
  if (v.onGround) { if (fall > 11) applyVehHit(v, fall * 25, v.lastDriver, 'crash', true); v.vx *= 0.9; v.vz *= 0.9; }
  if (blocked && hsp > 10) applyVehHit(v, 150, v.lastDriver, 'crash', true);
  clampAir(v, MAP.half - 3);
  const fw = -(v.vx * Math.sin(v.yaw) + v.vz * Math.cos(v.yaw)), sd = v.vx * Math.cos(v.yaw) - v.vz * Math.sin(v.yaw);
  v.pitch = lerp(v.pitch, -fw * 0.012, Math.min(1, dt * 4));
  v.roll = lerp(v.roll, -sd * 0.02, Math.min(1, dt * 4));
}
function jetVeh(v, dt, thr, idle, wy0 = me?.yaw, wp0 = me?.pitch) { // stíhačka, lietadlo aj bombardér; líšia sa rýchlosťou a obratnosťou (FLY); wy0/wp0 = kam letieť
  const [MX, RT, ST, AC] = FLY[v.type] || FLY.jet;
  v.speed = idle ? v.speed * (1 - 0.4 * dt) : clamp(v.speed + thr * AC * dt, 0, MX);
  let wy = idle ? v.yaw : wy0;
  const wp = idle ? -0.3 : wp0, L = MAP.half - 15;
  if (Math.abs(v.x) > L || Math.abs(v.z) > L) { const back = Math.atan2(v.x, v.z); if (Math.abs(angDiff(v.yaw, back)) > 0.6) wy = back; } // otoč späť nad mapu
  const air = !v.onGround, rate = RT * clamp(v.speed / 30, 0, 1);
  const dyaw = clamp(angDiff(v.yaw, wy), -rate * dt, rate * dt);
  v.yaw += dyaw;
  v.pitch = clamp(v.pitch + clamp(wp - v.pitch, -rate * dt, rate * dt), -1.2, 1.2);
  if (!air) v.pitch = v.speed < ST ? 0 : Math.max(v.pitch, 0); // vzlet až pri rýchlosti
  else if (v.speed < ST) { v.pitch -= 0.7 * dt; v.speed += Math.max(0, -Math.sin(v.pitch)) * 9 * dt; } // pomalá = padá nosom dole
  v.roll = lerp(v.roll, clamp((-dyaw / Math.max(dt, 1e-3)) * 0.6, -1.1, 1.1), Math.min(1, dt * 4));
  const d = dirOf(v.yaw, v.pitch), sink = v.speed < ST ? 9 : 0, vyNow = d[1] * v.speed - sink;
  const blocked = moveBody(v, d[0] * v.speed * dt, vyNow * dt, d[2] * v.speed * dt, colFor(v)); // aj zaparkované vozidlá a vraky na dráhe
  if (v.y > 160) v.y = 160;
  clampAir(v, MAP.half + 90);
  v.airT = air ? (v.airT || 0) + dt : 0; // tvrdé pristátie len po skutočnom lete, nie po drgnutí pri rolovaní
  if ((blocked && v.speed > 12) || (air && v.airT > 0.5 && v.onGround && vyNow < -8 && v.speed > 10)) destroyVeh(v, v.lastDriver, 'crash'); // tvrdý dopad alebo náraz
}

// ---------- vzdušný boj: zrážky, pád zostrelených, svetlice, navádzané rakety, dym a stopy ----------
// častice: dym, biele stopy (kondenzácia, rakety) a plamene; každá skupina = 1 vykreslenie, farba každej častice je v S.c
const airSmoke = ptsPool(900, 4, new THREE.PointsMaterial({ map: glowTex, size: 3.4, vertexColors: true, transparent: true, depthWrite: false }));
const airVapor = ptsPool(1600, 4, new THREE.PointsMaterial({ map: glowTex, size: 1.1, vertexColors: true, transparent: true, depthWrite: false }));
const airFire = ptsPool(500, 3, new THREE.PointsMaterial({ map: glowTex, size: 2.2, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
for (const S of [airSmoke, airVapor, airFire]) { S.p.visible = true; S.c = new Float32Array(S.n * 4); }
function puff(S, x, y, z, vx, vy, vz, life, r, g, b, a = 1) { S.c.set([r, g, b, a], (S.k % S.n) * 4); emit(S, x, y, z, vx, vy, vz, life); }
const rate = (perSec, dt) => { const x = perSec * dt; return Math.floor(x) + (Math.random() < x % 1 ? 1 : 0); }; // koľko častíc na tento snímok
function tickAirFx(dt) {
  const c = (S, i) => S.c.subarray(i * 4, i * 4 + 4);
  stepPts(airSmoke, dt, (i, k) => { const q = c(airSmoke, i); airSmoke.col.setXYZW(i, q[0], q[1], q[2], q[3] * Math.min(1, k * 1.6, (1 - k) * 8)); });
  stepPts(airVapor, dt, (i, k) => { const q = c(airVapor, i); airVapor.col.setXYZW(i, q[0], q[1], q[2], q[3] * k); });
  stepPts(airFire, dt, (i, k) => { const q = c(airFire, i); airFire.col.setXYZ(i, q[0] * k, q[1] * k * k, q[2] * k * k * k); }); // biela → oranžová → zhasne
}
const incoming = (v, r = 1e9) => projs.some((p) => p.tg === v.id && Math.hypot(p.x - v.x, p.y - v.y, p.z - v.z) < r); // sleduje ho navádzaná raketa
// svetlice: salva horiacich svetlíc; každá raketa, ktorá lietadlo práve sleduje, sa odkloní za nimi (u oboch hráčov rovnako)
function dropFlares(v, net = true) {
  if (net) { if (now < (v.flareT || 0) || !(v.flares > 0)) return; v.flares--; send({ t: 'fl', v: v.id }); }
  v.flareT = now + 4;
  const d = dirOf(v.yaw, 0), s = [Math.cos(v.yaw), 0, -Math.sin(v.yaw)], sp = WING.has(v.type) ? v.speed * 0.45 : 0;
  for (let i = 0; i < 10; i++) { const k = (i - 4.5) / 4.5; puff(airFire, v.x, v.y + 0.6, v.z, d[0] * sp + s[0] * k * 16, rnd(-5, 3), d[2] * sp + s[2] * k * 16, 2.4, 1, 0.95, 0.7); }
  for (const p of projs) { // raketa do 350 m odbočí za svetlicami 18 m nabok od svojej dráhy a minie (ďalekú svetlice neoklamú, dohoria skôr)
    if (p.tg !== v.id || Math.hypot(p.x - v.x, p.y - v.y, p.z - v.z) > 350) continue;
    const ax = v.x - p.x, az = v.z - p.z, al = Math.hypot(ax, az) || 1;
    p.tg = null; p.fl = { x: v.x + (az / al) * 18, y: v.y - 6, z: v.z - (ax / al) * 18, vx: d[0] * sp, vy: -4, vz: d[2] * sp, t0: now };
  }
  sfx('flare', distVol(v.x, v.z, 0.8, 220));
}
// cieľ pre navádzanú raketu: vozidlo nepriateľa s posádkou najbližšie k smeru mierenia (do 0,3 rad, 30 – 700 m)
function lockTarget(v, sh, dir, kind) { // kind: 'air' len lietadlá, 'ground' len pozemné
  let best = null, bd = 0.3;
  for (const o of vehicles.values()) {
    const dr = o !== v && o.alive && o.driver && ents.get(o.driver);
    if (!dr || (dr.team === sh.team && !match.ff)) continue;
    if (kind && AIR.has(o.type) !== (kind === 'air')) continue;
    const dx = o.x - v.x, dy = o.y + 1 - v.y, dz = o.z - v.z, dl = Math.hypot(dx, dy, dz);
    if (dl < 30 || dl > 700) continue;
    const a = Math.acos(clamp((dx * dir[0] + dy * dir[1] + dz * dir[2]) / dl, -1, 1));
    if (a < bd) { bd = a; best = o; }
  }
  return best;
}
// navádzaná raketa zatáča k cieľu (oklamaná k svetliciam), do 5 m vybuchne; vráti true, keď vybuchla
function steerProj(p, dt) {
  const T = p.tg && vehicles.get(p.tg), f = p.fl, ft = f ? now - f.t0 : 0;
  if (p.tg && !T?.alive) { p.tg = null; return false; }
  if (f && ft > 3) { p.fl = null; return false; } // svetlice dohoreli, raketa letí rovno
  const tx = T ? T.x : f.x + f.vx * ft, ty = T ? T.y + VT[T.type].h * 0.5 : f.y + f.vy * ft, tz = T ? T.z : f.z + f.vz * ft;
  const dx = tx - p.x, dy = ty - p.y, dz = tz - p.z, dl = Math.hypot(dx, dy, dz) || 1;
  if (dl < 5) {
    if (p.local) { if (T) hitVeh(T, p.dmg * 1.5, p.by, p.k, true); doBoom(p.x, p.y, p.z, p.r, p.dmg, p.by, p.k, true); }
    return true;
  }
  const sp = Math.hypot(p.vx, p.vy, p.vz), k = Math.min(1, 3 * dt);
  p.vx += ((dx / dl) * sp - p.vx) * k; p.vy += ((dy / dl) * sp - p.vy) * k; p.vz += ((dz / dl) * sp - p.vz) * k;
  const nl = Math.hypot(p.vx, p.vy, p.vz) || 1;
  p.vx *= sp / nl; p.vy *= sp / nl; p.vz *= sp / nl;
  return false;
}
// zrážka vo vzduchu: rozbijú sa obe lietadlá (každé ničí ten, kto ho počíta)
function airCollide(v) {
  if (v.y < 2) return;
  for (const o of vehicles.values()) {
    if (o === v || !o.alive || !AIR.has(o.type) || o.y < 2) continue;
    if (Math.hypot(o.x - v.x, o.y - v.y, o.z - v.z) < (AIRR[v.type] + AIRR[o.type]) * 0.7) {
      hitVeh(o, 9999, v.driver || v.lastDriver, 'crash', true);
      destroyVeh(v, o.driver || o.lastDriver, 'crash');
      return;
    }
  }
}
// vozidlo v mori sa po 2 s potopí; lietadlo, ktoré dosadne na hladinu v rýchlosti, sa rozbije hneď
function sinkCheck(v, dt) {
  if (!v.alive || v.type === 'mg' || !v.onGround || onLand(MAP.id, v.x, v.z)) { v.wet = 0; return; }
  if (WING.has(v.type) && v.speed > 8) destroyVeh(v, v.lastDriver, 'crash');
  else if ((v.wet = (v.wet || 0) + dt) > 2) destroyVeh(v, v.lastDriver, 'crash');
}
function splash(x, z, s = 1) { // dopad do mora: stĺp vody a pena
  burst([x, 0.2, z], 0xeaf6ff, 16, 7 * s, 0.6 * s, 1.2, 9, 1.2 * s);
  for (let n = 0; n < 34; n++) { const a = Math.random() * 6.28; puff(airSmoke, x + Math.cos(a) * 2 * s, 0.5, z + Math.sin(a) * 2 * s, Math.cos(a) * 5 * s, rnd(3, 13) * s, Math.sin(a) * 5 * s, rnd(0.8, 1.6), 0.88, 0.94, 1, 0.85); }
  const d = me ? Math.hypot(me.x - x, me.z - z) : 50;
  sfx('splash', clamp(1.1 - d / 160, 0.1, 1));
}
// zostrelené lietadlo padá, točí sa a horí; pri dopade na zem veľký výbuch (zabíja aj pod sebou), v mori špliechanec a potopí sa
function fallVeh(v, dt) {
  const f = v.fall;
  f[1] = Math.max(f[1] - 9.8 * dt, -50); f[0] *= 1 - 0.25 * dt; f[2] *= 1 - 0.25 * dt;
  v.roll += v.spin * dt; v.pitch = Math.max(-1.1, v.pitch - 0.45 * dt);
  if (v.type === 'heli') v.yaw += v.spin * 1.8 * dt; // bez chvostovej vrtule sa točí dookola
  const hit = moveBody(v, f[0] * dt, f[1] * dt, f[2] * dt, BOXES);
  clampAir(v, MAP.half + 90);
  if (!hit && !v.onGround && v.y > -2) return;
  v.fall = null; v.falling = false; v.pitch = rnd(-0.15, 0.15); v.roll = rnd(-0.3, 0.3);
  const wet = v.y < 1 && !onLand(MAP.id, v.x, v.z);
  doBoom(v.x, v.y + 1, v.z, wet ? 6 : 11, wet ? 60 : 200, v.killer, 'crash', true);
  if (wet) v.y = -20;
}
// efekty lietadla: dym a oheň podľa poškodenia, biele stopy v ostrej zákrute a vo výške, víchor pod vrtuľníkom
function airFx(v, dt) {
  const T = VT[v.type], hk = v.alive ? v.hp / T.hp : 0, d = dirOf(v.yaw, v.pitch), back = VDIM[v.type][2] * 0.8;
  const ex = v.x - d[0] * back, ey = v.y + T.h * 0.55 - d[1] * back, ez = v.z - d[2] * back; // za motorom
  if (hk < 0.6) for (let n = rate((0.6 - hk) * 70 + (v.alive ? 0 : 50), dt); n > 0; n--) { const g = hk < 0.3 ? 0.1 : 0.42; puff(airSmoke, ex + rnd(-0.6, 0.6), ey, ez + rnd(-0.6, 0.6), rnd(-0.6, 0.6), rnd(0.5, 1.6), rnd(-0.6, 0.6), rnd(2.5, 4.2), g, g * 0.97, g * 0.93, 0.8); }
  if (hk < 0.3) for (let n = rate(v.alive ? 30 : 75, dt); n > 0; n--) puff(airFire, ex + rnd(-0.7, 0.7), ey + rnd(-0.4, 0.4), ez + rnd(-0.7, 0.7), rnd(-1, 1), rnd(0, 2), rnd(-1, 1), rnd(0.25, 0.55), 1, 0.55, 0.12);
  if (!v.alive) return;
  if (WING.has(v.type) && v.speed > 40) {
    const hard = Math.abs(v.roll) > 0.55, high = v.y > 100, s = [Math.cos(v.yaw), 0, -Math.sin(v.yaw)];
    if (hard) { // kondenzácia na koncoch krídel v ostrej zákrute
      const wx = VDIM[v.type][0] * (v.type === 'bomber' ? 1.8 : 1.4) * Math.cos(v.roll), wyk = VDIM[v.type][0] * 1.4 * Math.sin(v.roll);
      for (let n = rate(45, dt); n > 0; n--) for (const sd of [-1, 1]) puff(airVapor, v.x + s[0] * wx * sd, v.y + T.h * 0.5 + wyk * sd, v.z + s[2] * wx * sd, 0, 0, 0, 0.8, 1, 1, 1, 0.6);
    }
    if (high) for (let n = rate(30, dt); n > 0; n--) for (const sd of [-1, 1]) puff(airVapor, ex + s[0] * 0.7 * sd, ey, ez + s[2] * 0.7 * sd, 0, 0, 0, 3, 1, 1, 1, 0.45); // kondenzačné stopy vo výške
  }
  if (v.type === 'heli' && v.driver && v.y < 14) { // víchor pod rotorom: prach, nad morom spŕška
    const wet = !onLand(MAP.id, v.x, v.z);
    for (let n = rate(34 * (1 - v.y / 14), dt); n > 0; n--) { const a = Math.random() * 6.28; puff(airSmoke, v.x + Math.cos(a) * 3, 0.3, v.z + Math.sin(a) * 3, Math.cos(a) * 9, rnd(0.3, 1.4), Math.sin(a) * 9, rnd(0.7, 1.3), wet ? 0.86 : 0.7, wet ? 0.92 : 0.62, wet ? 0.98 : 0.5, 0.4); }
  }
}

// ---------- boti pilotujú (len na veľkej mape) ----------
// časť botov sa oživí rovno v kabíne voľného lietadla alebo vrtuľníka na svojej strane (najviac 40 % botov tímu)
function airFor(b) {
  if (MAP.half < 300 || match.mode === 'zombie' || b.npc) return null;
  const pool = [...ents.values()].filter((o) => o.isBot && !o.npc && (match.mode !== 'tdm' || o.team === b.team));
  if (pool.filter((o) => AIR.has(vehicles.get(o.inVeh)?.type)).length >= Math.max(1, Math.round(pool.length * 0.15))) return null; // Karibik: menej pilotov botov, lietadlá hráča neprestrelia hneď po zrodení
  const free = [...vehicles.values()].filter((v) => AIR.has(v.type) && v.alive && !v.driver && v.y < 3 && (match.mode === 'tdm' ? (v.z < 0) === (b.team === 'A') : Math.hypot(v.x - b.x, v.z - b.z) < 320));
  const wgt = { jet: 3, heli: 3, plane: 1.5, bomber: 1.2 };
  let r = Math.random() * free.reduce((a, v) => a + wgt[v.type], 0);
  return free.find((v) => (r -= wgt[v.type]) < 0) || free[0] || null;
}
// cieľ pilota: lietadlá vo vzduchu (stíhačka ich preferuje), vozidlá s posádkou a vojaci; bombardér len ciele na zemi
function airTarget(b, v) {
  let best = null, bd = 1e9;
  const bomber = v.type === 'bomber';
  for (const o of vehicles.values()) {
    const dr = o !== v && o.alive && o.driver && ents.get(o.driver);
    if (!dr || dr.team === b.team || (bomber && o.y > 5)) continue;
    const d = Math.hypot(o.x - v.x, o.y - v.y, o.z - v.z) * (AIR.has(o.type) && o.y > 5 ? (v.type === 'heli' ? 1.5 : 0.4) : 1);
    if (d < bd) { bd = d; best = { veh: o }; }
  }
  for (const e of ents.values()) {
    if (!e.alive || e.inVeh || e.isZombie || e.team === b.team) continue;
    const d = Math.hypot(e.x - v.x, e.z - v.z) * (v.type === 'heli' || bomber ? 1 : 1.6);
    if (d < bd) { bd = d; best = e; }
  }
  return best;
}
const aimNoise = (P, dist, D) => P.map((c) => c + rnd(-1, 1) * dist * D.err * 0.8); // bot netrafí presne
// bot pilot: rozbeh po dráhe a stúpanie; stíhačka a lietadlo naháňajú lietadlá, na zem útočia strmhlav a včas vyberú;
// bombardér zhodí salvu bômb s predstihom podľa rýchlosti; vrtuľník visí vo výške, strieľa a uhýba do strán
function botFly(b, v, dt) {
  const T = VT[v.type], D = DIFF[match.diff] || DIFF[1];
  if (now > (b.fT || 0)) { b.fT = now + 0.5; b.ft = airTarget(b, v); }
  const t = b.ft, tv = t?.veh, live = tv ? tv.alive && tv.driver : t?.alive && !t.inVeh;
  const P = live ? (tv ? [tv.x, tv.y + VT[tv.type].h * 0.5, tv.z] : [t.x, t.y + 1, t.z]) : null;
  const dx = P ? P[0] - v.x : 0, dy = P ? P[1] - v.y : 0, dz = P ? P[2] - v.z : 0, hd = Math.hypot(dx, dz), dist = Math.hypot(hd, dy) || 1;
  const toYaw = Math.atan2(-dx, -dz), fwd = dirOf(v.yaw, v.pitch), err = P ? Math.acos(clamp((dx * fwd[0] + dy * fwd[1] + dz * fwd[2]) / dist, -1, 1)) : 9;
  if (incoming(v, 300)) { // svetlice: vrtuľník automaticky (raketa do 180 m), pilot reaguje so zdržaním a nie vždy
    if (v.type === 'heli') { if (incoming(v, 180)) dropFlares(v); }
    else { b.flareAt ??= Math.random() < 0.6 ? now + rnd(0.4, 1.4) : Infinity; if (now >= b.flareAt) { dropFlares(v); b.flareAt = Infinity; } }
  } else b.flareAt = null;
  if (!v.onGround) b.airOk = now;
  if (now - (b.airOk ??= now) > 20) { [b.x, b.y, b.z] = exitSpot(v); b.vy = 0; b.path = null; b.airOk = null; setDriver(v, null); return; } // nevzlietne: vystúpi
  if (WING.has(v.type)) {
    const ST = FLY[v.type][2];
    let wy = v.yaw, wp = 0;
    if (v.onGround) { wy = v.home.yaw; wp = v.speed > ST + 2 ? 0.3 : 0; } // rozbeh po dráhe
    else if (v.airT < 5 || !P) { wy = P ? toYaw : v.yaw + 0.4; wp = v.y < 70 ? 0.32 : clamp((70 - v.y) * 0.02, -0.2, 0.2); } // stúpanie, bez cieľa krúži
    else if (v.type === 'bomber') {
      const lead = v.speed * Math.sqrt((2 * Math.max(15, v.y - P[1])) / 9.8); // kam dopadne bomba zhodená teraz
      wy = now < (b.pass || 0) ? v.yaw : toYaw; wp = clamp((85 - v.y) * 0.03, -0.25, 0.3);
      if (now >= (b.pass || 0) && Math.abs(angDiff(v.yaw, toYaw)) < 0.2 && hd < lead + 60) { b.bombs = 6; b.pass = now + 10; } // salva a preletí ďalej
      if (b.bombs > 0 && now >= v.next) { vehFire(v, 'bomb', b); b.bombs--; }
    } else if (now < (b.pull || 0)) { wp = 0.55; } // vyberá strmhlavý let
    else if (now < (b.brk || 0)) { wy = v.yaw + b.brkDir * 1.2; wp = 0.12; } // po prelete okolo cieľa uhne, aby sa nezrazili
    else {
      wy = toYaw; wp = Math.atan2(dy, hd || 1);
      if (tv && tv.y > 5 && dist < 75) { b.brk = now + rnd(1.6, 2.6); b.brkDir = Math.random() < 0.5 ? -1 : 1; }
      if (!tv || tv.y < 5) { // cieľ na zemi: priblížiť sa vo výške, potom strmhlav a včas vybrať
        if (hd > 260) wp = clamp((75 - v.y) * 0.02, -0.25, 0.3);
        if (v.y < 30 || hd < 45) b.pull = now + 2.2;
      }
    }
    if (v.y > 125 && wp > -0.05) wp = -0.15; // nevyťahovať sa až po strop mapy
    if (!v.onGround) { // nenaraziť do zeme a stavieb
      if (v.y < 22 && wp < 0.3) wp = 0.35;
      const look = Math.max(45, v.speed * 1.6);
      if (rayMap([v.x, v.y + 1, v.z], fwd, RAY, look) < look) { wp = 0.7; wy = v.yaw + 0.8; }
    }
    jetVeh(v, dt, 1, false, wy, wp);
    if (P && v.alive && !v.onGround && v.type !== 'bomber') {
      if (err < 0.08 && dist < 330) vehFire(v, T.w, b, aimNoise(P, dist, D));
      if (T.alt === 'missile' && tv && err < 0.35 && dist > 90 && dist < 600 && now > (b.mT || 0)) { b.mT = now + rnd(5, 9); vehFire(v, 'missile', b, P, tv.id); }
      if (T.alt === 'rocket' && (!tv || tv.y < 5) && err < 0.1 && dist < 260 && now > (b.mT || 0)) { b.mT = now + rnd(1.5, 3); vehFire(v, 'rocket', b, P); }
    }
  } else { // vrtuľník
    const alt = P ? clamp(P[1] + 28, 28, 70) : 40;
    let f = 0, s = 0, wy = v.yaw;
    if (!v.onGround && v.y > 8) {
      if (P) { wy = toYaw; f = hd > 120 ? 1 : hd < 55 ? -0.6 : 0; s = hd < 160 ? Math.sin(now * 0.8 + b.id.charCodeAt(1)) * 0.7 : 0; }
      else { f = 0.5; wy = v.yaw + 0.3; } // hliadkuje
    }
    heliVeh(v, dt, f, s, false, clamp((alt - v.y) * 0.2, -1, 1), wy);
    if (P && v.alive && Math.abs(angDiff(v.yaw, toYaw)) < 0.3 && dist < 220) {
      vehFire(v, T.w, b, aimNoise(P, dist, D));
      if (dist > 50 && dist < 180 && (!tv || tv.y < 5) && now > (b.mT || 0)) { b.mT = now + rnd(2, 4); vehFire(v, T.alt, b, P); }
    }
  }
  if (v.alive) airCollide(v);
  sinkCheck(v, dt);
  if (v.alive && v.y < -8) destroyVeh(v, v.lastDriver, 'crash');
  if (v.alive) { b.x = v.x; b.y = v.y + T.seat; b.z = v.z; b.yaw = v.yaw; b.pitch = v.pitch; b.moving = true; }
}

function muzzleV(v, key, side) {
  const V = v.view;
  if (v.type === 'tank' || v.type === 'mg') { tmpV.set(0, 0, v.type === 'mg' ? -1.5 : -3.9); V.barrel.localToWorld(tmpV); }
  else {
    V.g.position.set(v.x, v.y, v.z); V.g.rotation.set(v.pitch, v.yaw, v.roll); V.g.updateMatrixWorld(); // poloha z tohto snímku (bot pilot strieľa ešte pred vykreslením)
    if (key === 'minigun') tmpV.set(0, 0.8, -2.8);
    else if (key === 'rocket') tmpV.set(side * 1.4, 1.0, -1);
    else if (key === 'jetgun') tmpV.set(0, 1.1, -7.2);
    else tmpV.set(side * 3, 0.9, -1);
    V.g.localToWorld(tmpV);
  }
  return [tmpV.x, tmpV.y, tmpV.z];
}
// sh = kto strieľa (hráč alebo bot pilot), aim = kam mieri, tg = vozidlo, na ktoré sa navádza raketa
function vehFire(v, key, sh = me, aim = aimPt, tg = null) {
  if (key === 'horn') { if (now > v.next) { v.next = now + 0.7; sfx('horn'); send({ t: 'horn', v: v.id }); } return; }
  const Wv = VW[key], slot = key === VT[v.type].alt ? 'next2' : 'next', mine = sh === me;
  if (now < v[slot]) return;
  v[slot] = now + Wv.rate;
  v.side = -(v.side || 1);
  if (Wv.drop) { // bomba: vypadne spod bombardéra a letí ďalej jeho rýchlosťou, kým nedopadne
    const d = dirOf(v.yaw, v.pitch), a = [v.x - Math.sin(v.yaw) * v.side * 0.8, v.y + 0.6, v.z].map(r2), vel = [d[0] * v.speed, d[1] * v.speed - 3, d[2] * v.speed].map(r2);
    launch(key, a, vel, sh.id, v.id, true);
    send({ t: 'p', k: key, a, d: vel, by: sh.id, v: v.id });
    return;
  }
  const a = muzzleV(v, key, v.side);
  let dir;
  if (v.type === 'tank' || v.type === 'mg') dir = dirOf(v.tur, v.tup);
  else { const dx = aim[0] - a[0], dy = aim[1] - a[1], dz = aim[2] - a[2], l = Math.hypot(dx, dy, dz) || 1; dir = [dx / l, dy / l, dz / l]; }
  if (Wv.proj) {
    if (key === 'missile' && mine) tg = lockTarget(v, me, dirOf(me.yaw, me.pitch))?.id || null; // raketa sa navádza na zamerané vozidlo
    const sp = Wv.proj[0] + (WING.has(v.type) ? v.speed : 0), vel = dir.map((c) => r2(c * sp));
    launch(key, a, vel, sh.id, v.id, true, tg);
    send({ t: 'p', k: key, a: a.map(r2), d: vel, by: sh.id, v: v.id, tg: tg || undefined });
    if (v.type === 'tank' && mine) { shake = Math.max(shake, 0.35); burst(a, 0xffc060, 3, 2, 1.2, 0.15, 0, 1, true); burst(a, 0x888888, 5, 2, 1, 0.8, -1, 2); }
    return;
  }
  const h = castShot(a, jitter(dir, Wv.spread), sh, 450);
  if (h.ent) { h.ent.flashT = now; if (mine) hitMark(h.head, h.ent.hp - Wv.dmg <= 0); hitEnt(h.ent, Wv.dmg * (h.head ? 1.4 : 1), sh.id, h.head, key); }
  else if (h.veh) { if (mine) hitMark(false, false); hitVeh(h.veh, Wv.dmg, sh.id, key, false); }
  const end = h.point.map(r2);
  shotFx(sh, [end], a, key);
  send({ t: 'f', id: sh.id, w: key, a: a.map(r2), e: [end] });
}

// --- strely s výbuchom (kanón, rakety) ---
const projs = [];
const projGeo = new THREE.SphereGeometry(1, 8, 6), projMat = new THREE.MeshBasicMaterial({ color: 0xffd080 }), acidMat = new THREE.MeshBasicMaterial({ color: 0x9be03a });
function launch(k, a, vel, by, vid, local, tg = null) {
  const P = VW[k]?.proj;
  if (!P) return;
  const m = new THREE.Mesh(projGeo, VW[k].acid ? acidMat : projMat);
  m.scale.setScalar(P[4]);
  m.position.set(a[0], a[1], a[2]);
  scene.add(m);
  projs.push({ x: a[0], y: a[1], z: a[2], vx: vel[0], vy: vel[1], vz: vel[2], g: P[1], r: P[2], dmg: P[3], k, by, vid, local, life: VW[k].life || VW[k].fuse || 5, fuse: VW[k].fuse, m, tg: vehicles.has(tg) ? tg : null, fl: null });
  sfx(VW[k].snd, distVol(a[0], a[2], 0.9));
}
const TRAIL = new Set(['missile', 'rocket', 'rpg', 'law', 'pzf', 'javelin', 'stinger']); // rakety ťahajú za sebou biely dym a plameň
function tickProjs(dt) {
  for (let i = projs.length - 1; i >= 0; i--) {
    const p = projs[i];
    if ((p.tg || p.fl) && steerProj(p, dt)) { scene.remove(p.m); projs.splice(i, 1); continue; } // navádzaná raketa vybuchla pri cieli
    p.vy -= p.g * dt;
    p.life -= dt;
    const dx = p.vx * dt, dy = p.vy * dt, dz = p.vz * dt, len = Math.hypot(dx, dy, dz) || 1e-6, o = [p.x, p.y, p.z], d = [dx / len, dy / len, dz / len];
    let t;
    if (p.fuse) { // granát sa od stien a zeme odráža a vybuchne až po čase
      const h = rayHit(o, d, RAY, len);
      t = len;
      if (h.b) {
        const q = [p.x + d[0] * h.t, p.y + d[1] * h.t, p.z + d[2] * h.t], v = [p.vx, p.vy, p.vz];
        let ax = 0, bd = 1e9;
        for (let k = 0; k < 3; k++) { const m = Math.min(Math.abs(q[k] - h.b.min[k]), Math.abs(q[k] - h.b.max[k])); if (m < bd) { bd = m; ax = k; } }
        v[ax] *= -0.4; v[(ax + 1) % 3] *= 0.7; v[(ax + 2) % 3] *= 0.7;
        [p.vx, p.vy, p.vz] = v;
        p.m.position.set(p.x, p.y, p.z);
        if (p.life > 0) continue;
      }
    } else if (p.local) {
      const h = castShot(o, d, ents.get(p.by) || { team: '?' }, len, p.vid);
      t = h.t;
      if ((h.ent || h.veh) && t < len && p.by === me?.id) hitMark(false, false);
      if (h.veh && t < len && p.k === 'missile') hitVeh(h.veh, p.dmg * 1.5, p.by, p.k, true); // priamy zásah raketou ako pri výbuchu tesne pri cieli
    } else t = rayMap(o, d, RAY, len);
    if (t < len || p.life <= 0) {
      scene.remove(p.m);
      projs.splice(i, 1);
      const tt = t < len ? Math.max(0, t - 0.25) : t; // výbuch tesne pred stenou, nie v nej (múr potom kryje tých za ním)
      if (p.local) doBoom(p.x + d[0] * tt, p.y + d[1] * tt, p.z + d[2] * tt, p.r, p.dmg, p.by, p.k, true); // u druhého hráča výbuch príde správou
      continue;
    }
    p.x += dx; p.y += dy; p.z += dz;
    p.m.position.set(p.x, p.y, p.z);
    if (TRAIL.has(p.k)) {
      for (let s = 0, n = Math.min(4, Math.ceil(len / 1.6)); s < n; s++) { const q = (len * s) / n; puff(airVapor, o[0] + d[0] * q, o[1] + d[1] * q, o[2] + d[2] * q, rnd(-0.4, 0.4), rnd(-0.1, 0.5), rnd(-0.4, 0.4), p.k === 'missile' ? 1.8 : 1.2, 0.93, 0.93, 0.9, 0.55); }
      puff(airFire, p.x, p.y, p.z, 0, 0, 0, 0.09, 1, 0.75, 0.35);
    } else if (Math.random() < 0.6) burst(o, 0xa0a0a0, 1, 0.4, 0.45, 0.6, -0.5, 1.2);
  }
}
function clearProjs() { for (const p of projs) scene.remove(p.m); projs.length = 0; clearBullets(); for (const d of deb) d.life = 0; }

// je medzi výbuchom a bodom múr? (stred výbuchu je 0,25 m pred stenou, ktorú zasiahol, viď tickProjs)
function covered(x, y, z, tx, ty, tz) {
  y += 0.3; // nad podlahou a obrubníkom, inak by lúč začal v nich
  const dx = tx - x, dy = ty - y, dz = tz - z, d = Math.hypot(dx, dy, dz);
  return d > 0.5 && rayMap([x, y, z], [dx / d, dy / d, dz / d], RAY, d) < d - 0.4;
}
// výbuch: každý hráč poškodí len to, čo sám počíta (svojich vojakov a svoje vozidlá)
const smokes = [];
function doBoom(x, y, z, r, dmg, by, w, net) {
  if (match.mode === 'zombie' && role !== 'guest') alertZombies(x, z, 140);
  if (w === 'nsmoke' || w === 'nflash') { // dymový a oslepujúci granát nič nepoškodia
    if (w === 'nsmoke') { smokes.push({ x, y: Math.max(0.2, y), z, until: now + 12 }); sfx('knife', 0.8); }
    else {
      sfx('boom', 0.5); burst([x, y + 0.5, z], 0xffffff, 18, 6, 1.6, 0.3, 0, 3, true);
      const dm = me?.alive && !me.inVeh ? Math.hypot(me.x - x, me.y - y, me.z - z) : 99;
      if (dm < 16 && !covered(x, y, z, me.x, me.y + 1.5, me.z)) { const f = $('flash'); f.style.transition = 'none'; f.style.opacity = clamp(1.2 - dm / 20, 0.3, 1); requestAnimationFrame(() => { f.style.transition = 'opacity 3s ease-out'; f.style.opacity = 0; }); concuss(clamp(1.1 - dm / 18, 0.3, 1)); }
      for (const e of ents.values()) if (e.isZombie && e.alive && Math.hypot(e.x - x, e.z - z) < 12) { e.stag = now + 3.5; e.nextAtk = Math.max(e.nextAtk || 0, now + 2.5); }
    }
    if (net) send({ t: 'boom', p: [x, y, z].map(r2), r, d: dmg, by, w });
    return;
  }
  if (w === 'nfire') for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.28, fx = x + (i ? Math.cos(a) * 1.8 : 0), fz = z + (i ? Math.sin(a) * 1.8 : 0); fires.push({ x: fx, z: fz, y: groundAt(fx, fz), by, until: now + 9, ae: 0, se: 0 }); }
  if (HOLE[w] && role !== 'guest') { const c = [x, y, z].map(r2); if (blast(c, HOLE[w])) send({ t: 'cv', p: c, r: HOLE[w] }); } // diera v múre skôr, než sa kreslia stopy a počíta kryt
  if (VW[w]?.acid) { burst([x, y, z], 0x9be03a, 12, 3, 0.16, 0.6, 9); burst([x, y, z], 0x5c8a1a, 4, 1, 0.5, 0.7, 0, 1.2); } // kyselina, nie výbuch
  else if (w === 'stomp') stompFx(x, y, z, r);
  else if (w === 'crash' && y < 4 && !onLand(MAP.id, x, z)) splash(x, z, r / 7); // havária do mora: voda, nie oheň
  else explode(x, y, z, r);
  const att = ents.get(by), mates = (o) => att && o.team === att.team && (att.isZombie || !match.ff); // zombíci sa nezrania nikdy, hráči pri friendly fire áno
  for (const e of ents.values()) {
    const d = Math.hypot(e.x - x, e.y + 0.9 - y, e.z - z);
    if (d >= r || e.inVeh) continue;
    const k = (1 - d / r) * (w !== 'stomp' && covered(x, y, z, e.x, e.y + 0.9, e.z) ? 0.3 : 1); // za múrom zasiahne len tlaková vlna okolo (dupnutie titana ide aj cez steny)
    e.imp = [((e.x - x) / (d || 1)) * 9 * k, 3 + 5 * k, ((e.z - z) / (d || 1)) * 9 * k]; e.impT = now; // kam odletí telo
    if (!e.alive || !owns(e) || e.id === by || mates(e)) continue;
    if (!VW[w]?.acid) { e.kx = e.imp[0]; e.kz = e.imp[2]; e.vy = Math.max(e.vy, 5 * k); } // tlaková vlna odhodí aj živého
    applyHit(e, dmg * k + 8, by, false, w);
  }
  for (const v of vehicles.values()) {
    if (!v.alive || !simV(v) || (v.driver && v.driver === by)) continue;
    const dr = v.driver && ents.get(v.driver);
    if (dr && mates(dr)) continue;
    const d = Math.max(0, Math.hypot(v.x - x, v.y + 1 - y, v.z - z) - v.r);
    if (d < r) applyVehHit(v, dmg * (1 - d / r), by, w, true);
  }
  if (net && !VW[w]?.acid) for (const o of near(BOXES, x - r, z - r, x + r, z + r)) { // výbuch ničí kryty v dosahu
    if (!canBreak(o)) continue;
    const d = Math.hypot(Math.max(o.min[0] - x, 0, x - o.max[0]), Math.max(o.min[1] - y, 0, y - o.max[1]), Math.max(o.min[2] - z, 0, z - o.max[2]));
    if (d < r) damageBox(o, dmg * (1 - d / r) * 2, false);
  }
  if (net) send({ t: 'boom', p: [x, y, z].map(r2), r, d: dmg, by, w });
}

// ---------- zvuk (syntetizovaný, žiadne súbory) ----------
let AC = null, master = null, muff = null, NOISE = null, music = null; // music = soundtrack z hudba.js
let stunEnd = 0, stunK = 0;
function concuss(k) { // omráčenie blízkym výbuchom: pískanie v ušiach, tlmený zvuk, rozmazaný obraz, pomalší pohyb
  const dur = 1 + 2.5 * k;
  stunK = now < stunEnd ? Math.max(stunK, k) : k; stunEnd = Math.max(stunEnd, now + dur);
  if (!AC || !muff) return;
  const t = AC.currentTime, o = AC.createOscillator(), g = AC.createGain();
  muff.frequency.cancelScheduledValues(t); muff.frequency.setValueAtTime(350, t); muff.frequency.setTargetAtTime(20000, t + dur * 0.5, dur * 0.25);
  o.frequency.value = 3600; g.gain.setValueAtTime(0.05 * k, t); g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
  o.connect(g).connect(AC.destination); o.start(t); o.stop(t + dur + 0.1); // pískanie ide mimo tlmenia
}
function audioInit() {
  try {
    if (!AC) {
      AC = new (window.AudioContext || window.webkitAudioContext)();
      const comp = AC.createDynamicsCompressor();
      comp.connect(AC.destination);
      master = AC.createGain();
      master.gain.value = 0.6;
      muff = AC.createBiquadFilter(); muff.type = 'lowpass'; muff.frequency.value = 20000; // po blízkom výbuchu sa zvuk utlmí (concuss)
      master.connect(muff).connect(comp);
      NOISE = AC.createBuffer(1, AC.sampleRate, AC.sampleRate);
      const d = NOISE.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      music = createMusic(AC); music.volume(cfg.music); music.load('hudba/'); loadSamples('zvuky/');
    }
    AC.resume();
  } catch { AC = null; }
}
function envGain(t, vol, dur) { const g = AC.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); g.connect(sfxOut || master); return g; }
function noiseHit(vol, freq, dur, type = 'lowpass', delay = 0) {
  const t = AC.currentTime + delay, s = AC.createBufferSource(), f = AC.createBiquadFilter();
  s.buffer = NOISE; s.playbackRate.value = rnd(0.85, 1.15); f.type = type; f.frequency.value = freq;
  s.connect(f).connect(envGain(t, vol, dur));
  s.start(t, Math.random() * 0.4); s.stop(t + dur + 0.05);
}
function tone(vol, f0, f1, dur, type = 'sine', delay = 0) {
  const t = AC.currentTime + delay, o = AC.createOscillator();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  o.connect(envGain(t, vol, dur)); o.start(t); o.stop(t + dur + 0.05);
}
const SFX = {
  ar: (v) => { noiseHit(v, 2600, 0.13); tone(v * 0.8, 160, 50, 0.1); },
  ak: (v) => { noiseHit(v * 1.1, 1900, 0.16); tone(v * 0.95, 130, 42, 0.13); },
  knife: (v) => noiseHit(v * 0.4, 5000, 0.09, 'highpass'),
  step: (v) => noiseHit(v * 0.5, 320, 0.07),
  smg: (v) => { noiseHit(v * 0.8, 3300, 0.08); tone(v * 0.5, 210, 70, 0.06); },
  shotgun: (v) => { noiseHit(v * 1.2, 1500, 0.38); tone(v, 110, 35, 0.26); },
  sniper: (v) => { noiseHit(v * 1.3, 1900, 0.65); tone(v * 1.1, 90, 28, 0.5); },
  cannon: (v) => { noiseHit(v * 1.4, 900, 0.8); tone(v * 1.2, 80, 25, 0.6); },
  rocket: (v) => { noiseHit(v * 0.7, 1800, 0.45, 'bandpass'); tone(v * 0.25, 300, 900, 0.35, 'sawtooth'); },
  horn: (v) => { tone(v * 0.3, 392, 390, 0.35, 'square'); tone(v * 0.25, 494, 492, 0.35, 'square'); },
  hit: (v) => tone(v * 0.3, 1500, 1400, 0.05, 'square'),
  head: (v) => { tone(v * 0.35, 2300, 2200, 0.14, 'triangle'); tone(v * 0.2, 3400, 3300, 0.1, 'sine'); },
  kill: (v) => { tone(v * 0.35, 880, 870, 0.09, 'triangle'); tone(v * 0.35, 1320, 1310, 0.16, 'triangle', 0.08); },
  hurt: (v) => { noiseHit(v * 0.6, 400, 0.12); tone(v * 0.4, 180, 70, 0.14, 'sawtooth'); },
  boom: (v) => { noiseHit(v * 1.4, 700, 1.3); tone(v * 1.2, 70, 22, 1.0); },
  reload: (v) => { noiseHit(v * 0.35, 4000, 0.04, 'highpass'); noiseHit(v * 0.35, 2800, 0.05, 'highpass', 0.3); },
  uav: (v) => { for (let i = 0; i < 3; i++) tone(v * 0.25, 1200, 1190, 0.08, 'square', i * 0.12); },
  growl: (v) => { noiseHit(v * 0.7, 260, 0.5, 'bandpass'); tone(v * 0.5, 95, 60, 0.45, 'sawtooth'); },
  // horor: srdce, hrom, tón pri novej vlne a zvuky z diaľky (výkrik, siréna, zavýjanie psa)
  heart: (v) => { tone(v * 0.7, 70, 42, 0.13); tone(v * 0.5, 64, 40, 0.13, 'sine', 0.2); },
  radio: (v) => { noiseHit(v * 0.3, 2300, 0.14, 'bandpass'); tone(v * 0.1, 1250, 1240, 0.06, 'sine', 0.02); },
  thunder: (v) => { noiseHit(v * 1.3, 140, 3.2); noiseHit(v * 0.5, 900, 0.35, 'lowpass', 0.05); tone(v * 0.6, 48, 28, 2.6); },
  sting: (v) => { noiseHit(v, 180, 1.8); tone(v * 0.7, 55, 32, 1.6, 'sawtooth'); tone(v * 0.12, 1900, 2700, 1.1, 'sawtooth', 0.05); tone(v * 0.1, 2030, 2850, 1.1, 'sawtooth', 0.05); },
  scream: (v) => { const t = AC.currentTime, o = osc('sawtooth', 620, t, 1.6), f = AC.createBiquadFilter(); o.frequency.linearRampToValueAtTime(1150, t + 0.25); o.frequency.linearRampToValueAtTime(820, t + 1.3); wobble(o, 7, 35, t, 1.6); f.type = 'bandpass'; f.frequency.value = 1300; f.Q.value = 2.5; o.connect(f).connect(swell(t, v * 0.5, 0.08, 1.5)); },
  siren: (v) => { const t = AC.currentTime, o = osc('triangle', 720, t, 4.6), f = AC.createBiquadFilter(); wobble(o, 0.45, 170, t, 4.6); f.type = 'lowpass'; f.frequency.value = 1400; o.connect(f).connect(swell(t, v * 0.35, 0.8, 4.5)); },
  howl: (v) => { const t = AC.currentTime, o = osc('sine', 360, t, 2.5); o.frequency.linearRampToValueAtTime(560, t + 0.6); o.frequency.linearRampToValueAtTime(430, t + 2.2); o.connect(swell(t, v * 0.4, 0.3, 2.4)); },
  ready: (v) => { tone(v * 0.3, 660, 650, 0.1, 'triangle'); tone(v * 0.3, 990, 980, 0.18, 'triangle', 0.1); },
  // vzdušný boj: zameraný cieľ, raketa letí na teba, svetlice, dopad do mora
  lock: (v) => { tone(v * 0.25, 1760, 1750, 0.07, 'square'); tone(v * 0.25, 1760, 1750, 0.07, 'square', 0.1); },
  warn: (v) => tone(v * 0.3, 1050, 1040, 0.12, 'square'),
  flare: (v) => { noiseHit(v * 0.7, 2800, 0.6, 'highpass'); tone(v * 0.2, 900, 260, 0.45, 'triangle'); },
  splash: (v) => { noiseHit(v * 1.2, 800, 1.1); noiseHit(v * 0.7, 3200, 1.4, 'highpass', 0.06); },
  jet: (v) => {
    const t = AC.currentTime, s = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain();
    s.buffer = NOISE; s.loop = true; f.type = 'bandpass'; f.Q.value = 1.2;
    f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(1400, t + 1.2); f.frequency.exponentialRampToValueAtTime(250, t + 2.6);
    g.gain.setValueAtTime(0.001, t); g.gain.exponentialRampToValueAtTime(v * 0.9, t + 1.1); g.gain.exponentialRampToValueAtTime(0.001, t + 2.8);
    s.connect(f).connect(g).connect(master); s.start(t); s.stop(t + 2.9);
  },
};
// zvuk podľa smeru: distVol si zapamätá, či je zdroj vľavo alebo vpravo, a najbližší sfx to použije
let panNext = 0, sfxOut = null;
function sfx(name, vol = 1) {
  const p = panNext;
  panNext = 0;
  if (!AC || vol <= 0.02) return;
  sfxOut = master;
  if (p && AC.createStereoPanner) { sfxOut = AC.createStereoPanner(); sfxOut.pan.value = p; sfxOut.connect(master); }
  const S = SAMPLES[name];
  if (S) { const s = AC.createBufferSource(), g = AC.createGain(); s.buffer = S.b[(Math.random() * S.b.length) | 0]; s.playbackRate.value = rnd(0.94, 1.06); g.gain.value = vol * S.g; s.connect(g).connect(sfxOut); s.start(); }
  else SFX[name](vol);
  sfxOut = master;
}
// nahrané zvuky (zvuky/zoznam.json z AI-zvuk): { "ar": { "g": hlasitosť, "f": ["ar1.mp3", "ar2.mp3"] } }; čo chýba alebo sa nenačíta, hrá syntéza zo SFX
const SAMPLES = {};
async function loadSamples(base) {
  let list;
  try { list = await (await fetch(base + 'zoznam.json')).json(); } catch { return; }
  for (const [k, e] of Object.entries(list)) {
    if (!SFX[k] || !Array.isArray(e?.f)) continue;
    Promise.all(e.f.map(async (f) => AC.decodeAudioData(await (await fetch(base + f)).arrayBuffer()))).then((b) => { SAMPLES[k] = { g: +e.g || 1, b }; }, () => {});
  }
}
// pomôcky pre dlhšie zvuky: oscilátor, kmitanie výšky a hlasitosť, ktorá sa zdvihne a doznie
function osc(type, f, t, dur) { const o = AC.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.start(t); o.stop(t + dur); return o; }
function wobble(o, hz, depth, t, dur) { const l = osc('sine', hz, t, dur), g = AC.createGain(); g.gain.value = depth; l.connect(g).connect(o.frequency); }
function swell(t, vol, up, dur) { const g = AC.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + up); g.gain.exponentialRampToValueAtTime(0.001, t + dur); g.connect(sfxOut || master); return g; }
// hororové pozadie na sídlisku: vietor (šum, ktorého farba pomaly pláva), nízke dunenie a dážď, keď prší
let amb = null;
function ambStart() {
  if (!AC || amb) return;
  const t = AC.currentTime, out = AC.createGain(), stop = [];
  out.gain.setValueAtTime(0.0001, t); out.gain.exponentialRampToValueAtTime(1, t + 4); out.connect(master);
  const noise = () => { const s = AC.createBufferSource(); s.buffer = NOISE; s.loop = true; s.start(t, Math.random()); stop.push(s); return s; };
  const wf = AC.createBiquadFilter(), wg = AC.createGain(), lfo = osc('sine', 0.06, t, 1e6), lg = AC.createGain();
  wf.type = 'bandpass'; wf.frequency.value = 380; wf.Q.value = 0.8; lg.gain.value = 220; wg.gain.value = 0.16; lfo.connect(lg).connect(wf.frequency); stop.push(lfo);
  noise().connect(wf).connect(wg).connect(out);
  for (const hz of [41, 41.7]) { const o = osc('sawtooth', hz, t, 1e6), lp = AC.createBiquadFilter(), g = AC.createGain(); lp.type = 'lowpass'; lp.frequency.value = 110; g.gain.value = 0.045; o.connect(lp).connect(g).connect(out); stop.push(o); }
  // dážď z troch vrstiev: mäkký šum (telo), jemné syčanie kvapiek, ktoré v poryvoch silnie a slabne, a tlmené bubnovanie po streche
  const rg = AC.createGain(); rg.gain.value = weather === 'rain' ? RAIN_VOL : 0; rg.connect(out);
  for (const [type, hz, q, vol, gust] of [['bandpass', 1300, 0.5, 0.55, 0], ['highpass', 5200, 0.7, 0.16, 0.13], ['lowpass', 420, 0.7, 0.5, 0.11]]) {
    const f = AC.createBiquadFilter(), g = AC.createGain(); f.type = type; f.frequency.value = hz; f.Q.value = q; g.gain.value = vol;
    if (gust) { const l = osc('sine', gust, t, 1e6), d = AC.createGain(); d.gain.value = vol * 0.45; l.connect(d).connect(g.gain); stop.push(l); }
    noise().connect(f).connect(g).connect(rg);
  }
  amb = { out, stop, rain: rg };
}
function ambDuck(dur) { // kým niekto hovorí, vietor a dážď stíchnu na štvrtinu
  if (!amb) return;
  const g = amb.out.gain, t = AC.currentTime;
  g.cancelScheduledValues(t); g.setTargetAtTime(0.25, t, 0.08); g.setTargetAtTime(1, t + dur + 0.3, 0.35);
}
function ambStop() {
  if (!amb) return;
  const a = amb, t = AC.currentTime;
  amb = null;
  a.out.gain.setValueAtTime(a.out.gain.value, t); a.out.gain.exponentialRampToValueAtTime(0.0001, t + 1);
  for (const s of a.stop) s.stop(t + 1.1);
}
const distVol = (x, z, base, range = 120) => {
  if (!me) return 0.15;
  const dx = x - me.x, dz = z - me.z, d = Math.hypot(dx, dz);
  panNext = d > 1 ? clamp((dx * Math.cos(me.yaw) - dz * Math.sin(me.yaw)) / d, -1, 1) * 0.85 : 0;
  return clamp(1 - d / range, 0, 1) * base;
};

// ---------- efekty ----------
// iskry, prach, krv a dym: dve skupiny bodov (bežné a žiariace) = 2 vykreslenia namiesto až 300 spritov; každá častica má vlastnú veľkosť (psize)
const PARTS = [false, true].map((add) => {
  const m = new THREE.PointsMaterial({ map: glowTex, size: 1.25, vertexColors: true, transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending }); // 1,25 ≈ veľkosť spritu pri zornom uhle 78°
  m.onBeforeCompile = (s) => { s.vertexShader = 'attribute float psize;\n' + s.vertexShader.replace('gl_PointSize = size;', 'gl_PointSize = size * psize;'); };
  const S = ptsPool(300, 4, m);
  S.sz = new THREE.BufferAttribute(new Float32Array(S.n), 1); S.p.geometry.setAttribute('psize', S.sz);
  S.c = new Float32Array(S.n * 3); S.gr = new Float32Array(S.n * 3); // farba; veľkosť, rast, gravitácia
  S.p.visible = true;
  return S;
});
const pCol = new THREE.Color();
// úlomky: kusy múru a odstrelené ruky či nohy; jedna sieť s kópiami (1 vykreslenie), letia, otáčajú sa, odrazia sa od zeme a zmiznú
// shortcut: narážajú len na zem (y = 0), nie na steny a strechy; stačí, lebo letia von od výbuchu
const DEB_N = 180, deb = Array.from({ length: DEB_N }, () => ({ life: 0 })), debMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), DEB_N);
debMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); debMesh.setColorAt(0, pCol); debMesh.count = 0; debMesh.frustumCulled = false; debMesh.castShadow = true; scene.add(debMesh);
let debK = 0;
function chunk(x, y, z, vx, vy, vz, sx, sy, sz, color, life = 7) {
  Object.assign(deb[debK++ % DEB_N], { x, y, z, vx, vy, vz, sx, sy, sz, c: color, life, rx: rnd(0, 6), ry: rnd(0, 6), wx: rnd(-9, 9), wy: rnd(-9, 9) });
}
function tickDebris(dt) {
  let n = 0;
  for (const d of deb) {
    if (d.life <= 0) continue;
    d.life -= dt;
    d.vy -= 20 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; d.rx += d.wx * dt; d.ry += d.wy * dt;
    const bot = Math.min(d.sx, d.sy, d.sz) / 2;
    if (d.y < bot) { d.y = bot; d.vy = Math.abs(d.vy) > 2 ? -d.vy * 0.3 : 0; d.vx *= 0.55; d.vz *= 0.55; d.wx *= 0.5; d.wy *= 0.5; } // dopad: odrazí sa a zastaví
    const k = Math.min(1, d.life); // poslednú sekundu sa zmenšuje
    dObj.position.set(d.x, d.y, d.z); dObj.rotation.set(d.rx, d.ry, 0); dObj.scale.set(d.sx * k, d.sy * k, d.sz * k); dObj.updateMatrix();
    debMesh.setMatrixAt(n, dObj.matrix); debMesh.setColorAt(n++, pCol.setHex(d.c));
  }
  debMesh.count = n; debMesh.instanceMatrix.needsUpdate = debMesh.instanceColor.needsUpdate = true;
}
function burst(p, color, n, spd, size, life, grav = 9, grow = 0, add = false) {
  const S = PARTS[add ? 1 : 0];
  pCol.setHex(color);
  for (let i = 0; i < n; i++) {
    const j = S.k % S.n;
    S.c.set([pCol.r, pCol.g, pCol.b], j * 3); S.gr.set([size, grow, grav], j * 3);
    emit(S, p[0], p[1], p[2], rnd(-1, 1) * spd, rnd(0, 1) * spd, rnd(-1, 1) * spd, life * rnd(0.7, 1.2));
  }
}
function tickParts(dt) {
  for (const S of PARTS) {
    const { c, gr, v } = S, sz = S.sz.array;
    stepPts(S, dt, (i, k) => { v[i * 3 + 1] -= gr[i * 3 + 2] * dt; S.col.setXYZW(i, c[i * 3], c[i * 3 + 1], c[i * 3 + 2], k); sz[i] = gr[i * 3] + (1 - k) * gr[i * 3 + 1]; });
    S.sz.needsUpdate = true;
  }
}
// ---------- horor na sídlisku: baterka, oheň a dym, popol vo vzduchu, blikajúce lampy, blesky, zvuky z diaľky, srdce ----------
const horror = { torch: false, hemi: 1, fog: 0, boltT: -9, boltAt: 0, thunderAt: 0, evtAt: 0, beatAt: 0 };
const boltCol = new THREE.Color(0xb8c2cc);
const ash = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(350 * 3).map((_, i) => (i % 3 === 1 ? rnd(-3, 14) : rnd(-18, 18))), 3)),
  new THREE.PointsMaterial({ map: glowTex, color: 0x9c988f, size: 0.11, transparent: true, opacity: 0.6, depthWrite: false }));
ash.frustumCulled = false; ash.visible = false; scene.add(ash);
// plamene a dym: jedna skupina bodov každé (1 vykreslenie), polohy a farby počíta CPU; cs = 3 (RGB, aditívne) alebo 4 (RGBA)
function ptsPool(n, cs, mat) {
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3).fill(-9999), 3)).setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * cs), cs));
  const p = new THREE.Points(g, mat);
  p.frustumCulled = false; p.visible = false; scene.add(p);
  return { p, n, pos: g.attributes.position, col: g.attributes.color, v: new Float32Array(n * 3), life: new Float32Array(n), max: new Float32Array(n).fill(1), k: 0 };
}
const flames = ptsPool(260, 3, new THREE.PointsMaterial({ map: glowTex, size: 0.55, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
const smoke = ptsPool(160, 4, new THREE.PointsMaterial({ map: glowTex, size: 2.6, vertexColors: true, transparent: true, depthWrite: false }));
// žiara očí zombíkov v noci a v búrke (hmla ju neskryje, za hlavou ju schová hĺbka)
const eyeGlow = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(ZN * 6).fill(-9999), 3)),
  new THREE.PointsMaterial({ map: glowTex, color: 0xff2a10, size: 0.32, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
eyeGlow.frustumCulled = false; eyeGlow.visible = false; scene.add(eyeGlow);
function emit(S, x, y, z, vx, vy, vz, life) { const i = S.k++ % S.n; S.pos.setXYZ(i, x, y, z); S.v.set([vx, vy, vz], i * 3); S.life[i] = S.max[i] = life; }
function stepPts(S, dt, paint) {
  const a = S.pos.array, v = S.v;
  for (let i = 0; i < S.n; i++) {
    if (S.life[i] <= 0) continue;
    if ((S.life[i] -= dt) <= 0) { a[i * 3 + 1] = -9999; continue; }
    a[i * 3] += v[i * 3] * dt; a[i * 3 + 1] += v[i * 3 + 1] * dt; a[i * 3 + 2] += v[i * 3 + 2] * dt;
    paint(i, S.life[i] / S.max[i]);
  }
  S.pos.needsUpdate = S.col.needsUpdate = true;
}
function tickHorror(dt) {
  const on = horrorOn(), lit = on && horror.torch && !!me?.alive && !me.inVeh && state !== 'menu', c = camera.position;
  ash.visible = on && weather !== 'rain'; flames.p.visible = smoke.p.visible = on; eyeGlow.visible = on && weather !== 'day';
  torch.intensity = lit ? 34 : 0;
  const flick = Math.sin(now * 13) * Math.sin(now * 3.7 + 2) > -0.25 ? 1 : 0.08; // blikajúce lampy (žiarovka, kruh na zemi aj svetlo)
  let lp = null, ld = 40; // lampa najbližšie ku kamere svieti naozaj, aby osvetlila postavy pod ňou (kruh na zemi je len obrázok)
  if (weather !== 'day') for (const l of LAMPS) { const d = Math.abs(l[0] - c.x) + Math.abs(l[2] - c.z); if (d < ld) { ld = d; lp = l; } }
  lampLight.intensity = lp ? 9 * (lp[3] ? flick : 1) : 0;
  if (lp) lampLight.position.set(lp[0], lp[1] - 0.5, lp[2]);
  if (!on) { fireLight.intensity = 0; return; }
  if (eyeGlow.visible) {
    const p = eyeGlow.geometry.attributes.position;
    let j = 0;
    for (const e of ents.values()) {
      if (!e.isZombie || !e.alive || e.headless || !e.view.g.visible || j >= p.count) continue;
      e.view.head.updateWorldMatrix(true, false);
      for (const x of [-0.06, 0.06]) { tmpV.set(x, 0.04, -0.15); e.view.head.localToWorld(tmpV); p.setXYZ(j++, tmpV.x, tmpV.y, tmpV.z); }
    }
    for (; j < p.count; j++) p.setXYZ(j, 0, -9999, 0);
    p.needsUpdate = true;
  }
  if (lit) { const d = dirOf(me.yaw, me.pitch); torch.position.set(c.x, c.y - 0.2, c.z); torch.target.position.set(c.x + d[0] * 10, c.y + d[1] * 10, c.z + d[2] * 10); }
  if (ash.visible) { // popol pomaly padá a fúka ho vietor; čo odletí z kocky okolo kamery, vráti sa z druhej strany
    const a = ash.geometry.attributes.position.array;
    for (let i = 0; i < a.length; i += 3) {
      a[i] += (0.45 + Math.sin(now * 0.7 + i) * 0.3) * dt; a[i + 1] -= 0.3 * dt; a[i + 2] += (0.12 + Math.cos(now * 0.5 + i * 1.3) * 0.25) * dt;
      if (a[i] - c.x > 18) a[i] -= 36; else if (a[i] - c.x < -18) a[i] += 36;
      if (a[i + 2] - c.z > 18) a[i + 2] -= 36; else if (a[i + 2] - c.z < -18) a[i + 2] += 36;
      if (a[i + 1] < c.y - 4) a[i + 1] += 18; else if (a[i + 1] > c.y + 14) a[i + 1] -= 18;
    }
    ash.geometry.attributes.position.needsUpdate = true;
  }
  let near = null, nd = 28; // oheň len blízko kamery; svetlo ide k najbližšiemu horiacemu
  for (const f of FIRES) {
    const d = Math.abs(f.x - c.x) + Math.abs(f.z - c.z);
    if (d > 90) continue;
    if (f.burn && d < nd) { nd = d; near = f; }
    f.ae = (f.ae || 0) + dt * (f.burn ? 42 * f.s : 0); f.as = (f.as || 0) + dt * (f.burn ? 5 : 3.5);
    for (; f.ae >= 1; f.ae--) emit(flames, f.x + rnd(-0.35, 0.35) * f.s, f.y, f.z + rnd(-0.35, 0.35) * f.s, rnd(-0.3, 0.3), rnd(1.4, 2.8) * f.s, rnd(-0.3, 0.3), rnd(0.4, 0.75));
    for (; f.as >= 1; f.as--) emit(smoke, f.x, f.y + 0.7 * f.s, f.z, rnd(0.2, 0.7), rnd(1, 1.6), rnd(-0.2, 0.2), rnd(2.8, 4.2));
  }
  stepPts(flames, dt, (i, k) => flames.col.setXYZ(i, 0.85 * k, 0.1 + 0.38 * k * k, 0.03 * k)); // žltooranžová → červená → zhasne
  stepPts(smoke, dt, (i, k) => smoke.col.setXYZW(i, 0.1, 0.095, 0.09, 0.5 * Math.sin(Math.PI * k)));
  const fk = 0.78 + 0.22 * Math.sin(now * 17) * Math.sin(now * 6.3 + 1);
  fireLight.intensity = near ? (weather === 'day' ? 5 : 10) * fk : 0;
  if (near) fireLight.position.set(near.x, near.y + 1.3, near.z);
  firePoolMat.opacity = (weather === 'day' ? 0.4 : 0.85) * fk;
  if (lampFlick) { const k = flick; lampFlick[0].color.copy(bulbMat.color).multiplyScalar(k > 0.5 ? 1 : 0.35); lampFlick[1].opacity = poolMat.opacity * k; lampFlick[2].opacity = haloMat.opacity * k; }
  if (weather === 'rain') { // blesk: dva záblesky, hrom o chvíľu
    if (now > horror.boltAt) { horror.boltT = now; horror.boltAt = now + rnd(10, 24); horror.thunderAt = now + rnd(0.4, 2); }
    const t = now - horror.boltT, k = t < 0.07 ? 1 : t < 0.15 ? 0.15 : t < 0.24 ? 0.75 : Math.max(0, 0.75 - (t - 0.24) * 3);
    hemi.intensity = horror.hemi + k * 2.6; sky.material.color.setScalar(1 + k * 2.5); scene.fog.color.setHex(horror.fog).lerp(boltCol, k * 0.5);
    if (horror.thunderAt && now > horror.thunderAt) { horror.thunderAt = 0; if (state === 'play') sfx('thunder', 0.9); }
  }
  if (state !== 'play' || paused) return;
  if (now > horror.evtAt) { horror.evtAt = now + rnd(12, 28); panNext = rnd(-0.9, 0.9); sfx(['scream', 'siren', 'howl', 'scream'][(Math.random() * 4) | 0], rnd(0.16, 0.28)); } // niečo sa deje v diaľke
  if (me?.alive && me.hp < 35 && now > horror.beatAt) { horror.beatAt = now + 0.45 + me.hp / 60; sfx('heart', 0.9); } // pri málo životoch počuť srdce
}
const trGeo = new THREE.BoxGeometry(0.025, 0.025, 1);
const tracers = [];
for (let i = 0; i < 30; i++) {
  const m = new THREE.Mesh(trGeo, new THREE.MeshBasicMaterial({ color: 0xffe6a0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  m.visible = false; scene.add(m); tracers.push({ m, life: 0 });
}
let ti = 0;
function tracer(a, b) {
  const t = tracers[ti++ % tracers.length], len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  if (len < 0.5) return;
  t.m.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  t.m.lookAt(b[0], b[1], b[2]);
  t.m.scale.set(1, 1, len);
  t.life = 0.06; t.m.visible = true;
}
function tickTracers(dt) {
  for (const t of tracers) { if (t.life <= 0) continue; t.life -= dt; t.m.visible = t.life > 0; t.m.material.opacity = t.life / 0.06; }
}
// ---------- krv ----------
const stains = [];
{
  const geo = new THREE.CircleGeometry(1, 10).rotateX(-Math.PI / 2);
  for (let i = 0; i < 80; i++) {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x5c0707, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    m.visible = false; scene.add(m); stains.push({ m, t: 0 });
  }
}
let si = 0;
function stain(x, y, z, r) {
  const s = stains[si++ % stains.length];
  s.m.position.set(x, y + 0.03, z); s.m.scale.set(r * rnd(0.7, 1.3), 1, r * rnd(0.7, 1.3)); s.m.rotation.y = rnd(0, 6);
  s.t = now; s.m.visible = true;
}
function tickStains() { // škvrna vydrží 25 s, posledných 5 s bledne
  for (const s of stains) { if (!s.m.visible) continue; const a = now - s.t; if (a > 25 || a < 0) s.m.visible = false; else s.m.material.opacity = Math.min(0.85, (25 - a) / 5); }
}
// ---------- stopy na stenách a zemi: diery po guľkách, spáleniny s dierou po výbuchoch, krv za zasiahnutým ----------
// každý druh = jedna sieť s kópiami (1 vykreslenie); najstaršia stopa sa prepíše novou, nová mapa ich zmaže
function decalTex(draw) { const c = document.createElement('canvas'); c.width = c.height = 128; draw(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
const blot = (g, x, y, r, rgba) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, rgba); q.addColorStop(1, rgba.replace(/[\d.]+\)$/, '0)')); g.fillStyle = q; g.fillRect(0, 0, 128, 128); };
const DECALS = {
  hole: [decalTex((g) => { blot(g, 64, 64, 60, 'rgba(45,40,34,0.55)'); blot(g, 64, 64, 22, 'rgba(0,0,0,1)'); }), 220, 1], // diera po guľke
  scorch: [decalTex((g) => { for (let i = 0; i < 16; i++) { const a = i * 2.4, d = 10 + (i % 5) * 7; blot(g, 64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 26 + (i % 3) * 10, 'rgba(10,8,6,0.5)'); } blot(g, 64, 64, 24, 'rgba(0,0,0,1)'); }), 50, 0.95], // čierna spálenina, uprostred diera
  splat: [decalTex((g) => { for (let i = 0; i < 12; i++) { const a = i * 1.7, d = (i % 4) * 14; blot(g, 64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 10 + (i % 3) * 8, 'rgba(110,8,8,0.9)'); } blot(g, 64, 64, 26, 'rgba(90,4,4,0.95)'); }), 70, 0.9], // krv na stene
};
for (const k in DECALS) {
  const [map, n, opacity] = DECALS[k], m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), n);
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.count = 0; m.frustumCulled = false; m.renderOrder = 1; scene.add(m);
  DECALS[k] = { m, n, i: 0 };
}
const dObj = new THREE.Object3D();
function decal(k, p, nrm, size) { // nálepka kolmo na plochu s normálou nrm, náhodne pootočená
  const D = DECALS[k];
  dObj.position.set(p[0] + nrm[0] * 0.02, p[1] + nrm[1] * 0.02, p[2] + nrm[2] * 0.02);
  dObj.lookAt(p[0] + nrm[0], p[1] + nrm[1], p[2] + nrm[2]); dObj.rotateZ(Math.random() * 6.28);
  dObj.scale.set(size, size, 1); dObj.updateMatrix();
  D.m.setMatrixAt(D.i % D.n, dObj.matrix); D.i++; D.m.count = Math.min(D.i, D.n); D.m.instanceMatrix.needsUpdate = true;
}
function clearDecals() { for (const k in DECALS) { DECALS[k].i = 0; DECALS[k].m.count = 0; } }
function boxNormal(b, p) { // strana boxu, do ktorej sa trafilo (najbližšia k bodu zásahu)
  const d = [p[0] - b.min[0], b.max[0] - p[0], p[1] - b.min[1], b.max[1] - p[1], p[2] - b.min[2], b.max[2] - p[2]];
  let k = 0;
  for (let i = 1; i < 6; i++) if (d[i] < d[k]) k = i;
  const n = [0, 0, 0]; n[k >> 1] = k & 1 ? 1 : -1;
  return n;
}
function scorch(x, y, z, r) { // výbuch: spálenina na zemi pod ním a na stenách do pár metrov
  const s = r / 7;
  const dn = rayHit([x, y + 0.3, z], [0, -1, 0], RAY, 3);
  if (dn.b && dn.t < 3) decal('scorch', [x, y + 0.3 - dn.t, z], [0, 1, 0], 4.2 * s);
  let walls = 0;
  for (const d of [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]]) {
    const h = rayHit([x, y, z], d, RAY, 2.5 * s);
    if (!h.b || h.t >= 2.5 * s || walls >= 2) continue;
    const p = [x + d[0] * h.t, y, z + d[2] * h.t];
    decal('scorch', p, boxNormal(h.b, p), (3.4 - h.t) * s); walls++;
  }
}
// zásah do tela: striekanec, hmla, škvrny pod obeťou a kvapkanie (bleedFx)
function bloodHit(e, p, big) {
  burst(p, 0x9a0c0c, big ? 12 : 6, big ? 3.5 : 2.5, 0.11, 0.5, 12);
  burst(p, 0x5c0707, 3, 1.2, 0.2, 0.3, 4, 0.25);
  for (let i = 0; i < (big ? 3 : 1); i++) stain(e.x + rnd(-0.6, 0.6), e.y, e.z + rnd(-0.6, 0.6), rnd(0.1, 0.28));
  e.flashT = now;
  if (!e.isZombie) e.bleedFx = now + 6;
}
function explode(x, y, z, r = 7) {
  const s = r / 7;
  burst([x, y, z], 0xff9a3a, 16, 7 * s, 1.0 * s, 0.55, 3, 3.5 * s, true);
  burst([x, y, z], 0xfff1b0, 6, 3 * s, 1.6 * s, 0.25, 0, 2 * s, true);
  burst([x, y + 0.4, z], 0x4a4a4a, 10, 2.2 * s, 1.6 * s, 1.8, -1.2, 4 * s);
  burst([x, y, z], 0x2a2a2a, 10, 9 * s, 0.18, 0.9, 14);
  burst([x, y + 0.3, z], 0x8a8478, 14, 7 * s, 0.22, 1.1, 14); // úlomky omietky a betónu
  scorch(x, y, z, r);
  const d = me ? Math.hypot(me.x - x, me.y - y, me.z - z) : 50;
  sfx('boom', clamp(1.2 - d / 90, 0.1, 1.2) * Math.min(1, s + 0.2));
  const st = clamp(1.4 - d / (r * 1.6), 0, 1); // blízko výbuchu a bez múru medzi: omráči
  if (st > 0 && me?.alive && !me.inVeh && !covered(x, y, z, me.x, me.y + 1.5, me.z)) concuss(st);
  shake = Math.max(shake, clamp(1 - d / (30 * s), 0, 1));
}

// ---------- zbraň v ruke (vlastná scéna, aby nepreliezala stenami) ----------
const vmScene = new THREE.Scene();
const vmCam = new THREE.PerspectiveCamera(65, 1, 0.01, 10);
const vmHemi = new THREE.HemisphereLight(0xffffff, 0x555555, 2.2);
vmScene.add(vmHemi);
const vmSun = new THREE.DirectionalLight(0xffffff, 1.6);
vmSun.position.set(1, 2, 1);
vmScene.add(vmSun);
const vm = new THREE.Group();
vmScene.add(vm);
const vmFlash = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffc860, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
// modely zbraní z kvádrov, valcov a gúľ: [tvar, šírka/polomer, výška, dĺžka, x, y, z, materiál, sklon]; hlaveň mieri do -z, metre, počiatok pri rukoväti
const GM = { m: 0x26282c, b: 0x1b1c1f, w: 0x7a4a24, o: 0x4a5236, s: 0xb8bcc2, t: 0xc8a050, g: 0x3a3d42 };
const GUNS = {
  ak47: { len: 0.72, sight: 0.075, p: [
    ['b', .05, .07, .32, 0, 0, -.05, 'm'], ['b', .046, .02, .26, 0, .045, -.06, 'm'], ['b', .055, .06, .2, 0, -.005, -.32, 'w'], ['c', .016, 0, .2, 0, .04, -.32, 'w'],
    ['c', .011, 0, .28, 0, .01, -.56, 'm'], ['b', .012, .055, .015, 0, .045, -.64, 'm'], ['b', .02, .03, .03, 0, .06, -.1, 'm'],
    ['b', .034, .1, .06, 0, -.08, -.11, 'm', .15], ['b', .034, .09, .06, 0, -.16, -.085, 'm', .4], ['b', .034, .07, .06, 0, -.22, -.045, 'm', .65],
    ['b', .034, .1, .045, 0, -.08, .07, 'w', -.3], ['b', .042, .075, .26, 0, -.035, .27, 'w', .08]] },
  m16: { len: 0.82, sight: 0.115, p: [
    ['b', .05, .06, .2, 0, -.01, -.02, 'b'], ['b', .05, .05, .26, 0, .045, -.05, 'b'], ['b', .018, .012, .15, 0, .11, -.03, 'b'], ['b', .018, .04, .02, 0, .09, .04, 'b'], ['b', .018, .04, .02, 0, .09, -.1, 'b'],
    ['c', .03, 0, .3, 0, .04, -.33, 'b'], ['c', .01, 0, .22, 0, .04, -.59, 'm'], ['b', .012, .075, .02, 0, .075, -.5, 'b'], ['c', .013, 0, .05, 0, .04, -.72, 'm'],
    ['b', .03, .17, .06, 0, -.12, -.08, 'm', .12], ['b', .034, .1, .045, 0, -.08, .06, 'b', -.3], ['b', .045, .075, .27, 0, .01, .25, 'b']] },
  mp5: { len: 0.46, sight: 0.075, p: [
    ['c', .026, 0, .3, 0, .02, -.06, 'b'], ['b', .05, .06, .14, 0, -.015, -.24, 'b'], ['c', .012, 0, .1, 0, .02, -.36, 'm'], ['c', .012, 0, .12, 0, .055, -.25, 'b'],
    ['b', .012, .035, .012, 0, .065, -.3, 'b'], ['c', .016, 0, .03, 0, .065, .06, 'b'], ['b', .03, .16, .045, 0, -.11, -.08, 'm', .28], ['b', .034, .1, .045, 0, -.07, .05, 'b', -.3],
    ['b', .008, .015, .22, .022, .01, .2, 'm'], ['b', .008, .015, .22, -.022, .01, .2, 'm'], ['b', .05, .08, .02, 0, 0, .31, 'b']] },
  p90: { len: 0.3, sight: 0.1, p: [
    ['b', .06, .11, .5, 0, -.01, 0, 'g'], ['b', .05, .03, .33, 0, .06, .02, 't'], ['b', .03, .045, .1, 0, .075, -.17, 'b'], ['c', .012, 0, .07, 0, .02, -.28, 'm'],
    ['b', .05, .09, .06, 0, -.09, -.12, 'g', .25], ['b', .05, .1, .05, 0, -.09, -.02, 'g', -.2], ['b', .062, .13, .06, 0, -.02, .27, 'b']] },
  scorpion: { len: 0.4, sight: 0.085, p: [
    ['b', .05, .085, .3, 0, 0, -.04, 'g'], ['b', .03, .012, .28, 0, .048, -.04, 'b'], ['b', .05, .06, .1, 0, -.01, -.24, 'g'], ['c', .012, 0, .08, 0, .01, -.33, 'm'],
    ['b', .012, .03, .012, 0, .065, -.15, 'b'], ['b', .012, .03, .012, 0, .065, .07, 'b'], ['b', .03, .15, .05, 0, -.11, -.07, 'm', .18], ['b', .034, .1, .045, 0, -.08, .06, 'g', -.3],
    ['b', .01, .02, .2, .02, 0, .21, 'b'], ['b', .04, .09, .02, 0, -.01, .31, 'b']] },
  svd: { len: 1.0, sight: 0.1, p: [
    ['b', .045, .065, .3, 0, 0, -.05, 'm'], ['b', .05, .05, .26, 0, 0, -.33, 'w'], ['c', .01, 0, .5, 0, .01, -.7, 'm'], ['c', .014, 0, .06, 0, .01, -.97, 'm'], ['b', .01, .05, .015, 0, .04, -.9, 'm'],
    ['c', .022, 0, .3, 0, .095, -.05, 'b'], ['c', .028, 0, .06, 0, .095, -.21, 'b'], ['b', .03, .09, .07, 0, -.08, -.1, 'm', .2],
    ['b', .04, .03, .34, 0, .01, .28, 'w'], ['b', .04, .03, .3, 0, -.09, .28, 'w', -.2], ['b', .04, .13, .03, 0, -.04, .45, 'w']] },
  r870: { len: 0.82, sight: 0.05, p: [
    ['b', .05, .065, .26, 0, 0, -.04, 'm'], ['c', .012, 0, .56, 0, .015, -.44, 'm'], ['c', .014, 0, .42, 0, -.02, -.38, 'm'], ['b', .05, .05, .16, 0, -.02, -.36, 'w'],
    ['b', .01, .015, .01, 0, .035, -.71, 's'], ['b', .04, .08, .3, 0, -.04, .26, 'w', .12], ['b', .034, .07, .05, 0, -.05, .1, 'w', -.4]] },
  revolver: { len: 0.2, sight: 0.05, p: [
    ['b', .028, .055, .11, 0, 0, -.02, 's'], ['c', .024, 0, .045, 0, .005, -.02, 's'], ['c', .009, 0, .14, 0, .02, -.14, 's'], ['b', .008, .012, .14, 0, .035, -.14, 's'],
    ['b', .006, .014, .01, 0, .045, -.2, 's'], ['b', .03, .1, .04, 0, -.07, .04, 'w', -.35], ['b', .008, .02, .015, 0, .035, .04, 's']] },
  knife: { len: 0.2, sight: 0, p: [['b', .004, .03, .17, 0, 0, -.11, 's'], ['b', .004, .018, .04, 0, .004, -.21, 's', .3], ['b', .045, .012, .012, 0, 0, -.02, 'm'], ['c', .014, 0, .11, 0, 0, .04, 'b']] },
  rpg: { len: 0.6, sight: 0.09, p: [
    ['c', .042, 0, .95, 0, .02, -.08, 'g'], ['c', .055, 0, .1, 0, .02, .42, 'm'], ['c', .05, 0, .16, 0, .02, -.62, 'o'], ['c', .03, 0, .12, 0, .02, -.74, 'o'],
    ['b', .03, .1, .04, 0, -.07, -.05, 'w', -.2], ['b', .03, .09, .04, 0, -.07, -.25, 'w'], ['b', .012, .06, .012, 0, .085, -.2, 'm'], ['b', .05, .04, .3, 0, .02, .12, 'w']] },
  // ťažké guľomety: puzdro, dlhá hlaveň, schránka na pás, dvojnožka
  m249: { len: 0.95, sight: 0.09, p: [
    ['b', .06, .08, .42, 0, 0, -.02, 'g'], ['b', .05, .055, .34, 0, .01, -.36, 'g'], ['c', .011, 0, .42, 0, .015, -.74, 'm'], ['b', .07, .09, .11, 0, -.09, -.02, 'o'],
    ['b', .04, .1, .3, 0, -.01, .38, 'g'], ['b', .02, .03, .14, 0, .065, -.12, 'm'], ['b', .006, .09, .006, .03, -.07, -.62, 'm', .3], ['b', .006, .09, .006, -.03, -.07, -.62, 'm', -.3],
    ['b', .016, .035, .02, 0, .06, -.92, 'm'], ['b', .03, .1, .04, 0, -.08, .1, 'g', -.3]] },
  pkm: { len: 0.98, sight: 0.09, p: [
    ['b', .055, .085, .44, 0, 0, -.02, 'm'], ['b', .04, .05, .36, 0, .005, -.38, 'm'], ['c', .012, 0, .46, 0, .015, -.76, 'm'], ['b', .08, .11, .12, 0, -.1, -.02, 'o'],
    ['b', .04, .1, .3, 0, -.02, .38, 'w', .05], ['c', .02, 0, .05, 0, .02, -.99, 'm'], ['b', .006, .1, .006, .03, -.07, -.66, 'm', .3], ['b', .006, .1, .006, -.03, -.07, -.66, 'm', -.3],
    ['b', .016, .035, .02, 0, .06, -.9, 'm'], ['b', .03, .1, .04, 0, -.08, .1, 'w', -.3]] },
  m60: { len: 1.05, sight: 0.09, p: [
    ['b', .06, .09, .45, 0, 0, -.02, 'm'], ['b', .05, .06, .38, 0, .01, -.4, 'm'], ['c', .013, 0, .5, 0, .02, -.82, 'm'], ['b', .08, .1, .12, 0, -.1, -.02, 'o'],
    ['b', .042, .11, .32, 0, -.02, .4, 'w', .06], ['b', .02, .04, .12, 0, .07, -.1, 'm'], ['b', .006, .1, .006, .035, -.07, -.7, 'm', .3], ['b', .006, .1, .006, -.035, -.07, -.7, 'm', -.3],
    ['b', .03, .1, .04, 0, -.08, .1, 'w', -.3]] },
  mg42: { len: 0.95, sight: 0.09, p: [
    ['b', .06, .075, .4, 0, 0, -.02, 'g'], ['c', .04, 0, .5, 0, .01, -.42, 'g'], ['c', .012, 0, .12, 0, .012, -.78, 'm'], ['b', .07, .08, .1, 0, -.07, -.02, 'o'],
    ['b', .04, .1, .3, 0, -.02, .36, 'w'], ['b', .006, .1, .006, .03, -.06, -.5, 'm', .3], ['b', .006, .1, .006, -.03, -.06, -.5, 'm', -.3], ['b', .016, .03, .02, 0, .06, -.2, 'm']] },
  // ostreľovačky: dlhá hlaveň, optika, pažba
  m24: { len: 1.1, sight: 0.1, p: [
    ['b', .045, .065, .3, 0, 0, -.03, 'o'], ['c', .012, 0, .72, 0, .01, -.58, 'm'], ['c', .026, 0, .32, 0, .08, -.05, 'b'], ['c', .032, 0, .05, 0, .08, -.23, 'b'],
    ['b', .04, .09, .36, 0, -.02, .3, 'o'], ['b', .014, .03, .05, .04, .02, .02, 'm'], ['b', .04, .03, .3, 0, -.09, .28, 'o', -.2], ['b', .006, .09, .006, .02, -.07, -.8, 'm', .25], ['b', .006, .09, .006, -.02, -.07, -.8, 'm', -.25]] },
  awm: { len: 1.15, sight: 0.1, p: [
    ['b', .05, .07, .34, 0, 0, -.03, 'g'], ['c', .014, 0, .78, 0, .01, -.62, 'm'], ['c', .028, 0, .36, 0, .085, -.05, 'b'], ['c', .034, 0, .05, 0, .085, -.26, 'b'],
    ['b', .045, .1, .36, 0, -.02, .32, 'g'], ['c', .022, 0, .1, 0, .012, -1.03, 'm'], ['b', .014, .03, .05, .045, .02, .02, 'm'], ['b', .006, .1, .006, .025, -.07, -.85, 'm', .25], ['b', .006, .1, .006, -.025, -.07, -.85, 'm', -.25]] },
  m82: { len: 1.3, sight: 0.1, p: [
    ['b', .07, .09, .6, 0, 0, -.05, 'g'], ['c', .02, 0, .9, 0, .01, -.7, 'm'], ['b', .045, .05, .12, 0, .01, -1.2, 'm'], ['c', .03, 0, .4, 0, .105, -.05, 'b'], ['c', .036, 0, .05, 0, .105, -.28, 'b'],
    ['b', .06, .06, .1, 0, -.1, .0, 'o'], ['b', .05, .1, .3, 0, -.02, .4, 'g'], ['b', .008, .12, .008, .04, -.08, -.9, 'm', .3], ['b', .008, .12, .008, -.04, -.08, -.9, 'm', -.3]] },
  // raketomety (vyberá sa v menu): trubica, hlavica, zameriavač
  L_rpg: null,
  L_law: { len: 0.75, sight: 0.09, p: [['c', .035, 0, .9, 0, .02, -.05, 'o'], ['c', .042, 0, .06, 0, .02, -.52, 'g'], ['c', .042, 0, .06, 0, .02, .4, 'g'], ['b', .02, .05, .02, 0, .065, -.2, 'm'], ['b', .02, .04, .1, 0, -.04, -.15, 'g']] },
  L_pzf: { len: 1.0, sight: 0.1, p: [['c', .045, 0, 1.0, 0, .02, 0, 'g'], ['c', .07, 0, .22, 0, .02, -.62, 'o'], ['c', .05, 0, .1, 0, .02, .5, 'm'], ['b', .02, .06, .1, 0, .06, -.15, 'm'], ['b', .03, .1, .04, 0, -.07, -.1, 'g', -.2], ['b', .03, .09, .04, 0, -.07, -.3, 'g'], ['b', .05, .04, .3, 0, .02, .2, 'g']] },
  L_javelin: { len: 0.8, sight: 0.1, p: [['c', .05, 0, .85, 0, .02, 0, 'o'], ['b', .09, .09, .18, 0, .09, -.15, 'g'], ['c', .03, 0, .06, 0, .09, -.27, 'b'], ['b', .03, .1, .04, 0, -.07, -.05, 'm', -.2], ['b', .03, .09, .04, 0, -.07, -.3, 'm'], ['b', .05, .04, .25, 0, .02, .25, 'g']] },
  L_stinger: { len: 1.0, sight: 0.09, p: [['c', .035, 0, 1.05, 0, .02, 0, 'o'], ['c', .045, 0, .1, 0, .02, -.52, 'm'], ['b', .08, .1, .1, 0, -.07, -.1, 'g'], ['b', .012, .1, .02, .04, .09, -.15, 'm'], ['b', .03, .1, .04, 0, -.07, -.3, 'g'], ['b', .05, .04, .22, 0, .02, .25, 'g']] },
  grenade: { len: 0.05, sight: 0, p: [['s', .036, 0, 0, 0, 0, 0, 'o'],['c', .012, 0, .03, 0, .04, 0, 'm', 1.57], ['b', .012, .05, .02, .02, .03, 0, 'm']] },
};
// detaily navyše: lúčik so spúšťou pre všetky strelné zbrane a drobnosti podľa typu (úsťová brzda, záver, mieridlá…)
GUNS.L_rpg = GUNS.rpg;
const NO_TRIG = new Set(['p90', 'knife', 'grenade', 'rpg', 'L_rpg', 'L_law', 'L_pzf', 'L_javelin', 'L_stinger']);
const TRIGGER = [['b', .006, .006, .08, 0, -.048, 0, 'm'], ['b', .006, .03, .006, 0, -.036, -.04, 'm'], ['b', .005, .024, .008, 0, -.03, -.005, 's']];
const GUN_EXTRA = {
  ak47: [['c', .015, 0, .04, 0, .01, -.71, 'm'], ['b', .022, .045, .02, 0, .027, -.45, 'm'], ['b', .022, .014, .03, 0, .062, -.2, 'm'], ['b', .006, .02, .08, .027, .015, -.07, 's'], ['b', .02, .008, .012, .035, .015, -.04, 's'], ['b', .006, .02, .02, -.03, -.01, -.4, 's']],
  m16: [['b', .006, .022, .07, .027, .03, -.05, 's'], ['c', .008, 0, .02, .03, .04, .03, 'm'], ['c', .032, 0, .01, 0, .04, -.25, 'm'], ['c', .032, 0, .01, 0, .04, -.33, 'm'], ['c', .032, 0, .01, 0, .04, -.41, 'm']],
  mp5: [['b', .006, .02, .06, .028, .02, -.05, 's'], ['c', .007, 0, .03, -.02, .055, -.27, 'm'], ['c', .014, 0, .012, 0, .07, .06, 'm']],
  scorpion: [['b', .02, .006, .06, 0, .056, -.05, 's']],
  svd: [['b', .02, .04, .02, 0, .06, .02, 'b'], ['b', .02, .04, .02, 0, .06, -.12, 'b']],
  r870: [['b', .006, .02, .07, .027, .01, -.05, 's']],
};
const gunMat = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 40 });
// ďalšie zbrane (podľa skutočných): model je z podobnej zbrane v inej farbe (pal = náhrada farieb)
Object.assign(W, {
  scar: { n: 'FN SCAR-H', s: 'SCAR', dmg: 38, head: 2.1, leg: 0.75, rate: 0.1, mag: 20, rel: 2.5, hip: 0.022, ads: 0.003, move: 0.014, pel: 1, rec: 0.018, zoom: 1.5, spd: 0.96, v: 715, fall: [45, 150, 0.75], pen: 0.75, snd: 'ar' },
  g36: { n: 'HK G36C', s: 'G36', dmg: 23, head: 2.1, leg: 0.75, rate: 0.075, mag: 30, rel: 2.1, hip: 0.018, ads: 0.003, move: 0.011, pel: 1, rec: 0.009, zoom: 1.5, spd: 1.01, v: 920, fall: [35, 130, 0.72], pen: 0.55, snd: 'ar' },
  aug: { n: 'Steyr AUG', s: 'AUG', dmg: 26, head: 2.1, leg: 0.75, rate: 0.083, mag: 30, rel: 2.3, hip: 0.018, ads: 0.0028, move: 0.011, pel: 1, rec: 0.009, zoom: 1.8, spd: 1, v: 970, fall: [40, 150, 0.75], pen: 0.6, snd: 'ar' },
  ump45: { n: 'HK UMP-45', s: 'UMP', dmg: 25, head: 1.8, leg: 0.8, rate: 0.092, mag: 25, rel: 2, hip: 0.021, ads: 0.007, move: 0.006, pel: 1, rec: 0.008, zoom: 1.2, spd: 1.07, v: 280, fall: [14, 45, 0.55], pen: 0.35, snd: 'smg' },
  vector: { n: 'KRISS Vector', s: 'VEC', dmg: 17, head: 1.7, leg: 0.8, rate: 0.052, mag: 25, rel: 1.8, hip: 0.024, ads: 0.008, move: 0.005, pel: 1, rec: 0.006, zoom: 1.2, spd: 1.1, v: 290, fall: [12, 40, 0.55], pen: 0.3, snd: 'smg' },
  spas12: { n: 'Franchi SPAS-12', s: 'SPAS', dmg: 14, head: 1.3, leg: 0.8, rate: 0.5, mag: 8, rel: 3.2, hip: 0.07, ads: 0.05, move: 0, pel: 8, rec: 0.06, zoom: 1.15, spd: 1.02, v: 400, fall: [8, 25, 0.3], pen: 0.1, snd: 'shotgun' },
  m14: { n: 'M14 EBR', s: 'M14', dmg: 62, head: 2.4, chest: 1.3, leg: 0.8, rate: 0.22, mag: 20, rel: 2.8, hip: 0.05, ads: 0.002, move: 0.03, pel: 1, rec: 0.035, zoom: 3, spd: 0.94, v: 850, fall: [80, 250, 0.85], pen: 0.85, snd: 'sniper' },
});
GUNS.scar = { ...GUNS.ak47, pal: { w: 0x5b4a30, m: 0x8a7a55, b: 0x6a5c3e } };
GUNS.g36 = { ...GUNS.m16, pal: { b: 0x34382e, m: 0x555a4a } };
GUNS.aug = { ...GUNS.p90, pal: { g: 0x4c5a3a, b: 0x2d3a28, t: 0x8a9a6a } };
GUNS.ump45 = { ...GUNS.mp5, pal: { b: 0x5a5648, m: 0x6d6a5a } };
GUNS.vector = { ...GUNS.scorpion, pal: { g: 0x1d1e20, m: 0x3a3c40 } };
GUNS.spas12 = { ...GUNS.r870, pal: { w: 0x2a2a2c, m: 0x3a3a3e } };
GUNS.m14 = { ...GUNS.svd, pal: { w: 0x8a5a2a, m: 0x2f3236, b: 0x23252a } };
WKEYS.splice(0, WKEYS.length, 'ak47', 'scar', 'm16', 'g36', 'aug', 'mp5', 'ump45', 'p90', 'vector', 'scorpion', 'r870', 'spas12', 'm249', 'pkm', 'm60', 'mg42', 'svd', 'm14', 'm24', 'awm', 'm82');
if (!WKEYS.includes(cfg.weapon)) cfg.weapon = 'ak47';
if (!['zombie', 'tdm', 'coop'].includes(cfg.mode)) cfg.mode = 'zombie'; // zostali len Horda, Tímy a Švagri
if (cfg.mode === 'zombie' && !MAPS[cfg.map]?.zombie) cfg.map = 'komenskeho';
// miniatúra zbrane zo strany (kreslí sa z kvádrov modelu), uložená ako obrázok
const ICONS = {};
function weaponIcon(k) {
  if (k === 'rpg') k = 'L_rpg';
  if (ICONS[k]) return ICONS[k];
  const G = GUNS[k] || GUNS.ak47, c = document.createElement('canvas'), W_ = 96, H_ = 36;
  c.width = W_; c.height = H_;
  const g = c.getContext('2d'), rects = [];
  let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
  for (const [s, w, h, d, x, y, z, m, rx] of G.p) {
    const L = s === 'b' ? d : s === 'c' ? d : w * 2, T = s === 'b' ? h : s === 'c' ? w * 2 : w * 2, cu = -z, cv = -y;
    rects.push([cu, cv, L, T, m, rx || 0]);
    u0 = Math.min(u0, cu - L / 2); u1 = Math.max(u1, cu + L / 2); v0 = Math.min(v0, cv - T / 2); v1 = Math.max(v1, cv + T / 2);
  }
  const sc = Math.min((W_ - 6) / (u1 - u0), (H_ - 6) / (v1 - v0)), ox = (W_ - (u1 - u0) * sc) / 2 - u0 * sc, oy = (H_ - (v1 - v0) * sc) / 2 - v0 * sc;
  for (const [cu, cv, L, T, m, rx] of rects) {
    const col = '#' + ((G.pal?.[m] ?? GM[m]) | 0x1000000).toString(16).slice(1);
    g.save(); g.translate(cu * sc + ox, cv * sc + oy); if (rx) g.rotate(-rx); g.fillStyle = col; g.fillRect(-L * sc / 2, -T * sc / 2, Math.max(1, L * sc), Math.max(1, T * sc)); g.restore();
  }
  return (ICONS[k] = c.toDataURL());
}
const slotKeys = () => [me?.primary || cfg.weapon, 'revolver', 'knife', 'grenade', 'L_' + (me?.lk || cfg.launcher || 'rpg')];
function slotIcons() { // malé ikony zbraní pod 1–5 namiesto textu (nezakrývajú zbraň)
  slotKeys().forEach((k, i) => { const el = $('w' + i), key = k; if (el.dataset.k !== key) { el.dataset.k = key; el.innerHTML = `<i>${i + 1}</i><img alt="" src="${weaponIcon(key)}">`; } });
}
const gunKey = (k, lk) => (k === 'rpg' ? 'L_' + (lk && lk !== 'rpg' ? lk : 'rpg') : k);
function gunModel(k, lk) {
  k = gunKey(k, lk);
  const kk = GUNS[k] ? k : 'ak47', G = GUNS[kk], g = new THREE.Group(), bins = [];
  for (const [s, w, h, d, x, y, z, m, rx] of G.p.concat(NO_TRIG.has(kk) ? [] : TRIGGER, GUN_EXTRA[kk] || [])) {
    const geo = s === 'b' ? new THREE.BoxGeometry(w, h, d) : s === 'c' ? new THREE.CylinderGeometry(w, w, d, 10) : new THREE.SphereGeometry(w, 10, 8);
    if (s === 'c') geo.rotateX(Math.PI / 2);
    if (rx) geo.rotateX(rx);
    geo.translate(x, y, z);
    bins.push(colGeo(geo, G.pal?.[m] ?? GM[m]));
  }
  // celá zbraň je jedna sieť s farbami vo vrcholoch = jedno vykreslenie
  g.add(new THREE.Mesh(mergeGeometries(bins), gunMat));
  bins.forEach((x) => x.dispose());
  return g;
}
let vmSight = 0.05;
function buildVM(k) {
  vm.clear(); if (me) slotIcons();
  const G = GUNS[gunKey(k, me?.lk)] || GUNS.ak47, gun = gunModel(k, me?.lk), glove = new THREE.MeshLambertMaterial({ color: 0x222222 });
  gun.scale.setScalar(0.62);
  vm.add(gun);
  const hand = (x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.14), glove); b.position.set(x, y, z); vm.add(b); };
  const sleeve = new THREE.MeshLambertMaterial({ color: 0x4a5236 }), arm = (a, b) => vm.add(new THREE.Mesh(limbGeo(a, b, 0.075), sleeve));
  hand(0, -0.06, 0.05); arm([0.01, -0.07, 0.1], [0.12, -0.2, 0.42]); // predlaktia v rukávoch
  if (G.len > 0.35) { hand(0, -0.045, -G.len * 0.3); arm([-0.01, -0.06, -G.len * 0.3 + 0.04], [-0.24, -0.2, 0.3]); }
  vmSight = G.sight * 0.62;
  vmFlash.position.set(0, 0.012, -G.len * 0.62 - 0.03);
  vmFlash.scale.setScalar(0.22);
  vm.add(vmFlash);
}

// ---------- streľba ----------
// čupiaci hráč je o CR nižší: hlava a trup klesnú, nohy sa skrátia
const cr = (e) => (e.crouch ? CR : 0);
const hs = (e) => (e.isZombie ? (ZK[e.zk] || ZK[0])[4] : 1); // zásahové boxy rastú s veľkosťou zombíka (obor, titan)
const hy = (e) => hs(e) * (e.isZombie && e.zk === 7 ? 0.55 : 1); // plazivec je nízko pri zemi
const lo = (e) => (e.lim & 4 ? 0.82 * hs(e) : 0); // zombík bez nôh: trup leží na zemi
const headBox = (e) => { const s = hs(e), y = hy(e), l = lo(e); return { min: [e.x - 0.18 * s, e.y + (1.45 - cr(e)) * y - l, e.z - 0.18 * s], max: [e.x + 0.18 * s, e.y + (1.82 - cr(e)) * y - l, e.z + 0.18 * s] }; };
const bodyBox = (e) => { const s = hs(e), y = hy(e), l = lo(e); return { min: [e.x - 0.32 * s, e.y + (0.8 - cr(e) * 0.6) * y - l, e.z - 0.32 * s], max: [e.x + 0.32 * s, e.y + (1.45 - cr(e)) * y - l, e.z + 0.32 * s] }; };
const NOBOX = { min: [0, -99, 0], max: [0, -99, 0] };
const legBox = (e) => { if (lo(e)) return NOBOX; const s = hs(e), y = hy(e); return { min: [e.x - 0.26 * s, e.y, e.z - 0.26 * s], max: [e.x + 0.26 * s, e.y + (0.8 - cr(e) * 0.6) * y, e.z + 0.26 * s] }; };

// lúč: mapa, nepriateľskí vojaci (hlava/telo) a vozidlá (prázdne aj nepriateľské; vlastné vozidlo strelca sa preskočí)
function castShot(o, d, shooter, maxT = 300, skipVid = shooter.inVeh || shooter.ride, skip = null) { // skip = koho už guľka prestrelila
  const mh = rayHit(o, d, RAY, maxT);
  let best = mh.t, ent = null, head = false, veh = null, leg = false;
  for (const e of ents.values()) {
    if (!e.alive || e.inVeh || e === shooter || skip?.has(e.id) || (e.team === shooter.team && !match.ff)) continue; // friendly fire: aj svojich
    if (Math.abs(e.x - o[0]) > maxT + 1 || Math.abs(e.z - o[2]) > maxT + 1) continue;
    let t = rayBox(o, d, headBox(e), best);
    if (t >= 0 && t < best) { best = t; ent = e; head = true; leg = false; }
    t = rayBox(o, d, bodyBox(e), best);
    if (t >= 0 && t < best) { best = t; ent = e; head = false; leg = false; }
    t = rayBox(o, d, legBox(e), best);
    if (t >= 0 && t < best) { best = t; ent = e; head = false; leg = true; }
  }
  for (const v of vehicles.values()) {
    if (!v.alive || v.id === skipVid) continue;
    const dr = v.driver && ents.get(v.driver);
    if (dr && dr.team === shooter.team && !match.ff) continue;
    const t = rayBox(o, d, vehBox(v), best);
    if (t >= 0 && t < best) { best = t; veh = v; ent = null; head = false; }
  }
  const point = [o[0] + d[0] * best, o[1] + d[1] * best, o[2] + d[2] * best];
  let zone = head ? 'head' : leg ? 'leg' : 'body';
  if (ent && zone === 'body') { // trup: bok = ruka (strana podľa natočenia postavy), horná časť = hruď
    const lat = (point[0] - ent.x) * Math.cos(ent.yaw) - (point[2] - ent.z) * Math.sin(ent.yaw);
    zone = Math.abs(lat) > 0.21 * hs(ent) ? (lat < 0 ? 'armL' : 'armR') : point[1] - ent.y - lo(ent) > (1.15 - cr(ent) * 0.8) * hy(ent) ? 'chest' : 'body';
  }
  return { t: best, ent, head, leg, zone, veh, box: ent || veh ? null : mh.b, point };
}
function jitter(d, s) {
  const v = [d[0] + (Math.random() - 0.5) * 2 * s, d[1] + (Math.random() - 0.5) * 2 * s, d[2] + (Math.random() - 0.5) * 2 * s];
  const l = Math.hypot(v[0], v[1], v[2]);
  return [v[0] / l, v[1] / l, v[2] / l];
}
const tmpV = new THREE.Vector3();
function muzzleOf(e) {
  if (e === me) tmpV.set(0.18, -0.16, -0.7).applyQuaternion(camera.quaternion).add(camera.position);
  else { tmpV.set(0.06, 0.04, -0.85); e.view.arms.localToWorld(tmpV); }
  return [tmpV.x, tmpV.y, tmpV.z];
}

// hluk: výstrel (a výbuch) zobudí zombíkov v okolí, tí zrýchlia; kto strieľa potichu (nôž, hodené veci), nechá horde pokoj
const LOUD = { svd: 130, m24: 130, awm: 140, m82: 150, r870: 95, spas12: 95, m249: 110, pkm: 110, m60: 110, mg42: 115 };
let noiseHint = false;
function alertZombies(x, z, r) {
  for (const q of ents.values()) if (q.isZombie && q.alive && Math.hypot(q.x - x, q.z - z) < r) q.alert = now + 8;
}
function noise(e, r) {
  if (match.mode !== 'zombie') return;
  if (role === 'guest') { if (e === me) send({ t: 'noise', x: r2(e.x), z: r2(e.z), r }); }
  else alertZombies(e.x, e.z, r);
  if (e === me && !noiseHint && r >= 75) { noiseHint = true; pop('🔊 STREĽBA LÁKA ZOMBÍKOV'); }
}
function fire(e, dir, extra = 0) {
  const w = W[e.weapon];
  if (!e.alive || e.reloadEnd || now < e.nextShot) return false;
  if (e.ammo <= 0) { if (e !== me || cfg.autoReload) reload(e); return false; } // hráč s vypnutým automatickým prebíjaním nabíja sám
  const isMe = e === me, o = eye(e);
  if (isMe) shotsRow = now - e.lastShot < w.rate * 1.6 ? shotsRow + 1 : 0; // koľký výstrel v dávke
  e.nextShot = now + w.rate * (isMe && has('koleso') ? 0.65 : 1); e.ammo--; e.lastShot = now;
  const spread = (e.crouch ? 0.6 : 1) * (isMe ? bloom : 0) + (e.crouch ? 0.6 : 1) * ((isMe ? lerp(w.hip, w.ads, adsT) : w.hip * 0.5) + (e.moving ? w.move : 0) + (e.onGround ? 0 : 0.04)) * (isMe ? (has('piko') ? 1.7 : 1) * (has('trava') ? 0.55 : 1) : 1) + extra;
  const dirs = [];
  for (let i = 0; i < w.pel; i++) dirs.push(jitter(dir, spread).map((v) => Math.round(v * 1e4) / 1e4));
  shootBullets(e, e.weapon, o, dirs, true);
  shotFx(e, [], null, e.weapon);
  if (!e.isZombie) noise(e, LOUD[e.weapon] || 75);
  if (isMe) {
    // spätný ráz: prvé rany presné, dávka stúpa a ťahá do strany, rozptyl rastie; po streľbe sa hlaveň sčasti vráti
    const rc = w.rec * (has('trava') ? 0.35 : 1) * (me.crouch ? 0.75 : 1), n = Math.min(shotsRow, 8), up = rc * (1 - adsT * 0.5) * (1 + n * 0.08);
    me.pitch = Math.min(1.45, me.pitch + up); recBack += up * 0.55;
    me.yaw += (Math.random() - 0.5) * rc * 0.5 + Math.sin(shotsRow * 0.9) * rc * 0.2 * Math.min(1, n / 3);
    bloom = Math.min(0.045, bloom + rc * 0.25);
    vmKick = 1;
  }
  if (e.ammo === 0 && (e !== me || cfg.autoReload)) reload(e);
  send({ t: 'f', id: e.id, w: e.weapon, o: o.map(r2), d: dirs.slice(0, 4) });
  return true;
}

// --- balistika: guľka letí svojou rýchlosťou, klesá, slabne s diaľkou a prestrelí drevo, lístie či tenký plech ---
const bullets = [];
const bulletGeo = new THREE.BoxGeometry(0.03, 0.03, 1), bulletPool = [];
const bulletMat = new THREE.MeshBasicMaterial({ color: 0xffe6a0, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
function shootBullets(e, wk, o, dirs, local) {
  const w = W[wk];
  if (!w?.v) return;
  const a = muzzleOf(e);
  for (const d of dirs) {
    let m = bulletPool.pop(); // stopy guliek sa recyklujú, žiadne nové objekty pri každom výstrele
    if (!m) { m = new THREE.Mesh(bulletGeo, bulletMat); scene.add(m); }
    m.visible = false;
    bullets.push({ x: o[0], y: o[1], z: o[2], vx: d[0] * w.v, vy: d[1] * w.v, vz: d[2] * w.v, by: e.id, wk, k: 1, pen: 0, dist: 0, life: 1.5, local, m, a });
  }
}
function tickBullets(dt) {
  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i], w = W[b.wk], sh = ents.get(b.by) || { team: '?' };
    b.vy -= 9.81 * dt;
    b.life -= dt;
    const sx = b.vx * dt, sy = b.vy * dt, sz = b.vz * dt, len = Math.hypot(sx, sy, sz), d = [sx / len, sy / len, sz / len];
    let o = [b.x, b.y, b.z], left = len, dead = b.life <= 0;
    while (!dead && left > 0) {
      const h = b.local ? castShot(o, d, sh, left, undefined, b.skip) : { t: rayHit(o, d, RAY, left).t };
      if (h.t >= left) break;
      const far = b.dist + (len - left) + h.t, F = w.fall, fm = far <= F[0] ? 1 : far >= F[1] ? F[2] : lerp(1, F[2], (far - F[0]) / (F[1] - F[0])), dmg = w.dmg * fm * b.k * (b.by === me?.id ? dmgMul : 1);
      if (h.ent) {
        const dm = dmg * zoneMul(w, h.zone) * (h.ent?.zk === 4 ? (h.zone === 'head' ? 1.7 : 0.8) : 1); // titan: slabé miesto je hlava
        bloodHit(h.ent, h.point, h.head);
        const bh = rayHit(h.point, d, RAY, 2.5); // krv vystrekne na stenu za zasiahnutým
        if (bh.b && bh.t < 2.5) { const q = [h.point[0] + d[0] * bh.t, h.point[1] + d[1] * bh.t, h.point[2] + d[2] * bh.t]; decal('splat', q, boxNormal(bh.b, q), rnd(0.45, 0.9) * (h.head ? 1.4 : 1)); }
        h.ent.imp = [d[0] * 2.5, 1, d[2] * 2.5]; h.ent.impT = now; // telo padne v smere guľky
        if (b.by === me?.id) hitMark(h.head, h.ent.hp - dm <= 0);
        if (h.head && h.ent.isZombie && h.ent.hp - dm <= 0) h.ent.headless = true; // strelec vidí ustrelenú hlavu hneď
        hitEnt(h.ent, dm, b.by, h.head, b.wk, h.zone);
        const keep = (w.pen || 0) * 0.6; // puška prestrelí telo a trafí aj toho za ním (slabšie), samopal a brokovnica nie
        if (keep < 0.25 || b.pen >= 2) dead = true;
        else { b.k *= keep; b.pen++; (b.skip ||= new Set()).add(h.ent.id); o = [h.point[0] + d[0] * 0.05, h.point[1] + d[1] * 0.05, h.point[2] + d[2] * 0.05]; left -= h.t + 0.05; }
      } else if (h.veh) { if (b.by === me?.id) hitMark(false, false); hitVeh(h.veh, dmg, b.by, b.wk, false); burst(h.point, 0xffe08a, 3, 3, 0.07, 0.2, 9, 0, true); dead = true; }
      else {
        const box = h.box || rayHit(o, d, RAY, left).b, kind = box?.k, p = [o[0] + d[0] * h.t, o[1] + d[1] * h.t, o[2] + d[2] * h.t];
        if (box?.npc) { burst(p, 0x8a1010, 6, 3, 0.08, 0.35, 9); npcHit(box.npc); dead = true; break; }
        burst(p, IMPACT[kind] || 0xb8b0a0, 5, 3, 0.08, 0.35, 9, 0, IMPACT[kind] === 0xffe08a);
        burst(p, 0x9a948a, 2, 0.5, 0.18, 0.55, -0.5, 0.7); // obláčik prachu
        if (box && !canBreak(box) && !PEN[kind]) decal('hole', p, boxNormal(box, p), 0.16); // diera ostane v stene (nie v lístí, plechu či debne)
        if (b.local) damageBox(box, dmg, true);
        const keep = (PEN[kind] || 0) * w.pen;
        if (!box || keep < 0.12 || b.pen >= 2) { dead = true; break; }
        b.k *= keep; b.pen++; // prestrel: pokračuj za prekážkou so slabšou guľkou
        const ex = rayExit(p, d, box) + 0.02;
        o = [p[0] + d[0] * ex, p[1] + d[1] * ex, p[2] + d[2] * ex];
        left -= h.t + ex;
      }
    }
    if (dead) { b.m.visible = false; bulletPool.push(b.m); bullets.splice(i, 1); continue; }
    b.x += sx; b.y += sy; b.z += sz; b.dist += len;
    const tail = Math.min(b.dist, len * 0.9, 14); // svetelná stopa za guľkou
    b.m.visible = b.dist > 2;
    b.m.position.set(b.x - d[0] * tail / 2, b.y - d[1] * tail / 2, b.z - d[2] * tail / 2);
    b.m.lookAt(b.x, b.y, b.z);
    b.m.scale.set(1, 1, tail);
  }
}
function clearBullets() { for (const b of bullets) { b.m.visible = false; bulletPool.push(b.m); } bullets.length = 0; for (const s of stains) s.m.visible = false; }

// nôž: úder na 2,3 m pred seba, do chrbta zabíja na jednu ranu
function melee(e) {
  if (!e.alive || now < e.nextShot) return;
  e.nextShot = now + W.knife.rate;
  vmKick = 1.6; sfx('knife');
  let best = null, bd = 2.3;
  for (const t of ents.values()) {
    if (!t.alive || t.inVeh || t.team === e.team) continue;
    const dx = t.x - e.x, dz = t.z - e.z, d = Math.hypot(dx, dz);
    if (d < bd && Math.abs(t.y - e.y) < 1.6 && Math.abs(angDiff(e.yaw, Math.atan2(-dx, -dz))) < 0.8) { bd = d; best = t; }
  }
  if (!best) return;
  const back = Math.abs(angDiff(best.yaw, e.yaw)) < 1; // obeť pozerá rovnakým smerom = som za ňou
  bloodHit(best, [best.x, best.y + 1.2, best.z], true);
  if (e === me) hitMark(false, best.hp <= (back ? 150 : 65));
  hitEnt(best, back ? 150 : W.knife.dmg, e.id, false, 'knife');
}
// granát: 2 kusy na život, odráža sa, vybuchne po 2,5 s
function throwNade(e) {
  if (!e.alive || now < e.nextShot || !(e.nades > 0)) return;
  e.nades--; e.nextShot = now + W.grenade.rate;
  const N = NADE[e.gk] || NADE.frag, a = eye(e), fan = N.vw === 'nmini' ? [-0.12, 0, 0.12] : [0]; // mini: tri naraz do vejára
  for (const off of fan) {
    const d = dirOf(e.yaw + off, e.pitch + 0.12), vel = d.map((v) => r2(v * 19));
    launch(N.vw, a, vel, e.id, null, true);
    send({ t: 'p', k: N.vw, a: a.map(r2), d: vel, by: e.id });
  }
  vmKick = 1.2;
}
// raketomet: 2 rakety na život, letí rovno a mierne klesá, výbuch ničí aj vozidlá
function fireRpg(e) {
  if (!e.alive || now < e.nextShot || !(e.rockets > 0)) return;
  const L = LNCH[e.lk] || LNCH.rpg, dir = dirOf(e.yaw, e.pitch);
  let tg = null;
  if (L.hom) { // Javelin a Stinger potrebujú zamerať vozidlo: zameriavač v strede obrazovky
    tg = lockTarget({ x: e.x, y: e.y + 1.6, z: e.z }, e, dir, L.hom)?.id || null;
    if (!tg) { if (e === me && now > (me.noLk || 0)) { me.noLk = now + 1; toast(L.hom === 'air' ? 'Stinger: zameraj lietadlo' : 'Javelin: zameraj vozidlo'); } return; }
  }
  e.rockets--; e.nextShot = now + L.rate;
  const a = eye(e), vel = dir.map((v) => r2(v * VW[L.vw].proj[0]));
  launch(L.vw, a, vel, e.id, null, true, tg);
  send({ t: 'p', k: L.vw, a: a.map(r2), d: vel, by: e.id, tg: tg || undefined });
  if (e === me) { vmKick = 2.5; shake = Math.max(shake, 0.25); }
}
function selectSlot(i) {
  if (!me?.alive || me.inVeh) return;
  if (i === me.slot) { if (i === 0 && now < pw.guns) cycleGun(); return; }
  me.ammoBy[me.weapon] = me.ammo;
  me.slot = i;
  me.weapon = i === 0 ? me.primary : SLOTS[i];
  me.ammo = me.ammoBy[me.weapon] ?? W[me.weapon].mag;
  me.reloadEnd = 0; me.nextShot = now + 0.35; adsT = 0; input.ads = false;
  buildVM(me.weapon);
  sfx('reload', 0.5);
  for (let k = 0; k < 5; k++) $('w' + k).classList.toggle('sel', k === i);
}
function shotFx(e, ends, start, w) {
  const a = start || muzzleOf(e);
  for (let i = 0; i < Math.min(3, ends.length); i++) { tracer(a, ends[i]); burst(ends[i], 0xffd27a, 2, 2.5, 0.07, 0.2, 9); }
  if (e !== me || start) burst(a, 0xffc060, 1, 0, 0.6, 0.06, 0, 0, true);
  if (W[w]) { burst(a, 0x9a9a9a, 1, 0.4, 0.1, 0.35, -0.6, 0.45); burst(a, 0xd4aa50, 1, 1.6, 0.035, 0.6, 10); } // dym z hlavne a nábojnica
  sfx((W[w] || VW[w] || W.ak47).snd, e === me ? 0.9 : distVol(a[0], a[2], 0.6));
}
function reload(e) {
  if (!e || !e.alive || e.inVeh || e.reloadEnd || e.ammo >= W[e.weapon].mag) return;
  e.reloadEnd = now + W[e.weapon].rel * (e === me ? perk.rel * (has('piko') ? 0.5 : 1) : 1);
  if (e === me) sfx('reload');
}

// zásah: obeť spracuje vždy ten, kto ju vlastní (hostiteľ boty a seba, hosť seba)
function hitEnt(t, dmg, by, head, w, zone) {
  if (owns(t)) applyHit(t, dmg, by, head, w, zone);
  else send({ t: 'h', id: t.id, d: Math.round(dmg), by, hd: head ? 1 : 0, w, z: zone, i: now - (t.impT ?? -9) < 0.05 ? t.imp.map(r2) : undefined }); // i = smer odhodenia
}
// zombík príde o ruku alebo nohy, keď do nich dostane dosť (veľa rán alebo jednu silnú); bez rúk slabšie udiera, bez nôh sa plazí
const LIMB = { armL: 1, armR: 2, leg: 4 };
function limbHit(e, dmg, zone) {
  const bit = LIMB[zone];
  if (!bit || e.lim & bit || e.zk === 4 || (bit === 4 && e.zk === 7)) return; // titan je priveľký, plazivec sa už plazí
  e.limD ||= {}; e.limD[zone] = (e.limD[zone] || 0) + dmg;
  const mhp = e.mhp || 100;
  if (e.limD[zone] < mhp * (bit === 4 ? 0.4 : 0.3) && dmg < mhp * 0.25) return;
  e.lim |= bit;
  if (bit === 4) e.zspd *= 0.4; else e.zdmg *= 0.6;
  limbView(e);
}
function applyHit(e, dmg, by, head, w, zone) {
  if (!e.alive || now < e.spawnProt || (e === me && now < pw.god)) return; // nesmrteľnosť
  const att = ents.get(by);
  if (e === me && has('morf')) dmg *= 0.4;
  if (e === me && armor) dmg *= 0.6;
  if (e === me) dmg *= perk.arm;
  if (e.npc) dmg *= 0.5; // preživší vydržia dvakrát viac, nech sprevádzanie nie je lotéria
  if (e.isZombie && e.zk === 6 && W[w]?.v && !head) dmg *= 0.35; // pancierník: guľky do tela odrazí vesta, platí hlava a výbuchy
  e.hp -= dmg; e.lastHurt = now;
  if (now - e.flashT > 0.05) bloodHit(e, [e.x, e.y + 1.2, e.z], head); // rana od súpera cez sieť alebo od výbuchu: krv vidí aj tento hráč
  if (e.isZombie) { // zásah zombíka pribrzdí a odsotí (obor a boss sa takmer nepohnú); hlava ustrelená pri smrteľnej rane do hlavy
    const S = (ZK[e.zk] || ZK[0])[4], f = clamp(dmg / 50, 0.15, 1.6) / (S * S);
    e.stag = now + 0.15 + 0.25 * Math.min(1, f);
    if (now - (e.impT ?? -9) < 0.15 && !VW[w]?.proj) { e.kx += e.imp[0] * f; e.kz += e.imp[2] * f; }
    if (head && e.hp <= 0) e.headless = true;
    limbHit(e, dmg, zone); // aj smrteľná rana do ruky ju odtrhne
  } else if (att?.isZombie && w === 'zombie') { // zombík ťa chytí a sotí: na chvíľu spomalíš
    const dx = e.x - att.x, dz = e.z - att.z, d = Math.hypot(dx, dz) || 1;
    e.grabT = now + 0.5; e.kx += (dx / d) * 3; e.kz += (dz / d) * 3;
  }
  if (!e.isZombie && dmg >= 12 && w !== 'fall') { // poriadna rana krváca: 6 s uberá život, zastaví ju lekárnička (pád nie)
    if (e === me && e.hp > 0 && !(now < e.bleed)) pop('🩸 KRVÁCAŠ');
    e.bleed = e.bleedFx = now + 6;
  }
  if (e === me) hurtFx(att);
  if (e.isBot && att && att.alive) { e.target = att; e.goal = [att.x, att.z]; e.path = null; e.repath = 0; }
  if (e.hp > 0) return;
  e.hp = 0; e.alive = false; e.respawnAt = e.isZombie || e.reinf ? Infinity : now + (match.mode === 'zombie' ? 20 : 3.5); e.inVeh = null; e.ride = null; e.killedBy = [by, w]; // kto a čím (na ladenie); posily sa neoživujú
  if (e.isZombie && e.zk === 5) zBoom(e, by); // výbušák zastrelený hráčom vybuchne a zraní zombíkov okolo
  if (e.isZombie && e.zk === 4 ) dropCrate([e.x, e.z], Math.random() < 0.5 ? 'atom' : 'dron'); // z titana padne atómovka alebo dron
  if (e === me) { showDeath(att, w); armor = false; }
  const m = { v: e.id, k: by, w, hd: head ? 1 : 0 };
  if (role === 'guest') send({ t: 'k', ...m }); else onKill(m);
}
// skóre počíta hostiteľ a rozosiela ho hosťovi
function onKill(m) {
  const v = ents.get(m.v), k = ents.get(m.k);
  if (v) { v.deaths++; v.streak = 0; }
  if (k && k !== v && !(v && k.team === v.team)) { k.kills++; k.streak++; if (match.mode === 'gun' && owns(k)) setGun(k); } // zabitie spoluhráča (friendly fire) sa nepočíta
  if (role === 'host') send({ t: 'K', v: m.v, k: m.k, w: m.w, hd: m.hd });
  if (v && me && !v.isZombie) { // zombíkov je priveľa, do výpisu idú len hráči
    const cls = (e) => (e.team === me.team ? 'fa' : 'fb');
    feed(`${k && k !== v ? `<span class="${cls(k)}">${esc(k.name)}</span>` : ''}<span class="fw">${m.hd ? '🎯 ' : ''}${esc(wShort(m.w))}</span><span class="${cls(v)}">${esc(v.name)}</span>`);
  }
  let total = 0;
  for (const e of ents.values()) total += e.kills;
  if (total === 1 && k && k !== v && match.mode !== 'zombie') pop('PRVÁ KRV · ' + k.name);
  if (v?.isZombie && k === me) { missionKill(m); if (v.zk === 4) quip('titan'); else if (k.streak > 0 && k.streak % 15 === 0) quip('streak'); navigator.vibrate?.(m.hd ? 30 : 12); }
  if (v?.isZombie && k === me && Math.random() < 0.1) dropBag(v.x, v.z); // zombík občas pustí batoh
  if (k && k === me && v !== me && v?.team !== me.team) onMyKill(m);
  checkEnd();
}
// misia vlny (každá druhá vlna): voliteľný cieľ za hotovosť a XP; počíta ho každý hráč u seba, výber je podľa čísla vlny (rovnaký u všetkých)
const WM = { w: 0, type: '', n: 0, prog: 0, done: false, until: 0 };
const WMT = [['heads', 'Headshoty', (w) => 4 + w], ['fast', 'Zabi za 50 s', (w) => 8 + w * 2], ['streak', 'Séria bez smrti', (w) => 6 + w]];
function tickMission() {
  if (!Z.on || Z.wave === WM.w) return;
  const w = Z.wave; Object.assign(WM, { w, type: '', prog: 0, done: false });
  if (w < 2 || w % 2) return;
  const [type, , nf] = WMT[(w / 2) % 3 | 0];
  Object.assign(WM, { type, n: nf(w), until: now + 50 });
  pop(`🎯 MISIA · ${missionLabel()}`);
}
const missionLabel = () => { const t = WMT.find((x) => x[0] === WM.type); return t ? `${t[1]} ${WM.n}` : ''; };
function missionText() { return WM.type && !WM.done && Z.on ? ` · 🎯 ${missionLabel()} (${WM.type === 'streak' ? me?.streak || 0 : WM.prog}${WM.type === 'fast' ? ' · ' + Math.max(0, Math.ceil(WM.until - now)) + ' s' : ''})` : WM.done && Z.on ? ' · ✅ misia' : ''; }
function missionKill(m) { // volá sa pri každom mojom zabití zombíka
  if (!WM.type || WM.done || !Z.on) return;
  if (WM.type === 'heads' && m.hd) WM.prog++;
  else if (WM.type === 'fast' && now <= WM.until) WM.prog++;
  else if (WM.type === 'streak') WM.prog = Math.max(WM.prog, me.streak || 0);
  if (WM.prog >= WM.n) { WM.done = true; cash += 150 + Z.wave * 10; addXp(20); pop(`✅ MISIA SPLNENÁ · +${150 + Z.wave * 10} 💰`); sfx('ready'); }
}
const QUIPS = { wave: ['Švagor hlási: ešte jedna vlna a ide sa na pivo.', 'Zombíci z vedľajšieho vchodu, ako vždy bez zvonenia.', 'Aspoň nemusíme zasa počúvať susedov.'], titan: ['Titan padol. Ani Sabinovčania by ho neprehrali.', 'Obor leží. Teraz si dajme halušky.'], streak: ['Séria! Ako na Orave pri brynde.', 'Ty si fakt švagor.'] };
let quipAt = 0;
function quip(k) { if (now < quipAt) return; quipAt = now + 25; const a = QUIPS[k]; toast('💬 ' + a[(Math.random() * a.length) | 0]); }
let cash = 0, armor = false, dmgMul = 1, paidWave = 0;
function buy(k) {
  const S = SHOP[k];
  if (!S || !me?.alive || match.mode !== 'zombie') return;
  if (cash < S[2]) return toast('Nemáš dosť peňazí');
  if (k === 'armor' && armor) return toast('Pancier už máš');
  if (k === 'dmg' && dmgMul > 1.7) return toast('Silnejšie to už nejde');
  if (k === 'barr' && !placeBarr()) return;
  if (k === 'mina' && !placeMine()) return;
  cash -= S[2];
  if (k === 'nade') { me.nades = (NADE[me.gk] || NADE.frag).k; me.rockets = (LNCH[me.lk] || LNCH.rpg).rk; } else if (k === 'barr' || k === 'mina') toggleBag(false); else if (k === 'armor') armor = true; else if (k === 'dmg') dmgMul += 0.25; else bag[k] = (bag[k] || 0) + 1;
  sfx('ready'); pop(S[1] + ' ' + S[0].toUpperCase());
  renderBag();
}
function onMyKill(m) {
  const vz = ents.get(m.v);
  if (vz?.isZombie) { cash += ZCASH[vz.zk | 0] || 10; if (vz.zk === 4) pop(`TITAN ZNIČENÝ · +${ZCASH[4]} 💰`); }
  sfx('kill');
  addXp(vz?.isZombie ? 3 : m.hd ? 15 : 10);
  multi.n = now - multi.t < 4 ? multi.n + 1 : 1;
  multi.t = now;
  if (m.hd) pop('DO HLAVY!');
  pop(['', '+1 ZABITIE', 'DVOJITÉ ZABITIE!', 'TROJITÉ ZABITIE!', 'BESNENIE!!'][Math.min(4, multi.n)]);
  if (me.streak === 3) { streakReady[0] = true; pop('SÉRIA 3 · UAV PRIPRAVENÉ'); sfx('ready'); }
  if (me.streak === 5) { streakReady[1] = true; pop('SÉRIA 5 · NÁLET PRIPRAVENÝ'); sfx('ready'); }
  if (me.streak === 10) pop('SÉRIA 10 · NEZASTAVITEĽNÝ ŠVAGOR');
  updateStreakButtons();
}

// ---------- killstreaky ----------
function useStreak(i) {
  if (!streakReady[i] || !me || !me.alive || state !== 'play') return;
  streakReady[i] = false;
  updateStreakButtons();
  if (i === 0) { uavUntil = now + 25; pop('UAV ONLINE'); sfx('uav'); return; }
  const pts = [];
  for (const e of ents.values()) if (e.alive && e.team !== me.team) pts.push([r2(e.x + rnd(-2, 2)), r2(e.z + rnd(-2, 2))]);
  while (pts.length < 4) pts.push([r2(rnd(-0.8, 0.8) * MAP.half), r2(rnd(-0.8, 0.8) * MAP.half)]);
  const p = pts.slice(0, 6);
  send({ t: 'air', by: me.id, p });
  airstrike(me.id, p);
}
const strikes = [];
const RING_GEO = new THREE.RingGeometry(5.6, 6.3, 40);
function airstrike(by, pts) {
  if (!Array.isArray(pts)) return;
  const o = ents.get(by);
  sfx('jet', 0.8);
  if (o && me && o.team !== me.team) pop('NEPRIATEĽSKÝ NÁLET!', 'red');
  if (o) feed(`<span class="${me && o.team === me.team ? 'fa' : 'fb'}">${esc(o.name)}</span><span class="fw">✈ NÁLET</span>`);
  pts.slice(0, 6).forEach(([x, z], i) => {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return;
    const ring = new THREE.Mesh(RING_GEO, new THREE.MeshBasicMaterial({ color: 0xff3020, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(x, 0.08, z); scene.add(ring);
    strikes.push({ x, z, by, at: now + 2.4 + i * 0.3, ring });
  });
}
function tickStrikes() {
  for (let i = strikes.length - 1; i >= 0; i--) {
    const s = strikes[i];
    s.ring.material.opacity = 0.4 + 0.35 * Math.sin(now * 14);
    if (now < s.at) continue;
    scene.remove(s.ring); s.ring.material.dispose(); strikes.splice(i, 1);
    doBoom(s.x, 0.5, s.z, 7, 180, s.by, 'air', false); // obaja hráči odpália nálet sami, netreba posielať
  }
}
function clearStrikes() { for (const s of strikes) scene.remove(s.ring); strikes.length = 0; }

// ---------- špeciálne predmety: debna na mape → taktická mapa (🎯) → dron, napalm, posily, atómovka ----------
// účinok spustia obaja hráči naraz (správa sx) a každý poškodí len to, čo sám počíta, ako pri nálete
const SPEC = { // názov, znak, popis, váha pri náhode, polomer na mape
  dron: ['Dron', '🚀', 'raketa z oblohy na miesto, ktoré označíš', 45, 9],
  napalm: ['Napalm', '🔥', 'lietadlo zapáli 50 m dlhú ohnivú stenu naprieč pred tebou na 15 s', 25, 0],
  posily: ['Posily', '🪖', 'traja vojaci zoskočia s padákom na 90 s', 22, 6],
  atom: ['Atómovka', '☢️', 'zničí všetko do 55 m – aj teba', 8, 55],
  kamikaze: ['Kamikadze dron', '🛸', 'zaletí na označený cieľ a vybuchne do neho', 22, 6],
  jed: ['Jedovatý dron', '☣️', 'zavesí sa nad cieľ a 10 s sype bio-smrad (8 poškodenia za 0,5 s)', 16, 7],
  dgranat: ['Granátový dron', '💣', 'zavesí sa nad cieľ a zhodí 5 granátov', 16, 8],
};
const SKEYS = Object.keys(SPEC), RNAMES = ['Kováč', 'Hrušovský', 'Baláž'];
let specs = {}, crateN = 0, crateAt = 0, tsel = null, tgt = null, tmapAt = 0;
const specQ = [], fires = [], drones = [];
const nukeCloud = ptsPool(420, 4, new THREE.PointsMaterial({ map: glowTex, size: 13, vertexColors: true, transparent: true, depthWrite: false, fog: false })); // hríb atómovky vidno aj cez hmlu
nukeCloud.p.visible = true; nukeCloud.c = new Float32Array(nukeCloud.n * 4);
const randSpec = () => { let r = Math.random() * 100; for (const k of SKEYS) if ((r -= SPEC[k][3]) < 0) return k; return 'dron'; };
const later = (dt, f) => specQ.push({ at: now + dt, f });
const groundAt = (x, z) => Math.max(0, 80 - rayHit([x, 80, z], [0, -1, 0], RAY, 80).t); // strecha alebo zem pod bodom
function updateSpecBtn() { const n = SKEYS.reduce((a, k) => a + (specs[k] || 0), 0); $('bSpec').classList.toggle('hidden', !n); $('bSpec').textContent = '🎯' + (n > 1 ? n : ''); }
function crateSpot() { // 40–140 m od hráčov, kde sa dá dôjsť
  const hs = [...ents.values()].filter((e) => !e.isBot && !e.isZombie && e.alive), ok = (p) => hs.every((e) => { const d = Math.hypot(e.x - p[0], e.z - p[1]); return d > 40 && d < 140; });
  const L = [...(MAP.zdirs || []).flat(), ...(MAP.open || []), ...MAP.spawns].filter(ok);
  return L.length ? L[(Math.random() * L.length) | 0] : MAP.spawns[(Math.random() * MAP.spawns.length) | 0];
}
function dropCrate(p, k) { // hostiteľ: debna so špeciálnym predmetom, švagor ju vidí tiež
  if (!p || role === 'guest') return;
  const id = 'c' + crateN++, x = r2(p[0] + rnd(-1, 1)), z = r2(p[1] + rnd(-1, 1));
  showCrate(id, x, z, k); send({ t: 'crate', id, p: [x, z], k });
}
function showCrate(id, x, z, k) {
  const c = addPickup(x, z, 'spec', true);
  Object.assign(c, { id, k }); c.m.material.color.setHex(0x30343a); c.m.material.emissive.setHex(0x6a3000); c.m.scale.set(1.7, 1.1, 1.7);
  showPing(x, 0, z, 0xff8a1a, 120); pop('🎯 ŠPECIÁLNA DEBNA · oranžový lúč'); sfx('uav', 0.7);
}
// kde som: miesto (obchod, škola, kostol…) do 22 m, inak budova s názvom, inak ulica; názvy z OpenStreetMap
let placeAt = 0, placeTxt = '', placeMap = '', namedB = [];
function tickPlace() {
  const el = $('place'), J = MAP?.render;
  if (!J || !me || state !== 'play') { if (placeTxt) { placeTxt = ''; el.textContent = ''; } return; }
  if (now < placeAt) return;
  placeAt = now + 0.5;
  if (placeMap !== MAP.id) { placeMap = MAP.id; namedB = J.buildings.filter((b) => b.name).map((b) => [Math.min(...b.poly.map((q) => q[0])), Math.min(...b.poly.map((q) => q[1])), Math.max(...b.poly.map((q) => q[0])), Math.max(...b.poly.map((q) => q[1])), b.name]); }
  const x = me.x, z = me.z;
  let t = '', bd = 22;
  for (const p of J.labels?.pois || []) { const d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; t = `${p.i} ${p.n}`; } }
  if (!t) { const b = namedB.find((q) => x > q[0] - 4 && x < q[2] + 4 && z > q[1] - 4 && z < q[3] + 4); if (b) t = '🏢 ' + b[4]; }
  if (!t) {
    let best = 1e9;
    for (const r of J.roads) {
      if (!r.n) continue;
      for (let i = 1; i < r.pts.length; i++) {
        const [ax, az] = r.pts[i - 1], [bx, bz] = r.pts[i], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1, u = clamp(((x - ax) * dx + (z - az) * dz) / l2, 0, 1), d = Math.hypot(x - ax - dx * u, z - az - dz * u) - r.w / 2;
        if (d < best && d < 6) { best = d; t = '🛣 ' + r.n; }
      }
    }
  }
  if (t !== placeTxt) { placeTxt = t; el.textContent = t; }
}
// taktická mapa: celá mapa zhora (sever hore), ťukneš cieľ a odpáliš
// veľká mapa (ťuk na minimapu alebo kláves M): ťukneš miesto = navigačný bod; šípka v hre ukazuje smer, pri bode zmizne
let tnav = false, wp = null;
function openNav() {
  if (!me?.alive || state !== 'play' || !$('tmap').classList.contains('hidden')) return;
  tnav = true; toggleBag(false);
  $('tmap').classList.remove('hidden'); document.exitPointerLock?.(); Object.assign(input, { fire: false, fwd: 0, str: 0, ads: false });
  drawTmap();
}
function tickWp() {
  const el = $('navA');
  if (!wp || !me || state !== 'play') { el.classList.add('hidden'); return; }
  const dx = wp[0] - me.x, dz = wp[1] - me.z, d = Math.hypot(dx, dz);
  if (d < 6) { wp = null; el.classList.add('hidden'); pop('📍 SI NA MIESTE'); return; }
  el.classList.toggle('hidden', !cfg.navArrow);
  if (!cfg.navArrow) return;
  const sy = Math.sin(me.yaw), cy = Math.cos(me.yaw);
  el.firstElementChild.style.transform = `rotate(${Math.atan2(dx * cy - dz * sy, -dx * sy - dz * cy)}rad)`;
  el.lastElementChild.textContent = Math.round(d) + ' m';
}
function openTmap() {
  if (!me?.alive || state !== 'play' || !SKEYS.some((k) => specs[k] > 0)) return;
  if (!(specs[tsel] > 0)) tsel = SKEYS.find((k) => specs[k] > 0);
  tnav = false; tgt = null; toggleBag(false);
  $('tmap').classList.remove('hidden'); document.exitPointerLock?.(); Object.assign(input, { fire: false, fwd: 0, str: 0, ads: false });
  drawTmap();
}
function closeTmap() { if ($('tmap').classList.contains('hidden')) return; tnav = false; $('tmap').classList.add('hidden'); if (state === 'play') { resumeT = performance.now(); lockMouse(); } } // ak sa myš nezamkne, hrá sa bez zámku (nie pauza)
function drawTmap() {
  tmapAt = now + 0.3;
  $('tmapS').firstElementChild.textContent = tnav ? '🧭 MAPA' : '🎯 TAKTICKÁ MAPA'; $('tmapGo').textContent = tnav ? 'ZRUŠIŤ BOD' : 'ODPÁLIŤ'; $('tmapX').textContent = tnav ? 'ZAVRIEŤ' : 'ZRUŠIŤ';
  $('tmapI').innerHTML = tnav ? '' : SKEYS.filter((k) => specs[k] > 0).map((k) => `<button data-k="${k}" class="${k === tsel ? 'sel' : ''}">${SPEC[k][1]} ${SPEC[k][0]} ×${specs[k]}</button>`).join('');
  const c = $('tmapC'), land = innerWidth > innerHeight, S = Math.round(land ? Math.min(innerHeight * 0.9, innerWidth * 0.58) : Math.min(innerWidth * 0.92, innerHeight * 0.58)), dpr = Math.min(2, devicePixelRatio || 1);
  if (c.width !== Math.round(S * dpr)) { c.width = c.height = Math.round(S * dpr); c.style.width = c.style.height = S + 'px'; }
  const g = c.getContext('2d'), H = MAP.half, k = c.width / (2 * H), P = (x, z) => [(x + H) * k, (z + H) * k];
  g.fillStyle = '#1b2026'; g.fillRect(0, 0, c.width, c.height);
  if (ISLANDS[MAP.id]) { g.fillStyle = '#1d4a66'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#8a7d55'; for (const [cx, cz, rx, rz] of ISLANDS[MAP.id]) { g.beginPath(); g.ellipse(...P(cx, cz), rx * k, rz * k, 0, 0, Math.PI * 2); g.fill(); } }
  g.fillStyle = 'rgba(205,210,215,.55)'; for (const [x, z, w, d] of MINI) g.fillRect((x + H) * k, (z + H) * k, Math.max(1, w * k), Math.max(1, d * k));
  if (MAP.render?.labels) { // názvy ulíc a miest
    g.textAlign = 'center'; g.font = `${9 * dpr}px sans-serif`; g.lineWidth = 3 * dpr; g.strokeStyle = 'rgba(0,0,0,.7)';
    for (const l of MAP.render.labels.streets) { const [a, b] = P(l.x, l.z); g.strokeText(l.n, a, b); g.fillStyle = '#cfe6ff'; g.fillText(l.n, a, b); }
    for (const l of MAP.render.labels.pois) { const [a, b] = P(l.x, l.z), t = `${l.i} ${l.n}`; g.strokeText(t, a, b); g.fillStyle = '#ffe9a8'; g.fillText(t, a, b); }
  }
  for (const p of pickups) if (p.kind === 'spec') { g.fillStyle = '#ff8a1a'; const [a, b] = P(p.x, p.z); g.fillRect(a - 4 * dpr, b - 4 * dpr, 8 * dpr, 8 * dpr); }
  const mt = mate();
  if (mt) { const [a, b] = P(mt.x, mt.z); g.fillStyle = mt.alive ? '#38e8ff' : '#ffd23a'; g.strokeStyle = '#fff'; g.lineWidth = 2 * dpr; g.beginPath(); g.arc(a, b, 9 * dpr, 0, Math.PI * 2); g.fill(); g.stroke(); g.fillStyle = '#06222a'; g.font = `bold ${12 * dpr}px sans-serif`; g.fillText('Š', a, b + 4 * dpr); g.fillStyle = '#38e8ff'; g.fillText(mt.name, a, b - 13 * dpr); }
  for (const e of ents.values()) {
    if (!e.alive || e === mt) continue;
    g.fillStyle = e === me ? '#ffd23a' : e.team === me.team ? '#5dff7a' : '#ff4d3d';
    const [a, b] = P(e.x, e.z); g.beginPath(); g.arc(a, b, (e === me ? 5 : e.zk === 4 ? 6 : 2.4) * dpr, 0, Math.PI * 2); g.fill();
  }
  { const a = (-rotD() * Math.PI) / 180, X = 26 * dpr, Y = 30 * dpr; g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineWidth = 2 * dpr; g.beginPath(); g.moveTo(X - Math.sin(a) * -14 * dpr, Y - Math.cos(a) * -14 * dpr); g.lineTo(X + Math.sin(a) * 16 * dpr, Y - Math.cos(a) * 16 * dpr); g.stroke(); g.font = `bold ${13 * dpr}px sans-serif`; g.textAlign = 'center'; g.fillText('S', X + Math.sin(a) * 25 * dpr, Y - Math.cos(a) * 25 * dpr + 4 * dpr); } // šípka na sever
  if (wp) { const [a, b] = P(wp[0], wp[1]); g.fillStyle = '#ff3bd0'; g.strokeStyle = '#fff'; g.lineWidth = 2 * dpr; g.beginPath(); g.arc(a, b, 7 * dpr, 0, Math.PI * 2); g.fill(); g.stroke(); }
  if (tnav) {
    $('tmapT').textContent = wp ? `📍 Bod je ${Math.round(Math.hypot(me.x - wp[0], me.z - wp[1]))} m od teba. Ťukni inde a presunieš ho.` : 'Ťukni na mapu a nastav navigačný bod. Šípka v hre ti ukáže smer.';
    $('tmapT').classList.remove('warn'); $('tmapGo').disabled = !wp;
    return;
  }
  let info = `${SPEC[tsel][1]} ${SPEC[tsel][0]}: ${SPEC[tsel][2]}. Ťukni na mapu, kam to má ísť.`;
  if (tgt) {
    const [a, b] = P(tgt[0], tgt[1]), R = SPEC[tsel][4];
    g.strokeStyle = '#ff3020'; g.lineWidth = 2 * dpr;
    if (tsel === 'napalm') { const d = napDir(tgt); g.save(); g.translate(a, b); g.rotate(Math.atan2(d[1], d[0])); g.fillStyle = 'rgba(255,110,20,.45)'; g.fillRect(-25 * k, -3.5 * k, 50 * k, 7 * k); g.restore(); }
    else { g.beginPath(); g.arc(a, b, Math.max(6 * dpr, R * k), 0, Math.PI * 2); g.stroke(); if (tsel === 'atom') { g.setLineDash([6 * dpr, 6 * dpr]); g.beginPath(); g.arc(a, b, 95 * k, 0, Math.PI * 2); g.stroke(); g.setLineDash([]); } }
    g.beginPath(); g.moveTo(a - 8 * dpr, b); g.lineTo(a + 8 * dpr, b); g.moveTo(a, b - 8 * dpr); g.lineTo(a, b + 8 * dpr); g.stroke();
    const dm = Math.hypot(me.x - tgt[0], me.z - tgt[1]);
    info = `${SPEC[tsel][1]} ${SPEC[tsel][0]} · cieľ ${Math.round(dm)} m od teba.` + (tsel === 'atom' && dm < 95 ? ` ⚠ SI V DOSAHU VÝBUCHU${dm < 55 ? ' – ZABIJE ŤA!' : '!'}` : '');
  }
  $('tmapT').textContent = info; $('tmapT').classList.toggle('warn', tsel === 'atom' && !!tgt && Math.hypot(me.x - tgt[0], me.z - tgt[1]) < 95);
  $('tmapGo').disabled = !tgt;
}
function napDir(p) { const dx = p[0] - me.x, dz = p[1] - me.z, l = Math.hypot(dx, dz); return l > 3 ? [-dz / l, dx / l] : [Math.cos(me.yaw), -Math.sin(me.yaw)]; } // pás ohňa naprieč pred tebou (ohnivá stena), nie k tebe
function useSpec() {
  const k = tsel;
  if (!tgt || !(specs[k] > 0) || !me?.alive) return;
  if (now < pw.drone && DRONES.includes(k)) { if (now < droneCd) return toast('Dron sa nabíja…'); droneCd = now + 4; } else specs[k]--;
  updateSpecBtn(); closeTmap();
  const p = tgt.map(r2), d = napDir(tgt).map(r2);
  send({ t: 'sx', k, by: me.id, p, d, tm: me.team });
  specFx(k, me.id, p, d, me.team);
}
function specFx(k, by, [x, z], d, team) {
  const o = ents.get(by), foe = me && o && o.team !== me.team;
  if (o) feed(`<span class="${foe ? 'fb' : 'fa'}">${esc(o.name)}</span><span class="fw">${SPEC[k][1]} ${SPEC[k][0].toUpperCase()}</span>`);
  if (k === 'dron') { // raketa z dronu: červený kruh, o 2,5 s dopadne z oblohy
    const ring = new THREE.Mesh(RING_GEO, new THREE.MeshBasicMaterial({ color: 0xff3020, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    const y = groundAt(x, z); ring.rotation.x = -Math.PI / 2; ring.scale.setScalar(1.5); ring.position.set(x, y + 0.1, z); scene.add(ring);
    const m = new THREE.Mesh(projGeo, projMat); m.scale.set(0.3, 0.3, 0.3); scene.add(m);
    drones.push({ x, y, z, by, m, ring, t0: now, a: [x - 70, y + 150, z - 40] });
    sfx('rocket', 0.6); if (foe) pop('⚠ NEPRIATEĽSKÝ DRON!', 'red');
  } else if (k === 'napalm') { // lietadlo preletí a zapáli pás ulice
    sfx('jet', 0.9); pop(foe ? '⚠ NEPRIATEĽSKÝ NAPALM!' : '🔥 NAPALM', foe ? 'red' : undefined);
    later(1.6, () => { for (let i = -4; i <= 4; i++) { const fx = x + d[0] * i * 6, fz = z + d[1] * i * 6; fires.push({ x: fx, z: fz, y: groundAt(fx, fz), by, until: now + 15, ae: 0, se: 0 }); } sfx('boom', 0.7); });
  } else if (k === 'posily') { // traja vojaci zoskočia s padákom vedľa cieľa
    pop('🪖 POSILY · zoskok s padákom'); sfx('jet', 0.6);
    RNAMES.forEach((nm, i) => {
      const r = ents.get('r' + i);
      if (!r) return;
      r.team = team;
      if (!owns(r)) return;
      const [px, pz] = nearFree(x + (i - 1) * 3, z + rnd(-2, 2));
      Object.assign(r, { x: px, z: pz, y: 28 + i * 4, vy: 0, hp: 100, alive: true, chute: true, spawnProt: 0, inVeh: null, weapon: 'ak47', ammo: 30, rockets: 1, leaveAt: now + 90, target: null, vis: false, path: null, goal: null, kx: 0, kz: 0 });
    });
  } else if (k === 'kamikaze' || k === 'jed' || k === 'dgranat') { // útočný dron priletí od teba k cieľu
    const o = ents.get(by), sx = o ? o.x : x - 40, sz = o ? o.z : z, y0 = o ? o.y + 14 : 30;
    const m = droneModel(k); m.position.set(sx, y0, sz); scene.add(m);
    flyers.push({ k, by, m, x: sx, y: y0, z: sz, tx: x, tz: z, t0: now, drop: 0, gasT: 0, spin: 0 });
    sfx('uav', 0.7); if (foe) pop('⚠ NEPRIATEĽSKÝ DRON!', 'red'); else pop(SPEC[k][1] + ' ' + SPEC[k][0].toUpperCase());
  } else if (k === 'atom') { // odpočítavanie so sirénou, potom výbuch
    const ring = new THREE.Mesh(RING_GEO, new THREE.MeshBasicMaterial({ color: 0xffd23a, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.scale.setScalar(55 / 6); ring.position.set(x, groundAt(x, z) + 0.2, z); scene.add(ring);
    pop('☢ ATÓMOVKA · 5', 'red');
    for (let i = 0; i < 5; i++) later(i, () => { sfx('siren', 0.6); if (i) pop('☢ ' + (5 - i), 'red'); });
    later(5, () => { scene.remove(ring); ring.material.dispose(); nuke(by, x, z); });
  }
}
// útočné drony: štvorrotorový model, let k cieľu; kamikadze sa zrazí a vybuchne, jedovatý visí a sype plyn, granátový visí a zhadzuje granáty
const flyers = [], gases = [];
function droneModel(k) {
  const g = new THREE.Group(), body = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.16, 0.55), new THREE.MeshLambertMaterial({ color: k === 'jed' ? 0x3a5a2a : k === 'dgranat' ? 0x4a4a52 : 0x6a2a24 }));
  g.add(body); g.rotors = [];
  for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.04, 0.05), new THREE.MeshLambertMaterial({ color: 0x1c1d20 })); arm.position.set(sx * 0.3, 0.02, sz * 0.3); arm.rotation.y = sx * sz * Math.PI / 4; g.add(arm);
    const r = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.015, 10), new THREE.MeshBasicMaterial({ color: 0xcfd4da, transparent: true, opacity: 0.45 })); r.position.set(sx * 0.42, 0.1, sz * 0.42); g.add(r); g.rotors.push(r);
  }
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshBasicMaterial({ color: k === 'jed' ? 0x7aff3a : 0xff3020 })); eye.position.set(0, -0.02, -0.3); g.add(eye);
  g.scale.setScalar(1.8);
  return g;
}
function tickFlyers(dt) {
  for (let i = flyers.length - 1; i >= 0; i--) {
    const F = flyers[i], o = ents.get(F.by), age = now - F.t0, gy = groundAt(F.tx, F.tz);
    let done = false;
    const hover = F.k === 'jed' || F.k === 'dgranat', ty = hover ? gy + 13 : gy + 1.2, sp = F.k === 'kamikaze' ? 30 : 20;
    const dx = F.tx - F.x, dy = ty - F.y, dz = F.tz - F.z, d = Math.hypot(dx, dy, dz) || 1;
    if (F.k === 'kamikaze' || d > 1.5) {
      const st = Math.min(d, sp * dt), nx = F.x + (dx / d) * st, ny = F.y + (dy / d) * st, nz = F.z + (dz / d) * st;
      if (F.k === 'kamikaze' && rayMap([F.x, F.y, F.z], [dx / d, dy / d, dz / d], RAY, st + 0.4) < st + 0.4) { doBoom(F.x + (dx / d) * 0.3, F.y, F.z + (dz / d) * 0.3, 5.5, 260, F.by, 'kamikaze', false); done = true; } // trafí prekážku po ceste: vybuchne tam
      else if (F.k === 'kamikaze' && d - st < 1.2) { doBoom(F.tx, ty, F.tz, 5.5, 260, F.by, 'kamikaze', false); done = true; }
      F.x = nx; F.y = ny; F.z = nz;
      F.m.rotation.y = Math.atan2(-dx, -dz); F.m.rotation.x = clamp(-st * 0.01, -0.3, 0);
    } else { // visí nad cieľom
      F.hov = F.hov ?? now;
      if (F.k === 'jed') {
        for (F.gasT += dt * 40; F.gasT >= 1; F.gasT--) puff(airSmoke, F.x + rnd(-1, 1), F.y - 0.5, F.z + rnd(-1, 1), rnd(-2.5, 2.5), rnd(-3, -0.5), rnd(-2.5, 2.5), rnd(2, 3.5), 0.45, 0.85, 0.18, 0.6);
        if (!F.gas) { F.gas = { x: F.tx, z: F.tz, y: gy, by: F.by, until: now + 10 }; gases.push(F.gas); }
        if (now - F.hov > 10) done = true;
      } else { // granátový: pätica granátov po 0,9 s (hádže ten, kto ho poslal, výbuchy sa posielajú ďalej)
        F.drop -= dt;
        if (F.drop <= 0 && (F.n = (F.n || 0)) < 5) {
          F.drop = 0.9; F.n++;
          if (o && owns(o)) { const a = [F.x, F.y - 0.5, F.z], vel = [rnd(-1.5, 1.5), -1, rnd(-1.5, 1.5)]; launch('grenade', a, vel, F.by, null, true); send({ t: 'p', k: 'grenade', a: a.map(r2), d: vel.map(r2), by: F.by }); }
        }
        if (F.n >= 5 && now - F.hov > 5) done = true;
      }
    }
    F.m.position.set(F.x, F.y + Math.sin(now * 6) * 0.04, F.z);
    for (const r of F.m.rotors) r.rotation.y += dt * 60;
    if (age > 40) done = true;
    if (done) { if (F.gas) F.gas.until = Math.min(F.gas.until, now + 0.1); scene.remove(F.m); flyers.splice(i, 1); }
  }
  const tick = (now * 2 | 0) !== ((now - dt) * 2 | 0); // jedovatý plyn raní 2× za sekundu
  for (let i = gases.length - 1; i >= 0; i--) {
    const G = gases[i];
    if (now > G.until) { gases.splice(i, 1); continue; }
    if (Math.random() < dt * 30) puff(airSmoke, G.x + rnd(-4.5, 4.5), G.y + rnd(0.2, 2.5), G.z + rnd(-4.5, 4.5), rnd(-0.3, 0.3), rnd(0.3, 0.9), rnd(-0.3, 0.3), rnd(3, 5), 0.5, 0.85, 0.2, 0.55);
    if (!tick) continue;
    const o = ents.get(G.by);
    for (const e of ents.values()) {
      if (!e.alive || e.inVeh || !owns(e) || Math.hypot(e.x - G.x, e.z - G.z) > 7 || Math.abs(e.y - G.y) > 5) continue;
      if (o && e !== o && e.team === o.team && !match.ff) continue; // svojich páli len pri friendly fire, seba vždy
      applyHit(e, 8, G.by, false, 'bio');
    }
  }
}
function nuke(by, x, z) {
  const y = groundAt(x, z), dm = me ? Math.hypot(me.x - x, me.z - z) : 999;
  if (role !== 'guest') { const c = [x, y + 1, z].map(r2); if (blast(c, 7)) send({ t: 'cv', p: c, r: 7 }); for (const b of near(BOXES, x - 45, z - 45, x + 45, z + 45)) if (canBreak(b)) breakBox(b); } // kráter a všetko krehké do 45 m
  for (let i = 0; i < 6; i++) explode(x + rnd(-8, 8), y + rnd(0, 6), z + rnd(-8, 8), 20);
  for (let i = 0; i < 200; i++) puff(nukeCloud, x + rnd(-8, 8), y + rnd(0, 58), z + rnd(-8, 8), rnd(-1, 1), rnd(2, 5), rnd(-1, 1), rnd(8, 12), 0.46, 0.36, 0.3, 0.95); // stĺp
  for (let i = 0; i < 200; i++) { const a = rnd(0, 6.28), r = rnd(0, 30); puff(nukeCloud, x + Math.cos(a) * r, y + 62 + rnd(-7, 10), z + Math.sin(a) * r, Math.cos(a) * rnd(2, 6), rnd(0.5, 2), Math.sin(a) * rnd(2, 6), rnd(9, 13), 0.6, 0.46, 0.36, 0.95); } // hríb
  for (let i = 0; i < 80; i++) puff(airFire, x + rnd(-10, 10), y + rnd(0, 30), z + rnd(-10, 10), rnd(-2, 2), rnd(2, 8), rnd(-2, 2), rnd(1, 2.5), 1, 0.85, 0.5);
  decal('scorch', [x, y + 0.05, z], [0, 1, 0], 40);
  const f = $('flash'); f.style.transition = 'none'; f.style.opacity = clamp(1.3 - dm / 400, 0.25, 1); requestAnimationFrame(() => { f.style.transition = 'opacity 2.5s ease-out'; f.style.opacity = 0; });
  shake = Math.max(shake, clamp(1.6 - dm / 150, 0.2, 1.5)); sfx('boom', 1.3); sfx('thunder', 1);
  if (me?.alive && dm < 220) concuss(clamp(1.3 - dm / 170, 0.3, 1));
  for (const e of ents.values()) { // kto je blízko, neprežije (aj ten, kto ju odpálil); ďalej to zraní
    if (!e.alive || e.inVeh || !owns(e)) continue;
    const d = Math.hypot(e.x - x, e.z - z);
    if (d < 95) { e.spawnProt = 0; e.imp = [((e.x - x) / (d || 1)) * 14, 8, ((e.z - z) / (d || 1)) * 14]; e.impT = now; applyHit(e, d < 55 ? 99999 : 140 * (1 - (d - 55) / 40), by, false, 'atom'); }
  }
  for (const v of vehicles.values()) { const d = Math.hypot(v.x - x, v.z - z); if (v.alive && simV(v) && d < 110) applyVehHit(v, d < 70 ? 99999 : 2000 * (1 - (d - 70) / 40), by, 'atom', true); }
}
function tickSpec(dt) {
  tickFlyers(dt);
  for (let i = specQ.length - 1; i >= 0; i--) if (now >= specQ[i].at) specQ.splice(i, 1)[0].f();
  stepPts(nukeCloud, dt, (i, k) => { const q = nukeCloud.c.subarray(i * 4, i * 4 + 4); nukeCloud.col.setXYZW(i, q[0], q[1], q[2], q[3] * Math.min(1, k * 1.5, (1 - k) * 6)); });
  for (let i = drones.length - 1; i >= 0; i--) { // raketa z dronu letí šikmo z oblohy
    const D = drones[i], t = Math.min(1, (now - D.t0) / 2.5), p = [D.a[0] + (D.x - D.a[0]) * t, D.a[1] + (D.y - D.a[1]) * t, D.a[2] + (D.z - D.a[2]) * t];
    D.m.position.set(...p); D.ring.material.opacity = 0.4 + 0.35 * Math.sin(now * 14);
    puff(airVapor, p[0], p[1], p[2], rnd(-0.4, 0.4), rnd(-0.1, 0.5), rnd(-0.4, 0.4), 1.4, 0.93, 0.93, 0.9, 0.55);
    if (t < 1) continue;
    scene.remove(D.m); scene.remove(D.ring); D.ring.material.dispose(); drones.splice(i, 1);
    doBoom(D.x, D.y + 0.5, D.z, 9, 320, D.by, 'drone', false); // obaja hráči odpália sami
  }
  for (let i = smokes.length - 1; i >= 0; i--) { // dym z dymového granátu: hustý mrak 12 s
    const S = smokes[i];
    if (now > S.until) { smokes.splice(i, 1); continue; }
    if (Math.random() < dt * 14) puff(airSmoke, S.x + rnd(-2.5, 2.5), S.y + rnd(0, 1.5), S.z + rnd(-2.5, 2.5), rnd(-0.4, 0.4), rnd(0.4, 1.2), rnd(-0.4, 0.4), rnd(4, 6), 0.92, 0.92, 0.93, 0.85);
  }
  const tick = (now * 4 | 0) !== ((now - dt) * 4 | 0); // horenie raní 4× za sekundu
  for (let i = fires.length - 1; i >= 0; i--) {
    const F = fires[i];
    if (now > F.until) { decal('scorch', [F.x, F.y + 0.05, F.z], [0, 1, 0], 6); fires.splice(i, 1); continue; }
    for (F.ae += dt * 18; F.ae >= 1; F.ae--) puff(airFire, F.x + rnd(-2.8, 2.8), F.y + 0.3, F.z + rnd(-2.8, 2.8), rnd(-0.3, 0.3), rnd(2, 4.5), rnd(-0.3, 0.3), rnd(0.5, 0.9), 0.62, 0.3, 0.08); // tlmené, inak sa plamene zlejú do bielej
    for (F.se += dt * 3; F.se >= 1; F.se--) puff(airSmoke, F.x + rnd(-2, 2), F.y + 2, F.z + rnd(-2, 2), rnd(-0.5, 0.5), rnd(2, 3), rnd(-0.5, 0.5), rnd(3, 5), 0.16, 0.15, 0.14, 0.7);
    if (!tick) continue;
    const o = ents.get(F.by);
    for (const e of ents.values()) {
      if (!e.alive || e.inVeh || !owns(e) || Math.abs(e.y - F.y) > 3 || Math.hypot(e.x - F.x, e.z - F.z) > 3.6) continue;
      if (o && e !== o && e.team === o.team && !match.ff) continue; // svojich páli len pri friendly fire, seba vždy
      applyHit(e, 10, F.by, false, 'napalm');
      if (Math.random() < 0.5) burst([e.x, e.y + 1, e.z], 0xff8030, 2, 1, 0.5, 0.5, -2, 0, true);
    }
  }
  if (role !== 'guest') for (let i = 0; i < 3; i++) { const r = ents.get('r' + i); if (r?.alive && now > (r.leaveAt || 0)) { Object.assign(r, { alive: false, deadAt: -99, y: -50, respawnAt: Infinity }); if (i === 0) { pop('🪖 POSILY ODIŠLI'); send({ t: 'pop', s: '🪖 POSILY ODIŠLI' }); } } } // posily po 90 s odídu (bez mŕtveho tela)
  if (role !== 'guest' && state === 'play' && match.mode !== 'zombie' && now > crateAt) { crateAt = now + rnd(75, 110); dropCrate(MAP.spawns[(Math.random() * MAP.spawns.length) | 0], randSpec()); }
  if (!$('tmap').classList.contains('hidden') && now > tmapAt) drawTmap();
}
function clearSpec() { specs = {}; specQ.length = 0; smokes.length = 0; for (const F of flyers) scene.remove(F.m); flyers.length = 0; gases.length = 0; for (const D of drones) { scene.remove(D.m); scene.remove(D.ring); } drones.length = 0; fires.length = 0; crateN = 0; crateAt = now + 40; updateSpecBtn(); closeTmap(); }

// ---------- boti (počíta ich hostiteľ) ----------
function canSee(a, b) {
  const o = eye(a), dx = b.x - a.x, dy = b.y + 1.3 - o[1], dz = b.z - a.z, dist = Math.hypot(dx, dy, dz);
  if (Math.abs(angDiff(a.yaw, Math.atan2(-dx, -dz))) > 1.9 && now - b.lastShot > 1 && dist > 8) return false; // za chrbtom nevidí
  return rayMap(o, [dx / dist, dy / dist, dz / dist], RAY, dist) >= dist - 0.05;
}
// tímová taktika (horda, švagri, tímy): boti držia pokope, hlásia nepriateľa, obchádzajú ho z boku, nezhlukujú sa
const TEAMY = () => match.mode === 'zombie' || match.mode === 'coop' || match.mode === 'tdm';
const CALL = {};
function nearAlly(b) { let best = null, bd = 1e9; for (const e of ents.values()) { if (e === b || !e.alive || e.team !== b.team || e.inVeh || e.isZombie || e.npc || e.reinf) continue; const d = Math.hypot(e.x - b.x, e.z - b.z) - (e.isBot ? 0 : 6); if (d < bd) { bd = d; best = e; } } return best; } // hráč má prednosť
function squadGoal(b) {
  const c = CALL[b.team], k = (b.id.charCodeAt(b.id.length - 1) || 0), a = k * 1.9, al = nearAlly(b);
  const leash = al && !al.isBot ? 38 : 1e9; // proti horde sa držia do 38 m od hráča
  const near = (p) => !al || al.isBot || Math.hypot(p.x - al.x, p.z - al.z) < leash;
  if (c && now - c.t < 9 && c.e?.alive && near(c)) return [c.x + Math.cos(a) * 11, c.z + Math.sin(a) * 11]; // k nepriateľovi, každý z inej strany (flank)
  if (al && !al.isBot) { const r = 6 + (k % 4) * 3; return [al.x + Math.cos(a) * r, al.z + Math.sin(a) * r]; } // pri hráčovi vo formácii
  return huntGoal(b);
}
function huntGoal(b) {
  const foes = [...ents.values()].filter((e) => e.alive && e.team !== b.team && !e.inVeh);
  if (foes.length && Math.random() < 0.6) { const f = foes[(Math.random() * foes.length) | 0]; return [f.x + rnd(-6, 6), f.z + rnd(-6, 6)]; }
  return randomFree(GRID);
}
// boti a autá: na dlhú cestu si bot vezme voľné auto do 30 m, jazdí po ceste z mriežky (max ~13 m/s, nech nehavaruje),
// vystúpi pri cieli, pri nepriateľovi do 30 m, po 45 s alebo keď auto zničia; zrazených nepriateľov zabije ako hráč
function carFor(b) {
  if (b.inVeh || now < (b.carCool || 0) || !b.goal || Math.hypot(b.goal[0] - b.x, b.goal[1] - b.z) < 60) return null;
  let best = null, bd = 30;
  for (const v of vehicles.values()) { const d = Math.hypot(v.x - b.x, v.z - b.z); if (v.type === 'car' && v.alive && !v.driver && d < bd) { bd = d; best = v; } }
  return best;
}
function botDrive(b, v, dt) {
  const T = b.vis && b.target ? [b.target.x, b.target.z] : b.goal, far = T ? Math.hypot(T[0] - v.x, T[1] - v.z) : 0;
  if (!T || far < 14 || (b.vis && far < 30) || now > b.carUntil) { // vystúpi
    [b.x, b.y, b.z] = exitSpot(v); b.vy = 0; b.path = null; b.carCool = now + 20;
    setDriver(v, null);
    return;
  }
  if (!b.path?.length || now > b.repath) { b.path = findPath(GRID, v.x, v.z, T[0], T[1]) || []; b.repath = now + 2; }
  while (b.path.length > 1 && Math.hypot(b.path[0][0] - v.x, b.path[0][1] - v.z) < 5) b.path.shift();
  const [tx, tz] = b.path[0] || T, err = angDiff(v.yaw, Math.atan2(-(tx - v.x), -(tz - v.z)));
  let thr = v.speed > 13 ? 0 : Math.abs(err) > 1.1 ? 0.35 : 1, steer = clamp(-err * 2.5, -1, 1);
  if (now < (b.backT || 0)) { thr = -1; steer = -steer; } // cúva zo zaseknutia (pri cúvaní sa volant točí naopak)
  else if (Math.abs(v.speed) < 1.5) { if ((b.vstuck = (b.vstuck || 0) + dt) > 1.2) { b.vstuck = 0; b.backT = now + 1.2; } }
  else b.vstuck = 0;
  groundVeh(v, dt, thr, steer, false);
  b.x = v.x; b.y = v.y + VT[v.type].seat; b.z = v.z; b.yaw = v.yaw; b.moving = true;
}
function updateBot(b, dt) {
  const fv = b.inVeh && vehicles.get(b.inVeh);
  if (fv && AIR.has(fv.type)) { botFly(b, fv, dt); return; } // pilot
  const D = DIFF[match.diff] || DIFF[1];
  b.think = (b.think || 0) - dt;
  if (b.think <= 0) {
    b.think = rnd(0.2, 0.35);
    let best = null, bd = 1e9;
    const cl = TEAMY() && CALL[b.team];
    for (const e of ents.values()) {
      if (!e.alive || e.team === b.team) continue;
      const d = Math.hypot(e.x - b.x, e.z - b.z), sc = cl && cl.e === e && now - cl.t < 4 ? d * 0.6 : d; // sústredená paľba: terč, ktorý už ostreľuje tím
      if (sc < bd && d < 65 && canSee(b, e)) { bd = sc; best = e; }
    }
    if (best) {
      if (TEAMY()) CALL[b.team] = { x: best.x, z: best.z, e: best, t: now }; // hlásenie tímu: nepriateľ tu
      if (!b.vis || b.target !== best) b.seenAt = now;
      b.target = best; b.vis = true; b.goal = [best.x, best.z]; b.path = null;
    } else {
      b.vis = false;
      if (!b.path || !b.path.length || now > b.repath) {
        if (!b.goal || Math.hypot(b.goal[0] - b.x, b.goal[1] - b.z) < 2 || Math.random() < 0.3) {
          b.goal = TEAMY() ? squadGoal(b) : huntGoal(b); b.car = carFor(b);
          if (b.car) { b.trip = b.goal; b.goal = [b.car.x, b.car.z]; } // ďaleko: najprv k autu
        }
        b.path = findPath(GRID, b.x, b.z, b.goal[0], b.goal[1]) || [];
        b.repath = now + rnd(2, 4);
        if (!b.path.length) b.goal = null;
      }
    }
  }
  if (b.inVeh) { const v = vehicles.get(b.inVeh); if (v) botDrive(b, v, dt); else b.inVeh = null; return; }
  if (b.car && !b.vis) { // došiel k autu: nasadne a ide k pôvodnému cieľu
    const v = b.car;
    if (!v.alive || v.driver) b.car = null;
    else if (Math.hypot(v.x - b.x, v.z - b.z) < v.r + 2 && Math.abs(v.y - b.y) < 2) {
      b.car = null; tryEnter(v, b.id);
      if (b.inVeh) { b.goal = b.trip; b.path = null; b.carUntil = now + 45; return; }
    }
  }
  let mx = 0, mz = 0, speed = 5;
  const t = b.target;
  b.crouch = false;
  if (b.vis && t && t.alive) {
    const dx = t.x - b.x, dz = t.z - b.z, dist = Math.hypot(dx, dz) || 1;
    const wy = Math.atan2(-dx, -dz), wp = Math.atan2(t.y + 1.2 - (b.y + 1.6), dist);
    b.yaw += clamp(angDiff(b.yaw, wy), -7 * dt, 7 * dt);
    b.pitch += (wp - b.pitch) * Math.min(1, dt * 8);
    b.strafeT = (b.strafeT || 0) - dt;
    if (b.strafeT <= 0) { b.strafe = [-1, 0, 1][(Math.random() * 3) | 0]; b.strafeT = rnd(0.5, 1.5); }
    const zt = TEAMY() && t.isZombie, fw = dist > (zt ? 34 : 24) ? 1 : dist < (zt ? 11 : 6) ? (zt ? -1 : -0.7) : 0, sy = Math.sin(b.yaw), cy = Math.cos(b.yaw); // pred zombíkmi cúvajú a strieľajú, nenabiehajú do nich
    mx = -sy * fw + cy * b.strafe; mz = -cy * fw - sy * b.strafe; speed = 4;
    if (TEAMY()) {
      if (b.hp < 35) { const al = nearAlly(b); if (al) { const ax = al.x - b.x, az = al.z - b.z, al_ = Math.hypot(ax, az) || 1; if (al_ > 4) { mx = ax / al_; mz = az / al_; speed = 5.4; } } } // zranený ustupuje k spolubojovníkovi
      if (b.nades > 0 && dist > 9 && dist < 26 && now > (b.nadeCk || 0)) { // granát do skupiny
        b.nadeCk = now + 0.7; let n = 0; for (const e of ents.values()) if (e.alive && e.team !== b.team && Math.hypot(e.x - t.x, e.z - t.z) < 5) n++;
        if (n >= 4 && Math.abs(angDiff(b.yaw, wy)) < 0.3) throwNade(b);
      }
    }
    b.crouch = fw === 0 && b.strafe === 0 && dist > 10; // keď stojí a strieľa z diaľky, čupne si (menší cieľ)
    if (now - b.seenAt > D.react && Math.abs(angDiff(b.yaw, wy)) < 0.25) {
      if (b.rockets > 0 && dist > 14 && dist < 50 && now > (b.rpgT || 0)) { b.rpgT = now + rnd(6, 14); if (t.inVeh || Math.random() < 0.25) fireRpg(b); } // raketomet hlavne na vozidlá
      if (b.burst > 0) { if (fire(b, dirOf(b.yaw, b.pitch), D.err + (t.moving ? 0.012 : 0)) && --b.burst === 0) b.burstWait = now + rnd(0.25, 0.7); }
      else if (now > (b.burstWait || 0)) b.burst = 3 + ((Math.random() * 6) | 0);
    }
  } else if (b.path && b.path.length) {
    const [wx, wz] = b.path[0], dx = wx - b.x, dz = wz - b.z, d = Math.hypot(dx, dz);
    if (d < 0.4) b.path.shift();
    else { mx = dx / d; mz = dz / d; b.yaw += clamp(angDiff(b.yaw, Math.atan2(-dx, -dz)), -6 * dt, 6 * dt); }
    b.pitch *= 0.9;
  }
  if (TEAMY() && (mx || mz)) for (const e of ents.values()) { // rozostupy: nezhlukujú sa na jednom mieste (jeden granát by ich vzal naraz)
    if (e === b || !e.alive || e.team !== b.team || e.isZombie) continue;
    const dx = b.x - e.x, dz = b.z - e.z, d2 = dx * dx + dz * dz;
    if (d2 < 9 && d2 > 0.01) { const d = Math.sqrt(d2); mx += (dx / d) * 0.7; mz += (dz / d) * 0.7; }
  }
  const ml = Math.hypot(mx, mz);
  if (ml > 1) { mx /= ml; mz /= ml; }
  const px = b.x, pz = b.z;
  b.vy = Math.max(b.vy - 22 * dt, b.chute ? -5 : -30); // posily klesajú na padáku
  moveBody(b, (mx * speed + b.kx) * dt, b.vy * dt, (mz * speed + b.kz) * dt, DYN); damp(b, dt);
  if (b.onGround) b.chute = false;
  const moved = Math.hypot(b.x - px, b.z - pz);
  b.moving = moved > 0.5 * dt;
  if (ml > 0.1 && moved < 0.3 * speed * dt) {
    b.stuck = (b.stuck || 0) + dt;
    if (b.stuck > 0.8) { b.stuck = 0; b.path = null; b.repath = 0; b.strafe = -(b.strafe || 1); if (b.onGround) b.vy = 7; }
  } else b.stuck = 0;
}

// ---------- zombie horda (počíta hostiteľ) ----------
const Z = { wave: 0, toSpawn: 0, next: 0, breakUntil: 0, on: false, field: null, fieldAt: 0, won: false, left: 0, brk: 0 };
function zombieLook(e, kind) {
  e.zk = kind;
  const K = ZK[kind] || ZK[0], S = K[4], fat = kind === 5 ? 1.35 : 1;
  e.view.g.scale.set(S * fat, S * (kind === 7 ? 0.55 : 1), S * fat); // výbušák je nafúknutý, plazivec nízko pri zemi
  e.view.mat.color.setHex(K[5]);
  e.tag.visible = false;
}
// oživí zombíka daného druhu na mieste; w = sila (vlna alebo číslo misie): s každou vlnou majú viac života, silnejší úder a sú rýchlejší; duo = hrajú dvaja
function raise(e, kind, x, z, w, duo) {
  const K = ZK[kind], T = kind === 4;
  Object.assign(e, { x, y: 0.1, z, vy: 0, hp: T ? K[1] + w * 400 + (duo ? 6000 : 0) : Math.round(K[1] * (1 + 0.1 * w)) + (kind === 2 ? w * 30 : 0), alive: true, spawnProt: 0, lastHurt: now, lim: 0, limD: null,
    zspd: K[2] + (T ? 0 : Math.min(1.2, w * 0.06)), zdmg: K[3] * (1 + 0.04 * w), nextAtk: 0, inVeh: null, headless: false, stag: 0, flowUntil: 0, kx: 0, kz: 0,
    r: T ? 1.1 : undefined, h: T ? 3 : undefined, boomed: false, stompAt: now + 3, tStuck: 0, ghostT: 0 }); // titan: široké telo, chodí len širokými ulicami
  e.mhp = e.hp; e.lane = T ? -1 : laneFor(x, z);
  zombieLook(e, kind); limbView(e);
}
// ruky a nohy podľa e.lim (bity 1, 2 = ruka, 4 = nohy); čo práve odpadlo, odletí s krvou
function limbView(e) {
  const v = e.view, was = v.lim | 0, S = hs(e);
  if (!v.armL) return;
  v.lim = e.lim | 0;
  v.armL.visible = !(v.lim & 1); v.armR.visible = !(v.lim & 2); v.legL.visible = v.legR.visible = !(v.lim & 4);
  if (!e.alive) return;
  const col = v.mat.color.getHex(), a = e.yaw;
  for (const [bit, side] of [[1, -1], [2, 1]]) if (v.lim & bit & ~was) { // ruka odletí nabok
    const p = [e.x + Math.cos(a) * 0.3 * side * S, e.y + 1.35 * S - lo(e), e.z - Math.sin(a) * 0.3 * side * S];
    chunk(p[0], p[1], p[2], Math.cos(a) * side * rnd(3, 6), rnd(2, 5), -Math.sin(a) * side * rnd(3, 6), 0.12 * S, 0.12 * S, 0.55 * S, col, 8);
    burst(p, 0x8a0a0a, 16, 3.5, 0.13, 0.7, 12); stain(e.x, e.y, e.z, 0.3);
  }
  if (v.lim & 4 & ~was) { // nohy zostanú ležať, trup spadne na zem
    for (const s of [-1, 1]) chunk(e.x + Math.cos(a) * 0.13 * s * S, e.y + 0.45 * S, e.z - Math.sin(a) * 0.13 * s * S, rnd(-1.5, 1.5), rnd(1, 3), rnd(-1.5, 1.5), 0.18 * S, 0.8 * S, 0.2 * S, col, 10);
    burst([e.x, e.y + 0.8 * S, e.z], 0x8a0a0a, 22, 4, 0.14, 0.8, 12); stain(e.x, e.y, e.z, 0.45);
  }
}
// druh zombíka podľa vlny: čím ďalej, tým viac druhov naraz; každá štvrtá vlna je nálet bežcov
function zKind(w) {
  const P = [[0, 10], [1, w >= 2 ? 4 + w * 0.3 : 0], [3, w >= 3 ? 2 : 0], [2, w >= 3 ? 0.8 + w * 0.08 : 0], [5, w >= 4 ? 1.6 : 0], [7, w >= 5 ? 2 : 0], [6, w >= 7 ? 1.2 + w * 0.05 : 0]];
  if (w % 4 === 0) P[1][1] *= 4;
  let r = Math.random() * P.reduce((a, p) => a + p[1], 0);
  for (const [k, p] of P) if ((r -= p) < 0) return k;
  return 0;
}
// kde sa zombík zjaví: napoly pôvodné miesta hordy, napoly veľké voľné priestranstvá; vždy ďalej ako 35 m od hráčov
function zSpot(hs) {
  const live = hs.filter((e) => e.alive);
  if (live.length && Z.field && GRID) { // zombíci sa zjavujú 26–52 m od hráča: mimo dohľadu, kam sa dá dôjsť a ďalej ako 24 m od všetkých
    for (let t = 0; t < 40; t++) {
      const h = live[(Math.random() * live.length) | 0], a = Math.random() * Math.PI * 2, r = rnd(26, 52), x = h.x + Math.cos(a) * r, z = h.z + Math.sin(a) * r;
      if (Math.abs(x) > MAP.half - 4 || Math.abs(z) > MAP.half - 4 || blockedAt(BOXES, x, z, 0.7)) continue;
      if (Z.field[Math.floor(x + GRID.half) * GRID.n + Math.floor(z + GRID.half)] >= 65535 || live.some((e) => Math.hypot(e.x - x, e.z - z) < 24)) continue;
      if (t < 25 && live.some((e) => clearTo({ x, y: 0, z }, e, 1.2))) continue; // najprv hľadá miesto bez priameho dohľadu
      return [x, z];
    }
  }
  const far = (p) => live.every((e) => Math.hypot(e.x - p[0], e.z - p[1]) > 35);
  if (Z.dirs?.length && Math.random() < 0.8) { // väčšina vlny prichádza z ohlásených strán
    const L = MAP.zdirs[Z.dirs[(Math.random() * Z.dirs.length) | 0]].filter(far);
    if (L.length) return L[(Math.random() * L.length) | 0];
  }
  const open = (MAP.open || []).filter(far), base = (MAP.zombieSpawns || []).filter(far), L = open.length && (!base.length || Math.random() < 0.5) ? open : base.length ? base : MAP.spawns.filter(far);
  return L.length ? L[(Math.random() * L.length) | 0] : MAP.spawns[(Math.random() * MAP.spawns.length) | 0];
}
// titan s družinou: najbližšie voľné priestranstvo, ktoré je aspoň 40 m od hráčov
function bossSpot(hs) {
  const live = hs.filter((e) => e.alive), dn = (p) => Math.min(...live.map((e) => Math.hypot(e.x - p[0], e.z - p[1])));
  return (MAP.open || []).filter((p) => !live.length || dn(p) > 40).sort((a, b) => dn(a) - dn(b))[0] || zSpot(hs);
}
function titan(zs, p, w, duo) { // boss veľký ako 4 poschodia sa zjaví spolu s kruhom zombíkov
  const free = zs.filter((x) => !x.alive);
  if (!free.length) return false;
  raise(free[0], 4, p[0], p[1], w, duo);
  for (let i = 1; i <= 8 && i < free.length; i++) { const a = (i / 8) * Math.PI * 2; raise(free[i], zKind(w), p[0] + Math.cos(a) * 6, p[1] + Math.sin(a) * 6, w, duo); }
  pop('⚠ TITAN', 'red'); sfx('sting'); send({ t: 'pop', s: '⚠ TITAN' });
  return true;
}
function zBoom(z, by) { // výbušák: pri hráčovi vybuchne sám (zraní hráčov), zastrelený vybuchne v mene strelca (zraní zombíkov)
  if (z.boomed) return;
  z.boomed = true; z.alive = false; z.hp = 0;
  doBoom(z.x, z.y + 1, z.z, 5.5, 80, by, by === z.id ? 'zombie' : 'boom', true);
}
let tField = null, tFieldAt = 0;
function titanStep(z) { // titan ide po mriežke len so širokými ulicami (WIDE), aby sa nezasekol medzi domami
  if (now > tFieldAt) { tFieldAt = now + 1.5; tField = flowField(WIDE, [...ents.values()].filter((e) => e.team === 'A' && e.alive).map((e) => [e.x, e.z])); }
  return flowStep(WIDE, tField, z.x, z.z);
}
function stompFx(x, y, z, r) { // dupnutie titana: prach do kruhu a otras zeme
  burst([x, y, z], 0x8a8070, 26, r * 0.9, 0.9, 0.9, 1, 2.5);
  burst([x, y, z], 0x5a5348, 12, r * 0.5, 0.25, 0.7, 12);
  const d = me ? Math.hypot(me.x - x, me.z - z) : 99;
  shake = Math.max(shake, clamp(1.2 - d / 30, 0, 1)); sfx('boom', clamp(1 - d / 80, 0.1, 0.9));
}
function zField() { // raz za sekundu prepočítaj cesty k živým obrancom
  if (now < Z.fieldAt) return;
  Z.fieldAt = now + 1;
  Z.field = flowField(GRID, [...ents.values()].filter((e) => e.team === 'A' && e.alive).map((e) => [e.x, e.z]));
}
function zombieTick(dt) {
  const humans = [...ents.values()].filter((e) => e.team === 'A' && !e.isBot), zs = [...ents.values()].filter((e) => e.isZombie);
  if (humans.length && humans.every((e) => !e.alive)) { endMatch(); return; } // všetci hráči naraz mŕtvi = koniec
  const alive = zs.filter((e) => e.alive).length;
  if (Z.evacEnd) { // evakuácia: vyhráte, keď sú všetci živí hráči pri vrtuľníku; horda neprestáva
    Z.evac = Math.max(0, Math.ceil(Z.evacEnd - now));
    const [ex, ez] = evacSpot(), liv = humans.filter((e) => e.alive);
    if (liv.length && liv.every((e) => Math.hypot(e.x - ex, e.z - ez) < 8)) { Z.won = true; endMatch(); return; }
    if (!Z.evac) { endMatch(); return; }
    Z.toSpawn = Math.max(Z.toSpawn, 3);
  }
  Z.left = Z.toSpawn + alive;
  Z.brk = Z.on ? 0 : Math.max(0, Math.ceil(Z.breakUntil - now));
  if (!Z.on) {
    if (now < Z.breakUntil) return;
    if (MAP.turn) { Z.wave = 1; Z.on = true; Z.toSpawn = 0; turnGirls(zs, humans.length > 1); send({ t: 'turn' }); return; } // Kuzmice: žiadna horda, premenia sa ženy
    Z.wave++; Z.on = true; Z.toSpawn = 14 + Z.wave * 8 + (humans.length > 1 ? 12 : 0); // vlna 1: 22, vlna 10: 94, vlna 20: 174 zombíkov
    Z.bossDue = Z.wave % 5 === 0; // každá piata vlna: titan s družinou
    Z.dirs = pickDirs(Z.wave); // odkiaľ vlna príde (šípky na minimape)
    if (Z.wave % 3 === 0 || Math.random() < 0.45) dropCrate(crateSpot(), randSpec()); // špeciálna debna ďalej od základne
    const txt = 'VLNA ' + Z.wave + (Z.bossDue ? ' · ⚠ TITAN' : Z.wave % 4 === 0 ? ' · BEŽCI' : '') + (Z.dirs.length ? ' · ' + dirText(Z.dirs) : '');
    pop(txt, 'red'); sfx('sting'); say(Z.bossDue ? 'z_boss' : 'z_wave');
    send({ t: 'pop', s: txt });
    return;
  }
  zField();
  if (Z.toSpawn > 0 && now >= Z.next) {
    const w = Z.wave, duo = humans.length > 1;
    if (Z.bossDue && titan(zs, bossSpot(humans), w, duo)) { Z.bossDue = false; Z.toSpawn = Math.max(0, Z.toSpawn - 9); }
    const e = zs.find((x) => !x.alive), p = zSpot(humans);
    if (e && p && Z.toSpawn > 0) { raise(e, zKind(w), p[0] + rnd(-4, 4), p[1] + rnd(-4, 4), w, duo); Z.toSpawn--; }
    Z.next = now + Math.max(0.15, 0.7 - w * 0.04);
  }
  if (Z.toSpawn === 0 && alive === 0) {
    if (MAP.turn) { Z.won = true; endMatch(); return; }
    Z.on = false; Z.breakUntil = now + 15;
    if (Z.wave >= WAVES) { startEvac(); return; }
    quip('wave'); pop(`VLNA ${Z.wave} PREŽITÁ`); send({ t: 'pop', s: `VLNA ${Z.wave} PREŽITÁ` });
    if (Z.wave % 3 === 0) { const f = farSpawns(110), p = f[(Math.random() * Math.ceil(f.length / 3)) | 0]; supplyDrop(p); send({ t: 'drop', p }); say('z_drop'); } // každá tretia vlna: zásoby ďaleko od základne
  }
}
// voľná priamka vo výške y nad zemou: 0,5 m = dá sa tam dôjsť (pod parapetom okna je stena), 1,4 m = dosiahne rukou (aj cez okno)
function clearTo(a, t, y) {
  const dx = t.x - a.x, dy = t.y - a.y, dz = t.z - a.z, d = Math.hypot(dx, dy, dz) || 1;
  return rayMap([a.x, a.y + y, a.z], [dx / d, dy / d, dz / d], RAY, d) >= d - 0.4;
}
// krok po mriežke k obrancom; pri tenkej stene domu je bunka zombíka „plná“, vtedy nesmie skočiť do susednej bunky cez stenu
function zStep(z, D = Z.field) { // D = mapa ciest (zombíci k obrancom, preživší k hráčom)
  if (!D) return null; // mapa ciest ešte nie je (zombík oživený mimo vlny)
  const { g, n, half } = GRID, ci = clamp(Math.floor(z.x + half), 0, n - 1), cj = clamp(Math.floor(z.z + half), 0, n - 1), wall = g[ci * n + cj];
  if (!wall) return flowStep(GRID, D, z.x, z.z);
  let best = 65535, s = null;
  for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) {
    if (i < 0 || j < 0 || i >= n || j >= n || g[i * n + j] || D[i * n + j] >= best) continue;
    const tx = i - half + 0.5, tz = j - half + 0.5, dx = tx - z.x, dz = tz - z.z, d = Math.hypot(dx, dz) || 1;
    if (rayMap([z.x, z.y + 0.5, z.z], [dx / d, 0, dz / d], RAY, d) < d - 0.05) continue; // za stenou
    best = D[i * n + j]; s = [tx, tz];
  }
  return s;
}
function updateZombie(z, dt) {
  let t = null, bd = 1e9;
  for (const e of ents.values()) { if (e.team !== 'A' || !e.alive) continue; const d = Math.hypot(e.x - z.x, e.z - z.z) + Math.abs(e.y - z.y); if (d < bd) { bd = d; t = e; } }
  let mx = 0, mz = 0, climb = false;
  const TI = z.zk === 4; // titan: dlhé ruky, dupnutie, len široké ulice
  if (t) {
    const dx = t.x - z.x, dz = t.z - z.z, hd = Math.hypot(dx, dz), dy = t.y - z.y;
    const see = hd < 14 && clearTo(z, t, 0.5); // priamo ide len tam, kam sa dá dôjsť (nie k oknu)
    if (z.zk === 5 && hd < 2.4 && Math.abs(dy) < 2.5) { zBoom(z, z.id); return; } // výbušák dobehol k hráčovi
    if (TI && hd < 10 && Math.abs(dy) < 6 && now >= z.stompAt) { z.stompAt = now + 3.5; doBoom(z.x, z.y + 0.3, z.z, 10, 45, z.id, 'stomp', true); } // dupnutie: tlaková vlna aj cez steny
    if (hd < (TI ? 4.5 : 1.5) && Math.abs(dy) < (TI ? 9 : 2.2) && clearTo(z, t, 1.4)) { // úder (cez stenu nie, cez okno áno)
      if (now >= z.nextAtk) {
        z.nextAtk = now + 1;
        const v = t.inVeh && vehicles.get(t.inVeh);
        if (v) hitVeh(v, z.zdmg * 3, z.id, 'zombie', true); else hitEnt(t, z.zdmg, z.id, false, 'zombie');
        if (me) sfx('growl', distVol(z.x, z.z, 0.7));
      }
    } else if (z.zk === 3 && hd < 22 && hd > 4 && Math.abs(dy) < 8 && canSee(z, t)) { // pľuvač zastane a pľuje kyselinu oblúkom; keď je hráč blízko, cúva
      if (hd < 8) { mx = -dx / hd; mz = -dz / hd; }
      z.yaw += clamp(angDiff(z.yaw, Math.atan2(-dx, -dz)), -6 * dt, 6 * dt);
      if (now >= z.nextAtk) {
        z.nextAtk = now + 2.5;
        const a = [z.x, z.y + 1.5, z.z], T = hd / 22, vel = [dx / T, (dy - 0.5) / T + 3 * T, dz / T].map(r2);
        launch('spit', a, vel, z.id, null, true);
        send({ t: 'p', k: 'spit', a: a.map(r2), d: vel, by: z.id });
      }
    } else if (!TI && ((hd < 3.5 && dy > 1) || ((see || !Z.field) && now > (z.flowUntil || 0)))) { // vidí ho: ide priamo; pod obrancom na streche lezie po stene
      mx = dx / (hd || 1); mz = dz / (hd || 1); climb = dy > 0.4 && hd < 3.5 && (dy > 1 || z.blk);
      z.stuckT = z.blk && !climb ? (z.stuckT || 0) + dt : 0;
      if (z.stuckT > 1.2) { z.stuckT = 0; z.flowUntil = now + 3; } // zasekol sa o stenu pod oknom: obíde dom k dverám
      if (z.zk === 1 && hd > 2.5 && hd < 7 && Math.abs(dy) < 1.5 && now > (z.lungeT || 0)) { z.lungeT = now + 3; z.lungeEnd = now + 0.5; z.vy = 4.5; } // bežec skočí po hráčovi
    } else if (z.zk === 2 && hd < 25 && Math.abs(dy) < 3 && Z.field && Z.field[clamp(Math.floor(z.x + GRID.half), 0, GRID.n - 1) * GRID.n + clamp(Math.floor(z.z + GRID.half), 0, GRID.n - 1)] > hd * 1.8 + 6) { // obor neobchádza: ide rovno cez val či múr (oborSmash)
      mx = dx / hd; mz = dz / hd;
    } else { const s = TI ? (hd < 12 && see ? null : titanStep(z)) : zStep(z, (laneOn(z, bd) && laneField(z.lane)) || Z.field); if (s) { const ex = s[0] - z.x, ez = s[1] - z.z, l = Math.hypot(ex, ez) || 1; mx = ex / l; mz = ez / l; } else { mx = dx / hd; mz = dz / hd; } }
  }
  if (mx || mz) z.yaw += clamp(angDiff(z.yaw, Math.atan2(-mx, -mz)), -6 * dt, 6 * dt);
  z.vy = climb ? 3.2 : Math.max(z.vy - 22 * dt, -30);
  const px = z.x, pz = z.z;
  const sp = z.zspd * (bd > 70 ? 2.2 : 1) * (now < (z.stag || 0) ? 0.35 : 1) // cez polia bežia, pri základni spomalia, zásah ich pribrzdí
    * (now < (z.alert || 0) ? 1.3 : bd > 25 && !TI ? 0.85 : 1) * (now < (z.lungeEnd || 0) ? 2 : 1) * (z.zk === 5 && z.hp < (z.mhp || 1) * 0.6 ? 1.6 : 1); // skok bežca; ranený výbušák sa rozbehne
  if (TI && now < z.ghostT) { z.x += mx * sp * dt; z.z += mz * sp * dt; } // titan sa pretlačí, keď ostane visieť na rohu domu
  else z.blk = moveBody(z, (mx * sp + z.kx) * dt, z.vy * dt, (mz * sp + z.kz) * dt, DYN);
  damp(z, dt);
  z.moving = Math.hypot(z.x - px, z.z - pz) > 0.3 * dt;
  if (TI) { z.tStuck = (mx || mz) && !z.moving ? z.tStuck + dt : 0; if (z.tStuck > 2.5) { z.tStuck = 0; z.ghostT = now + 1.5; } }
  if (z.blk && barrs.length && now >= z.nextAtk) { // stojí pri barikáde: búši do nej
    const b = barrs.find(({ box: q }) => z.x > q.min[0] - 0.8 && z.x < q.max[0] + 0.8 && z.z > q.min[2] - 0.8 && z.z < q.max[2] + 0.8 && Math.abs(z.y - q.min[1]) < 1.5);
    if (b) { z.nextAtk = now + 1; hitBarr(b, z.zdmg * 2); }
  }
  z.pushT = z.blk && !z.moving && (mx || mz) ? (z.pushT || 0) + dt : 0;
  if (z.zk === 2 && t && bd < 40 && z.pushT > 0.8 && now > (z.smashT || 0)) oborSmash(z, mx, mz);
  if (z.y < -5) { z.alive = false; }
}
// obor zaseknutý o prekážku na ceste k hráčovi do nej búši: debnu či plot rozbije, val, vrecia a múr po troch úderoch prerazí
const SMASH = new Set(['hesco', 'sandbag', 'house', 'wall', 'concrete', 'container']);
function oborSmash(z, mx, mz) {
  const l = Math.hypot(mx, mz) || 1, d = [mx / l, 0, mz / l], h = rayHit([z.x, z.y + 1, z.z], d, BOXES, 2.2), b = h.b;
  if (!b || h.t >= 2.2 || b.hide) return;
  z.smashT = now + 1.1; z.nextAtk = now + 1.1;
  const p = [z.x + d[0] * h.t, z.y + 1, z.z + d[2] * h.t];
  burst(p, 0x9a948a, 8, 3, 0.5, 0.9, 2, 1.2);
  if (me) { sfx('growl', distVol(p[0], p[2], 0.8)); shake = Math.max(shake, clamp(0.5 - Math.hypot(me.x - p[0], me.z - p[2]) / 40, 0, 0.5)); }
  if (canBreak(b)) { breakBox(b); return; }
  if (!SMASH.has(b.k) || (z.smashN = (z.smashN || 0) + 1) < 3) return;
  z.smashN = 0;
  const c = [p[0] + d[0] * 0.3, Math.max(1, p[1]), p[2] + d[2] * 0.3].map(r2);
  if (blast(c, 1.1)) { send({ t: 'cv', p: c, r: 1.1 }); if (b.k === 'hesco') { pop('⚠ OBOR PRERAZIL VAL!', 'red'); send({ t: 'pop', s: '⚠ OBOR PRERAZIL VAL!' }); } }
}
// smery útoku hordy (MAP.zdirs, 8 strán) a obchádzky okolo základne (MAP.lanes): počíta sa raz pre mapu, u oboch hráčov rovnako
const DIRN = ['SEVER', 'SEVEROVÝCHOD', 'VÝCHOD', 'JUHOVÝCHOD', 'JUH', 'JUHOZÁPAD', 'ZÁPAD', 'SEVEROZÁPAD'];
function zPrep() {
  if (!MAP.zdirs) {
    MAP.home = MAP.base || MAP.playerSpawns?.[0] || MAP.spawns[0];
    MAP.zdirs = ringSpots(GRID, MAP.D, MAP.home, 80, 170);
    MAP.lanes = ringSpots(GRID, MAP.D, MAP.home, 45, 60, 8, 1).map((L) => L[0] || null);
  }
  if (LF.grid !== GRID) LF = { grid: GRID, f: MAP.lanes.map((p) => p && flowField(GRID, [p])) }; // pri načítaní, nie uprostred vlny
}
const sectorOf = (x, z) => ((Math.round(Math.atan2(x - MAP.home[0], -(z - MAP.home[1])) / (Math.PI / 4)) % 8) + 8) % 8;
function pickDirs(w) { // prvé vlny prídu odkiaľ pôvodná horda (od Orkucian), potom z jednej až troch náhodných strán
  const ok = [0, 1, 2, 3, 4, 5, 6, 7].filter((s) => MAP.zdirs?.[s]?.length);
  if (!ok.length) return [];
  const zs = MAP.zombieSpawns || [], s0 = zs.length ? sectorOf(zs.reduce((a, p) => a + p[0], 0) / zs.length, zs.reduce((a, p) => a + p[1], 0) / zs.length) : ok[0];
  if (w <= 2) return [ok.includes(s0) ? s0 : ok[0]];
  const k = Math.min(ok.length, w >= 12 ? 3 : w >= 6 ? 2 : 1), out = [];
  while (out.length < k) { const s = ok[(Math.random() * ok.length) | 0]; if (!out.includes(s)) out.push(s); }
  return out;
}
const rotD = () => +MAP?.render?.rotDeg || 0; // mapa z OSM je otočená, aby boli domy rovno; skutočný sever je o −rotDeg° od osi −z
const dirText = (d) => (d.length > 2 ? 'Z 3 STRÁN' : d.map((s) => DIRN[(((Math.round((s * 45 + rotD()) / 45)) % 8) + 8) % 8]).join(' + ')); // svetové strany podľa skutočnosti
// obchádzka: zombík ide najprv k bodu okolo základne zo svojej strany (alebo susednej), aby horda prišla k viacerým bránam naraz
function laneFor(x, z) {
  if (!MAP.lanes) return -1;
  const s = sectorOf(x, z), c = (s + [0, 0, 1, 7][(Math.random() * 4) | 0]) % 8;
  return MAP.lanes[c] ? c : MAP.lanes[s] ? s : -1;
}
function laneOn(z, bd) { // obchádzku zruší, keď k bodu dorazil, keď je hráč blízko alebo keď hráči nie sú pri základni
  const P = z.lane >= 0 && MAP.lanes?.[z.lane];
  if (!P) return false;
  const far = [...ents.values()].every((e) => e.team !== 'A' || !e.alive || Math.hypot(e.x - MAP.home[0], e.z - MAP.home[1]) > 70);
  if (Math.hypot(z.x - P[0], z.z - P[1]) < 6 || bd < 30 || far) { z.lane = -1; return false; }
  return true;
}
let LF = { grid: null, f: [] }, lfAt = 0;
function laneField(i) { // mapa ciest k bodu obchádzky; po diere v múre (nová mriežka) sa prepočíta, najviac jedna za snímok (inak null = obyčajná cesta)
  if (LF.grid !== GRID) LF = { grid: GRID, f: [] };
  if (!LF.f[i] && lfAt !== now) { lfAt = now; LF.f[i] = flowField(GRID, [MAP.lanes[i]]); }
  return LF.f[i] || null;
}
function dropBag(x, z) { addPickup(x, z, 'bag', true); }

// ---- ciele proti horde: zhodené zásoby ďaleko od základne a evakuácia po poslednej vlne ----
// miesta zoradené od najvzdialenejšieho od základne, najviac max metrov (aby sa to dalo stihnúť pešo)
const farSpawns = (max) => { const o = MAP.base || MAP.spawns[0], d = (p) => Math.hypot(p[0] - o[0], p[1] - o[1]), l = [...MAP.spawns].sort((a, b) => d(b) - d(a)), f = l.filter((p) => d(p) <= max); return f.length ? f : l.slice(-1); };
const evacSpot = () => farSpawns(130)[0]; // rovnaké u oboch hráčov
function supplyDrop(p) { addPickup(p[0], p[1], 'drop', true); showPing(p[0], 0, p[1], 0x5dff7a, 60); pop('📦 ZÁSOBY ZHODENÉ · +250 💰 · zelený lúč'); sfx('uav'); }
function startEvac() {
  Z.evacEnd = now + 75; Z.on = true; Z.toSpawn = 10;
  pop('🚁 EVAKUÁCIA · BEŽTE K VRTUĽNÍKU', 'red'); send({ t: 'pop', s: '🚁 EVAKUÁCIA · BEŽTE K VRTUĽNÍKU' }); say('z_evac');
}
let evacG = null;
function hideEvac() { if (evacG) evacG.g.visible = false; Z.evac = 0; Z.evacEnd = 0; }
function tickEvac(dt) { // vrtuľník klesá nad miestom evakuácie, pod ním zelený lúč
  if (!(Z.evac > 0) || match.mode !== 'zombie') { if (evacG) evacG.g.visible = false; return; }
  if (!evacG) { evacG = vehModel('heli', 0x5a6b3c); evacG.g.add(new THREE.Mesh(pingGeo, new THREE.MeshBasicMaterial({ color: 0x5dff7a, transparent: true, opacity: 0.6 }))); scene.add(evacG.g); }
  const [x, z] = evacSpot();
  evacG.g.visible = true;
  evacG.g.position.set(x, 3 + Z.evac * 0.1, z);
  evacG.g.children[evacG.g.children.length - 1].position.y = -12;
  evacG.rotor.rotation.y += dt * 28; evacG.trotor.rotation.x += dt * 40;
}

// ---- značky pre spoluhráča: lúč na mieste, kam sa pozeráš ----
const pings = [], pingGeo = new THREE.CylinderGeometry(0.12, 0.12, 30, 6);
function showPing(x, y, z, col = 0xffd23a, life = 8) {
  const m = new THREE.Mesh(pingGeo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.7, depthTest: false }));
  m.position.set(x, y + 15, z); m.renderOrder = 5; scene.add(m);
  pings.push({ m, until: now + life });
}
function tickPings() { for (let i = pings.length - 1; i >= 0; i--) if (now > pings[i].until || state !== 'play') { scene.remove(pings[i].m); pings[i].m.material.dispose(); pings.splice(i, 1); } }
function ping() {
  if (!me?.alive || now < (me.pingT || 0)) return;
  me.pingT = now + 1;
  const p = castShot(eye(me), dirOf(me.yaw, me.pitch), me, 200).point.map(r2);
  showPing(...p); sfx('ready', 0.5); send({ t: 'ping', p });
}

// ---- výhody medzi vlnami: po každej prežitej vlne jedna z troch náhodných, platí do konca zápasu ----
const PERKS = {
  rel: ['Rýchle ruky', '🔄', 'nabíjanie −25 %'], spd: ['Ľahké nohy', '👟', 'pohyb +8 %'], regen: ['Tuhý koreň', '💚', 'život +2 za sekundu'],
  dmg: ['Ostré náboje', '🔥', 'poškodenie +12 %'], arm: ['Hrubá koža', '🛡', 'zranenia −12 %'], cash: ['Výplata', '💰', '+200 hneď'],
};
const perk = { rel: 1, spd: 1, regen: 0, arm: 1 };
let perkPick = [];
function offerPerks() {
  perkPick = Object.keys(PERKS).sort(() => Math.random() - 0.5).slice(0, 3);
  $('perks').innerHTML = '<b>VYBER SI VÝHODU</b>' + perkPick.map((k, i) => `<button class="ibtn" data-p="${k}"><b>${PERKS[k][1]}</b>${TOUCH ? '' : '[' + 'JKL'[i] + '] '}${PERKS[k][0]}<small>${PERKS[k][2]}</small></button>`).join('');
  $('perks').classList.remove('hidden');
}
function closePerks() { perkPick = []; $('perks').classList.add('hidden'); }
function takePerk(k) {
  if (!perkPick.includes(k)) return;
  closePerks();
  if (k === 'rel') perk.rel *= 0.75; else if (k === 'spd') perk.spd *= 1.08; else if (k === 'regen') perk.regen += 2; else if (k === 'dmg') dmgMul += 0.12; else if (k === 'arm') perk.arm *= 0.88; else cash += 200;
  pop('✅ ' + PERKS[k][0].toUpperCase()); sfx('ready');
}

const nearFree = (x, z) => { // voľné miesto mimo stien aj vozidiel (pri tanku na základni by preživší uviazli)
  for (let d = 0; d < 12; d += 0.5) for (let a = 0; a < 8; a++) {
    const px = x + Math.cos((a * Math.PI) / 4) * d, pz = z + Math.sin((a * Math.PI) / 4) * d;
    if (!blockedAt(BOXES, px, pz, 0.45) && ![...vehicles.values()].some((v) => Math.hypot(v.x - px, v.z - pz) < v.r + 1.5)) return [px, pz];
  }
  return [x, z];
};
// zombík príde z okolia mimo dohľadu: 30–75 m od najbližšieho živého hráča
function spawnSpot(hs) {
  let best = null, bd = 1e9;
  for (const p of [...(MAP.zombieSpawns || []), ...(MAP.open || []), ...MAP.spawns]) {
    const d = Math.min(...hs.map((e) => Math.hypot(e.x - p[0], e.z - p[1]))), k = d >= 30 && d <= 75 ? Math.random() * 10 : Math.abs(d - 50) + 20;
    if (k < bd) { bd = k; best = p; }
  }
  return best;
}
const inR = (e, t, r) => Math.hypot(e.x - t.x, e.z - t.z) < r && (t.y == null || e.y > t.y - 1); // strecha: musí byť hore
// ---- cesty zombíkov (nastavenie „Cesty zombíkov“): červené bodky na zemi a čiary na minimape, kade sa horda blíži ----
const PATH_N = 900, pathPts = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(PATH_N * 3).fill(-9999), 3)).setAttribute('color', new THREE.BufferAttribute(new Float32Array(PATH_N * 4), 4)),
  new THREE.PointsMaterial({ map: glowTex, size: 0.9, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); // žiaria a hmla ich neskryje (taktický pohľad)
pathPts.frustumCulled = false; pathPts.visible = false; scene.add(pathPts);
let zPaths = [], pathAt = 0, vizF = null, vizAt = 0;
function tickPaths() {
  const on = !!cfg.paths && state === 'play' && match.mode === 'zombie' && !!me && !!GRID;
  pathPts.visible = on;
  if (!on) { zPaths = []; return; }
  if (now < pathAt) return;
  pathAt = now + 0.35;
  let F = role !== 'guest' && Z.field;
  if (!F) { if (now > vizAt || !vizF) { vizAt = now + 1; vizF = flowField(GRID, [...ents.values()].filter((e) => e.team === 'A' && e.alive).map((e) => [e.x, e.z])); } F = vizF; } // hosť si mapu ciest počíta sám
  const pos = pathPts.geometry.attributes.position, col = pathPts.geometry.attributes.color, md = (z) => Math.abs(z.x - me.x) + Math.abs(z.z - me.z);
  let k = 0;
  zPaths = [];
  for (const z of [...ents.values()].filter((z) => z.isZombie && z.alive && md(z) < 260).sort((a, b) => md(a) - md(b)).slice(0, 30)) {
    let L = (z.lane >= 0 && MAP.lanes?.[z.lane] && laneField(z.lane)) || F, x = z.x, y = z.z;
    const line = [[x, y]];
    for (let i = 0; i < 34; i++) { // najprv k bodu obchádzky, potom k hráčom
      let s = flowStep(GRID, L, x, y);
      if (!s && L !== F) { L = F; s = flowStep(GRID, L, x, y); }
      if (!s) break;
      [x, y] = s; line.push(s);
    }
    zPaths.push(line);
    for (let i = 1; i < line.length && k < PATH_N; i += 2) { pos.setXYZ(k, line[i][0], 0.2, line[i][1]); col.setXYZW(k++, 1, 0.12, 0.08, 0.9 - i / 45); }
  }
  for (let i = k; i < PATH_N; i++) pos.array[i * 3 + 1] = -9999;
  pos.needsUpdate = col.needsUpdate = true;
}

// ---- dabing: titulky a hlas (nahrávka z hlasy/ podľa hlasy/zoznam.json, inak slovenský hlas zariadenia, inak len titulky) ----
let skVoice = null, sayEnd = 0, sayAudio = null;
const sayQ = [], voiceFiles = new Map(), voiceBuf = new Map(); // id → súbor, id → dekódovaný zvuk
fetch('hlasy/zoznam.json').then((r) => (r.ok ? r.json() : [])).then((l) => { for (const f of l) { const s = String(f); voiceFiles.set(s.replace(/\.\w+$/, ''), /\.\w+$/.test(s) ? s : s + '.mp3'); } }).catch(() => {});
async function voiceLoad(id) { // nahrávku dekóduje raz a pamätá si ju
  if (!voiceBuf.has(id)) voiceBuf.set(id, fetch('hlasy/' + voiceFiles.get(id)).then((r) => r.arrayBuffer()).then((b) => AC.decodeAudioData(b)).catch(() => null));
  return voiceBuf.get(id);
}
async function voicePlay(id, radio = true) { // nahrávka znie ako z vysielačky: bez hĺbok a výšok, trocha skreslená, so šumom na začiatku
  const b = await voiceLoad(id);
  if (!b || !AC) return;
  ambDuck(b.duration);
  if (!radio) { const s = AC.createBufferSource(), g = AC.createGain(); g.gain.value = 1.5; s.buffer = b; s.connect(g).connect(AC.destination); s.start(); return; } // postava pri hráčovi: čistý hlas, o kus hlasnejší
  const s = AC.createBufferSource(), hp = AC.createBiquadFilter(), lp = AC.createBiquadFilter(), sh = AC.createWaveShaper(), g = AC.createGain();
  hp.type = 'highpass'; hp.frequency.value = 320; lp.type = 'lowpass'; lp.frequency.value = 3400;
  sh.curve = Float32Array.from({ length: 256 }, (_, i) => Math.tanh(((i / 255) * 2 - 1) * 2.2) / Math.tanh(2.2)); g.gain.value = 1.3;
  s.buffer = b; s.connect(hp).connect(lp).connect(sh).connect(g).connect(AC.destination); s.start();
  sayAudio = s; sayEnd = Math.max(sayEnd, now + b.duration + 0.35);
}
const pickVoice = () => { skVoice = window.speechSynthesis?.getVoices().find((v) => /^sk/i.test(v.lang)) || null; };
pickVoice(); window.speechSynthesis?.addEventListener?.('voiceschanged', pickVoice);
const lineDur = (id) => Math.max(2.6, LINES[id][1].length * 0.072); // ako dlho visia titulky
function say(id, net = true) { if (!LINES[id]) return; sayQ.push(id); if (net) send({ t: 'say', id }); }
function tickSay() {
  if (now < sayEnd) return;
  if (!sayQ.length) { if (sayEnd) { sayEnd = 0; $('sub').classList.add('hidden'); music?.duck(false); } return; }
  const id = sayQ.shift(), [who, text] = LINES[id], S = SPEAKERS[who] || {};
  $('sub').innerHTML = `<b style="color:${S.c || '#fff'}">${esc(who)}</b> ${esc(text)}`;
  $('sub').classList.remove('hidden');
  sayEnd = now + lineDur(id); music?.duck(true);
  if (!cfg.voice) return;
  sfx('radio', 0.6); // cvaknutie a šum vysielačky
  if (voiceFiles.has(id)) voicePlay(id);
  else if (skVoice) { const u = new SpeechSynthesisUtterance(text); u.voice = skVoice; u.lang = skVoice.lang; u.pitch = S.p || 1; u.rate = S.r || 1; speechSynthesis.speak(u); }
}
function sayStop() { sayQ.length = 0; sayEnd = 0; $('sub').classList.add('hidden'); window.speechSynthesis?.cancel(); try { sayAudio?.stop(); } catch {} music?.duck(false); }
// nálada hudby podľa toho, čo sa deje
function musicMood() {
  if (state !== 'play') return state === 'end' ? 'calm' : 'menu';
  if (match.mode !== 'zombie') return 'tension';
  if (Z.evac > 0) return 'evac';
  let boss = false, near = false;
  for (const e of ents.values()) if (e.isZombie && e.alive) { if (e.zk === 4) boss = true; if (me && Math.abs(e.x - me.x) + Math.abs(e.z - me.z) < 70) near = true; }
  return boss ? 'boss' : Z.brk > 0 ? 'calm' : near ? 'fight' : 'tension';
}

// ---------- batoh: predmety s účinkom na 10 sekúnd ----------
const ITEMS = {
  medkit: ['Lekárnička', '🩹', '+70 života, zastaví krvácanie'], morf: ['Morffilum', '💉', 'necítiš bolesť: zranenia −60 %'],
  lsd: ['LSD papierik', '🌈', 'farby a všetci nepriatelia na radare'], koleso: ['Koleso', '💊', 'rýchlejšia streľba'],
  piko: ['Piko', '❄️', 'beháš a nabíjaš rýchlo, ruky sa trasú'], mdma: ['MDMA', '💗', 'život sa sám dopĺňa'],
  trava: ['Tráva', '🌿', 'pokojná ruka, pomalšie nohy'], energ: ['Energeťák', '⚡', 'šprint a výskok'],
  vesta: ['Nepriestrelná vesta', '🦺', 'zranenia −40 % do smrti'], nocne: ['Nočné videnie', '🥽', 'zelený obraz v tme, 30 s'], jet: ['Jetpack', '🚀', '10 s lietania: skok = stúpaj'],
};
const IKEYS = Object.keys(ITEMS);
let bag = {}, fx = {}, bagOpen = false, fxStr = '';
const has = (k) => now < (fx[k] || 0);
function newBag() {
  bag = { medkit: 1, morf: 1 }; fx = {};
  for (let i = 0; i < 2; i++) { const k = IKEYS[2 + ((Math.random() * (IKEYS.length - 2)) | 0)]; bag[k] = (bag[k] || 0) + 1; }
}
function renderBag() {
  const zm = match.mode === 'zombie', G = $('bagGrid'); // proti horde široký panel s 8 stĺpcami: predmety aj obchod sa zmestia bez posúvania
  G.style.gridTemplateColumns = zm ? 'repeat(8, 1fr)' : ''; G.parentElement.style.maxWidth = zm ? '720px' : ''; G.parentElement.style.width = zm ? '96vw' : ''; G.nextElementSibling.style.display = zm ? 'none' : ''; G.style.gap = zm ? '4px' : '';
  G.innerHTML = IKEYS.map((k) => `<button class="ibtn" data-i="${k}" ${bag[k] ? '' : 'disabled'}><b>${ITEMS[k][1]}</b>${ITEMS[k][0]} <i>${bag[k] || 0}×</i><small>${ITEMS[k][2]}</small></button>`).join('')
    + (zm ? `<div style="grid-column:1/-1;font-weight:900;margin-top:4px">🛒 OBCHOD · máš ${cash} 💰</div>` + Object.entries(SHOP).map(([k, s]) => `<button class="ibtn" data-s="${k}" ${cash >= s[2] ? '' : 'disabled'}><b>${s[1]}</b>${s[0]} <i>${s[2]} 💰</i><small>${s[3]}</small></button>`).join('') : '');
}
function toggleBag(open = !bagOpen) {
  if (state !== 'play') open = false;
  if (open === bagOpen) return;
  bagOpen = open;
  $('bag').classList.toggle('hidden', !open); $('talk').classList.add('hidden');
  if (open) { renderBag(); document.exitPointerLock?.(); Object.assign(input, { fire: false, fwd: 0, str: 0 }); } else if (state === 'play') lockMouse();
}
const itemCd = {};
function useItem(k) {
  if (!me?.alive || !(bag[k] > 0)) return;
  if (now < (itemCd[k] || 0)) return toast(`${ITEMS[k][1]} nabíja sa · ${Math.ceil(itemCd[k] - now)} s`); // silná výbava sa nedá spamovať
  if (k === 'medkit') { if (me.hp >= 100) { toast('Si zdravý, lekárničku si nechaj'); return; } me.hp = Math.min(100, me.hp + 70); me.bleed = me.bleedFx = 0; }
  else if (k === 'vesta') { if (armor) { toast('Vestu už máš'); return; } armor = true; }
  else if (k === 'nocne') fx[k] = now + 30;
  else fx[k] = now + 10;
  if (k === 'jet' || k === 'nocne' || k === 'vesta') itemCd[k] = fx[k] ? fx[k] + 20 : now + 20; // 20 s po skončení účinku
  bag[k]--;
  sfx('ready'); pop(ITEMS[k][1] + ' ' + ITEMS[k][0].toUpperCase());
  toggleBag(false);
}
// obraz podľa toho, čo práve účinkuje (CSS filter na plátne)
function fxFilter() {
  const f = [], t = now;
  if (has('lsd')) f.push(`hue-rotate(${Math.round(t * 140) % 360}deg) saturate(2.4)`);
  if (has('koleso')) f.push(`saturate(1.7) brightness(${(1.08 + 0.12 * Math.sin(t * 9)).toFixed(2)})`);
  if (has('piko')) f.push('contrast(1.35) saturate(0.8)');
  if (has('mdma')) f.push('sepia(0.35) saturate(1.6) hue-rotate(-20deg)');
  if (has('trava')) f.push('blur(0.7px) hue-rotate(35deg) saturate(0.85)');
  if (has('morf')) f.push('saturate(0.45) brightness(1.05)');
  if (has('energ')) f.push('brightness(1.1) contrast(1.1)');
  if (has('nocne')) f.push('brightness(1.55) contrast(1.15) sepia(1) hue-rotate(65deg) saturate(2.6)'); // nočné videnie: zelený obraz
  if (now < stunEnd) { const q = clamp((stunEnd - now) / 2, 0, 1) * stunK; f.push(`blur(${(q * 3).toFixed(1)}px) brightness(${(1 + q * 0.5).toFixed(2)})`); }
  const s = f.join(' ');
  if (s !== fxStr) canvas.style.filter = fxStr = s;
  const act = IKEYS.filter(has).map((k) => `${ITEMS[k][1]} ${Math.ceil(fx[k] - now)}`).join('  ');
  const pwt = [now < pw.god ? `🛡️ ${Math.ceil(pw.god - now)}` : '', now < pw.guns ? `🔫 ${Math.ceil(pw.guns - now)}` : '', now < pw.drone ? `🛸 ${Math.ceil(pw.drone - now)}` : ''].filter(Boolean).join('  ');
  setText('fxbar', [act, pwt].filter(Boolean).join('  '));
}
// zásoby na mape: batohy (vidí a berie si ich každý sám) a zásobovacia debna v základni
const pickups = [];
let hasKey = false; // kľúč od vrtuľníka za domom (MAP.key)
const bagGeo = new THREE.BoxGeometry(0.5, 0.6, 0.35);
function addPickup(x, z, kind, once) {
  const big = kind !== 'bag', m = new THREE.Mesh(bagGeo, new THREE.MeshLambertMaterial({ color: big ? 0x3f7a3a : 0xc77a2a, emissive: big ? 0x0a2a0a : 0x3a2000 }));
  if (big) m.scale.set(2, 1.2, 2.4);
  m.position.set(x, 0.55, z);
  scene.add(m);
  const p = { x, z, kind, once, m, at: 0 };
  pickups.push(p);
  return p;
}
function clearPickups() { for (const p of pickups) scene.remove(p.m); pickups.length = 0; }
// bonusy v domoch-úkrytoch (proti horde): let 20 s, nesmrteľnosť 20 s, všetky zbrane 2 min, neobmedzené drony 2 min
const pw = { god: 0, guns: 0, drone: 0 }, DRONES = ['dron', 'kamikaze', 'jed', 'dgranat'], PWK = ['fly', 'god', 'guns', 'drone'];
const PWI = { fly: ['Let', '🚀', 0x35d0ff, new THREE.OctahedronGeometry(0.4)], god: ['Nesmrteľnosť', '🛡️', 0xffd23a, new THREE.IcosahedronGeometry(0.38)], guns: ['Všetky zbrane', '🔫', 0xff4d3d, new THREE.BoxGeometry(0.62, 0.3, 0.3)], drone: ['Neobmedzený dron', '🛸', 0x5dff7a, new THREE.TetrahedronGeometry(0.46)] };
let pwSave = {}, droneCd = 0;
function addPower(x, z) {
  const p = addPickup(x, z, 'power', false), k = PWK[(Math.random() * PWK.length) | 0];
  p.m.geometry = PWI[k][3]; p.m.scale.set(1, 1, 1); p.m.material = new THREE.MeshLambertMaterial({ color: PWI[k][2], emissive: PWI[k][2], emissiveIntensity: 0.55 }); p.pk = k; p.m.position.y = 1;
  return p;
}
function tickPower() {
  for (const k of ['guns', 'drone']) if (pw[k] && now >= pw[k]) { pw[k] = 0; pop('⏱ ' + PWI[k][0].toUpperCase() + ' SKONČILO'); if (k === 'drone') { for (const d of DRONES) specs[d] = pwSave[d] || 0; updateSpecBtn(); } }
  if (pw.god && now >= pw.god) { pw.god = 0; pop('⏱ NESMRTEĽNOSŤ SKONČILA'); }
  if (now < pw.drone) { for (const d of DRONES) if (!(specs[d] > 0)) specs[d] = 1; updateSpecBtn(); }
}
function takePower(k) {
  pop(`${PWI[k][1]} ${PWI[k][0].toUpperCase()}${k === 'fly' || k === 'god' ? ' · 20 s' : ' · 2 min'}`); sfx('ready');
  if (k === 'fly') fx.jet = now + 20;
  else if (k === 'god') pw.god = now + 20;
  else if (k === 'guns') { pw.guns = now + 120; toast('Klávesa 1 / ikona pušky prepína všetky zbrane'); }
  else { if (!pw.drone) for (const d of DRONES) pwSave[d] = specs[d] || 0; pw.drone = now + 120; toast('🎯 Ťukni na 🎯 a posielaj drony, kedy chceš'); }
}
function cycleGun() { // s bonusom „všetky zbrane“ prepína pušku na ďalšiu v zozname
  const i = (WKEYS.indexOf(me.primary) + 1) % WKEYS.length, k = WKEYS[i];
  me.ammoBy[me.weapon] = me.ammo; me.primary = me.weapon = k; me.ammo = W[k].mag; me.reloadEnd = 0; me.nextShot = now + 0.3; adsT = 0; input.ads = false;
  buildVM(k); sfx('reload', 0.5); toast('🔫 ' + W[k].n);
}
function makePickups() {
  clearPickups();
  if (match.mode === 'zombie' && MAP.houses?.length) { for (const [a, c, e, f] of [...MAP.houses].sort(() => Math.random() - 0.5).slice(0, 14)) addPower((a + e) / 2, (c + f) / 2); }
  hasKey = false;
  if (MAP.key) { // kľúč od vrtuľníka (Kuzmice: na povale nad šatníkom); každý hráč si ho musí nájsť sám
    const p = addPickup(MAP.key[0], MAP.key[1], 'key', true);
    p.y = MAP.key[2]; p.m.scale.set(0.7, 0.2, 0.5); p.m.position.y = p.y + 0.95; p.m.material = new THREE.MeshLambertMaterial({ color: 0xffd23a, emissive: 0xffb000, emissiveIntensity: 0.7 });
  }
  if (MAP.supply) addPickup(MAP.supply[0], MAP.supply[1], 'supply');
  for (const [x, z] of [...MAP.spawns].sort(() => Math.random() - 0.5).slice(0, 8)) addPickup(x + 1.5, z + 1.5, 'bag');
}
function tickPickups(dt) {
  tickPower();
  for (let i = pickups.length - 1; i >= 0; i--) {
    const p = pickups[i];
    p.m.visible = now >= p.at;
    p.m.rotation.y += dt * (p.kind === 'supply' ? 0 : 2);
    if (p.kind === 'power') p.m.position.y = 1 + Math.sin(now * 2.5 + p.x) * 0.12;
    if (!p.m.visible || !me?.alive || me.inVeh || Math.abs(me.y - (p.y || 0)) > 2.5 || Math.hypot(me.x - p.x, me.z - p.z) > 1.7) continue;
    if (p.kind === 'key') { hasKey = true; pop('🔑 KĽÚČ OD VRTUĽNÍKA · stojí za domom'); sfx('ready', 0.7); scene.remove(p.m); pickups.splice(i, 1); continue; }
    if (p.kind === 'power') { takePower(p.pk); p.pk = PWK[(Math.random() * PWK.length) | 0]; p.m.geometry = PWI[p.pk][3]; p.m.material.color.setHex(PWI[p.pk][2]); p.m.material.emissive.setHex(PWI[p.pk][2]); p.at = now + 120; continue; }
    if (p.kind === 'drop') { cash += 250; me.nades = (NADE[me.gk] || NADE.frag).k; me.rockets = (LNCH[me.lk] || LNCH.rpg).rk; pop('📦 +250 💰 · GRANÁTY A RAKETY'); }
    else if (p.kind === 'supply') { bag.medkit = Math.max(bag.medkit || 0, 2); bag.morf = Math.max(bag.morf || 0, 1); me.nades = (NADE[me.gk] || NADE.frag).k; me.rockets = (LNCH[me.lk] || LNCH.rpg).rk; pop('ZÁSOBY DOPLNENÉ'); }
    else if (p.kind === 'spec') { specs[p.k] = (specs[p.k] || 0) + 1; updateSpecBtn(); pop(`${SPEC[p.k][1]} ${SPEC[p.k][0].toUpperCase()} · ťukni na 🎯`); send({ t: 'crx', id: p.id }); }
    else { const got = []; for (let n = 0; n < 2; n++) { const k = IKEYS[(Math.random() * IKEYS.length) | 0]; bag[k] = (bag[k] || 0) + 1; got.push(ITEMS[k][1]); } pop('BATOH ' + got.join(' ')); }
    sfx('ready', 0.7);
    if (p.once) { scene.remove(p.m); pickups.splice(i, 1); } else p.at = now + (p.kind === 'supply' ? 25 : 45);
  }
}

// ---------- gamepad (Xbox, PS4/PS5 a iné so štandardným rozložením) ----------
// ľavá páčka chôdza/jazda, pravá mierenie, RT paľ, LT mier, A skok, B čup, X nabi, Y nastúp, LB/RB zbraň, L3 šprint, R3 nôž,
// krížik: hore značka, dole batoh, vľavo UAV, vpravo nálet; Start pauza, Back taktická mapa
const pad = { on: false, fwd: 0, str: 0, name: '', btn: [] };
const padKind = (id) => (/054c|dualshock|dualsense|wireless controller|playstation|ps4|ps5/i.test(id) ? 'ps' : /xbox|045e|xinput/i.test(id) ? 'xbox' : 'pad');
const PADN = { xbox: ['A', 'B', 'X', 'Y'], ps: ['✕', '○', '□', '△'], pad: ['A', 'B', 'X', 'Y'] };
function padHelp() {
  const k = pad.on ? padKind(pad.name) : 'xbox', [a, b, x, y] = PADN[k], p = k === 'ps' ? ['L1', 'R1', 'L2', 'R2', 'L3', 'R3', 'Options', 'Share'] : ['LB', 'RB', 'LT', 'RT', 'LS', 'RS', 'Menu', 'View'];
  $('padInfo').innerHTML = (pad.on ? `🎮 <b>${esc(k === 'ps' ? 'PlayStation' : k === 'xbox' ? 'Xbox' : 'Ovládač')}</b> pripojený (${esc(pad.name.slice(0, 40))})` : '🎮 Žiadny ovládač. Pripoj Xbox alebo PS4/PS5 (USB alebo Bluetooth) a stlač ľubovoľné tlačidlo.')
    + `<br><small>Ľavá páčka: chôdza/jazda · pravá: mierenie · ${p[3]}: paľ · ${p[2]}: mier · ${a}: skok · ${b}: čup · ${x}: nabi · ${y}: nastúp/vystúp · ${p[1]}: ďalšia zbraň · podrž ${p[0]}: výber zbrane (krížik ←/→) · ${p[4]}: šprint · ${p[5]}: nôž · krížik ↑ značka ↓ batoh ← UAV → nálet · ${p[6]}: pauza · ${p[7]}: taktická mapa</small>`;
}
addEventListener('gamepadconnected', (e) => { const id = e.gamepad?.id || 'Gamepad'; pad.on = true; pad.name = id; toast('🎮 ' + (padKind(id) === 'ps' ? 'PlayStation' : padKind(id) === 'xbox' ? 'Xbox' : 'Ovládač') + ' pripojený'); padHelp(); });
addEventListener('gamepaddisconnected', () => { pad.on = !!([...(navigator.getGamepads?.() || [])].find(Boolean)); pad.fwd = pad.str = 0; padHelp(); });
const dz = (v, d = 0.18) => (Math.abs(v) < d ? 0 : (v - Math.sign(v) * d) / (1 - d));
const SLOTN = ['Puška', 'Revolver', 'Nôž', 'Granát', 'Raketomet'];
function showWheel() { // výber zbrane ovládačom: päť ikon, vybraná je zvýraznená
  const w = $('wheel'); w.classList.remove('hidden');
  w.innerHTML = slotKeys().map((k, i) => `<div class="${i === pad.sel ? 'sel' : ''}"><img alt="" src="${weaponIcon(k)}">${i + 1} · ${SLOTN[i]}</div>`).join('');
}
function pollPad(dt) {
  const g = [...(navigator.getGamepads?.() || [])].find((x) => x && x.connected);
  document.body.classList.toggle('padon', !!g); // s ovládačom zmiznú dotykové kruhy a lišta zbraní
  if (!g) { if (pad.wheel) { pad.wheel = false; pad.lbT = 0; $('wheel').classList.add('hidden'); } return; }
  if (!pad.on) { pad.on = true; pad.name = g.id; padHelp(); }
  const B = g.buttons.map((b) => !!b.pressed), V = (i) => g.buttons[i]?.value || 0, was = pad.btn, edge = (i) => B[i] && !was[i], rel = (i) => !B[i] && was[i];
  pad.btn = B;
  if (state === 'menu' || state === 'end') { if (edge(0)) { const t = state === 'end' ? $('bAgain') : $('bSolo'); t?.click(); } if (edge(1) && state === 'end') $('bEndMenu').click(); return; }
  if (state !== 'play' || !me) return;
  if (edge(9)) { if (paused || !$('pause').classList.contains('hidden')) $('bResume').click(); else showPause(); }
  if (paused || !$('pause').classList.contains('hidden') || bagOpen) { if (edge(1) && bagOpen) toggleBag(false); return; }
  if (!$('tmap').classList.contains('hidden')) { if (edge(8) || edge(1)) closeTmap(); return; }
  const lx = dz(g.axes[0] || 0), ly = dz(g.axes[1] || 0), rx = dz(g.axes[2] || 0, 0.12), ry = dz(g.axes[3] || 0, 0.12);
  const act = Math.hypot(lx, ly) > 0;
  if (act || pad.fwd || pad.str) { pad.fwd = -ly; pad.str = lx; input.fwd = pad.fwd; input.str = pad.str; } // páčka prebije dotyk, len kým je vychýlená
  if (rx || ry) look(rx * Math.abs(rx) * 1100 * dt * (cfg.padSens || 1), ry * Math.abs(ry) * 700 * dt * (cfg.padSens || 1) * (cfg.padInvert ? -1 : 1), 0.0022 * 1.3);
  const rt = V(7) > 0.35 || B[7];
  if (rt !== !!pad.fire) { pad.fire = rt; input.fire = rt; }
  const lt = V(6) > 0.35 || B[6], v = myVeh();
  if (lt !== !!pad.ads) { pad.ads = lt; if (v?.type === 'heli') input.down = lt; else if (!v) input.ads = lt; }
  if (edge(0)) { input.jump = true; input.up = true; } if (rel(0)) input.up = false;
  if (edge(1)) toggleCrouch();
  if (edge(2)) { if (v) input.alt = true; else reload(me); } if (rel(2)) input.alt = false;
  if (edge(3)) useVehicle();
  // zbrane: podržanie ľavého tlačidla (LB/L1) otvorí výber (krížik vľavo/vpravo alebo pravá páčka), po pustení sa vyberie; RB = ďalšia zbraň
  if (edge(5)) selectSlot((me.slot + 1) % 5);
  if (B[4]) {
    if (!pad.lbT) pad.lbT = performance.now();
    if (!pad.wheel && performance.now() - pad.lbT > 250) { pad.wheel = true; pad.sel = me.slot; showWheel(); }
    if (pad.wheel) {
      const stepR = edge(15) || (rx > 0.6 && !pad.rxHold), stepL = edge(14) || (rx < -0.6 && !pad.rxHold);
      pad.rxHold = Math.abs(rx) > 0.6;
      if (stepR) pad.sel = (pad.sel + 1) % 5; if (stepL) pad.sel = (pad.sel + 4) % 5;
      if (stepR || stepL) showWheel();
    }
  } else if (pad.lbT) { if (pad.wheel) { selectSlot(pad.sel); $('wheel').classList.add('hidden'); } else selectSlot((me.slot + 4) % 5); pad.lbT = 0; pad.wheel = false; pad.rxHold = false; }
  if (pad.wheel) return;
  if (edge(10)) input.sprintPad = !input.sprintPad;
  if (edge(11)) selectSlot(2);
  if (edge(12)) ping(); if (edge(13)) toggleBag(); if (edge(14) && !B[4]) useStreak(0); if (edge(15) && !B[4]) useStreak(1);
  if (edge(8)) openTmap();
}
// ---------- vstup ----------
const input ={ fwd: 0, str: 0, fire: false, ads: false, jump: false, sprint: false, up: false, down: false, alt: false };
const keys = {};
const tps = new Map();
let adsT = 0, assistSlow = 1, onTarget = false, vmKick = 0, vmRel = 0, hurtFlash = 0, shake = 0, dmgFrom = null, dmgT = 0;

function look(dx, dy, k) {
  if (!me || !me.alive || state !== 'play') return;
  const zoom = me.inVeh ? 2.5 : W[me.weapon].zoom;
  const f = k * cfg.sens * (1 - adsT + adsT / zoom) * (TOUCH && !me.inVeh ? assistSlow : 1);
  me.yaw -= dx * f;
  me.pitch = clamp(me.pitch - dy * f, -1.45, 1.45);
}
function toggleCrouch(on = !me?.crouch) {
  if (!me?.alive || me.inVeh || state !== 'play') return;
  me.crouch = on;
  $('bCrouch').classList.toggle('on', on);
}
function press(n, ev) {
  if (n === 'crouch') { tps.set(ev.pointerId, { k: 'btn', b: n }); return toggleCrouch(); }
  const v = myVeh();
  if (n === 'fire') { input.fire = true; tps.set(ev.pointerId, { k: 'fire', x: ev.clientX, y: ev.clientY, el: ev.target }); ev.target.classList.add('dn'); return; }
  tps.set(ev.pointerId, { k: 'btn', b: n });
  if (n === 'ads') { if (v?.type === 'heli') input.down = true; else { input.ads = !input.ads; $('bAds').classList.toggle('on', input.ads); } }
  else if (n === 'jump') { input.jump = true; input.up = true; }
  else if (n === 'reload') { if (v) input.alt = true; else reload(me); }
  else if (n === 'pause') showPause();
  else if (n === 's0') useStreak(0);
  else if (n === 's1') useStreak(1);
  else if (n === 'use') useVehicle();
  else if (n === 'bag') toggleBag();
  else if (n === 'ping') ping();
  else if (n === 'spec') openTmap();
  else if (/^w[0-4]$/.test(n)) selectSlot(+n[1]);
}
document.addEventListener('pointerdown', (ev) => {
  if (ev.pointerType === 'mouse' || state !== 'play') return;
  const b = ev.target.closest?.('[data-b]');
  if (b) { press(b.dataset.b, ev); return; }
  if (ev.target !== $('touch')) return;
  if (ev.clientX < innerWidth * 0.42) {
    tps.set(ev.pointerId, { k: 'stick', ox: ev.clientX, oy: ev.clientY });
    $('stick').style.left = ev.clientX + 'px'; $('stick').style.top = ev.clientY + 'px'; $('stick').classList.add('on');
  } else tps.set(ev.pointerId, { k: 'look', x: ev.clientX, y: ev.clientY });
});
document.addEventListener('pointermove', (ev) => {
  const t = tps.get(ev.pointerId);
  if (!t || t.k === 'btn') return;
  if (t.k === 'stick') {
    let dx = ev.clientX - t.ox, dy = ev.clientY - t.oy;
    const d = Math.hypot(dx, dy), R = 55;
    input.sprint = d > R * 1.3 && -dy > Math.abs(dx); // palec ďaleko dopredu = šprint
    if (d > R) { dx *= R / d; dy *= R / d; }
    $('knob').style.transform = `translate(${dx}px, ${dy}px)`;
    input.str = dx / R; input.fwd = -dy / R;
  } else { look(ev.clientX - t.x, ev.clientY - t.y, 0.0058); t.x = ev.clientX; t.y = ev.clientY; }
});
function release(ev) {
  const t = tps.get(ev.pointerId);
  if (!t) return;
  tps.delete(ev.pointerId);
  if (t.k === 'stick') { input.fwd = input.str = 0; input.sprint = false; $('stick').classList.remove('on'); $('stick').style.left = $('stick').style.top = ''; $('knob').style.transform = ''; }
  if (t.k === 'fire') { t.el.classList.remove('dn'); input.fire = [...tps.values()].some((x) => x.k === 'fire'); }
  if (t.k === 'btn') { if (t.b === 'jump') input.up = false; if (t.b === 'ads') input.down = false; if (t.b === 'reload') input.alt = false; }
}
document.addEventListener('pointerup', release);
document.addEventListener('pointercancel', release);
document.addEventListener('touchmove', (e) => { if (state === 'play' && !e.target.closest?.('.screen, #bag')) e.preventDefault(); }, { passive: false }); // v pauze a batohu sa posúvať dá, inak by sa na nízkom displeji nedalo dôjsť k tlačidlám
document.addEventListener('gesturestart', (e) => e.preventDefault());
addEventListener('contextmenu', (e) => e.preventDefault());

addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (state !== 'play' || !me) return;
  if (e.code === 'Space') { input.jump = true; input.up = true; }
  if (e.code === 'KeyC' || e.code === 'ControlLeft') input.down = true;
  if (e.code === 'KeyX') input.alt = true;
  if (e.repeat) return;
  if (e.code === 'KeyC' || e.code === 'ControlLeft') toggleCrouch();
  if (e.code === 'KeyF') useVehicle();
  if (e.code === 'KeyM') { if ($('tmap').classList.contains('hidden')) openNav(); else closeTmap(); }
  if (e.code === 'KeyB') toggleBag();
  if (e.code === 'KeyG') ping();
  if (e.code === 'KeyT') { if ($('tmap').classList.contains('hidden')) openTmap(); else closeTmap(); } // taktická mapa
  if (perkPick.length && 'JKL'.includes(e.code[3]) && e.code.length === 4) takePerk(perkPick['JKL'.indexOf(e.code[3])]);
  if (e.code === 'KeyR') reload(me);
  if (e.code === 'Escape' && noLock) showPause(); // bez zámku myši Esc pauzu nevyvolá sám
  if (e.code === 'KeyQ') useStreak(0);
  if (e.code === 'KeyE') useStreak(1);
  if (/^Digit[1-7]$/.test(e.code)) { if (!me.alive) pickWeapon(WKEYS[+e.code[5] - 1]); else if (+e.code[5] <= 5) selectSlot(+e.code[5] - 1); }
});
addEventListener('keyup', (e) => {
  keys[e.code] = false;
  if (e.code === 'Space') input.up = false;
  if (e.code === 'KeyC' || e.code === 'ControlLeft') input.down = false;
  if (e.code === 'KeyX') input.alt = false;
});
canvas.addEventListener('mousedown', (e) => {
  if (state !== 'play' || TOUCH) return;
  if (!noLock && document.pointerLockElement !== canvas) { lockMouse(); return; }
  if (e.button === 0) input.fire = true;
  if (e.button === 2) input.ads = true;
});
addEventListener('mouseup', (e) => { if (e.button === 0) input.fire = false; if (e.button === 2) input.ads = false; });
addEventListener('mousemove', (e) => { if (document.pointerLockElement === canvas || (noLock && state === 'play' && !paused && !bagOpen)) look(e.movementX, e.movementY, 0.0022); });
// niektoré prehliadače (okno v aplikácii, vložená stránka) myš nezamknú ani po kliknutí: vtedy sa hrá bez zámku, inak by sa pauza vracala dookola
let noLock = false, resumeT = -1e9;
document.addEventListener('pointerlockchange', () => { if (!TOUCH && !noLock && document.pointerLockElement !== canvas && state === 'play' && !bagOpen && $('tmap').classList.contains('hidden')) showPause(); }); // otvorená mapa myš uvoľňuje zámerne, pauza cez ňu nepatrí
document.addEventListener('pointerlockerror', () => {
  if (performance.now() - resumeT < 1500) { noLock = true; toast('Myš sa tu nedá zamknúť: mier pohybom myši, Esc = pauza'); } // zlyhalo aj po kliknutí
  else if (state === 'play' && $('tmap').classList.contains('hidden')) showPause(); // napr. po načítaní mapy bez kliknutia: stačí kliknúť POKRAČOVAŤ
});
function lockMouse() { if (!TOUCH && !noLock) canvas.requestPointerLock?.()?.catch?.(() => {}); }
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return;
  Object.assign(input, { fwd: 0, str: 0, fire: false, sprint: false, up: false, down: false, alt: false });
  tps.clear();
  if (state === 'play' && role === 'solo') showPause();
});

// tlačidlá na mobile sa menia podľa toho, v čom sedíš
function setControls() {
  const t = myVeh()?.type;
  $('bFire').textContent = $('bFireL').textContent = t === 'car' ? 'TRÚB' : t === 'tank' ? 'KANÓN' : t === 'bomber' ? 'BOMBA' : 'PAĽ';
  $('bAds').textContent = t === 'heli' ? 'DOLE' : 'MIER';
  $('bJump').textContent = t === 'heli' ? 'HORE' : t === 'car' ? 'BRZDA' : WING.has(t) ? 'SVETLICE' : 'SKOK';
  $('bRel').textContent = t ? 'RAKETA' : 'NABI';
  $('bAds').classList.toggle('hidden', t === 'car');
  $('bJump').classList.toggle('hidden', !!t && t !== 'heli' && t !== 'car' && !WING.has(t));
  $('bCrouch').classList.toggle('hidden', !!t); $('bCrouch').classList.toggle('on', !!me?.crouch && !t);
  if (t && me) me.crouch = false;
  $('bRel').classList.toggle('hidden', !!t && !VT[t].alt);
  $('bAds').classList.remove('on');
  $('slots').classList.toggle('hidden', !!t || !me?.alive);
  for (let k = 0; k < 5; k++) $('w' + k).classList.toggle('sel', k === (me?.slot || 0));
  slotIcons();
  Object.assign(input, { ads: false, up: false, down: false, alt: false });
}

// ---------- hráč ----------
// oživenie proti horde: živý spolubojovník postojí 3 s pri tele (boti dvíhajú, ale sami vstávajú len časom)
const mateNear = (e, alive, bots = true) => [...ents.values()].find((o) => o !== e && o.team === e.team && !o.isZombie && (bots || !o.isBot) && o.alive === alive && Math.hypot(o.x - e.x, o.z - e.z) < 2.2 && Math.abs(o.y - e.y) < 2);
let revT = null, landDip = 0, hintHouse = false;
const damp = (e, dt) => { const f = Math.max(0, 1 - 4 * dt); e.kx *= f; e.kz *= f; }; // odhodenie výbuchom rýchlo doznie
function updateMe(dt) {
  const w = W[me.weapon];
  if (!me.alive) {
    const left = me.respawnAt - now, zm = match.mode === 'zombie', mate = zm && mateNear(me, true);
    me.rev = mate ? (me.rev || 0) + dt : 0;
    setText('deathT', mate ? `${mate.name} ťa dvíha… ${Math.ceil(3 - me.rev)}` : left > 0 ? `Oživenie o ${Math.ceil(left)} s${zm ? ' · spolubojovník ťa zdvihne skôr, keď príde k tebe' : ''}` : '');
    if (me.rev >= 3) { // vstaneš na mieste s polovicou života, zbraň a náboje ti ostanú
      Object.assign(me, { alive: true, hp: 50, vy: 0, spawnProt: now + 2, lastHurt: now, reloadEnd: 0, crouch: false, rev: 0 });
      pop('🩹 ' + mate.name + ' ŤA ZDVIHOL'); sfx('ready'); setControls(); $('death').classList.add('hidden');
      return;
    }
    if (left <= 0) { me.weapon = myGun(); spawn(me); buildVM(me.weapon); setControls(); $('death').classList.add('hidden'); }
    return;
  }
  if (!TOUCH) {
    input.fwd = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0) || pad.fwd;
    input.str = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0) || pad.str;
    input.sprint = !!(keys.ShiftLeft || keys.ShiftRight) || !!input.sprintPad;
  }
  adsT = clamp(adsT + (input.ads && !me.reloadEnd ? 1 : -1) * dt * 6, 0, 1);
  if (match.mode === 'zombie') { const d = mateNear(me, false, false); if (d && d !== revT) pop('🩹 DVÍHAŠ · ' + d.name + ' · stoj pri ňom 3 s'); revT = d; }
  if (me.inVeh) { onTarget = vehOnTarget; return; } // vozidlo riadi driveVeh
  if (me.ride) { // spolujazdec: sedí na svojom mieste, rozhliada sa a strieľa
    const rv = vehicles.get(me.ride);
    if (!rv?.alive) { me.ride = null; setControls(); } else {
      [me.x, me.y, me.z] = seatPos(rv, me); me.vy = 0; me.onGround = true; me.moving = false; me.kx = me.kz = 0;
      shootTail(w); return;
    }
  }
  let f = input.fwd, s = input.str;
  const len = Math.hypot(f, s);
  if (len > 1) { f /= len; s /= len; }
  const sprint = input.sprint && f > 0.3 && adsT < 0.2 && !input.fire;
  if (me.crouch && (sprint || input.jump)) { toggleCrouch(false); input.jump = false; } // šprint alebo skok ťa postaví
  if (has('mdma')) me.hp = Math.min(100, me.hp + 12 * dt);
  if (perk.regen) me.hp = Math.min(100, me.hp + perk.regen * dt);
  if (match.mode === 'zombie' && !hintHouse && MAP.houses?.some(([a, c, e, f]) => me.x > a && me.x < e && me.z > c && me.z < f)) { hintHouse = true; pop('🏠 ÚKRYT · dvere zatarasíš barikádou z 🎒'); }
  const speed = (now < (me.grabT || 0) ? 0.5 : 1) * (now < stunEnd ? 0.65 : 1) * perk.spd * (sprint ? 7.8 * (has('energ') ? 1.3 : 1) : 5.6 - adsT * 2.4) * w.spd * (has('piko') ? 1.45 : 1) * (has('trava') ? 0.85 : 1) * (me.crouch ? 0.5 : 1)
    * (onLand(MAP.id, me.x, me.z) ? 1 : 0.45), sy = Math.sin(me.yaw), cy = Math.cos(me.yaw); // v mori sa pláva pomaly
  const vx = (-sy * f + cy * s) * speed, vz = (-cy * f - sy * s) * speed;
  if (input.jump) { if (me.onGround) me.vy = has('energ') ? 10 : 7.6; input.jump = false; }
  if (has('jet')) { // jetpack: skok drží = stúpaš (max 8 m/s), inak sa vznášaš a pomaly klesáš; dym a plameň z chrbta
    me.vy = input.up ? Math.min(8, me.vy + 40 * dt) : Math.max(me.vy - 5 * dt, -3);
    if (Math.random() < dt * 40) { puff(airFire, me.x, me.y + 0.6, me.z, rnd(-0.5, 0.5), -4, rnd(-0.5, 0.5), 0.35, 1, 0.7, 0.3); puff(airSmoke, me.x, me.y + 0.5, me.z, rnd(-0.4, 0.4), -1.5, rnd(-0.4, 0.4), 0.9, 0.8, 0.8, 0.8, 0.5); }
    if (!me.jetOn) { me.jetOn = true; pop('🚀 JETPACK · 10 s'); }
  } else me.jetOn = false;
  me.vy = has('jet') ? me.vy : Math.max(me.vy - 22 * dt, me.chute ? -5 : -40); // padák: klesá pomaly, dá sa ním riadiť
  const fall = me.onGround ? 0 : -me.vy;
  moveBody(me, (vx + me.kx) * dt, me.vy * dt, (vz + me.kz) * dt, DYN); damp(me, dt);
  if (me.onGround && fall > 5) landDip = Math.min(0.3, fall * 0.015); // dopad: kolená sa podlomia
  if (me.onGround) me.chute = false;
  if (me.onGround && fall > 14) applyHit(me, (fall - 14) * 7, me.id, false, 'fall'); // pád: zo 6 m bolí, z 20 m zabije (skok na rovine nie)
  if (me.y < -10) applyHit(me, 999, me.id, false, 'crash');
  me.moving = Math.hypot(vx, vz) > 0.5;
  me.sprinting = sprint && me.moving;
  if (me.sprinting) me.nextShot = Math.max(me.nextShot, now + 0.2); // zo šprintu sa nedá hneď strieľať
  if (me.moving && me.onGround) me.walk += dt * (sprint ? 13 : 9);
  shootTail(w, dt);
}
function shootTail(w, dt = 0.016) {
  const o = eye(me), d = dirOf(me.yaw, me.pitch), aim = castShot(o, d, me);
  onTarget = (!!aim.ent || !!aim.veh?.driver) && aim.t < w.fall[1] * 1.2;
  if (TOUCH) aimAssist(dt, o);
  if (me.weapon === 'grenade') { if (input.fire) throwNade(me); }
  else if (me.weapon === 'rpg') { if (input.fire) fireRpg(me); }
  else if (me.weapon === 'knife') { if (input.fire || (cfg.autoFire && onTarget && aim.t < 2.3)) melee(me); }
  else if (input.fire || (cfg.autoFire && onTarget)) fire(me, dirOf(me.yaw, me.pitch));
}
// na mobile: mierne spomalenie a dotiahnutie mieridla na nepriateľa (ako v mobilných strieľačkách)
function aimAssist(dt, o) {
  let best = null, ba = 0.1;
  for (const e of ents.values()) {
    if (!e.alive || e.inVeh || e.team === me.team) continue;
    const dx = e.x - o[0], dy = e.y + 1.2 - o[1], dz = e.z - o[2], dist = Math.hypot(dx, dy, dz);
    if (dist > 60) continue;
    const wy = Math.atan2(-dx, -dz), wp = Math.asin(dy / dist), a = Math.hypot(angDiff(me.yaw, wy), wp - me.pitch);
    if (a < ba && rayMap(o, [dx / dist, dy / dist, dz / dist], RAY, dist) >= dist - 0.1) { ba = a; best = [wy, wp]; }
  }
  assistSlow = best ? 0.55 : 1;
  if (best && (input.fire || onTarget)) {
    const k = Math.min(1, dt * 2.5);
    me.yaw += angDiff(me.yaw, best[0]) * k;
    me.pitch += (best[1] - me.pitch) * k;
  }
}
function hurtFx(att) {
  hurtFlash = 1;
  sfx('hurt', 0.8);
  shake = Math.max(shake, 0.25); if (me) me.pitch += rnd(-0.01, 0.025); // zásah ti trhne mierením
  try { navigator.vibrate?.(40); } catch {}
  if (att && att !== me) { dmgFrom = [att.x, att.z]; dmgT = 1; }
}

// ---------- zápas ----------
async function startMatch() {
  clearEnts(); clearStrikes(); clearProjs(); clearBarrs(); resetBreaks(); hideEvac(); sayStop();
  Object.assign(match, { mode: MAPS[cfg.map].zombie ? 'zombie' : cfg.mode, limit: cfg.limit, diff: cfg.diff, map: cfg.map, weather: cfg.weather, ff: !!cfg.ff });
  if (match.mode === 'gun') match.limit = GG.length;
  await loadMap(match.map);
  applyWeather(match.weather);
  match.map = MAP.id;
  makeVehicles();
  const zm = match.mode === 'zombie', co = match.mode === 'coop' || zm;
  if (zm) zPrep();
  Object.assign(Z, { wave: 0, toSpawn: 0, next: 0, breakUntil: now + (MAP.turn || 12), on: false, fieldAt: 0, won: false, evac: 0, evacEnd: 0, dirs: [] });
  if (zm) for (let i = 0; i < ZN; i++) addEnt({ id: 'z' + i, name: 'Zombík', team: 'Z', color: ZK[0][5], isZombie: true, respawnAt: Infinity });
  const tdm = match.mode === 'tdm', gT = tdm ? (cfg.vs ? 'B' : 'A') : co ? 'A' : 'g'; // tímy: švagor s tebou alebo proti tebe
  me = addEnt({ id: 'h', name: myName(), team: co || tdm ? 'A' : 'h', color: 0x2f7cf6, weapon: cfg.weapon, lk: cfg.launcher, gk: cfg.nade });
  if (role === 'host' && guestName !== null) addEnt({ id: 'g', name: guestName, team: gT, color: gT === 'A' && tdm ? 0x2fb4f6 : 0xe8482f });
  for (let i = 0; i < (MAP.turn ? 0 : cfg.bots); i++) { // Kuzmice: bez botov
    const n = (t) => [...ents.values()].filter((e) => e.team === t).length, bt = tdm ? (n('A') <= n('B') ? 'A' : 'B') : zm ? 'A' : co ? 'B' : 'b' + i; // tímy: bot do menšieho tímu
    addEnt({ id: 'b' + i, name: BOT_NAMES[i] + ' 🤖', team: bt, color: tdm ? (bt === 'A' ? 0x3d6fd6 : 0xc94133) : BOT_COL[i], isBot: true, weapon: ['ak47', 'm16', 'mp5'][i % 3] });
  }
  RNAMES.forEach((nm, i) => addEnt({ id: 'r' + i, name: 'Vojak ' + nm + ' 🪖', team: me.team, color: 0x55703a, isBot: true, reinf: true, respawnAt: Infinity })); // posily z debny (čakajú mŕtve)
  if (match.mode === 'gun') for (const e of ents.values()) e.weapon = GG[0];
  for (const e of ents.values()) if (e.id !== 'g' && !e.isZombie && !e.reinf) spawn(e);
  npcAt = [r2(me.x), r2(me.z)]; placeNpcs(npcAt);
  timeLeft = MAP.half > 300 ? MATCH_TIME * 2 : MATCH_TIME; // na obrovskej mape dlhší zápas
  sendStart();
  enterPlay();
}
function sendStart() {
  if (role === 'host' && ents.has('g')) {
    send({ t: 'start', np: npcAt, match: { ...match }, tl: Math.round(timeLeft), ents: [...ents.values()].map(desc), veh: [...vehicles.values()].map((v) => [v.id, v.driver, v.alive ? 1 : 0, riders(v).map((r) => r.id)]), bar: barrs.map((b) => [b.id, [...b.box.min, ...b.box.max]]), brk: touched.filter((b) => b.o && !b.cut).map((b) => BOXES.indexOf(b)), cv: carves });
  }
}
async function onStart(m) {
  clearEnts(); clearStrikes(); clearProjs(); clearBarrs(); resetBreaks(); hideEvac(); sayStop();
  Object.assign(match, m.match);
  await loadMap(match.map);
  applyWeather(match.weather);
  makeVehicles();
  if (match.mode === 'zombie') zPrep();
  Z.dirs = [];
  for (const [id, a] of Array.isArray(m.bar) ? m.bar : []) addBarr(id, a);
  for (const [p, r] of Array.isArray(m.cv) ? m.cv : []) if (Array.isArray(p) && p.length === 3 && p.every(Number.isFinite)) blast(p, clamp(+r || 0, 0, 7)); // diery v múroch v rovnakom poradí ako u hostiteľa (7 = kráter atómovky)
  for (const i of Array.isArray(m.brk) ? m.brk : []) if (canBreak(BOXES[i])) breakBox(BOXES[i], false);
  for (const d of m.ents) addEnt(d);
  me = ents.get('g');
  if (!me) return;
  for (const [id, d, alive, rd] of m.veh || []) { const v = vehicles.get(id); if (!v) continue; v.alive = !!alive; if (d) onDriver(v, d); for (const r of Array.isArray(rd) ? rd : []) if (typeof r === 'string') onRide(v, r, true); }
  me.weapon = myGun(); me.lk = cfg.launcher; me.gk = cfg.nade;
  spawn(me);
  placeNpcs(Array.isArray(m.np) && m.np.length === 2 && m.np.every(Number.isFinite) ? m.np : [me.x, me.z]); // postavy stoja tam, kde ich má hostiteľ
  timeLeft = m.tl;
  enterPlay();
}
let tutAt = 0;
function enterPlay() {
  state = 'play'; paused = false; show(null);
  lastMsg = performance.now();
  document.body.classList.add('playing');
  $('hud').classList.remove('hidden');
  $('touch').classList.toggle('hidden', !TOUCH);
  $('death').classList.add('hidden');
  streakReady = [false, false]; uavUntil = 0; adsT = 0; killer = null;
  Object.assign(input, { fwd: 0, str: 0, fire: false, ads: false, jump: false, sprint: false, up: false, down: false, alt: false });
  tps.clear();
  $('feed').innerHTML = '';
  setControls();
  updateStreakButtons();
  newBag(); makePickups(); toggleBag(false); clearSpec(); clearMines();
  cash = 0; armor = false; dmgMul = 1; paidWave = 0; xpGain = 0; Object.assign(WM, { w: 0, type: '', done: false }); Object.assign(pw, { god: 0, guns: 0, drone: 0 }); wp = null; for (const k in itemCd) delete itemCd[k];
  Object.assign(perk, { rel: 1, spd: 1, regen: 0, arm: 1 }); closePerks(); hintHouse = false;
  if (!store.getItem('svagor_tut')) { store.setItem('svagor_tut', 1); $('tut').classList.remove('hidden'); tutAt = performance.now(); paused = role === 'solo'; } // návod pri prvej hre
  buildVM(me.weapon);
  lockMouse();
  if (AC) for (const id of voiceFiles.keys()) { // repliky tejto hry sa načítajú vopred, aby hlas neskĺzol za titulkami; ostatné sa uvoľnia (telefón by držal ~40 MB zvuku)
    if (match.mode === 'zombie' && id.startsWith('z_')) voiceLoad(id); else voiceBuf.delete(id);
  }
  document.body.classList.toggle('horror', horrorOn()); // zrno, tmavé okraje a iné písmo
  if (horrorOn()) { ambStart(); horror.evtAt = now + 8; showIntro(); } else ambStop();
}
const INTRO = { day: 'Šero. Z polí sa niečo blíži.', night: 'Noc. Svetlá na sídlisku zhasínajú.', rain: 'Búrka. Nebudeš ich počuť prichádzať.' };
function showIntro(title = (MAP.short || MAP.name).toUpperCase(), sub = (INTRO[weather] || INTRO.day).replace('na sídlisku', MAP.village ? 'v dedine' : 'na sídlisku')) { // úvodný titulok ako vo filme: čierna, nápis, pomaly sa objaví sídlisko
  const el = $('intro');
  el.querySelector('h1').textContent = title; $('introS').textContent = sub;
  el.classList.remove('go'); void el.offsetWidth; el.classList.add('go');
}
const teamKills = () => { let a = 0, b = 0; for (const e of ents.values()) e.team === 'A' ? (a += e.kills) : (b += e.kills); return [a, b]; };
function checkEnd() {
  if (role === 'guest' || state !== 'play' || match.mode === 'zombie') return;
  if (match.mode === 'coop' || match.mode === 'tdm') { const [a, b] = teamKills(); if (Math.max(a, b) >= match.limit * 2) endMatch(); }
  else if ([...ents.values()].some((e) => e.kills >= match.limit)) endMatch();
}
function endMatch() {
  if (state !== 'play') return;
  if (role === 'host') send({ t: 'E', won: Z.won ? 1 : 0, wave: Z.wave });
  showEnd();
}
function showEnd() {
  layoutOff();
  const first = state !== 'end';
  state = 'end';
  document.exitPointerLock?.();
  Object.assign(input, { fire: false, ads: false });
  $('death').classList.add('hidden');
  const list = [...ents.values()].filter((e) => !e.isZombie && (!e.reinf || e.kills || e.deaths)).sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);
  if (match.mode === 'zombie') { const bk = 'svagor_best_' + match.map, old = +store.getItem(bk) || 0; if (first && Z.wave > old) { store.setItem(bk, Z.wave); if (old) pop('🏅 NOVÝ REKORD · vlna ' + Z.wave); } }
  if (match.mode === 'zombie') $('endT').textContent = MAP.turn ? (Z.won ? '🏆 PREŽILI STE PREMENU NA KARLOVE!' : '🧟 ŽENY Z KARLOVA VÁS DOSTALI') : Z.won ? `🏆 PREŽILI STE VŠETKÝCH ${WAVES} VĹN!` : `🧟 HORDA VÁS DOSTALA · vlna ${Z.wave}/${WAVES}`;
  else if (match.mode === 'coop') { const [a, b] = teamKills(); $('endT').textContent = a >= b ? `VÍŤAZSTVO ŠVAGROV! ${a}:${b}` : `BOTI VYHRALI ${b}:${a}`; }
  else if (match.mode === 'tdm') { const [a, b] = teamKills(); $('endT').textContent = a === b ? `REMÍZA ${a}:${b}` : `${a > b ? '🔵 MODRÍ' : '🔴 ČERVENÍ'} VYHRALI ${Math.max(a, b)}:${Math.min(a, b)}`; }
  else $('endT').textContent = list[0] === me ? '🏆 VÍŤAZSTVO!' : `🏆 ${list[0]?.name || ''}`;
  $('endTab').innerHTML = '<tr><th>Hráč</th><th class="n">Zabitia</th><th class="n">Smrti</th></tr>' +
    list.map((e) => `<tr class="${e === me ? 'me' : ''}"><td>${esc(e.name)}</td><td class="n">${e.kills}</td><td class="n">${e.deaths}</td></tr>`).join('');
  $('bAgain').classList.toggle('hidden', role === 'guest');
  $('bAgain').textContent = 'ODVETA';
  if (first) { // XP za zápas: výhra 50, účasť 10, proti horde 10 za vlnu, misia 100 (zlyhanie 20)
    const zm = match.mode === 'zombie', win = zm ? Z.won : match.mode === 'coop' || match.mode === 'tdm' ? (([a, b]) => (me?.team === 'A' ? a >= b : b > a))(teamKills()) : list[0] === me;
    addXp((win ? 50 : 10) + (zm ? Z.wave * 10 : 0));
  }
  $('endS').textContent = `+${xpGain} XP · ⭐ ${RANKS[rankOf(xp)]}` + (match.mode === 'zombie' ? ` · 🏅 rekord: vlna ${store.getItem('svagor_best_' + match.map) || Z.wave}` : '') + (role === 'guest' ? ' · Odvetu spúšťa hostiteľ…' : '');
  show('end');
}
function showPause() {
  layoutOff();
  if (state !== 'play') return;
  paused = role === 'solo';
  Object.assign(input, { fire: false, ads: false, up: false, down: false, alt: false });
  refreshCfgInputs();
  $('pauseHelp').textContent = `${Math.round(fps)} FPS · kvalita ${QN[qLevel]}` + (role === 'solo' ? '' : ' · Hra beží ďalej – kým tu sedíš, môžu ťa zastreliť!');
  show('pause');
}
function showDeath(att, w) {
  killer = att || null;
  $('deathBy').innerHTML = att && att !== me ? `Strelec: <b>${esc(att.name)}</b> · ${esc(wName(w))}` : esc(wName(w));
  Object.assign(input, { fire: false, ads: false });
  adsT = 0;
  setControls();
  $('death').classList.remove('hidden');
}

// ---------- sieť (PeerJS: hostiteľ dostane 4-miestny kód, hosť sa naň pripojí) ----------
let peer = null, conn = null, guestName = null, joinTry = 0;
function send(m) { if (role !== 'solo' && conn && conn.open) conn.send(m); }
async function loadPeer() { const m = await import('peerjs'); return m.Peer || m.default; }
function netFail(msg) {
  toast(msg);
  if (state === 'lobby' || role === 'guest') leave();
}
async function hostGame() {
  role = 'host'; state = 'lobby'; guestName = null;
  $('lobT').textContent = 'Kód hry'; $('lobCode').textContent = '····';
  $('lobMap').textContent = 'Mapa: ' + MAPS[cfg.map].name;
  $('bShare').classList.remove('hidden'); $('bStart').classList.remove('hidden');
  $('lobS').textContent = 'Pripájam sa na server…';
  show('lobby');
  let Peer;
  try { Peer = await loadPeer(); } catch { return netFail('Nepodarilo sa načítať sieť – si na internete?'); }
  const open = () => {
    const code = String(1000 + ((Math.random() * 9000) | 0));
    peer = new Peer(PREFIX + code);
    peer.on('open', () => { roomCode = code; $('lobCode').textContent = code; if (!guestName) $('lobS').textContent = 'Čakám na švagra… pošli mu kód alebo odkaz.'; });
    peer.on('error', (e) => { if (e.type === 'unavailable-id') { peer.destroy(); open(); } else netFail('Chyba siete: ' + e.type); });
    peer.on('disconnected', () => { if (peer && !peer.destroyed) peer.reconnect(); });
    peer.on('connection', (c) => {
      if (conn && conn.open) { c.on('open', () => { c.send({ t: 'full' }); setTimeout(() => c.close(), 300); }); return; }
      conn = c;
      c.on('data', onMsg);
      c.on('close', () => onClose(c));
    });
  };
  open();
}
async function joinGame(code) {
  const my = ++joinTry;
  role = 'guest'; state = 'lobby';
  $('lobT').textContent = 'Pripájam sa k hre'; $('lobCode').textContent = code; $('lobMap').textContent = '';
  $('bShare').classList.add('hidden'); $('bStart').classList.add('hidden');
  $('lobS').textContent = 'Hľadám hru…';
  show('lobby');
  let Peer;
  try { Peer = await loadPeer(); } catch { return netFail('Nepodarilo sa načítať sieť – si na internete?'); }
  peer = new Peer();
  peer.on('open', () => {
    conn = peer.connect(PREFIX + code, { reliable: true });
    conn.on('open', () => { $('lobS').textContent = '✅ Spojené! Čakám, kým hostiteľ spustí hru…'; send({ t: 'hi', name: myName() }); });
    conn.on('data', onMsg);
    const c = conn;
    conn.on('close', () => onClose(c));
  });
  peer.on('error', (e) => netFail(e.type === 'peer-unavailable' ? 'Hra s týmto kódom neexistuje.' : 'Chyba siete: ' + e.type));
  setTimeout(() => { if (my === joinTry && role === 'guest' && state === 'lobby' && !conn?.open) netFail('Nepodarilo sa spojiť. Skús znova alebo inú sieť.'); }, 15000);
}
function onClose(c) {
  if (c !== conn) return;
  conn = null;
  if (role === 'host') {
    guestName = null;
    for (const v of vehicles.values()) if (v.driver === 'g') setDriver(v, null);
    if (ents.has('g')) { removeEnt('g'); toast('Spojenie so švagrom prerušené'); }
    if (state === 'lobby') $('lobS').textContent = 'Spojenie prerušené. Čakám na švagra…';
  } else if (role === 'guest') netFail('Spojenie so švagrom prerušené.');
}
function leave() {
  try { conn?.close(); } catch {}
  try { peer?.destroy(); } catch {}
  conn = peer = null; guestName = null; joinTry++;
  clearEnts(); clearStrikes(); clearProjs(); clearBarrs(); resetBreaks(); hideEvac(); clearVehicles(); clearPickups(); toggleBag(false); fx = {};
  state = 'menu'; role = 'solo'; paused = false;
  document.body.classList.remove('playing', 'horror');
  $('hud').classList.add('hidden'); $('touch').classList.add('hidden'); $('death').classList.add('hidden');
  document.exitPointerLock?.();
  closePerks(); $('tut').classList.add('hidden'); $('intro').classList.remove('go'); ambStop(); sayStop(); clearSpec();
  loadMap(cfg.map).then(() => applyWeather(cfg.weather));
  renderRank();
  show('menu');
}
const vehPack = (v) => [v.id, r2(v.x), r2(v.y), r2(v.z), r2(v.yaw), r2(v.pitch), r2(v.roll), r2(v.tur), r2(v.tup), Math.round(v.hp), v.alive ? 1 : 0, r2(v.speed), v.blood || 0, v.falling ? 1 : 0, v.flares | 0];
function vehUnpack(v, a, snap) {
  [, v.nx, v.ny, v.nz, v.nyaw, v.npitch, v.nroll, v.ntur, v.ntup, v.hp] = a;
  const alive = !!a[10];
  v.speed = a[11]; v.blood = a[12] | 0; v.falling = !!a[13]; v.flares = a[14] ?? v.flares;
  if (snap || v.fresh || (alive && !v.alive)) { v.x = v.nx; v.y = v.ny; v.z = v.nz; v.yaw = v.nyaw; v.pitch = v.npitch; v.roll = v.nroll; v.tur = v.ntur; v.tup = v.ntup; v.fresh = false; }
  v.alive = alive;
}
// WebRTC hlási zatvorenie druhej strany neskoro; počas hry chodia správy 20× za sekundu, takže 8 s ticha = odpojený
let lastMsg = 0;
setInterval(() => {
  if (conn?.open && state === 'play' && performance.now() - lastMsg > 8000) { const c = conn; try { c.close(); } catch {} onClose(c); }
}, 1000);
function onMsg(m) {
  lastMsg = performance.now();
  if (!m || typeof m !== 'object') return;
  const v = typeof m.v === 'string' ? vehicles.get(m.v) : null;
  switch (m.t) {
    case 'hi':
      if (role !== 'host') return;
      guestName = String(m.name || 'Švagor').slice(0, 12);
      if (state === 'play') {
        if (!ents.has('g')) addEnt({ id: 'g', name: guestName, team: match.mode === 'coop' || match.mode === 'zombie' ? 'A' : match.mode === 'tdm' ? (cfg.vs ? 'B' : 'A') : 'g', color: 0xe8482f }); // proti horde patrí švagor po návrate do tímu (inak ho zombíci ignorujú a boti strieľajú)
        sendStart();
        feed(`➕ <span class="fa">${esc(guestName)}</span>`);
      } else if (state === 'lobby') $('lobS').innerHTML = `✅ Švagor je tu: <b>${esc(guestName)}</b> – stlač ŠTART`;
      break;
    case 'start': if (role === 'guest' && Array.isArray(m.ents)) onStart(m); break;
    case 's':
      if (!Array.isArray(m.e)) return;
      for (const a of m.e) {
        const e = ents.get(a[0]);
        if (!e || owns(e)) continue;
        [, e.tx, e.ty, e.tz, e.tyaw, e.tpitch, e.hp] = a;
        const alive = !!a[7];
        if (alive && (!e.alive || e.fresh)) { e.x = e.tx; e.y = e.ty; e.z = e.tz; e.yaw = e.tyaw; e.fresh = false; e.headless = false; }
        e.alive = alive; e.moving = !!a[8]; e.crouch = !!a[10];
        if (e.isZombie && a[9] !== e.zk) zombieLook(e, a[9] | 0);
        if (e.isZombie && (a[11] | 0) !== (e.lim | 0)) { e.lim = a[11] & 7; limbView(e); } // ustrelená ruka alebo nohy
        if (e.isZombie) e.lane = Number.isInteger(a[12]) && a[12] >= 0 && a[12] < 8 ? a[12] : -1; // obchádzka (pre zobrazenie ciest)
        else e.chute = !!a[13]; // švagor visí na padáku
      }
      if (Array.isArray(m.zw)) { [Z.wave, Z.left, Z.brk, Z.evac = 0] = m.zw; Z.dirs = [0, 1, 2, 3, 4, 5, 6, 7].filter((s) => (m.zw[4] | 0) & (1 << s)); }
      for (const a of Array.isArray(m.v) ? m.v : []) { const x = vehicles.get(a[0]); if (x && !simV(x)) vehUnpack(x, a, false); }
      if (role === 'guest' && typeof m.tl === 'number') timeLeft = m.tl;
      break;
    case 'f': {
      const e = ents.get(m.id);
      if (!e || owns(e)) return;
      e.lastShot = now;
      if (W[m.w]) e.weapon = m.w;
      if (Array.isArray(m.o) && Array.isArray(m.d)) shootBullets(e, m.w, m.o.map(Number), m.d.slice(0, 4).filter((d) => Array.isArray(d) && d.length === 3), false);
      shotFx(e, Array.isArray(m.e) ? m.e : [], Array.isArray(m.a) ? m.a : null, m.w);
      break;
    }
    case 'h': {
      const e = ents.get(m.id);
      if (!e || !owns(e)) break;
      if (Array.isArray(m.i) && m.i.length === 3 && m.i.every(Number.isFinite)) { e.imp = m.i.map((v) => clamp(v, -20, 20)); e.impT = now; }
      applyHit(e, clamp(+m.d || 0, 0, 400), m.by, !!m.hd, m.w, ZONES.has(m.z) ? m.z : undefined);
      break;
    }
    case 'k': if (role === 'host' && m.v === 'g') onKill(m); break;
    case 'K': if (role === 'guest') onKill(m); break;
    case 'air': airstrike(m.by, m.p); break;
    case 'E': if (role === 'guest') { Z.won = !!m.won; Z.wave = +m.wave || Z.wave; showEnd(); } break;
    case 'full': netFail('Hra je už plná.'); break;
    case 'turn': if (role === 'guest') turnGirls(); break;
    case 'rob': { const n = npcs.find((q) => q.name === 'Robotník'); if (n && role === 'guest') { npcMove(n, m.p[0], m.p[1]); n.m.rotation.y = m.p[2]; n.walkT = now + 0.6; } break; }
    case 'pop': if (role === 'guest') { const s = String(m.s).slice(0, 64); pop(s, 'red'); if (/^VLNA \d+( ·|$)/.test(s)) sfx('sting'); } break;
    case 'drop': if (role === 'guest' && Array.isArray(m.p) && m.p.length === 2 && m.p.every(Number.isFinite)) supplyDrop(m.p); break;
    case 'ping': if (Array.isArray(m.p) && m.p.length === 3 && m.p.every(Number.isFinite)) { showPing(...m.p); pop('📍 ŠVAGOR OZNAČIL MIESTO'); sfx('ready', 0.5); } break;
    case 'say': if (role === 'guest' && LINES[m.id]) say(m.id, false); break;
    case 'enter': if (role === 'host') tryEnter(v, 'g'); break;
    case 'ride': if (v && typeof m.id === 'string' && ents.has(m.id) && !(role === 'host' && m.id !== 'g')) onRide(v, m.id, !!m.on); break;
    case 'exit': if (role === 'host' && v?.driver === 'g') { if (Array.isArray(m.s)) vehUnpack(v, m.s, true); setDriver(v, null); } break;
    case 'veh': if (role === 'guest' && v) onDriver(v, m.d); break;
    case 'vh': if (v && simV(v)) applyVehHit(v, clamp(+m.d || 0, 0, 2000), m.by, m.w, !!m.x); break;
    case 'vd': if (role === 'host' && v) vehDead(v, typeof m.by === 'string' ? m.by : null); break;
    case 'fl': if (v) dropFlares(v, false); break;
    case 'boom': if (Array.isArray(m.p)) doBoom(+m.p[0], +m.p[1], +m.p[2], clamp(+m.r || 0, 0, 12), clamp(+m.d || 0, 0, 400), m.by, m.w, false); break;
    case 'p': if (Array.isArray(m.a) && Array.isArray(m.d)) launch(m.k, m.a, m.d, m.by, m.v, false, typeof m.tg === 'string' ? m.tg : null); break;
    case 'noise': if (role === 'host' && match.mode === 'zombie' && [m.x, m.z, m.r].every(Number.isFinite)) alertZombies(m.x, m.z, clamp(m.r, 0, 160)); break;
    case 'barfix': if (role === 'host') fixBarr(String(m.id)); break;
    case 'bar': addBarr(String(m.id).slice(0, 8), m.a); break;
    case 'barx': if (role === 'guest') removeBarr(m.id); break;
    case 'brk': if (canBreak(BOXES[m.i])) breakBox(BOXES[m.i], false); break;
    case 'cv': if (role === 'guest' && Array.isArray(m.p) && m.p.length === 3 && m.p.every(Number.isFinite)) blast(m.p, clamp(+m.r || 0, 0, 7)); break;
    case 'crate': if (role === 'guest' && SPEC[m.k] && Array.isArray(m.p) && m.p.length === 2 && m.p.every(Number.isFinite)) showCrate(String(m.id).slice(0, 8), m.p[0], m.p[1], m.k); break;
    case 'crx': { const i = pickups.findIndex((p) => p.kind === 'spec' && p.id === m.id); if (i >= 0) { scene.remove(pickups[i].m); pickups.splice(i, 1); } break; } // debnu zobral švagor
    case 'sx': if (SPEC[m.k] && ents.has(m.by) && Array.isArray(m.p) && m.p.length === 2 && m.p.every(Number.isFinite)) specFx(m.k, m.by, m.p, Array.isArray(m.d) && m.d.length === 2 && m.d.every(Number.isFinite) ? m.d : [1, 0], String(m.tm).slice(0, 8)); break;
    case 'horn': if (v) sfx('horn', distVol(v.x, v.z, 1)); break;
  }
}
let netT = 0;
function netTick(dt) {
  if (role === 'solo' || !conn?.open) return;
  netT -= dt;
  if (netT > 0) return;
  netT = 0.05;
  const e = [], vv = [];
  for (const x of ents.values()) if (owns(x)) {
    if (x.isZombie && !x.alive) { if (x.sd) continue; x.sd = true; } else x.sd = false; // mŕtveho zombíka pošleme len raz
    e.push([x.id, r2(x.x), r2(x.y), r2(x.z), r2(x.yaw), r2(x.pitch), Math.round(x.hp), x.alive ? 1 : 0, x.moving ? 1 : 0, x.zk | 0, x.crouch ? 1 : 0, x.lim | 0, x.lane ?? -1, x.chute ? 1 : 0]);
  }
  for (const v of vehicles.values()) if (simV(v)) vv.push(vehPack(v));
  send(role === 'host' ? { t: 's', e, v: vv, tl: Math.round(timeLeft), zw: [Z.wave, Z.left, Z.brk, Z.evac, (Z.dirs || []).reduce((m, s) => m | (1 << s), 0)] } : { t: 's', e, v: vv });
}

// ---------- HUD ----------
const txt = {};
function setText(id, v) { if (txt[id] !== v) { txt[id] = v; $(id).textContent = v; } }
function show(id) { for (const s of document.querySelectorAll('.screen')) s.classList.toggle('hidden', s.id !== id); if (id === 'menu') renderMenu(); }
let toastT;
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2800); }
function pop(text, cls = '') {
  const d = document.createElement('div');
  d.textContent = text; d.className = cls;
  $('pop').append(d);
  while ($('pop').children.length > 3) $('pop').firstChild.remove();
  setTimeout(() => d.remove(), 1800);
}
function feed(html) {
  const f = $('feed'), d = document.createElement('div');
  d.innerHTML = html;
  f.prepend(d);
  setTimeout(() => d.remove(), 5000);
  while (f.children.length > 4) f.lastChild.remove();
}
function hitMark(head, kill) {
  const h = $('hitm');
  h.className = '';
  void h.offsetWidth; // reštart animácie
  h.className = 'go' + (head ? ' head' : '') + (kill ? ' kill' : '');
  sfx(head ? 'head' : 'hit');
}
function updateStreakButtons() {
  $('s0').classList.toggle('hidden', !streakReady[0]);
  $('s1').classList.toggle('hidden', !streakReady[1]);
  $('s0').textContent = TOUCH ? '📡 UAV' : '[Q] UAV';
  $('s1').textContent = TOUCH ? '✈ NÁLET' : '[E] NÁLET';
}
function pickWeapon(k) {
  if (!W[k]) return;
  if (locked(k)) return toast(`🔒 ${W[k].n} až od hodnosti ${RANKS[UNLOCK[k]]}`);
  cfg.weapon = k;
  saveCfg();
  for (const b of document.querySelectorAll('.wbtn')) b.classList.toggle('sel', b.dataset.w === k);
}
function refreshCfgInputs() {
  for (const el of document.querySelectorAll('[data-cfg]')) { const k = el.dataset.cfg; if (el.type === 'checkbox') el.checked = !!cfg[k]; else el.value = cfg[k]; }
  $('mapInfo').textContent = MAPS[cfg.map].info;
  padHelp();
}

const mctx = $('mini').getContext('2d');
let pendingMate = null;
const mate = () => { if (!me || role === 'solo') return null; const m = ents.get(me.id === 'h' ? 'g' : 'h'); return m && !m.isBot ? m : null; }; // druhý živý hráč
const mateEl = document.createElement('div'); mateEl.id = 'mateM'; mateEl.className = 'hidden'; document.body.appendChild(mateEl);
const mV = new THREE.Vector3();
function updateMateMarker() { // značka švagra cez steny: meno, vzdialenosť, na okraji obrazovky šípka, kam sa otočiť
  const m = mate();
  if (!m || state !== 'play' || paused) { mateEl.classList.add('hidden'); return; }
  mV.set(m.x, m.y + (m.alive ? 2.3 : 0.8), m.z).project(camera);
  const behind = mV.z > 1, W_ = innerWidth, H_ = innerHeight;
  let x = (mV.x * 0.5 + 0.5) * W_, y = (-mV.y * 0.5 + 0.5) * H_, edge = behind;
  if (behind) { x = W_ - x; y = H_ - y; }
  const px = 34, py = 44, cx = clamp(x, px, W_ - px), cy = clamp(y, py, H_ - 70);
  if (cx !== x || cy !== y) edge = true;
  const d = Math.round(Math.hypot(m.x - me.x, m.z - me.z));
  mateEl.classList.remove('hidden'); mateEl.classList.toggle('edge', edge); mateEl.classList.toggle('down', !m.alive);
  mateEl.style.left = cx + 'px'; mateEl.style.top = cy + 'px';
  mateEl.innerHTML = `<b>${esc(m.name)}</b><span>${m.alive ? '' : '☠ '}${d} m</span><i>▼</i>`;
}
function drawMini() {
  const S = 236, v = myVeh(), sc = v ? (AIR.has(v.type) ? (v.type === 'heli' ? 1.1 : 0.55) : 2.2) : 3.2, R = S / 2 / sc + 12;
  mctx.clearRect(0, 0, S, S);
  mctx.save();
  mctx.beginPath(); mctx.arc(S / 2, S / 2, S / 2, 0, Math.PI * 2); mctx.clip();
  mctx.translate(S / 2, S / 2); mctx.rotate(me.yaw); mctx.scale(sc, sc); mctx.translate(-me.x, -me.z);
  if (ISLANDS[MAP.id]) { // ostrovy: more modré, súš piesková
    mctx.fillStyle = 'rgba(40,120,170,.55)'; mctx.fillRect(me.x - R, me.z - R, 2 * R, 2 * R);
    mctx.fillStyle = 'rgba(214,190,130,.6)';
    for (const [cx, cz, rx, rz] of ISLANDS[MAP.id]) { mctx.beginPath(); mctx.ellipse(cx, cz, rx, rz, 0, 0, Math.PI * 2); mctx.fill(); }
  }
  if (wp) { mctx.fillStyle = '#ff3bd0'; mctx.beginPath(); mctx.arc(wp[0], wp[1], 9 / sc, 0, Math.PI * 2); mctx.fill(); } // navigačný bod
  mctx.fillStyle = 'rgba(255,255,255,.28)';
  for (const [x, z, w, d] of MINI) if (x < me.x + R && x + w > me.x - R && z < me.z + R && z + d > me.z - R) mctx.fillRect(x, z, w, d);
  for (const o of vehicles.values()) {
    if (!o.alive || o === v) continue;
    const dr = o.driver && ents.get(o.driver);
    mctx.fillStyle = !dr ? '#b8c0c8' : dr.team === me.team ? '#5dff7a' : '#ff4d3d';
    mctx.fillRect(o.x - 2, o.z - 2, 4, 4);
  }
  const uav = now < uavUntil || has('lsd');
  for (const e of ents.values()) {
    if (!e.alive || e === me || e.inVeh) continue;
    const friend = e.team === me.team;
    if (!friend && !uav && now - e.lastShot > 1.2) continue; // nepriateľ sa ukáže, keď strieľa
    mctx.fillStyle = friend ? '#5dff7a' : '#ff4d3d';
    mctx.beginPath(); mctx.arc(e.x, e.z, 1.4, 0, Math.PI * 2); mctx.fill();
  }
  mctx.strokeStyle = '#ff4d3d'; mctx.lineWidth = 0.5;
  for (const s of strikes) { mctx.beginPath(); mctx.arc(s.x, s.z, 6, 0, Math.PI * 2); mctx.stroke(); }
  mctx.fillStyle = '#ff8a1a'; for (const p of pickups) if (p.kind === 'spec') mctx.fillRect(p.x - 3, p.z - 3, 6, 6); // špeciálne debny
  const mt = mate(); // švagor: veľký azúrový znak, mimo mapky šípka na okraji
  if (mt) {
    const m = mt.alive ? mt : null, dx = mt.x - me.x, dz = mt.z - me.z, c = Math.cos(me.yaw), s = Math.sin(me.yaw);
    let sx = (dx * c - dz * s) * sc, sy = (dx * s + dz * c) * sc;
    const L = Math.hypot(sx, sy), lim = S / 2 - 14, out = L > lim;
    if (out) { sx *= lim / L; sy *= lim / L; }
    pendingMate = { x: S / 2 + sx, y: S / 2 + sy, out, ang: Math.atan2(sy, sx), alive: !!m };
  } else pendingMate = null;
  if (zPaths.length) { // cesty zombíkov
    mctx.strokeStyle = 'rgba(255,70,50,.7)'; mctx.lineWidth = 1.4 / sc;
    for (const L of zPaths) { mctx.beginPath(); mctx.moveTo(L[0][0], L[0][1]); for (const p of L) mctx.lineTo(p[0], p[1]); mctx.stroke(); }
  }
  mctx.restore();
  // na okraji: S = sever a červené šípky, odkiaľ ide vlna (minimapa sa otáča s hráčom)
  const rim = (s, off = 0) => { const a = (s * Math.PI) / 4 + off, vx = Math.sin(a), vz = -Math.cos(a), c = Math.cos(me.yaw), sn = Math.sin(me.yaw); return [vx * c - vz * sn, vx * sn + vz * c]; };
  if (match.mode === 'zombie') {
    mctx.fillStyle = '#ff4d3d';
    for (const s of Z.dirs || []) {
      const [ux, uy] = rim(s), cx = S / 2 + ux * (S / 2 - 6), cy = S / 2 + uy * (S / 2 - 6), px = -uy, py = ux;
      mctx.beginPath(); mctx.moveTo(cx - ux * 16, cy - uy * 16); mctx.lineTo(cx + px * 9, cy + py * 9); mctx.lineTo(cx - px * 9, cy - py * 9); mctx.closePath(); mctx.fill();
    }
  }
  if (pendingMate) { // znak švagra nad všetkým ostatným
    const P = pendingMate, col = P.alive ? '#38e8ff' : '#ffd23a';
    mctx.save(); mctx.translate(P.x, P.y);
    if (P.out) { mctx.rotate(P.ang); mctx.fillStyle = col; mctx.beginPath(); mctx.moveTo(11, 0); mctx.lineTo(-5, 8); mctx.lineTo(-5, -8); mctx.closePath(); mctx.fill(); mctx.rotate(-P.ang); }
    mctx.fillStyle = col; mctx.strokeStyle = '#fff'; mctx.lineWidth = 2; mctx.beginPath(); mctx.arc(0, 0, 8, 0, Math.PI * 2); mctx.fill(); mctx.stroke();
    mctx.fillStyle = '#06222a'; mctx.font = 'bold 11px sans-serif'; mctx.textAlign = 'center'; mctx.textBaseline = 'middle'; mctx.fillText('Š', 0, 1);
    mctx.restore();
  }
  { const [ux, uy] = rim(0, (-rotD() * Math.PI) / 180); mctx.fillStyle = '#fff'; mctx.font = 'bold 15px sans-serif'; mctx.textAlign = 'center'; mctx.textBaseline = 'middle'; mctx.fillText('S', S / 2 + ux * (S / 2 - 12), S / 2 + uy * (S / 2 - 12)); }
  mctx.fillStyle = '#ffd23a';
  mctx.beginPath(); mctx.moveTo(S / 2, S / 2 - 10); mctx.lineTo(S / 2 + 7, S / 2 + 7); mctx.lineTo(S / 2 - 7, S / 2 + 7); mctx.closePath(); mctx.fill();
}
let lockV = null, warnT = 0;
function hud(dt) {
  if (!me || (state !== 'play' && state !== 'end')) return;
  const w = W[me.weapon], v = myVeh();
  const lk = v?.type === 'jet' && v.alive && me.alive ? lockTarget(v, me, dirOf(me.yaw, me.pitch)) : null, inc = !!v && incoming(v);
  if (lk && lk !== lockV) sfx('lock', 0.5); // nový cieľ zameraný
  lockV = lk;
  if (inc && now > warnT) { warnT = now + 0.35; sfx('warn', 0.55); } // raketa letí na teba
  $('cross').classList.toggle('lock', !!lk);
  if (v) {
    const T = VT[v.type], kmh = `${Math.round(Math.abs(v.speed) * 3.6)} km/h`;
    setText('am', v.type === 'heli' ? `${Math.round(v.y)} m` : kmh);
    setText('amx', '');
    setText('wn', (inc ? '⚠ RAKETA! ' : '') + T.n + (WING.has(v.type) ? ` · výška ${Math.round(v.y)} m · ${Math.round(v.speed * 3.6)} km/h` : '') + (VW[T.w] ? ` · ${VW[T.w].n}${now < v.next && T.w === 'cannon' ? ' (nabíja)' : ''}` : '') + (T.alt ? ' + ' + VW[T.alt].n : '') + (AIR.has(v.type) ? ` · svetlice ${v.flares | 0}` : '') + (lk ? ' · 🔒 ZAMERANÉ' : ''));
    $('hpb').style.width = Math.max(0, (v.hp / T.hp) * 100) + '%';
  } else {
    setText('am', me.weapon === 'knife' ? '—' : me.weapon === 'grenade' ? String(me.nades) : me.weapon === 'rpg' ? String(me.rockets) : me.reloadEnd ? '…' : String(me.ammo));
    setText('amx', w.mag ? '/ ' + w.mag : '');
    setText('wn', w.n);
    $('hpb').style.width = Math.max(0, me.hp) + '%';
  }
  $('hpw').classList.toggle('veh', !!v);
  $('rel').classList.toggle('hidden', !me.reloadEnd || !me.alive || !!v);
  hurtFlash = Math.max(0, hurtFlash - dt * 2);
  $('vign').style.opacity = me.alive ? clamp((v ? 1 - v.hp / VT[v.type].hp : 1 - me.hp / 100) * 0.85 + hurtFlash * 0.35, 0, 0.95) : 0.6;
  const scoped = !v && me.weapon === 'svd' && adsT > 0.85 && me.alive;
  $('scope').classList.toggle('hidden', !scoped);
  const cr = $('cross');
  cr.classList.toggle('on', onTarget);
  cr.classList.toggle('ads', !v && adsT > 0.6);
  cr.classList.toggle('hidden', scoped || !me.alive);
  cr.style.setProperty('--g', (v ? 10 : 4 + (bloom + lerp(w.hip, w.ads, adsT) + (me.moving ? w.move : 0)) * 700).toFixed(1) + 'px');
  dmgT = Math.max(0, dmgT - dt * 0.9);
  const dd = $('dmgdir');
  dd.style.opacity = dmgT;
  if (dmgT > 0 && dmgFrom) {
    const dx = dmgFrom[0] - me.x, dz = dmgFrom[1] - me.z, sy = Math.sin(me.yaw), cy = Math.cos(me.yaw);
    dd.style.transform = `rotate(${Math.atan2(dx * cy - dz * sy, -dx * sy - dz * cy)}rad)`;
  }
  const near = me.alive && state === 'play' && !v && !me.ride ? nearVehicle() : null, bu = $('bUse');
  const npc = !near && !v && !me.ride && state === 'play' ? nearNpc() : null;
  bu.classList.toggle('hidden', !v && !near && !me.ride && !npc);
  if (npc) setText('bUse', (TOUCH ? '' : '[F] ') + 'HOVORIŤ · ' + npc.name);
  if (v || near || me.ride) setText('bUse', (TOUCH ? '' : '[F] ') + (v || me.ride ? 'VYSTÚPIŤ' : (near.driver ? 'SPOLUJAZDEC · ' : 'NASTÚPIŤ · ') + VT[near.type].n));
  else if (match.mode === 'zombie') {
    if (Z.brk > 0 && Z.wave > paidWave) { paidWave = Z.wave; cash += 100; pop('+100 💰 ZA VLNU'); offerPerks(); } // prestávka = výplata a výber výhody
    if (!Z.brk && perkPick.length) closePerks();
    setText('sc', (MAP.turn ? '' : `VLNA ${Z.wave}/${WAVES}  ·  `) + `🧟 ${Z.left}  ·  💰 ${cash}`);
    tickMission();
  }
  else if (match.mode === 'coop') { const [a, b] = teamKills(); setText('sc', `ŠVAGRI ${a} : ${b} BOTI`); }
  else if (match.mode === 'tdm') { const [a, b] = teamKills(); setText('sc', `🔵 MODRÍ ${a} : ${b} ČERVENÍ 🔴${me?.team === 'B' ? ' · si červený' : ''}`); }
  else {
    let lead = null;
    for (const e of ents.values()) if (e !== me && (!lead || e.kills > lead.kills)) lead = e;
    setText('sc', `TY ${me.kills}` + (lead ? `  ·  ${lead.name} ${lead.kills}` : ''));
  }
  const tl = Math.max(0, Math.ceil(timeLeft));
  if (match.mode === 'zombie' && Z.evac > 0) { const [ex, ez] = evacSpot(); setText('timer', `🚁 evakuácia ${Z.evac} s · vrtuľník ${Math.round(Math.hypot(me.x - ex, me.z - ez))} m`); }
  else if (match.mode === 'zombie' && MAP.turn) setText('timer', Z.brk > 0 ? `ženy sa premenia o ${Math.floor(Z.brk / 60)}:${String(Z.brk % 60).padStart(2, '0')}` : 'ženy sa premenili · zastreľ ich');
  else if (match.mode === 'zombie') setText('timer', (Z.brk > 0 ? `ďalšia vlna o ${Z.brk} s` : Z.dirs?.length ? 'útok: ' + dirText(Z.dirs).toLowerCase() : 'horda útočí') + missionText());
  else setText('timer', `${Math.floor(tl / 60)}:${String(tl % 60).padStart(2, '0')} · do ${match.mode === 'coop' || match.mode === 'tdm' ? match.limit * 2 : match.limit} zabití`);
  $('uavon').classList.toggle('hidden', now >= uavUntil);
  updateMateMarker(); tickPlace(); tickWp();
  if ((miniN = (miniN + 1) % 3) === 0) drawMini(); // minimapa stačí 20× za sekundu
}
let miniN = 0;

// ---------- vykresľovanie ----------
// vzdialenú postavu a pozemné vozidlo (pár pixelov) kreslí jedna spoločná kocka namiesto 5 – 8 dielov; zameranie hranicu posunie ďalej
const FAR_N = 160, FAR_LOD = 150, farEnts = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshLambertMaterial(), FAR_N), farCol = new THREE.Color(), VEH_FAR = new THREE.Color(0x4b5240);
farEnts.instanceMatrix.setUsage(THREE.DynamicDrawUsage); farEnts.setColorAt(0, farCol); farEnts.count = 0; farEnts.frustumCulled = false; scene.add(farEnts);
let nFar = 0, lod = FAR_LOD;
const CHUTE_GEO = new THREE.SphereGeometry(2, 12, 5, 0, Math.PI * 2, 0, Math.PI / 2.6), chuteMat = new THREE.MeshLambertMaterial({ color: 0x6b7a4a, side: THREE.DoubleSide });
function farBox(x, y, z, yaw, sx, sy, sz, col) {
  if (nFar >= FAR_N) return;
  dObj.position.set(x, y, z); dObj.rotation.set(0, yaw, 0); dObj.scale.set(sx, sy, sz); dObj.updateMatrix();
  farEnts.setMatrixAt(nFar, dObj.matrix); farEnts.setColorAt(nFar++, col);
}
function animEnts(dt) {
  nFar = 0; lod = (FAR_LOD * 78) / camera.fov; // počíta sa tu, animVehicles beží hneď po nej
  for (const e of ents.values()) {
    if (!e.alive && e.wasAlive) { // telo odletí a padne podľa posledného zásahu; ležiaci švagor proti horde ostáva na mieste, aby sa dal zdvihnúť
      const im = now - (e.impT ?? -9) < 1 && !(match.mode === 'zombie' && !e.isZombie) ? e.imp : [0, 0, 0], sy = Math.sin(e.yaw), cy = Math.cos(e.yaw), bk = im[0] * sy + im[2] * cy, sd = im[0] * cy - im[2] * sy;
      e.cp = { x: e.x, y: e.y, z: e.z, vx: im[0], vy: im[1], vz: im[2], r: 0.3, h: 0.5, step: 0 };
      e.lie = Math.abs(sd) > Math.abs(bk) ? [0, -Math.sign(sd)] : [bk > 0 ? 1 : -1, 0];
    }
    if (!e.alive && e.wasAlive) { e.deadAt = now; e.bleed = e.bleedFx = 0; for (let i = 0; i < 3; i++) stain(e.x + rnd(-0.4, 0.4), e.y, e.z + rnd(-0.4, 0.4), rnd(0.25, 0.5)); } // kaluž pod mŕtvym
    if (!e.alive && e.wasAlive && e.headless) burst([e.x, e.y + 1.55 * e.view.g.scale.y, e.z], 0x8a0a0a, 18, 4, 0.12, 0.7, 12); // krk bez hlavy
    e.wasAlive = e.alive;
    if (e.alive && !e.inVeh && now < e.bleedFx && now > (e.dripT || 0)) { // krvavá stopa
      e.dripT = now + 0.45;
      stain(e.x + rnd(-0.15, 0.15), e.y, e.z + rnd(-0.15, 0.15), rnd(0.04, 0.09));
      if (e === me) hurtFlash = Math.max(hurtFlash, 0.6); else burst([e.x, e.y + 1, e.z], 0x8a0a0a, 1, 0.3, 0.06, 0.5, 9);
    }
    if (me && state === 'play' && e !== me && e.alive && !e.inVeh && e.team !== me.team) { // kroky a vrčanie nepriateľov nablízku počuť zo správnej strany
      if (e.moving && now > (e.stepT || 0)) { e.stepT = now + (e.isZombie ? 0.55 : 0.36); sfx('step', distVol(e.x, e.z, 0.5, 22)); }
      if (e.isZombie && Math.random() < dt * 0.12) sfx('growl', distVol(e.x, e.z, 0.35, 28));
    }
    const v = e.view;
    const far = Math.abs(e.x - camera.position.x) + Math.abs(e.z - camera.position.z); // za hmlou ho aj tak nevidno, tak sa nekreslí
    const show = e !== me && !e.inVeh && !(e.ride && vehicles.get(e.ride)?.type === 'car') && (e.alive || now - e.deadAt < 3 || (match.mode === 'zombie' && !e.isZombie && !e.isBot)) && far < scene.fog.far * 1.5;
    v.g.visible = show && far < (e.isZombie ? Math.min(lod, 45) : lod) * Math.max(1, v.g.scale.y); // davy zombíkov: ďalej ako 45 m len kocka (málo vykreslení)
    if (show && !v.g.visible && e.alive) { const s = v.g.scale; farBox(e.x, e.y, e.z, e.yaw, 0.5 * s.x, 1.75 * s.y, 0.3 * s.z, e.isZombie ? v.mat.color : farCol.setHex(e.color)); }
    if (!v.g.visible) continue;
    e.tag.visible = far < 60;
    if (!e.isZombie && v.gunK !== e.weapon) { v.gunK = e.weapon; v.gun.traverse((o) => o.geometry?.dispose()); v.gun.clear(); v.gun.add(gunModel(e.weapon, e.lk)); }
    if (e.chute && !v.chute) { v.chute = new THREE.Mesh(CHUTE_GEO, chuteMat); v.chute.position.y = 3.6; v.g.add(v.chute); } // padák nad hlavou
    if (v.chute) v.chute.visible = !!e.chute && e.alive;
    v.g.position.set(e.x, e.y, e.z);
    if (!e.isZombie) v.g.scale.y = e.crouch && e.alive ? 0.7 : 1;
    v.g.rotation.y = e.yaw;
    if (e.moving && e.alive) e.walk += dt * (e.isZombie ? ZGAIT[e.zk | 0] : 9);
    const sw = e.moving && e.alive ? Math.sin(e.walk) * (e.isZombie && e.zk !== 1 ? 0.45 : 0.7) : 0;
    v.legL.rotation.x = sw; v.legR.rotation.x = -sw;
    const kn = e.moving && e.alive ? Math.cos(e.walk) : 0; // noha idúca dopredu sa ohne v kolene
    v.shins[0].rotation.x = e.alive ? -Math.max(0, kn) * 1.1 : -0.5; v.shins[1].rotation.x = e.alive ? -Math.max(0, -kn) * 1.1 : -0.9;
    v.arms.rotation.x = e.pitch; v.head.rotation.x = e.pitch * 0.5;
    const c = e.cp, t = e.alive ? 0 : Math.min(1, (now - e.deadAt) * 3), lie = e.lie || [-1, 0];
    if (t && c) {
      c.vy = Math.max(c.vy - 22 * dt, -30);
      moveBody(c, c.vx * dt, c.vy * dt, c.vz * dt, BOXES);
      if (c.onGround) { const f = Math.max(0, 1 - 6 * dt); c.vx *= f; c.vz *= f; }
      v.g.position.set(c.x, c.y + 0.12 * t, c.z);
      v.arms.rotation.x = e.pitch - 1.3 * t; v.legL.rotation.x = 0.35 * t; v.legR.rotation.x = -0.2 * t; // bezvládne údy
    }
    v.g.rotation.x = lie[0] * 1.45 * t; v.g.rotation.z = lie[1] * 1.45 * t;
    if (e.isZombie) zombieAnim(e, v, dt);
    v.mat.emissive.setHex(now - e.flashT < 0.08 ? 0x881111 : 0x000000);
    e.tag.visible &&= !e.isZombie; // menovka ležiaceho švagra ostáva (žltá), aby si ho našiel
    if (me) paintTag(e.tag, !e.alive ? '#ffd23a' : e === mate() ? '#38e8ff' : e.team === me.team ? '#5dff7a' : '#ff5a4a');
  }
}
// zombík: šuchtavá chôdza v predklone, hlava sa klátí, ruky sa načahujú; pri obrancovi máchne, pri zásahu cukne dozadu, po stene lezie s rukami hore
const ZGAIT = [6, 13, 4.5, 6, 4]; // rýchlosť krokov podľa druhu (bežec, obor, boss)
const foeNear = (e, r) => { for (const o of ents.values()) if (o.alive && o.team === 'A' && Math.abs(o.x - e.x) < r && Math.abs(o.z - e.z) < r && Math.abs(o.y - e.y) < 2) return true; return false; };
function zombieAnim(e, v, dt) {
  const vy = (e.y - (e.py ?? e.y)) / Math.max(dt, 1e-3);
  e.py = e.y;
  v.head.visible = e.alive || !e.headless;
  if (!e.alive) return;
  const k = e.zk | 0, s = Math.sin(e.walk), seed = e.id.charCodeAt(e.id.length - 1), hit = 1 - Math.min(1, (now - e.flashT) / 0.25);
  let lean = e.moving ? (k === 1 ? 0.38 : 0.16) : 0.06, arms = e.moving ? -0.08 + Math.sin(e.walk * 0.5 + seed) * 0.12 : -0.12 + Math.sin(now * 1.7 + seed) * 0.06;
  if (e.lim & 4) { v.g.position.y -= lo(e); lean = 0.5; arms = 0.7 + Math.sin(e.walk * 0.7) * 0.5; } // bez nôh: ťahá sa po zemi na rukách
  if (vy > 1.2) { arms = 1.3 + Math.sin(now * 12) * 0.35; lean = 0.25; v.legL.rotation.x = Math.sin(now * 12) * 0.6; v.legR.rotation.x = -v.legL.rotation.x; } // lezie
  else if (foeNear(e, 1.8)) { const p = (now * 1.05 + seed * 0.37) % 1; arms = p < 0.6 ? (p / 0.6) * 1.0 : 1.0 - ((p - 0.6) / 0.4) * 1.6; lean = p < 0.6 ? 0.1 : 0.35; } // nápriah a úder
  v.g.rotation.x = -lean + hit * 0.4;
  v.g.rotation.z = e.moving ? s * (k === 2 || k === 4 ? 0.1 : 0.07) : Math.sin(now * 1.3 + seed) * 0.04;
  v.arms.rotation.x = arms + hit * 0.5;
  v.head.rotation.x = -0.15 + hit * 0.6; v.head.rotation.z = Math.sin(now * 0.9 + seed) * 0.25 + s * 0.08;
}
function animVehicles(dt) {
  for (const v of vehicles.values()) {
    const V = v.view, dead = !v.alive, wreck = isWreck(v), air = AIR.has(v.type);
    if (V.wreck !== dead) { V.wreck = dead; V.g.traverse((o) => { if (o.material === vcMat || o.material === wreckMat) o.material = dead ? wreckMat : vcMat; }); if (V.glow) V.glow.visible = !dead; }
    const md = Math.abs(v.x - camera.position.x) + Math.abs(v.z - camera.position.z), seen = (v.alive || wreck || v.falling) && v.y > -10 && md < scene.fog.far * 1.6;
    V.g.visible = seen && (air || md < lod * 2); // lietadlá ostávajú celé, sú to ciele
    if (seen && !V.g.visible && v.alive) farBox(v.x, v.y, v.z, v.yaw, v.r, v.h, 2 * v.r, VEH_FAR);
    if (wreck && seen && Math.random() < dt * 5) burst([v.x, v.y + v.h, v.z], 0x222222, 1, 1, 0.9, 1.6, -1.5, 2.5);
    if (air && (v.alive || v.falling) && V.g.visible) airFx(v, dt);
    if (!v.alive && !v.falling) continue;
    V.g.position.set(v.x, v.y, v.z);
    V.g.rotation.set(v.pitch, v.yaw, v.roll);
    if (!v.alive) continue;
    if (V.gear) { const k = lerp(V.gear.scale.y, v.y < 9 || v.onGround ? 1 : 0.04, Math.min(1, dt * 2.5)); V.gear.scale.y = k; V.gear.visible = k > 0.06; } // podvozok sa zasúva
    if (WING.has(v.type) && v.speed > 40 && v.driver !== me?.id && now > (v.byT || 0)) { // prelet okolo hráča
      const dd = Math.hypot(v.x - camera.position.x, v.y - camera.position.y, v.z - camera.position.z);
      if (dd < 70) { v.byT = now + 5; sfx('jet', clamp(1.1 - dd / 70, 0.15, 0.9)); }
    }
    if (V.turret) { V.turret.rotation.y = v.tur - v.yaw; V.barrel.rotation.x = v.tup; }
    if (V.wheels) for (const w of V.wheels) w.rotation.y += (v.speed * dt) / 0.38;
    if (V.blood) V.blood.forEach((m, i) => { m.visible = (v.blood || 0) > i; });
    if (V.rotor) { v.rot += dt * (v.driver || v.y > 0.3 ? 28 : 2); V.rotor.rotation.y = v.rot; V.trotor.rotation.x = v.rot * 1.4; }
    if (V.props) { v.rot += dt * (v.driver || v.speed > 1 ? 40 : 1.5); for (const p of V.props) p.rotation.z = v.rot; } // vrtule lietadiel
    if (V.glow) V.glow.scale.z = (1 + v.speed / 20) * (0.85 + Math.random() * 0.3); // plameň z dýzy bliká
    if (!air && v.hp < VT[v.type].hp * 0.35 && Math.random() < dt * 10) burst([v.x, v.y + v.h, v.z], 0x333333, 1, 1, 0.9, 1.4, -1.5, 2.5);
  }
  farEnts.count = nFar; farEnts.instanceMatrix.needsUpdate = farEnts.instanceColor.needsUpdate = true;
}
let camCr = 0;
function updateCamera(dt) {
  const v = myVeh();
  if (me && (state === 'play' || state === 'end')) {
    if (me.alive && v) {
      const T = VT[v.type], f = dirOf(me.yaw, me.pitch), c = [v.x, v.y + T.cam[1], v.z];
      camera.position.set(c[0] - f[0] * T.cam[0], Math.max(0.6, c[1] - f[1] * T.cam[0]), c[2] - f[2] * T.cam[0]);
      camera.rotation.set(me.pitch, me.yaw, 0);
      const h = castShot(c, f, me, 600); // kam mieri stred obrazovky
      aimPt = h.point;
      vehOnTarget = !!(h.ent || h.veh?.driver);
    } else if (me.alive) {
      const bob = me.moving && me.onGround ? Math.sin(me.walk * 2) * 0.03 : 0;
      camCr += ((me.crouch ? CR : 0) - camCr) * Math.min(1, dt * 12);
      landDip *= Math.max(0, 1 - dt * 7);
      camera.position.set(me.x, me.y + 1.6 - camCr + bob - landDip, me.z);
      camera.rotation.set(me.pitch, me.yaw, 0);
    } else {
      camera.position.lerp(tmpV.set(me.x, me.y + 4, me.z + 0.01), Math.min(1, dt * 2));
      if (killer && killer.alive && killer !== me) camera.lookAt(killer.x, killer.y + 1.2, killer.z);
    }
    if (shake > 0) {
      camera.position.x += rnd(-1, 1) * shake * 0.2; camera.position.y += rnd(-1, 1) * shake * 0.2;
      shake = Math.max(0, shake - dt * 1.5);
    }
    sky.position.copy(camera.position);
    if (rain.visible) { rain.position.set(camera.position.x, camera.position.y - ((now * 22) % 20), camera.position.z); rainMask(); }
    const fov = v ? 78 / (1 + adsT * 1.5) : 78 / (1 + (W[me.weapon].zoom - 1) * adsT);
    if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
  } else if (MAP) {
    const t = (performance.now() / 1000) * 0.05, r = MAP.half * 1.15;
    camera.position.set(Math.sin(t) * r, MAP.half * 0.45 + 6, Math.cos(t) * r);
    camera.lookAt(0, 0, 0);
    if (camera.fov !== 78) { camera.fov = 78; camera.updateProjectionMatrix(); }
  }
}
let bloom = 0, recBack = 0, shotsRow = 0;
function poseVM(dt) {
  bloom = Math.max(0, bloom - dt * 0.09);
  if (me && recBack > 0) { const r = recBack * Math.min(1, dt * 7); me.pitch -= r; recBack = recBack < 0.0005 ? 0 : recBack - r; }
  vm.visible = !!me && me.alive && !me.inVeh && (state === 'play' || state === 'end') && !(me.weapon === 'svd' && adsT > 0.85);
  if (!vm.visible) return;
  const bob = me.moving && me.onGround ? Math.sin(me.walk) : 0;
  vmKick = Math.max(0, vmKick - dt * 10);
  vmRel += ((me.reloadEnd ? 1 : 0) - vmRel) * Math.min(1, dt * 10);
  vm.position.set(lerp(0.22, 0, adsT) + bob * 0.012 * (1 - adsT), lerp(-0.22, -vmSight - 0.012, adsT) - Math.abs(bob) * 0.01 - vmRel * 0.12, lerp(-0.44, -0.26, adsT) + vmKick * 0.05);
  vm.rotation.x = vmKick * 0.08 - vmRel * 0.7;
  vm.rotation.y += ((me.sprinting ? 0.6 : 0) - vm.rotation.y) * Math.min(1, dt * 10);
  vm.rotation.z = vm.rotation.y * 0.5;
  vmFlash.visible = now - me.lastShot < 0.05;
  vmFlash.material.rotation = Math.random() * 6;
}

function update(dt) {
  if (state !== 'play' || paused) return;
  if (role !== 'guest') {
    if (match.mode === 'zombie') { zombieTick(dt); if (state !== 'play') return; }
    else { timeLeft -= dt; if (timeLeft <= 0) { timeLeft = 0; endMatch(); return; } }
  }
  const dyn = [];
  const cover = barrs.map((b) => b.box); // čo zastaví aj guľky: barikády a vraky
  for (const v of vehicles.values()) if (v.alive && v.y < 4) dyn.push(vehBox(v)); else if (isWreck(v)) cover.push(vehBox(v));
  for (const n of npcs) cover.push(n.box); // postavy pri spawne: neprejdeš cez ne, guľka sa zastaví
  dyn.push(...cover);
  DYN = dyn.length ? withExtra(BOXES, dyn) : BOXES; // vozidlá sú prekážky pre vojakov
  RAY = cover.length ? withExtra(BOXES, cover) : BOXES;
  refreshGroups(); tickPings(); tickEvac(dt); tickSpec(dt); tickPickups(dt); tickMines();
  // postavy sa navzájom odtláčajú, neprejdú cez seba
  const live = [...ents.values()].filter((e) => e.alive && !e.inVeh);
  for (const e of live) if (owns(e)) for (const o of live) {
    const dx = e.x - o.x, dz = e.z - o.z, d = Math.hypot(dx, dz);
    if (o !== e && d < 0.6 && d > 1e-3 && Math.abs(e.y - o.y) < 1.6) { const f = ((0.6 - d) * 60 * dt) / d; e.kx += dx * f; e.kz += dz * f; }
  }
  if (me) updateMe(dt);
  for (const v of vehicles.values()) {
    if (!simV(v)) {
      const k = Math.min(1, dt * 16);
      v.x += (v.nx - v.x) * k; v.y += (v.ny - v.y) * k; v.z += (v.nz - v.z) * k;
      v.yaw += angDiff(v.yaw, v.nyaw) * k; v.pitch += (v.npitch - v.pitch) * k; v.roll += (v.nroll - v.roll) * k;
      v.tur += angDiff(v.tur, v.ntur) * k; v.tup += (v.ntup - v.tup) * k;
      continue;
    }
    if (!v.alive) { if (v.fall) fallVeh(v, dt); if (role !== 'guest' && v.respawnAt && now >= v.respawnAt) resetVeh(v); continue; }
    if (ents.get(v.driver)?.isBot) continue; // vozidlo s botom riadi updateBot (botDrive, botFly)
    driveVeh(v, dt, !(me && v.driver === me.id));
    sinkCheck(v, dt);
  }
  for (const e of ents.values()) {
    if (owns(e)) {
      if (e.isBot) { if (e.alive) updateBot(e, dt); else if (now >= e.respawnAt) spawn(e); }
      if (e.isZombie) { if (e.alive) updateZombie(e, dt); continue; }
      if (e.reloadEnd && now >= e.reloadEnd) { e.ammo = W[e.weapon].mag; e.reloadEnd = 0; }
      // shortcut: krvácanie nezabije (zastaví sa na 1 živote), aby nebolo treba pripisovať zabitie útočníkovi
      if (e.alive && now < e.bleed) { e.hp = Math.max(1, e.hp - 3 * dt); e.lastHurt = Math.max(e.lastHurt, now - 3); }
      if (e.alive && now - e.lastHurt > 4 && e.hp < 100) e.hp = Math.min(100, e.hp + 35 * dt);
    } else {
      const k = Math.min(1, dt * 14);
      e.x += (e.tx - e.x) * k; e.y += (e.ty - e.y) * k; e.z += (e.tz - e.z) * k;
      e.yaw += angDiff(e.yaw, e.tyaw) * k; e.pitch += (e.tpitch - e.pitch) * k;
    }
  }
  tickProjs(dt);
  tickBullets(dt);
  tickStrikes();
  netTick(dt);
}

// iPhone (Safari aj Chrome) mení výšku okna, keď sa schová lišta alebo otočí telefón, a nie vždy to ohlási udalosťou resize:
// veľkosť sa preto berie z plátna samého a kontroluje sa každú snímku (frame), inak by obraz ostal menší než obrazovka
function resize() {
  vw = canvas.clientWidth || innerWidth; vh = canvas.clientHeight || innerHeight;
  const l = qLevel; qLevel = -1; if (l < 0) applyQ(); else setQuality(l); // kvalitu, na ktorú auto zišlo, zmena veľkosti nevracia hore
  camera.aspect = vmCam.aspect = vw / vh;
  camera.updateProjectionMatrix(); vmCam.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

let last = performance.now();
function frame(t) {
  requestAnimationFrame(frame);
  if (canvas.clientWidth !== vw || canvas.clientHeight !== vh) resize();
  const dt = Math.min(0.05, (t - last) / 1000);
  autoQuality((t - last) / 1000);
  pollPad(Math.min(0.05, (t - last) / 1000));
  last = t;
  if (!paused) now += dt;
  update(dt);
  animEnts(dt);
  tickGunner(dt); animNpcs(dt); tickBoom();
  animVehicles(dt);
  if (!paused) tickAirFx(dt);
  updateCamera(dt);
  tickHorror(dt);
  tickSay(); tickPaths(); music?.mood(musicMood());
  poseVM(dt);
  tickParts(dt);
  tickClouds(dt);
  tickDebris(dt);
  tickTracers(dt);
  tickStains();
  fxFilter();
  hud(dt);
  followSun(camera.position.x, camera.position.z);
  renderer.shadowMap.needsUpdate = (frameN = (frameN + 1) % 2) === 0; // tiene sa prepočítajú každú druhú snímku
  renderer.clear();
  renderer.render(scene, camera);
  if (vm.visible) { renderer.clearDepth(); renderer.render(vmScene, vmCam); }
}

// ---------- menu ----------
renderRank();
// režim sa vyberá dlaždicou; pod ním sú len mapy a voľby, ktoré k režimu patria (sídlisko so zombíkmi len pre hordu)
function renderMenu() {
  const maps = Object.keys(MAPS).filter((k) => !MAPS[k].hidden && (cfg.mode === 'zombie' || !MAPS[k].zombie)).sort((a, b) => (cfg.mode === 'zombie' ? !!MAPS[b].zombie - !!MAPS[a].zombie : 0));
  if (!maps.includes(cfg.map)) { cfg.map = maps[0]; saveCfg(); }
  for (const b of document.querySelectorAll('#modes .mode')) b.classList.toggle('sel', b.dataset.mode === cfg.mode);
  $('mapChips').innerHTML = maps.map((k) => `<button class="chip${k === cfg.map ? ' sel' : ''}${MAPS[k].extra ? ' extra' : ''}" data-map="${k}" aria-pressed="${k === cfg.map}" title="${esc(MAPS[k].name)}">${esc(MAPS[k].short || MAPS[k].name)}</button>`).join('');
  for (const el of document.querySelectorAll('.fields [data-modes]')) el.classList.toggle('hidden', !el.dataset.modes.split(' ').includes(cfg.mode));
  $('botsL').textContent = cfg.mode === 'zombie' ? 'Spojenci' : 'Boti'; // v horde sú boti na tvojej strane
  refreshCfgInputs();
}
function pickMenu(mode, map) { // nový režim alebo mapa; náhľad mapy v pozadí sa načíta len pri zmene
  const was = cfg.map;
  if (mode) { cfg.mode = mode; if (mode === 'zombie') cfg.map = Object.keys(MAPS).find((k) => MAPS[k].zombie) || cfg.map; }
  if (map) cfg.map = map;
  saveCfg(); renderMenu();
  if (cfg.map !== was) loadMap(cfg.map).then(() => applyWeather(cfg.weather));
}
$('modes').onclick = (e) => { const b = e.target.closest('.mode'); if (b) pickMenu(b.dataset.mode); }; // príbeh otvára vlastnú obrazovku (bStory)
$('mapChips').onclick = (e) => { const c = e.target.closest('.chip'); if (c) pickMenu(null, c.dataset.map); };
$('bSet').onclick = () => show('settings');
$('bSetBack').onclick = () => show('menu');
renderMenu();
document.addEventListener('click', (e) => { const b = e.target.closest?.('.wbtn'); if (b) pickWeapon(b.dataset.w);
  const nb = e.target.closest?.('.nbtn'); if (nb && NADE[nb.dataset.n]) { cfg.nade = nb.dataset.n; saveCfg(); if (me) me.gk = cfg.nade; for (const x of document.querySelectorAll('.nbtn')) x.classList.toggle('sel', x.dataset.n === cfg.nade); toast('💣 ' + NADE[cfg.nade].n + ' · ' + NADE[cfg.nade].info); }
  const lb = e.target.closest?.('.lbtn[data-l]'); if (lb && LNCH[lb.dataset.l]) { cfg.launcher = lb.dataset.l; saveCfg(); if (me) { me.lk = cfg.launcher; } for (const x of document.querySelectorAll('.lbtn[data-l]')) x.classList.toggle('sel', x.dataset.l === cfg.launcher); toast('🚀 ' + LNCH[cfg.launcher].n + ' · ' + LNCH[cfg.launcher].info); } const i = e.target.closest?.('.ibtn'); if (i) { if (i.dataset.p) takePerk(i.dataset.p); else if (i.dataset.s) buy(i.dataset.s); else useItem(i.dataset.i); } if (e.target.id === 'bagX') toggleBag(false); });
document.addEventListener('change', (e) => {
  const el = e.target, k = el.dataset?.cfg;
  if (!k) return;
  cfg[k] = el.type === 'checkbox' ? el.checked : 'num' in el.dataset ? +el.value : el.value;
  saveCfg();
  refreshCfgInputs();
  if (k === 'map' && state === 'menu') loadMap(cfg.map); // náhľad mapy v pozadí menu
  if (k === 'allGuns') renderRank();
  if (k === 'q') applyQ();
  if (k === 'btn') applyBtn();
  if (k === 'music') music?.volume(cfg.music);
  if (k === 'voice' && !cfg.voice) window.speechSynthesis?.cancel();
  if (k === 'weather' && state === 'menu') applyWeather(cfg.weather);
});
document.body.classList.toggle('touch', TOUCH);
pickWeapon(cfg.weapon);
refreshCfgInputs();
$('name').value = cfg.name;
$('helpText').innerHTML = TOUCH
  ? 'Ľavý palec = chôdza (ďaleko dopredu = šprint), pravý = mierenie. PAĽ sa dá aj ťahať. Pri vozidle sa ukáže NASTÚPIŤ. Vo vrtuľníku HORE/DOLE, v aute BRZDA. 📍 označí miesto švagrovi. Séria 3 = UAV, séria 5 = nálet.'
  : 'WASD pohyb, Shift šprint, myš mierenie, ľavé tlačidlo strieľať, pravé mieriť, Medzerník skok, R nabiť, F nastúpiť/vystúpiť, X rakety, vo vrtuľníku Medzerník/C hore/dole, Q = UAV, E = nálet.';
const urlCode = new URLSearchParams(location.search).get('r');
if (urlCode && /^\d{4}$/.test(urlCode)) { $('code').value = urlCode; $('bJoin').classList.add('hot'); $('bSolo').classList.remove('hot'); }
loadMap(cfg.map).then(() => applyWeather(cfg.weather));
requestAnimationFrame(frame);

// obrazovka nezhasne počas hry (len cez https alebo localhost; inde wakeLock neexistuje)
function keepAwake() { navigator.wakeLock?.request('screen').catch(() => {}); }
document.addEventListener('visibilitychange', () => { if (!document.hidden && state !== 'menu') keepAwake(); });
function prep() {
  audioInit();
  keepAwake();
  try { if (cfg.voice) window.speechSynthesis?.speak(new SpeechSynthesisUtterance('')); } catch {} // iPhone pustí hlas len po dotyku: odomkne ho prázdna veta
  cfg.name = $('name').value.trim().slice(0, 12);
  saveCfg();
  if (TOUCH) {
    try { const de = document.documentElement; (de.requestFullscreen || de.webkitRequestFullscreen)?.call(de)?.then?.(() => screen.orientation?.lock?.('landscape')).catch(() => {}); } catch {} // iPhone fullscreen nemá: hra beží v okne
  }
}
$('bSolo').onclick = () => { prep(); role = 'solo'; startMatch(); };
// povinné meno pri každom spustení (predvyplnené z minula)
$('nameIn').value = cfg.name || '';
const nameOk = () => { const n = $('nameIn').value.trim().slice(0, 12); if (!n) { $('nameErr').textContent = 'Napíš svoje meno.'; $('nameErr').style.color = '#d6342a'; $('nameIn').focus(); return; } cfg.name = n; $('name').value = n; saveCfg(); show('menu'); };
$('bName').onclick = nameOk;
$('nameIn').addEventListener('keydown', (e) => { if (e.key === 'Enter') nameOk(); });
show('nameS');
const closeTut = () => { if ($('tut').classList.contains('hidden')) return; $('tut').classList.add('hidden'); paused = false; resumeT = performance.now(); lockMouse(); };
$('tutX').onclick = closeTut;
$('tut').addEventListener('pointerdown', (e) => { if (e.target === $('tut')) closeTut(); }); // ťuk mimo panela návod zavrie
addEventListener('keydown', (e) => { if (e.code === 'Escape' || e.code === 'Enter') closeTut(); });
setInterval(() => { if (role !== 'solo' && !$('tut').classList.contains('hidden') && performance.now() - tutAt > 12000) closeTut(); }, 1000); // vo dvojici hra beží ďalej, návod sa zavrie sám
$('tutT').innerHTML = (TOUCH
  ? ['👈 Ľavý palec: chôdza, ďaleko dopredu = šprint', '👉 Pravý palec: mierenie, PAĽ strieľa (dá sa pri tom ťahať)', 'MIER priblíži, ČUP spresní streľbu; zo šprintu a vo vzduchu sa strieľa zle', '1–5: puška, revolver, nôž, granát, raketomet', '🎒 batoh a obchod · 📍 označí miesto švagrovi', 'Pri vozidle sa ukáže NASTÚPIŤ, v aute BRZDA = ručná brzda']
  : ['WASD chôdza, Shift šprint, myš mierenie, pravé tlačidlo priblíži', 'C čupnúť (presnejšia streľba), Medzerník skok, R nabiť', '1–5: puška, revolver, nôž, granát, raketomet', 'B batoh a obchod · G označí miesto švagrovi', 'F nastúpiť do vozidla alebo opraviť barikádu (25 💰), v aute Medzerník = ručná brzda']
).concat('Debny, ploty a stromy sa dajú rozstrieľať, múriky zničí výbuch').map((s) => `<li>${s}</li>`).join('');
{ // filmové zrno: dlaždica náhodného šumu, CSS ju trasie
  const c = document.createElement('canvas'), g = c.getContext('2d'), d = g.createImageData(128, 128);
  c.width = c.height = 128;
  for (let i = 0; i < d.data.length; i += 4) { d.data[i] = d.data[i + 1] = d.data[i + 2] = Math.random() * 255; d.data[i + 3] = 255; }
  g.putImageData(d, 0, 0);
  $('grain').style.backgroundImage = `url(${c.toDataURL()})`;
}
const applyBtn = () => document.documentElement.style.setProperty('--bs', clamp(+cfg.btn || 1, 0.7, 1.5));
applyBtn();
// rozloženie tlačidiel na mobile: v pauze „Presunúť tlačidlá“, tlačidlo sa ťahá prstom; stred sa uloží ako podiel šírky a výšky obrazovky (cfg.pos)
let layoutOn = false, drag = null, layMenu = false; // layMenu = editor otvorený z NASTAVENÍ v menu (mimo hry)
const LAYN = { bFire: 'Paľ', bAds: 'Mier', bJump: 'Skok', bCrouch: 'Čup', bRel: 'Nabi', bPause: 'Pauza' };
let laySel = null;
function applyPos() {
  for (const el of document.querySelectorAll('#touch .tb')) {
    const p = cfg.pos?.[el.id];
    el.style.setProperty('--es', clamp(+cfg.bsz?.[el.id] || 1, 0.5, 2)); // vlastná veľkosť prvku 50–200 %
    el.classList.toggle('gone', !!cfg.bhid?.[el.id]); el.classList.toggle('laysel', el === laySel);
    el.classList.toggle('moved', !!p);
    el.style.left = p ? p[0] * 100 + '%' : ''; el.style.top = p ? p[1] * 100 + '%' : '';
  }
}
function layUi() { // lišta editora: vybraný prvok (veľkosť, odstrániť) a zoznam odstránených, ktoré sa dajú pridať späť
  $('laySel').textContent = laySel ? LAYN[laySel.id] || laySel.id : 'Ťukni na prvok';
  $('laySize').disabled = $('bLayDel').disabled = !laySel; if (laySel) $('laySize').value = +cfg.bsz?.[laySel.id] || 1;
  $('bLayDel').classList.toggle('hidden', laySel?.id === 'bPause'); // pauzu odstrániť nejde, nedalo by sa vrátiť do menu
  const gone = Object.keys(cfg.bhid || {}).filter((id) => cfg.bhid[id] && LAYN[id]);
  $('layAdd').innerHTML = gone.length ? 'Pridať: ' + gone.map((id) => `<button data-add="${id}">+ ${LAYN[id]}</button>`).join('') : '';
}
function layoutOff() { // ULOŽIŤ, pauza (aj po prepnutí aplikácie) alebo koniec hry
  if (!layoutOn) return;
  layoutOn = false; drag = null; laySel = null; applyPos();
  document.body.classList.remove('layout'); $('layout').classList.add('hidden');
  saveCfg();
  if (layMenu) { layMenu = false; $('touch').classList.add('hidden'); show('settings'); }
}
document.addEventListener('pointerdown', (ev) => { // v režime rozloženia dotyk nejde do hry
  if (!layoutOn) return;
  if (state !== 'play' && !layMenu) { layoutOff(); return; } // hra medzitým skončila
  if (ev.target.closest?.('#layout')) return; // lišta editora
  ev.stopImmediatePropagation();
  const el = ev.target.closest?.('#touch .tb');
  if (el) { drag = { el, id: ev.pointerId }; laySel = el; applyPos(); layUi(); }
}, true);
document.addEventListener('pointermove', (ev) => {
  if (!drag || ev.pointerId !== drag.id) return;
  (cfg.pos ||= {})[drag.el.id] = [+clamp(ev.clientX / innerWidth, 0.07, 0.93).toFixed(3), +clamp(ev.clientY / innerHeight, 0.08, 0.92).toFixed(3)]; // ostane na obrazovke a mimo výrezu displeja
  applyPos();
}, true);
for (const t of ['pointerup', 'pointercancel']) document.addEventListener(t, (ev) => { if (drag?.id === ev.pointerId) drag = null; }, true);
$('bLayout').onclick = () => { layoutOn = true; drag = null; laySel = null; document.body.classList.add('layout'); $('layout').classList.remove('hidden'); show(null); layUi(); };
$('bLayoutM').onclick = () => { layMenu = true; $('touch').classList.remove('hidden'); $('bLayout').onclick(); }; // z menu: ukáže dotykové tlačidlá nad menu, ULOŽIŤ vráti do nastavení
$('laySize').oninput = () => { if (laySel) { (cfg.bsz ||= {})[laySel.id] = +$('laySize').value; applyPos(); } };
$('bLayDel').onclick = () => { if (laySel && laySel.id !== 'bPause') { (cfg.bhid ||= {})[laySel.id] = true; laySel = null; applyPos(); layUi(); } };
$('layAdd').onclick = (e) => { const id = e.target.dataset?.add; if (id) { delete cfg.bhid[id]; applyPos(); layUi(); } };
$('bLayOk').onclick = showPause; // pauza vypne rozloženie a uloží ho
$('bLayReset').onclick = () => { delete cfg.pos; delete cfg.bsz; delete cfg.bhid; laySel = null; applyPos(); layUi(); };
applyPos();
$('bHost').onclick = () => { prep(); hostGame(); };
// príbeh a denná výzva boli z hry odstránené (kód misií ostáva neaktívny v pribeh.js)
$('bJoin').onclick = () => {
  const c = $('code').value.trim();
  if (!/^\d{4}$/.test(c)) return toast('Zadaj 4-miestny kód od švagra');
  prep();
  joinGame(c);
};
$('bStart').onclick = () => { if (role === 'host') startMatch(); };
$('bBack').onclick = leave;
$('bShare').onclick = async () => {
  if (!roomCode) return;
  const url = location.origin + location.pathname + '?r=' + roomCode, text = `Poď si zahrať Call of Švagor! Kód: ${roomCode}`;
  try {
    if (navigator.share) await navigator.share({ title: 'Call of Švagor', text, url });
    else { await navigator.clipboard.writeText(`${text} ${url}`); toast('Odkaz skopírovaný'); }
  } catch {}
};
$('bResume').onclick = () => { paused = false; show(null); resumeT = performance.now(); lockMouse(); };
$('bQuit').onclick = leave;
// taktická mapa: výber predmetu, ťuk na cieľ, odpálenie
$('tmapX').onclick = closeTmap;
$('tmapGo').onclick = () => { if (tnav) { wp = null; drawTmap(); } else useSpec(); };
$('mini').addEventListener('pointerdown', (e) => { e.stopPropagation(); openNav(); });
$('tmapI').onclick = (e) => { const b = e.target.closest('button'); if (b && specs[b.dataset.k] > 0) { tsel = b.dataset.k; tgt = null; drawTmap(); } };
$('tmapC').onpointerdown = (e) => { const r = $('tmapC').getBoundingClientRect(), H = MAP.half; const q = [clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1, 1) * H, clamp(((e.clientY - r.top) / r.height) * 2 - 1, -1, 1) * H]; if (tnav) wp = q; else tgt = q; drawTmap(); };
$('bSpec').addEventListener('click', (e) => { if (e.pointerType === 'mouse') openTmap(); }); // dotyk ide cez data-b
$('bAgain').onclick = () => { // v príbehu: po výhre ďalšia misia, inak tá istá znova
  if (role === 'guest') return;
  startMatch();
};
$('bEndMenu').onclick = leave;

window.gameReady = true;
// na ladenie z konzoly prehliadača
window.__game = {
  scene, camera, renderer, buy, barrs, mines, pickups, pw, fx, applyWeather, Z, ZK, match, raise, get music() { return music; }, get xp() { return xp; }, get shop() { return { cash, armor, dmgMul }; }, set cash(v) { cash = v; },
  bench(n = 60) { // priemerné ms na snímku podľa časti + počet vykreslení
    const t = {}, tm = (k, f) => { const a = performance.now(); f(); t[k] = (t[k] || 0) + performance.now() - a; };
    for (let i = 0; i < n; i++) {
      now += 1 / 60;
      tm('update', () => update(1 / 60));
      tm('anim', () => { animEnts(1 / 60); animVehicles(1 / 60); updateCamera(1 / 60); tickParts(1 / 60); tickDebris(1 / 60); tickTracers(1 / 60); tickStains(); tickPaths(); });
      tm('hud', () => hud(1 / 60));
      tm('render', () => { followSun(camera.position.x, camera.position.z); renderer.shadowMap.needsUpdate = i % 2 === 0; renderer.clear(); renderer.render(scene, camera); renderer.getContext().finish(); });
    }
    for (const k in t) t[k] = +(t[k] / n).toFixed(2);
    return { ms: t, calls: renderer.info.render.calls, tris: renderer.info.render.triangles, q: qLevel };
  },
  get npcs() { return npcs; }, get boom() { return boom; }, get hasKey() { return hasKey; }, get now() { return now; }, talkNpc, ents, vehicles, input, projs, bullets, get bag() { return bag; }, useItem, get me() { return me; }, get state() { return state; }, get role() { return role; }, get conn() { return conn; }, get timeLeft() { return timeLeft; },
  sim(sec) { for (let i = 0; i < sec * 30; i++) { now += 1 / 30; update(1 / 30); animEnts(1 / 30); animVehicles(1 / 30); updateCamera(1 / 30); } }, // rýchla simulácia na testy
  get code() { return roomCode; }, get grid() { return GRID; }, get zPaths() { return zPaths; }, get specs() { return specs; }, pollPad, updateMateMarker, dropCrate, openTmap, hitEnt, useStreak, useVehicle, get streaks() { return streakReady; }, get map() { return MAP; }, get aim() { return aimPt; }, hitVeh, get samples() { return SAMPLES; }, sfx,
};
