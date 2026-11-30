// Novas of the ground family: two fronts racing left and right along the floor to the radius, an arc over the caster
// to the blast's height, an edge left standing at the radius for a beat. One material per style (wind, visible
// sound, spirits, the Astronomer's four, crows, spikes, a liquid wave, ink).
import { G, rnd, S, TAU, pal, PAL, spr, sprM, seg, glow, hot, dome, disc, under, mul, INK, fx, sparks, puffs, debris, motes, flakes, dust, embers,
  groundAt, mark, flashLight, flash, shake, shockwave, N, easeOut3 } from './kit.js';
import { pop } from './elem.js';
import { WIND, GHOST, INK2, spikesUp } from './ground_kit.js';

const STYLE = { wind: 'wind', spirit: 'spirit', supernova: 'supernova', tide: 'tide', gravwave: 'gravwave', zodiac: 'zodiac', crow: 'crow', note: 'sonic', sonic: 'sonic', drum: 'sonic', spike: 'spike' };
export function novaStyle(fxk, el) {
  if (fxk === 'shock') return el === 'phys' ? null : el === 'holy' ? 'sonic' : 'splash';
  if (fxk === 'void') return el === 'poison' ? 'ink' : null;
  return STYLE[fxk] || null;
}
const Q = (t, d = 0.17) => easeOut3(Math.min(1, Math.max(0, t) / d));
/** the edge left at the radius: a line along the floor out to both ends, a short upright tick standing on each */
function edgeFx(C, col, a = 0.6) {
  const { x, gy, lim } = C;
  fx({ t: -0.13, life: 0.45, layer: 'mid', paint(rd, e, u) { const k = (1 - u) * a; spr(rd, S.streak, x + (lim(1) - lim(-1)) / 2, gy - 2, (lim(1) + lim(-1)) * 1.04, 5, 0, col, k, 1); for (const s of [-1, 1]) spr(rd, S.taper, x + s * lim(s), gy - 18, 48, 8, -Math.PI / 2, col, k, 1); } });
}
/** a standing arc of pressure whose bulge reaches (x + s * d): the upper half ring turned on its side */
function standArc(rd, x, gy, s, d, H, col, a, add = 1) { const dp = H * 0.2; spr(rd, S.dome, x + s * (d - dp * 0.5), gy - H * 0.5, H, dp, s * Math.PI / 2, col, a, add); }

const NOVA = {
  // gusts: a tall crescent of air on each side with dust in its belly, streamlines trailing at their own heights
  wind(C) {
    const { x, gy, r, top, lim, W } = C, gs = [];
    for (let i = 0; i < (4 + W.tier) * 2; i++) gs.push({ s: i % 2 ? 1 : -1, h: rnd(0.1, 1), sp: rnd(0.7, 1.05), w: rnd(90, 170) * W.k, ph: rnd(TAU) });
    fx({ life: 0.52, paint(rd, e, u) {
      const q = Q(e.t), a = u < 0.35 ? 1 : 1 - (u - 0.35) / 0.65;
      for (const s of [-1, 1]) { const d = lim(s) * q, h = top * 1.35 * (0.6 + 0.4 * q), w = h * 0.62, cx = x + s * (d - w * 0.336); sprM(rd, S.sweep, cx, gy - h * 0.46, s * w, 0, 0, h, WIND.deep, 0.55 * a, 0); sprM(rd, S.sweep, cx, gy - h * 0.46, s * w, 0, 0, h, WIND.lit, 0.5 * a, 1); }
      for (const g of gs) { const d = lim(g.s) * Math.min(1, q * g.sp); sprM(rd, S.gust, x + g.s * (d - g.w * 0.55), gy - 8 - g.h * top * 0.95 + Math.sin(e.t * 9 + g.ph) * 5, g.s * g.w, 0, 0, 34, WIND.lit, 0.55 * a * (1 - g.h * 0.4), 1); }
      dome(rd, x, gy, r * q, top * q, WIND.lit, 0.3 * a);
    } });
    dust(x, gy, 9 * W.n, 0, { speed: r * 3.2, size: 30, a: 0.4, front: true });
    debris(x, gy - 10, 4 * W.n, { arc: 2.9, speed: r * 2.3, size: 5, col: [0.4, 0.42, 0.3], floor: C.floor, life: 0.7 });
    edgeFx(C, WIND.lit, 0.45);
  },
  // visible sound: three arcs of pressure marching out on each side, each thinner than the last, a dark hairline inside
  sonic(C) {
    const { x, y, gy, r, top, lim, W, pl, el, T } = C, phys = el === 'phys', lit = phys ? [0.97, 0.95, 0.9] : pl.core, body = phys ? [0.66, 0.64, 0.6] : pl.body, deep = phys ? [0.32, 0.3, 0.28] : pl.deep, k = T.fx;
    fx({ life: 0.56, paint(rd, e, u) {
      for (let j = 0; j < 3; j++) {
        const t = e.t - j * 0.055; if (t < 0) continue;
        const q = Q(t, 0.2), a = Math.max(0, 1 - t / 0.42) * (1 - j * 0.22), H = top * (0.8 + 0.5 * q) * (1 - j * 0.12);
        for (const s of [-1, 1]) { const d = lim(s) * q * (1 - j * 0.09); standArc(rd, x - s * 4, gy, s, d, H, INK, 0.3 * a, 0); standArc(rd, x, gy, s, d, H, deep, 0.5 * a); standArc(rd, x, gy, s, d, H * 0.98, j ? body : lit, a); }
        dome(rd, x, gy, r * q * (1 - j * 0.09), top * q * (1 - j * 0.09), j ? deep : body, 0.5 * a);
      }
      if (u < 0.25) glow(rd, x, y, 44, deep, 0.5 * (1 - u * 4));
    } });
    if (k === 'drum' || phys) { dust(x, gy, 7 * W.n, 0, { speed: r * 2.6, size: 26, a: 0.38 }); fx({ life: 0.3, layer: 'mid', paint(rd, e, u) { for (let j = 0; j < 2; j++) { const q = Q(e.t - j * 0.07, 0.2); spr(rd, S.ringT, x, gy - 1, r * 2 * q, 16, 0, lit, 0.6 * (1 - u), 1); } } }); }
    if (k === 'note') for (let i = N(7 * W.n); i > 0; i--) { const s = i % 2 ? 1 : -1; G.parts.add({ shape: i % 3 ? 'n_q' : 'n_e', x, y: y - 10, vx: s * r * rnd(1.4, 3.2), vy: -rnd(30, 220), g: 240, drag: 1.6, life: rnd(0.5, 0.85), size: rnd(18, 26), size2: 12, col: [body[0] * 0.4 + 0.6, body[1] * 0.4 + 0.6, body[2] * 0.4 + 0.6], add: 0 }); }
    if (el === 'holy') motes(x, y, 8 * W.n, { r: r * 0.6, col: pl.core, rise: 100, life: 0.9, size: 10 });
    if (el === 'fire') { embers(x, gy - 30, 8 * W.n, { r: r * 0.7, rise: 170 }); for (const s of [-1, 1]) puffs(x + s * 30, gy - 30, 3 * W.n, { dir: s > 0 ? 0 : Math.PI, arc: 0.5, speed: r * 2.6, drag: 3.4, size: 34, life: 0.36, a: 0.4 }); }
    edgeFx(C, body, 0.5);
    if (!phys) flashLight(x, y, r * 1.7, body, 0.55, 0.22);
  },
  // spirits: ghost heads streaming out at their own heights and speeds on wavering tails (a monk's are chained to him)
  spirit(C) {
    const { x, y, gy, r, top, lim, W, el } = C, M = el === 'holy' ? { lit: PAL.holy.core, body: PAL.holy.body, deep: PAL.holy.deep } : GHOST, ws = [];
    for (let i = 0; i < (3 + W.tier) * 2; i++) ws.push({ s: i % 2 ? 1 : -1, sp: rnd(0.72, 1), z: rnd(16, top * 0.82), ph: rnd(TAU), amp: rnd(8, 20), w: rnd(17, 26) * W.k });
    fx({ life: 0.62,
      tick(e) { if (e.t > 0.4 && !e.out) { e.out = true; for (const w of ws) motes(x + w.s * lim(w.s) * w.sp, gy - w.z, 2, { r: 10, col: M.lit, rise: 70, life: 0.7, size: 9 }); } },
      paint(rd, e, u) {
        const a = u < 0.55 ? 1 : 1 - (u - 0.55) / 0.45;
        for (const w of ws) {
          const q = Q(e.t, 0.2 / w.sp), d = lim(w.s) * q * w.sp, hx = x + w.s * d, hy = gy - w.z * (0.4 + 0.6 * q) + Math.sin(e.t * 11 + w.ph) * w.amp * q, len = Math.min(d, 60 + 130 * (1 - q)), tx = hx - w.s * len, ty = hy + Math.sin(e.t * 11 + w.ph - 1.2) * w.amp;
          if (el === 'holy') seg(rd, S.line, x, y, tx, ty, 2.5, M.deep, 0.5 * a, 1);
          seg(rd, S.taper, hx, hy, tx, ty, w.w * 1.9, M.deep, 0.5 * a, 1); seg(rd, S.taper, hx, hy, tx, ty, w.w * 0.75, M.body, 0.8 * a, 1);
          under(rd, hx, hy, w.w * 0.8, w.w * 0.8, 0.4 * a); glow(rd, hx, hy, w.w * 0.95, M.body, 0.7 * a); spr(rd, S.skull, hx, hy, w.w * 0.95, w.w * 1.05, w.s * 0.25, M.lit, 0.9 * a, 0.55);
        }
        dome(rd, x, gy, r * Q(e.t), top * Q(e.t), M.body, 0.3 * a);
      } });
    edgeFx(C, M.body, 0.5); flashLight(x, y, r * 1.6, M.body, 0.5, 0.25);
  },
  // a star going: two frames of light, a long cruciform flare, two rings a beat apart, star points racing the floor
  supernova(C) {
    const { x, y, gy, r, ry, top, lim, W } = C, pl = PAL.astral, cy = pl.cyan;
    pop(x, y, r * 0.6, pl.core, 0.5, 0.05);
    fx({ life: 0.55, paint(rd, e, u) {
      const q = Q(e.t), q2 = Q(e.t - 0.09, 0.2), a = (1 - u) * (1 - u);
      under(rd, x, y, r * 0.7, ry * 0.7, 0.3 * a, pl.dark);
      spr(rd, S.streak, x, y, r * 2.7 * (0.4 + 0.6 * q), 18, 0, pl.deep, a, 1); spr(rd, S.streak, x, y, r * 2.4 * (0.4 + 0.6 * q), 5, 0, pl.core, a, 1);
      spr(rd, S.streak, x, y, top * 1.8 * q, 12, Math.PI / 2, pl.deep, a, 1); spr(rd, S.streak, x, y, top * 1.6 * q, 4, Math.PI / 2, pl.core, a, 1);
      for (const d of [0.62, -0.62, 2.52, -2.52]) spr(rd, S.streak, x, y, r * 1.15 * q, 4, d, cy, a * 0.7, 1);
      spr(rd, S.shock, x, y, r * 2 * q, ry * 2 * q, 0, pl.body, a, 1); if (q2 > 0) spr(rd, S.shock, x, y, r * 1.9 * q2, ry * 1.9 * q2, 0, cy, a * 0.7, 1);
      for (const s of [-1, 1]) hot(rd, x + s * lim(s) * q, gy - 7, 15 * W.k, pl.body, a);
      if (u < 0.3) glow(rd, x, y, r * 0.16, pl.hot, 1 - u * 3.3);
    } });
    sparks(x, y, 11 * W.n, { col: pl.core, cool: pl.deep, speed: r * 4, g: 320, life: 0.55, floor: C.floor });
    motes(x, y, 8 * W.n, { r: r * 0.4, col: cy, speed: r * 1.5, rise: 20, life: 0.9, shape: 'star', size: 13 });
    if (W.big && C.floor != null) mark('glyph', x, gy, r * 1.6, { el: 'astral', dur: 2.4 });
    edgeFx(C, pl.body, 0.6); flashLight(x, y, r * 2.6, pl.body, 0.9, 0.3); if (W.big) flash(0.1, pl.core);
  },
  // a tide: a crest of pale water running out on each side under a rising moon, spray off the lip
  tide(C) {
    const { x, y, gy, r, top, lim, W } = C, pl = PAL.astral;
    fx({ life: 0.75, paint(rd, e, u) {
      const q = Q(e.t, 0.3), a = u < 0.5 ? 1 : 1 - (u - 0.5) * 2;
      for (const s of [-1, 1]) {
        const d = lim(s) * q, h = (60 + 50 * Math.sin(Math.min(1, e.t / 0.3) * Math.PI)) * W.k, w = h * 1.1, cx = x + s * (d - w * 0.336);
        spr(rd, S.streak, x + s * d * 0.5, gy - 3, d * 1.1, 9, 0, pl.deep, 0.7 * a, 1);
        sprM(rd, S.sweep, cx, gy - h * 0.46, s * w, 0, 0, h, mul(pl.deep, 0.6), 0.75 * a, 0); sprM(rd, S.sweep, cx, gy - h * 0.46, s * w, 0, 0, h, pl.body, 0.6 * a, 1);
        spr(rd, S.streak, x + s * (d - 4), gy - h * 0.55, h * 0.8, 4, Math.PI / 2 - s * 0.3, pl.hot, 0.8 * a, 1);
      }
      const my = y - top * 0.75 - 40 * q; glow(rd, x, my, 44 * W.k, pl.deep, 0.5 * a); spr(rd, S.moon, x, my, 50 * W.k, 50 * W.k, -0.5, pl.core, 0.85 * a, 1);
      dome(rd, x, gy, r * q, top * q, pl.body, 0.25 * a);
    } });
    for (let i = N(10 * W.n); i > 0; i--) { const s = i % 2 ? 1 : -1; G.parts.add({ shape: 'drop', x: x + s * rnd(20, 60), y: gy - rnd(10, 40), vx: s * r * rnd(1.4, 3), vy: -rnd(60, 260), g: 800, life: rnd(0.4, 0.8), size: rnd(6, 11), asp: 1.7, orient: true, col: i % 3 ? pl.body : pl.core, add: 0.5, floor: C.floor, bounce: 0 }); }
    motes(x, gy - 30, 6 * W.n, { r: r * 0.7, flat: 0.2, col: pl.cyan, rise: 50, life: 1, size: 8 });
    edgeFx(C, pl.body, 0.5); flashLight(x, y, r * 1.8, pl.body, 0.6, 0.3);
  },
  // gravity: dark ripples in normal blend under one thin teal rim, the dust of the floor shoved outward
  gravwave(C) {
    const { x, y, gy, r, ry, top, W } = C, sh = PAL.shadow;
    fx({ life: 0.55, paint(rd, e, u) {
      for (let j = 0; j < 3; j++) { const t = e.t - j * 0.07; if (t < 0) continue; const q = Q(t, 0.22), a = Math.max(0, 1 - t / 0.4); spr(rd, S.shock, x, y, r * 2 * q, ry * 2 * q, 0, INK, 0.85 * a, 0); if (!j) spr(rd, S.ringT, x, y, r * 2.02 * q, ry * 2.02 * q, 0, sh.rim, 0.8 * a, 1); dome(rd, x, gy, r * q, top * q, INK, 0.6 * a, 0); }
      under(rd, x, y, r * 0.8 * Q(e.t), ry * 0.8 * Q(e.t), 0.3 * (1 - u));
    } });
    for (const s of [-1, 1]) puffs(x + s * 24, gy - 18, 4 * W.n, { dir: s > 0 ? 0 : Math.PI, arc: 0.5, speed: r * 3.2, drag: 3.2, size: 34, grow: 1.7, life: 0.55, ramp: [[0.02, 0.01, 0.04], [0.05, 0.02, 0.09], [0.08, 0.04, 0.13]], add: 0, a: 0.75, g: -20 });
    dust(x, gy, 6 * W.n, 0, { speed: r * 3, size: 24, a: 0.3 });
    edgeFx(C, sh.rim, 0.5); flashLight(x, y, r * 1.6, sh.body, 0.4, 0.25);
  },
  // the zodiac: a glyph wheel opening on the floor and turning, its twelve signs lifting off the rim
  zodiac(C) {
    const { x, y, gy, r, top, W } = C, pl = PAL.astral, pa = PAL.arcane;
    fx({ life: 0.95, paint(rd, e, u) {
      const q = Q(e.t, 0.22), a = u < 0.4 ? 1 : 1 - (u - 0.4) / 0.6, rot = e.t * 1.5;
      disc(rd, S.glyph, x, gy, r * q, 0.15, rot, INK, 0.45 * a, 0); disc(rd, S.glyph, x, gy - 1, r * q, 0.15, rot, pl.body, 0.8 * a, 1); disc(rd, S.ringT, x, gy - 1, r * q * 0.55, 0.15, -rot, pa.body, 0.6 * a, 1);
      for (let k = 0; k < 12; k++) { const an = k / 12 * TAU + rot, px = x + Math.cos(an) * r * q, py = gy - 6 + Math.sin(an) * r * q * 0.15 - (14 + 90 * u * u) * (0.6 + 0.4 * Math.sin(k * 2.3)); glow(rd, px, py, 13, pl.deep, 0.6 * a); spr(rd, S['rune' + (k % 8)], px, py, 22, 22, 0, k % 2 ? pl.cyan : pl.core, a, 1); }
      dome(rd, x, gy, r * q, top * q, pl.body, 0.35 * a);
    } });
    sparks(x, y, 6 * W.n, { col: pl.core, cool: pl.deep, speed: r * 3, g: 300, life: 0.4 });
    edgeFx(C, pl.body, 0.6); flashLight(x, y, r * 2, pl.body, 0.7, 0.3);
  },
  // an eclipse of wings: crows bursting out and up on both sides, black on a teal rim, feathers coming down after
  crow(C) {
    const { x, y, gy, r, top, lim, W } = C, sh = PAL.shadow, bs = [];
    for (let i = 0; i < (5 + W.tier * 2) * 2; i++) bs.push({ s: i % 2 ? 1 : -1, sp: rnd(0.6, 1.15), an: rnd(-0.1, 0.95), sz: rnd(30, 52) * W.k, ph: rnd(TAU) });
    fx({ life: 0.7, paint(rd, e, u) {
      const a = u < 0.6 ? 1 : 1 - (u - 0.6) / 0.4;
      for (const b of bs) { const d = lim(b.s) * Q(e.t, 0.32) * b.sp * 1.1 + e.t * 60, hx = x + b.s * d * Math.cos(b.an), hy = y - 6 - d * Math.sin(b.an) * 0.8, h = b.sz * 0.62 * (0.3 + 0.7 * Math.abs(Math.sin(e.t * 20 + b.ph))); sprM(rd, S.bird, hx, hy, b.s * (b.sz + 6), 0, 0, h + 5, sh.rim, 0.4 * a, 1); sprM(rd, S.bird, hx, hy, b.s * b.sz, 0, 0, h, INK2, a, 0); }
      const q = Q(e.t); dome(rd, x, gy, r * q, top * q, INK, 0.5 * a, 0); dome(rd, x, gy, r * q * 1.01, top * q * 1.01, sh.rim, 0.35 * a);
    } });
    flakes(x, y - 30, 7 * W.n, { r: r * 0.7, shape: 'feather', col: [0.09, 0.07, 0.11], add: 0, fall: 90, size: 8, asp: 2.6, life: 1.3, floor: C.floor, curl: 90 });
    for (const s of [-1, 1]) puffs(x + s * 20, gy - 16, 3 * W.n, { dir: s > 0 ? 0 : Math.PI, arc: 0.5, speed: r * 2.8, drag: 3.2, size: 30, grow: 1.7, life: 0.5, ramp: [[0.02, 0.01, 0.04], [0.05, 0.02, 0.09]], add: 0, a: 0.7 });
    edgeFx(C, sh.rim, 0.5); flashLight(x, y, r * 1.5, sh.body, 0.4, 0.25);
  },
  // spikes thrusting up in sequence from the caster's feet to the radius, the tallest at the edge
  spike(C) {
    const { x, gy, r, lim, W, pl, el } = C, tox = el === 'acid' || el === 'poison', L = lim(-1), R = lim(1), col = el === 'phys' ? [0.6, 0.56, 0.52] : [pl.body[0] * 0.7 + 0.25, pl.body[1] * 0.7 + 0.25, pl.body[2] * 0.7 + 0.25];
    spikesUp(x + (R - L) / 2, gy, (L + R) / 2, { n: Math.round(r / 15) + W.tier * 2, h: 96 * W.k, w: 22, lean: 0.5, col, add: el === 'phys' ? 0 : 0.2, rim: el === 'phys' ? null : pl.deep, glint: pl.hot, spread: 0.15, life: 0.85, prof: (d) => (d < 0.16 ? 0 : 0.45 + 0.55 * d) });
    if (tox) for (let i = N(9 * W.n); i > 0; i--) { const s = i % 2 ? 1 : -1; G.parts.add({ shape: 'drop', x: x + s * rnd(0.2, 1) * r, y: gy - rnd(20, 70), vx: s * rnd(40, 200), vy: -rnd(120, 320), g: 1000, life: rnd(0.4, 0.7), size: rnd(6, 11), asp: 1.7, orient: true, col: i % 3 ? pl.body : pl.core, add: 0.4, floor: C.floor, bounce: 0 }); }
    else debris(x, gy - 6, 6 * W.n, { floor: C.floor, speed: r * 2.6, size: 8 });
    dust(x, gy, 4 * W.n, 0, { speed: r * 2.4, size: 22, a: 0.3 });
    if (C.floor != null) mark(tox ? 'splat' : 'crack', x, gy, r * 1.7, { el, dur: 3 });
    edgeFx(C, pl.body, 0.45); if (el !== 'phys') flashLight(x, gy - 40, r * 1.7, pl.body, 0.5, 0.25);
  },
  // a liquid shock: a low dark crest lashing out each way, glossy drops off its lip, pools left behind
  splash(C) {
    const { x, y, gy, r, ry, top, lim, W, pl, el } = C;
    fx({ life: 0.46, paint(rd, e, u) {
      const q = Q(e.t), a = u < 0.4 ? 1 : 1 - (u - 0.4) / 0.6;
      for (const s of [-1, 1]) { const d = lim(s) * q, h = 76 * W.k * (0.5 + 0.5 * q), w = h * 0.95, cx = x + s * (d - w * 0.336); sprM(rd, S.sweep, cx, gy - h * 0.46, s * w, 0, 0, h, pl.deep, 0.9 * a, 0); sprM(rd, S.sweep, cx, gy - h * 0.46, s * w, 0, 0, h, pl.body, 0.4 * a, 1); spr(rd, S.streak, x + s * (d - 3), gy - h * 0.5, h * 0.7, 3.5, Math.PI / 2 - s * 0.3, pl.hot, 0.7 * a, 1); }
      under(rd, x, y, r * 0.8 * q, ry * 0.7 * q, 0.3 * a, pl.dark); spr(rd, S.shock, x, y, r * 2 * q, ry * 2 * q, 0, pl.body, 0.6 * a, 0.6); dome(rd, x, gy, r * q, top * q, pl.core, 0.3 * a);
    } });
    for (let i = N(13 * W.n); i > 0; i--) { const s = i % 2 ? 1 : -1; G.parts.add({ shape: 'drop', x: x + s * 16, y: gy - rnd(10, 50), vx: s * r * rnd(1.2, 3.6), vy: -rnd(40, 280), g: 900, life: rnd(0.4, 0.75), size: rnd(7, 12), asp: 1.7, orient: true, col: i % 3 ? pl.body : pl.core, add: 0.15, floor: C.floor, bounce: 0 }); }
    if (C.floor != null) for (const s of [-1, 1]) mark('splat', x + s * r * 0.55, gy, r * 0.7, { el, dur: 3.2 });
    edgeFx(C, pl.body, 0.5); flashLight(x, y, r * 1.8, pl.body, 0.55, 0.25);
  },
  // ink: black puffs rolling out low under a thin broken rim of the venom's light
  ink(C) {
    const { x, y, gy, r, top, lim, W, pl } = C;
    for (const s of [-1, 1]) puffs(x + s * 20, gy - 24, 5 * W.n, { dir: s > 0 ? 0 : Math.PI, arc: 0.5, speed: r * 3.4, drag: 3.2, size: 40, grow: 1.8, life: 0.6, ramp: [[0.02, 0.05, 0.02], [0.04, 0.09, 0.03], [0.06, 0.12, 0.04]], add: 0, a: 0.8, g: -30 });
    fx({ life: 0.42, paint(rd, e, u) {
      const q = Q(e.t), a = 1 - u;
      for (const s of [-1, 1]) for (let j = 0; j < 3; j++) spr(rd, S.streak, x + s * lim(s) * q, gy - top * (0.15 + j * 0.24), top * 0.3, 5, Math.PI / 2 - s * 0.25, pl.core, a * (0.5 + 0.5 * Math.sin(j * 3.3 + e.t * 30)), 1);
      dome(rd, x, gy, r * q, top * q, pl.body, 0.4 * a); under(rd, x, y, r * 0.6 * q, top * 0.4 * q, 0.3 * a);
    } });
    for (let i = N(6 * W.n); i > 0; i--) { const s = i % 2 ? 1 : -1; G.parts.add({ shape: 'drop', x, y: gy - 30, vx: s * r * rnd(1.5, 3.2), vy: -rnd(30, 200), g: 900, life: rnd(0.4, 0.7), size: rnd(5, 9), asp: 1.7, orient: true, col: pl.body, add: 0.4, floor: C.floor, bounce: 0 }); }
    edgeFx(C, pl.body, 0.5); flashLight(x, y, r * 1.5, pl.body, 0.4, 0.25);
  },
};

/** blast slot, role 'nova' */
export function novaBlast(o, e, T) {
  const st = novaStyle(T.fx, o.el); if (!st) return null;
  const x = o.x, y = o.y, r = o.r, W = T.W, gp = groundAt(x, y, 200), gy = gp ? gp.y : y + 46, ry = o.ry || r * 0.62, L = gp ? Math.min(r, x - gp.x1 + 24) : r, R = gp ? Math.min(r, gp.x2 - x + 24) : r;
  NOVA[st]({ x, y, r, ry, gy, top: ry + (gy - y), lim: (s) => (s < 0 ? L : R), W, T, o, el: o.el, pl: pal(o.el), floor: gp ? gy : null });
  if (W.big && !o.quiet) shake(3 + W.tier * 1.5);
  if (W.ult && !o.quiet) shockwave(x, y, pal(o.el).core, 0.7);
  return true;
}
/** the cast's plain ring is swallowed when the nova is drawn here */
export const novaFlash = (a, sk, info) => sk.kind === 'nova' && !!info && info.shape === 'ring' && !!novaStyle(sk.fx, sk.el);
