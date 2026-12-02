// The spell-effects toolkit (side view, WebGPU sprites). Everything a look is built from:
//   drawing      spr / seg / path (stretched, tapered strokes), glow, hot, ring, dome
//   colour       PAL (one palette per element: hot core -> body -> deep -> smoke), mix, ramp, HOSTILE
//   lightning    jag / forkBolt / drawBolt and boltFx: THE canonical bolt (re-jagged on 2-1-3 frame holds)
//   motion       Ribbon trails, value noise and curl
//   particles    sparks, embers, tongues, puffs, smoke, debris, shards, motes, flakes (G.parts with ramps)
//   ground       groundAt, mark (scorch / crust / frost / crack / splat / burn decals that linger on a foothold)
//   budget       fxK(): every additive glow dims a little as more effects are live, 0.82x on phones; N(): counts
//   weight       weightOf(): how big and loud a skill's look is (tier 0..3)
//   screen       flash (honours Reduce flashing), hitStop, shake, lights
// Rules the looks follow (Velscour's docs/SPELL_FX.md): three beats, value before colour (white only in thin cores,
// additive bodies in the deep colour, a dark underlay under a glow), explosion order, lightning on ones, fire licks
// and rolls, void is dark, one hostile red-orange for everything a monster does, a footprint is its hitbox.
import { FK } from '../../gpu/fxshader.js';
import { G, rnd, clamp } from '../../state.js';
import { SHAPES, fxQ } from '../fx.js';
import { light, flashLight, pulse } from '../light.js';
import { dropTo } from '../../game/body.js';
import { ELEM } from '../../data/game.js';

export { G, rnd, clamp, light, flashLight, pulse };
export const S = SHAPES;
export const TAU = Math.PI * 2;
export const lerp = (a, b, t) => a + (b - a) * t;
export const easeOut = (k) => 1 - (1 - k) * (1 - k);
export const easeOut3 = (k) => 1 - Math.pow(1 - k, 3);
export const easeIn = (k) => k * k;
export const sstep = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
/** up fast, down slow: 0 -> 1 by `a`, then back to 0 at 1 */
export const beat = (k, a = 0.15) => (k < 0 || k > 1 ? 0 : k < a ? k / a : 1 - (k - a) / (1 - a));
export const seeded = (s) => { s = (Math.abs(s | 0) % 2147483646) + 1; return () => ((s = (s * 16807) % 2147483647) / 2147483647); };

// ------------------------------------------------------------------ colour
export const hex = (h) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
export const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
/** a colour along evenly spaced stops, t 0..1 */
export function ramp(stops, t) { const n = stops.length - 1, f = clamp(t, 0, 1) * n, i = Math.min(n - 1, Math.floor(f)); return mix(stops[i], stops[i + 1], f - i); }
export const WHITE = [1, 1, 1], INK = [0.03, 0.02, 0.05], SOOT = [0.07, 0.055, 0.05], DUST = [0.44, 0.39, 0.33], STEEL = [0.96, 0.93, 0.85], STEEL_BODY = [0.72, 0.66, 0.56];
/** THE colour of everything a monster does: a red-orange, a dark hairline round it, a pale hot accent. Never on a hero's spell. */
export const HOSTILE = [1, 0.33, 0.09], HOSTILE_DARK = [0.16, 0.024, 0.008], HOSTILE_HOT = [1, 0.82, 0.63];
// per element: hot (the pinpoint core) -> core -> body (what reads as the colour) -> deep (additive bodies) -> dark (underlay)
const P = (hot, core, body, deep, dark, extra) => ({ hot, core, body, deep, dark, life: [hot, core, body, deep], ...extra });
export const PAL = {
  fire: P([1, 0.97, 0.82], [1, 0.86, 0.36], [1, 0.48, 0.07], [0.82, 0.15, 0.02], [0.2, 0.03, 0], { life: [[1, 0.97, 0.82], [1, 0.84, 0.3], [1, 0.47, 0.06], [0.75, 0.1, 0.02]], smoke: [0.085, 0.07, 0.065] }),
  cold: P([0.95, 1, 1], [0.78, 0.95, 1], [0.38, 0.78, 1], [0.1, 0.33, 0.85], [0.02, 0.07, 0.2], { smoke: [0.72, 0.88, 1] }),
  light: P([1, 1, 1], [0.82, 0.92, 1], [0.5, 0.72, 1], [0.2, 0.32, 1], [0.03, 0.04, 0.18], { violet: [0.58, 0.42, 1], cyan: [0.4, 0.95, 1] }),
  holy: P([1, 1, 0.94], [1, 0.94, 0.62], [1, 0.82, 0.34], [0.85, 0.52, 0.04], [0.2, 0.11, 0], {}),
  arcane: P([1, 0.9, 1], [0.95, 0.62, 1], [0.84, 0.3, 1], [0.36, 0.07, 0.78], [0.08, 0.01, 0.2], { cyan: [0.3, 0.92, 1] }),
  astral: P([0.95, 0.98, 1], [0.62, 0.84, 1], [0.29, 0.66, 1], [0.08, 0.19, 0.63], [0.02, 0.03, 0.16], { cyan: [0.5, 0.95, 1] }),
  shadow: P([0.9, 0.78, 1], [0.66, 0.42, 0.9], [0.5, 0.17, 0.78], [0.2, 0.03, 0.34], [0.035, 0.015, 0.06], { rim: [0.25, 0.92, 0.8], smoke: [0.05, 0.03, 0.08] }),
  blood: P([1, 0.72, 0.66], [1, 0.3, 0.26], [0.8, 0.05, 0.05], [0.4, 0, 0.01], [0.1, 0, 0], {}),
  poison: P([0.93, 1, 0.6], [0.72, 1, 0.3], [0.42, 0.86, 0.12], [0.12, 0.4, 0.06], [0.02, 0.09, 0.01], { smoke: [0.16, 0.26, 0.08] }),
  acid: P([0.86, 0.95, 1], [0.5, 0.78, 1], [0.23, 0.55, 1], [0.05, 0.17, 0.63], [0.01, 0.03, 0.14], {}),
  phys: P([1, 1, 1], STEEL, STEEL_BODY, [0.42, 0.37, 0.3], [0.06, 0.05, 0.04], { smoke: DUST }),
};
export const pal = (el) => PAL[el] || PAL.phys;
export const elHex = (el) => (ELEM[el] || ELEM.phys).glow;

// ------------------------------------------------------------------ budget and counts
let budF = -1, BUD = 1, LIVE = 0, TOUCH = false;
function refresh() {
  budF = G.frame; let n = 0; for (const e of G.effects) if (e.fx) n++;
  LIVE = n; TOUCH = typeof document !== 'undefined' && document.body.classList.contains('touch');
  BUD = clamp(1.1 - 0.012 * n, 0.6, 1) * (TOUCH ? 0.82 : 1);
}
/** The additive budget: 1 on a quiet screen, down to 0.6 in a busy fight (0.82x on phones). spr() applies it. */
export const fxK = () => { if (G.frame !== budF) refresh(); return BUD; };
export const fxLive = () => { if (G.frame !== budF) refresh(); return LIVE; };
export const phone = () => { if (G.frame !== budF) refresh(); return TOUCH; };
export const crowded = () => fxLive() > 40;
/** A particle count for this quality setting, device and how busy the screen is. */
export const N = (n, k = 1) => Math.max(1, Math.round(n * k * fxQ() * (phone() ? 0.55 : 1) * (LIVE > 60 ? 0.6 : 1)));
export const seen = (x, pad = 200) => Math.abs(x - G.cam.cx) < G.cam.viewW * 0.5 + pad;

// ------------------------------------------------------------------ drawing
export { FK };
const M6 = [1, 0, 0, 1, 0, 0], T4 = [0, 0, 0, 0];
/** A sprite centred on (x, y). col [r,g,b], a alpha, add 1 additive .. 0 normal blend. */
export function spr(rd, sh, x, y, w, h, rot, col, a = 1, add = 1) {
  if (!sh || a <= 0.004) return;
  if (add > 0) { if (G.frame !== budF) refresh(); a *= 1 - add * (1 - BUD); }
  const c = rot ? Math.cos(rot) : 1, s = rot ? Math.sin(rot) : 0;
  M6[0] = c; M6[1] = s; M6[2] = -s; M6[3] = c; M6[4] = x; M6[5] = y;
  T4[0] = col[0]; T4[1] = col[1]; T4[2] = col[2]; T4[3] = a > 1 ? 1 : a;
  rd.affine(sh, M6, -w / 2, -h / 2, w, h, T4, null, add);
}
/** A procedural effect (gpu/fxshader.js) centred on (x, y): kind FK.fire | puff | sigil | blast | frost | wall | orb | ring.
 *  prm: the kind's own parameter (a blast's age 0..1, a frost's growth 0..1); seed: its own noise; col2: a second colour.
 *    fire   a tongue, root at the bottom of w x h, tip up (turn it with rot)      wall   a body of fire standing on the bottom edge
 *    blast  a fireball by age: swelling, torn open, gone to soot                  orb    a swirling heart in a bright skin
 *    frost  a six-armed crystal burst growing from its middle                     ring   a torn shock front
 *    sigil  an engraved circle with its turning star (add 0 = its ink)           puff   a rolling lump of fire (add 1) or smoke (add 0) */
export function shade(rd, kind, x, y, w, h, rot, col, a = 1, add = 1, prm = 0, seed = 0, col2 = null) {
  if (a <= 0.004) return;
  if (add > 0) { if (G.frame !== budF) refresh(); a *= 1 - add * (1 - BUD) * 0.6; }
  rd.fx(kind, x, y, w, h, rot, col, a, add, prm, seed, col2);
}
/** A fireball that lives out its life at (x, y): r its radius at full size. o: { life, col, rise, delay, layer, add } */
export function fireball(x, y, r, o = {}) {
  const seed = Math.random() * 20, col = o.col || PAL.fire.body, life = o.life || 0.85;
  return fx({ t: -(o.delay || 0), life, layer: o.layer, paint(rd, e, u) { shade(rd, FK.blast, x, y - (o.rise ?? r * 0.35) * u * u, r * 2.5, r * 2.5, 0, col, Math.min(1, (1 - u) * 6), o.add ?? 0.75, u, seed); } });
}
/** Frost growing out over the floor (flat) or in the air (sq 1): a six-armed crystal burst. o: { life, grow, col, sq, layer, a } */
export function frostBurst(x, y, r, o = {}) {
  const seed = Math.random() * 20, col = o.col || PAL.cold.core, life = o.life || 1.6, gt = o.grow || 0.3, sq = o.sq ?? 0.22;
  return fx({ life, layer: o.layer ?? 'mid', paint(rd, e, u) { shade(rd, FK.frost, x, y, r * 2, r * 2 * sq, 0, col, (o.a ?? 0.9) * Math.min(1, (1 - u) * 3), 1, easeOut3(Math.min(1, e.t / gt)), seed); } });
}
/** A sprite under a free 2x2 (skews, mirrors): axis X = (ax, ay), axis Y = (bx, by), centred on (x, y). */
export function sprM(rd, sh, x, y, ax, ay, bx, by, col, a = 1, add = 1, flipU = false) {
  if (!sh || a <= 0.004) return;
  if (add > 0) { if (G.frame !== budF) refresh(); a *= 1 - add * (1 - BUD); }
  M6[0] = ax; M6[1] = ay; M6[2] = bx; M6[3] = by; M6[4] = x; M6[5] = y;
  T4[0] = col[0]; T4[1] = col[1]; T4[2] = col[2]; T4[3] = a > 1 ? 1 : a;
  rd.affine(sh, M6, -0.5, -0.5, 1, 1, T4, null, add, flipU);
}
/** A shape stretched along a segment (its texture's x runs from p0 to p1). ext: overlap past both ends. */
export function seg(rd, sh, x0, y0, x1, y1, w, col, a = 1, add = 1, ext = 0) {
  const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy); if (len < 0.5) return;
  spr(rd, sh, (x0 + x1) / 2, (y0 + y1) / 2, len + ext * 2, w, Math.atan2(dy, dx), col, a, add);
}
export const glow = (rd, x, y, r, col, a = 1, add = 1) => spr(rd, S.glow, x, y, r * 2, r * 2, 0, col, a, add);
/** A hot spot: the element's glow with a small near-white heart (the heart is 0.3 r; keep r small). */
export function hot(rd, x, y, r, col, a = 1, core = WHITE) { spr(rd, S.glow, x, y, r * 2, r * 2, 0, col, a * 0.8, 1); spr(rd, S.glow, x, y, r * 0.7, r * 0.7, 0, core, a, 1); }
export const ring = (rd, x, y, rx, ry, col, a = 1, add = 1, sh = S.ringT) => spr(rd, sh, x, y, rx * 2, ry * 2, 0, col, a, add);
/** The upper half of a ring standing on y (a dome's outline: bright rim, faint inside). */
export const dome = (rd, x, y, rx, ry, col, a = 1, add = 1, sh = S.dome) => spr(rd, sh, x, y - ry / 2, rx * 2, ry, 0, col, a, add);
/** A flat disc lying on the floor, turned by `rot` in its own plane and foreshortened by sq (a turning glyph circle). */
export function disc(rd, sh, x, y, r, sq, rot, col, a = 1, add = 1) { const c = Math.cos(rot) * r * 2, s = Math.sin(rot) * r * 2; sprM(rd, sh, x, y, c, s * sq, -s, c * sq, col, a, add); }
/** A dark underlay (normal blend) for a glow that must read on a bright wall. */
export const under = (rd, x, y, rx, ry, a = 0.35, col = INK) => spr(rd, S.glow, x, y, rx * 2, ry * 2, 0, col, a, 0);
/** A four-armed star flare (thin, crisp): level arm, shorter upright arm. */
export function flare(rd, x, y, r, col, a = 1, rot = 0, k = 0.6) { spr(rd, S.streak, x, y, r * 2, r * 0.22, rot, col, a, 1); spr(rd, S.streak, x, y, r * 2 * k, r * 0.18, rot + Math.PI / 2, col, a, 1); }
/** A tapered stroke along a flat [x,y,...] path: width w0 -> w1, drawn up to `frac` of its length. */
export function path(rd, pts, w0, w1, col, a = 1, add = 1, sh = S.line, frac = 1, ext = 1) {
  const n = pts.length / 2 - 1, m = Math.min(n, Math.ceil(n * frac));
  for (let i = 0; i < m; i++) { const u = i / n; seg(rd, sh, pts[i * 2], pts[i * 2 + 1], pts[i * 2 + 2], pts[i * 2 + 3], lerp(w0, w1, u), col, a, add, ext); }
}

// ------------------------------------------------------------------ noise
const h2 = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
export function noise2(x, y) { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf); return lerp(lerp(h2(xi, yi), h2(xi + 1, yi), u), lerp(h2(xi, yi + 1), h2(xi + 1, yi + 1), u), v); }
export const noise1 = (x, seed = 0) => noise2(x, seed * 17.13);
/** a divergence-free flow (swirls without clumping): returns [dx, dy] in about -1..1 */
export function curl(x, y, e = 0.35) { return [(noise2(x, y + e) - noise2(x, y - e)) / e, -(noise2(x + e, y) - noise2(x - e, y)) / e]; }

// ------------------------------------------------------------------ lightning
/** A jagged path a -> b by midpoint displacement. Returns a flat [x, y, ...]. R: a random source (seeded). */
export function jag(x0, y0, x1, y1, rough = 0.22, R = Math.random, min = 16) {
  let pts = [x0, y0, x1, y1], d = Math.hypot(x1 - x0, y1 - y0) * rough;
  while (d > 1.5 && Math.hypot(pts[2] - pts[0], pts[3] - pts[1]) > min) {
    const out = [pts[0], pts[1]];
    for (let i = 0; i + 3 < pts.length; i += 2) { const ax = pts[i], ay = pts[i + 1], bx = pts[i + 2], by = pts[i + 3], L = Math.hypot(bx - ax, by - ay) || 1, o = (R() - 0.5) * d; out.push((ax + bx) / 2 - (by - ay) / L * o, (ay + by) / 2 + (bx - ax) / L * o, bx, by); }
    pts = out; d *= 0.56;
  }
  return pts;
}
/** A trunk with branches peeling off it (and twigs off them). o: { n, rough, spread (rad), reach (0..1 of the trunk), R } */
export function forkBolt(x0, y0, x1, y1, o = {}) {
  const R = o.R || Math.random, trunk = jag(x0, y0, x1, y1, o.rough ?? 0.22, R), br = [], n = o.n ?? 3, len = Math.hypot(x1 - x0, y1 - y0), base = Math.atan2(y1 - y0, x1 - x0), m = trunk.length / 2;
  for (let k = 0; k < n; k++) {
    const i = Math.max(1, Math.min(m - 2, Math.floor(m * (0.15 + 0.6 * R())))), bx = trunk[i * 2], by = trunk[i * 2 + 1], a = base + (R() < 0.5 ? -1 : 1) * (0.3 + R() * (o.spread ?? 0.7)), L = len * (o.reach ?? 0.4) * (0.4 + R() * 0.6);
    const b = jag(bx, by, bx + Math.cos(a) * L, by + Math.sin(a) * L, 0.3, R, 12); br.push(b);
    if (R() < 0.5 && b.length > 6) { const j = (b.length / 2 >> 1) * 2, a2 = a + (R() - 0.5) * 1.4, L2 = L * 0.45; br.push(jag(b[j], b[j + 1], b[j] + Math.cos(a2) * L2, b[j + 1] + Math.sin(a2) * L2, 0.3, R, 10)); }
  }
  return { trunk, br };
}
/** Draw a bolt: a dark underlay, a deep halo, the coloured body, a thin white core. Branches thin to their tips.
 *  o: { a, w (trunk px), frac (0..1 drawn), br (branch alpha 0..1), deep, core, halo } */
export function drawBolt(rd, b, col, o = {}) {
  const a = o.a ?? 1, w = o.w ?? 4, fr = o.frac ?? 1, ba = (o.br ?? 1) * a, deep = o.deep || mul(col, 0.55), core = o.core || WHITE, hk = o.halo ?? 1;
  path(rd, b.trunk, w * 2.2, w * 1.6, INK, 0.4 * a, 0, S.soft, fr);
  if (hk > 0) path(rd, b.trunk, w * 7, w * 5, deep, 0.5 * a * hk, 1, S.soft, fr, 3);
  if (ba > 0.02) for (const q of b.br) { if (hk > 0) path(rd, q, w * 3.2, w, deep, 0.4 * ba * hk, 1, S.soft, fr); path(rd, q, w * 0.9, w * 0.3, col, ba, 1, S.line, fr); }
  path(rd, b.trunk, w * 1.7, w * 1.25, col, a, 1, S.line, fr);
  path(rd, b.trunk, w * 0.62, w * 0.45, core, a, 1, S.line, fr);
}
/** THE lightning strike a -> b: a forked bolt redrawn on 2-1-3 frame holds, branches fading before the trunk, the
 *  trunk eroding into motes, contact sparks, a light. o: { el, col, w, life, forks, rough, spread, reach, layer,
 *  sparks (at b), scorch (ground y), lit, grow (seconds for the bolt to reach b), a, onEnd } */
export function boltFx(x0, y0, x1, y1, o = {}) {
  const pl = pal(o.el || 'light'), col = o.col || pl.body, life = o.life ?? 0.3, w = o.w ?? 4, seed0 = (Math.random() * 1e6) | 0, HOLD = [0.034, 0.017, 0.05];
  let bolt = null, hold = 0, hi = 0, gen = 0;
  if (o.lit !== false) { flashLight(x1, y1, 260 + w * 20, col, 0.9, 0.22); flashLight((x0 + x1) / 2, (y0 + y1) / 2, 200 + w * 20, col, 0.6, 0.16); }
  if (o.sparks !== false) sparks(x1, y1, o.sparks ?? 6, { col: pl.core, cool: pl.deep, speed: 300, life: 0.28, floor: o.scorch });
  if (o.scorch != null) mark('burn', x1, o.scorch, 60 + w * 8, { el: o.el || 'light', dur: 2.5 });
  return fx({ life, layer: o.layer, kind: 'bolt',
    tick(e, dt) { hold -= dt; if (hold <= 0 || !bolt) { hold = HOLD[hi++ % 3]; bolt = forkBolt(x0, y0, x1, y1, { n: o.forks ?? 3, rough: o.rough ?? 0.2, spread: o.spread, reach: o.reach, R: seeded(seed0 + gen++ * 7919) }); }
      if (e.t > life * 0.6 && !e.eroded) { e.eroded = true; const t = bolt.trunk; for (let i = 2; i < t.length - 2; i += 4) if (Math.random() < 0.6) G.parts.add({ shape: 'mote', x: t[i], y: t[i + 1], vx: rnd(-20, 20), vy: rnd(-30, 20), life: rnd(0.2, 0.45), size: rnd(4, 8), size2: 1, col: pl.body }); if (o.onEnd) o.onEnd(); } },
    paint(rd, e, u) { if (!bolt) return; const k = (o.a ?? 1) * (u < 0.55 ? 1 : 1 - (u - 0.55) / 0.45); drawBolt(rd, bolt, col, { a: k, w: w * (u < 0.2 ? 1.25 : 1), br: Math.max(0, 1 - u * 2.2), deep: pl.deep, frac: o.grow ? Math.min(1, e.t / o.grow) : 1 }); if (u < 0.25) hot(rd, x1, y1, 26 + w * 5, col, 1 - u * 4); } });
}

// ------------------------------------------------------------------ effects
/** Add a look to the world: { life, layer: 'sky' | 'back' | 'mid' | 'top' (default) | 'over', tick?(e, dt) -> false to end,
 *  paint(rd, e, u) }. e.t is its age, u = t / life. Layers: sky = behind the world, back = on the terrain (under the floor marks' feet), mid = on the floor behind the
 *  fighters, top = over them, over = after the light pass (hostile warnings). */
export function fx(e) {
  e.fx = true; e.t = e.t || 0; if (e.life == null) e.life = 1;
  if (e.layer === 'back') e.back = true; else if (e.layer === 'sky') e.sky = true; else if (e.layer === 'mid') e.mid = true; else if (e.layer === 'over') e.over = true;
  e.upd = (dt) => { e.t += dt; if (e.tick && e.t >= 0 && e.tick(e, dt) === false) return false; return e.t < e.life; };
  e.draw = (rd) => { if (e.t >= 0 && e.paint) e.paint(rd, e, Math.min(1, e.t / e.life)); };
  G.effects.push(e); return e;
}
/** Run fn after t seconds of game time. */
export const after = (t, fn) => { G.effects.push({ upd(dt) { t -= dt; if (t <= 0) { fn(); return false; } return true; }, draw() {} }); };

/** The last positions of a moving thing as one tapering stroke behind it. */
export class Ribbon {
  constructor(n = 12, every = 1 / 70) { this.n = n; this.x = new Float32Array(n); this.y = new Float32Array(n); this.h = 0; this.c = 0; this.t = 0; this.every = every; }
  push(dt, x, y) { this.t -= dt; if (this.t > 0) return; this.t = this.every; this.x[this.h] = x; this.y[this.h] = y; this.h = (this.h + 1) % this.n; if (this.c < this.n) this.c++; }
  /** head (hx, hy), width w at the head tapering to nothing, alpha fading back. wob: sideways sway (px) for wisps. */
  draw(rd, hx, hy, w, col, a = 0.7, add = 1, sh = S.ribbon, wob = 0, t = 0) {
    let px = hx, py = hy;
    for (let i = 1; i <= this.c; i++) { const j = (this.h - i + this.n) % this.n, u = 1 - i / (this.c + 1); let qx = this.x[j], qy = this.y[j]; if (wob) qy += Math.sin(i * 0.9 + t * 9) * wob * (1 - u); seg(rd, sh, px, py, qx, qy, w * (0.15 + 0.85 * u), col, a * u, add, 1); px = qx; py = qy; }
  }
}

// ------------------------------------------------------------------ particles (G.parts, see gfx/fx.js)
/** Short streaks thrown out on gravity, stretched along their velocity, white-hot while fast and cooling.
 *  o: { col, cool, speed, life, dir, arc, g, floor, size } */
export function sparks(x, y, n, o = {}) {
  const c0 = o.hot || WHITE, c1 = o.col || [1, 0.85, 0.5], c2 = o.cool || mul(c1, 0.5), sp = o.speed || 320;
  for (let i = N(n); i > 0; i--) { const a = (o.dir ?? -Math.PI / 2) + (Math.random() - 0.5) * (o.arc ?? TAU), v = sp * rnd(0.35, 1.15); G.parts.add({ shape: 'taper', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: o.g ?? 900, drag: 1.2, life: (o.life || 0.4) * rnd(0.6, 1.3), size: (o.size || 16) * rnd(0.7, 1.3), asp: 0.14, orient: true, str: 0.0035, ramp: [c0, c1, c2], floor: o.floor ?? null, bounce: 0.45 }); }
}
/** Embers: flickering motes on a curl flow, rising and cooling. o: { r, rise, life, size, ramp, front } */
export function embers(x, y, n, o = {}) {
  const r = o.r || 30, rp = o.ramp || PAL.fire.life.slice(1);
  for (let i = N(n); i > 0; i--) G.parts.add({ shape: 'dot', x: x + rnd(-r, r), y: y + rnd(-r, r) * (o.flat ?? 0.4), vx: rnd(-25, 25), vy: -rnd(30, o.rise || 120), life: (o.life || 1.1) * rnd(0.6, 1.3), size: (o.size || 4) * rnd(0.6, 1.4), size2: 1, ramp: rp, flick: 0.5, curl: 60, drag: 0.6, front: o.front !== false });
}
/** Flame tongues licking up from a spot. o: { r, h (size), rise, life, ramp, lean (vx) } */
export function tongues(x, y, n, o = {}) {
  const r = o.r || 20, rp = o.ramp || PAL.fire.life;
  for (let i = N(n); i > 0; i--) { const s = (o.h || 40) * rnd(0.6, 1.25); G.parts.add({ shape: 'tongue' + (i % 3), x: x + rnd(-r, r), y: y - s * 0.3, vx: (o.lean || 0) + rnd(-18, 18), vy: -rnd(30, o.rise || 110), life: (o.life || 0.42) * rnd(0.7, 1.3), size: s * 0.5, size2: s * 0.28, asp: 2, rot: rnd(-0.22, 0.22) + (o.rot || 0), ramp: rp, a: o.a ?? 0.9, fin: 0.15, front: o.front !== false }); }
}
/** Lumpy fire / light puffs (additive, on a colour ramp). o: { r, size, grow, speed, dir, arc, life, ramp, a, g } */
export function puffs(x, y, n, o = {}) {
  const rp = o.ramp || PAL.fire.life;
  for (let i = N(n); i > 0; i--) { const a = (o.dir ?? 0) + (Math.random() - 0.5) * (o.arc ?? TAU), v = (o.speed || 60) * rnd(0.3, 1.1), s = (o.size || 40) * rnd(0.7, 1.3); G.parts.add({ shape: 'puff' + (i & 3), x: x + rnd(-1, 1) * (o.r || 0), y: y + rnd(-1, 1) * (o.r || 0) * (o.flat ?? 1), vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: o.g ?? -60, drag: o.drag ?? 2, life: (o.life || 0.45) * rnd(0.7, 1.3), size: s, size2: s * (o.grow ?? 1.6), rot: rnd(TAU), spin: rnd(-1.5, 1.5), ramp: rp, a: o.a ?? 0.55, add: o.add ?? 1, fin: o.fin ?? 0.1, front: o.front !== false }); }
}
/** Smoke: shaded puffs in normal blend, arriving late and outliving everything. o: { r, size, grow, rise, life, col, a, delay, front, speed } */
export function smoke(x, y, n, o = {}) {
  const col = o.col || SOOT;
  for (let i = N(n); i > 0; i--) { const s = (o.size || 46) * rnd(0.7, 1.3), a = rnd(TAU), v = (o.speed || 30) * rnd(0.2, 1); G.parts.add({ shape: 'puff' + (i & 3), x: x + rnd(-1, 1) * (o.r || 20), y: y + rnd(-1, 1) * (o.r || 20) * (o.flat ?? 0.5), vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.4 - rnd(20, o.rise || 70), drag: 1.2, life: (o.life || 1.6) * rnd(0.7, 1.3), size: s, size2: s * (o.grow ?? 2), rot: rnd(TAU), spin: rnd(-0.6, 0.6), col, a: o.a ?? 0.55, add: 0, fin: o.fin ?? 0.3, curl: 25, front: !!o.front }); }
}
/** Chunks of rock (or bone, ice): angular, shaded, tumbling on parabolas, bouncing on the floor. o: { col, speed, floor, size, dir, arc, life, shape } */
export function debris(x, y, n, o = {}) {
  for (let i = N(n); i > 0; i--) { const a = (o.dir ?? -Math.PI / 2) + (Math.random() - 0.5) * (o.arc ?? 2.2), v = (o.speed || 380) * rnd(0.4, 1.1); G.parts.add({ shape: o.shape || 'chunk' + (i & 1), x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 1500, life: (o.life || 0.9) * rnd(0.7, 1.2), size: (o.size || 12) * rnd(0.6, 1.5), rot: rnd(TAU), spin: rnd(-14, 14), col: o.col || [0.5, 0.46, 0.42], add: 0, floor: o.floor ?? null, bounce: 0.35 }); }
}
/** Glassy splinters (ice, crystal, bone): glinting, on gravity. o: { col, speed, floor, size, dir, arc, life, add } */
export function shards(x, y, n, o = {}) {
  for (let i = N(n); i > 0; i--) { const a = (o.dir ?? -Math.PI / 2) + (Math.random() - 0.5) * (o.arc ?? TAU), v = (o.speed || 300) * rnd(0.4, 1.1); G.parts.add({ shape: 'splinter', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 1100, life: (o.life || 0.7) * rnd(0.7, 1.2), size: (o.size || 9) * rnd(0.6, 1.4), asp: 2.6, rot: rnd(TAU), spin: rnd(-12, 12), col: o.col || [0.8, 0.95, 1], add: o.add ?? 0.35, floor: o.floor ?? null, bounce: 0.3, flick: 0.25 }); }
}
/** Small glints drifting (up by default). o: { r, col, rise, life, size, speed, g, shape } */
export function motes(x, y, n, o = {}) {
  const r = o.r || 24;
  for (let i = N(n); i > 0; i--) { const a = rnd(TAU), v = (o.speed || 30) * rnd(0.2, 1); G.parts.add({ shape: o.shape || 'mote', x: x + rnd(-r, r), y: y + rnd(-r, r) * (o.flat ?? 1), vx: Math.cos(a) * v, vy: Math.sin(a) * v - (o.rise ?? 60), g: o.g || 0, drag: 1, life: (o.life || 0.8) * rnd(0.6, 1.3), size: (o.size || 9) * rnd(0.6, 1.4), size2: 1, col: o.col || WHITE, a: o.a ?? 1, spin: rnd(-3, 3), fin: 0.15, curl: o.curl || 0, front: o.front !== false }); }
}
/** Things that flutter down (snow, ash, feathers, petals). o: { r, col, shape, size, fall, life, add } */
export function flakes(x, y, n, o = {}) {
  const r = o.r || 60;
  for (let i = N(n); i > 0; i--) G.parts.add({ shape: o.shape || 'dot', x: x + rnd(-r, r), y: y + rnd(-r, r) * (o.flat ?? 0.5), vx: (o.wind || 0) + rnd(-20, 20), vy: rnd(0.5, 1) * (o.fall || 80), life: (o.life || 1.4) * rnd(0.7, 1.3), size: (o.size || 4) * rnd(0.6, 1.5), asp: o.asp, rot: rnd(TAU), spin: rnd(-3, 3), col: o.col || WHITE, a: o.a ?? 0.9, add: o.add ?? 0.6, curl: o.curl ?? 70, fin: 0.2, floor: o.floor ?? null, bounce: 0, front: o.front !== false });
}
/** Low dust kicked along the floor. dir: -1 / 1 / 0 (both ways). */
export function dust(x, gy, n, dir = 0, o = {}) {
  for (let i = N(n); i > 0; i--) { const d = dir || (i % 2 ? 1 : -1), s = (o.size || 26) * rnd(0.7, 1.3); G.parts.add({ shape: 'puff' + (i & 3), x: x + rnd(-10, 10), y: gy - rnd(2, 10), vx: d * (o.speed || 150) * rnd(0.4, 1.1), vy: -rnd(10, 60), drag: 3.2, life: (o.life || 0.6) * rnd(0.7, 1.3), size: s, size2: s * 2.2, rot: rnd(TAU), col: o.col || DUST, a: o.a ?? 0.45, add: 0, fin: 0.15, front: !!o.front }); }
}

// ------------------------------------------------------------------ ground
/** The foothold under (x, y): { y, x1, x2 } or null (nothing within `reach` below). */
export function groundAt(x, y, reach = 240) { const p = dropTo(G.map.geo, x, y - 60); return p && p.y - y < reach ? p : null; }
/** Clamp a strip of half-width hw centred on x to the foothold p: returns [cx, hw] (or null if nothing is left). */
export function onPlat(p, x, hw) { const a = Math.max(p.x1, x - hw), b = Math.min(p.x2, x + hw); return b - a < 12 ? null : [(a + b) / 2, (b - a) / 2]; }
let MARKS = 0;
/** A mark left on the floor (the `mid` layer: on the terrain, behind the fighters), clipped to its foothold.
 *  kind: 'scorch' soot with cooling cinders | 'crust' basalt plates, seams that glow and cool | 'frost' rime and ferns |
 *  'crack' dark cracks | 'splat' a pool with a sheen | 'burn' a thin dark burn (lightning) | 'glyph' a fading sigil.
 *  o: { el, dur, col, a } */
export function mark(kind, x, y, w, o = {}) {
  const p = groundAt(x, y); if (!p || MARKS >= (fxQ() < 1 ? 6 : 16)) return null;
  const fit = onPlat(p, x, w / 2); if (!fit) return null;
  const [cx, hw] = fit, W = hw * 2, gy = p.y, dur = o.dur ?? 4, pl = pal(o.el || 'fire'), rot = rnd(-0.03, 0.03), flip = Math.random() < 0.5 ? -1 : 1, col = o.col;
  MARKS++;
  return fx({ life: dur, layer: 'mid', decal: true, tick(e) { if (e.t >= dur - 0.02 && !e.gone) { e.gone = true; MARKS = Math.max(0, MARKS - 1); } },
    paint(rd, e, u) {
      const fade = Math.min(1, e.t * 10, (1 - u) * 2.5) * (o.a ?? 1), cool = Math.max(0, 1 - e.t / 1.1);
      if (kind === 'scorch') { spr(rd, S.scorch, cx, gy + 2, W * flip, W * 0.16, rot, SOOT, 0.8 * fade, 0); if (cool > 0) { spr(rd, S.crack, cx, gy + 2, W * 0.7, W * 0.12, rot, pl.body, cool * fade, 1); spr(rd, S.glow, cx, gy, W * 0.9, W * 0.12, 0, pl.deep, 0.5 * cool * fade, 1); } }
      else if (kind === 'crust') { spr(rd, S.scorch, cx, gy + 2, W * 1.1, W * 0.17, rot, SOOT, 0.75 * fade, 0); spr(rd, S.plates, cx, gy + 3, W * 0.9 * flip, W * 0.16, 0, [0.09, 0.075, 0.07], 0.95 * fade, 0); const c2 = Math.max(0, 1 - e.t / 1.6); if (c2 > 0) spr(rd, S.seams, cx, gy + 3, W * 0.9 * flip, W * 0.16, 0, mix(pl.deep, pl.core, c2 * c2), c2 * fade, 1); }
      else if (kind === 'frost') { const g = Math.min(1, e.t * 4); spr(rd, S.scorch, cx, gy + 1, W * g, W * 0.12, 0, [0.75, 0.9, 1], 0.4 * fade, 0.5); for (const s of [-1, 1]) spr(rd, S.fern, cx + s * W * 0.25 * g, gy - W * 0.03, W * 0.5 * g * s, W * 0.2, 0, [0.85, 0.96, 1], 0.6 * fade, 0.6); }
      else if (kind === 'crack') { spr(rd, S.scorch, cx, gy + 2, W, W * 0.13, rot, [0.05, 0.04, 0.04], 0.55 * fade, 0); spr(rd, S.crack, cx, gy + 2, W * 0.95 * flip, W * 0.16, rot, [0.03, 0.025, 0.025], 0.9 * fade, 0); spr(rd, S.crack, cx - 1, gy + 1, W * 0.95 * flip, W * 0.16, rot, [0.6, 0.55, 0.5], 0.18 * fade, 0); }
      else if (kind === 'splat') { const c = col || pl.deep, pu = 0.85 + 0.15 * Math.sin(e.t * 2.4); spr(rd, S.splat, cx, gy + 2, W * flip, W * 0.17, 0, mul(c, 0.45), 0.9 * fade, 0); spr(rd, S.splat, cx, gy + 1, W * 0.86 * flip, W * 0.11, 0, c, 0.5 * fade * pu, 0.6); spr(rd, S.streak, cx - W * 0.12, gy - 1, W * 0.4, 5, 0, pl.hot, 0.35 * fade * pu, 1); }
      else if (kind === 'burn') { spr(rd, S.scorch, cx, gy + 2, W, W * 0.1, rot, [0.03, 0.03, 0.06], 0.7 * fade, 0); if (cool > 0) spr(rd, S.crack, cx, gy + 2, W * 0.8, W * 0.1, rot, pl.body, 0.8 * cool * fade, 1); }
      else if (kind === 'glyph') { const c = col || pl.body; spr(rd, S.glyph, cx, gy + 2, W, W * 0.2, 0, INK, 0.4 * fade, 0); spr(rd, S.glyph, cx, gy + 1, W, W * 0.2, 0, c, 0.5 * fade, 1); }
    } });
}
export const clearMarks = () => { MARKS = 0; };

// ------------------------------------------------------------------ weight: how big and loud a look is
const TIER_K = [0.86, 1.05, 1.28, 1.6], TIER_N = [0.7, 1, 1.4, 1.9];
/** tier 0 (early: punchy, compact) .. 3 (end-game set pieces that light the scene), k = size, n = particle counts.
 *  Uses the tier / power the skill passed if it did; else the skill's tree row, cooldown and damage mod, and the level. */
export function weightOf(o, sk, owner) {
  const root = owner ? owner.owner || owner : null; let tier;
  if (o && o.tier != null) tier = o.tier;
  else if (sk) { const m = sk.m || {}; tier = sk.row + ((sk.row === 2 && ((m.cd || 0) >= 20 || (m.pow || 1) >= 1.4 || (m.dmg || 0) >= 260)) || (sk.row === 1 && (m.cd || 0) >= 30) ? 1 : 0); }
  else tier = root && root.kind === 'mob' ? (root.boss ? 2 : root.elite ? 1 : 0) : 0;
  tier = clamp(Math.round(tier), 0, 3);
  const lv = root && root.lvl ? Math.min(1, root.lvl / 60) : 0.3, pw = o && o.power ? clamp(o.power, 0.7, 1.5) : 1;
  return { tier, k: TIER_K[tier] * (0.94 + 0.12 * lv) * (0.8 + 0.2 * pw), n: TIER_N[tier], big: tier >= 2, ult: tier >= 3 };
}

// ------------------------------------------------------------------ screen
const calm = () => G.settings.reduceFlashing || G.settings.flashes === false;
/** A full-screen flash, small and rare: capped at 0.2 (0.06 with Reduce flashing), once per 150 ms. */
export function flash(a, col = WHITE) { if (G.time - (flash.t || 0) < 0.15) return; flash.t = G.time; const P = G.rd.post; a = Math.min(calm() ? 0.06 : 0.2, a); if (a > P.flash) { P.flash = a; P.flashCol = col; } }
/** A beat of hit-stop for the biggest landings only (30-60 ms). */
export const hitStop = (s) => { G.hitStop = Math.max(G.hitStop || 0, Math.min(0.06, s)); };
export const shake = (s) => { G.cam.shake = Math.max(G.cam.shake, s); };
/** The post pass's shockwave ring for a set piece (the nearest thing this renderer has to a refraction pass). */
export const shockwave = (x, y, col, k = 1) => { if (!calm()) pulse(x, y, col, k); };
