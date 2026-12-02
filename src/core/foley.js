// Hollowbound's own sounds, made rather than bleeped: every voice here is a little physical model (struck oak and iron,
// cast bells, parchment, liquid, a throat with formants) rendered once into a buffer of samples and then played like a
// recording. No Web Audio in this file: plain arithmetic on Float32Arrays, so `node tools/check_sounds.mjs` renders the
// very same sounds to WAV files and measures them.
//   render(name, variant)   -> Float32Array at SR, or null for an unknown name (variants differ a little, like takes)
//   FOLEY[name]             -> { n: takes, lv: peak level }
//   impulse(kind)           -> [left, right]: the room a sound rings in ('open' | 'hall' | 'cave')
// The palette, so the game keeps one voice: interface = dry oak and parchment; coin and steel = small inharmonic iron;
// omens = a cast bell in D; magic = breath, glass and throats; nothing is a bare sine or square beep.
export const SR = 44100;
const TAU = Math.PI * 2;

let R = Math.random;                                   // the seeded generator of the sound being rendered
function seeded(seed) { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
const rr = (a, b) => a + R() * (b - a);
const N = (sec) => Math.max(1, Math.round(sec * SR));
const buf = (sec) => new Float32Array(N(sec));

// ------------------------------------------------------------------ the bench
function white(sec) { const x = buf(sec); for (let i = 0; i < x.length; i++) x[i] = R() * 2 - 1; return x; }

/** A biquad whose corner glides from f0 to f1 over the buffer: 'lp' | 'hp' | 'bp'. */
function filt(x, type, f0, f1 = f0, q = 0.707) {
  const n = x.length, y = new Float32Array(n), k = Math.log(f1 / f0) / n;
  let b0 = 0, b1 = 0, b2 = 0, a1 = 0, a2 = 0, z1 = 0, z2 = 0;
  for (let i = 0; i < n; i++) {
    if ((i & 31) === 0) {
      const f = Math.min(SR * 0.45, Math.max(15, f0 * Math.exp(k * i))), w = TAU * f / SR, c = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al;
      if (type === 'lp') { b0 = (1 - c) / 2 / a0; b1 = (1 - c) / a0; b2 = b0; } else if (type === 'hp') { b0 = (1 + c) / 2 / a0; b1 = -(1 + c) / a0; b2 = b0; } else { b0 = al / a0; b1 = 0; b2 = -al / a0; }
      a1 = -2 * c / a0; a2 = (1 - al) / a0;
    }
    const s = x[i], o = b0 * s + z1; z1 = b1 * s - a1 * o + z2; z2 = b2 * s - a2 * o; y[i] = o;
  }
  return y;
}
/** Attack `a` seconds, then a decay that is 60 dB down after `d` seconds (in place). */
function env(x, a = 0.002, d = x.length / SR) {
  const na = Math.max(1, N(a)), k = Math.exp(-Math.log(1000) / (d * SR)); let g = 1;
  for (let i = 0; i < x.length; i++) { if (i < na) x[i] *= i / na; else { x[i] *= g; g *= k; } }
  return x;
}
/** A single swell and fall, its crest at `at` (0..1) of the length (in place). */
function hump(x, at = 0.5) {
  const n = x.length, e = Math.log(0.5) / Math.log(Math.min(0.95, Math.max(0.05, at)));
  for (let i = 0; i < n; i++) x[i] *= Math.sin(Math.PI * Math.pow(i / n, e)) ** 2;
  return x;
}
function gain(x, g) { for (let i = 0; i < x.length; i++) x[i] *= g; return x; }
function reverse(x) { return x.reverse(); }
function drive(x, d) { const k = 1 / Math.tanh(d); for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * d) * k; return x; }
function mix(out, x, at = 0, g = 1) { const o = Math.round(at * SR), n = Math.min(x.length, out.length - o); for (let i = 0; i < n; i++) out[o + i] += x[i] * g; return out; }
/** Bring a layer to a peak of 1, so the levels in a stack mean what they say. */
function nz(x) { let p = 0; for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]); if (a > p) p = a; } return p > 0 ? gain(x, 1 / p) : x; }
function stack(sec, ...layers) { const o = buf(sec); for (const [x, at, g] of layers) mix(o, nz(x), at || 0, g ?? 1); return o; }
/** Tremble: the amplitude follows a sine (or a hard on/off buzz) at `hz`. */
function am(x, hz, depth = 1, hard = false) {
  const ph = R() * TAU;
  for (let i = 0; i < x.length; i++) { const s = Math.sin(ph + TAU * hz * i / SR), m = hard ? (s > 0 ? 1 : 0) : 0.5 + 0.5 * s; x[i] *= 1 - depth + depth * m; }
  return x;
}
/** Paper, gravel, embers: the level jumps about `rate` times a second. */
function crumple(x, rate) {
  let g = 0, tg = 1, left = 0;
  for (let i = 0; i < x.length; i++) { if (left-- <= 0) { tg = Math.pow(R(), 2.5); left = (-Math.log(1 - R() * 0.999) * SR / rate) | 0; } g += (tg - g) * 0.25; x[i] *= g; }
  return x;
}
/** An oscillator gliding from f0 to f1. jit: random wander of the pitch, vib: vibrato depth. */
function osc(sec, f0, f1 = f0, wave = 'sine', { jit = 0, vib = 0, vibHz = 5.5 } = {}) {
  const n = N(sec), x = new Float32Array(n), k = Math.log(f1 / f0) / n; let ph = 0, j = 0, jt = 0;
  for (let i = 0; i < n; i++) {
    if (jit && (i & 255) === 0) jt = (R() * 2 - 1) * jit;
    j += (jt - j) * 0.01;
    ph += f0 * Math.exp(k * i) * (1 + j + (vib ? vib * Math.sin(TAU * vibHz * i / SR) : 0)) / SR; ph -= Math.floor(ph);
    x[i] = wave === 'sine' ? Math.sin(TAU * ph) : wave === 'saw' ? 2 * ph - 1 : wave === 'pulse' ? (ph < 0.3 ? 1 : -1) : 4 * Math.abs(ph - 0.5) - 1;
  }
  return x;
}
/** Two-operator FM: glassy, bell-like, never a plain tone. */
function fm(sec, f0, f1, ratio, i0, i1) {
  const n = N(sec), x = new Float32Array(n), k = Math.log(f1 / f0) / n; let pc = 0, pm = 0;
  for (let i = 0; i < n; i++) { const f = f0 * Math.exp(k * i); pc += f / SR; pm += f * ratio / SR; x[i] = Math.sin(TAU * pc + (i0 + (i1 - i0) * i / n) * Math.sin(TAU * pm)); }
  return x;
}
/** A struck body: partials [ratio, level, seconds to die away] over the pitch f. twin: each partial doubled a hair apart (a bell's warble). */
function modal(sec, f, parts, { det = 0.004, twin = 0 } = {}) {
  const n = N(sec), x = new Float32Array(n);
  for (const [ratio, amp, t60] of parts) {
    for (let d = twin ? -1 : 0; d <= (twin ? 1 : 0); d += 2) {
      const fr = f * ratio * (1 + (R() * 2 - 1) * det + d * twin); if (fr > SR * 0.45) continue;
      const w = TAU * fr / SR, k = Math.exp(-Math.log(1000) / (t60 * SR)), m = Math.min(n, N(t60 * 1.15)), a = twin ? amp * 0.6 : amp; let g = 1;
      for (let i = 0; i < m; i++) { x[i] += a * g * Math.sin(w * i); g *= k; }
    }
  }
  return x;
}
/** The tick of whatever did the striking. */
const click = (sec, f, q = 1.2) => env(filt(white(sec), 'bp', f, f, q), 0.0004, sec);
/** A plucked string (Karplus and Strong): what stands in until the harpsichord samples arrive. */
function ks(sec, f, bright = 0.6) {
  const n = N(sec), x = new Float32Array(n), L = Math.max(2, Math.round(SR / f)), d = new Float32Array(L); let lp = 0;
  for (let i = 0; i < L; i++) { lp += ((R() * 2 - 1) - lp) * (0.25 + 0.75 * bright); d[i] = lp; }
  const loss = Math.pow(0.001, 1 / (f * Math.max(0.2, sec * 0.9)));   // per trip round the string
  for (let i = 0, p = 0; i < n; i++) { const q = p + 1 === L ? 0 : p + 1, y = d[p]; x[i] = y; d[p] = (y * 0.52 + d[q] * 0.48) * loss; p = q; }
  return x;
}
/** A throat: a buzzing source (with breath) through formants [f, q, level, f at the end]. rough: a growl's rattle in Hz. */
function throat(sec, f0, f1, forms, { jit = 0.012, vib = 0, vibHz = 6, rough = 0, breath = 0.12 } = {}) {
  const s = osc(sec, f0, f1, 'saw', { jit, vib, vibHz });
  if (breath) mix(s, white(sec), 0, breath);
  if (rough) am(s, rough * rr(0.9, 1.1), 0.75);
  const o = new Float32Array(s.length);
  for (const [f, q, g, fe] of forms) mix(o, filt(s, 'bp', f, fe || f, q), 0, g);
  return o;
}
/** Scattered little rings between two pitches: frost, sparks, glitter. */
function sparkles(sec, count, lo, hi, t60 = 0.12) {
  const o = buf(sec + t60);
  for (let j = 0; j < count; j++) { const f = lo * Math.pow(hi / lo, R()), d = t60 * rr(0.5, 1.2); mix(o, modal(d, f, [[1, 1, d], [2.71, 0.35, d * 0.6], [4.3, 0.15, d * 0.4]]), rr(0, sec), rr(0.3, 1)); }
  return o;
}
/** Bubbles through liquid: short chirps that rise. */
function bubbles(sec, count, lo, hi) {
  const o = buf(sec + 0.1);
  for (let j = 0; j < count; j++) { const f = rr(lo, hi), d = rr(0.045, 0.085); mix(o, hump(osc(d, f, f * rr(1.5, 2.1)), 0.35), (j + R() * 0.7) * sec / count, rr(0.5, 1)); }
  return o;
}

// ------------------------------------------------------------------ materials
const scale = (set, t, a = 1) => set.map(([r, g, d]) => [r, g * a, d * t]);
const OAK = [[1, 1, 0.045], [2.38, 0.5, 0.03], [3.85, 0.3, 0.02], [5.6, 0.15, 0.012]];                    // a small block of oak
const BONE = [[1, 1, 0.04], [2.6, 0.5, 0.026], [4.3, 0.25, 0.016]];                                       // hollow, dry
const IRON = [[1, 1, 1], [2.32, 0.6, 0.8], [3.86, 0.45, 0.6], [5.14, 0.3, 0.45], [6.9, 0.2, 0.3], [9.1, 0.12, 0.2]];
const STEEL = [[1, 1, 1], [1.52, 0.7, 0.85], [2.05, 0.55, 0.66], [2.87, 0.4, 0.5], [3.6, 0.25, 0.34]];    // a blade's ring
const COIN = [[1, 1, 1], [1.47, 0.7, 0.6], [2.09, 0.5, 0.45], [2.83, 0.3, 0.3]];
const SKIN = [[1, 1, 1], [1.59, 0.5, 0.5], [2.14, 0.35, 0.35], [2.3, 0.3, 0.3], [2.65, 0.2, 0.22]];       // a drum head
// a cast bell: hum, prime, tierce (the minor third that makes a bell mournful), quint, nominal and the crown above
const BELL = [[0.5, 0.45, 1], [1, 1, 0.75], [1.183, 0.5, 0.6], [1.506, 0.35, 0.5], [2, 0.6, 0.42], [2.514, 0.25, 0.3], [2.662, 0.2, 0.28], [3.011, 0.18, 0.22], [4.166, 0.12, 0.16], [5.433, 0.08, 0.12], [6.796, 0.05, 0.09]];
const AH = [[800, 8, 1], [1150, 9, 0.6], [2900, 10, 0.25]], OH = [[450, 7, 1], [800, 8, 0.5], [2830, 10, 0.15]];
const D3 = 146.83, D4 = 293.66, A4 = 440, D5 = 587.33;

const bell = (sec, f, a = 1) => stack(sec, [modal(sec, f, scale(BELL, sec, a), { twin: 0.0012 }), 0, 1], [click(0.012, f * 6, 0.8), 0, 0.25]);
const knock = (f, set = OAK, t = 1) => modal(0.3 * t, f, scale(set, t));
const drum = (f) => stack(0.5, [env(osc(0.42, f * 1.7, f), 0.002, 0.4), 0, 1], [modal(0.3, f * 1.9, scale(SKIN, 0.22)), 0, 0.5], [env(filt(white(0.03), 'lp', 1900, 700), 0.001, 0.03), 0, 0.5]);
const thump = (f = 100, sec = 0.26) => stack(sec + 0.02, [env(osc(sec, f, f * 0.36), 0.002, sec), 0, 1], [env(filt(white(sec * 0.8), 'lp', 650, 90), 0.002, sec * 0.8), 0, 0.7]);
const horn = (sec, f) => env(filt(osc(sec, f * 0.985, f, 'saw', { vib: 0.004 }), 'lp', 420, 2300, 1.2), 0.035, sec * 1.6);

// ------------------------------------------------------------------ the sounds
const S = {
  // --- the interface: oak, parchment, a quill
  ui_click: () => stack(0.07, [knock(rr(860, 960)), 0, 1], [click(0.004, 3200), 0, 0.5]),
  ui_open: () => stack(0.2, [hump(crumple(filt(white(0.16), 'bp', 900, 3800, 1.1), 90), 0.6), 0, 1], [knock(rr(700, 780)), 0.15, 0.35]),
  ui_close: () => stack(0.22, [hump(crumple(filt(white(0.13), 'bp', 3200, 800, 1.1), 90), 0.35), 0, 1], [env(osc(0.07, 125, 70), 0.002, 0.07), 0.1, 0.9], [env(filt(white(0.04), 'lp', 700, 250), 0.002, 0.04), 0.1, 0.5]),
  ui_error: () => stack(0.3, [filt(knock(rr(200, 220), OAK, 2), 'lp', 1400), 0, 1], [filt(knock(rr(172, 186), OAK, 2.2), 'lp', 1200), 0.11, 0.9]),
  equip: () => stack(0.3, [hump(filt(crumple(white(0.12), 220), 'bp', 700, 1100, 2), 0.4), 0, 0.8], [modal(0.25, rr(2300, 2700), scale(IRON, 0.22)), 0.06, 0.55], [click(0.004, 4200), 0.06, 0.4]),
  chat: () => stack(0.16, [hump(filt(crumple(white(0.07), 320), 'bp', 2600, 4200, 2.5), 0.3), 0, 1], [hump(filt(crumple(white(0.06), 320), 'bp', 3600, 2800, 2.5), 0.4), 0.075, 0.7]),
  shout: () => stack(0.6, [horn(0.17, D4), 0, 0.8], [horn(0.36, A4), 0.15, 1]),
  warn: () => stack(0.75, [drum(rr(60, 64)), 0, 0.75], [drum(rr(56, 60)), 0.17, 1], [modal(0.3, 760, scale(IRON, 0.25)), 0.17, 0.12]),
  // --- spoils
  coin: () => {
    const o = buf(0.5); let t = 0;
    for (let j = 2 + ((R() * 2) | 0); j > 0; j--) { mix(o, modal(0.3, rr(3600, 5400), scale(COIN, rr(0.14, 0.24))), t, rr(0.5, 1)); mix(o, click(0.003, 6000, 1), t, 0.4); t += rr(0.035, 0.09); }
    return o;
  },
  loot: () => stack(0.3, [env(filt(white(0.07), 'lp', 900, 300), 0.003, 0.06), 0, 1], [env(osc(0.06, 150, 80), 0.002, 0.06), 0, 0.6], [modal(0.25, rr(1750, 2050), scale(IRON, 0.2)), 0.02, 0.35]),
  loot_rare: () => {
    const o = buf(1.1);
    [1174.7, 1396.9, 1760, 2349.3, 1760, 2349.3].forEach((f, i) => mix(o, modal(0.6, f, [[1, 1, 0.55], [2.76, 0.3, 0.28], [5.4, 0.12, 0.13]]), 0.05 + i * 0.07 + rr(0, 0.02), rr(0.5, 1)));
    return mix(o, hump(filt(white(0.7), 'hp', 6500), 0.3), 0, 0.12);
  },
  potion: () => {
    const o = buf(0.6);
    mix(o, env(osc(0.05, 1100, 420), 0.001, 0.05), 0, 0.8); mix(o, click(0.01, 1800, 1.5), 0, 0.6);
    for (let j = 0; j < 3; j++) { const t = 0.1 + j * 0.12 + rr(-0.01, 0.01), f = rr(250, 320) * (1 + j * 0.13); mix(o, hump(osc(0.085, f, f * 1.9), 0.4), t, 0.7); mix(o, hump(filt(white(0.085), 'bp', 700, 1200, 3), 0.4), t, 0.3); }
    return o;
  },
  // --- omens: one bell, in D
  bell: () => bell(2.6, 220),
  levelup: () => stack(3.4, [reverse(env(filt(white(0.5), 'bp', 2400, 300, 1.5), 0.002, 0.5)), 0, 0.25], [env(osc(0.9, 74, 32), 0.003, 0.9), 0.5, 0.7], [bell(2.8, D3), 0.5, 1], [bell(1.6, D4, 0.6), 0.5, 0.3]),
  die: () => stack(3.0, [bell(2.8, D3 / 2 * 1.5), 0.05, 1], [thump(85, 0.3), 0.3, 0.5], [env(filt(osc(1.3, 110, 46, 'saw', { jit: 0.01 }), 'lp', 420, 160), 0.05, 1.3), 0, 0.3]),
  // --- steel, wood, air
  swing: () => hump(filt(white(0.15), 'bp', 2800, 700, 2), 0.3),
  whoosh: () => stack(0.34, [hump(filt(white(0.32), 'bp', 1400, 260, 1.6), 0.3), 0, 1], [hump(osc(0.24, 120, 55, 'tri'), 0.3), 0, 0.3]),
  hit: () => stack(0.12, [env(filt(white(0.08), 'lp', 2200, 400), 0.001, 0.08), 0, 1], [env(osc(0.1, 170, 60), 0.001, 0.1), 0, 0.8]),
  thud: () => { const o = stack(0.34, [thump(105, 0.27), 0, 1]); for (let j = 0; j < 3; j++) mix(o, knock(rr(300, 620), OAK, 1.4), rr(0.03, 0.15), rr(0.05, 0.12)); return o; },
  hit_heavy: () => stack(0.36, [S.hit(), 0, 0.8], [S.thud(), 0, 1]),
  critping: () => stack(0.55, [modal(0.5, rr(2900, 3300), scale(STEEL, 0.45)), 0, 1], [hump(filt(white(0.07), 'bp', 5000, 9000, 2), 0.3), 0, 0.35]),
  crit: () => stack(0.55, [S.hit(), 0, 1], [S.critping(), 0, 0.25]),
  shoot: () => stack(0.26, [filt(ks(0.22, rr(150, 185), 0.7), 'hp', 120), 0, 1], [hump(filt(white(0.09), 'bp', 2600, 1200, 2.5), 0.2), 0, 0.5]),
  block: () => stack(0.42, [modal(0.4, rr(1050, 1250), scale(IRON, 0.36)), 0, 1], [click(0.006, 3800), 0, 0.7]),
  explode: () => {
    const o = stack(1.0, [env(osc(0.7, 95, 28), 0.003, 0.7), 0, 1], [env(filt(white(0.8), 'lp', 1500, 70), 0.003, 0.8), 0, 0.8]);
    for (let j = 0; j < 7; j++) mix(o, filt(knock(rr(220, 700), OAK, 1.7), 'lp', 2400), rr(0.08, 0.6), rr(0.1, 0.3));
    return drive(o, 1.5);
  },
  dash: () => stack(0.22, [hump(filt(white(0.2), 'bp', 900, 4800, 1.4), 0.7), 0, 1], [env(filt(white(0.05), 'lp', 520, 200), 0.002, 0.05), 0.02, 0.8]),
  rope: () => { const src = am(osc(0.14, rr(40, 52), rr(30, 38), 'pulse', { jit: 0.2 }), 9, 0.5); return hump(stack(0.14, [filt(src, 'bp', 480, 440, 9), 0, 1], [filt(src, 'bp', 1250, 1150, 12), 0, 0.6]), 0.4); },
  door: () => thump(74, 0.3),
  gate: () => { const o = stack(0.9, [hump(filt(osc(0.8, 70, 52, 'saw', { jit: 0.03 }), 'bp', 900, 400, 6), 0.4), 0, 1]); for (let j = 0; j < 6; j++) mix(o, modal(0.12, rr(1400, 3200), scale(IRON, 0.1)), rr(0, 0.7), rr(0.08, 0.2)); return o; },
  // --- bodies
  jump: () => stack(0.15, [hump(filt(crumple(white(0.09), 300), 'bp', 600, 1700, 1.2), 0.35), 0, 1], [env(filt(white(0.12), 'lp', 420, 180), 0.02, 0.1), 0, 0.7]),
  land: () => stack(0.15, [env(osc(0.13, 100, 42), 0.002, 0.12), 0, 1], [env(filt(white(0.1), 'lp', 900, 150), 0.002, 0.1), 0, 0.7]),
  step: () => env(filt(white(0.05), 'lp', 800, 220), 0.002, 0.05),
  hurt: () => stack(0.2, [env(throat(0.17, rr(150, 172), 104, [[620, 5, 1], [1050, 6, 0.5], [2400, 8, 0.15]], { breath: 0.3, jit: 0.02 }), 0.008, 0.16), 0, 1], [S.hit(), 0, 0.5]),
  squish: () => stack(0.24, [env(filt(crumple(white(0.22), 120), 'bp', 1100, 180, 5), 0.003, 0.22), 0, 1], [env(osc(0.16, 95, 42), 0.002, 0.16), 0, 0.5]),
  bones: () => { const o = buf(0.3); let t = 0; for (let j = 0; j < 5; j++) { mix(o, knock(rr(700, 1500), BONE), t, rr(0.5, 1)); t += rr(0.025, 0.05); } return o; },
  mob_die: () => stack(0.4, [S.squish(), 0, 1], [S.bones(), 0.06, 0.25]),
  mob_die_bone: () => { const o = stack(0.55, [knock(rr(380, 440), BONE, 2), 0, 1], [hump(filt(crumple(white(0.3), 160), 'hp', 2500), 0.2), 0, 0.12]); let t = 0.03; for (let j = 0; j < 7; j++) { mix(o, knock(rr(650, 1700), BONE, rr(0.8, 1.4)), t, rr(0.4, 0.9)); t += rr(0.03, 0.065); } return o; },
  mob_die_flesh: () => stack(0.45, [S.squish(), 0, 1], [thump(90, 0.2), 0.02, 0.6], [env(throat(0.26, rr(105, 125), 68, [[500, 5, 1], [900, 6, 0.5]], { rough: 30, breath: 0.3 }), 0.01, 0.25), 0.05, 0.6]),
  mob_die_stone: () => { const o = stack(0.7, [env(filt(crumple(white(0.55), 140), 'lp', 1900, 320), 0.004, 0.55), 0, 0.7], [thump(70, 0.3), 0, 0.5]); for (let j = 0; j < 8; j++) mix(o, filt(knock(rr(150, 460), OAK, rr(2, 3)), 'lp', 1800), rr(0, 0.42), rr(0.4, 1)); return o; },
  mob_die_spirit: () => stack(0.85, [hump(throat(0.75, rr(620, 760), 240, [[900, 7, 1, 600], [1500, 8, 0.6, 1100], [3000, 9, 0.3]], { vib: 0.03, vibHz: 7, breath: 0.5 }), 0.25), 0, 1], [reverse(env(filt(white(0.4), 'bp', 2600, 700, 3), 0.002, 0.4)), 0, 0.12]),
  mob_die_metal: () => { const o = stack(0.75, [thump(88, 0.24), 0.1, 1]); let t = 0; for (let j = 0; j < 5; j++) { mix(o, modal(0.4, rr(380, 1600), scale(IRON, rr(0.18, 0.34))), t, rr(0.4, 1)); mix(o, click(0.005, 3500), t, 0.4); t += rr(0.04, 0.1); } return o; },
  mob_die_chitin: () => stack(0.3, [env(filt(crumple(white(0.16), 420), 'hp', 2200), 0.001, 0.16), 0, 1], [hump(am(filt(osc(0.18, rr(2400, 3000), 1500, 'saw'), 'bp', 2600, 1700, 4), 62, 0.9), 0.25), 0.02, 0.9], [S.squish(), 0.05, 0.3]),
  mob_die_beast: () => stack(0.42, [env(throat(0.36, rr(330, 400), 128, [[700, 5, 1, 520], [1300, 6, 0.6, 950], [2600, 8, 0.25]], { rough: 45, jit: 0.03, breath: 0.25 }), 0.012, 0.36), 0, 1], [thump(95, 0.2), 0.12, 0.4]),
  mob_die_slime: () => stack(0.36, [hump(osc(0.12, 420, 110), 0.25), 0, 0.7], [env(filt(crumple(white(0.2), 90), 'bp', 700, 160, 5), 0.003, 0.2), 0.02, 1], [hump(osc(0.07, 260, 520), 0.4), 0.2, 0.4]),
  boss_roar: () => {
    const f = rr(82, 92), o = buf(1.65);
    mix(o, nz(env(throat(1.5, f, 47, [[280, 3, 1, 220], [820, 4, 0.7, 600], [2100, 5, 0.3, 1500]], { jit: 0.04, rough: 27, breath: 0.35 }), 0.12, 1.5)), 0, 1);
    mix(o, nz(env(throat(1.3, f * 1.5, 72, [[340, 3, 1, 260], [1000, 4, 0.5, 700]], { jit: 0.05, rough: 33, breath: 0.2 }), 0.1, 1.3)), 0.03, 0.45);
    mix(o, env(osc(1.2, 52, 31), 0.1, 1.2), 0, 0.5);
    return drive(o, 2.2);
  },
  // --- magic: breath, glass and throats
  cast: () => stack(0.36, [hump(filt(white(0.32), 'bp', 500, 2400, 3), 0.6), 0, 1], [reverse(modal(0.3, rr(1500, 1800), scale(STEEL, 0.3))), 0.02, 0.1]),
  fire: () => stack(0.42, [env(filt(crumple(white(0.4), 380), 'lp', 2800, 420), 0.02, 0.4), 0, 1], [env(filt(white(0.36), 'bp', 320, 180, 1.2), 0.03, 0.36), 0, 0.8]),
  cold: () => stack(0.5, [click(0.01, 5200, 0.9), 0, 0.8], [sparkles(0.26, 8, 2500, 7500, 0.14), 0.01, 0.6], [env(filt(white(0.2), 'hp', 5200), 0.01, 0.2), 0, 0.2]),
  light: () => stack(0.28, [click(0.006, 4200, 0.7), 0, 1], [env(am(filt(white(0.24), 'bp', 3600, 1700, 1.5), rr(70, 110), 1, true), 0.001, 0.24), 0, 0.9], [env(filt(osc(0.2, rr(96, 110), 82, 'saw', { jit: 0.1 }), 'hp', 900), 0.001, 0.2), 0, 0.35]),
  thunder: () => stack(1.4, [S.light(), 0, 0.7], [env(filt(crumple(white(1.3), 30), 'lp', 1500, 70), 0.004, 1.3), 0, 1], [env(osc(0.9, 56, 28), 0.004, 0.9), 0, 0.5]),
  holy: () => {
    const o = buf(1.0);
    for (const [f, g] of [[D4, 1], [A4, 0.8], [D5, 0.6]]) mix(o, nz(env(throat(0.85, f, f, AH, { jit: 0.004, vib: 0.006, breath: 0.05 }), 0.12, 0.9)), 0, g);
    return mix(o, modal(0.6, D5 * 2, [[1, 1, 0.5], [2.76, 0.3, 0.25]]), 0.1, 0.25);
  },
  shadow: () => stack(0.6, [reverse(env(filt(white(0.5), 'bp', 1400, 500, 4), 0.002, 0.5)), 0, 0.7], [hump(throat(0.5, 55, 52, OH, { breath: 1.2, jit: 0.02 }), 0.6), 0, 1], [env(filt(osc(0.5, 58.3, 55, 'saw'), 'lp', 320, 180), 0.05, 0.5), 0, 0.5], [thump(70, 0.12), 0.48, 0.4]),
  poison: () => stack(0.36, [bubbles(0.24, 6, 200, 480), 0, 1], [hump(filt(white(0.3), 'bp', 5200, 4200, 3), 0.3), 0, 0.2]),
  acid: () => stack(0.4, [bubbles(0.26, 5, 150, 340), 0, 1], [env(filt(crumple(white(0.34), 500), 'bp', 4800, 3000, 2), 0.01, 0.34), 0, 0.7]),
  arcane: () => stack(0.5, [env(fm(0.34, 520, 1250, 1.414, 3.5, 0.3), 0.004, 0.32), 0, 1], [sparkles(0.22, 5, 3000, 7000, 0.1), 0.1, 0.25]),
  arcane_full: () => stack(0.5, [S.arcane(), 0, 1], [env(filt(white(0.1), 'bp', 2600, 1200, 4), 0.002, 0.1), 0, 0.5]),
  heal: () => {
    const o = buf(1.05);
    for (const [f, g, at] of [[D5, 1, 0], [880, 0.7, 0.07], [1174.7, 0.45, 0.14]]) {
      for (const d of [-1.6, 1.6]) mix(o, env(osc(0.9 - at, f + d), 0.09, 0.85 - at), at, g * 0.5);
      mix(o, env(osc(0.5, f * 2.71), 0.05, 0.4), at, g * 0.1);
    }
    return mix(o, hump(filt(white(0.6), 'hp', 6000), 0.3), 0, 0.06);
  },
  buff: () => { const src = osc(0.6, 110, 110, 'saw', { jit: 0.004 }); return stack(0.62, [hump(filt(src, 'bp', 400, 2400, 11), 0.6), 0, 1], [hump(filt(src, 'bp', 300, 300, 4), 0.5), 0, 0.5], [drum(68), 0, 0.5]); },
  summon: () => stack(1.05, [reverse(bell(0.7, D3)), 0, 0.8], [env(throat(0.5, 70, 54, [[300, 4, 1], [700, 5, 0.5]], { rough: 24, breath: 0.2 }), 0.06, 0.5), 0.5, 1]),
  portal: () => stack(1.35, [reverse(bell(1.0, 196)), 0, 0.7], [hump(am(filt(white(1.0), 'bp', 300, 2600, 2.5), 13, 0.8), 0.75), 0, 1], [env(osc(0.38, 92, 38), 0.004, 0.38), 0.95, 0.5]),
  // --- strings, until the harpsichord is in
  note: () => ks(0.6, 392, 0.7),
  chord: () => { const o = buf(0.9); [1, 1.26, 1.498, 2].forEach((k, i) => mix(o, ks(0.7, 392 * k, 0.7), i * 0.045, 1)); return o; },
};

// name -> takes and peak level (a sound's place in the mix; the caller's `vol` goes on top)
const L = (lv, n = 3) => ({ lv, n });
export const FOLEY = {
  ui_click: L(0.13), ui_open: L(0.12, 2), ui_close: L(0.13, 2), ui_error: L(0.2, 2), equip: L(0.22), chat: L(0.07, 2), shout: L(0.13, 1), warn: L(0.42, 2),
  coin: L(0.11, 4), loot: L(0.2), loot_rare: L(0.12, 2), potion: L(0.2), bell: L(0.3, 1), levelup: L(0.45, 1), die: L(0.5, 1),
  swing: L(0.25), whoosh: L(0.36), hit: L(0.5), thud: L(0.62), hit_heavy: L(0.7), critping: L(0.1), crit: L(0.5), shoot: L(0.28), block: L(0.2),
  explode: L(0.8), dash: L(0.3), rope: L(0.3), door: L(0.5, 2), gate: L(0.3, 2),
  jump: L(0.14), land: L(0.34), step: L(0.06), hurt: L(0.26), squish: L(0.4), bones: L(0.1), mob_die: L(0.4),
  mob_die_bone: L(0.3), mob_die_flesh: L(0.42), mob_die_stone: L(0.45), mob_die_spirit: L(0.2), mob_die_metal: L(0.3), mob_die_chitin: L(0.24),
  mob_die_beast: L(0.36), mob_die_slime: L(0.36), boss_roar: L(0.75, 2),
  cast: L(0.24), fire: L(0.38), cold: L(0.2), light: L(0.26), thunder: L(0.4, 2), holy: L(0.22, 2), shadow: L(0.3, 2), poison: L(0.14), acid: L(0.36),
  arcane: L(0.16), arcane_full: L(0.2), heal: L(0.16, 2), buff: L(0.2, 2), summon: L(0.34, 2), portal: L(0.42, 1), note: L(0.26, 1), chord: L(0.36, 1),
};

function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

/** One take of a sound: mono samples at SR, peaking at its level, its tail faded to nothing. */
export function render(name, variant = 0) {
  if (!Object.prototype.hasOwnProperty.call(S, name)) return null;
  const was = R; R = seeded(hash(name) + variant * 7919);
  let x;
  try { x = S[name](); } finally { R = was; }
  let n = x.length, peak = 0;
  for (let i = 0; i < n; i++) { const a = Math.abs(x[i]); if (a > peak) peak = a; }
  if (!(peak > 0)) return x;
  while (n > 64 && Math.abs(x[n - 1]) < peak * 0.0015) n--;          // drop the silence after the last ring
  if (n < x.length) x = x.subarray(0, Math.min(x.length, n + 64));
  const g = ((FOLEY[name] && FOLEY[name].lv) || 0.3) / peak, f = Math.min(x.length, N(0.008));
  for (let i = 0; i < x.length; i++) x[i] *= g;
  for (let i = 0; i < f; i++) x[x.length - 1 - i] *= i / f;
  return x;
}

/** The room: a burst of noise dying away, darker as it goes, with a few hard echoes off the nearest walls. */
export function impulse(kind = 'hall') {
  const P = { open: [0.55, 7000, 1800, 0.25, []], hall: [2.1, 6500, 900, 1, [[0.023, 0.5], [0.041, 0.35], [0.067, 0.3]]], cave: [3.0, 3600, 420, 1.2, [[0.047, 0.55], [0.093, 0.45], [0.171, 0.35], [0.26, 0.2]]] }[kind] || null;
  if (!P) return null;
  const [t60, f0, f1, body, taps] = P, was = R; R = seeded(hash('room:' + kind));
  const out = [];
  try {
    for (let ch = 0; ch < 2; ch++) {
      let x = env(white(t60), kind === 'open' ? 0.002 : 0.012, t60);
      x = filt(x, 'lp', f0, f1); gain(x, body);
      for (const [at, g] of taps) mix(x, click(0.004, 2400, 0.7), at * (ch ? 1.13 : 1), g * 6);
      let e = 0; for (let i = 0; i < x.length; i++) e += x[i] * x[i];
      gain(x, 0.9 / Math.sqrt(e || 1));                                // every room returns the same energy; the send sets how much
      out.push(x);
    }
  } finally { R = was; }
  return out;
}
