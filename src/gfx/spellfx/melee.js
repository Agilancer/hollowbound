// Spell effects: melee swings and motion (dash, leap, whirl). See spellfx.js for the registry and the slots.
// After Velscour's spellfx_melee.js, rebuilt for a side view. A swing leaves a weapon SMEAR: a crescent pivoting at the
// shoulder, swept by its head in ~80 ms, held a beat, then its tail chases the head as it fades. Thin bands (a faint
// body, the class-accent rim, a bright leading edge) so the hero and the foe stay visible. Physical blows are warm
// steel with the class's accent on the rim; elemental swings wear their element; shadow is ink with one teal edge.
// Smashes come down overhead into cracked floor, thrusts fire a lance streak through a standing ring, spins draw one
// flat ring (its far half behind the fighters), claws rake three times, jaws snap. Whirls keep ring smears turning and
// drag dust round the feet; dashes leave speed lines, a kick of dust, a skid (a bow shock for charges); leaps a take-off
// puff, an air ribbon and a landing accent (the landing blast itself is the blast hooks').
import { G, rnd, clamp, S, TAU, pal, PAL, spr, sprM, glow, hot, ring, flare, mix, mul, hex, WHITE, INK, DUST, STEEL, fx, Ribbon, sparks, embers,
  tongues, puffs, smoke, debris, shards, motes, flakes, dust, groundAt, mark, flashLight, light, easeOut, easeOut3, sstep, lerp, N, seen } from './kit.js';
import { defShape } from './shapes.js';
import { KIND } from './elem.js';
import { drawMesh } from '../fx3d.js';

// ------------------------------------------------------------------ textures
// a band across a smear: v = 0 is the leading (outer) edge, falling off inward
defShape('ml_band', 8, 64, (g) => { const r = g.createLinearGradient(0, 0, 0, 64); r.addColorStop(0, 'rgba(255,255,255,0)'); r.addColorStop(0.05, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,0.62)'); r.addColorStop(0.7, 'rgba(255,255,255,0.2)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 8, 64); });
// a lance streak pointing right: a hair of a tail swelling to a long leaf, a needle point
defShape('ml_lance', 256, 32, (g) => {
  const leaf = (h, a) => { const r = g.createLinearGradient(0, 0, 256, 0); r.addColorStop(0, 'rgba(255,255,255,0)'); r.addColorStop(0.55, `rgba(255,255,255,${a * 0.6})`); r.addColorStop(1, `rgba(255,255,255,${a})`); g.fillStyle = r; g.beginPath(); g.moveTo(0, 16); g.bezierCurveTo(90, 16 - h * 0.35, 170, 16 - h, 205, 16 - h); g.quadraticCurveTo(236, 16 - h * 0.6, 256, 16); g.quadraticCurveTo(236, 16 + h * 0.6, 205, 16 + h); g.bezierCurveTo(170, 16 + h, 90, 16 + h * 0.35, 0, 16); g.fill(); };
  leaf(15, 0.3); leaf(10, 0.55); leaf(5, 1);
});

// ------------------------------------------------------------------ palettes
const ACCENT = { barbarian: '#ff7a32', monk: '#ffac36', paladin: '#ffd060', dragoon: '#a8b6c6', dragon_knight: '#ff6a3a', rogue: '#a07ad8', ninja: '#a07ad8',
  death_knight: '#9ab6d4', lancer: '#e0c47a', boomerang_knight: '#6ad4b4', totem_master: '#72d4a8', gunner: '#ffc060', bard: '#ff7c9c', slime_lord: '#5aa0ff',
  carrion_witch: '#a8d060', necromancer: '#a88aff', ranger: '#a8d880', wizard: '#ff9a50' };
const PALS = {}, STEEL_SPARK = [[1, 0.98, 0.9], [1, 0.86, 0.6], [0.78, 0.4, 0.12]];
/** a swing's colours: body (the faint inner band), rim (additive, the class accent on steel), edge (the bright leading
 *  hairline), deep (additive bodies of streaks and fronts), spark [hot, col, cool], badd (the body's blend) */
function palOf(el, cls) {
  el = el || 'phys'; const key = el === 'phys' ? 'phys:' + (cls || '') : el; if (PALS[key]) return PALS[key];
  let P;
  if (el === 'phys') { const ac = hex(ACCENT[cls] || '#e2b878'); P = { body: mix([0.72, 0.66, 0.56], ac, 0.18), rim: ac, edge: [0.96, 0.93, 0.85], deep: mix([0.42, 0.37, 0.3], ac, 0.45), spark: STEEL_SPARK, badd: 0.4, glow: mix(STEEL, ac, 0.5) }; }
  else if (el === 'blood') P = { body: [0.6, 0.06, 0.12], rim: [1, 0.2, 0.26], edge: [1, 0.62, 0.6], deep: [0.5, 0.03, 0.08], spark: [[1, 0.82, 0.82], [1, 0.38, 0.44], [0.4, 0.04, 0.07]], badd: 0.25, glow: [1, 0.19, 0.25] };
  else if (el === 'shadow') { const pl = PAL.shadow; P = { body: [0.05, 0.025, 0.09], rim: pl.deep, edge: pl.rim, deep: pl.deep, spark: [pl.hot, pl.core, pl.deep], badd: 0, glow: pl.body, ink: true }; }
  else { const pl = pal(el); P = { body: mix(pl.body, pl.deep, 0.5), rim: pl.body, edge: pl.core, deep: pl.deep, spark: [pl.hot, pl.core, pl.deep], badd: 0.7, glow: pl.body }; }
  P.el = el; P.k = KIND(el);
  return (PALS[key] = P);
}

// ------------------------------------------------------------------ the crescent
const full = (f) => (f < 0.84 ? Math.pow(f / 0.84, 0.62) : 1 - 0.5 * ((f - 0.84) / 0.16) ** 2);      // a slash: fat most of its length
const heavyP = (f) => (f < 0.86 ? Math.pow(f / 0.86, 0.75) : 1 - 0.45 * ((f - 0.86) / 0.14) ** 2);   // a smash: full-bodied
const sym = (f) => Math.pow(Math.sin(Math.PI * clamp(f, 0, 1)), 0.8);                              // rakes: pointed both ends
/** A band along an ellipse's arc (centre px, py; radii rx, ry; mirrored by fd) from the tail angle ta to the head ha:
 *  th * pf(f) thick inward, alpha rising to the head. half: 1 = only the near side (sin >= 0), -1 only the far side. */
function crescent(rd, px, py, rx, ry, fd, ta, ha, th, pf, col, a, add, n = 14, half = 0) {
  if (a <= 0.01 || Math.abs(ha - ta) < 0.02) return;
  const d = (ha - ta) / n, sq = ry / rx; let c0 = Math.cos(ta), s0 = Math.sin(ta);
  for (let i = 0; i < n; i++) {
    const f = (i + 0.5) / n, a1 = ta + d * (i + 1), c1 = Math.cos(a1), s1 = Math.sin(a1), t = th * pf(f), am = ta + d * (i + 0.5), sm = Math.sin(am);
    if (t > 0.6 && !(half && sm * half < -0.02)) {
      const x0 = px + fd * c0 * rx, y0 = py + s0 * ry, x1 = px + fd * c1 * rx, y1 = py + s1 * ry, ix = -fd * Math.cos(am) * t, iy = -sm * t * sq;
      sprM(rd, S.ml_band, (x0 + x1) / 2 + ix / 2, (y0 + y1) / 2 + iy / 2, (x1 - x0) * 1.04, (y1 - y0) * 1.04, ix, iy, col, a * Math.min(1, 0.06 + f * 1.3), add);
    }
    c0 = c1; s0 = s1;
  }
}
/** what flies off the weapon's tip while it sweeps: sparks along the motion and a little of the element */
function tipFx(x, y, dir, P, W, gy) {
  sparks(x, y, 1, { hot: P.spark[0], col: P.spark[1], cool: P.spark[2], speed: 230, dir, arc: 0.9, life: 0.18, size: 13, floor: gy });
  const k = P.k;
  if (k === 'fire') { if (Math.random() < 0.7) tongues(x, y + 8, 1, { r: 6, h: 30 * W.k, life: 0.28, rise: 70 }); if (Math.random() < 0.4) embers(x, y, 1, { r: 8, rise: 100, life: 0.7 }); }
  else if (k === 'cold') { if (Math.random() < 0.6) shards(x, y, 1, { col: PAL.cold.core, speed: 160, dir, arc: 1.2, size: 7, life: 0.45, floor: gy }); else motes(x, y, 1, { r: 6, shape: 'rime', col: PAL.cold.core, size: 10, rise: 6, life: 0.5 }); }
  else if (k === 'blood' || k === 'tox') { if (Math.random() < 0.8) G.parts.add({ shape: 'drop', x, y, vx: Math.cos(dir) * rnd(120, 280), vy: Math.sin(dir) * rnd(120, 280) - 40, g: 900, life: 0.5, size: rnd(5, 9), asp: 1.7, orient: true, col: k === 'blood' ? [0.72, 0.05, 0.08] : pal(P.el).body, add: k === 'blood' ? 0.05 : 0.4, floor: gy, bounce: 0 }); }
  else if (k === 'dark') { if (Math.random() < 0.5) G.parts.add({ shape: 'wisp', x, y, vy: -rnd(30, 80), life: 0.5, size: rnd(16, 24), col: PAL.shadow.body, add: 0.5, a: 0.6, fin: 0.2, curl: 40 }); }
  else if (k === 'holy' || k === 'arc' || k === 'light') { if (Math.random() < 0.6) motes(x, y, 1, { r: 5, col: P.edge, rise: k === 'holy' ? 60 : 20, life: 0.45, size: 8 }); }
}
/** One weapon smear on the actor a. o: { fd, px, py (the pivot, from a.x / a.cy), rx, ry, a0 -> a1 (tail -> head angle),
 *  th, pf, P, W, life, sweep, delay, rake (thin claw mark), ba (body alpha), n, ring (a flat ring: the far half is drawn
 *  on the mid layer), onEnd(x, y) when the head arrives, quiet (no tip sparks) } */
function swing(a, o) {
  const P = o.P, W = o.W, life = o.life ?? 0.27, ts = o.sweep ?? 0.085, hold = ts + (o.hold ?? 0.05), sg = Math.sign(o.a1 - o.a0) || 1, n = o.n || 14;
  let acc = 0, done = false;
  const headA = (t) => lerp(o.a0, o.a1, easeOut3(clamp(t / ts, 0, 1)));
  const paint = (half) => (rd, e) => {
    const t = e.t, x = a.x + o.px, y = a.cy + o.py, ha = headA(t), c = t <= hold ? 0 : sstep((t - hold) / (life - hold)), ta = lerp(o.a0, ha, c * 0.97), al = 1 - c * c, th = o.th;
    if (o.rake) { crescent(rd, x, y, o.rx, o.ry, o.fd, ta, ha, th * 2.2, sym, INK, 0.45 * al, 0, n, half); crescent(rd, x, y, o.rx, o.ry, o.fd, ta, ha, th * 1.5, sym, P.rim, 0.6 * al, 1, n, half); crescent(rd, x, y, o.rx, o.ry, o.fd, ta, ha, th * 0.7, sym, P.edge, al, 1, n, half); return; }
    crescent(rd, x, y, o.rx, o.ry, o.fd, ta, ha, th, o.pf, P.body, (o.ba ?? 0.5) * al, P.badd, n, half);
    crescent(rd, x, y, o.rx * 1.012, o.ry * 1.012, o.fd, ta, ha, th * 0.42, o.pf, P.rim, 0.6 * al, 1, n, half);
    crescent(rd, x, y, o.rx, o.ry, o.fd, ta, ha, Math.max(5, th * 0.17), o.pf, P.edge, 0.95 * al, 1, n, half);
    if (t < hold && !(half < 0)) { const hx = x + o.fd * Math.cos(ha) * o.rx, hy = y + Math.sin(ha) * o.ry; if (!half || Math.sin(ha) >= 0) glow(rd, hx, hy, 9 * W.k, P.glow, 0.7); }
  };
  const e = fx({ t: -(o.delay || 0), life, layer: o.layer,
    tick(e2, dt) {
      const x = a.x + o.px, y = a.cy + o.py;
      if (e2.t < ts) { acc += dt; if (acc > 0.021 && !o.quiet) { acc = 0; const ha = headA(e2.t); tipFx(x + o.fd * Math.cos(ha) * o.rx, y + Math.sin(ha) * o.ry, Math.atan2(Math.cos(ha) * o.ry * sg, -o.fd * Math.sin(ha) * o.rx * sg), P, W, a.body && a.body.plat ? a.y : null); } }
      else if (!done) { done = true; if (o.onEnd) o.onEnd(x + o.fd * Math.cos(o.a1) * o.rx, y + Math.sin(o.a1) * o.ry); }
    },
    paint: paint(o.ring ? 1 : 0) });
  if (o.ring) fx({ t: -(o.delay || 0), life, layer: 'mid', paint: paint(-1) });
  return e;
}

// ------------------------------------------------------------------ the floor under a blow
/** A blow lands on the floor at (x, gy): a flat shock racing both ways, an impact star, dust, grit, cracks, the element. */
function groundHit(x, gy, r, P, W, fd = 1) {
  if (!seen(x, r)) return; const k = P.k, pl = pal(P.el);
  fx({ life: 0.28, layer: 'mid', paint(rd, e, u) { const q = 0.3 + 0.7 * easeOut3(u), al = (1 - u) * (1 - u); spr(rd, S.streak, x, gy - 3, r * 2.5 * q, 18 * W.k, 0, P.deep, 0.6 * al, 1); spr(rd, S.streak, x, gy - 3, r * 2.3 * q, 5, 0, P.edge, 0.9 * al, 1); } });
  fx({ life: 0.075, paint(rd, e, u) { flare(rd, x, gy - 8, r * 0.6 * (0.7 + u * 0.5), P.edge, 1 - u, -0.25 * fd, 0.4); glow(rd, x, gy - 8, r * 0.3, P.glow, 0.6 * (1 - u)); } });
  // two low fronts of dust rolling away from the blow, grit thrown up, cracks left behind
  dust(x, gy, 5 * W.n, 0, { speed: r * 2.6, size: r * 0.3, a: 0.5 }); debris(x, gy - 6, 3 * W.n, { floor: gy, speed: r * 3.2, size: 8 + W.tier * 2, arc: 1.8 });
  sparks(x, gy - 6, 5 * W.n, { hot: P.spark[0], col: P.spark[1], cool: P.spark[2], speed: r * 3.4, life: 0.3, floor: gy, dir: -Math.PI / 2 + 0.3 * fd, arc: 2.2 });
  if (k === 'fire') { tongues(x, gy - 2, 4 * W.n, { r: r * 0.5, h: 46 * W.k, life: 0.4 }); embers(x, gy - 10, 4 * W.n, { r: r * 0.5, rise: 150 }); mark('scorch', x, gy, r * 1.7, { el: 'fire', dur: 3.5 }); }
  else if (k === 'cold') { shards(x, gy - 8, 6 * W.n, { col: pl.core, speed: r * 2.6, floor: gy, dir: -Math.PI / 2, arc: 2.4, size: 9 }); mark('frost', x, gy, r * 1.8, { dur: 3 }); }
  else if (k === 'light') { sparks(x, gy - 6, 6 * W.n, { col: pl.core, cool: pl.deep, speed: r * 3.6, life: 0.45, floor: gy, g: 1100 }); mark('burn', x, gy, r * 1.3, { el: 'light', dur: 2.6 }); }
  else if (k === 'holy') {      // a gold shaft through the point of the blow and a cross-glint
    fx({ life: 0.34, paint(rd, e, u) { const al = (1 - u) * (1 - u), h = 300 * W.k * (0.7 + 0.3 * easeOut(u)); spr(rd, S.soft, x, gy - h / 2, h, 44 * W.k * (1 - u * 0.5), Math.PI / 2, pl.deep, 0.5 * al, 1); spr(rd, S.soft, x, gy - h / 2, h, 9 * W.k, Math.PI / 2, pl.core, 0.8 * al, 1); spr(rd, S.streak, x, gy - 10, r * 1.6, 8, 0, pl.core, al, 1); } });
    motes(x, gy - 20, 5 * W.n, { r: r * 0.5, col: pl.core, rise: 120, life: 0.8, size: 10 }); mark('crack', x, gy, r * 1.4, { dur: 3 });
  }
  else if (k === 'blood' || k === 'tox') { for (let i = N(6 * W.n); i > 0; i--) { const an = -Math.PI / 2 + rnd(-1.3, 1.3), v = r * rnd(1.6, 3.6); G.parts.add({ shape: 'drop', x, y: gy - 6, vx: Math.cos(an) * v, vy: Math.sin(an) * v, g: 1000, life: rnd(0.4, 0.7), size: rnd(6, 11), asp: 1.7, orient: true, col: i % 3 ? pl.body : pl.core, add: k === 'blood' ? 0.1 : 0.4, floor: gy, bounce: 0 }); } mark('splat', x, gy, r * 1.4, { el: P.el, dur: 3.5 }); }
  else if (k === 'dark') { for (let i = N(4 * W.n); i > 0; i--) G.parts.add({ shape: 'wisp', x: x + rnd(-r, r) * 0.5, y: gy - 8, vy: -rnd(40, 110), life: rnd(0.5, 0.9), size: rnd(18, 30), col: PAL.shadow.body, add: 0.5, a: 0.7, fin: 0.2, curl: 40 }); mark('crack', x, gy, r * 1.5, { dur: 3 }); }
  else mark('crack', x, gy, r * 1.7, { dur: W.big ? 5 : 3 });
  flashLight(x, gy - 20, r * 1.8, P.glow, 0.5, 0.16);
}

// ------------------------------------------------------------------ the swings, by the skill's fx key
function slash(a, o, P, W, fd, sw, kind) {
  const wide = kind === 'blade', axe = kind === 'axe', up = sw === 'up';
  const rx = o.w * 0.62, ry = Math.min(o.h * 0.47, rx * 1.15), th = clamp(rx * (axe ? 0.58 : 0.47), 24, 110);
  const [a0, a1] = wide ? (up ? [1.5, -2.5] : [-2.5, 1.25]) : up ? [1.15, -1.6] : [-1.95, 0.8];
  const base = { fd, px: fd * o.w * 0.07 + (o.ox || 0) - fd * o.w * 0.31, py: (o.oy || 0) - 8, rx, ry, a0, a1, th, pf: axe ? heavyP : full, P, W };
  swing(a, base);
  if (wide) swing(a, { ...base, delay: 0.05, rx: rx * 0.9, ry: ry * 0.9, th: th * 0.7, ba: 0.25, quiet: true });      // a spectral echo follows the blade
  if (P.k !== 'phys') flashLight(a.x + fd * rx * 0.7, a.cy, rx * 1.6, P.glow, 0.45, 0.14);
}
/** overhead, down into the floor ahead of the hero */
function smash(a, o, P, W, fd, big) {
  const rx = o.w * 0.62, ry = Math.max(rx * 0.95, Math.min(o.h * 0.5, rx * 1.5)), px = (o.ox || 0) - fd * o.w * 0.28, py = (o.oy || 0) - 10;
  swing(a, { fd, px, py, rx, ry, a0: -2.5, a1: 1.0, th: clamp(rx * 0.5, 26, 110), pf: heavyP, P, W, sweep: 0.075, life: 0.3,
    onEnd(hx, hy) { const gp = groundAt(hx, a.y - 20, 110); if (gp) groundHit(hx, gp.y, (big ? 110 : 70) * W.k, P, big ? W : { ...W, n: W.n * 0.7 }, fd); } });
  if (P.k !== 'phys') flashLight(a.x + fd * rx * 0.7, a.cy, rx * 1.8, P.glow, 0.5, 0.16);
}
/** the rising cut that opens a heavy blow */
function rise(a, o, P, W, fd) { const rx = o.w * 0.6, ry = o.h * 0.56; swing(a, { fd, px: (o.ox || 0) - fd * rx * 0.45, py: (o.oy || 0) + 14, rx, ry, a0: 1.25, a1: -1.95, th: clamp(rx * 0.42, 22, 90), pf: full, P, W, life: 0.3 }); }
/** one whole turn: a flat ring smear round the waist, lit at its head, the far half behind the fighters */
function spin(a, o, P, W, fd) {
  const rx = o.w * 0.5, ry = rx * 0.25;
  swing(a, { fd, px: 0, py: 8, rx, ry, a0: -2.7, a1: -2.7 + TAU * 1.06, th: clamp(rx * 0.62, 40, 170), pf: heavyP, P, W, sweep: 0.13, hold: 0.04, life: 0.34, n: 26, ring: true, ba: 0.38 });
  if (a.body && a.body.plat) { dust(a.x, a.y, 4 * W.n, 0, { speed: rx * 1.6, size: 24, a: 0.4 }); fx({ life: 0.3, layer: 'mid', paint(rd, e, u) { const q = 0.4 + 0.6 * easeOut3(u); spr(rd, S.streak, a.x, a.y - 3, rx * 2.3 * q, 7, 0, P.edge, 0.5 * (1 - u), 1); } }); }
  if (P.k !== 'phys') flashLight(a.x, a.cy, rx * 2, P.glow, 0.45, 0.16);
}
/** a lance streak: out in three frames through a ring standing across its path, speed lines beside it */
function thrust(a, o, P, W, fd, x0, y0, L) {
  const k = W.k, life = 0.21, lance = a && (a.cls === 'dragoon' || a.cls === 'lancer'), hk = (lance ? 1.2 : 1) * k, oy = (o.oy || 0);
  const X = () => (a ? a.x + fd * 16 : x0), Y = () => (a ? a.cy + oy : y0);
  let lit = false;
  fx({ life,
    tick(e) { if (!lit && e.t > 0.03) { lit = true; const xt = X() + fd * L, y = Y(); sparks(xt, y, 4 * W.n, { hot: P.spark[0], col: P.spark[1], cool: P.spark[2], speed: 420, dir: fd > 0 ? 0 : Math.PI, arc: 1.1, life: 0.24, size: 14 }); tipFx(xt, y, fd > 0 ? 0 : Math.PI, P, W, null); if (P.k !== 'phys') flashLight(xt, y, 150, P.glow, 0.5, 0.14); } },
    paint(rd, e, u) {
      const x = X(), y = Y(), g = easeOut3(Math.min(1, e.t / 0.045)), c = e.t < 0.1 ? 0 : sstep((e.t - 0.1) / (life - 0.1)), xa = x + fd * L * g * c * 0.8, xb = x + fd * L * g, al = 1 - c * c, len = Math.abs(xb - xa), cx = (xa + xb) / 2;
      if (len < 4) return;
      sprM(rd, S.ml_lance, cx, y, fd * len, 0, 0, 44 * hk, INK, 0.3 * al, 0);
      sprM(rd, S.ml_lance, cx, y, fd * len, 0, 0, 34 * hk, P.deep, 0.55 * al, P.ink ? 0.4 : 1);
      sprM(rd, S.ml_lance, cx, y, fd * len, 0, 0, 15 * hk, P.rim, 0.8 * al, 1);
      sprM(rd, S.ml_lance, cx, y, fd * len, 0, 0, 5.5 * hk, P.edge, al, 1);
      for (let i = 0; i < 3; i++) { const l = L * [0.5, 0.66, 0.36][i], xs = xb - fd * (l * 0.5 + [26, 70, 110][i] * (1.2 - g) + L * 0.12 * i); sprM(rd, S.taper, xs, y + [-17, 15, -29][i] * hk, -fd * l, 0, 0, (5 - i) * hk, P.edge, 0.5 * al * g, 1); }
      for (let i = 0; i < 2; i++) { const t2 = e.t - 0.025 - i * 0.03; if (t2 <= 0) continue; const q = Math.min(1, t2 / 0.16), xr = x + fd * L * (0.5 + 0.3 * i); ring(rd, xr, y, (5 + 9 * q) * hk * (1 - 0.3 * i), (20 + 34 * easeOut(q)) * hk * (1 - 0.3 * i), P.rim, 0.85 * (1 - q), 1); }
      if (e.t < 0.075) flare(rd, xb, y, 30 * hk, P.edge, 1 - e.t / 0.075, 0, 0.35);
    } });
}
/** three rakes, a few frames apart */
function claw(a, o, P, W, fd, up) {
  const rx = o.w * 0.5, ry = rx * 1.05, px = (o.ox || 0) - fd * rx * 0.55, py = (o.oy || 0) - 4, [a0, a1] = up ? [1.05, -1.2] : [-1.25, 1.0];
  for (let i = 0; i < 3; i++) swing(a, { fd, px: px + fd * (i - 1) * rx * 0.2, py: py + (i - 1) * rx * 0.1 * (up ? 1 : -1), rx: rx * 0.92, ry: ry * 0.92, a0: a0 * 0.8, a1: a1 * 0.8, th: (10 - (i - 1) * (i - 1) * 2) * W.k, P, W, rake: true, delay: 0.022 * i, sweep: 0.06, life: 0.24, quiet: i > 0, n: 12 });
}
/** jaws: an upper and a lower row of teeth snap shut on the spot */
function bite(a, o, P, W, fd) {
  const w = clamp(o.w * 0.42, 64, 130), ox = (o.ox || 0) + fd * w * 0.35, pl = pal(P.el); let snapped = false;
  fx({ life: 0.3,
    tick(e) { if (!snapped && e.t > 0.09) { snapped = true; const x = a.x + ox, y = a.cy - 4; for (let i = N(6 * W.n); i > 0; i--) G.parts.add({ shape: 'drop', x: x + rnd(-w, w) * 0.4, y, vx: rnd(-160, 160), vy: -rnd(40, 200), g: 900, life: 0.5, size: rnd(5, 9), asp: 1.7, orient: true, col: P.k === 'phys' ? [0.8, 0.78, 0.7] : pl.body, add: P.k === 'phys' ? 0 : 0.4, floor: a.y, bounce: 0 }); flashLight(x, y, 150, P.glow, 0.5, 0.14); } },
    paint(rd, e, u) {
      const x = a.x + ox, y = a.cy - 4, q = e.t < 0.09 ? easeOut3(e.t / 0.09) : 1, al = e.t < 0.14 ? 1 : 1 - (e.t - 0.14) / 0.16, gap = lerp(w * 0.55, w * 0.12, q), h = w * 0.42, tint = mix(WHITE, P.rim, 0.45);
      glow(rd, x, y, w * 0.5, P.deep, 0.35 * al);
      sprM(rd, S.jaw, x, y - gap, fd * w, 0, 0, h, tint, al, 0); sprM(rd, S.jaw, x, y + gap, fd * w, 0, 0, -h, tint, al, 0);
      if (e.t > 0.09 && e.t < 0.16) spr(rd, S.streak, x, y, w * 1.5, 7, 0, P.edge, 1 - (e.t - 0.09) / 0.07, 1);
    } });
}

function onMelee(a, sk, info, T) {
  const o = info.o; if (!o) return false;
  const P = palOf(sk.el, a.cls), W = T.W, fd = o.flip ? -1 : 1, key = sk.fx, sh = info.shape;
  if (sh === 'thrust') { if (a._mlT === G.time) return true; a._mlT = G.time; thrust(a, o, P, W, fd, 0, 0, o.w * 1.02); return true; }
  if (sh === 'claw') { if (key === 'bite') bite(a, o, P, W, fd); else claw(a, o, P, W, fd, (o.rot || 0) * fd > 0.3); return true; }
  const sw = o.sw || ((o.rot || 0) * fd > 0.3 ? 'up' : 'down');
  if (sk.kind !== 'melee') {      // the cut a dash leaves across what it passed
    swing(a, { fd, px: (o.ox || 0) - fd * o.w * 0.3, py: -4, rx: o.w * 0.62, ry: o.h * 0.26, a0: -1.5, a1: 1.5, th: clamp(o.w * 0.14, 14, 40), pf: sym, P, W, life: 0.22, sweep: 0.06, ba: 0.3 });
    return true;
  }
  if (sw === 'around' || (key === 'spin' && sw !== 'rise' && sw !== 'fall')) { if (a._mlS === G.time) return true; a._mlS = G.time; spin(a, o, P, W, a.face || fd); return true; }
  if (sw === 'rise') { a._fxMove = G.time + 1.5; rise(a, o, P, W, fd); return true; }
  if (sw === 'fall') { smash(a, o, P, W, fd, true); return true; }
  if (key === 'smash') smash(a, o, P, W, fd, false);
  else slash(a, o, P, W, fd, sw, key);
  return true;
}
/** a flurry's step through the pack: a quick streak across the foe */
function onFlash(a, sk, info, T) {
  const o = info.o; if (!o || sk.kind !== 'melee' || info.shape !== 'thrust' || o.follow) return false;
  const fd = o.flip ? -1 : 1; thrust(null, o, palOf(sk.el, a.cls), { ...T.W, n: T.W.n * 0.6 }, fd, o.x - fd * o.w * 0.5, o.y, o.w); return true;
}
/** as a blade passes a foe: a thin cut flashes across it (the element's own impact follows from the hit hooks) */
function onHit(el, tgt, src, crit, k, T) {
  const sk = T.sk; if (!sk || !src || src.kind === 'mob' || (sk.kind !== 'melee' && sk.kind !== 'whirl' && sk.kind !== 'dash')) return false;
  if (G.time - (tgt._mlCut || 0) < 0.06) return false; tgt._mlCut = G.time;
  const P = palOf(el, src.cls), thr = /thrust|spear|lance/.test(sk.fx), fd = src.x > tgt.x ? -1 : 1, rot = thr ? 0 : (((tgt._mlN = (tgt._mlN || 0) + 1) & 1) ? 0.55 : -0.5) * fd, L = clamp(tgt.w * 1.5, 60, 150) * (crit ? 1.25 : 1), x = tgt.x, y = tgt.cy - tgt.h * 0.05;
  fx({ life: 0.13, paint(rd, e, u) { const g = easeOut3(Math.min(1, u * 3)), al = 1 - u * u, c = Math.cos(rot), s = Math.sin(rot), l = L * g; sprM(rd, S.streak, x, y, fd * l * c, fd * l * s, -s * 9, c * 9, INK, 0.4 * al, 0); sprM(rd, S.streak, x, y, fd * l * c, fd * l * s, -s * 6, c * 6, P.rim, 0.8 * al, 1); sprM(rd, S.streak, x, y, fd * l * c * 0.9, fd * l * s * 0.9, -s * 2.4, c * 2.4, P.edge, al, 1); } });
  return false;
}

// ------------------------------------------------------------------ whirl: ring smears kept turning, dust dragged round the feet
function whirlFx(a, sk, T) {
  const P = palOf(sk.el, a.cls), W = T.W, st = { r: 118 * ((sk.m && sk.m.r) || 1) * 1.08, ph: rnd(TAU), pulse: 0, out: 0, t: 0, alive: true, acc: 0 };
  const petals = /petal/i.test(sk.name), SPD = 15;
  const paint = (half) => (rd) => {
    const al = Math.min(1, st.t * 8) * (st.out ? Math.max(0, 1 - (st.t - st.out) / 0.22) : 1), k = 1 + 0.18 * st.pulse, fd = a.face || 1;
    for (let j = 0; j < 2; j++) {      // a wide ring at the waist and a tighter one at the shoulders, turning against the beat
      const rx = st.r * (j ? 0.68 : 1), ry = rx * 0.2, y = a.cy + (j ? -26 : 10), th = clamp(rx * 0.36, 22, 80), ph = st.ph + j * 1.7;
      for (let h = 0; h < 2; h++) { const ha = ph + h * Math.PI, ta = ha - 2.5; crescent(rd, a.x, y, rx, ry, fd, ta, ha, th, full, P.body, 0.36 * al, P.badd, 11, half); crescent(rd, a.x, y, rx * 1.01, ry * 1.01, fd, ta, ha, th * 0.4, full, P.rim, 0.5 * al * k, 1, 11, half); crescent(rd, a.x, y, rx, ry, fd, ta, ha, Math.max(4, th * 0.12), full, P.edge, 0.9 * al, 1, 11, half);
        const s = Math.sin(ha); if (half > 0 ? s >= 0 : s < 0) glow(rd, a.x + fd * Math.cos(ha) * rx, y + s * ry, 8 * W.k, P.glow, 0.7 * al); }
    }
    if (half < 0 && a.body && a.body.plat) spr(rd, S.streak, a.x + Math.cos(st.ph) * st.r * 0.3, a.y - 3, st.r * 2.1, 6, 0, P.edge, 0.3 * al, 1);
  };
  const e = fx({ life: 45, kind: 'ml_whirl',
    tick(e2, dt) {
      st.t = e2.t; st.ph += SPD * dt; st.pulse = Math.max(0, st.pulse - dt * 5);
      if (!st.out && (a.dead || !(a.whirl > 0))) st.out = e2.t;
      if (st.out) { if (e2.t - st.out > 0.22) { st.alive = false; return false; } return; }
      st.acc += dt; if (st.acc < 0.05) return; st.acc = 0;
      const gnd = a.body && a.body.plat, s = Math.sin(st.ph) >= 0 ? 1 : -1;
      if (gnd) dust(a.x - s * st.r * 0.5, a.y, 1, s, { speed: 320, size: 22, a: 0.36, life: 0.45, front: Math.random() < 0.4 });
      if (Math.random() < 0.5) sparks(a.x + Math.cos(st.ph) * st.r, a.cy + 10 + Math.sin(st.ph) * st.r * 0.2, 1, { hot: P.spark[0], col: P.spark[1], cool: P.spark[2], speed: 260, dir: Math.cos(st.ph) > 0 ? -0.5 : Math.PI + 0.5, arc: 1, life: 0.22, size: 12 });
      if (petals) flakes(a.x, a.cy - 20, 1, { r: st.r, col: [1, 0.62, 0.78], size: 6, asp: 0.6, fall: 60, wind: s * 120, life: 0.9, add: 0.2, floor: gnd ? a.y : null });
      else if (P.k !== 'phys') tipFx(a.x + Math.cos(st.ph) * st.r, a.cy + 10 + Math.sin(st.ph) * st.r * 0.2, -Math.PI / 2, P, W, gnd ? a.y : null);
      if (P.k !== 'phys') light(a.x, a.cy, st.r * 2, P.glow, 0.25);
    },
    paint: paint(1) });
  const far = fx({ life: 45, layer: 'mid', tick() { return st.alive; }, paint: paint(-1) });
  e.st = st; far.st = st; return e;
}
function onWhirl(a, sk, info, T) {
  let e = a._mlW; if (!e || !e.st.alive || e.st.out) e = a._mlW = whirlFx(a, sk, T);
  if (info.o) { e.st.r = info.o.w * 0.5; e.st.pulse = 1; }
  return true;
}

// ------------------------------------------------------------------ dashes
const lineAt = (x, y, fd, L, col, a = 0.5, th = 0.045, front = false) => G.parts.add({ shape: 'streak', x, y, vx: -fd * 160, life: rnd(0.12, 0.2), size: L, asp: th, rot: 0, col, a, front });
function onDash(a, sk, info, T) {
  const P = palOf(sk.el, a.cls), W = T.W, key = sk.fx, k = W.k, rb = new Ribbon(11, 1 / 90), pl = pal(sk.el);
  const star = key === 'shootingstar', slime = key === 'slime', smokey = key === 'smoke' || P.ink, wind = key === 'wind', charge = !star && !slime && !smokey && !wind;
  let moved = false, moving = false, still = 0, fd = a.face || 1, acc = 0, bow = 0, kicked = false, n = 0;
  const gy0 = groundAt(info.x0, info.y0 - 10, 60);
  fx({ life: 3.5, layer: 'mid',
    tick(e, dt) {
      if (a.dead) return false; const b = a.body, sp = Math.abs(b.vx), gnd = !!b.plat;
      a._fxMove = G.time + 0.12; moving = sp > 420 && e.t < 3.2;
      if (moving) {
        fd = b.vx > 0 ? 1 : -1; still = 0; bow = Math.min(1, bow + dt * 14);
        if (!kicked) { kicked = true; if (gy0) { dust(info.x0, gy0.y, 4 * W.n, -fd, { speed: 260, size: 26, a: 0.5 }); debris(info.x0, gy0.y - 4, 2, { floor: gy0.y, speed: 240, size: 6, dir: -Math.PI / 2 - fd * 0.8, arc: 0.8, life: 0.5 }); } }
        moved = true; rb.push(dt, a.x - fd * 8, a.cy);
        acc += dt; if (acc > 0.022) { acc = 0; n++;
          const lc = star ? (n & 1 ? pl.body : pl.cyan || pl.core) : wind && P.k === 'phys' ? [0.9, 0.92, 0.86] : smokey ? PAL.shadow.rim : P.rim;
          lineAt(a.x - fd * rnd(20, 70), a.y - rnd(8, a.h * 0.95), fd, rnd(60, 130) * k, lc, smokey ? 0.35 : 0.5);
          if (gnd && n % 3 === 0) dust(a.x - fd * 24, a.y, 1, -fd, { speed: 120, size: 20, a: 0.32, life: 0.4 });
          if (star) { motes(a.x - fd * rnd(0, 40), a.cy + rnd(-30, 30), 1, { r: 4, col: n & 1 ? pl.core : pl.cyan || WHITE, rise: 0, life: 0.5, size: 10 }); if (n % 2 === 0) G.parts.add({ shape: 'star', x: a.x - fd * rnd(10, 50), y: a.cy + rnd(-34, 34), life: 0.3, size: rnd(12, 22), size2: 2, col: pl.core, rot: rnd(3), a: 0.9 }); }
          else if (slime) { G.parts.add({ shape: 'drop', x: a.x - fd * 14, y: a.cy + rnd(-10, 26), vx: -fd * rnd(40, 200), vy: -rnd(60, 220), g: 1000, life: 0.6, size: rnd(6, 12), asp: 1.7, orient: true, col: n % 3 ? pl.body : pl.core, add: 0.35, floor: gnd ? a.y : null, bounce: 0 }); if (gnd && n % 4 === 0) mark('splat', a.x - fd * 20, a.y, 70, { el: sk.el, dur: 2.2 }); }
          else if (smokey) puffs(a.x - fd * 16, a.cy + rnd(-20, 24), 1, { size: 34, grow: 1.7, life: 0.5, speed: 30, ramp: [[0.03, 0.015, 0.06], [0.06, 0.03, 0.1], [0.08, 0.04, 0.13]], add: 0, a: 0.7, g: -20 });
          else if (P.k === 'fire') { tongues(a.x - fd * 18, a.y - rnd(6, 60), 1, { r: 6, h: 34 * k, life: 0.3, lean: -fd * 60 }); if (n % 2 === 0) embers(a.x - fd * 20, a.cy, 1, { r: 16, rise: 90, life: 0.6 }); }
          else if (wind) { if (n % 2 === 0) G.parts.add({ shape: 'gust', x: a.x - fd * 30, y: a.cy + rnd(-20, 20), vx: -fd * 120, life: 0.3, size: 90 * k, asp: 0.5 * (n & 2 ? 1 : -1), rot: fd > 0 ? 0 : Math.PI, col: [0.86, 0.9, 0.86], a: 0.4, front: false }); }
          else if (P.k !== 'phys') tipFx(a.x - fd * 16, a.cy + rnd(-20, 20), fd > 0 ? Math.PI : 0, P, W, gnd ? a.y : null);
        }
        if (P.k !== 'phys') light(a.x, a.cy, 170, P.glow, 0.3);
        return;
      }
      bow = Math.max(0, bow - dt * 9);
      if (moved && still === 0) {      // the stop: a skid of dust thrown ahead, a scuff on the floor
        if (gnd) { dust(a.x + fd * 10, a.y, 4 * W.n, fd, { speed: 230, size: 24, a: 0.45 }); const x = a.x, y = a.y; fx({ life: 0.5, layer: 'mid', paint(rd, e2, u) { spr(rd, S.streak, x - fd * 40, y - 2, 130 * k, 7, 0, INK, 0.4 * (1 - u), 0); spr(rd, S.streak, x - fd * 30, y - 3, 110 * k * (1 - u * 0.4), 3, 0, P.edge, 0.5 * (1 - u) * (1 - u), 1); } }); }
        if (star) { const x = a.x, y = a.cy; fx({ life: 0.16, paint(rd, e2, u) { flare(rd, x, y, 70 * k * (0.6 + u), pl.core, 1 - u, 0.4, 0.7); } }); }
      }
      still += dt; return (moved ? still < 0.3 : e.t < 0.5);
    },
    paint(rd, e) {
      const fade = moving ? 1 : Math.max(0, 1 - still / 0.2), x = a.x, y = a.cy;
      // the trail behind him: a soft deep body and a thin hot line (ink for the shadow-steppers)
      if (smokey) { rb.draw(rd, x - fd * 8, y, 50 * k, INK, 0.5 * fade, 0, S.soft); rb.draw(rd, x - fd * 8, y, 6 * k, PAL.shadow.rim, 0.6 * fade); }
      else if (slime) { rb.draw(rd, x - fd * 8, y + 14, 46 * k, mul(pl.deep, 0.7), 0.6 * fade, 0.2, S.soft); rb.draw(rd, x - fd * 8, y + 10, 10 * k, pl.core, 0.5 * fade); }
      else { rb.draw(rd, x - fd * 8, y, (star ? 60 : 46) * k, P.deep, 0.34 * fade, 1, S.soft); rb.draw(rd, x - fd * 8, y, (star ? 12 : 7) * k, star ? pl.core : P.rim, 0.6 * fade); if (star) rb.draw(rd, x - fd * 8, y + 9, 5 * k, pl.cyan || WHITE, 0.6 * fade); }
      if (bow > 0.02) {
        if (charge) { const rx = 70 * k, bx = x + fd * (34 - rx * 0.86); crescent(rd, bx, y - 2, rx, rx * 1.02, fd, -1.05, 1.05, 30 * k, sym, P.deep, 0.4 * bow, 1, 10); crescent(rd, bx, y - 2, rx, rx * 1.02, fd, -1.05, 1.05, 7 * k, sym, P.rim, 0.75 * bow, 1, 10); crescent(rd, bx + fd * 22, y - 2, rx * 0.8, rx * 0.8, fd, -0.8, 0.8, 4 * k, sym, P.edge, 0.5 * bow, 1, 8); }
        else if (star) { flare(rd, x + fd * 26, y, 46 * k, pl.core, 0.9 * bow, e.t * 6, 0.6); hot(rd, x + fd * 26, y, 16 * k, pl.body, bow); }
        else if (wind) { for (let i = 0; i < 2; i++) sprM(rd, S.gust, x - fd * (40 + i * 46), y + (i ? 14 : -10), -fd * 130 * k, 0, 0, (i ? -1 : 1) * 60 * k, P.k === 'phys' ? [0.86, 0.9, 0.86] : P.rim, 0.4 * bow, 1); }
      }
    } });
  return true;
}

// ------------------------------------------------------------------ leaps
function onLeap(a, sk, info, T) {
  const P = palOf(sk.el, a.cls), W = T.W, key = sk.fx, k = W.k, pl = pal(sk.el), rb = new Ribbon(16, 1 / 70), fiery = P.k === 'fire' || key === 'dragon' || key === 'meteor', slime = key === 'slime';
  const col = fiery ? PAL.fire.deep : P.deep, core = fiery ? PAL.fire.core : P.rim, FP = fiery ? palOf('fire') : P;
  let landed = 0, acc = 0, n = 0, up = true;
  const wyrm = key === 'dragon' && a.cls === 'dragon_knight', W3 = wyrm ? { quarter: 0.55, clip: 'fly', loop: true, ember: 2.4, add: 0.7, tint: [1, 0.6, 0.35], glow: [1, 0.35, 0.05], outline: false } : null;
  // the take-off: dust thrown both ways and back, grit, a flat puff on the floor
  const g0 = groundAt(info.x0, info.y0 - 10, 60), dir = Math.sign(a.body.vx) || a.face || 1;
  if (g0) { dust(info.x0, g0.y, 6 * W.n, 0, { speed: 220, size: 26, a: 0.5 }); dust(info.x0, g0.y, 3, -dir, { speed: 300, size: 30, a: 0.45 }); debris(info.x0, g0.y - 4, 2 * W.n, { floor: g0.y, speed: 300, size: 7, arc: 1.6, life: 0.6 });
    const x = info.x0, y = g0.y; fx({ life: 0.24, layer: 'mid', paint(rd, e, u) { const q = 0.3 + 0.7 * easeOut3(u); spr(rd, S.streak, x, y - 3, 190 * k * q, 12, 0, FP.deep, 0.5 * (1 - u), 1); spr(rd, S.streak, x, y - 3, 170 * k * q, 4, 0, FP.edge, 0.7 * (1 - u) * (1 - u), 1); } }); }
  fx({ life: 2.6, layer: 'mid',
    tick(e, dt) {
      if (a.dead) return false; const b = a.body;
      if (!landed) {
        a._fxMove = G.time + 0.12;
        if (a.leaping) {
          rb.push(dt, a.x, a.cy); up = b.vy < 0; acc += dt;
          if (acc > 0.024) { acc = 0; n++; const fast = Math.hypot(b.vx, b.vy) > 500;
            if (fiery) { if (!up || n % 2 === 0) tongues(a.x + rnd(-12, 12), a.cy + rnd(-10, 30), 1, { r: 6, h: (up ? 30 : 46) * k, life: 0.32, rise: 40 }); if (n % 2 === 0) embers(a.x, a.cy, 1, { r: 18, rise: 60, life: 0.7 }); if (!up && W.big && n % 3 === 0) smoke(a.x, a.cy - 30, 1, { size: 34, life: 0.8, a: 0.3, rise: 30 }); }
            else if (slime) G.parts.add({ shape: 'drop', x: a.x + rnd(-14, 14), y: a.cy + 20, vx: rnd(-60, 60), vy: rnd(-40, 80), g: 900, life: 0.5, size: rnd(5, 10), asp: 1.7, orient: true, col: n % 3 ? pl.body : pl.core, add: 0.35 });
            else if (P.k !== 'phys') tipFx(a.x + rnd(-10, 10), a.cy + rnd(-20, 20), Math.PI / 2, P, W, null);
            if (fast && !up) { const an = Math.atan2(b.vy, b.vx); G.parts.add({ shape: 'streak', x: a.x + rnd(-30, 30), y: a.cy - rnd(20, 90), vx: -b.vx * 0.1, vy: -b.vy * 0.1, life: 0.16, size: rnd(60, 120) * k, asp: 0.045, rot: an, col: fiery ? PAL.fire.core : P.rim, a: 0.5, front: false }); }
          }
          if (P.k !== 'phys' || fiery) light(a.x, a.cy, 180, fiery ? PAL.fire.body : P.glow, 0.3);
          return e.t < 2.2;
        }
        if (e.t < 0.1) return true;
        landed = e.t;
        if (b.plat) {      // the landing accent: low fronts of dust racing out, grit, a hairline shock on the floor
          const x = a.x, y = a.y, r = 2.3 * 62 * ((sk.m && sk.m.r) || 1);
          dust(x, y, 8 * W.n, 0, { speed: r * 2.6, size: 30, a: 0.5 }); debris(x, y - 5, 3 * W.n, { floor: y, speed: 360, size: 7 + W.tier * 2, arc: 2 });
          fx({ life: 0.3, layer: 'mid', paint(rd, e2, u) { const q = 0.25 + 0.75 * easeOut3(u), al = (1 - u) * (1 - u); spr(rd, S.streak, x, y - 3, r * 2.3 * q, 14 * k, 0, FP.deep, 0.55 * al, 1); spr(rd, S.streak, x, y - 3, r * 2.2 * q, 4, 0, FP.edge, 0.9 * al, 1); for (const s of [-1, 1]) sprM(rd, S.taper, x + s * r * q, y - 12, -s * 46, -s * 10, 0, 12 * k, FP.rim, 0.7 * al, 1); } });
          if (slime) mark('splat', x, y, r * 1.2, { el: sk.el, dur: 3 });
        }
      }
      return e.t - landed < 0.28;
    },
    paint(rd, e) {
      const fade = landed ? Math.max(0, 1 - (e.t - landed) / 0.25) : Math.min(1, e.t * 8);
      if (wyrm) {      // Dragon Leap: the red dragon as a thing of fire round her, wings beating (Velscour's dragon spectre)
        const b = a.body, f = (b.vx || a.face || 1) < 0 ? -1 : 1, q = Math.min(1, e.t * 5) * (landed ? Math.max(0, 1 - (e.t - landed) / 0.3) : 1);
        W3.k = 150 * k * (0.8 + 0.2 * q); W3.face = f; W3.t = e.t; W3.pitch = clamp(-(b.vy || 0) / 2400, -0.35, 0.35); W3.alpha = 0.7 * q;
        if (q > 0.02) drawMesh(rd, 'dragon', a.x + f * 10, a.cy + 75 * k, W3);
      }
      rb.draw(rd, a.x, a.cy, 54 * k, col, 0.36 * fade, slime ? 0.3 : 1, S.soft); rb.draw(rd, a.x, a.cy, 9 * k, core, 0.65 * fade); if (W.big) rb.draw(rd, a.x, a.cy - 22, 4 * k, FP.edge, 0.5 * fade);
    } });
  return true;
}

export const DEFS = {
  fx: {
    ml_slash: { name: 'Weapon Smear', cat: 'melee', desc: 'A crescent pivoting at the shoulder: its head sweeps the arc in ~80 ms, holds, then the tail chases it; a faint body band, the class-accent rim, a bright leading hairline, sparks and a little of the element off the tip.', uses: 'Every slash / axe / blade swing (Frenzy, Cleave, Zeal, Frost Strike, Spectral Scythe with an echo ...), up- and down-strokes alternating.' },
    ml_smash: { name: 'Overhead Smash', cat: 'melee', desc: 'A full-bodied smear from behind the head down into the floor, then a flat shock racing both ways, an impact star, dust, grit, cracks and the element (holy: a gold shaft; fire: tongues and a scorch; cold: shards and rime).', uses: 'fx smash (Bash, Smite, Obliterate ...) and the falling strike of every heavy blow; its rising cut is ml_slash going up.' },
    ml_spin: { name: 'Ring Smear', cat: 'melee', desc: 'One whole turn drawn as a flat ring round the waist, lit at its head, the far half on the floor layer behind the fighters, dust thrown out both ways.', uses: 'fx spin and 360-degree arcs (Sweep, Whirling Slash, Tail Swipe, Sweeping Crescent).' },
    ml_thrust: { name: 'Lance Streak', cat: 'melee', desc: 'A needle-pointed streak out in three frames through two rings standing across its path, speed lines beside it, sparks off the point, the tail chasing the head.', uses: 'fx thrust (Lance Jab, Twin Thrust, Lance Flurry, the Lancer\'s thrusts; fatter for Dragoon and Lancer) and a flurry\'s step through the pack.' },
    ml_claw: { name: 'Claw Rakes', cat: 'melee', desc: 'Three concentric hairline arcs a few frames apart on a dark bed, pointed at both ends.', uses: 'fx claw (Dragon Claw, Rupture).' },
    ml_bite: { name: 'Snapping Jaws', cat: 'melee', desc: 'An upper and a lower row of teeth close on the spot, a glint across the bite, drops of the element.', uses: 'fx bite (Engulf).' },
    ml_cut: { name: 'Contact Cut', cat: 'melee', desc: 'A thin tapered cut flashes across each foe a melee blow lands on (alternating diagonals, level for thrusts), under the element\'s own impact.', uses: 'Every melee / whirl / dash hit.' },
    ml_whirl: { name: 'Bladestorm Rings', cat: 'melee', desc: 'Two ring smears (waist and shoulders) kept turning while the whirl lasts, far halves behind the fighters, dust dragged round the feet, sparks off the heads; petals for Falling Petals.', uses: 'kind whirl (Whirlwind, Bladestorm Waltz, Bladestorm Dance, Slicing Maelstrom, Blood Dance, Falling Petals, Dragon Flail).' },
    ml_dash: { name: 'Dash Trails', cat: 'melee', desc: 'A kick of dust at the push-off, speed lines and a thin trail behind the hero on the floor layer, a skid at the stop; charges push a thin bow shock, wind dashes curl gusts, Shooting Star rides a star with sparkles, the slime sheds drops and splats, shadow steps trail ink with a teal line.', uses: 'kind dash by fx (charge, wind, shootingstar, slime, smoke) and the cut a dash leaves behind.' },
    ml_leap: { name: 'Leap Ribbon', cat: 'melee', desc: 'Take-off dust and grit, an air ribbon behind the hero (flames for dragon / meteor dives, drops for the slime), speed lines on the way down, a landing accent of dust fronts and a hairline floor shock.', uses: 'kind leap (the landing blast is the blast hooks\').' },
  },
  skill: {},
  looks: {},
  hooks: { melee: onMelee, whirl: onWhirl, dash: onDash, leap: onLeap, flash: onFlash, hit: onHit },
};
