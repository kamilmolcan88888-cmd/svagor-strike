// Čistá herná logika bez Three.js: mapy, kolízie, lúče, navigácia botov. Testy: node test.mjs
export const R = 0.35, H = 1.75, STEP = 0.6;
export const VEH_R = { car: 1.3, tank: 2.1, heli: 2.0, jet: 2.4, mg: 0.8, plane: 2.3, bomber: 3.6 };

const B = (x0, y0, z0, x1, y1, z1, k, c) => ({ min: [Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1)], max: [Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1)], k, c });
// druhá polovica mapy = prvá otočená o 180° (férové pre obe strany)
const rot = (b) => ({ ...b, min: [-b.max[0], b.min[1], -b.max[2]], max: [-b.min[0], b.max[1], -b.min[2]] });
const rotV = (v) => ({ ...v, x: -v.x, z: -v.z, yaw: v.yaw + Math.PI });

// deterministická náhoda: hostiteľ aj hosť si postavia presne rovnakú mapu
function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const CONT = [0xb5452f, 0x2f6fb5, 0x3f8f4f, 0xc79a2a, 0x7a4fa0];
const HOUSE = [0xe8dcc4, 0xd9b99b, 0xc7d3dd, 0xe6c27a, 0xbfc9b0, 0xd4a59a, 0xf0ece4];

function arena(half, floor, wallH, floorPad = 0) {
  const f = half + floorPad;
  return [
    B(-f, -1, -f, f, 0, f, floor),
    B(-half - 1, 0, -half - 1, half + 1, wallH, -half, 'outer'), B(-half - 1, 0, half, half + 1, wallH, half + 1, 'outer'),
    B(-half - 1, 0, -half, -half, wallH, half, 'outer'), B(half, 0, -half, half + 1, wallH, half, 'outer'),
  ];
}

// gyroskop mobilu: rýchlosť otáčania okolo osí telefónu (°/s) a natočenie obrazovky (0/90/180/270) → [doľava, hore] v rad/s
export function gyroRate(alpha, beta, angle) {
  const a = (angle * Math.PI) / 180, k = Math.PI / 180, dz = (v) => (Math.abs(v) < 1.5 ? 0 : v * k); // pod 1,5 °/s je to chvenie ruky, nie mierenie
  return [dz(beta * Math.cos(a) + alpha * Math.sin(a)), dz(alpha * Math.cos(a) - beta * Math.sin(a))];
}
export function blockedAt(boxes, x, z, r) {
  return near(boxes, x - r, z - r, x + r, z + r).some((b) => b.max[1] > 0.3 && b.min[1] < 2.5 && x + r > b.min[0] && x - r < b.max[0] && z + r > b.min[2] && z - r < b.max[2]);
}
function freeSpots(boxes, half, n, rand, avoid) {
  const out = [];
  for (let i = 0; out.length < n && i < 20000; i++) {
    const x = Math.round((rand() * 2 - 1) * (half - 5)), z = Math.round((rand() * 2 - 1) * (half - 5));
    if (blockedAt(boxes, x, z, 1.5)) continue;
    if (out.some(([a, c]) => Math.hypot(a - x, c - z) < 10) || avoid.some((v) => Math.hypot(v.x - x, v.z - z) < 8)) continue;
    out.push([x, z]);
  }
  return out;
}

// ---------- mapy ----------
export const MAPS = {
  // hidden = mapa ostáva v kóde (testy logiky), ale v menu sa neponúka
  sklad: { hidden: true, name: 'Sklad', info: 'malá · len pechota', half: 35, sky: 0xa9c9e2, fog: [45, 130] },
  mesto: { hidden: true, name: 'Mestečko', info: 'veľká · autá, tanky, vrtuľníky', half: 80, sky: 0xb8d4ea, fog: [70, 280] },
  pristav: { hidden: true, name: 'Prístav', info: 'veľká · kontajnery, žeriavy, vrtuľníky', half: 90, sky: 0x9fb8cc, fog: [60, 260] },
  zakladna: { hidden: true, name: 'Púštna základňa', info: 'obrovská · tanky, vrtuľníky, stíhačky', half: 120, sky: 0xe6d3ad, fog: [100, 450] },
  karibik: { name: 'Karibik – Ostrovy', short: 'Karibik', info: 'najväčšia · 2 letiská, stíhačky, lietadlá, bombardéry, vrtuľníky', half: 420, sky: 0x8ecae6, fog: [160, 720] },
  // epizóda Sabinov: reálne mapy z OpenStreetMap (data/*.json, tools/osm_to_map.py)
  sabinov: { name: 'Sabinov – Námestie', short: 'Sabinov', info: 'skutočné centrum Sabinova', sky: 0xbcd3e6, fog: [90, 360], osm: true, ep: 'Sabinov' },
  komenskeho: { name: 'Lipany – Zombie', short: 'Lipany', info: 'celé mesto Lipany · spolu proti horde', sky: 0x9aa6ae, fog: [45, 240], osm: true, ep: 'Sabinov', zombie: true },
  kuzmice: { name: 'Kuzmice – Karlov', short: 'Kuzmice', info: 'ulica Karlov · po úvodnej scéne sa ženy pri kontajneroch premenia na zombie', turn: 20, extra: true, sky: 0x9aa6ae, fog: [45, 240], osm: true, zombie: true, village: true },
};

function sklad() {
  const c = [
    ...arena(35, 'floor', 5),
    // stredná veža: plošina na pilieroch, schody z východu a západu, zábradlie s medzerou pri schodoch
    B(-5, 2.5, -5, 5, 3, 5, 'platform'),
    B(-5, 3, 4.7, 5, 4, 5, 'low'), B(-5, 3, -5, 5, 4, -4.7, 'low'),
    B(4.7, 3, -5, 5, 4, -1.5, 'low'), B(4.7, 3, 1.5, 5, 4, 5, 'low'),
    B(-5, 3, -5, -4.7, 4, -1.5, 'low'), B(-5, 3, 1.5, -4.7, 4, 5, 'low'),
  ];
  for (const [px, pz] of [[-4.6, -4.6], [4, -4.6], [-4.6, 4], [4, 4]]) c.push(B(px, 0, pz, px + 0.6, 2.5, pz + 0.6, 'pillar'));
  for (let k = 1; k <= 5; k++) {
    const top = 3 - 0.5 * k;
    c.push(B(5 + (k - 1) * 0.8, 0, -1.5, 5 + k * 0.8, top, 1.5, 'stairs'));
    c.push(B(-5 - k * 0.8, 0, -1.5, -5 - (k - 1) * 0.8, top, 1.5, 'stairs'));
  }
  const wh = 3.2, t = 0.4;
  const half = [
    B(17, 0, 24 - t, 27, wh, 24, 'wall'), B(27 - t, 0, 16, 27, wh, 24, 'wall'),
    B(17, 0, 16, 21, wh, 16 + t, 'wall'), B(23, 0, 16, 27, wh, 16 + t, 'wall'),
    B(17, 0, 16, 17 + t, wh, 19, 'wall'), B(17, 0, 21, 17 + t, wh, 24, 'wall'),
    B(16.8, wh, 15.8, 27.2, wh + 0.3, 24.2, 'roof'),
    B(24.5, 0, 21.5, 25.7, 1.2, 22.7, 'crate'), B(19, 0, 22.2, 20.2, 1.2, 23.4, 'crate'),
    B(-22, 0, 10, -16, 2.6, 12.4, 'container', CONT[0]), B(-22, 2.6, 10, -16, 5.2, 12.4, 'container', CONT[1]),
    B(8, 0, 20, 10.4, 2.6, 26, 'container', CONT[2]), B(26, 0, 4, 32, 2.6, 6.4, 'container', CONT[3]),
    B(-30, 0, 22, -24, 2.6, 24.4, 'container', CONT[4]),
    B(12, 0, 11, 13.2, 1.2, 12.2, 'crate'), B(13.2, 0, 11, 14.4, 1.2, 12.2, 'crate'), B(12.6, 1.2, 11, 13.8, 2.4, 12.2, 'crate'),
    B(-10, 0, 24, -8.8, 1.2, 25.2, 'crate'), B(-30, 0, 8, -28.8, 1.2, 9.2, 'crate'), B(-28.8, 0, 8, -27.6, 1.2, 9.2, 'crate'),
    B(-6, 0, 12, -2, 1.1, 12.4, 'low'), B(2, 0, 15, 6, 1.1, 15.4, 'low'),
    B(-30, 0, 3, -24, 1.1, 3.4, 'low'), B(14, 0, 2, 14.4, 1.1, 7, 'low'), B(-14, 0, 30, -13.6, 1.1, 34, 'low'),
  ];
  return { boxes: [...c, ...half, ...half.map(rot)], spawns: [[30, 30], [-30, -30], [30, -30], [-30, 30], [0, 31], [0, -31], [31, 0], [-31, 0]], vehicles: [] };
}

function mesto() {
  const r = rng(11), half = 80, b = arena(half, 'asphalt', 7);
  const C = [-51, -17, 17, 51];
  for (const cx of C) for (const cz of C) {
    b.push(B(cx - 12, 0, cz - 12, cx + 12, 0.15, cz + 12, 'sidewalk'));
    if (cx === 17 && cz === -17) { // park so živým plotom a stromami, v strede pristáva vrtuľník
      for (const [x0, z0, x1, z1] of [[-11, -11, -2, -10.4], [2, -11, 11, -10.4], [-11, 10.4, -2, 11], [2, 10.4, 11, 11], [-11, -11, -10.4, -2], [-11, 2, -10.4, 11], [10.4, -11, 11, -2], [10.4, 2, 11, 11]]) {
        b.push(B(cx + x0, 0, cz + z0, cx + x1, 1.1, cz + z1, 'hedge'));
      }
      for (const [tx, tz] of [[-7, -7], [7, -7], [-7, 7], [7, 7], [-7, 0], [7, 0]]) {
        b.push(B(cx + tx - 0.3, 0, cz + tz - 0.3, cx + tx + 0.3, 3, cz + tz + 0.3, 'trunk'), B(cx + tx - 1.8, 3, cz + tz - 1.8, cx + tx + 1.8, 6, cz + tz + 1.8, 'leaves'));
      }
      continue;
    }
    if (cx === -17 && cz === 17) { // kostol s vežou
      b.push(B(cx - 5, 0, cz - 3, cx + 5, 9, cz + 10, 'building', 0xf0ece4), B(cx - 3, 0, cz - 9, cx + 3, 24, cz - 3, 'building', 0xe8dcc4));
      continue;
    }
    for (const [x0, x1] of [[cx - 11, cx - 1.5], [cx + 1.5, cx + 11]]) for (const [z0, z1] of [[cz - 11, cz - 1.5], [cz + 1.5, cz + 11]]) {
      if (r() < 0.12) continue; // prázdna parcela
      b.push(B(x0, 0, z0, x1, 6 + Math.floor(r() * 4) * 3, z1, 'building', HOUSE[Math.floor(r() * HOUSE.length)]));
    }
  }
  b.push(B(-2.5, 0, -2.5, 2.5, 0.9, 2.5, 'low'), B(-0.6, 0, -0.6, 0.6, 2.4, 0.6, 'pillar')); // fontána
  const roads = [-34, 0, 34, -71.5, 71.5];
  for (let i = 0; i < 22; i++) { // zátarasy na krajoch ciest
    const c = roads[Math.floor(r() * roads.length)], t = Math.round((r() * 2 - 1) * 70), along = r() < 0.5, off = (r() < 0.5 ? -1 : 1) * 3.5;
    if (roads.some((q) => Math.abs(t - q) < 8)) continue;
    const [x, z] = along ? [c + off, t] : [t, c + off];
    b.push(along ? B(x - 0.3, 0, z - 1.5, x + 0.3, 1.1, z + 1.5, 'low') : B(x - 1.5, 0, z - 0.3, x + 1.5, 1.1, z + 0.3, 'low'));
  }
  const P = Math.PI;
  const vehicles = [
    { type: 'car', x: -34, z: -55, yaw: 0 }, { type: 'car', x: 34, z: 55, yaw: P }, { type: 'car', x: 0, z: -60, yaw: 0 },
    { type: 'car', x: 0, z: 60, yaw: P }, { type: 'car', x: -60, z: 0, yaw: -P / 2 }, { type: 'car', x: 60, z: 0, yaw: P / 2 },
    { type: 'tank', x: -71.5, z: -60, yaw: 0 }, { type: 'tank', x: 71.5, z: 60, yaw: P },
    { type: 'heli', x: 17, z: -17, yaw: 0 }, { type: 'heli', x: -71.5, z: 71.5, yaw: P },
  ];
  return { boxes: b, spawns: freeSpots(b, half, 24, r, vehicles), vehicles };
}

function pristav() {
  const r = rng(23), half = 90, b = arena(half, 'floor', 6);
  const P = Math.PI;
  const vehicles = [
    { type: 'car', x: 0, z: -30, yaw: 0 }, { type: 'car', x: 0, z: 30, yaw: P }, { type: 'car', x: -50, z: 0, yaw: -P / 2 }, { type: 'car', x: 50, z: 0, yaw: P / 2 },
    { type: 'tank', x: -80, z: -78, yaw: P }, { type: 'tank', x: 80, z: 78, yaw: 0 },
    { type: 'heli', x: 0, z: 0, yaw: 0 }, { type: 'heli', x: -80, z: 70, yaw: P },
  ];
  for (let z = -58; z <= 54; z += 9) { // rady kontajnerov, medzi nimi uličky
    if (Math.abs(z) < 8) continue;
    for (let x = -72; x < 70;) {
      const len = r() < 0.5 ? 6 : 12;
      if (Math.abs(x + len / 2) < 9 || r() < 0.2) { x += len + 4; continue; } // hlavná ulica a voľné miesta
      const stack = 1 + Math.floor(r() * 3);
      for (let s = 0; s < stack; s++) b.push(B(x, s * 2.6, z, x + len, (s + 1) * 2.6, z + 2.4, 'container', CONT[Math.floor(r() * CONT.length)]));
      x += len + (r() < 0.5 ? 1 : 4);
    }
  }
  for (const cx of [-45, 0, 45]) { // žeriavy na nábreží
    for (const [lx, lz] of [[-7, 63], [6, 63], [-7, 78], [6, 78]]) b.push(B(cx + lx, 0, lz, cx + lx + 1, 28, lz + 1, 'crane'));
    b.push(B(cx - 7.5, 28, 62, cx + 7.5, 30.5, 80, 'crane'));
  }
  b.push(B(-62, 0, -84, -26, 11, -70, 'building', 0x9aa3ab), B(26, 0, -84, 62, 11, -70, 'building', 0xa89a8a));
  for (let i = 0; i < 14; i++) {
    const x = Math.round((r() * 2 - 1) * 80), z = 66 + Math.round(r() * 10);
    if (!blockedAt(b, x, z, 1) && !vehicles.some((v) => Math.hypot(v.x - x, v.z - z) < 5)) b.push(B(x, 0, z, x + 1.2, 1.2, z + 1.2, 'crate'));
  }
  return { boxes: b, spawns: freeSpots(b, half, 24, r, vehicles), vehicles };
}

function zakladna() {
  const r = rng(37), half = 120, b = arena(half, 'sand', 4, 110);
  for (let i = 0; i < 46; i++) { // skaly v strede
    const x = Math.round((r() * 2 - 1) * 105), z = Math.round((r() * 2 - 1) * 70), w = 3 + r() * 8, d = 3 + r() * 8, h = 1.5 + r() * 6;
    if (Math.hypot(x, z) < 8) continue;
    b.push(B(x - w / 2, 0, z - d / 2, x + w / 2, h, z + d / 2, 'rock'));
  }
  for (let i = 0; i < 18; i++) { // ruiny múrov
    const x = Math.round((r() * 2 - 1) * 100), z = Math.round((r() * 2 - 1) * 65), along = r() < 0.5, l = 3 + r() * 5;
    b.push(along ? B(x - 0.3, 0, z - l, x + 0.3, 1.2, z + l, 'low') : B(x - l, 0, z - 0.3, x + l, 1.2, z + 0.3, 'low'));
  }
  const P = Math.PI;
  const base = [ // základňa na juhu, sever je jej otočená kópia
    B(-80, 0, -110, 60, 0.04, -98, 'runway'),
    B(70, 0, -114, 92, 8, -113, 'hangar'), B(70, 0, -114, 71, 8, -96, 'hangar'), B(91, 0, -114, 92, 8, -96, 'hangar'), B(69.5, 8, -114.5, 92.5, 8.6, -95.5, 'roof'),
    B(-100, 0, -96, -93, 18, -89, 'building', 0xcfc6b4),
    B(-30, 0, -86, -21, 2.2, -81, 'concrete'), B(18, 0, -86, 27, 2.2, -81, 'concrete'),
    B(-8, 0, -78, 8, 1.2, -77.4, 'low'), B(40, 0, -70, 41, 1.2, -60, 'low'), B(-50, 0, -70, -49, 1.2, -60, 'low'),
  ];
  const bv = [
    { type: 'jet', x: -72, z: -104, yaw: -P / 2 }, { type: 'heli', x: 104, z: -80, yaw: P },
    { type: 'tank', x: -40, z: -92, yaw: P }, { type: 'tank', x: 0, z: -92, yaw: P },
    { type: 'car', x: 40, z: -90, yaw: P }, { type: 'car', x: 50, z: -90, yaw: P },
  ];
  const vehicles = [...bv, ...bv.map(rotV)];
  const boxes = [...b, ...base, ...base.map(rot)];
  return { boxes, spawns: freeSpots(boxes, half, 26, r, vehicles), vehicles };
}

// ---------- reálne mapy z OSM ----------
const polyArea = (p) => Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2;
const bbox = (p) => [Math.min(...p.map((a) => a[0])), Math.min(...p.map((a) => a[1])), Math.max(...p.map((a) => a[0])), Math.max(...p.map((a) => a[1]))];

// pôdorys budovy → zrážkové boxy: obdĺžnik = 1 box, iný tvar = pásy po 1,5 m (vykresľuje sa presný tvar, toto je len kolízia)
function bldBoxes(poly, h, k, out) {
  const [x0, z0, x1, z1] = bbox(poly);
  if (polyArea(poly) > 0.82 * (x1 - x0) * (z1 - z0)) { out.push({ ...B(x0, 0, z0, x1, h, z1, k), hide: 1 }); return; }
  const ax = x1 - x0 >= z1 - z0, lo = ax ? x0 : z0, hi = ax ? x1 : z1, S = 1.5;
  for (let s = lo; s < hi; s += S) {
    const c = Math.min(s + S / 2, hi - 0.01), e = Math.min(s + S, hi), cr = [];
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i], q = poly[(i + 1) % poly.length], a0 = ax ? p[0] : p[1], a1 = ax ? q[0] : q[1];
      if (a0 <= c !== a1 <= c) { const t = (c - a0) / (a1 - a0), b0 = ax ? p[1] : p[0], b1 = ax ? q[1] : q[0]; cr.push(b0 + t * (b1 - b0)); }
    }
    cr.sort((a, b) => a - b);
    for (let j = 0; j + 1 < cr.length; j += 2) out.push({ ...(ax ? B(s, 0, cr[j], e, h, cr[j + 1], k) : B(cr[j], 0, s, cr[j + 1], h, e, k)), hide: 1 });
  }
}

// malé domy na sídlisku sú úkryty: steny s dverami a oknami, strop, podlaha; vyššie poschodie je plné
const HC = [0xf0e2b6, 0xe9c9a0, 0xd9e2c4, 0xf2d7c9, 0xcfdbe6, 0xf3efe3, 0xe6b98a]; // rovnaké farby ako vykreslené domy (HOUSE_COL)
function isHome(g, baseId) {
  if (g.enter) return true; // už je to úkryt (houseBoxes mu zarovnal obrys, ten by pri ďalšom zostavení mapy mohol vypadnúť z limitov)
  if (g.kind !== 'other' || g.id === baseId || g.poly.length > 5) return false;
  const [x0, z0, x1, z1] = bbox(g.poly), w = x1 - x0, d = z1 - z0, a = polyArea(g.poly);
  return a >= 14 && a <= 200 && Math.min(w, d) >= 3.4 && Math.max(w, d) <= 30 && a >= 0.88 * w * d; // takmer obdĺžnik zarovnaný s osami
}
function houseBoxes(g, out, roadD) {
  const [x0, z0, x1, z1] = bbox(g.poly).map((v) => Math.round(v * 100) / 100), T = 0.25, H = g.h > 3.4 ? 3.2 : g.h, c = HC[Math.abs(g.id) % HC.length];
  // stena: [os pozdĺž steny (0 = x, 2 = z), od, do, vonkajšia strana, smer von]; protiľahlé steny sú 0/1 a 2/3
  const walls = [[0, x0, x1, z0, -1], [0, x0, x1, z1, 1], [2, z0 + T, z1 - T, x0, -1], [2, z0 + T, z1 - T, x1, 1]];
  // dvere stredom na bunke mriežky (x,5 m), aby nimi viedla cesta botov a zombíkov; pred nimi musí byť voľno
  const door = ([ax, a0, a1, f, s]) => {
    for (const k of [0, 1, -1, 2, -2]) {
      const m = Math.floor((a0 + a1) / 2) + 0.5 + k;
      if (m - 0.8 < a0 + 0.3 || m + 0.8 > a1 - 0.3) continue;
      const px = ax === 0 ? m : f + s * 0.9, pz = ax === 0 ? f + s * 0.9 : m;
      if (!blockedAt(out, px, pz, 0.45)) return { m, d: roadD(px, pz) };
    }
    return null;
  };
  const opts = walls.map(door), best = opts.reduce((bi, o, i) => (o && (bi < 0 || o.d < opts[bi].d) ? i : bi), -1);
  if (best < 0) return null;
  const doors = [best]; // dlhý dom má aj zadné dvere, nech nie je pasca
  if (walls[best][2] - walls[best][1] >= 10 && opts[best ^ 1]) doors.push(best ^ 1);
  const P = (ax, a0, a1, f, s, y0, y1) => (ax === 0 ? B(a0, y0, s < 0 ? f : f - T, a1, y1, s < 0 ? f + T : f, 'house', c) : B(s < 0 ? f : f - T, y0, a0, s < 0 ? f + T : f, y1, a1, 'house', c));
  walls.forEach(([ax, a0, a1, f, s], i) => {
    const holes = doors.includes(i) ? [[opts[i].m - 0.8, opts[i].m + 0.8, 2.2, 0]] : []; // [od, do, horný okraj, parapet]
    const n = Math.floor((a1 - a0) / 3);
    for (let k = 0; k < n; k++) {
      const m = a0 + ((k + 0.5) * (a1 - a0)) / n;
      if (m - 0.55 > a0 + 0.4 && m + 0.55 < a1 - 0.4 && holes.every((h) => m - 0.55 > h[1] + 0.4 || m + 0.55 < h[0] - 0.4)) holes.push([m - 0.55, m + 0.55, 2, 1]);
    }
    holes.sort((p, q) => p[0] - q[0]);
    let cur = a0;
    for (const [h0, h1, top, sill] of holes) {
      if (h0 > cur + 0.01) out.push(P(ax, cur, h0, f, s, 0, H));
      if (sill) out.push(P(ax, h0, h1, f, s, 0, sill));
      if (H > top) out.push(P(ax, h0, h1, f, s, top, H));
      cur = h1;
    }
    if (a1 > cur + 0.01) out.push(P(ax, cur, a1, f, s, 0, H));
  });
  out.push(B(x0, H - 0.2, z0, x1, H, z1, 'house', c), B(x0 + T, 0, z0 + T, x1 - T, 0.1, z1 - T, 'floor', 0xa98258));
  if (g.h > H + 0.1) out.push(B(x0, H, z0, x1, g.h, z1, 'houseup', c));
  Object.assign(g, { enter: true, poly: [[x0, z0], [x1, z0], [x1, z1], [x0, z1]] }); // vykreslí sa len strecha, steny sú tieto boxy
  return [x0, z0, x1, z1];
}

// horor na sídlisku: horiaci sud v každom rohu dvora základne a vyhorené autá na cestách (tu kolízie, vzhľad a oheň kreslí game.js)
function horrorProps(J, base, b, vehicles, segs) {
  const r = rng(13), out = [], P = J.pois || {}, [x0, z0, x1, z1] = bbox(base.poly), bc = [(x0 + x1) / 2, (z0 + z1) / 2];
  const pts = [...(P.playerSpawns || []), ...(P.spawns || [])];
  const free = (x, z, rr) => Math.abs(x) < J.half - 6 && Math.abs(z) < J.half - 6 && !blockedAt(b, x, z, rr)
    && !vehicles.some((v) => Math.hypot(v.x - x, v.z - z) < 6) && !pts.some(([a, c]) => Math.hypot(a - x, c - z) < 3);
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    for (let d = 3.5; d < 7; d += 0.5) {
      const x = sx < 0 ? x0 - d : x1 + d, z = sz < 0 ? z0 - d : z1 + d;
      if (!free(x, z, 0.8)) continue;
      b.push({ ...B(x - 0.3, 0, z - 0.3, x + 0.3, 1, z + 0.3, 'barrel'), hide: 1 });
      out.push({ t: 'barrel', x, z, yaw: 0, fire: true });
      break;
    }
  }
  const road = segs.filter((s) => s[2] >= 5);
  let n = 0;
  for (const far of [130, 300]) for (let i = 0; i < 500 && n < (far > 130 ? 3 : 6) && road.length; i++) { // dedina má pri základni málo ciest: druhé kolo hľadá vraky ďalej, kým nie sú aspoň tri
    const [p, q] = road[Math.floor(r() * road.length)], t = r(), x = Math.round((p[0] + (q[0] - p[0]) * t) * 100) / 100, z = Math.round((p[1] + (q[1] - p[1]) * t) * 100) / 100, d = Math.hypot(x - bc[0], z - bc[1]);
    if (d < 25 || d > far || out.some((o) => o.t === 'wreck' && Math.hypot(o.x - x, o.z - z) < 22) || !free(x, z, 2.6)) continue;
    const yaw = Math.atan2(-(q[0] - p[0]), -(q[1] - p[1])) + (r() - 0.5) * 0.8 + (r() < 0.3 ? Math.PI / 2 : 0); // pozdĺž cesty, občas zabočené naprieč
    const c = Math.abs(Math.cos(yaw)), s = Math.abs(Math.sin(yaw)), hx = c * 0.95 + s * 2.1, hz = s * 0.95 + c * 2.1;
    b.push({ ...B(x - hx, 0, z - hz, x + hx, 1.5, z + hz, 'wreck'), hide: 1 });
    out.push({ t: 'wreck', x, z, yaw, fire: n < 3 }); // prvé tri ešte horia, ostatné len dymia
    n++;
  }
  return out;
}

// zátarasy na prístupových cestách 50–80 m od základne: betónové zábrany naprieč cestou s medzerou na jedného (úzke miesto pre hordu, kryt pre hráčov),
// pri medzere horiaci sud; zábrany rozbije výbuch alebo obor
function roadblocks(J, base, b, vehicles, segs) {
  const r = rng(29), [x0, z0, x1, z1] = bbox(base.poly), bc = [(x0 + x1) / 2, (z0 + z1) / 2], out = [], spots = [];
  const pts = [...(J.pois?.playerSpawns || []), ...(J.pois?.spawns || [])];
  const ok = (x, z, rr) => Math.abs(x) < J.half - 6 && Math.abs(z) < J.half - 6 && !blockedAt(b, x, z, rr) && !vehicles.some((v) => Math.hypot(v.x - x, v.z - z) < 7) && !pts.some(([a, c]) => Math.hypot(a - x, c - z) < 4);
  for (const [p, q, w] of segs) { // miesta, kde cesta pretína prstenec okolo základne
    if (w < 5) continue;
    const dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz);
    if (l < 4 || Math.min(Math.abs(dx), Math.abs(dz)) / l > 0.34) continue; // len cesty zhruba pozdĺž osí (zábrany sú kvádre)
    for (let t = 0; t <= l; t += 2) {
      const x = p[0] + (dx * t) / l, z = p[1] + (dz * t) / l, d = Math.hypot(x - bc[0], z - bc[1]);
      if (d >= 50 && d <= 80) { spots.push([Math.round(x * 100) / 100, Math.round(z * 100) / 100, Math.abs(dx) > Math.abs(dz), w]); break; }
    }
  }
  for (let i = spots.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [spots[i], spots[j]] = [spots[j], spots[i]]; } // náhodne, ale u oboch hráčov rovnako
  for (const [x, z, along, w] of spots) {
    if (out.length >= 5 || out.some((o) => Math.hypot(o.x - x, o.z - z) < 30)) continue;
    const n = Math.max(3, Math.round(w / 2)), gap = Math.floor(r() * n), half = (n * 2) / 2, blocks = [];
    for (let k = 0; k < n; k++) { // zábrany 2 m dlhé, 0,6 m hrubé, 0,9 m vysoké; jedna chýba = medzera
      if (k === gap) continue;
      const o = -half + k * 2;
      blocks.push(along ? B(x - 0.3, 0, z + o, x + 0.3, 0.9, z + o + 1.9) : B(x + o, 0, z - 0.3, x + o + 1.9, 0.9, z + 0.3));
    }
    if (!blocks.every((q) => ok((q.min[0] + q.max[0]) / 2, (q.min[2] + q.max[2]) / 2, 0.9))) continue;
    for (const q of blocks) b.push({ ...q, k: 'low', c: 0xc9c3b4 });
    const go = -half + gap * 2 + 1, [bx, bz] = along ? [x - 1.2, z + go] : [x + go, z - 1.2]; // sud za zábranou pri medzere
    if (ok(bx, bz, 0.5)) { b.push({ ...B(bx - 0.3, 0, bz - 0.3, bx + 0.3, 1, bz + 0.3, 'barrel'), hide: 1 }); out.push({ t: 'barrel', x: bx, z: bz, yaw: 0, fire: true }); }
    else out.push({ t: 'block', x, z }); // len značka pre počet zátarasov
  }
  return out.filter((o) => o.t !== 'block');
}

// najsilnejšia základňa: schody na strechu, zábradlie, HESCO val s bránami, vrecia s pieskom, bunker-veža, guľomety, tank
function fortify(J, base, b, vehicles) {
  const [bx0, bz0, bx1, bz1] = bbox(base.poly), bh = base.h, ax = bx1 - bx0 >= bz1 - bz0;
  const [A0, A1, C0, C1] = ax ? [bx0, bx1, bz0, bz1] : [bz0, bz1, bx0, bx1];
  const P = (a0, y0, c0, a1, y1, c1, k) => (ax ? B(a0, y0, c0, a1, y1, c1, k) : B(c0, y0, a0, c1, y1, a1, k));
  const XZ = (a, c) => (ax ? [a, c] : [c, a]);
  const free = (a0, c0, a1, c1) => { const t = P(a0, 0, c0, a1, 3, c1); return !b.some((q) => q.max[1] > 0.3 && q.min[1] < 3 && overlap(t, q)); };
  const out = [];
  // schody pozdĺž dlhej steny (na tej strane, kde je miesto)
  const n = Math.ceil(bh / 0.5), dep = Math.max(0.45, Math.min(0.7, (A1 - A0 - 6) / (n + 3)));
  const side = free(A0 + 1, C1, A0 + 2 + (n + 3) * dep, C1 + 2.6) ? 1 : -1, c0 = side > 0 ? C1 : C0 - 2.4, c1 = side > 0 ? C1 + 2.4 : C0;
  for (let k = 0; k < n - 1; k++) out.push(P(A0 + 2 + k * dep, 0, c0, A0 + 2 + (k + 1) * dep, (k + 1) * 0.5, c1, 'stairs'));
  const L0 = A0 + 2 + (n - 1) * dep, L1 = L0 + 2.4;
  out.push(P(L0, 0, c0, L1, bh - 0.4, c1, 'stairs')); // plošina pri streche
  // zábradlie na streche s medzerou pri schodoch
  const y0 = bh, y1 = bh + 1;
  const far = side > 0 ? [C0, C0 + 0.3] : [C1 - 0.3, C1], st = side > 0 ? [C1 - 0.3, C1] : [C0, C0 + 0.3];
  out.push(P(A0, y0, far[0], A1, y1, far[1], 'low'), P(A0, y0, C0, A0 + 0.3, y1, C1, 'low'), P(A1 - 0.3, y0, C0, A1, y1, C1, 'low'));
  out.push(P(A0, y0, st[0], L0 - 0.2, y1, st[1], 'low'), P(L1 + 0.2, y0, st[0], A1, y1, st[1], 'low'));
  // HESCO val 9 m okolo bytovky, brány v strede každej strany, pred bránami vrecia s pieskom
  const g = 9, ra0 = A0 - g, ra1 = A1 + g, rc0 = C0 - g, rc1 = C1 + g, T = 1.1, Hh = 2.2;
  const wall = (a0, c0_, a1, c1_) => { if (free(a0, c0_, a1, c1_)) out.push(P(a0, 0, c0_, a1, Hh, c1_, 'hesco')); };
  const midA = (ra0 + ra1) / 2, midC = (rc0 + rc1) / 2;
  for (let a = ra0; a < ra1; a += 4) {
    const e = Math.min(a + 4, ra1);
    if (Math.abs((a + e) / 2 - midA) < 3) continue;
    wall(a, rc0, e, rc0 + T); wall(a, rc1 - T, e, rc1);
  }
  for (let c = rc0 + T; c < rc1 - T; c += 4) {
    const e = Math.min(c + 4, rc1 - T);
    if (Math.abs((c + e) / 2 - midC) < 3) continue;
    wall(ra0, c, ra0 + T, e); wall(ra1 - T, c, ra1, e);
  }
  const sb = (a0, c0_, a1, c1_) => { if (free(a0, c0_, a1, c1_)) out.push(P(a0, 0, c0_, a1, 1.1, c1_, 'sandbag')); };
  sb(midA - 2.5, rc0 - 4, midA + 2.5, rc0 - 3.2); sb(midA - 2.5, rc1 + 3.2, midA + 2.5, rc1 + 4);
  sb(ra0 - 4, midC - 2.5, ra0 - 3.2, midC + 2.5); sb(ra1 + 3.2, midC - 2.5, ra1 + 4, midC + 2.5);
  // bunker-veža v rohu valu so schodmi (vnútri valu)
  const ta = ra0 + T + 0.2, tc = side > 0 ? rc0 + T + 0.2 : rc1 - T - 3.2;
  if (free(ta, tc, ta + 3, tc + 3)) {
    out.push(P(ta, 0, tc, ta + 3, 4.2, tc + 3, 'concrete'));
    for (let k = 0; k < 8; k++) out.push(P(ta + 3 + k * 0.6, 0, tc, ta + 3 + (k + 1) * 0.6, 4.2 - (k + 1) * 0.5, tc + 1.4, 'stairs'));
    out.push(P(ta, 4.2, tc, ta + 3, 5.1, tc + 0.25, 'sandbag'), P(ta, 4.2, tc, ta + 0.25, 5.1, tc + 3, 'sandbag'));
    const [mx, mz] = XZ(ta + 1.5, tc + 1.5);
    out.push(B(mx - 0.8, 4.2, mz - 0.8, mx + 0.8, 4.8, mz + 0.8, 'concrete'));
    vehicles.push({ type: 'mg', x: mx, z: mz, y: 4.8, yaw: 0 });
  }
  // guľomet na streche a tank na dvore
  const [rx, rz] = XZ((A0 + A1) / 2, (C0 + C1) / 2);
  out.push(B(rx - 0.9, bh, rz - 0.9, rx + 0.9, bh + 0.8, rz + 0.9, 'concrete')); // podstavec, nech guľomet strieľa ponad zábradlie
  vehicles.push({ type: 'mg', x: rx, z: rz, y: bh + 0.8, yaw: 0 });
  const tcx = side > 0 ? C0 - 4.5 : C1 + 4.5;
  if (free((A0 + A1) / 2 - 3.5, tcx - 2.2, (A0 + A1) / 2 + 3.5, tcx + 2.2)) { const [tx, tz] = XZ((A0 + A1) / 2, tcx); vehicles.push({ type: 'tank', x: tx, z: tz, yaw: ax ? Math.PI / 2 : 0 }); }
  b.push(...out);
  return XZ(A0 + 0.5, side > 0 ? C1 + 4 : C0 - 4); // zásobovacia debna pri schodoch
}
// Kuzmice: dom na Karlove podľa fotky z ulice namiesto vojenskej základne: plot s múrikom, bránka, brána na príjazd, susedov lososový plot,
// dvojitý drevený stĺp, stĺp s rozhlasom, dva kontajnery, auto na príjazde, balkón, smrek. Vracia debnu, spawny hráčov na ulici a miesta postáv.
// Vnútro domu na Karlove (vymyslené): prízemie = chodba so schodmi, obývačka, spálňa so šatníkom a kuchyňa so zadnými dverami k vrtuľníku; hore povala.
// Kľúč od vrtuľníka leží na povale na debne priamo nad šatníkom. Všetko sú boxy, ktoré sa nedajú rozstrieľať. Vracia miesto kľúča [x, z, y].
function karlovInside(o, x0, z0, x1, S) {
  const T = 0.25, XR = x1 - 3.2, Zm = z0 + 4.6, Xk = x0 + 4.6, F0 = 0.1, C0 = 2.9, C1 = 3.1; // XR = hranica nižšej pravej časti, Zm a Xk = priečky, C0–C1 = strop prízemia / podlaha povaly
  const CREAM = 0xf1ede2, IN = 0xe9e2d0, WOOD = 0x8a5a34, DARK = 0x4a3020, WHITE = 0xf4f4f0, GLASS = 0x9fc4d8, STEEL = 0xb9bec4, BLACK = 0x18181a, PLANK = 0xb08a5a;
  const r = (v) => Math.round(v * 100) / 100;
  const add = (a, y0, c, d, y1, e, col, k = 'low') => o.push({ ...B(r(a), r(y0), r(c), r(d), r(y1), r(e), k, col), fix: 1 });
  // stena hrubá T s otvormi [od, do, spodok, vrch]: ax = 0 pozdĺž x (z = f až f + T), ax = 2 pozdĺž z (x = f až f + T)
  const wall = (ax, a0, a1, f, y0, y1, holes = [], col = CREAM) => {
    const P = (p, q, lo, hi) => { if (q - p > 0.01 && hi - lo > 0.01) (ax ? add(f, lo, p, f + T, hi, q, col, 'house') : add(p, lo, f, q, hi, f + T, col, 'house')); };
    let cur = a0;
    for (const [h0, h1, lo, hi] of [...holes].sort((p, q) => p[0] - q[0])) { P(cur, h0, y0, y1); P(h0, h1, y0, lo); P(h0, h1, hi, y1); cur = h1; }
    P(cur, a1, y0, y1);
  };
  const gm = (v) => Math.floor(v) + 0.5, door = (v) => [gm(v) - 0.8, gm(v) + 0.8, 0, 2.2]; // dvere 1,6 m stredom na bunke mriežky, aby nimi viedla cesta zombíkov
  const DOOR = door(x1 - 1.8);
  wall(0, x0, XR, S - T, 0, 6.4); wall(0, XR, x1, S - T, 0, 6, [DOOR]);   // predná stena, vchod
  wall(0, x0, XR, z0, 0, 6.4); wall(0, XR, x1, z0, 0, 6, [DOOR]);         // zadná stena, zadné dvere k vrtuľníku
  wall(2, z0 + T, S - T, x0, 0, 6.4); wall(2, z0 + T, S - T, x1 - T, 0, 6); wall(2, z0 + T, S - T, XR - T, 6, 6.4);
  add(x0 + T, 6.2, z0 + T, XR - T, 6.4, S - T, CREAM, 'house'); add(XR, 5.8, z0 + T, x1 - T, 6, S - T, CREAM, 'house'); // ploché strechy
  add(x0 + T, 0, z0 + T, x1 - T, F0, S - T, 0xa98258, 'floor');
  wall(2, z0 + T, S - T, XR - T, 0, C0, [door(S - 1.9), door(z0 + 1.8)], IN); // chodba | obývačka a kuchyňa
  wall(0, x0 + T, XR - T, Zm, 0, C0, [door(x0 + 2.6), door(Xk + 2)], IN); // obývačka | spálňa a kuchyňa
  wall(2, z0 + T, Zm, Xk, 0, C0, [], IN);                                                                // spálňa | kuchyňa
  // schody v chodbe popri pravej stene: 12 stupňov po 25 cm, nad nimi otvor v strope
  const sx0 = x1 - T - 1, sx1 = x1 - T, hz1 = S - 2.2, hz0 = hz1 - 3.6;
  for (let k = 1; k <= 12; k++) add(sx0, 0, hz1 - k * 0.3, sx1, F0 + k * 0.25, hz1 - (k - 1) * 0.3, WOOD);
  add(x0 + T, C0, z0 + T, sx0, C1, S - T, PLANK, 'house'); add(sx0, C0, z0 + T, sx1, C1, hz0, PLANK, 'house'); add(sx0, C0, hz1, sx1, C1, S - T, PLANK, 'house');
  const A0 = x0 + T, A1 = XR - T, B0 = z0 + T, L0 = Zm + T, K0 = Xk + T;
  const chair = (cx, cz, dx, dz) => { add(cx - 0.22, F0, cz - 0.22, cx + 0.22, 0.48, cz + 0.22, WOOD); add(cx + dx * 0.2 - (dx ? 0.03 : 0.22), 0.48, cz + dz * 0.2 - (dz ? 0.03 : 0.22), cx + dx * 0.2 + (dx ? 0.03 : 0.22), 1, cz + dz * 0.2 + (dz ? 0.03 : 0.22), WOOD); };
  const win = (cx, cy, w, h, z) => { add(cx - w / 2 - 0.07, cy - h / 2 - 0.07, z - 0.04, cx + w / 2 + 0.07, cy + h / 2 + 0.07, z, WHITE); add(cx - w / 2, cy - h / 2, z - 0.06, cx + w / 2, cy + h / 2, z, GLASS); };
  // obývačka: koberec, gauč, stolík, televízor, knižnica, jedálenský stôl; okná zvnútra
  add(A0 + 1.2, F0, L0 + 1, A0 + 3.8, F0 + 0.02, L0 + 3.6, 0x8c2f2f);
  add(A0 + 0.1, F0, L0 + 1.1, A0 + 1, 0.55, L0 + 3.5, 0x4d6a8a); add(A0 + 0.1, 0.55, L0 + 1.1, A0 + 0.35, 1, L0 + 3.5, 0x41597a);
  for (const z of [L0 + 1.1, L0 + 3.3]) add(A0 + 0.35, 0.55, z, A0 + 1, 0.75, z + 0.2, 0x41597a);
  add(A0 + 1.7, 0.42, L0 + 1.7, A0 + 2.5, 0.5, L0 + 2.9, WOOD); add(A0 + 1.95, F0, L0 + 2.1, A0 + 2.25, 0.42, L0 + 2.5, DARK);
  add(A0 + 3.9, F0, L0 + 1.5, A0 + 4.3, 0.6, L0 + 3.1, DARK); add(A0 + 4.05, 0.62, L0 + 1.7, A0 + 4.12, 1.4, L0 + 2.9, BLACK);
  add(A0 + 3, F0, L0, A0 + 4.6, 2, L0 + 0.35, DARK);
  for (let i = 0; i < 4; i++) add(A0 + 3.06, 0.3 + i * 0.45, L0 + 0.35, A0 + 4.54, 0.58 + i * 0.45, L0 + 0.37, [0x7a2f2f, 0x2f5a7a, 0x6a7a2f, 0x8a6a3a][i]); // chrbty kníh
  add(A0 + 5.2, 0.72, L0 + 2.1, A0 + 6.8, 0.8, L0 + 3.2, WOOD); add(A0 + 5.85, F0, L0 + 2.5, A0 + 6.15, 0.72, L0 + 2.8, DARK); // stôl bokom od dverí do chodby
  chair(A0 + 5.6, L0 + 1.75, 0, -1); chair(A0 + 6.4, L0 + 1.75, 0, -1); chair(A0 + 5.6, L0 + 3.55, 0, 1); chair(A0 + 6.4, L0 + 3.55, 0, 1);
  win(x0 + 2.1, 1.75, 1.5, 1.2, S - T); win(x1 - 5.4, 1.85, 1.2, 1.2, S - T);
  // spálňa: šatník v rohu, posteľ, nočný stolík s lampou
  add(A0 + 0.05, F0, B0 + 0.05, A0 + 1.9, 2.2, B0 + 0.65, 0x6b4426); add(A0 + 0.96, 0.2, B0 + 0.65, A0 + 0.99, 2.1, B0 + 0.67, BLACK);
  for (const x of [A0 + 0.85, A0 + 1.05]) add(x, 1.1, B0 + 0.65, x + 0.05, 1.25, B0 + 0.69, STEEL);
  add(A0 + 2.3, F0, B0 + 0.1, A0 + 4, 0.4, B0 + 2.2, DARK); add(A0 + 2.3, 0.4, B0 + 0.1, A0 + 4, 1.1, B0 + 0.25, DARK);
  add(A0 + 2.35, 0.4, B0 + 0.25, A0 + 3.95, 0.58, B0 + 2.15, 0xe8e4da); add(A0 + 2.35, 0.58, B0 + 1, A0 + 3.95, 0.62, B0 + 2.15, 0x7a2f3a); add(A0 + 2.6, 0.58, B0 + 0.35, A0 + 3.7, 0.7, B0 + 0.75, WHITE);
  add(A0 + 0.1, F0, B0 + 2.6, A0 + 0.6, 0.6, B0 + 3.2, WOOD); add(A0 + 0.28, 0.6, B0 + 2.83, A0 + 0.42, 0.95, B0 + 2.97, 0xf2d27a);
  // kuchyňa: linka so sporákom a drezom, horné skrinky, chladnička, stôl
  add(K0 + 0.1, F0, B0, A1 - 0.9, 0.88, B0 + 0.6, WHITE); add(K0 + 0.1, 0.88, B0, A1 - 0.9, 0.93, B0 + 0.63, 0x3a3a3c);
  add(K0 + 1.2, 0.93, B0 + 0.08, K0 + 1.8, 0.95, B0 + 0.55, BLACK); add(K0 + 0.3, 0.93, B0 + 0.1, K0 + 0.9, 0.95, B0 + 0.5, STEEL);
  add(K0 + 0.1, 1.5, B0, A1 - 0.9, 2.2, B0 + 0.35, WHITE); add(A1 - 0.8, F0, B0, A1 - 0.1, 1.9, B0 + 0.65, STEEL);
  add(K0 + 1, 0.72, B0 + 1.7, K0 + 2.2, 0.8, B0 + 2.7, WOOD); add(K0 + 1.45, F0, B0 + 2.05, K0 + 1.75, 0.72, B0 + 2.35, DARK);
  chair(K0 + 0.65, B0 + 2.2, -1, 0); chair(K0 + 2.55, B0 + 2.2, 1, 0);
  // povala: trámy, debny, stará truhlica; debna s kľúčom je nad šatníkom
  for (const [x, z] of [[x0 + 4, z0 + 3], [x0 + 4, z0 + 6.7], [x0 + 8, z0 + 3], [x0 + 8, z0 + 6.7]]) add(x, C1, z, x + 0.2, 6.2, z + 0.2, DARK);
  add(x0 + 2.4, C1, z0 + 5.2, x0 + 3.3, C1 + 0.8, z0 + 6.1, undefined, 'crate'); add(x0 + 5.5, C1, z0 + 1, x0 + 6.3, C1 + 0.7, z0 + 1.8, undefined, 'crate'); add(x0 + 5.6, C1 + 0.7, z0 + 1.1, x0 + 6.2, C1 + 1.3, z0 + 1.7, undefined, 'crate');
  add(x0 + 6.5, C1, z0 + 7.6, x0 + 8, C1 + 0.55, z0 + 8.4, 0x5a3a26);
  add(A0 + 0.5, C1, B0 + 0.1, A0 + 1.3, C1 + 0.5, B0 + 0.8, undefined, 'crate');
  return { key: [r(A0 + 0.9), r(B0 + 0.45), C1], hide: [gm(x1 - 1.8), gm(z0 + 1.8)] }; // hide = koniec chodby pri zadných dverách (sem uteká Marko)
}
function karlovYard(J, base, b, vehicles) {
  const [x0, z0, x1, z1] = bbox(base.poly).map((v) => Math.round(v * 10) / 10), F = z1 + 6.6, G0 = x1 - 0.7, G1 = x1 + 2.9; // F = čiara plota, G0–G1 = brána
  const [p, q] = J.roads.find((r) => r.n === 'Karlov').pts.slice(-2), roadZ = (x) => p[1] + ((x - p[0]) / (q[0] - p[0])) * (q[1] - p[1]);
  const R1 = (v) => Math.round(v * 10) / 10, WOOD = 0x4a3226, METAL = 0x2a2a2c, GREY = 0xb5b2a8, SALMON = 0xe0a184, o = [];
  const add = (...a) => o.push(B(...a));
  const CREAM = 0xf1ede2, RIM = 0xdcd8cc, STONE = 0xc9a468, WHITE = 0xfafafa, GLASS = 0x3b4856, GATE = 0x3a2620, S = z1; // S = predná stena domu
  const win = (cx, cy, w, h, z) => { add(cx - w / 2 - 0.07, cy - h / 2 - 0.07, z, cx + w / 2 + 0.07, cy + h / 2 + 0.07, z + 0.05, 'low', WHITE); add(cx - w / 2, cy - h / 2, z, cx - 0.02, cy + h / 2, z + 0.08, 'low', GLASS); add(cx + 0.02, cy - h / 2, z, cx + w / 2, cy + h / 2, z + 0.08, 'low', GLASS); };
  // dom: vyššia hlavná časť, nižšia pravá časť, rímsy plochej strechy, okná s bielymi rámami
  const inside = karlovInside(o, x0, z0, x1, S);
  add(x0 - 0.2, 6.4, z0 - 0.2, x1 - 3, 6.55, S + 0.25, 'low', RIM); add(x1 - 3, 6, z0 - 0.2, x1 + 0.2, 6.15, S + 0.25, 'low', RIM);
  win(x0 + 2.1, 1.75, 1.5, 1.2, S); win(x0 + 2.1, 4.75, 1.5, 1.2, S); win(x1 - 5.4, 4.95, 1.2, 1.2, S);
  add(x1 - 7.6, 0, S, x1 - 3.3, 3.1, S + 0.06, 'concrete', STONE); win(x1 - 5.4, 1.85, 1.2, 1.2, S + 0.06); add(x1 - 4.35, 1.5, S + 0.06, x1 - 4.1, 1.65, S + 0.09, 'low', WHITE); // kamenný obklad, okno, číslo domu
  add(x1 - 3.3, 0, S, x1 - 2.7, 3.1, S + 0.9, 'concrete', STONE); add(x1 - 1, 0, S, x1 - 0.4, 3.1, S + 0.9, 'concrete', STONE); add(x1 - 2.7, 2.5, S, x1 - 1, 3.1, S + 0.9, 'concrete', STONE); // vchod: piliere a preklad
  add(x1 - 2.6, 0.1, S + 0.02, x1 - 2.55, 2.2, S + 0.9, 'low', WHITE); // dvere otvorené von (dá sa vojsť)
  add(x1 - 2.7, 0, S, x1 - 1, 0.1, S + 1.5, 'low', 0x7a4a34); // hnedý prah namiesto schodov: dnu sa dostanú aj zombíci
  add(x1 - 3.5, 3.1, S, x1 - 0.2, 3.25, S + 1.1, 'low', RIM); add(x1 - 3.5, 4.15, S + 1.05, x1 - 0.2, 4.2, S + 1.1, 'low', WHITE); // balkón so zábradlím
  for (let x = x1 - 3.5; x < x1 - 0.2; x += 0.3) add(x, 3.25, S + 1.05, x + 0.03, 4.15, S + 1.1, 'low', WHITE);
  for (const x of [x1 - 3.5, x1 - 0.25]) add(x, 4.15, S, x + 0.05, 4.2, S + 1.1, 'low', WHITE);
  add(x1 - 2.5, 3.25, S, x1 - 1, 5.3, S + 0.05, 'low', WHITE); add(x1 - 2.4, 3.35, S, x1 - 1.78, 5.2, S + 0.08, 'low', GLASS); add(x1 - 1.72, 3.35, S, x1 - 1.1, 5.2, S + 0.08, 'low', GLASS); // balkónové dvere
  add(x1 + 0.3, 0, z0 + 0.5, x1 + 3.3, 2.5, z0 + 4.5, 'house', CREAM); add(x1 + 0.2, 2.5, z0 + 0.4, x1 + 3.4, 2.62, z0 + 4.6, 'low', RIM); add(x1 + 1.2, 0, z0 + 4.5, x1 + 2.2, 2, z0 + 4.55, 'low', 0x4a3a33); // prístavok vzadu
  // plot: betónový múrik, za ním latkový plot s vlnitým vrchom, stĺpik so schránkou, otvorená bránka, posuvná brána odsunutá za susedov plot
  const WX = G0 - 1.9, L = x0 - 1.9;
  add(L, 0, F, WX, 1, F + 0.3, 'concrete', GREY); add(L, 1.25, F - 0.46, WX, 1.33, F - 0.43, 'low', WOOD);
  for (let x = L + 0.1, i = 0; x < WX - 0.2; x += 0.3, i++) add(R1(x), 0, F - 0.5, R1(x) + 0.13, Math.round((1.75 + 0.14 * Math.sin(i * 0.45)) * 100) / 100, F - 0.45, 'low', WOOD);
  add(WX, 0, F, WX + 0.3, 1.5, F + 0.3, 'low', 0xdad7cd); add(WX + 0.05, 1.05, F + 0.3, WX + 0.25, 1.35, F + 0.38, 'low', 0x55585c);
  for (let z = F - 1.15; z < F; z += 0.2) add(G0 - 1.6, 0.15, z, G0 - 1.57, 1.55, z + 0.03, 'low', METAL);
  for (const y of [0.15, 1.4]) add(G0 - 1.6, y, F - 1.2, G0 - 1.57, y + 0.05, F, 'low', METAL);
  add(G0 - 0.35, 0, F, G0, 1.75, F + 0.2, 'low', GATE); add(G1, 0, F, G1 + 0.2, 1.75, F + 0.2, 'low', GATE);
  add(G1 + 0.3, 0.1, F - 0.25, G1 + 3.9, 0.6, F - 0.2, 'low', 0x4a2f25); add(G1 + 0.3, 1.55, F - 0.25, G1 + 3.9, 1.6, F - 0.2, 'low', METAL);
  for (let x = G1 + 0.3; x < G1 + 3.9; x += 0.3) add(x, 0.6, F - 0.25, x + 0.03, 1.55, F - 0.22, 'low', METAL);
  add(x0 - 1.7, 0, F - 2.4, x0 + 2.5, 1.2, F - 1.3, 'hedge'); add(x1 - 6.7, 0, S + 0.5, x1 - 5.1, 1.7, S + 1.9, 'hedge', 0xd9b3bd); // krík za plotom, ružový ker pred obkladom
  for (let x = WX - 6; x < WX - 0.5; x += 1.2) add(x, 0, F + 0.45, x + 0.35, 0.75, F + 0.8, 'hedge', 0x4f9a3a); // sadenice pred múrikom
  add(G0 - 1.7, 0, S + 1.5, G0 - 0.3, 0.03, F, 'floor', 0xa9a59c); add(G0, 0.03, R1(roadZ(G0) - 3.6), G1, 0.05, R1(roadZ(G0) - 3.2), 'floor', 0x3a3d40); // chodník k vchodu, mreža odtoku
  // ľavý sused (fotka č. 44): krémový plot so stĺpikmi a oranžovými hlavicami, hnedá brána, drevený prístrešok s červeným autom, betónový stĺp s lampou, plechový kôš, žľab z dlaždíc
  const CR = 0xf0dcc0, OR = 0xe59a5c, BR = 0x5a3526, PO = 0xa9a69c, Zf = F + 7.5;
  for (let x = x0 - 17.1; x < x0 - 5.6; x += 2.9) { add(x, 0, Zf, x + 0.4, 1.5, Zf + 0.4, 'low', CR); add(x - 0.05, 1.5, Zf - 0.05, x + 0.45, 1.6, Zf + 0.45, 'low', OR); if (x < x0 - 8.5) { add(x + 0.4, 0, Zf + 0.1, x + 2.9, 0.6, Zf + 0.3, 'low', CR); add(x + 0.4, 0.6, Zf + 0.08, x + 2.9, 0.66, Zf + 0.32, 'low', OR); add(x + 0.4, 0.66, Zf + 0.17, x + 2.9, 1.35, Zf + 0.23, 'low', BR); } }
  for (const y of [0.1, 1.45]) add(x0 - 5.5, y, F + 0.1, L - 0.15, y + 0.06, F + 0.15, 'low', BR);
  for (let x = x0 - 5.5; x < L - 0.2; x += 0.25) add(R1(x), 0.1, F + 0.1, R1(x) + 0.04, 1.45, F + 0.14, 'low', BR);
  add(L - 0.15, 0, F, L, 1.7, F + 0.2, 'low', BR);
  const c0 = x0 - 5.2, c1 = x0 - 2.1, d0 = S - 1.2, d1 = S + 3.8;
  for (const x of [c0, c1 - 0.15]) for (const z of [d0, d1 - 0.15]) add(x, 0, z, x + 0.15, 2.5, z + 0.15, 'pillar', 0x6b4426);
  add(c0 - 0.3, 2.5, d0 - 0.3, c1 + 0.3, 2.7, d1 + 0.3, 'low', BR); add(c0 + 0.5, 2.7, d0 - 0.3, c1 - 0.5, 3, d1 + 0.3, 'low', BR); add(c0 + 1.15, 3, d0 - 0.3, c1 - 1.15, 3.25, d1 + 0.3, 'low', BR); // strecha od 2,5 m: pod ňou sa dá stáť aj parkovať
  const px = x0 - 12, pz = Zf + 0.8;
  add(px, 0, pz, px + 0.3, 9, pz + 0.3, 'pillar', PO); add(px + 0.05, 8.6, pz + 0.3, px + 0.25, 8.75, pz + 1.7, 'low', PO); add(px - 0.05, 8.45, pz + 1.5, px + 0.35, 8.65, pz + 2.1, 'low', 0xd8d4b8);
  add(px - 0.14, 1.3, pz + 0.02, px, 1.9, pz + 0.28, 'low', 0xbfbfb8); add(px + 0.05, 0.9, pz + 0.3, px + 0.25, 1.1, pz + 0.33, 'low', 0xe6c229);
  const kx = x0 - 8, kz = R1(roadZ(kx) - 4.3);
  add(kx, 0, kz, kx + 0.5, 0.8, kz + 0.5, 'low', 0x9a9d9f); add(kx - 0.03, 0.8, kz - 0.03, kx + 0.53, 0.86, kz + 0.53, 'low', 0x7d8083);
  for (let x = x0 - 17; x < x0 - 5; x += 2.5) add(x, 0.02, R1(roadZ(x) - 3.9), x + 2.5, 0.04, R1(roadZ(x) - 3.3), 'floor', 0x77736c);
  // pravý sused (lososový): tuje za plotom, betónový stĺp; oproti cez cestu: živý plot so žltými kríkmi pred starým domom, kopa dreva pri ružovom dome
  for (let x = G1 + 9.2; x < G1 + 15; x += 0.9) add(R1(x), 0, F - 0.75, R1(x) + 0.6, 2.4, F - 0.2, 'hedge', 0x2f6b3a);
  add(G1 + 14.2, 0, F + 1.2, G1 + 14.5, 9, F + 1.5, 'pillar', PO); add(G1 + 13.6, 8.3, F + 1.3, G1 + 15.1, 8.42, F + 1.4, 'pillar', PO);
  for (let x = x0 - 2, i = 0; x < x1 + 1; x += 2, i++) { const z = R1(roadZ(x) + 4.6); add(x, 0, z, x + 2, i % 3 === 1 ? 1.6 : 1.1, z + 0.8, 'hedge', i % 3 === 1 ? 0xd8cf5a : 0x3f8a3a); }
  add(x0 - 5.7, 0, F + 0.3, x0 - 5.5, 0.5, F + 7.5, 'concrete', GREY); add(x0 - 5.65, 0.5, F + 0.3, x0 - 5.58, 1.4, F + 7.5, 'low', WOOD);
  for (let x = G1; x < G1 + 15; x += 3) { add(x, 0, F, x + 0.4, 1.5, F + 0.4, 'low', SALMON); add(x + 0.4, 0, F + 0.1, x + 3, 0.5, F + 0.3, 'low', SALMON); add(x + 0.4, 0.5, F + 0.17, x + 3, 1.3, F + 0.23, 'low', METAL); }
  for (const d of [0, 0.7]) add(x0 + 2 + d, 0, F + 1, x0 + 2.25 + d, 9, F + 1.25, 'pillar', 0x6b4a2f); // dvojitý drevený stĺp
  add(x0 + 1.8, 8.2, F + 1.05, x0 + 3.2, 8.35, F + 1.2, 'pillar', 0x6b4a2f); add(x0 + 3.8, 0, F + 1, x0 + 4.05, 1.5, F + 1.25, 'pillar', GREY);
  add(G1 + 3, 0, F + 1.2, G1 + 3.22, 7, F + 1.42, 'pillar', 0xc8c8c4); add(G1 + 2.5, 6.5, F + 1.1, G1 + 3, 6.9, F + 1.5, 'low', 0x8a8d90); // stĺp s rozhlasom
  const bx = x0 + 4.5, bz = F + 6;
  for (const d of [0, 0.9]) { add(bx + d, 0, bz, bx + d + 0.55, 0.95, bz + 0.55, 'low', 0x8d9093); add(bx + d - 0.03, 0.95, bz - 0.03, bx + d + 0.58, 1.02, bz + 0.58, 'low', 0x6f7376); } // kontajnery
  add(G0, 0, z0, G1, 0.03, R1(roadZ(G0) - 3), 'floor', 0x8f8b84); // príjazd od cesty až za dom
  for (const q of o) if (q.k === 'house') q.fix = 1; // omietka domu sa nedá rozstrieľať
  b.push(...o);
  vehicles.push({ type: 'heli', x: R1((x0 + x1) / 2), z: R1(z0 - 5.6), yaw: Math.PI / 2, key: 1 }); // 5,6 m od steny: rotor (5,5 m) nezasahuje do domu // vrtuľník za domom: odletí len ten, kto našiel kľúč na povale
  vehicles.push({ type: 'car', x: R1((G0 + G1) / 2), z: z1 + 3, yaw: 0, col: 0x2f3f6b }, { type: 'car', x: x0 - 3, z: R1(roadZ(x0 - 3) - 1.6), yaw: 1.898, col: 0x3f8f4a }, { type: 'car', x: R1((c0 + c1) / 2), z: R1((d0 + d1) / 2), yaw: 0, col: 0xb3262b }, { type: 'car', x: R1(G1 + 11.8), z: z1 + 3.2, yaw: 0, col: 0xf0f0f0 }); // modré auto na príjazde, zelené pri ceste
  const on = (x, s) => [R1(x), R1(roadZ(x) + s)];
  return {
    key: inside.key, hide: inside.hide,
    start: [-308.5, 179.5, 0.89, 0.05], // [x, z, otočenie, sklon]: miesto a pohľad kamery z úvodného videa (pri konci živého plota oproti domu); odmerané porovnaním záberov
    supply: [x0 + 1, z1 + 3],
    spawns: [G0 - 1, G0 - 4.5, G0 + 2.5, G0 + 6].flatMap((x) => [on(x, -1.5), on(x, 1.5)]),
    npc: [[G0 - 1, F + 1.5], [G1 + 0.9, F + 1.6], [bx - 1.2, bz - 0.6], [bx - 1.3, bz + 0.9], [bx - 0.3, bz + 1.8], [bx + 1, bz + 1.9], [bx + 2.3, bz + 1.4], [bx + 2.6, bz + 0.1], [G0 + 1.8, F + 3.4]].map(([x, z]) => [R1(x), R1(z)]),
  };
}
const overlap = (a, q) => a.min[0] < q.max[0] && a.max[0] > q.min[0] && a.min[2] < q.max[2] && a.max[2] > q.min[2];

// schodíky z debien na strechy garáží
function garageSteps(J, b) {
  let done = 0;
  for (const g of J.buildings) {
    if (g.kind !== 'garage' || polyArea(g.poly) < 30 || done >= 14) continue;
    const [x0, z0, x1, z1] = bbox(g.poly), ax = x1 - x0 >= z1 - z0, h = g.h;
    for (const end of [1, -1]) {
      const steps = [];
      for (let k = 1; k <= 4; k++) {
        const a = end > 0 ? (ax ? x1 : z1) + (k - 1) * 0.7 : (ax ? x0 : z0) - k * 0.7, c = ax ? z0 + 0.3 : x0 + 0.3;
        steps.push({ ...(ax ? B(a, 0, c, a + 0.7, (h * k) / 5, c + 1.4, 'crate') : B(c, 0, a, c + 1.4, (h * k) / 5, a + 0.7, 'crate')), fix: 1 }); // schody sa nedajú rozstrieľať
      }
      if (steps.every((s) => !b.some((q) => q.max[1] > 0.3 && overlap(s, q)))) { b.push(...steps); done++; break; }
    }
  }
}

export const inPoly = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > z !== p[j][1] > z && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
export function distSeg(x, z, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz);
}
// OSM tu stromy nemá: rozsej ich po parkoch a trávnikoch (mimo ciest, budov, vozidiel a základne)
function scatterTrees(J, b, houses = []) {
  const r = rng(5), out = [], P = J.pois || {};
  const bad = (x, z) => Math.abs(x) > J.half - 3 || Math.abs(z) > J.half - 3 || blockedAt(b, x, z, 1.5) || out.some((t) => Math.hypot(t[0] - x, t[1] - z) < 5)
    || houses.some(([a, c, e, f]) => x > a - 1.5 && x < e + 1.5 && z > c - 1.5 && z < f + 1.5)
    || (P.base && Math.hypot(P.base[0] - x, P.base[1] - z) < 30) || (P.vehicles || []).some((v) => Math.hypot(v.x - x, v.z - z) < 5)
    || (J.roads || []).some((rd) => rd.pts.some((p, i) => i && distSeg(x, z, rd.pts[i - 1], p) < rd.w / 2 + 1.5));
  for (const a of J.areas || []) {
    if (!/park|grass|meadow|forest/.test(a.kind) || a.poly.length < 3) continue;
    const [x0, z0, x1, z1] = bbox(a.poly), n = Math.min(40, Math.round(polyArea(a.poly) / 120));
    for (let i = 0, k = 0; k < n && i < n * 8; i++) {
      const x = Math.round((x0 + r() * (x1 - x0)) * 10) / 10, z = Math.round((z0 + r() * (z1 - z0)) * 10) / 10;
      if (inPoly(a.poly, x, z) && !bad(x, z)) { out.push([x, z]); k++; }
    }
  }
  return out;
}

// viac života na mapách z OSM: aleje stromov pri cestách, kríky pri domoch, záhradky s plotom a kôlňou, semafory na križovatkách, závory na vedľajších cestách;
// miesta sa vyberú raz (J.scn, rovnaké u oboch hráčov), z nich sa pri každej stavbe mapy urobia boxy
function scenery(J, b, houses, segs, roadD) {
  const r = rng(41), P = J.pois || {}, half = J.half, S = { trees: [], bush: [], gard: [], light: [], bar: [] };
  const keep = [...(P.playerSpawns || []), ...(P.spawns || []), ...(P.zombieSpawns || [])];
  const clear = (x, z, rr) => Math.abs(x) < half - 5 && Math.abs(z) < half - 5 && !blockedAt(b, x, z, rr) && roadD(x, z) > rr + 0.3
    && !houses.some(([a, c, e, f]) => x > a - rr - 1 && x < e + rr + 1 && z > c - rr - 1 && z < f + rr + 1)
    && !keep.some(([a, c]) => Math.hypot(a - x, c - z) < rr + 3) && !(P.base && Math.hypot(P.base[0] - x, P.base[1] - z) < 14) && !(P.vehicles || []).some((v) => Math.hypot(v.x - x, v.z - z) < rr + 4);
  const R1 = (v) => Math.round(v * 10) / 10, T = J.trees;
  // aleje: strom každých 16 m po oboch stranách ciest širších ako 5 m
  for (const rd of J.roads || []) {
    if (/foot|path|track|service/.test(rd.kind) || rd.w < 5) continue;
    let acc = 0, side = 1;
    for (let i = 0; i + 1 < rd.pts.length; i++) {
      const [ax, az] = rd.pts[i], [bx, bz] = rd.pts[i + 1], L = Math.hypot(bx - ax, bz - az) || 1, ux = (bx - ax) / L, uz = (bz - az) / L, o = rd.w / 2 + 2.8;
      for (let t = 8 - acc; t < L; t += 16) {
        side = -side;
        const x = ax + ux * t + uz * o * side, z = az + uz * t - ux * o * side;
        if (T.length + S.trees.length < 650 && clear(x, z, 1.5) && ![...T, ...S.trees].some((q) => Math.hypot(q[0] - x, q[1] - z) < 4.5)) S.trees.push([R1(x), R1(z)]);
      }
      acc = (acc + L) % 16;
    }
  }
  // kríky pri stenách domov (len na trávnatej strane, ďalej od ciest)
  for (const g of J.buildings) {
    if (g.kind === 'garage' || S.bush.length >= 170) continue;
    for (let i = 0; i < g.poly.length; i++) {
      const p = g.poly[i], q = g.poly[(i + 1) % g.poly.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (L < 6) continue;
      const nx = (q[1] - p[1]) / L, nz = -(q[0] - p[0]) / L;
      for (let t = 3; t < L - 2; t += 7 + r() * 5) {
        const mx = p[0] + ((q[0] - p[0]) * t) / L, mz = p[1] + ((q[1] - p[1]) * t) / L;
        for (const sg of [1, -1]) { const x = mx + nx * 1.4 * sg, z = mz + nz * 1.4 * sg; if (!inPoly(g.poly, x, z) && clear(x, z, 0.9) && roadD(x, z) > 2.5 && S.bush.length < 170 && r() < 0.55) S.bush.push([R1(x), R1(z)]); }
      }
    }
  }
  // záhradky 7 × 9 m s plotom (brána na jednej strane), kôlňou a záhonmi: pri domoch
  const plots = [];
  for (const g of J.buildings) {
    if (S.gard.length >= 14) break;
    if (g.kind === 'garage' || polyArea(g.poly) > 400) continue;
    const [x0, z0, x1, z1] = bbox(g.poly);
    for (const [cx, cz] of [[(x0 + x1) / 2, z0 - 9], [(x0 + x1) / 2, z1 + 9], [x0 - 9, (z0 + z1) / 2], [x1 + 9, (z0 + z1) / 2]]) {
      const x = R1(cx), z = R1(cz);
      if (S.gard.length >= 14 || plots.some(([a, c]) => Math.hypot(a - x, c - z) < 12)) continue;
      if ([[0, 0], [-3.5, -4.5], [3.5, -4.5], [-3.5, 4.5], [3.5, 4.5]].every(([dx, dz]) => clear(x + dx, z + dz, 1.0))) { plots.push([x, z]); S.gard.push([x, z, Math.floor(r() * 4)]); }
    }
  }
  // semafory: križovatky = body, v ktorých sa stretnú aspoň tri úseky ciest
  const cnt = new Map();
  for (const rd of J.roads || []) { if (/foot|path|track/.test(rd.kind) || rd.w < 5) continue; for (const [x, z] of rd.pts) { const k = Math.round(x / 3) + ',' + Math.round(z / 3), c = cnt.get(k) || { n: 0, x, z, w: rd.w }; c.n++; c.w = Math.max(c.w, rd.w); cnt.set(k, c); } }
  for (const c of cnt.values()) if ((c.n >= 3 || (c.n >= 2 && c.w >= 6)) && S.light.length < 10 && S.light.every(([a, d]) => Math.hypot(a - c.x, d - c.z) > 40) && clear(c.x + c.w / 2 + 1.2, c.z + c.w / 2 + 1.2, 0.4)) S.light.push([R1(c.x + c.w / 2 + 1.2), R1(c.z + c.w / 2 + 1.2), -1, -1]);
  // závory: na vedľajších cestách rovnobežných s osou, ďalej od základne; zatvárajú polovicu cesty (druhá ostane voľná)
  for (const rd of J.roads || []) {
    if (rd.kind !== 'service' || rd.w < 3 || S.bar.length >= 6) continue;
    for (let i = 0; i + 1 < rd.pts.length && S.bar.length < 6; i++) {
      const [ax, az] = rd.pts[i], [bx, bz] = rd.pts[i + 1], dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz);
      if (L < 12 || Math.min(Math.abs(dx), Math.abs(dz)) / L > 0.25 || r() > 0.35) continue;
      const x = R1((ax + bx) / 2), z = R1((az + bz) / 2), along = Math.abs(dx) > Math.abs(dz);
      if (S.bar.every(([a, c]) => Math.hypot(a - x, c - z) > 40) && !(P.base && Math.hypot(P.base[0] - x, P.base[1] - z) < 25) && !keep.some(([a, c]) => Math.hypot(a - x, c - z) < 6) && !blockedAt(b, x, z, 0.4)) S.bar.push([x, z, along ? 1 : 0, R1(rd.w)]);
    }
  }
  return S;
}
function sceneryBoxes(S, b) {
  const wood = 0xe3c58a, pushB = (x0, y0, z0, x1, y1, z1, k, c) => b.push({ ...B(x0, y0, z0, x1, y1, z1, k), c });
  for (const [x, z] of S.bush) pushB(x - 0.7, 0, z - 0.7, x + 0.7, 1.1, z + 0.7, 'hedge');
  for (const [x, z, gate] of S.gard) { // plot po obvode, medzera 1,8 m na strane `gate` (0 sever, 1 juh, 2 západ, 3 východ)
    const hw = 3.5, hd = 4.5, t = 0.06, h = 1.2;
    const sides = [[x - hw, z - hd, x + hw, z - hd + 2 * t, 0], [x - hw, z + hd - 2 * t, x + hw, z + hd, 1], [x - hw, z - hd, x - hw + 2 * t, z + hd, 2], [x + hw - 2 * t, z - hd, x + hw, z + hd, 3]];
    for (const [a, c, e, f, id] of sides) {
      if (id !== gate) { pushB(a, 0, c, e, h, f, 'low', wood); continue; }
      if (id < 2) { pushB(a, 0, c, x - 0.9, h, f, 'low', wood); pushB(x + 0.9, 0, c, e, h, f, 'low', wood); } else { pushB(a, 0, c, e, h, z - 0.9, 'low', wood); pushB(a, 0, z + 0.9, e, h, f, 'low', wood); }
    }
    pushB(x - 3, 0, z - 3.6, x + 3, 0.28, z - 2.2, 'low', 0x5b3b22); pushB(x - 3, 0, z - 0.8, x + 3, 0.28, z + 0.6, 'low', 0x5b3b22); // záhony
    pushB(x - 2.9, 0.28, z - 3.5, x + 2.9, 0.5, z - 2.3, 'low', 0x4f9a3a); pushB(x - 2.9, 0.28, z - 0.7, x + 2.9, 0.5, z + 0.5, 'low', 0xd96a3a);
    pushB(x + 1.2, 0, z + 2.2, x + 3.2, 2.1, z + 4.0, 'concrete', 0x9c6b4a); // kôlňa
  }
  for (const [x, z] of S.light) { // semafor: stĺp, skrinka a tri svetlá
    pushB(x - 0.1, 0, z - 0.1, x + 0.1, 4.6, z + 0.1, 'pillar', 0x2f3237); pushB(x - 0.22, 3.5, z - 0.22, x + 0.22, 4.7, z + 0.22, 'low', 0x15171a);
    for (const [y, col] of [[4.35, 0xe03a2a], [4.05, 0xf0b020], [3.75, 0x3ad060]]) pushB(x - 0.12, y - 0.1, z + 0.22, x + 0.12, y + 0.1, z + 0.3, 'low', col);
  }
  for (const [x, z, along, w] of S.bar) { // závora: stĺpik a pruhované rameno cez polovicu cesty
    const n = Math.round((w * 0.55) / 0.8);
    if (along) { pushB(x - 0.15, 0, z + w / 2 - 0.15, x + 0.15, 1.2, z + w / 2 + 0.15, 'concrete', 0xd9d9d9); for (let i = 0; i < n; i++) pushB(x - 0.06, 1.05, z + w / 2 - 0.15 - (i + 1) * 0.8, x + 0.06, 1.2, z + w / 2 - 0.15 - i * 0.8, 'low', i % 2 ? 0xf2f2f2 : 0xd62d20); }
    else { pushB(x + w / 2 - 0.15, 0, z - 0.15, x + w / 2 + 0.15, 1.2, z + 0.15, 'concrete', 0xd9d9d9); for (let i = 0; i < n; i++) pushB(x + w / 2 - 0.15 - (i + 1) * 0.8, 1.05, z - 0.06, x + w / 2 - 0.15 - i * 0.8, 1.2, z + 0.06, 'low', i % 2 ? 0xf2f2f2 : 0xd62d20); }
  }
}

export function osmMap(J) {
  const half = J.half, b = arena(half, J.ground === 'grass' ? 'grass' : 'asphalt', 5, 160).map((q) => (q.k === 'outer' ? { ...q, hide: 1 } : q));
  // OSM na sídlisku nemá poschodia: veľký obytný blok = panelák (4 poschodia, plochá strecha)
  // Kuzmice, Karlov: biely dom s plochou strechou, vľavo béžový sused, vpravo lososový (podľa fotky z ulice)
  if (J.id === 'kuzmice') for (const [id, o] of [[251693288, { h: 6, custom: 1 }], [251693401, { col: 0xe8d9b5, h: 3.6 }], [251693144, { col: 0xe0a184, h: 3.6 }], [251693336, { col: 0xcbc3b0, h: 4.5 }], [251693386, { col: 0xf2c4bb }]]) Object.assign(J.buildings.find((g) => g.id === id) || {}, o);
  if (J.pois?.baseBuildingId) for (const g of J.buildings) if (g.kind === 'other' && !g.col && polyArea(g.poly) >= 280) Object.assign(g, { kind: 'bytovka', h: Math.max(g.h, 13), roof: 'flat' });
  const baseId = J.pois?.baseBuildingId, homes = J.buildings.filter((g) => isHome(g, baseId)); // malé domy sú úkryty na každej mape z OSM
  for (const g of J.buildings) if (!homes.includes(g) && !g.custom) bldBoxes(g.poly, g.h, g.kind === 'garage' ? 'garage' : 'bld', b);
  const segs = (J.roads || []).flatMap((r) => r.pts.slice(1).map((p, i) => [r.pts[i], p, r.w]));
  const roadD = (x, z) => segs.reduce((m, s) => Math.min(m, distSeg(x, z, s[0], s[1]) - s[2] / 2), 1e9);
  let houses = [];
  const spans = []; // ktoré boxy patria ktorému domu (na neskoršie zaplnenie)
  for (const g of homes) { const n = b.length, h = houseBoxes(g, b, roadD); if (h) { houses.push(h); spans.push([g, n, b.length, h]); } else bldBoxes(g.poly, g.h, 'bld', b); }
  if (!J.trees?.length) J.trees = scatterTrees(J, b, houses);
  if (!J.scn) { J.scn = scenery(J, b, houses, segs, roadD); J.trees.push(...J.scn.trees); } // raz za dáta (cache), potom len boxy
  if (J.id === 'kuzmice' && !J.spruce) { // Karlov (raz za dáta): pred domom nič náhodné nerastie, vedľa domu smrek
    const out = (q) => !(q[0] > -334 && q[0] < -292 && q[1] > 157 && q[1] < 180);
    J.spruce = 1; J.trees = J.trees.filter(out); for (const k in J.scn) J.scn[k] = J.scn[k].filter(out);
    J.trees.push([-326.6, 151.7], [-303.5, 161.8]); // smrek pri dome a smrek v lososovom dvore
  }
  sceneryBoxes(J.scn, b);
  for (const [x, z] of J.poles || []) if (!blockedAt(b, x, z, 0.4)) b.push({ ...B(x - 0.13, 0, z - 0.13, x + 0.13, 8, z + 0.13, 'pillar'), c: 0x6b5236 }); // drevené stĺpy elektrického vedenia (skutočné polohy z OSM)
  for (const [x, z] of J.trees) b.push({ ...B(x - 0.25, 0, z - 0.25, x + 0.25, 3, z + 0.25, 'trunk'), hide: 1 });
  const P = J.pois || {};
  if (P.plagueColumn) { const [x, z] = P.plagueColumn; b.push(B(x - 1.2, 0, z - 1.2, x + 1.2, 1.2, z + 1.2, 'concrete'), B(x - 0.35, 1.2, z - 0.35, x + 0.35, 8, z + 0.35, 'pillar')); }
  if (P.fountain) { const [x, z] = P.fountain; b.push(B(x - 2.5, 0, z - 2.5, x + 2.5, 0.8, z - 2.1, 'low'), B(x - 2.5, 0, z + 2.1, x + 2.5, 0.8, z + 2.5, 'low'), B(x - 2.5, 0, z - 2.1, x - 2.1, 0.8, z + 2.1, 'low'), B(x + 2.1, 0, z - 2.1, x + 2.5, 0.8, z + 2.1, 'low')); }
  const vehicles = [...(P.vehicles || [])];
  let supply = null;
  const base = J.buildings.find((g) => g.id === P.baseBuildingId);
  let props = [];
  const yard = J.id === 'kuzmice' && base ? karlovYard(J, base, b, vehicles) : null;
  if (yard) P.playerSpawns = yard.spawns; // všetci začínajú na ulici pred domom
  if (base) { garageSteps(J, b); supply = yard ? yard.supply : fortify(J, base, b, vehicles); props = horrorProps(J, base, b, vehicles, segs); props.push(...roadblocks(J, base, b, vehicles, segs)); }
  const yaw0 = P.orkucany && P.base ? Math.atan2(-(P.orkucany[0] - P.base[0]), -(P.orkucany[1] - P.base[1])) : 0;
  for (const v of vehicles) if (v.type === 'mg') v.yaw = yaw0; // guľomety mieria k Orkucanom
  // dáta z OSM nie sú dokonalé: nechaj len body vnútri mapy, mimo prekážok a dosiahnuteľné pešo z hlavného miesta
  const home = (P.playerSpawns || [])[0] || P.base || P.square || [0, 0];
  let G = buildGrid(b, half), F = flowField(G, [home]);
  const cell = (x, z) => F[Math.floor(x + half) * G.n + Math.floor(z + half)];
  const shut = spans.filter(([, , , [x0, z0, x1, z1]]) => cell((x0 + x1) / 2, (z0 + z1) / 2) === 65535); // dvere do uzavretého dvora: dom bude plný
  if (shut.length) {
    for (const [g, n0, n1] of shut.reverse()) { const s = []; delete g.enter; bldBoxes(g.poly, g.h, 'bld', s); b.splice(n0, n1 - n0, ...s); }
    houses = houses.filter((h) => !shut.some((s) => s[3] === h));
    G = buildGrid(b, half); F = flowField(G, [home]);
  }
  const ok = ([x, z]) => Math.abs(x) < half - 4 && Math.abs(z) < half - 4 && !blockedAt(b, x, z, 0.8) && F[Math.floor(x + half) * G.n + Math.floor(z + half)] < 65535;
  const keep = (l) => (l || []).filter(ok);
  const spawns = keep(P.spawns);
  // vrtuľník: prvé voľné miesto v kruhoch okolo domova (nie na spawne ani pri inom vozidle)
  if (yard) for (let i = vehicles.length; i--;) if (vehicles[i].type === 'tank' || (vehicles[i].type === 'heli' && !vehicles[i].key)) vehicles.splice(i, 1); // Kuzmice: dedinská ulica bez tankov a vrtuľníkov
  heli: for (let d = 10; d < half && !yard; d += 5) for (let a = 0; a < 8; a++) {
    const x = Math.round(home[0] + Math.cos(a * Math.PI / 4) * d), z = Math.round(home[1] + Math.sin(a * Math.PI / 4) * d);
    if (!ok([x, z]) || blockedAt(b, x, z, 4.5) || [...vehicles, ...spawns.map(([sx, sz]) => ({ x: sx, z: sz }))].some((v) => Math.hypot(v.x - x, v.z - z) < 6)) continue;
    vehicles.push({ type: 'heli', x, z, yaw: yaw0 });
    break heli;
  }
  return { half, boxes: b, spawns: spawns.length ? spawns : [home], vehicles: vehicles.filter((v) => v.type === 'mg' || ok([v.x, v.z])), zombieSpawns: keep(P.zombieSpawns), playerSpawns: keep(P.playerSpawns).length ? keep(P.playerSpawns) : spawns.slice(0, 8), base: P.base || null, supply, houses, props, npcSpots: yard?.npc, key: yard?.key, hide: yard?.hide, start: yard?.start, render: J };
}

// ---------- Karibik: dva veľké ostrovy s letiskami (juh = tím A, sever = tím B ako otočená kópia), v strede ostrovček s pevnosťou
// spojený s oboma hrádzou (pešo a autom), na bokoch dva ostrovčeky s majákom a vrtuľníkom (len letecky); okolo more ----------
export const ISLANDS = { karibik: [[0, -230, 300, 150], [0, 230, 300, 150], [0, 0, 40, 40], [-330, 10, 36, 30], [330, -10, 36, 30]] }; // [stred x, z, polos x, z]
const CAUSEWAYS = { karibik: [[-6, -88, 6, -32], [-6, 32, 6, 88]] }; // hrádze [x0, z0, x1, z1]
export function onLand(id, x, z) {
  const I = ISLANDS[id];
  if (!I) return true;
  for (const [cx, cz, rx, rz] of I) if (((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2 <= 1) return true;
  return (CAUSEWAYS[id] || []).some(([x0, z0, x1, z1]) => x >= x0 && x <= x1 && z >= z0 && z <= z1);
}
const WMASK = {}; // maska vody pre mriežku (raz na mapu)
export function waterGrid(G, id) { // more je pre botov a zombíkov neprechodné
  if (!ISLANDS[id]) return G;
  const { g, n, half } = G, k = id + n;
  if (!WMASK[k]) { WMASK[k] = new Uint8Array(n * n); for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (!onLand(id, i - half + 0.5, j - half + 0.5)) WMASK[k][i * n + j] = 1; }
  for (let c = 0; c < n * n; c++) if (WMASK[k][c]) g[c] = 1;
  return G;
}
function karibik() {
  const r = rng(71), half = 420, P = Math.PI, A = [];
  const b = arena(half, 'water', 2).map((q) => (q.k === 'outer' ? { ...q, hide: 1 } : q));
  // letisko na juhu ostrova: dráha 380 × 28 m, odstavná plocha, 3 hangáre otvorené k nej, riadiaca veža, nádrže
  A.push(B(-200, 0, -330, 180, 0.16, -302, 'runway'), B(20, 0, -302, 192, 0.16, -262, 'asphalt')); // rovnaká výška: lietadlo nesmie na prechode drgnúť (čiary kreslí game.js)
  for (let i = 0; i < 3; i++) { const x0 = 40 + i * 42; A.push(B(x0, 0, -237, x0 + 36, 11, -236, 'hangar'), B(x0, 0, -262, x0 + 1, 11, -236, 'hangar'), B(x0 + 35, 0, -262, x0 + 36, 11, -236, 'hangar'), B(x0 - 0.5, 11, -262.5, x0 + 36.5, 11.6, -235.5, 'roof')); }
  A.push(B(-40, 0, -270, -30, 22, -260, 'building', 0xd9d3c4), B(-42, 22, -272, -28, 25, -258, 'building', 0x9fb8c8)); // riadiaca veža
  A.push(B(-12, 0, -272, -4, 6, -264, 'container'), B(2, 0, -272, 10, 6, -264, 'container')); // nádrže s palivom
  for (const [x, z] of [[-110, -250], [110, -205], [-60, -215]]) A.push(B(x - 3, 0, z - 0.6, x + 3, 1.1, z + 0.6, 'sandbag'), B(x - 3, 0, z - 3, x - 1.8, 1.1, z + 0.6, 'sandbag'));
  // kasárne a kryty medzi letiskom a hrádzou (pozemný boj)
  for (const [x, z, c] of [[-130, -170, 0xd8c9a8], [-70, -140, 0xc7d3dd], [60, -150, 0xe6c27a], [125, -175, 0xbfc9b0], [-20, -205, 0xd4a59a]]) A.push(B(x - 7, 0, z - 5, x + 7, 7, z + 5, 'building', c));
  for (const [x, z] of [[-30, -120], [30, -125], [-100, -110], [95, -112], [0, -150]]) A.push(B(x - 4, 0, z - 0.4, x + 4, 1.2, z + 0.4, 'low'), B(x - 0.6, 0, z + 1.5, x + 0.6, 1.2, z + 2.7, 'crate'));
  // pevnosť na strednom ostrovčeku (južná polovica, sever je otočená kópia)
  A.push(B(-18, 0, -19, -6, 2.2, -18, 'hesco'), B(6, 0, -19, 18, 2.2, -18, 'hesco'), B(-19, 0, -18, -18, 2.2, 18, 'hesco'), B(-8, 0, -8, -6.5, 1.3, -6.5, 'crate'), B(3, 0, -12, 4.5, 1.3, -10.5, 'crate'), B(-13, 0, -3, -11, 1.1, 3, 'sandbag'));
  // ostrovček na boku: maják a vrecia s pieskom
  A.push(B(-333, 0, 7, -327, 20, 13, 'building', 0xf0f0f0), B(-334, 20, 6, -326, 23, 14, 'roof'), B(-322, 0, 0, -316, 1.1, 1.2, 'sandbag'));
  const land = (x, z, k) => (((x) / 300) ** 2 + ((z + 230) / 150) ** 2) <= k * k; // na ostrove A (k = koľko od stredu po pobrežie)
  const air = (x, z) => x > -215 && x < 205 && z > -345 && z < -225; // letisko: bez skál a paliem
  for (let i = 0, n = 0; n < 130 && i < 6000; i++) { // palmy pri pobreží
    const a = r() * 2 * P, d = 0.72 + r() * 0.22, x = Math.round(Math.cos(a) * 300 * d), z = Math.round(-230 + Math.sin(a) * 150 * d);
    if (air(x, z) || Math.abs(x) < 14 || blockedAt(A, x, z, 3)) continue;
    A.push(B(x - 0.3, 0, z - 0.3, x + 0.3, 7, z + 0.3, 'trunk'), B(x - 2.2, 6.4, z - 2.2, x + 2.2, 7.4, z + 2.2, 'leaves')); n++;
  }
  for (let i = 0, n = 0; n < 22 && i < 3000; i++) { // skaly
    const x = Math.round((r() * 2 - 1) * 260), z = Math.round(-230 + (r() * 2 - 1) * 120), w = 2 + r() * 5, d = 2 + r() * 5, h = 1.2 + r() * 3;
    if (!land(x, z, 0.8) || air(x, z) || Math.abs(x) < 14 || blockedAt(A, x, z, 6)) continue;
    A.push(B(x - w / 2, 0, z - d / 2, x + w / 2, h, z + d / 2, 'rock')); n++;
  }
  // zeleň, kopce a obec: hustejšie palmy, kríky, terasovité kopce (stupne 0,5 m sa dajú vyliezť) a domy v dedine
  const hill = (cx, cz, rx, rz, n) => { for (let i = 0; i < n; i++) { const k = 1 - i / n; A.push(B(cx - rx * k, 0, cz - rz * k, cx + rx * k, 0.5 * (i + 1), cz + rz * k, 'grass')); } };
  for (const [x, z, rx, rz, n] of [[-235, -150, 38, 28, 7], [225, -140, 42, 30, 8], [255, -275, 30, 24, 6], [-255, -285, 34, 26, 6], [-60, -110, 26, 20, 5], [90, -325, 20, 14, 4]]) if (land(x, z, 0.92) && !blockedAt(A, x, z, 4)) hill(x, z, rx, rz, n);
  for (const [x, z, c] of [[-190, -130, 0xe8d8b8], [-165, -118, 0xc9d6c0], [-205, -108, 0xe3b8a2], [170, -115, 0xd9c7a0], [195, -138, 0xb9cbd6], [150, -95, 0xe6d3b0], [-280, -215, 0xd6c3a4], [270, -210, 0xc5d8c0]]) if (land(x, z, 0.92) && !blockedAt(A, x, z, 6)) A.push(B(x - 6, 0, z - 5, x + 6, 6, z + 5, 'building', c), B(x - 6.5, 6, z - 5.5, x + 6.5, 6.6, z + 5.5, 'roof'));
  for (let i = 0, n = 0; n < 70 && i < 4000; i++) { // kríky a zelené pásy
    const x = Math.round((r() * 2 - 1) * 270), z = Math.round(-230 + (r() * 2 - 1) * 125);
    if (!land(x, z, 0.88) || air(x, z) || Math.abs(x) < 14 || blockedAt(A, x, z, 3)) continue;
    A.push(B(x - 1.1, 0, z - 1.1, x + 1.1, 1.3, z + 1.1, 'hedge')); n++;
  }
  const bv = [
    { type: 'jet', x: -185, z: -323, yaw: -P / 2 }, { type: 'jet', x: -185, z: -309, yaw: -P / 2 }, // stíhačky na začiatku dráhy
    { type: 'plane', x: 35, z: -284, yaw: 0 }, { type: 'bomber', x: 168, z: -284, yaw: 0 }, // lietadlo a bombardér na ploche
    { type: 'heli', x: 207, z: -255, yaw: 0 }, { type: 'heli', x: 207, z: -282, yaw: 0 },
    { type: 'tank', x: 50, z: -249, yaw: 0 }, { type: 'tank', x: 66, z: -249, yaw: 0 }, { type: 'car', x: 92, z: -249, yaw: 0 }, // v hangároch
    { type: 'car', x: 108, z: -249, yaw: 0 }, { type: 'tank', x: 134, z: -249, yaw: 0 }, { type: 'car', x: 150, z: -249, yaw: 0 },
    { type: 'mg', x: -100, z: -240, yaw: P }, { type: 'mg', x: 100, z: -195, yaw: P }, { type: 'mg', x: 0, z: -12, yaw: 0 },
    { type: 'heli', x: -318, z: 20, yaw: 0 },
  ];
  const boxes = [...b, ...A, ...A.map(rot)], vehicles = [...bv, ...bv.map(rotV)];
  const sA = [];
  for (let i = 0; sA.length < 14 && i < 5000; i++) { // spawny tímu A: na ostrove mimo letiska; tím B má otočenú kópiu
    const x = Math.round((r() * 2 - 1) * 240), z = Math.round(-230 + (r() * 2 - 1) * 110);
    if (!land(x, z, 0.85) || air(x, z) || blockedAt(boxes, x, z, 1.5) || sA.some(([a, c]) => Math.hypot(a - x, c - z) < 12) || vehicles.some((v) => Math.hypot(v.x - x, v.z - z) < 9)) continue;
    sA.push([x, z]);
  }
  const sB = sA.map(([x, z]) => [-x, -z]);
  return { boxes, spawns: [...sA, ...sB], vehicles, teamSpawns: { A: sA, B: sB } };
}

const BUILD = { sklad, mesto, pristav, zakladna, karibik };
// data = JSON reálnej mapy (len pre mapy s osm: true)
export function buildMap(id, data) {
  const key = MAPS[id] ? id : 'sklad';
  const m = MAPS[key].osm ? { id: key, ...MAPS[key], ...osmMap(data) } : { id: key, ...MAPS[key], ...BUILD[key]() };
  m.playerSpawns ||= m.spawns;
  m.zombieSpawns ||= [];
  indexBoxes(m.boxes, m.half);
  return m;
}

// ---------- priestorový index: boxy v mriežke 8×8 m, aby lúče a kolízie nemuseli prechádzať všetky ----------
const CELL = 8;
let stamp = 1;
export function indexBoxes(boxes, half) {
  const off = half + 24, n = Math.ceil((2 * off) / CELL);
  boxes.idx = { off, n, cells: new Array(n * n), big: [] };
  for (const b of boxes) idxPut(boxes.idx, b);
  return boxes;
}
function idxPut({ off, n, cells, big }, b) {
  const i0 = Math.floor((b.min[0] + off) / CELL), i1 = Math.floor((b.max[0] + off) / CELL);
  const j0 = Math.floor((b.min[2] + off) / CELL), j1 = Math.floor((b.max[2] + off) / CELL);
  if (i0 < 0 || j0 < 0 || i1 >= n || j1 >= n || (i1 - i0 + 1) * (j1 - j0 + 1) > 80) { big.push(b); return; }
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) (cells[i * n + j] ||= []).push(b);
}
// nový box do mapy aj do indexu (zvyšok múru po diere od výbuchu)
export function addBox(boxes, b) { boxes.push(b); if (boxes.idx) idxPut(boxes.idx, b); }
// vyreže z boxu kocku okolo c (polovičná strana r); vráti zvyšné kusy (bez tenších ako 0,15 m) alebo null, keď sa nedotýkajú
export function carveBox(b, c, r) {
  const lo = [0, 1, 2].map((i) => Math.max(b.min[i], c[i] - r)), hi = [0, 1, 2].map((i) => Math.min(b.max[i], c[i] + r));
  if (lo.some((v, i) => v >= hi[i])) return null;
  const parts = [], mn = b.min.slice(), mx = b.max.slice();
  for (const i of [0, 2, 1]) { // najprv do strán, potom ostane múr pod dierou a nad ňou
    if (lo[i] - mn[i] > 0.15) { const q = { min: mn.slice(), max: mx.slice() }; q.max[i] = lo[i]; parts.push(q); }
    if (mx[i] - hi[i] > 0.15) { const q = { min: mn.slice(), max: mx.slice() }; q.min[i] = hi[i]; parts.push(q); }
    mn[i] = lo[i]; mx[i] = hi[i];
  }
  return parts;
}
// statické boxy + pohyblivé (vozidlá) bez kopírovania celej mapy
export const withExtra = (boxes, extra) => (boxes.idx ? Object.assign([], { idx: boxes.idx, extra }) : boxes.concat(extra));

export function near(boxes, x0, z0, x1, z1) {
  const I = boxes.idx;
  if (!I) return boxes;
  stamp++;
  const out = I.big.slice();
  if (boxes.extra) for (const b of boxes.extra) out.push(b);
  const i0 = Math.max(0, Math.floor((x0 + I.off) / CELL)), i1 = Math.min(I.n - 1, Math.floor((x1 + I.off) / CELL));
  const j0 = Math.max(0, Math.floor((z0 + I.off) / CELL)), j1 = Math.min(I.n - 1, Math.floor((z1 + I.off) / CELL));
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
    const c = I.cells[i * I.n + j];
    if (c) for (const b of c) if (b._s !== stamp) { b._s = stamp; out.push(b); }
  }
  return out;
}

// ---------- lúče a kolízie ----------
// lúč o + d*t proti boxu; vráti t alebo -1
export function rayBox(o, d, b, maxT) {
  let tmin = 0, tmax = maxT;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-9) { if (o[i] < b.min[i] || o[i] > b.max[i]) return -1; continue; }
    let t1 = (b.min[i] - o[i]) / d[i], t2 = (b.max[i] - o[i]) / d[i];
    if (t1 > t2) [t1, t2] = [t2, t1];
    if (t1 > tmin) tmin = t1;
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return -1;
  }
  return tmin;
}

// kde lúč z boxu vyjde (na prestrely); o môže byť aj vnútri
export function rayExit(o, d, b) {
  let tmax = Infinity;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-9) continue;
    tmax = Math.min(tmax, Math.max((b.min[i] - o[i]) / d[i], (b.max[i] - o[i]) / d[i]));
  }
  return tmax;
}

// najbližší zásah mapy: { t, b }. S indexom ide lúč bunku po bunke (2D DDA) a skončí pri prvom zásahu.
export function rayHit(o, d, boxes, maxT) {
  let best = maxT, hb = null;
  const test = (b) => { const t = rayBox(o, d, b, best); if (t >= 0 && t < best) { best = t; hb = b; } };
  const I = boxes.idx;
  if (!I) { for (const b of boxes) test(b); return { t: best, b: hb }; }
  for (const b of I.big) test(b);
  if (boxes.extra) for (const b of boxes.extra) test(b);
  stamp++;
  const x = o[0] + I.off, z = o[2] + I.off, dx = d[0], dz = d[2];
  let i = Math.floor(x / CELL), j = Math.floor(z / CELL), t = 0;
  const si = dx > 0 ? 1 : -1, sj = dz > 0 ? 1 : -1;
  const ddx = Math.abs(dx) > 1e-9 ? CELL / Math.abs(dx) : Infinity, ddz = Math.abs(dz) > 1e-9 ? CELL / Math.abs(dz) : Infinity;
  let tx = ddx === Infinity ? Infinity : (dx > 0 ? (i + 1) * CELL - x : x - i * CELL) / Math.abs(dx);
  let tz = ddz === Infinity ? Infinity : (dz > 0 ? (j + 1) * CELL - z : z - j * CELL) / Math.abs(dz);
  while (t <= best) {
    if (i >= 0 && j >= 0 && i < I.n && j < I.n) {
      const c = I.cells[i * I.n + j];
      if (c) for (const b of c) if (b._s !== stamp) { b._s = stamp; test(b); }
    }
    if (tx < tz) { t = tx; tx += ddx; i += si; } else { t = tz; tz += ddz; j += sj; }
    if (t === Infinity) break;
  }
  return { t: best, b: hb };
}
export const rayMap = (o, d, boxes, maxT) => rayHit(o, d, boxes, maxT).t;

const hits = (b, x, y, z, r, h) => x + r > b.min[0] && x - r < b.max[0] && z + r > b.min[2] && z - r < b.max[2] && y + h > b.min[1] && y < b.max[1];
export const bodyFree = (boxes, x, y, z, r = R, h = H) => !near(boxes, x - r - 1, z - r - 1, x + r + 1, z + r + 1).some((b) => hits(b, x, y, z, r, h));

function axis(p, i, d, boxes, r, h, step) {
  if (!d) return false;
  const k = i === 0 ? 'x' : 'z';
  p[k] += d;
  let hit = false;
  for (const b of boxes) {
    if (!hits(b, p.x, p.y, p.z, r, h)) continue;
    const up = b.max[1] - p.y;
    if (p.onGround && up > 0 && up <= step && bodyFree(boxes, p.x, b.max[1], p.z, r, h)) { p.y = b.max[1]; continue; } // schod
    p[k] = d > 0 ? b.min[i] - r - 1e-4 : b.max[i] + r + 1e-4;
    hit = true;
  }
  return hit;
}

// posunie telo (p.x/y/z = spodok) s kolíziami; veľkosť p.r/p.h/p.step (inak vojak). Nastaví p.onGround, vráti true pri náraze do steny.
export function moveBody(p, dx, dy, dz, all) {
  const r = p.r ?? R, h = p.h ?? H, step = p.step ?? STEP, m = r + 1;
  const boxes = near(all, Math.min(p.x, p.x + dx) - m, Math.min(p.z, p.z + dz) - m, Math.max(p.x, p.x + dx) + m, Math.max(p.z, p.z + dz) + m);
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)) / 0.2));
  let landed = false, blocked = false;
  for (let s = 0; s < n; s++) {
    blocked = axis(p, 0, dx / n, boxes, r, h, step) || blocked;
    blocked = axis(p, 2, dz / n, boxes, r, h, step) || blocked;
    p.y += dy / n;
    for (const b of boxes) {
      if (!hits(b, p.x, p.y, p.z, r, h)) continue;
      if (dy <= 0) { p.y = b.max[1]; landed = true; } else p.y = b.min[1] - h - 1e-4;
      p.vy = 0;
    }
  }
  p.onGround = landed;
  return blocked;
}

// ---------- navigácia botov ----------
// mriežka 1×1 m: 1 = prekážka vo výške tela
export function buildGrid(boxes, half) {
  const n = half * 2, g = new Uint8Array(n * n);
  for (const b of boxes) {
    if (!(b.max[1] > 0.3 && b.min[1] < 1.8)) continue;
    const i0 = Math.max(0, Math.floor(b.min[0] + half - 1)), i1 = Math.min(n - 1, Math.ceil(b.max[0] + half));
    const j0 = Math.max(0, Math.floor(b.min[2] + half - 1)), j1 = Math.min(n - 1, Math.ceil(b.max[2] + half));
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const x = i - half + 0.5, z = j - half + 0.5;
      if (x + 0.45 > b.min[0] && x - 0.45 < b.max[0] && z + 0.45 > b.min[2] && z - 0.45 < b.max[2]) g[i * n + j] = 1;
    }
  }
  return { g, n, half };
}

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

// BFS po mriežke; vráti body [x,z] alebo null. Pole predchodcov a front sa recyklujú (na veľkej mape by inak každá cesta alokovala megabajty)
let PREV = new Int32Array(0), QB = new Int32Array(0);
export function findPath({ g, n, half }, x0, z0, x1, z1) {
  const cell = (v) => Math.max(0, Math.min(n - 1, Math.floor(v + half)));
  const s = cell(x0) * n + cell(z0), goal = cell(x1) * n + cell(z1);
  if (g[goal]) return null;
  if (PREV.length !== n * n) { PREV = new Int32Array(n * n); QB = new Int32Array(n * n); }
  const prev = PREV.fill(-1), q = QB;
  prev[s] = s;
  q[0] = s;
  for (let h = 0, t = 1; h < t && prev[goal] === -1; h++) {
    const c = q[h], ci = (c / n) | 0, cj = c % n;
    for (const [di, dj] of DIRS) {
      const i = ci + di, j = cj + dj;
      if (i < 0 || j < 0 || i >= n || j >= n) continue;
      const k = i * n + j;
      if (g[k] || prev[k] !== -1) continue;
      if (di && dj && (g[ci * n + j] || g[i * n + cj])) continue; // nerež rohy
      prev[k] = c;
      q[t++] = k;
    }
  }
  if (prev[goal] === -1) return null;
  const path = [];
  for (let c = goal; c !== s; c = prev[c]) path.push([((c / n) | 0) - half + 0.5, (c % n) - half + 0.5]);
  return path.reverse();
}

// ---------- horda: jedna „mapa vzdialeností“ od hráčov pre všetkých zombíkov naraz ----------
function freeCellNear({ g, n, half }, x, z) {
  const ci = Math.max(0, Math.min(n - 1, Math.floor(x + half))), cj = Math.max(0, Math.min(n - 1, Math.floor(z + half)));
  for (let r = 0; r <= 10; r++) for (let di = -r; di <= r; di++) for (let dj = -r; dj <= r; dj++) {
    if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
    const i = ci + di, j = cj + dj;
    if (i >= 0 && j >= 0 && i < n && j < n && !g[i * n + j]) return i * n + j;
  }
  return -1;
}
// BFS z viacerých zdrojov [[x,z],...]; hráč na streche = najbližšia voľná bunka pod ním
export function flowField(G, sources) {
  const { g, n } = G, dist = new Uint16Array(n * n).fill(65535), q = new Int32Array(n * n);
  let qh = 0, qt = 0;
  for (const [x, z] of sources) { const c = freeCellNear(G, x, z); if (c >= 0 && dist[c]) { dist[c] = 0; q[qt++] = c; } }
  while (qh < qt) {
    const c = q[qh++], ci = (c / n) | 0, cj = c % n, nd = dist[c] + 1;
    for (let k = 0; k < 4; k++) {
      const i = ci + DIRS[k][0], j = cj + DIRS[k][1];
      if (i < 0 || j < 0 || i >= n || j >= n) continue;
      const e = i * n + j;
      if (!g[e] && dist[e] > nd) { dist[e] = nd; q[qt++] = e; }
    }
  }
  return dist;
}
// kam má zombík z (x,z) spraviť ďalší krok: stred susednej bunky bližšie k hráčom, alebo null
export function flowStep({ g, n, half }, dist, x, z) {
  const ci = Math.max(0, Math.min(n - 1, Math.floor(x + half))), cj = Math.max(0, Math.min(n - 1, Math.floor(z + half))), c = ci * n + cj;
  let best = g[c] ? 65535 : dist[c], bi = -1, bj = -1;
  for (const [di, dj] of DIRS) {
    const i = ci + di, j = cj + dj;
    if (i < 0 || j < 0 || i >= n || j >= n || g[i * n + j]) continue;
    if (di && dj && (g[ci * n + j] || g[i * n + cj])) continue;
    const v = dist[i * n + j] + (di && dj ? 0.4 : 0);
    if (v < best) { best = v; bi = i; bj = j; }
  }
  return bi < 0 ? null : [bi - half + 0.5, bj - half + 0.5];
}

// veľké voľné priestranstvá: bunky aspoň 7 krokov od prekážky (vzdialenostná mapa), kam sa dá dôjsť z domova, aspoň 45 m od neho a 35 m od seba
// (titan a skupiny zombíkov sa rodia tu); D = vzdialenosť každej bunky od prekážky (titan chodí len tam, kde D ≥ 2)
export function openSpots(G, home, max = 6) {
  const { g, n, half } = G, D = new Uint16Array(n * n).fill(65535), q = new Int32Array(n * n);
  let qh = 0, qt = 0;
  for (let c = 0; c < n * n; c++) { const i = (c / n) | 0, j = c % n; if (g[c] || !i || !j || i === n - 1 || j === n - 1) { D[c] = 0; q[qt++] = c; } }
  while (qh < qt) {
    const c = q[qh++], ci = (c / n) | 0, cj = c % n, nd = D[c] + 1;
    for (let k = 0; k < 4; k++) { const i = ci + DIRS[k][0], j = cj + DIRS[k][1], e = i * n + j; if (i >= 0 && j >= 0 && i < n && j < n && D[e] > nd) { D[e] = nd; q[qt++] = e; } }
  }
  const F = flowField(G, [home]), cand = [];
  for (let c = 0; c < n * n; c++) if (D[c] >= 7 && F[c] < 65535) cand.push(c);
  cand.sort((a, b) => D[b] - D[a] || a - b);
  const spots = [];
  for (const far of [160, 1e9]) for (const c of cand) { // najprv 45–160 m od domova (horda nebeží minútu), potom hocikde
    if (spots.length >= max) break;
    const p = [((c / n) | 0) - half + 0.5, (c % n) - half + 0.5], d = Math.hypot(p[0] - home[0], p[1] - home[1]);
    if (d >= 45 && d <= far && spots.every((o) => Math.hypot(o[0] - p[0], o[1] - p[1]) >= 35)) spots.push(p);
  }
  return { spots, D };
}

// body na prstenci okolo domova po n smeroch (0 = sever = −z, ďalej v smere hodinových ručičiek): aspoň 2 m od prekážky (D z openSpots),
// dosiahnuteľné pešo; v každom smere najviac `per` bodov aspoň 12 m od seba, najďalej od domova prvé. Smery útoku hordy a obchádzky okolo základne.
export function ringSpots(G, D, home, r0, r1, n = 8, per = 4) {
  const { g, n: N, half } = G, F = flowField(G, [home]), out = Array.from({ length: n }, () => []), cand = [];
  for (let c = 0; c < N * N; c++) {
    if (g[c] || D[c] < 2 || F[c] === 65535) continue;
    const x = ((c / N) | 0) - half + 0.5, z = (c % N) - half + 0.5, dx = x - home[0], dz = z - home[1], d = Math.hypot(dx, dz);
    if (d < r0 || d > r1 || Math.abs(x) > half - 8 || Math.abs(z) > half - 8) continue;
    cand.push([x, z, d, ((Math.round(Math.atan2(dx, -dz) / ((2 * Math.PI) / n)) % n) + n) % n, c]);
  }
  cand.sort((a, b) => b[2] - a[2] || a[4] - b[4]); // pri zhode podľa bunky, aby to vyšlo u oboch hráčov rovnako
  for (const [x, z, , s] of cand) { const L = out[s]; if (L.length < per && L.every((p) => Math.hypot(p[0] - x, p[1] - z) >= 12)) L.push([x, z]); }
  return out;
}

export function randomFree({ g, n, half }) {
  for (let i = 0; i < 500; i++) { const c = (Math.random() * n * n) | 0; if (!g[c]) return [((c / n) | 0) - half + 0.5, (c % n) - half + 0.5]; }
  return [0, 0];
}