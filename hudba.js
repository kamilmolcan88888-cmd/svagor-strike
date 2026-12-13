// hudba.js – soundtrack Kuzmice Survival Z. Skladá sa tu: akordy, hlavná téma a nástroje (syntéza vo Web Audio, žiadne súbory).
// Hra volá mood('menu' | 'calm' | 'tension' | 'fight' | 'boss' | 'evac'); hudba prejde na novú náladu na začiatku taktu a vrstvy sa prelínajú.
// Nahrané skladby: súbor v hudba/ (napr. boj.mp3) zapísaný v hudba/zoznam.json nahradí hudbu z kódu pre svoju náladu (zadania sú v hudba/PROMPTY.md).
export const FILES = { menu: 'menu', pokoj: 'calm', napatie: 'tension', boj: 'fight', boss: 'boss', evakuacia: 'evac' }; // názov súboru → nálada
const hz = (m) => 440 * 2 ** ((m - 69) / 12); // MIDI číslo → Hz

// akordy v d mol (MIDI čísla, prvý tón je bas)
const Dm = [50, 57, 62, 65], C = [48, 55, 60, 64], Bb = [46, 53, 58, 62], A = [45, 52, 57, 61], Gm = [43, 50, 55, 58], Eb = [51, 58, 63, 67];
// hlavná téma: 8 taktov po 4 dobách, [tón, dĺžka v dobách]
export const THEME = [[69, 2], [74, 1], [77, 1], [76, 3], [72, 1], [74, 1], [69, 1], [70, 1], [67, 1], [69, 4],
  [69, 1], [74, 1], [77, 1], [81, 1], [79, 2], [77, 1], [76, 1], [77, 1], [74, 1], [76, 1], [73, 1], [74, 4]];
// nálady: tempo, akordy po taktoch, hlasitosť vrstiev, vzor basy, hustota ostinata, bicie
const MOODS = {
  menu: { bpm: 70, prog: [Dm, C, Bb, A, Dm, Gm, A, Dm], pad: 0.9, theme: 1, bass: 0.5, choir: 0.25, bassPat: 'whole' },
  calm: { bpm: 58, prog: [Dm, C, Bb, A, Dm, Gm, A, Dm], pad: 0.9, choir: 0.55, bass: 0.45, theme: 0.28, bassPat: 'whole' }, // téma potichu a pomaly
  tension: { bpm: 96, prog: [Dm, Eb, Dm, A], pad: 0.6, ost: 0.55, tick: 0.9, bass: 0.7, bassPat: 'pulse', ostPat: 8 },
  fight: { bpm: 126, prog: [Dm, Bb, C, A], pad: 0.45, ost: 0.9, drums: 1, bass: 1, stab: 0.6, bassPat: 'drive', ostPat: 16, beat: 'rock' },
  boss: { bpm: 132, prog: [Dm, Eb, Dm, Eb, Bb, A, Bb, A], choir: 1, ost: 0.9, drums: 1, bass: 1, taiko: 1, bassPat: 'eighth', ostPat: 16, beat: 'heavy' },
  evac: { bpm: 138, prog: [Dm, C, Bb, A, Dm, Gm, A, Dm], pad: 0.55, ost: 0.85, drums: 1, bass: 1, theme: 0.85, bassPat: 'eighth', ostPat: 16, beat: 'four' },
};
const BASS = { whole: [[0], 'bar'], pulse: [[0, 8], 7], drive: [[0, 3, 6, 8, 10, 11, 14], 2.5], eighth: [[0, 2, 4, 6, 8, 10, 12, 14], 1.7] }; // [16-tiny, dĺžka v 16-tinách]
const BEATS = {
  rock: { kick: [0, 7, 8, 10], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14] },
  heavy: { kick: [0, 3, 8, 11], snare: [4, 12], hat: [2, 6, 10, 14], taiko: [0, 8] },
  four: { kick: [0, 4, 8, 12], snare: [4, 12], hat: [2, 6, 10, 14] },
};
const LAYERS = ['pad', 'choir', 'bass', 'ost', 'drums', 'stab', 'tick', 'taiko', 'theme'];
const SEND = { pad: 0.55, choir: 0.7, bass: 0.08, ost: 0.25, drums: 0.12, stab: 0.3, tick: 0.2, taiko: 0.35, theme: 0.6 }; // koľko ide do dozvuku

export function createMusic(AC) {
  const out = AC.createGain(), duck = AC.createGain(), dry = AC.createGain(), verb = AC.createConvolver(), wet = AC.createGain();
  out.gain.value = 0.5; wet.gain.value = 0.8;
  dry.connect(duck); verb.connect(wet).connect(duck); duck.connect(out).connect(AC.destination);
  const sr = AC.sampleRate, len = Math.floor(sr * 2.4), ir = AC.createBuffer(2, len, sr), noise = AC.createBuffer(1, sr, sr);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2.6; } // dozvuk veľkej sály
  verb.buffer = ir;
  const nd = noise.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  const bus = {}; // každá vrstva má vlastnú hlasitosť, nálady ju plynulo menia
  for (const L of LAYERS) { const g = AC.createGain(), s = AC.createGain(); g.gain.value = 0; s.gain.value = SEND[L]; g.connect(dry); g.connect(s).connect(verb); bus[L] = g; }

  const o = (type, f, t, end) => { const x = AC.createOscillator(); x.type = type; x.frequency.setValueAtTime(f, t); x.start(t); x.stop(end); return x; };
  const nz = (t, end) => { const s = AC.createBufferSource(); s.buffer = noise; s.start(t, Math.random() * 0.5); s.stop(end); return s; };
  const fl = (type, f, q = 0.7) => { const x = AC.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = q; return x; };
  // obálka: nábeh a, drží do d, doznie za r
  const env = (dest, t, a, peak, d, r) => { const g = AC.createGain(), h = t + Math.max(a, d); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.setValueAtTime(peak, h); g.gain.exponentialRampToValueAtTime(0.0001, h + r); g.connect(dest); return g; };
  const I = { // nástroje
    pad(m, t, d) { const f = fl('lowpass', 1000), end = t + d + 1.5; f.connect(env(bus.pad, t, 1.1, 0.03, d, 1.4)); for (const c of [-8, 8]) { const x = o('sawtooth', hz(m), t, end); x.detune.value = c; x.connect(f); } o('triangle', hz(m - 12), t, end).connect(f); },
    choir(m, t, d) { const g = env(bus.choir, t, 1.3, 0.06, d, 1.6), end = t + d + 1.7, x = o('sawtooth', hz(m), t, end), v = o('sine', 4.6, t, end), vg = AC.createGain(); vg.gain.value = 12; v.connect(vg).connect(x.detune); for (const [f, q] of [[700, 6], [1150, 7], [2500, 9]]) x.connect(fl('bandpass', f, q)).connect(g); }, // „ááá“: tri formanty
    bass(m, t, d) { const g = env(bus.bass, t, 0.008, 0.2, d * 0.6, 0.15), f = fl('lowpass', 240, 2), end = t + d + 0.3; f.connect(g); o('sawtooth', hz(m - 12), t, end).connect(f); o('sine', hz(m - 12), t, end).connect(g); },
    ost(m, t) { const f = fl('lowpass', 2000); f.connect(env(bus.ost, t, 0.004, 0.05, 0.02, 0.15)); o('sawtooth', hz(m), t, t + 0.25).connect(f); },
    stab(ch, t) { const f = fl('lowpass', 3000, 1.2); f.frequency.setValueAtTime(3000, t); f.frequency.exponentialRampToValueAtTime(450, t + 0.3); f.connect(env(bus.stab, t, 0.004, 0.045, 0.06, 0.35)); for (const m of ch) for (const c of [-10, 10]) { const x = o('sawtooth', hz(m + 12), t, t + 0.5); x.detune.value = c; x.connect(f); } },
    theme(m, t, d) { o('sine', hz(m), t, t + d + 1.3).connect(env(bus.theme, t, 0.005, 0.09, 0.04, d + 1)); o('triangle', hz(m + 12), t, t + 0.9).connect(env(bus.theme, t, 0.003, 0.022, 0.02, 0.6)); }, // sklenené piano
    kick(t) { const x = o('sine', 150, t, t + 0.45); x.frequency.exponentialRampToValueAtTime(42, t + 0.12); x.connect(env(bus.drums, t, 0.002, 0.75, 0.02, 0.33)); nz(t, t + 0.02).connect(fl('highpass', 2500)).connect(env(bus.drums, t, 0.001, 0.08, 0.002, 0.01)); },
    snare(t, soft) { const k = soft ? 0.4 : 1; nz(t, t + 0.25).connect(fl('bandpass', 1900, 0.8)).connect(env(bus.drums, t, 0.002, 0.3 * k, 0.01, 0.17)); o('triangle', 185, t, t + 0.15).connect(env(bus.drums, t, 0.002, 0.16 * k, 0.01, 0.09)); },
    hat(t, open) { nz(t, t + 0.3).connect(fl('highpass', 7500)).connect(env(bus.drums, t, 0.001, open ? 0.06 : 0.045, 0.004, open ? 0.22 : 0.045)); },
    taiko(t) { const x = o('sine', 92, t, t + 0.9); x.frequency.exponentialRampToValueAtTime(46, t + 0.3); x.connect(env(bus.taiko, t, 0.003, 0.65, 0.03, 0.7)); nz(t, t + 0.3).connect(fl('lowpass', 420)).connect(env(bus.taiko, t, 0.002, 0.3, 0.01, 0.2)); },
    tick(t, acc) { o('square', acc ? 2100 : 1700, t, t + 0.04).connect(fl('highpass', 2500)).connect(env(bus.tick, t, 0.001, acc ? 0.05 : 0.025, 0.002, 0.03)); },
  };

  const ONSET = {}; // doba → tón témy
  { let b = 0; for (const n of THEME) { ONSET[b] = n; b += n[1]; } }
  let cur = 'menu', want = 'menu', bar = 0, step = 0, nextT = AC.currentTime + 0.1, tp = null, trackFor = '';
  // nahrané skladby: nálada → { url, len (dĺžka slučky), buf }. Dekóduje sa až pri jej nálade a v pamäti je len tá, čo hrá (telefóny).
  const tracks = {}, useTrack = (m) => !!tracks[m] && !tracks[m].fail;
  async function trackStart(m) {
    const k = tracks[m];
    if (!k.buf) try { k.buf = await AC.decodeAudioData(await (await fetch(k.url)).arrayBuffer()); k.len ||= k.buf.duration; } catch { k.fail = true; setLayers(AC.currentTime); return; } // nenačíta sa → hrá hudba z kódu
    if (cur !== m || tp) return; // medzitým sa nálada zmenila
    const g = AC.createGain();
    g.gain.setValueAtTime(0, AC.currentTime); g.gain.setTargetAtTime(0.9, AC.currentTime, 0.6); g.connect(duck);
    tp = { m, g, k, next: AC.currentTime + 0.05 };
    loopTick();
  }
  function loopTick() { // ďalšie kolo začne presne na konci slučky, chvost predošlého (dozvuk) doznie cez neho
    while (tp && tp.next < AC.currentTime + 1) { const s = AC.createBufferSource(); s.buffer = tp.k.buf; s.connect(tp.g); s.start(tp.next); tp.next += tp.k.len; }
  }
  function trackTo() {
    if (trackFor === cur) return;
    trackFor = cur;
    if (tp) { const g = tp.g; g.gain.setTargetAtTime(0, AC.currentTime, 0.7); setTimeout(() => g.disconnect(), 5000); tp = null; }
    for (const k in tracks) if (k !== cur) tracks[k].buf = null; // uvoľniť pamäť
    if (useTrack(cur)) trackStart(cur);
  }
  const setLayers = (t) => { for (const L of LAYERS) bus[L].gain.setTargetAtTime(useTrack(cur) ? 0 : MOODS[cur][L] || 0, t, 0.7); trackTo(); };
  setLayers(nextT);
  function play(t) { // jedna 16-tina
    if (step === 0 && want !== cur) { cur = want; bar = 0; setLayers(t); }
    const M = MOODS[cur], s16 = 60 / M.bpm / 4, ch = M.prog[bar % M.prog.length];
    if (useTrack(cur)) { nextT += s16; step = (step + 1) % 16; if (!step) bar++; return; } // hrá nahrávka: noty z kódu netreba
    if (step === 0) {
      if (M.pad) for (const m of ch.slice(1)) I.pad(m, t, s16 * 16);
      if (M.choir) for (const m of ch.slice(1, 3)) I.choir(m, t, s16 * 16);
      if (M.stab) I.stab(ch.slice(1), t);
    }
    if (M.stab && step === 10 && bar % 2) I.stab(ch.slice(1), t);
    if (M.bass) { const [st, l] = BASS[M.bassPat]; if (st.includes(step)) I.bass(ch[0], t, l === 'bar' ? s16 * 16 : s16 * l); }
    if (M.ost && step % (16 / M.ostPat) === 0) I.ost([ch[1], ch[2], ch[3], ch[2]][(step / (16 / M.ostPat)) % 4] + 12, t);
    if (M.tick && step % 2 === 0) I.tick(t, step % 8 === 0);
    if (M.beat) {
      const B = BEATS[M.beat], fill = bar % 4 === 3 && step >= 12 && M.beat !== 'four'; // každý 4. takt víriť na malý bubon
      if (B.kick.includes(step)) I.kick(t);
      if (B.snare.includes(step) || fill) I.snare(t, !B.snare.includes(step));
      if (B.hat.includes(step)) I.hat(t, step === 14);
      if (M.taiko && B.taiko?.includes(step)) I.taiko(t);
    }
    if (M.theme && step % 4 === 0) { const n = ONSET[(bar % 8) * 4 + step / 4]; if (n) I.theme(n[0], t, n[1] * s16 * 4); }
    nextT += s16; step = (step + 1) % 16;
    if (!step) bar++;
  }
  setInterval(() => { const t = AC.currentTime; if (nextT < t) nextT = t + 0.05; while (nextT < t + 0.2) play(nextT); loopTick(); }, 40); // plánuje 0,2 s dopredu
  return {
    mood(m) { if (MOODS[m]) want = m; },
    volume(v) { out.gain.setTargetAtTime(v, AC.currentTime, 0.3); },
    duck(on, k = 0.45) { duck.gain.setTargetAtTime(on ? k : 1, AC.currentTime, 0.25); }, // stíši sa, keď niekto hovorí (alebo pri repráku)
    async load(base) { // zoznam nahraných skladieb: ["boj.mp3"] alebo [{ f: "boj.mp3", len: 60.95 }]; čo chýba, hrá hudba z kódu
      let list = [];
      try { list = await (await fetch(base + 'zoznam.json')).json(); } catch { return; }
      for (const e of list) { const f = String(e?.f ?? e), m = FILES[f.replace(/\.\w+$/, '')]; if (m) tracks[m] = { url: base + f, len: +e?.len || 0, buf: null }; }
      trackFor = ''; setLayers(AC.currentTime);
    },
    get current() { return cur; },
    get tracks() { return Object.keys(tracks).filter(useTrack); },
    get playing() { return tp ? tp.m : null; }, // ktorá nahrávka práve hrá
  };
}
