// Spell effects: buffs, auras, heals, curses, summon casts, blinks. See spellfx.js for the registry and the slots.
// (after Velscour's spellfx_aura.js / spellfx_aura_motifs.js, rebuilt for a side view)
//   buff     the cast (an element pulse, a shell snapping shut, a shout, the transformation's moment) and then a quiet
//            look that follows the receiver while the buff lasts: its far half in the `mid` layer, its near half over him
//   heal     a column of light with rising tokens      summon   an arrival per kind of summon
//   curse    thorn / shout / frost / locust / note / flash (drawn from the cast's 'rune' flash: it carries the area)
//   blink    spirit / wind                             cast     a 3-frame glint at the weapon tip (tier >= 2)
// The arcane family draws buff fx shield / aura / transform for arcane, astral and shadow, and the sigil curses.
import { G, rnd, clamp, S, TAU, pal, PAL, spr, sprM, seg, glow, hot, disc, under, flare, path, mul, WHITE, INK, STEEL, STEEL_BODY,
  fx, after, sparks, embers, tongues, puffs, smoke, debris, shards, motes, flakes, dust, groundAt, onPlat, mark, boltFx, jag, seeded,
  light, flashLight, flash, hitStop, shake, N, easeOut, easeOut3, lerp, seen } from './kit.js';
import { KIND, shockRing, pop } from './elem.js';
import { defShape } from './shapes.js';
import { tagOf } from './spellfx.js';
import { SKILLS } from '../../data/game.js';
import { friends, inEllipse } from '../../game/effects.js';      // (game bindings: used inside functions only)
import { muzzle } from '../../game/skillrun.js';
import { drawShield3D, LANCER_SHIELD } from '../shields3d.js';

// ------------------------------------------------------------------ textures
const PI = Math.PI, grey = (v, a = 1) => `rgba(${v},${v},${v},${a})`, INKS = 'rgba(10,8,14,0.95)';
const poly = (g, P) => { g.beginPath(); P.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.closePath(); };
defShape('au_scale', 32, 40, (g) => {      // a wyrm's scale: a keeled plate, lit from the upper left
  const body = () => { g.beginPath(); g.moveTo(4, 3); g.lineTo(28, 3); g.quadraticCurveTo(31, 22, 16, 38); g.quadraticCurveTo(1, 22, 4, 3); g.closePath(); };
  body(); g.fillStyle = grey(170); g.fill(); g.save(); body(); g.clip(); g.fillStyle = grey(70); g.beginPath(); g.moveTo(16, 3); g.lineTo(32, 3); g.lineTo(32, 40); g.lineTo(16, 40); g.fill(); g.fillStyle = grey(250); g.beginPath(); g.moveTo(4, 3); g.lineTo(13, 3); g.lineTo(9, 20); g.lineTo(3, 14); g.fill(); g.restore();
  body(); g.strokeStyle = INKS; g.lineWidth = 2; g.lineJoin = 'round'; g.stroke(); g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(16, 5); g.lineTo(16, 34); g.stroke();
});
defShape('au_leaf', 24, 40, (g) => {      // a leaf of light: pointed both ends, a midrib
  const r = g.createLinearGradient(0, 0, 24, 0); r.addColorStop(0, '#fff'); r.addColorStop(1, grey(150)); g.fillStyle = r; g.beginPath(); g.moveTo(12, 1); g.quadraticCurveTo(25, 18, 12, 39); g.quadraticCurveTo(-1, 18, 12, 1); g.fill();
  g.strokeStyle = 'rgba(10,20,8,0.5)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(12, 4); g.lineTo(12, 36); g.moveTo(12, 16); g.lineTo(18, 11); g.moveTo(12, 24); g.lineTo(6, 19); g.stroke();
});
defShape('au_petal', 48, 96, (g) => {      // a lotus petal standing on its root: a bright lip, a faint body
  const body = () => { g.beginPath(); g.moveTo(24, 2); g.bezierCurveTo(46, 30, 44, 70, 24, 94); g.bezierCurveTo(4, 70, 2, 30, 24, 2); g.closePath(); };
  const r = g.createLinearGradient(0, 0, 0, 96); r.addColorStop(0, 'rgba(255,255,255,0.75)'); r.addColorStop(0.6, 'rgba(255,255,255,0.22)'); r.addColorStop(1, 'rgba(255,255,255,0.05)'); body(); g.fillStyle = r; g.fill();
  body(); g.strokeStyle = '#fff'; g.lineWidth = 2.2; g.stroke(); g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(24, 10); g.lineTo(24, 90); g.stroke();
});
defShape('au_cog', 128, 128, (g) => {      // a cog: twelve teeth, a hub on four spokes
  g.translate(64, 64); const shape = () => { g.beginPath(); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; for (const [da, r] of [[-0.09, 60], [0.09, 60], [0.15, 49], [0.37, 49]]) g[i || da > -0.09 ? 'lineTo' : 'moveTo'](Math.cos(a + da) * r, Math.sin(a + da) * r); } g.closePath(); g.moveTo(38, 0); g.arc(0, 0, 38, 0, TAU, true); };
  shape(); g.fillStyle = grey(215); g.fill('evenodd'); g.strokeStyle = INKS; g.lineWidth = 2.5; g.stroke();
  g.fillStyle = grey(190); for (let i = 0; i < 4; i++) { g.save(); g.rotate(i * PI / 2 + 0.4); g.fillRect(-4, 8, 8, 32); g.strokeRect(-4, 8, 8, 32); g.restore(); }
  g.beginPath(); g.arc(0, 0, 12, 0, TAU); g.fillStyle = grey(240); g.fill(); g.stroke(); g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 1.5; g.beginPath(); g.arc(0, 0, 58, -2.4, -1.2); g.stroke();
});
defShape('au_pane', 32, 96, (g) => {      // a sliver of mirror glass: a faint body, one bright edge, a slanting glint
  const P = [[9, 2], [28, 12], [24, 92], [4, 84]]; poly(g, P); const r = g.createLinearGradient(0, 0, 32, 96); r.addColorStop(0, 'rgba(255,255,255,0.55)'); r.addColorStop(0.5, 'rgba(255,255,255,0.14)'); r.addColorStop(1, 'rgba(255,255,255,0.4)'); g.fillStyle = r; g.fill();
  g.save(); poly(g, P); g.clip(); g.fillStyle = 'rgba(255,255,255,0.75)'; g.beginPath(); g.moveTo(0, 44); g.lineTo(32, 26); g.lineTo(32, 34); g.lineTo(0, 54); g.fill(); g.restore();
  poly(g, P); g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 1.2; g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = 2.2; g.beginPath(); g.moveTo(9, 2); g.lineTo(4, 84); g.stroke();
});
defShape('au_memb', 128, 128, (g) => {      // a slime membrane: a thick wet rim, a clear middle, a highlight, a sag at the foot
  const r = g.createRadialGradient(64, 60, 20, 64, 62, 62); r.addColorStop(0, 'rgba(255,255,255,0.04)'); r.addColorStop(0.72, 'rgba(255,255,255,0.14)'); r.addColorStop(0.9, 'rgba(255,255,255,0.55)'); r.addColorStop(0.97, 'rgba(255,255,255,1)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  g.fillStyle = 'rgba(255,255,255,0.85)'; g.beginPath(); g.ellipse(40, 30, 13, 5, -0.7, 0, TAU); g.fill(); g.beginPath(); g.ellipse(27, 47, 3.5, 2.5, -0.9, 0, TAU); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.6)'; for (const [x, w, h] of [[44, 5, 7], [70, 7, 11], [92, 4, 6]]) { g.beginPath(); g.ellipse(x, 119, w, h, 0, 0, TAU); g.fill(); }
});
defShape('au_vine', 48, 128, (g) => {      // a thorned vine rising out of the floor: thick at the root, hooked thorns, a curl at the tip
  g.lineCap = 'round'; g.lineJoin = 'round'; const at = (t) => [24 + Math.sin(t * 5.2) * 11 * (0.4 + t), 126 - t * 112];
  for (const [c, w] of [[INKS, 3.4], [grey(200), 0]]) { for (let i = 0; i < 30; i++) { const t = i / 30, [x, y] = at(t), [x2, y2] = at(t + 1 / 30); g.strokeStyle = c; g.lineWidth = 9 * (1 - t) + 2.4 + w; g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke(); }
    for (let i = 3; i < 28; i += 4) { const t = i / 30, [x, y] = at(t), s = i % 8 < 4 ? 1 : -1, L = 12 * (1 - t) + 4; g.fillStyle = c; g.beginPath(); g.moveTo(x, y - 3 - w); g.lineTo(x + s * (L + w), y - L * 0.7); g.lineTo(x, y + 3 + w); g.closePath(); g.fill(); }
    g.strokeStyle = c; g.lineWidth = 2.4 + w; g.beginPath(); g.arc(at(1)[0] + 6, at(1)[1] + 2, 6, PI, PI * 2.4); g.stroke(); }
  g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 1.6; g.beginPath(); for (let i = 0; i < 26; i++) { const [x, y] = at(i / 30); g[i ? 'lineTo' : 'moveTo'](x - 2.4 * (1 - i / 30) - 0.6, y); } g.stroke();
});
defShape('au_link', 24, 40, (g) => {      // one link of a chain
  g.lineWidth = 8.5; g.strokeStyle = INKS; g.beginPath(); g.ellipse(12, 20, 6.5, 14, 0, 0, TAU); g.stroke(); g.lineWidth = 5; g.strokeStyle = grey(200); g.stroke();
  g.lineWidth = 1.6; g.strokeStyle = '#fff'; g.beginPath(); g.ellipse(11, 20, 6.5, 14, 0, PI * 0.9, PI * 1.5); g.stroke();
});

// ------------------------------------------------------------------ palettes and small helpers
const ARC_EL = { arcane: 1, astral: 1, shadow: 1 };
const SOUL = { hot: [0.91, 1, 0.96], core: [0.48, 1, 0.82], body: [0.3, 0.9, 0.7], deep: [0.04, 0.36, 0.28], dark: [0.01, 0.04, 0.03] };
const TECH = { hot: [1, 0.96, 0.82], core: [1, 0.82, 0.44], body: [1, 0.66, 0.2], deep: [0.62, 0.34, 0.02], dark: [0.08, 0.04, 0] };
const WARM = { hot: [1, 0.96, 0.84], core: [1, 0.9, 0.66], body: [0.93, 0.76, 0.46], deep: [0.55, 0.38, 0.16], dark: [0.09, 0.05, 0.02] };
const WIND = [0.86, 0.95, 0.96], BONE = [0.93, 0.89, 0.78], LEAF = [0.56, 0.86, 0.3], STONE = [0.56, 0.52, 0.47];
const palOf = (el) => (el === 'phys' ? WARM : pal(el));
const floorY = (f) => { const p = groundAt(f.x, f.y, 90); return p ? p.y : f.y; };
const O = [0, 0, 0, 0];
/** a point on a flat orbit round f: [x, y, z (-1 far .. 1 near), angle] (one shared array) */
const orb = (f, t, i, n, R, sp, sq, y0, ph = 0) => { const an = t * sp + i / n * TAU + ph; O[0] = f.x + Math.cos(an) * R; O[1] = y0 + Math.sin(an) * R * sq; O[2] = Math.sin(an); O[3] = an; return O; };
/** tokens of an element lifting off (x, y) */
function rise(el, x, y, n, r = 10, up = 1) {
  const k = KIND(el), pl = palOf(el);
  if (k === 'fire') embers(x, y, n, { r, rise: 110 * up, life: 0.8, size: 3.5 });
  else if (k === 'cold') motes(x, y, n, { r, shape: 'rime', col: pl.core, size: 10, rise: 30 * up, life: 0.9 });
  else if (k === 'light') sparks(x, y, n, { col: pl.core, cool: pl.deep, speed: 130, life: 0.32, g: 260, size: 11 });
  else if (k === 'tox') for (let i = N(n); i > 0; i--) G.parts.add({ shape: 'bubble', x: x + rnd(-r, r), y: y + rnd(-r, r) * 0.4, vy: -rnd(30, 80) * up, life: rnd(0.5, 0.9), size: 4, size2: rnd(9, 14), col: pl.core, a: 0.85 });
  else if (k === 'blood') for (let i = N(n); i > 0; i--) G.parts.add({ shape: 'drop', x: x + rnd(-r, r), y: y + rnd(-r, r) * 0.4, vy: -rnd(120, 220) * up, g: 420, life: rnd(0.45, 0.7), size: rnd(5, 8), asp: 1.7, rot: PI, col: pl.body, add: 0.15 });
  else if (k === 'dark') for (let i = N(n); i > 0; i--) G.parts.add({ shape: 'wisp', x: x + rnd(-r, r), y, vy: -rnd(40, 90) * up, life: rnd(0.6, 1), size: rnd(14, 22), col: PAL.shadow.body, add: 0.5, a: 0.6, fin: 0.2, curl: 40 });
  else if (k === 'arc') for (let i = N(n); i > 0; i--) G.parts.add({ shape: 'rune' + ((Math.random() * 8) | 0), x: x + rnd(-r, r), y: y + rnd(-r, r) * 0.4, vy: -rnd(30, 70) * up, life: rnd(0.6, 1), size: rnd(10, 15), col: pl.core, fin: 0.2, a: 0.85 });
  else motes(x, y, n, { r, col: pl.core, rise: (k === 'holy' ? 70 : 45) * up, life: 0.9, size: k === 'holy' ? 9 : 6, a: 0.9 });
}
/** The floor pulse of a cast: a front racing out both ways along the foothold (a flat ring seen side-on), a hot knot on
 *  each end, a dark line under it. */
function floorPulse(x, gy, reach, pl, o = {}) {
  return fx({ t: -(o.delay || 0), life: o.life || 0.5, layer: 'mid', paint(rd, e, u) {
    const q = easeOut3(u), a = (1 - u) * (1 - u) * (o.a ?? 1), rx = 22 + reach * q;
    spr(rd, S.ringT, x, gy - 1, rx * 2 + 6, rx * 0.3 + 5, 0, INK, 0.4 * a, 0); spr(rd, S.shock, x, gy - 2, rx * 2, rx * 0.3 + 2, 0, pl.body, 0.95 * a, 1);
    spr(rd, S.streak, x, gy - 2, rx * 2.1, 7, 0, pl.deep, 0.6 * a, 1); for (const s of [-1, 1]) hot(rd, x + s * rx, gy - 4, 9, pl.body, a, pl.hot);
  } });
}
/** Rings of the element rising round the receiver from his feet to over his head. */
function risingRings(f, gy, pl, n = 3) {
  fx({ life: 0.5 + n * 0.09, paint(rd, e) { for (let i = 0; i < n; i++) { const v = (e.t - i * 0.09) / 0.42; if (v <= 0 || v >= 1) continue; const y = lerp(gy - 4, gy - f.h - 28, easeOut(v)), rx = 42 - 12 * v, a = Math.sin(v * PI) * 0.85; spr(rd, S.ringT, f.x, y + 1, rx * 2 + 3, rx * 0.44 + 3, 0, INK, 0.25 * a, 0); spr(rd, S.ringT, f.x, y, rx * 2, rx * 0.42, 0, pl.body, a, 1); spr(rd, S.streak, f.x, y + rx * 0.2, rx * 1.5, 3, 0, pl.core, a * 0.8, 1); } } });
}
/** Shout waves: crescents of sound leaving the mouth both ways, growing and thinning, with dust kicked along the floor. */
function shoutWaves(f, el, W, reach = 150, o = {}) {
  const k = KIND(el), col = o.col || (k === 'phys' ? [1, 0.92, 0.74] : pal(el).core), deep = o.deep || (k === 'phys' ? [0.72, 0.5, 0.24] : pal(el).deep), mx = f.x + f.face * 8, my = f.y - f.h * 0.78, n = o.n || 3, gy = floorY(f), slow = o.slow || 1;
  fx({ life: (0.42 + n * 0.07) * slow, paint(rd, e) { for (let i = 0; i < n; i++) { const v = (e.t / slow - i * 0.07) / 0.42; if (v <= 0 || v >= 1) continue; const q = easeOut(v), d = 16 + reach * q * (1 - i * 0.1), hh = (30 + 64 * q) * W.k, a = (1 - v) * (1 - v) * (1 - i * 0.18);
    for (const s of [-1, 1]) { const x = mx + s * d, r = s * PI / 2; spr(rd, S.dome, x, my, hh * 2 + 6, hh * 0.6 + 5, r, INK, 0.3 * a, 0); spr(rd, S.dome, x, my, hh * 2, hh * 0.6, r, deep, 0.75 * a, 1); spr(rd, S.dome, x + s * 2, my, hh * 1.86, hh * 0.52, r, col, 0.9 * a, 1); } } } });
  if (!o.quiet) { dust(f.x, gy, 6 * W.n, 0, { speed: reach * 1.5, size: 22, a: 0.4 }); shake(1.5 + W.tier); }
  if (k === 'fire') embers(mx, my, 8 * W.n, { r: 40, rise: 150 }); else if (k === 'blood') rise('blood', f.x, my, 6 * W.n, 30);
  flashLight(mx, my, 200, col, 0.5, 0.22);
}

// ------------------------------------------------------------------ what a buff looks like while it lasts
// A spec is { slot, draw(rd, st, a, near), tick?(st, dt) }: draw runs twice a frame, once in the `mid` layer (near =
// false: the far half, behind the fighters) and once over them (near = true). st = { f, t, idx (which ring out), pl, el }.
const live = (st) => { const f = st.f; return !f.dead && !f.remove && f._aur && f._aur[st.id] === st && f.buffs.some(b => b.id === st.id); };
function wear(f, sk, spec) {
  const A = f._aur || (f._aur = {}), st = { f, id: sk.id, t: 0, el: sk.el, pl: palOf(sk.el), out: 0, seed: Math.random() * 6, acc: 0, seenF: G.frame, slot: spec.slot };
  let n = 0; for (const k in A) if (k !== sk.id && A[k].slot === spec.slot && live(A[k])) n++; st.idx = Math.min(3, n); A[sk.id] = st;
  const al = () => Math.min(1, st.t * 3) * (st.out ? Math.max(0, 1 - (st.t - st.out) / 0.4) : 1) * (G.bossFight ? 0.75 : 1);
  fx({ life: 1e9, layer: 'mid', tick() { return !st.done; }, paint(rd) { if (seen(f.x, 160)) spec.draw(rd, st, al(), false); } });
  fx({ life: 1e9, tick(e, dt) { st.t += dt; st.seenF = G.frame; if (!st.out && !live(st)) st.out = st.t; if (st.out && st.t - st.out > 0.4) { st.done = true; if (A[sk.id] === st) delete A[sk.id]; return false; } if (spec.tick && !st.out && seen(f.x, 160)) spec.tick(st, dt); },
    paint(rd) { if (seen(f.x, 160)) spec.draw(rd, st, al(), true); } });
  return st;
}
const TOK = {      // the motif riding a ring, one per element
  holy(rd, st, i, x, y, a) { glow(rd, x, y - 3, 6, st.pl.body, 0.8 * a); spr(rd, S.mote, x, y - 3, 10, 10, st.t * 2 + i, st.pl.hot, a, 1); },
  fire(rd, st, i, x, y, a) { const h = 17 * (1 + 0.22 * Math.sin(st.t * 11 + i * 2.3)); glow(rd, x, y - 2, 7, PAL.fire.deep, 0.8 * a); spr(rd, S['tongue' + (i % 3)], x, y - h * 0.5, 9, h, 0, PAL.fire.body, 0.9 * a, 1); spr(rd, S['tongue' + (i % 3)], x, y - h * 0.34, 5, h * 0.6, 0, PAL.fire.core, 0.9 * a, 1); },
  cold(rd, st, i, x, y, a) { const h = 15 + (i % 3) * 5; spr(rd, S.crystal, x, y - h * 0.42, 7 + (i % 2) * 2, h, Math.sin(i * 3.7) * 0.25, st.pl.core, a, 0.25); if (((st.t * 5) | 0) % 6 === i) flare(rd, x, y - h * 0.8, 6, WHITE, 0.8 * a); },
  light(rd, st, i, x, y, a) { const R = seeded(((st.t / 0.05) | 0) * 13 + i * 71), p = jag(x, y, x + (R() - 0.5) * 16, y - 9 - R() * 12, 0.4, R, 6); path(rd, p, 5, 2, st.pl.deep, 0.5 * a, 1, S.soft); path(rd, p, 2, 0.8, st.pl.body, a, 1); glow(rd, x, y - 1, 4, st.pl.core, a); },
  tox(rd, st, i, x, y, a) { const v = (st.t * 0.9 + i * 0.37) % 1, s = 5 + 6 * v; spr(rd, S.bubble, x, y - 3 - v * 12, s, s, 0, st.pl.core, 0.85 * a * (1 - v * v), 1); },
  blood(rd, st, i, x, y, a) { spr(rd, S.drop, x, y - 7, 7, 11, 0, st.pl.body, a, 0.15); },
  dark(rd, st, i, x, y, a) { spr(rd, S.wisp, x, y - 9, 10, 18, 0, PAL.shadow.rim, 0.6 * a, 1); },
  arc(rd, st, i, x, y, a) { spr(rd, S['rune' + (i % 8)], x, y - 8, 12, 12, 0, st.pl.core, a, 1); },
  phys(rd, st, i, x, y, a) { spr(rd, S.taper, x, y - 7, 15, 8, -PI / 2, STEEL_BODY, a, 0); spr(rd, S.taper, x - 1, y - 7, 12, 3, -PI / 2, STEEL, 0.7 * a, 1); },      // a banner hem: pennant notches
};
const SPEC = {
  /** a quiet ring at the feet with the element's motif riding it (loud: a transformation's, with a turning inscription) */
  ring(el, loud, halo) {
    const k = KIND(el), pl = palOf(el), n = loud ? 8 : 6, tok = TOK[k] || TOK.holy, rim = k === 'dark' ? PAL.shadow.rim : pl.body;
    return { slot: 'ring',
      draw(rd, st, a, near) {
        const f = st.f, t = st.t, R = (loud ? 54 : 44) + st.idx * 11, y = f.y - 2, dir = st.idx % 2 ? -1 : 1;
        if (!near) { const pu = k === 'blood' ? 0.55 + 0.45 * Math.pow(Math.max(0, Math.sin(t * 7), Math.sin(t * 7 - 1.1) * 0.7), 3) : 0.82 + 0.18 * Math.sin(t * 2.4 + st.seed);
          if (k === 'dark') spr(rd, S.splat, f.x, y + 3, R * 2.2, 16, 0, PAL.shadow.dark, 0.8 * a, 0);
          spr(rd, S.ringT, f.x, y + 1, R * 2 + 5, R * 0.36 + 4, 0, INK, 0.4 * a, 0); spr(rd, S.ringT, f.x, y, R * 2, R * 0.34, 0, rim, 0.65 * a * pu, 1);
          if (loud) { disc(rd, S.glyph, f.x, y, R * 0.84, 0.17, t * 0.5 * dir, pl.deep, 0.55 * a, 1); spr(rd, S.glow, f.x, y - 8, R * 2.3, 36, 0, pl.deep, 0.3 * a * pu, 1); light(f.x, f.cy, 190, pl.body, 0.3 * a); } }
        for (let i = 0; i < n; i++) { const o = orb(f, t, i, n, R, 0.7 * dir, 0.17, y, st.seed); if ((o[2] >= 0) === near) tok(rd, st, i, o[0], o[1], a * (near ? 1 : 0.6)); }
        if (near && halo) { const hy = f.y - f.h - 13 + Math.sin(t * 2) * 1.5; spr(rd, S.ringT, f.x, hy + 1, 38, 11, 0, INK, 0.35 * a, 0); spr(rd, S.ringT, f.x, hy, 36, 9, 0, pl.core, 0.9 * a, 1); }
      },
      tick(st, dt) { if ((st.acc += dt) > (loud ? 0.16 : 0.45)) { st.acc = 0; rise(el, st.f.x + rnd(-36, 36), st.f.y - rnd(4, loud ? 80 : 18), 1, 4, loud ? 1.3 : 1); } } };
  },
  /** the Bard's notation circling him at chest height */
  note(el) {
    const pl = palOf(el), G5 = ['n_q', 'n_e', 'n_e2', 'n_s', 'n_qd', 'n_s2'], n = 5;
    return { slot: 'orb', draw(rd, st, a, near) { const f = st.f;
      if (!near) spr(rd, S.staff, f.x, f.y - 3, 96, 9, 0, pl.body, 0.3 * a, 1);
      for (let i = 0; i < n; i++) { const o = orb(f, st.t, i, n, 42 + st.idx * 8, 1.5, 0.26, f.cy - 6 + Math.sin(st.t * 3 + i * 1.9) * 5, st.seed); if ((o[2] >= 0) !== near) continue; const s = 22 * (0.86 + 0.16 * o[2]); glow(rd, o[0], o[1], 11, pl.deep, 0.5 * a); spr(rd, S[G5[i % 6]], o[0], o[1], s, s, 0.12 * Math.cos(o[3]), near ? pl.hot : mul(pl.core, 0.7), a * (near ? 1 : 0.7), 0); } },
      tick(st, dt) { if ((st.acc += dt) > 0.5) { st.acc = 0; motes(st.f.x + rnd(-34, 34), st.f.cy + rnd(-30, 30), 1, { r: 3, col: pl.core, rise: 40, life: 0.7, size: 7 }); } } };
  },
  /** gold glass: a faint dome with a bright rim, a glint sliding down it now and then */
  glass(el) { const pl = palOf(el);
    return { slot: 'shell', draw(rd, st, a, near) { const f = st.f, s = lerp(1.4, 1, easeOut3(Math.min(1, st.t / 0.2))), w = 104 * s, h = 130 * s, y = f.cy - 4, snap = Math.max(0, 1 - st.t / 0.25);
      if (!near) { spr(rd, S.shell, f.x, y, w, h, 0, pl.deep, 0.42 * a, 1); spr(rd, S.ringT, f.x, f.y - 2, 92, 14, 0, pl.body, 0.5 * a, 1); return; }
      spr(rd, S.shell, f.x, y, w, h, 0, pl.body, (0.14 + 0.5 * snap) * a, 1);
      const u = (st.t * 0.3 + st.seed) % 1; if (u < 0.22) { const v = u / 0.22; spr(rd, S.streak, f.x - 26 + v * 16, y - 46 + v * 60, 44, 5, -0.9, pl.hot, Math.sin(v * PI) * 0.7 * a, 1); } } };
  },
  /** ice: a ring of standing crystals, tall behind him and low in front, a glint running round */
  ice(el) { const pl = PAL.cold, n = 9;
    return { slot: 'shell', draw(rd, st, a, near) { const f = st.f, k = easeOut3(Math.min(1, st.t / 0.22)), gl = ((st.t * 4) | 0) % (n * 2);
      if (!near) spr(rd, S.shell, f.x, f.cy - 4, 100, 126, 0, pl.deep, 0.2 * a, 1);
      for (let i = 0; i < n; i++) { const o = orb(f, 0, i, n, 42, 0, 0.16, f.y - 1, 0.35); if ((o[2] >= 0) !== near) continue; const h = (near ? 22 + (i % 3) * 7 : 50 + (i % 3) * 13) * k, w = 12 + (i % 2) * 5;
        spr(rd, S.crystal, o[0], o[1] - h * 0.44, w, h, Math.sin(i * 3.7) * 0.2, pl.core, a * (near ? 0.95 : 0.8), 0.25); if (gl === i) flare(rd, o[0] - 2, o[1] - h * 0.8, 8, WHITE, 0.8 * a); } },
      tick(st, dt) { if ((st.acc += dt) > 0.5) { st.acc = 0; motes(st.f.x + rnd(-40, 40), st.f.y - rnd(20, 100), 1, { r: 3, shape: 'rime', col: pl.core, size: 9, rise: -14, life: 0.9 }); } } };
  },
  /** plates orbiting him: wyrm scales, stone, kite shields, bones, blades, feathers (one builder, a drawer per material) */
  plates(o) {
    return { slot: 'shell', draw(rd, st, a, near) { const f = st.f, k = easeOut3(Math.min(1, st.t / 0.24));
      const ps = [];      // farthest first, so a nearer plate covers the one behind it
      for (let i = 0; i < o.n; i++) { const p = orb(f, st.t, i, o.n, o.R, o.sp, o.sq || 0.26, f.cy - 4 + (o.dy ? o.dy(i) : 0), st.seed); if ((p[2] >= 0) === near) ps.push([i, p[0], p[1], p[2], p[3]]); }
      ps.sort((p, q) => p[3] - q[3]);
      for (const [i, x, y, z, an] of ps) o.draw(rd, st, i, x, y - (1 - k) * (o.drop || 0), z, an, a * (0.5 + 0.5 * k), near); },
      tick(st, dt) { if (o.drop && !st.thud && st.t > 0.22) { st.thud = true; const gy = floorY(st.f); dust(st.f.x, gy, 5, 0, { speed: 130, size: 20, a: 0.4 }); sparks(st.f.x, st.f.cy, 5, { col: [1, 0.88, 0.6], cool: [0.6, 0.3, 0.1], speed: 220, life: 0.25, floor: gy }); } if (o.tick) o.tick(st, dt); } };
  },
  /** a static cage: meridian arcs round him, re-jagged on holds */
  cage(el) { const pl = PAL.light, n = 4, B = new Float32Array(16);
    return { slot: 'shell', draw(rd, st, a, near) { const f = st.f, top = f.y - f.h - 18, R = seeded(((st.t / 0.06) | 0) * 7 + 3);
      for (let j = 0; j < n; j++) { const ph = st.t * 1.3 + j / n * TAU, z = Math.sin(ph), bx = Math.cos(ph) * 50; if ((z >= 0) !== near) { for (let q = 0; q < 12; q++) R(); continue; }
        for (let q = 0; q < 8; q++) { const u = q / 7, e = q && q < 7 ? 1 : 0; B[q * 2] = f.x + bx * Math.sin(u * PI) + (R() - 0.5) * 9 * e; B[q * 2 + 1] = lerp(top, f.y, u) + (R() - 0.5) * 7 * e; } for (let q = 0; q < 4; q++) R();
        path(rd, B, 6, 6, pl.deep, 0.4 * a * (near ? 1 : 0.6), 1, S.soft); path(rd, B, 2, 2, near ? pl.body : pl.deep, a * (near ? 0.85 : 0.6), 1); if (near) path(rd, B, 0.8, 0.8, WHITE, 0.8 * a, 1); }
      if (!near) spr(rd, S.ringT, f.x, f.y - 2, 96, 14, 0, pl.body, 0.5 * a, 1); },
      tick(st, dt) { if ((st.acc += dt) > 0.3) { st.acc = 0; sparks(st.f.x + rnd(-44, 44), st.f.y - rnd(10, 110), 1, { col: pl.core, cool: pl.deep, speed: 120, life: 0.3, g: 500, size: 10 }); } } };
  },
  /** a slime membrane: a wet wobbling skin, bubbles sliding up it */
  slime(el) { const pl = palOf(el);
    return { slot: 'shell', draw(rd, st, a, near) { const f = st.f, s = lerp(0.5, 1, easeOut3(Math.min(1, st.t / 0.25))), wob = Math.sin(st.t * 2.6) * 4, w = (104 + wob) * s, h = (130 - wob) * s, y = f.cy - 4;
      if (!near) { spr(rd, S.au_memb, f.x, y, w, h, 0, mul(pl.deep, 0.5), 0.4 * a, 0); spr(rd, S.au_memb, f.x, y, w, h, 0, pl.deep, 0.5 * a, 1); return; }
      spr(rd, S.au_memb, f.x, y, w, h, 0, pl.body, 0.3 * a, 1);
      for (let i = 0; i < 3; i++) { const v = (st.t * 0.4 + i * 0.37) % 1, an = lerp(0.9, -0.9, v) * (i % 2 ? 1 : -1) + (i % 2 ? 0 : PI), bs = 7 + i * 2; spr(rd, S.bubble, f.x + Math.cos(an) * w * 0.43, y - Math.sin(Math.abs(an) > 1.6 ? PI - an : an) * h * 0.4 * (i % 2 ? 1 : -1), bs, bs, 0, pl.core, 0.8 * a * Math.sin(v * PI), 1); } },
      tick(st, dt) { if ((st.acc += dt) > 0.7) { st.acc = 0; const gy = floorY(st.f); G.parts.add({ shape: 'drop', x: st.f.x + rnd(-30, 30), y: st.f.y - 6, vy: 20, g: 500, life: 0.4, size: 6, asp: 1.7, col: pl.body, add: 0.4, floor: gy, bounce: 0 }); } } };
  },
  /** gusts wrapping him: bands of wind crossing in front one way and behind the other */
  wind() {
    return { slot: 'wrap', draw(rd, st, a, near) { const f = st.f;
      for (let j = 0; j < 4; j++) { const p = orb(f, st.t, j, 4, 36, 5.2, 0.12, f.y - 16 - j * 27, j * 0.9 + st.seed); if ((p[2] >= 0) !== near) continue; const z = Math.abs(p[2]), w = 22 + 56 * z, d = near ? 1 : -1;
        spr(rd, S.taper, p[0] - d * w * 0.2, p[1], -d * w, 7 + 3 * z, 0.06 * d, WIND, (near ? 0.5 : 0.28) * a * z, 1); spr(rd, S.streak, p[0], p[1] + 4, w * 0.7, 3, 0.06 * d, WHITE, (near ? 0.5 : 0.25) * a * z, 1); }
      if (!near) spr(rd, S.streak, f.x, f.y - 2, 110, 6, 0, WIND, 0.35 * a, 1); },
      tick(st, dt) { if ((st.acc += dt) > 0.12) { st.acc = 0; const f = st.f, gy = f.y, mv = Math.abs(f.body.vx) > 40; G.parts.add({ shape: 'taper', x: f.x + rnd(-20, 20), y: gy - rnd(4, mv ? 90 : 16), vx: -f.face * rnd(140, 260), vy: -rnd(0, 30), life: 0.3, size: rnd(18, 30), asp: 0.14, orient: true, col: WIND, a: 0.5, fin: 0.2, front: false }); } } };
  },
  /** panes of mirror glass turning round him: face-on as they cross in front, edge-on at the sides */
  mirror(el) { const pl = palOf(el), cy = pl.cyan || pl.core, n = 5;
    return { slot: 'shell', draw(rd, st, a, near) { const f = st.f, k = easeOut3(Math.min(1, st.t / 0.25));
      for (let i = 0; i < n; i++) { const p = orb(f, st.t, i, n, 46, 1.1, 0.2, f.cy - 6, st.seed); if ((p[2] >= 0) !== near) continue; const z = Math.abs(p[2]), w = (5 + 22 * z) * (Math.cos(p[3]) > 0 ? 1 : -1), h = 66 * k;
        spr(rd, S.au_pane, p[0], p[1], w, h, 0, INK, 0.25 * a, 0); spr(rd, S.au_pane, p[0], p[1], w, h, 0, near ? pl.body : pl.deep, (near ? 0.6 : 0.5) * a, 1); spr(rd, S.au_pane, p[0] + 1, p[1], w * 0.8, h * 0.94, 0, cy, 0.25 * a, 1);
        if (near && z > 0.93) flare(rd, p[0] - 4, p[1] - h * 0.28, 12, WHITE, (z - 0.93) / 0.07 * 0.9 * a, 0.5); } } };
  },
  /** smoke hanging round his feet (stealth) */
  smoke() {
    return { slot: 'wrap', draw(rd, st, a, near) { if (!near) under(rd, st.f.x, st.f.y - 4, 52, 13, 0.35 * a); },
      tick(st, dt) { if ((st.acc += dt) > 0.22) { st.acc = 0; smoke(st.f.x + rnd(-26, 26), st.f.y - rnd(4, 30), 1, { r: 4, size: 24, grow: 1.9, life: 1.1, col: [0.2, 0.19, 0.25], a: 0.34, rise: 26, front: Math.random() < 0.4 }); } } };
  },
};
const tint3 = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
// the Lancer's guard: his 3D shields (gfx/shields3d.js) circling wide of him, facing out from the ring; the flat kite where 3D cannot draw
const lancerPlates = (name) => { const v = LANCER_SHIELD[name] || 'kite'; return { n: 4, R: 140, sq: 0.2, sp: 1.1, drop: 80, draw(rd, st, i, x, y, z, an, a, near) {
  if (drawShield3D(rd, v, x, y, { k: 1.05 * (0.86 + 0.14 * z), yaw: PI / 2 - an, tilt: 0.15, alpha: a })) return;
  PLATE.kite.draw(rd, st, i, x, y, z, an, a, near); } }; };
const PLATE = {
  scale: { n: 8, R: 36, sp: -0.9, dy: (i) => (i % 2 ? -20 : 14), draw(rd, st, i, x, y, z, an, a, near) { const s = 0.82 + 0.18 * z, w = 19 * s * (0.45 + 0.55 * Math.abs(z)); spr(rd, S.au_scale, x, y, w, 23 * s, 0.25 * Math.cos(an), tint3([0.78, 0.27, 0.13], near ? 1 : 0.55), a, 0); if (near) { spr(rd, S.au_scale, x, y, w, 23 * s, 0.25 * Math.cos(an), PAL.fire.body, 0.22 * a, 1); glow(rd, x, y + 9, 5, PAL.fire.core, 0.35 * a); } },
    tick(st, dt) { if ((st.acc += dt) > 0.4) { st.acc = 0; embers(st.f.x + rnd(-34, 34), st.f.cy + rnd(-30, 30), 1, { r: 3, rise: 80, life: 0.7, size: 3 }); } } },
  stone: { n: 6, R: 40, sp: 0.55, dy: (i) => Math.sin(i * 2.4) * 26, draw(rd, st, i, x, y, z, an, a, near) { const s = (18 + (i % 3) * 5) * (0.84 + 0.16 * z); spr(rd, S['chunk' + (i & 1)], x, y, s, s, i * 1.3 + st.t * 0.4, tint3(STONE, near ? 1 : 0.6), a, 0); } },
  kite: { n: 5, R: 42, sp: 0.6, drop: 80, draw(rd, st, i, x, y, z, an, a, near) { const s = 0.84 + 0.16 * z, w = 24 * s * (0.4 + 0.6 * Math.abs(z)); spr(rd, S.shield, x, y, w, 30 * s, 0, tint3([0.8, 0.76, 0.68], near ? 1 : 0.55), a, 0); if (near && z > 0.9) spr(rd, S.streak, x - 3, y - 6, 20, 3, -0.9, WHITE, (z - 0.9) * 8 * a, 1); } },
  bone: { n: 6, R: 40, sp: 1.3, dy: (i) => Math.sin(i * 2.1) * 24, draw(rd, st, i, x, y, z, an, a, near) { const s = 0.82 + 0.18 * z; spr(rd, S.bone, x, y, 27 * s, 9 * s, 0.9 * Math.cos(an) + i, tint3(BONE, near ? 1 : 0.58), a, 0); if (st.el === 'blood' && near) glow(rd, x, y, 8, PAL.blood.body, 0.3 * a); } },
  blade: { n: 5, R: 44, sp: 2.1, draw(rd, st, i, x, y, z, an, a, near) { const s = 0.82 + 0.18 * z; spr(rd, S.blade, x, y, 9 * s, 38 * s, 0.5 * Math.cos(an), tint3(STEEL, near ? 1 : 0.55), a, 0); if (near && z > 0.85) spr(rd, S.streak, x, y - 8, 22, 3, PI / 2, WHITE, (z - 0.85) * 5 * a, 1); } },
  chakram: { n: 4, R: 44, sp: 2.4, draw(rd, st, i, x, y, z, an, a, near) { const s = 26 * (0.82 + 0.18 * z); sprM(rd, S.chakram, x, y, Math.cos(st.t * 12) * s, Math.sin(st.t * 12) * s * 0.5, -Math.sin(st.t * 12) * s, Math.cos(st.t * 12) * s * 0.5, tint3(STEEL, near ? 1 : 0.55), a, 0); } },
  feather: { n: 6, R: 40, sp: 0.9, dy: (i) => Math.sin(i * 1.7) * 28, draw(rd, st, i, x, y, z, an, a, near) { const s = 0.8 + 0.2 * z, dark = st.el === 'shadow'; spr(rd, S.feather, x, y, 9 * s, 25 * s, 0.9 * Math.cos(an) + 0.3, dark ? tint3([0.2, 0.17, 0.26], near ? 1 : 0.6) : tint3([0.95, 0.93, 0.88], near ? 1 : 0.6), a, 0); if (dark && near) glow(rd, x, y - 9 * s, 4, PAL.shadow.rim, 0.55 * a); } },
};
/** which look a buff wears (null: not ours) */
function specOf(sk) {
  const fxk = sk.fx, el = sk.el, c = sk.classId;
  if ((fxk === 'shield' || fxk === 'aura' || fxk === 'transform') && ARC_EL[el]) return null;      // the arcane family's
  if (fxk === 'aura' || fxk === 'shout') return SPEC.ring(el, false);
  if (fxk === 'transform') return SPEC.ring(el, true, el === 'holy');
  if (fxk === 'note') return SPEC.note(el);
  if (fxk === 'bone') return SPEC.plates(PLATE.bone);
  if (fxk === 'feather') return SPEC.plates(PLATE.feather);
  if (fxk === 'wind') return SPEC.wind();
  if (fxk === 'mirror') return SPEC.mirror(el);
  if (fxk === 'smoke') return SPEC.smoke();
  if (fxk === 'shield') {
    if (el === 'cold') return SPEC.ice(el); if (el === 'fire') return SPEC.plates(PLATE.scale); if (el === 'acid' || el === 'poison') return SPEC.slime(el); if (el === 'light') return SPEC.cage(el);
    if (c === 'lancer') return SPEC.plates(lancerPlates(sk.name));      // his own shields, in 3D, well out from his body
    if (el === 'holy') return SPEC.glass(el); if (el === 'blood') return SPEC.plates(PLATE.bone);
    return SPEC.plates(c === 'barbarian' ? PLATE.stone : c === 'boomerang_knight' ? (/chakram/i.test(sk.name) ? PLATE.chakram : PLATE.blade) : PLATE.kite);
  }
  return null;
}

// ------------------------------------------------------------------ the transformation
// Each class's form: what stands behind him while it happens (sig), and what breaks out of him at the moment (out).
const ringsOf = (rd, x, y, r, pl, a, rot) => { spr(rd, S.ringT, x, y, r * 2, r * 2, rot, pl.body, 0.8 * a, 1); spr(rd, S.ringT, x, y, r * 1.62, r * 1.62, -rot, pl.deep, 0.8 * a, 1); };
const FORM = {
  holy: { sig(rd, x, y, r, rot, pl, a, f) { ringsOf(rd, x, y, r, pl, a, rot); for (let i = 0; i < 8; i++) { const an = i * PI / 4, L = i % 2 ? 0.9 : i % 4 === 0 ? 1.5 : 2.3; spr(rd, S.streak, x, y, r * L, r * (i % 2 ? 0.05 : 0.11), an, i % 2 ? pl.body : pl.deep, a, 1); if (!(i % 2)) spr(rd, S.streak, x, y, r * L * 0.9, r * 0.035, an, pl.core, a, 1); } },
    out(f, pl, W, gy) { motes(f.x, f.cy, 16 * W.n, { r: 50, col: pl.core, rise: 150, life: 1, size: 11 }); sparks(f.x, f.cy, 8 * W.n, { col: pl.core, cool: pl.deep, speed: 300, life: 0.45, g: 260 }); mark('glyph', f.x, gy, 190, { el: 'holy', dur: 2.6 }); } },
  crest: { sig(rd, x, y, r, rot, pl, a, f) { ringsOf(rd, x, y, r, pl, a, rot); spr(rd, S.shield, x, y + 4, r * 1.25, r * 1.4, 0, pl.deep, 0.75 * a, 1); spr(rd, S.shield, x, y + 4, r * 1.1, r * 1.24, 0, pl.body, 0.4 * a, 1); for (const s of [-1, 1]) spr(rd, S.lance, x + s * r * 0.2, y - r * 0.1, r * 2.3, r * 0.2, -PI / 2 + s * 0.42, pl.core, 0.6 * a, 1); },
    out(f, pl, W, gy) { sparks(f.x, f.cy, 12 * W.n, { col: [1, 0.9, 0.62], cool: [0.6, 0.3, 0.1], speed: 380, life: 0.4, floor: gy }); dust(f.x, gy, 8 * W.n, 0, { speed: 240, size: 26 }); motes(f.x, f.cy, 8 * W.n, { r: 50, col: pl.core, rise: 120, life: 0.9, size: 9 }); mark('crack', f.x, gy, 170, { dur: 3 }); } },
  lotus: { sig(rd, x, y, r, rot, pl, a, f, g) { spr(rd, S.ringT, x, y, r * 2, r * 2, rot, pl.deep, 0.7 * a, 1); for (let i = 0; i < 9; i++) { const an = -PI / 2 + (i - 4) * 0.36 * g, L = r * (1.2 - Math.abs(i - 4) * 0.07); spr(rd, S.au_petal, x + Math.cos(an) * L * 0.45, f.y - 6 + Math.sin(an) * L * 0.45, r * 0.42, L, an + PI / 2, i % 2 ? pl.body : pl.core, 0.7 * a, 1); } },
    out(f, pl, W, gy) { motes(f.x, f.cy, 18 * W.n, { r: 60, col: pl.core, rise: 90, life: 1.2, size: 10, curl: 60 }); mark('glyph', f.x, gy, 180, { el: 'holy', dur: 2.6 }); } },
  dragon: { sig(rd, x, y, r, rot, pl, a, f, g) { spr(rd, S.ringT, x, y, r * 2, r * 2, rot, pl.deep, 0.8 * a, 1); for (const s of [-1, 1]) { const w = r * 1.55 * g, fl = 1 + 0.06 * Math.sin(rot * 14); sprM(rd, S.wing, x + s * (r * 0.12 + w * 0.42), y - r * 0.5, s * w, -s * 0.12 * w * fl, 0, r * 1.5 * fl, INK, 0.45 * a, 0); sprM(rd, S.wing, x + s * (r * 0.12 + w * 0.42), y - r * 0.5, s * w, -s * 0.12 * w * fl, 0, r * 1.5 * fl, pl.body, 0.6 * a, 1); }
      for (let i = -1; i <= 1; i++) spr(rd, S.taper, x + i * r * 0.3, y, r * 1.3, r * 0.12, PI / 2 + 0.3 + i * 0.08, pl.core, 0.55 * a, 1); },      // three claw rakes across the ring
    out(f, pl, W, gy) { const fire = KIND(f._formEl) === 'fire'; for (let i = 0; i < 8; i++) after(i * 0.02, () => { const an = i / 8 * TAU; tongues(f.x + Math.cos(an) * 46, gy - 4 + Math.sin(an) * 6, 2, { r: 6, h: 70 * W.k, rise: 260, life: 0.5, ramp: fire ? undefined : [pl.hot, pl.core, pl.body, pl.deep] }); }); embers(f.x, f.cy, 14 * W.n, { r: 60, rise: 220, ramp: fire ? undefined : [pl.core, pl.body, pl.deep] }); sparks(f.x, f.cy, 8 * W.n, { col: pl.core, cool: pl.deep, speed: 340, life: 0.5, floor: gy }); mark('scorch', f.x, gy, 180, { el: fire ? 'fire' : f._formEl, dur: 4 }); } },
  frost: { sig(rd, x, y, r, rot, pl, a, f, g) { ringsOf(rd, x, y, r, pl, a, rot); for (let i = 0; i < 6; i++) { const an = i * PI / 3 + PI / 6; spr(rd, S.crystal, x + Math.cos(an) * r * 0.62 * g, y + Math.sin(an) * r * 0.62 * g, r * 0.3, r * 0.95, an + PI / 2, pl.core, 0.8 * a, 0.5); } spr(rd, S.rime, x, y, r * 1.1, r * 1.1, -rot, pl.hot, 0.7 * a, 1); },
    out(f, pl, W, gy) { shards(f.x, f.cy, 14 * W.n, { col: pl.core, speed: 380, floor: gy, life: 0.8, size: 10 }); motes(f.x, f.cy, 10 * W.n, { r: 60, shape: 'rime', col: pl.core, size: 13, rise: 30, life: 1.1 }); smoke(f.x, gy - 20, 4, { r: 50, size: 50, life: 1.4, rise: 16, col: PAL.cold.smoke, a: 0.2, front: true }); mark('frost', f.x, gy, 230, { dur: 3.5 }); } },
  storm: { sig(rd, x, y, r, rot, pl, a, f, g, t) { spr(rd, S.ringT, x, y, r * 2, r * 2, rot, pl.body, 0.8 * a, 1); const R = seeded(((t / 0.05) | 0) * 17 + 5); for (let i = 0; i < 7; i++) { const an = i / 7 * TAU + rot, p = jag(x + Math.cos(an) * r * 0.2, y + Math.sin(an) * r * 0.2, x + Math.cos(an) * r * g, y + Math.sin(an) * r * g, 0.25, R, 14); path(rd, p, 8, 3, pl.deep, 0.5 * a, 1, S.soft); path(rd, p, 2.6, 1, pl.body, a, 1); path(rd, p, 1, 0.5, WHITE, a, 1); } },
    out(f, pl, W, gy) { boltFx(f.x + rnd(-30, 30), gy - 620, f.x, gy, { el: 'light', w: 5 * W.k, life: 0.34, forks: 4, scorch: gy, sparks: 10 }); for (const s of [-1, 1]) after(0.08, () => boltFx(f.x, f.cy, f.x + s * rnd(90, 150), gy, { el: 'light', w: 2.4, life: 0.2, forks: 1, scorch: gy, sparks: 3, lit: false })); sparks(f.x, f.cy, 12 * W.n, { col: pl.core, cool: pl.deep, speed: 420, life: 0.5, floor: gy, g: 1100 }); } },
  blood: { sig(rd, x, y, r, rot, pl, a, f, g) { spr(rd, S.ringT, x, y, r * 2, r * 2, rot, pl.body, 0.8 * a, 1); for (let i = 0; i < 7; i++) { const an = i / 7 * TAU + 0.3 + Math.sin(i * 5.1) * 0.2, L = r * (0.75 + 0.3 * Math.sin(i * 3.3)) * g; spr(rd, S.taper, x + Math.cos(an) * L * 0.55, y + Math.sin(an) * L * 0.55, L, r * 0.13, an, pl.deep, a, 0.7); spr(rd, S.taper, x + Math.cos(an) * L * 0.5, y + Math.sin(an) * L * 0.5, L * 0.8, r * 0.04, an, pl.core, 0.8 * a, 1); } },
    out(f, pl, W, gy) { for (let i = N(16 * W.n); i > 0; i--) { const an = rnd(TAU), v = rnd(180, 420); G.parts.add({ shape: 'drop', x: f.x, y: f.cy, vx: Math.cos(an) * v, vy: Math.sin(an) * v - 80, g: 900, life: rnd(0.45, 0.8), size: rnd(7, 12), asp: 1.7, orient: true, col: i % 3 ? pl.body : pl.core, add: 0.15, floor: gy, bounce: 0 }); } puffs(f.x, f.cy, 5, { r: 20, size: 50, speed: 90, life: 0.4, ramp: [pl.core, pl.body, pl.deep], a: 0.35, add: 0.5 }); mark('splat', f.x, gy, 170, { el: 'blood', dur: 4 }); } },
  wreath: { sig(rd, x, y, r, rot, pl, a, f, g) { spr(rd, S.ringT, x, y, r * 1.9, r * 1.9, rot, pl.deep, 0.7 * a, 1); for (let i = 0; i < 16; i++) { const an = i / 16 * TAU + rot * 0.6; spr(rd, S.au_leaf, x + Math.cos(an) * r * 0.95, y + Math.sin(an) * r * 0.95, r * 0.2, r * 0.4 * g, an + (i % 2 ? 0.5 : 2.6), i % 3 ? LEAF : pl.core, 0.85 * a, 0.5); } for (const s of [-1, 1]) spr(rd, S.au_vine, x + s * r * 0.82, f.y - r * 0.8 * g, s * r * 0.5, r * 1.6 * g, s * 0.2, [0.34, 0.5, 0.18], a, 0); },
    out(f, pl, W, gy) { for (let i = N(16 * W.n); i > 0; i--) G.parts.add({ shape: 'au_leaf', x: f.x + rnd(-30, 30), y: f.cy + rnd(-40, 40), vx: rnd(-220, 220), vy: -rnd(60, 280), g: 240, drag: 1.4, life: rnd(0.8, 1.4), size: rnd(8, 12), asp: 1.7, rot: rnd(TAU), spin: rnd(-6, 6), col: i % 3 ? LEAF : pl.core, add: 0.4, curl: 80 }); rise('poison', f.x, gy - 10, 6 * W.n, 60); dust(f.x, gy, 6, 0, { speed: 200, size: 24, a: 0.35 }); } },
  ooze: { sig(rd, x, y, r, rot, pl, a, f, g, t) { const wob = Math.sin(t * 9) * r * 0.06; spr(rd, S.au_memb, x, y, r * 2.1 * g + wob, r * 2.1 * g - wob, 0, pl.deep, 0.8 * a, 1); spr(rd, S.au_memb, x, y, r * 1.5 * g - wob, r * 1.5 * g + wob, 0, pl.body, 0.6 * a, 1); for (let i = 0; i < 6; i++) { const an = i / 6 * TAU + rot, s = r * 0.16; spr(rd, S.bubble, x + Math.cos(an) * r * 0.9, y + Math.sin(an) * r * 0.9, s, s, 0, pl.core, 0.9 * a, 1); } },
    out(f, pl, W, gy) { for (let i = N(16 * W.n); i > 0; i--) { const an = -PI / 2 + rnd(-1.9, 1.9), v = rnd(160, 400); G.parts.add({ shape: 'drop', x: f.x, y: f.cy, vx: Math.cos(an) * v, vy: Math.sin(an) * v, g: 1000, life: rnd(0.5, 0.85), size: rnd(7, 13), asp: 1.7, orient: true, col: i % 3 ? pl.body : pl.core, add: 0.4, floor: gy, bounce: 0 }); } rise(f._formEl, f.x, gy - 20, 8 * W.n, 60); mark('splat', f.x, gy, 200, { el: f._formEl, dur: 4 }); } },
  cog: { sig(rd, x, y, r, rot, pl, a, f, g) { spr(rd, S.au_cog, x, y, r * 2.1, r * 2.1, rot, [0.5, 0.42, 0.3], 0.55 * a, 0); spr(rd, S.au_cog, x, y, r * 2.1, r * 2.1, rot, pl.deep, 0.75 * a, 1); spr(rd, S.au_cog, x + r * 0.72, y - r * 0.72, r * 0.8 * g, r * 0.8 * g, -rot * 2.6, pl.body, 0.6 * a, 1); spr(rd, S.au_cog, x - r * 0.78, y + r * 0.5, r * 0.6 * g, r * 0.6 * g, -rot * 3.4, pl.body, 0.55 * a, 1); },
    out(f, pl, W, gy) { sparks(f.x, f.cy, 18 * W.n, { col: pl.core, cool: pl.deep, speed: 420, life: 0.5, floor: gy }); for (const s of [-1, 1]) smoke(f.x + s * 26, f.cy - 10, 3, { r: 8, size: 30, grow: 2.2, life: 0.9, col: [0.78, 0.76, 0.72], a: 0.4, rise: 110, speed: 60, front: true }); dust(f.x, gy, 8 * W.n, 0, { speed: 240, size: 26 }); mark('burn', f.x, gy, 150, { el: 'fire', dur: 3 }); } },
  rune: { sig(rd, x, y, r, rot, pl, a) { spr(rd, S.glyph, x, y, r * 2, r * 2, rot, pl.body, 0.8 * a, 1); spr(rd, S.ringT, x, y, r * 1.1, r * 1.1, -rot * 2, pl.cyan || pl.core, 0.7 * a, 1); },
    out(f, pl, W, gy) { rise(f._formEl, f.x, f.cy, 10 * W.n, 60, 1.5); shards(f.x, f.cy, 8 * W.n, { col: pl.body, speed: 340, floor: gy, life: 0.6, size: 8, add: 0.7 }); } },
};
const FORM_OF = { paladin: 'holy', monk: 'lotus', dragoon: 'dragon', dragon_knight: 'dragon', necromancer: 'frost', bard: 'storm', barbarian: 'blood', death_knight: 'blood', ranger: 'wreath', slime_lord: 'ooze', gunner: 'cog' };
const FORM_EL = { holy: 'holy', fire: 'dragon', cold: 'frost', light: 'storm', blood: 'blood', poison: 'wreath', acid: 'ooze', phys: 'crest' };
function transform(f, sk, T) {
  const el = sk.el, c = sk.classId, name = c === 'lancer' ? 'crest' : c === 'totem_master' ? (el === 'light' ? 'storm' : 'rune') : FORM_OF[c] || FORM_EL[el] || 'rune', form = FORM[name];
  const pl = name === 'cog' ? TECH : palOf(el), W = T.W, k = W.k, gy = floorY(f), R = 96 * k, D = 0.17; f._formEl = el;
  // anticipation: motes drawn in while the form is inscribed behind him
  for (let i = N(14 * W.n); i > 0; i--) { const an = rnd(TAU), d = rnd(90, 170); G.parts.add({ shape: 'mote', x: f.x + Math.cos(an) * d, y: f.cy + Math.sin(an) * d * 0.8, vx: -Math.cos(an) * d / D * 0.9, vy: -Math.sin(an) * d * 0.8 / D * 0.9, life: D, size: rnd(8, 13), size2: 3, col: i % 2 ? pl.core : pl.body }); }
  fx({ life: 1.5, layer: 'mid', paint(rd, e, u) { const x = f.x, y = f.cy - 10, g = easeOut3(clamp(e.t / D, 0, 1)), fl = e.t > D ? Math.max(0, 1 - (e.t - D) / 0.3) : 0, a = Math.min(1, (1 - u) * 2.4) * (0.6 + 0.4 * fl) * Math.min(1, e.t * 12), r = R * (0.45 + 0.55 * g) * (1 + 0.07 * fl);
    under(rd, x, y, r * 1.15, r * 1.15, 0.42 * a); form.sig(rd, x, y, r, e.t * 0.55, pl, a, f, g, e.t); } });
  // the moment: a column of light behind him, a thin hot shaft, the shock ring, streaks rising, the form's own burst
  after(D, () => { if (f.dead) return;
    fx({ life: 0.75, layer: 'mid', paint(rd, e, u) { const a = (1 - u) * (1 - u), w = (130 - 50 * u) * k; spr(rd, S.pillar, f.x, gy - 320, w, 640, 0, pl.deep, 0.65 * a, 1); spr(rd, S.pillar, f.x, gy - 320, w * 0.42, 640, 0, pl.body, 0.6 * a, 1); spr(rd, S.glow, f.x, gy - 10, 300 * k, 70, 0, pl.deep, 0.5 * a, 1); light(f.x, f.cy, 380 * k, pl.body, 0.8 * a); } });
    fx({ life: 0.1, paint(rd, e, u) { spr(rd, S.pillar, f.x, gy - 320, 22 * k, 640, 0, pl.hot, 0.55 * (1 - u), 1); } });
    fx({ life: 0.7, paint(rd, e, u) { for (let i = 0; i < 9; i++) { const v = (u * 1.5 + i * 0.137) % 1, x = f.x + Math.cos(i * 2.4) * (30 + (i % 3) * 14), a = Math.sin(v * PI) * (1 - u); spr(rd, S.streak, x, gy - 10 - v * 220 * k, 70 + (i % 3) * 30, 3.5, PI / 2, i % 2 ? pl.core : pl.body, 0.8 * a, 1); } } });
    pop(f.x, f.cy, 64 * k, pl.core, 0.45, 0.05); shockRing(f.x, f.cy, 150 * k, 132 * k, pl.core, { delay: 0.04, life: 0.3 }); floorPulse(f.x, gy, 230 * k, pl, { life: 0.55 });
    form.out(f, pl, W, gy);
    if (name === 'blood' && c === 'barbarian') shoutWaves(f, 'blood', W, 170, { quiet: true }); if (c === 'bard') for (let i = N(8); i > 0; i--) G.parts.add({ shape: ['n_q', 'n_e', 'n_e2', 'n_s'][i % 4], x: f.x + rnd(-20, 20), y: f.cy + rnd(-30, 30), vx: rnd(-200, 200), vy: -rnd(80, 260), drag: 1.6, life: rnd(0.7, 1.1), size: rnd(18, 26), rot: rnd(-0.3, 0.3), col: pl.hot, add: 0 });
    flashLight(f.x, f.cy, 440 * k, pl.body, 1, 0.5); flash(0.1, pl.core); shake(5); if (T.mine) hitStop(0.045);
  });
}

// ------------------------------------------------------------------ buff: the cast, then the look it wears
const BURST = {      // what a shell throws off as it closes
  ice(f, gy, W) { shards(f.x, f.cy, 8 * W.n, { col: PAL.cold.core, speed: 260, floor: gy, life: 0.6, size: 8 }); rise('cold', f.x, f.cy, 6 * W.n, 40); mark('frost', f.x, gy, 130, { dur: 2.5 }); },
  scale(f, gy, W) { embers(f.x, f.cy, 10 * W.n, { r: 40, rise: 160 }); sparks(f.x, f.cy, 6 * W.n, { col: PAL.fire.core, cool: PAL.fire.deep, speed: 260, life: 0.4, floor: gy }); },
  stone(f, gy, W) { debris(f.x, gy - 6, 6 * W.n, { col: STONE, floor: gy, speed: 300, size: 10 }); dust(f.x, gy, 7 * W.n, 0, { speed: 180, size: 26 }); mark('crack', f.x, gy, 130, { dur: 3 }); },
  slime(f, gy, W, el) { rise(el, f.x, f.cy, 8 * W.n, 44); for (let i = N(8 * W.n); i > 0; i--) G.parts.add({ shape: 'drop', x: f.x + rnd(-40, 40), y: f.cy + rnd(-50, 50), vx: rnd(-60, 60), vy: rnd(-120, 40), g: 800, life: 0.6, size: rnd(5, 9), asp: 1.7, orient: true, col: pal(el).body, add: 0.4, floor: gy, bounce: 0 }); },
  cage(f, gy, W) { sparks(f.x, f.cy, 12 * W.n, { col: PAL.light.core, cool: PAL.light.deep, speed: 300, life: 0.4, floor: gy, g: 1000 }); },
  bone(f, gy, W) { shards(f.x, f.cy, 6 * W.n, { col: BONE, speed: 240, floor: gy, size: 7, add: 0, life: 0.6 }); },
  steel(f, gy, W) { sparks(f.x, f.cy, 6 * W.n, { col: [1, 0.9, 0.62], cool: [0.6, 0.3, 0.1], speed: 280, life: 0.3, floor: gy }); },
  glass(f, gy, W, el) { rise(el, f.x, f.cy, 10 * W.n, 44, 1.3); },
};
function buffCast(a, f, sk, T, spec) {
  const fxk = sk.fx, el = sk.el, pl = palOf(el), W = T.W, gy = floorY(f), own = f === a;
  if (fxk === 'transform') { if (own) transform(f, sk, T); else { risingRings(f, gy, pl); rise(el, f.x, f.cy, 6, 40); } return; }
  if (fxk === 'shout') { if (own) { shoutWaves(f, el, W, 150 + 40 * W.tier); floorPulse(f.x, gy, 120 * W.k, pl, { a: 0.7 }); } else risingRings(f, gy, pl, 2); rise(el, f.x, f.cy, 4 * W.n, 36); return; }
  if (fxk === 'shield') {
    const hard = spec.slot === 'shell' && (el === 'phys' || el === 'fire' || el === 'blood' || sk.classId === 'lancer'), key = el === 'cold' ? 'ice' : el === 'fire' ? 'scale' : el === 'acid' || el === 'poison' ? 'slime' : el === 'light' ? 'cage' : el === 'blood' ? 'bone' : el === 'holy' && sk.classId !== 'lancer' ? 'glass' : sk.classId === 'barbarian' ? 'stone' : 'steel';
    if (!hard) fx({ life: 0.22, paint(rd, e, u) { const s = 1.5 - 0.5 * easeOut3(u); spr(rd, S.shell, f.x, f.cy - 4, 104 * s, 130 * s, 0, pl.core, 0.6 * (1 - u), 1); } });
    floorPulse(f.x, gy, 70 * W.k, pl, { a: 0.8, life: 0.4 }); BURST[key](f, gy, W, el); flashLight(f.x, f.cy, 240, pl.body, 0.7, 0.3); return;
  }
  if (fxk === 'bone') { BURST.bone(f, gy, W); floorPulse(f.x, gy, 70 * W.k, el === 'blood' ? pl : { ...WARM, body: BONE }, { a: 0.7, life: 0.4 }); dust(f.x, gy, 4, 0, { speed: 120, size: 20, a: 0.35 }); return; }
  if (fxk === 'feather') { flakes(f.x, f.cy - 30, 12 * W.n, { r: 50, shape: 'feather', size: 8, asp: 2.6, col: el === 'shadow' ? [0.17, 0.15, 0.22] : [0.95, 0.93, 0.88], add: 0, fall: 60, life: 1.2, floor: gy, curl: 90 }); floorPulse(f.x, gy, 70 * W.k, el === 'shadow' ? { ...pl, body: PAL.shadow.rim, hot: PAL.shadow.rim } : pl, { a: 0.6, life: 0.4 }); return; }
  if (fxk === 'wind') { fx({ life: 0.4, paint(rd, e, u) { for (const s of [-1, 1]) spr(rd, S.gust, f.x + s * (20 + 90 * easeOut(u)), gy - 40 - 30 * u, s * 120, 60, -s * 0.25 * u, WIND, 0.7 * (1 - u), 1); } }); dust(f.x, gy, 6 * W.n, 0, { speed: 220, size: 22, a: 0.35 }); return; }
  if (fxk === 'mirror') { fx({ life: 0.3, paint(rd, e, u) { for (let i = -2; i <= 2; i++) spr(rd, S.au_pane, f.x + i * 16 * (1 + u), f.cy - 6, 14, 90 * (1 - u * 0.3), 0, i % 2 ? pl.body : (pl.cyan || pl.core), 0.7 * (1 - u), 1); } }); shards(f.x, f.cy, 8 * W.n, { col: pl.core, speed: 260, floor: gy, size: 7, add: 0.7, life: 0.5 }); flashLight(f.x, f.cy, 240, pl.body, 0.7, 0.3); return; }
  if (fxk === 'smoke') { for (let i = N(12); i > 0; i--) { const s = rnd(30, 50); G.parts.add({ shape: 'puff' + (i & 3), x: f.x + rnd(-24, 24), y: f.y - rnd(6, 90), vx: rnd(-90, 90), vy: -rnd(10, 70), drag: 2.4, life: rnd(0.7, 1.2), size: s, size2: s * 2, rot: rnd(TAU), spin: rnd(-1, 1), col: i % 3 ? [0.2, 0.19, 0.25] : [0.36, 0.34, 0.42], a: 0.7, add: 0, fin: 0.1, front: i % 2 === 0 }); } return; }
  if (fxk === 'note') { risingRings(f, gy, pl, 2); for (let i = N(6); i > 0; i--) G.parts.add({ shape: ['n_q', 'n_e', 'n_e2', 'n_s'][i % 4], x: f.x + rnd(-30, 30), y: f.cy + rnd(-30, 30), vx: rnd(-50, 50), vy: -rnd(60, 150), drag: 1.2, life: rnd(0.7, 1.1), size: rnd(16, 22), rot: rnd(-0.3, 0.3), col: pl.hot, add: 0, fin: 0.15 }); if (own) floorPulse(f.x, gy, 110 * W.k, pl, { a: 0.7 }); flashLight(f.x, f.cy, 220, pl.body, 0.6, 0.3); return; }
  // aura: the element pulses out along the floor and rises round him
  if (own) floorPulse(f.x, gy, 125 * W.k, pl); risingRings(f, gy, pl, own ? 3 : 2); rise(el, f.x, f.cy - 10, (own ? 8 : 4) * W.n, 40, 1.4); flashLight(f.x, f.cy, 230, pl.body, 0.7, 0.3);
}
function buffHook(a, sk, info, T) {
  const f = info.f; if (!f || sk.kind !== 'buff') return false;
  const spec = specOf(sk); if (!spec) return false;
  buffCast(a, f, sk, T, spec); wear(f, sk, spec); return true;
}
/** every frame, each hero in view: a buff whose look was lost (the effects are cleared on a map change) wears it again */
function statusHook(a) {
  const A = a._aur; if (!A || a.kind !== 'hero' || !a.buffs.length) return;
  for (const b of a.buffs) { const st = A[b.id]; if (!st || G.frame - st.seenF < 30) continue; const sk = SKILLS[b.id], spec = sk && tagOf({ owner: a, sk }, 'buff') && specOf(sk); delete A[b.id]; if (spec) wear(a, sk, spec); }
}

// ------------------------------------------------------------------ heals
const HEAL = {
  holy: { col: [1, 0.82, 0.38], top: [0.38, 0.91, 0.69], tok: 'leaf', tc: [0.78, 0.92, 0.42] }, phys: { col: [0.78, 0.91, 0.35], top: [0.29, 0.85, 0.56], tok: 'leaf', tc: [0.56, 0.88, 0.31] },
  blood: { col: [1, 0.35, 0.29], top: [1, 0.48, 0.66], tok: 'drop', tc: [0.91, 0.16, 0.22] }, acid: { col: [0.35, 0.69, 1], top: [0.44, 0.94, 0.94], tok: 'bubble', tc: [0.66, 0.86, 1] },
  shadow: { col: [0.35, 0.94, 0.75], top: [0.66, 0.72, 1], tok: 'bone', tc: BONE }, gunner: { col: [1, 0.72, 0.25], top: [0.66, 0.94, 0.44], tok: 'cog', tc: [1, 0.82, 0.44] },
};
function healOn(f, H, W, d0) {
  const gy = floorY(f), k = W.k, hgt = 470, DROP = 0.07;
  // the column: behind him, gold at the floor going to the cool colour up high; a fainter one over him
  fx({ t: -d0, life: 1.15, layer: 'mid', paint(rd, e, u) { const x = f.x, dr = Math.min(1, e.t / DROP), a = e.t < DROP ? 1 : (1 - u) * (1 - u) * 1.15, w = (e.t < DROP ? 24 : lerp(100, 66, u)) * k, top = gy - hgt, h = hgt * dr;
    under(rd, x, gy - 70, 50 * k, 90, 0.3 * a * dr); spr(rd, S.pillar, x, top + h / 2, w, h, 0, H.top, 0.5 * a, 1); spr(rd, S.pillar, x, gy - 110 * dr, w, 220 * dr, 0, H.col, 0.75 * a, 1); spr(rd, S.pillar, x, top + h / 2, w * 0.3, h, 0, WHITE, 0.3 * a, 1);
    if (dr >= 1) { spr(rd, S.glow, x, gy - 6, 190 * k, 44, 0, H.col, 0.6 * a, 1); light(x, f.cy, 300, H.col, 0.8 * a); } } });
  fx({ t: -d0, life: 0.8, paint(rd, e, u) { if (e.t < DROP) return; const a = (1 - u) * (1 - u), x = f.x; spr(rd, S.pillar, x, gy - 150, 54 * k, 300, 0, H.col, 0.26 * a, 1); for (let i = 0; i < 5; i++) { const v = (u * 1.3 + i * 0.21) % 1; spr(rd, S.streak, x + Math.sin(i * 2.7) * 26, gy - 8 - v * 170, 60, 3, PI / 2, i % 2 ? H.top : H.col, 0.7 * Math.sin(v * PI) * a, 1); } } });
  after(d0 + DROP, () => { if (f.dead) return;
    fx({ life: 0.1, paint(rd, e, u) { flare(rd, f.x, gy - 4, 60 * k * (0.6 + u), H.col, 1 - u, 0, 0.3); glow(rd, f.x, gy - 4, 12, WHITE, 1 - u); } });
    floorPulse(f.x, gy, 95 * k, { body: H.col, deep: mul(H.col, 0.6), hot: WHITE }, { life: 0.55 });
    fx({ life: 1.3, layer: 'mid', paint(rd, e, u) { const a = Math.min(1, e.t * 6, (1 - u) * 3); spr(rd, S.ringT, f.x, gy - 1, 96, 17, 0, INK, 0.35 * a, 0); spr(rd, S.ringT, f.x, gy - 2, 92, 15, 0, H.col, 0.8 * a, 1); } });
    motes(f.x, gy - 30, 10 * W.n, { r: 30, col: WHITE, rise: 170, life: 1, size: 9, a: 0.9 }); motes(f.x, gy - 60, 6 * W.n, { r: 26, col: H.top, rise: 220, life: 1.1, size: 8 });
    for (let i = N(9 * W.n); i > 0; i--) { const x = f.x + rnd(-30, 30), y = gy - rnd(0, 90), up = -rnd(110, 210), life = rnd(0.8, 1.3);
      if (H.tok === 'leaf') G.parts.add({ shape: 'au_leaf', x, y, vx: rnd(-40, 40), vy: up, drag: 0.7, life, size: rnd(8, 12), asp: 1.7, rot: rnd(TAU), spin: rnd(-5, 5), col: i % 3 ? H.tc : WHITE, add: 0.6, curl: 110, fin: 0.15 });
      else if (H.tok === 'drop') G.parts.add({ shape: 'drop', x, y, vx: rnd(-20, 20), vy: up, drag: 0.6, life, size: rnd(6, 9), asp: 1.7, rot: PI, col: H.tc, add: 0.3, fin: 0.15 });
      else if (H.tok === 'bubble') G.parts.add({ shape: 'bubble', x, y, vx: rnd(-20, 20), vy: up * 0.7, life, size: 5, size2: rnd(10, 16), col: H.tc, a: 0.9, curl: 50, fin: 0.15 });
      else if (H.tok === 'bone') G.parts.add({ shape: 'bone', x, y, vx: rnd(-30, 30), vy: up * 0.8, drag: 0.6, life, size: rnd(14, 20), rot: rnd(TAU), spin: rnd(-4, 4), col: H.tc, add: 0, fin: 0.15 });
      else G.parts.add({ shape: 'au_cog', x, y, vx: rnd(-30, 30), vy: up * 0.8, drag: 0.6, life, size: rnd(10, 15), rot: rnd(TAU), spin: rnd(-5, 5), col: H.tc, add: 0.3, fin: 0.15 }); }
    if (H.tok === 'cog') sparks(f.x, f.cy, 8, { col: [1, 0.9, 0.6], cool: [0.7, 0.35, 0.05], speed: 240, life: 0.35, floor: gy });
    flashLight(f.x, f.cy, 300, H.col, 0.9, 0.5);
  });
}
function healHook(a, sk, info, T) {
  if (sk.kind !== 'heal') return false;
  for (let i = G.effects.length - 1, n = 0; i >= 0 && n < 40; i--, n++) { const e = G.effects[i]; if (e.kind === 'pillar' && e.t === 0) { e.upd = () => false; e.draw = () => {}; } }      // the plain green pillars of this cast: ours replace them
  const H = (sk.classId === 'gunner' && HEAL.gunner) || HEAL[sk.el] || (sk.fx === 'bone' ? HEAL.shadow : HEAL.holy); let i = 0;
  for (const f of friends(a, 600)) if ((f.kind === 'hero' || f === a) && seen(f.x, 120) && i < 6) healOn(f, H, f === a ? T.W : { ...T.W, n: T.W.n * 0.6 }, i++ * 0.04);
  return true;
}

// ------------------------------------------------------------------ summon arrivals
const ARRIVE = { skeleton: 'soul', ghoul: 'soul', revive: 'soul', wraith: 'soul', abomination: 'soul', totem: 'thud', banner: 'thud', drum: 'thud', cauldron: 'thud', scarecrow: 'thud', golem: 'thud', hive: 'goo', slime: 'goo', grub: 'goo',
  dragon: 'flame', hydra: 'flame', lantern: 'flame', knight: 'column', guardian: 'column', ancient: 'column', tesla: 'tech', turret: 'tech', drone: 'tech', mech: 'tech', bird: 'feather', wolf: 'spirit', bear: 'spirit', spiritwolf: 'spirit', ursa: 'spirit', clone: 'mirror', cloud: 'cloud', blade: 'blade' };
const ARR = {
  // the dead: a circle of souls inscribed in the floor, grave dirt and bones thrown up, soul-light rising through them
  soul(s, x, gy, pl, W, q, sk) { const C = SOUL, R = clamp(s.w * 0.95, 36, 76);
    fx({ life: 1.4, layer: 'mid', paint(rd, e, u) { const g = easeOut3(clamp(e.t / 0.2, 0, 1)), a = Math.min(1, (1 - u) * 2.5); disc(rd, S.glyph, x, gy, R * g, 0.2, e.t * 1.2, INK, 0.5 * a, 0); disc(rd, S.glyph, x, gy - 1, R * g, 0.2, e.t * 1.2, C.body, 0.8 * a, 1); spr(rd, S.pillar, x, gy - s.h * 0.8, R * 1.5 * (1 - 0.4 * u), s.h * 1.6, 0, C.deep, 0.6 * (1 - u) * (1 - u), 1); spr(rd, S.glow, x, gy - 10, R * 2.4, 44, 0, C.deep, 0.5 * a, 1); light(x, gy - 40, R * 3.4, C.body, 0.6 * a); } });
    debris(x, gy - 4, 5 * q, { col: [0.28, 0.22, 0.17], floor: gy, speed: 300, size: 8 }); debris(x, gy - 4, 3 * q, { shape: 'bone', col: BONE, floor: gy, speed: 340, size: 17 }); dust(x, gy, 4 * q, 0, { speed: 120, size: 24, a: 0.45, col: [0.3, 0.26, 0.22] });
    for (let i = N(5 * q); i > 0; i--) G.parts.add({ shape: 'wisp', x: x + rnd(-R, R) * 0.6, y: gy - rnd(0, s.h), vy: -rnd(60, 140), life: rnd(0.7, 1.2), size: rnd(18, 28), col: C.body, add: 0.7, a: 0.75, fin: 0.2, curl: 40 });
    if (sk.fx === 'abomination') rise('poison', x, gy - 10, 6 * q, R * 0.6); mark('crack', x, gy, R * 1.7, { dur: 3 }); },
  // totems, banners, drums, cauldrons: dropped in from above with a thud
  thud(s, x, gy, pl, W, q) { const R = clamp(s.w, 40, 80);
    fx({ life: 0.12, paint(rd, e, u) { spr(rd, S.taper, x, gy - 150 + 90 * u, 300 * (1 - u * 0.5), 26, PI / 2, pl.core, 0.6 * (1 - u), 1); } });
    fx({ life: 0.3, layer: 'mid', paint(rd, e, u) { const rx = R * (0.5 + 1.6 * easeOut3(u)), a = (1 - u) * (1 - u); spr(rd, S.shock, x, gy - 2, rx * 2, rx * 0.26 + 3, 0, pl.core, 0.8 * a, 1); spr(rd, S.glow, x, gy - 6, rx * 1.6, 30, 0, pl.deep, 0.5 * a, 1); } });
    dust(x, gy, 8 * q, 0, { speed: 230, size: 26, a: 0.5 }); debris(x, gy - 4, 5 * q, { floor: gy, speed: 300, size: 9 }); mark('crack', x, gy, R * 2, { dur: 3 }); rise(s.sk ? s.sk.el : 'phys', x, gy - s.h * 0.5, 4 * q, R * 0.5); shake(2.5 * q); flashLight(x, gy - 30, 220, pl.body, 0.6, 0.25); },
  // slimes and grubs: drops flying in to one spot, a splat that gathers itself up
  goo(s, x, gy, pl, W, q) { const R = clamp(s.w * 1.1, 40, 90);
    for (let i = N(12 * q); i > 0; i--) { const an = -rnd(0.1, PI - 0.1), d = rnd(60, 130); G.parts.add({ shape: 'drop', x: x + Math.cos(an) * d, y: gy - 10 + Math.sin(an) * d, vx: -Math.cos(an) * d * 4.5, vy: -Math.sin(an) * d * 4.5, life: 0.22, size: rnd(7, 12), asp: 1.7, orient: true, col: i % 3 ? pl.body : pl.core, add: 0.4 }); }
    fx({ life: 0.6, layer: 'mid', paint(rd, e, u) { const g = u < 0.3 ? easeOut3(u / 0.3) : 1 - (u - 0.3) / 0.7 * 0.5, a = Math.min(1, (1 - u) * 3); spr(rd, S.splat, x, gy + 1, R * 2.4 * g, 22, 0, mul(pl.deep, 0.5), 0.9 * a, 0); spr(rd, S.splat, x, gy, R * 2.1 * g, 14, 0, pl.body, 0.6 * a, 0.6); spr(rd, S.streak, x - R * 0.2, gy - 2, R * 0.8 * g, 4, 0, pl.hot, 0.5 * a, 1); } });
    after(0.2, () => { rise(s.sk && KIND(s.sk.el) === 'tox' ? s.sk.el : 'acid', x, gy - 8, 6 * q, R * 0.6); for (let i = N(6 * q); i > 0; i--) G.parts.add({ shape: 'drop', x, y: gy - 8, vx: rnd(-160, 160), vy: -rnd(120, 300), g: 1000, life: 0.6, size: rnd(5, 9), asp: 1.7, orient: true, col: pl.body, add: 0.4, floor: gy, bounce: 0 }); });
    mark('splat', x, gy, R * 1.8, { el: s.sk ? s.sk.el : 'acid', dur: 3 }); flashLight(x, gy - 20, 200, pl.body, 0.5, 0.3); },
  // dragons and hydras: a ring of fire round the spot, flame swirling up it
  flame(s, x, gy, pl, W, q, sk, air) { const R = clamp(s.w * 0.9, 40, 80), F = PAL.fire, cy = air ? s.cy : gy;
    if (!air) { for (let i = 0; i < 10; i++) after(i * 0.018, () => { const an = i / 10 * TAU; tongues(x + Math.cos(an) * R, gy - 3 + Math.sin(an) * R * 0.14, 1 + (q >= 1), { r: 4, h: 56, rise: 170, life: 0.5, front: Math.sin(an) > 0 }); }); mark('scorch', x, gy, R * 2.2, { el: 'fire', dur: 3.5 }); }
    fx({ life: 0.5, paint(rd, e, u) { const a = (1 - u) * (1 - u); for (let i = 0; i < 3; i++) { const v = Math.min(1, u * 1.2 + i * 0.14); spr(rd, S.arc, x, cy - 10 - v * s.h * (air ? 0.4 : 1.1) + (air ? s.h * 0.3 : 0), R * 2.2 * (1 - v * 0.5), R * 0.6, e.t * 16 + i * 2, i ? F.body : F.core, a, 1); } spr(rd, S.glow, x, cy - 20, R * 2.6, 90, 0, F.deep, 0.5 * a, 1); } });
    embers(x, cy - 20, 10 * q, { r: R * 0.7, rise: 220 }); sparks(x, cy - 10, 5 * q, { col: F.core, cool: F.deep, speed: 280, life: 0.4, floor: air ? null : gy }); flashLight(x, cy - 30, 300, F.body, 0.9, 0.4); },
  // knights, guardians, ancients: a column of light and a crest of it over the head
  column(s, x, gy, pl, W, q) { const H2 = PAL.holy, C = pl === WARM ? H2 : pl;
    fx({ life: 0.9, layer: 'mid', paint(rd, e, u) { const a = (1 - u) * (1 - u), w = lerp(120, 70, u); spr(rd, S.pillar, x, gy - 280, w, 560, 0, C.deep, 0.7 * a, 1); spr(rd, S.pillar, x, gy - 280, w * 0.4, 560, 0, C.core, 0.6 * a, 1); spr(rd, S.glow, x, gy - 6, 200, 40, 0, C.body, 0.6 * a, 1); light(x, gy - 60, 320, C.body, 0.8 * a); } });
    fx({ life: 0.5, paint(rd, e, u) { const a = 1 - u, y = gy - s.h - 16; flare(rd, x, y, 44 * (0.6 + 0.5 * u), C.core, a, 0, 0.7); spr(rd, S.streak, x, y, 34, 3, 0.785, C.body, a, 1); spr(rd, S.streak, x, y, 34, 3, -0.785, C.body, a, 1); spr(rd, S.pillar, x, gy - 100, 20, 200, 0, C.hot, 0.35 * a * a, 1); } });
    floorPulse(x, gy, 100, C, { life: 0.5 }); motes(x, gy - 40, 10 * q, { r: 30, col: C.core, rise: 160, life: 1, size: 10 }); mark('glyph', x, gy, 130, { el: 'holy', dur: 2.2 }); },
  // machines: bolted down in a shower of sparks, steam venting; the tesla kinds take a small bolt
  tech(s, x, gy, pl, W, q, sk, air) { const C = TECH, cy = air ? s.cy : gy - s.h * 0.4;
    sparks(x, cy, 14 * q, { col: C.core, cool: C.deep, speed: 380, life: 0.5, floor: air ? null : gy }); fx({ life: 0.09, paint(rd, e, u) { flare(rd, x, cy, 46 * (0.6 + u), C.core, 1 - u, 0.4, 0.6); glow(rd, x, cy, 9, WHITE, 1 - u); } });
    if (!air) { fx({ life: 0.1, paint(rd, e, u) { spr(rd, S.taper, x, gy - 130 + 80 * u, 240, 20, PI / 2, C.body, 0.5 * (1 - u), 1); } }); dust(x, gy, 6 * q, 0, { speed: 200, size: 24, a: 0.45 }); mark('burn', x, gy, 110, { el: 'fire', dur: 2.5 }); shake(2 * q); }
    for (const d of [-1, 1]) smoke(x + d * s.w * 0.4, cy, 2, { r: 5, size: 22, grow: 2.2, life: 0.8, col: [0.78, 0.76, 0.72], a: 0.4, rise: 90, speed: 70, front: true });
    if (sk.fx === 'tesla' || sk.el === 'light') after(0.06, () => boltFx(x + rnd(-40, 40), cy - 320, x, cy - s.h * 0.4, { el: 'light', w: 2.6, life: 0.22, forks: 2, scorch: null, sparks: 5 }));
    flashLight(x, cy, 260, C.body, 0.8, 0.25); },
  // birds: a gust and a fall of feathers
  feather(s, x, gy, pl, W, q, sk) { const dark = sk.el === 'shadow', y = s.cy;
    fx({ life: 0.35, paint(rd, e, u) { spr(rd, S.gust, x - 50 + 100 * easeOut(u), y, 150, 70, -0.2, WIND, 0.7 * (1 - u), 1); } });
    flakes(x, y, 12 * q, { r: 40, shape: 'feather', size: 8, asp: 2.6, col: dark ? [0.17, 0.15, 0.22] : [0.92, 0.9, 0.84], add: 0, fall: 70, life: 1.3, curl: 100, floor: gy }); if (dark) rise('shadow', x, y, 3 * q, 30); else if (sk.el === 'light') sparks(x, y, 6 * q, { col: PAL.light.core, cool: PAL.light.deep, speed: 260, life: 0.35 }); flashLight(x, y, 200, dark ? PAL.shadow.rim : pl.body, 0.5, 0.25); },
  // wolves, bears: a spirit's glow gathering into the beast
  spirit(s, x, gy, pl, W, q) { const C = pl === WARM ? SOUL : pl, y = s.cy;
    for (let i = N(12 * q); i > 0; i--) { const an = rnd(TAU), d = rnd(70, 130); G.parts.add({ shape: 'wisp', x: x + Math.cos(an) * d, y: y + Math.sin(an) * d * 0.7, vx: -Math.cos(an) * d * 2.6, vy: -Math.sin(an) * d * 1.8, drag: 1, life: 0.36, size: rnd(18, 28), rot: an + PI / 2, col: C.body, add: 0.8, a: 0.8, fin: 0.2 }); }
    fx({ life: 0.8, paint(rd, e, u) { const a = Math.sin(Math.min(1, u * 1.4) * PI) * 0.8; under(rd, x, y, s.w * 0.9, s.h * 0.6, 0.2 * a); spr(rd, S.glow, x, y, s.w * 2.4, s.h * 1.7, 0, C.deep, 0.6 * a, 1); spr(rd, S.glow, x, y, s.w * 1.3, s.h * 0.9, 0, C.body, 0.35 * a, 1); light(x, y, 260, C.body, 0.7 * a); } });
    floorPulse(x, gy, 90, C, { delay: 0.2, life: 0.5, a: 0.8 }); after(0.25, () => motes(x, y, 8 * q, { r: s.w * 0.6, col: C.core, rise: 70, life: 0.9, size: 9 })); },
  // clones: slivers of glass sweeping across where they stand
  mirror(s, x, gy, pl, W, q) { fx({ life: 0.45, paint(rd, e, u) { const a = Math.sin(u * PI); for (let i = 0; i < 5; i++) { const v = (u + i * 0.2) % 1; spr(rd, S.au_pane, x + (v - 0.5) * s.w * 2.2, s.cy, 12, s.h * 1.25, 0, i % 2 ? pl.body : (pl.cyan || pl.core), 0.7 * a * Math.sin(v * PI), 1); } } });
    motes(x, s.cy, 8 * q, { r: s.w * 0.7, col: pl.core, rise: 30, life: 0.7, size: 10 }); floorPulse(x, gy, 70, pl, { life: 0.4, a: 0.7 }); flashLight(x, s.cy, 220, pl.body, 0.6, 0.3); },
  // storm clouds: vapour gathering, a first crackle
  cloud(s, x, gy, pl, W, q) { const y = s.cy; for (let i = N(9 * q); i > 0; i--) { const an = rnd(TAU), d = rnd(50, 110), sz = rnd(34, 54); G.parts.add({ shape: 'puff' + (i & 3), x: x + Math.cos(an) * d, y: y + Math.sin(an) * d * 0.5, vx: -Math.cos(an) * d * 1.6, vy: -Math.sin(an) * d * 0.8, drag: 1.6, life: rnd(0.6, 0.9), size: sz, size2: sz * 1.4, rot: rnd(TAU), col: [0.4, 0.43, 0.54], a: 0.6, add: 0, fin: 0.2 }); }
    after(0.3, () => { sparks(x, y, 6 * q, { col: PAL.light.core, cool: PAL.light.deep, speed: 240, life: 0.35, g: 900 }); flashLight(x, y, 240, PAL.light.body, 0.8, 0.2); }); },
  // rune weapons: the blade flashes into being inside a ring of its runes
  blade(s, x, gy, pl, W, q) { const y = s.cy;
    fx({ life: 0.5, paint(rd, e, u) { const a = (1 - u) * (1 - u), g = easeOut3(Math.min(1, u * 3)); under(rd, x, y, 40, 60, 0.3 * a); spr(rd, S.blade, x, y, 22 * g, 130 * g, 0, pl.deep, 0.9 * a, 1); spr(rd, S.streak, x, y, 170 * g, 5, PI / 2, pl.hot, a, 1); for (let i = 0; i < 6; i++) { const an = i / 6 * TAU + e.t * 3; spr(rd, S['rune' + i], x + Math.cos(an) * 46, y + Math.sin(an) * 46 * 0.5, 14, 14, 0, pl.core, a, 1); } } });
    sparks(x, y, 6 * q, { col: pl.core, cool: pl.deep, speed: 260, life: 0.4, floor: gy }); floorPulse(x, gy, 70, pl, { life: 0.4, a: 0.7 }); flashLight(x, y, 240, pl.body, 0.7, 0.3); },
  // anything else: the element pulses where it appears
  any(s, x, gy, pl, W, q, sk) { floorPulse(x, gy, 80, pl, { life: 0.45 }); rise(sk.el, x, s.cy, 6 * q, s.w * 0.6, 1.3); flashLight(x, s.cy, 220, pl.body, 0.6, 0.3); },
};
function summonHook(a, sk, info, T) {
  if (sk.kind !== 'summon') return false;
  const list = a.summons.filter(s => !s.dead && s.skId === sk.id), fresh = list.filter(s => !s._fxArr), kind = ARRIVE[sk.fx] || 'any';
  if (!fresh.length) { for (const s of list.slice(0, 8)) { rise(sk.el, s.x, s.cy, 3, s.w * 0.5, 1.3); } return true; }      // a full brood roused
  const q = fresh.length > 3 ? 0.5 : fresh.length > 1 ? 0.75 : 1; let i = 0;
  for (const s of fresh) { s._fxArr = true; if (i >= 8 || !seen(s.x, 150)) continue; const gp = groundAt(s.x, s.y, 300), air = !gp || gp.y - s.y > 50, gy = gp ? gp.y : s.y, k2 = air && (kind === 'soul' || kind === 'thud' || kind === 'goo' || kind === 'column') ? 'any' : kind, d = i++ * 0.05, go = () => { if (!s.dead) ARR[k2](s, s.x, air && k2 === 'any' ? s.y : gy, palOf(sk.el), T.W, q, sk, air); }; d ? after(d, go) : go(); }
  return true;
}

// ------------------------------------------------------------------ curses (thorn, shout, frost, locust, note, flash)
const CURSE = {
  // roots: thorned vines whipping up out of the floor round every victim and across the area, then wilting
  thorn(a, x, y, r, sk, T, V) {
    const gp = groundAt(x, y, 260); if (!gp) return; const gy = gp.y, fit = onPlat(gp, x, r) || [x, r], sp = [];
    for (const v of V.slice(0, 6)) { sp.push([v.x - v.w * 0.32, v.y, v.h * 0.9, -1, 0.02], [v.x + v.w * 0.32, v.y, v.h * 0.75, 1, 0.07]); }
    for (let i = sp.length; i < 12; i++) sp.push([fit[0] + rnd(-1, 1) * fit[1] * 0.92, gy, rnd(36, 70), i % 2 ? 1 : -1, rnd(0, 0.2)]);
    fx({ life: 1.7, paint(rd, e, u) { const fade = Math.min(1, (1 - u) * 5), wilt = u > 0.7 ? 1 - (u - 0.7) / 0.3 * 0.55 : 1;
      spr(rd, S.scorch, fit[0], gy + 2, fit[1] * 2, 14, 0, [0.05, 0.1, 0.03], 0.55 * fade, 0);
      for (let i = 0; i < sp.length; i++) { const s = sp[i], g = clamp((e.t - s[4]) / 0.14, 0, 1), k = g < 1 ? easeOut3(g) * 1.12 : 1 + 0.12 * Math.max(0, 1 - (e.t - s[4] - 0.14) / 0.1), h = s[2] * k * wilt; if (g <= 0) continue; spr(rd, S.au_vine, s[0], s[1] - h / 2, s[3] * h * 0.4, h, s[3] * (0.12 + 0.3 * (1 - wilt)), i % 3 ? [0.34, 0.5, 0.17] : [0.44, 0.4, 0.2], fade, 0); } } });
    for (const s of sp) { dust(s[0], s[1], 1, 0, { speed: 90, size: 18, a: 0.4, col: [0.3, 0.26, 0.2] }); if (Math.random() < 0.7) G.parts.add({ shape: 'au_leaf', x: s[0], y: s[1] - 10, vx: rnd(-120, 120), vy: -rnd(140, 300), g: 500, drag: 1, life: rnd(0.7, 1.1), size: rnd(7, 10), asp: 1.7, rot: rnd(TAU), spin: rnd(-8, 8), col: LEAF, add: 0.2, curl: 60 }); }
    debris(x, gy - 4, 4, { col: [0.26, 0.2, 0.14], floor: gy, speed: 240, size: 7 }); flashLight(x, gy - 30, 260, PAL.poison.body, 0.5, 0.3);
  },
  shout(a, x, y, r, sk, T) { shoutWaves(a, sk.el, T.W, Math.min(260, r * 0.9), { n: 4 }); floorPulse(a.x, floorY(a), Math.min(240, r * 0.8), palOf(sk.el), { a: 0.7, life: 0.55 }); if (KIND(sk.el) === 'fire') tongues(a.x + a.face * 20, a.y - a.h * 0.78, 4, { r: 10, h: 40, lean: a.face * 160, rise: 60, life: 0.35 }); },
  // chains of ice: links shooting up out of the floor and crossing over each victim, rime on the ground, then they shatter
  frost(a, x, y, r, sk, T, V) {
    const pl = PAL.cold, list = V.length ? V.slice(0, 5) : [{ x, y: floorY({ x, y: y + 40 }), h: 90, w: 50 }], ch = [];
    for (const v of list) for (const s of [-1, 1]) ch.push([v.x - s * (v.w * 0.5 + 26), v.y, v.x + s * (v.w * 0.5 + 8), v.y - v.h * 0.92, v]);
    fx({ life: 1.5, tick(e) { if (!e.broke && e.t > 1.26) { e.broke = true; for (const c of ch) shards((c[0] + c[2]) / 2, (c[1] + c[3]) / 2, 4, { col: pl.core, speed: 200, floor: c[1], size: 7, life: 0.5 }); } },
      paint(rd, e, u) { if (e.broke) return; const g = easeOut3(Math.min(1, e.t / 0.13));
        for (const c of ch) { const dx = c[2] - c[0], dy = c[3] - c[1], L = Math.hypot(dx, dy), n = Math.max(3, Math.round(L / 15)), an = Math.atan2(dy, dx) + PI / 2, m = Math.ceil(n * g);
          seg(rd, S.soft, c[0], c[1], c[0] + dx * g, c[1] + dy * g, 20, pl.deep, 0.35, 1);
          for (let i = 0; i < m; i++) { const q = (i + 0.5) / n; spr(rd, S.au_link, c[0] + dx * q, c[1] + dy * q, i % 2 ? 6 : 11, 19, an, i % 2 ? mul(pl.body, 0.8) : pl.core, 1, 0.2); }
          if (g >= 1) glow(rd, c[0], c[1] - 2, 9, pl.core, 0.7); } } });
    for (const v of list) { mark('frost', v.x, v.y, 150, { dur: 3 }); rise('cold', v.x, v.y - v.h * 0.5, 5, 30); shards(v.x, v.y - 8, 5, { col: pl.core, speed: 220, floor: v.y, size: 7, dir: -PI / 2, arc: 2.2, life: 0.5 }); flashLight(v.x, v.y - 40, 220, pl.body, 0.6, 0.3); }
  },
  // a swarm: black flies boiling over the area and settling on every victim
  locust(a, x, y, r, sk, T, V) {
    const n = N(46), C = V.slice(0, 6), pl = PAL.poison, rx = Math.min(r, 220);
    fx({ life: 1.7, paint(rd, e, u) { const fade = Math.min(1, e.t * 5, (1 - u) * 3), t = e.t; under(rd, x, y, rx * 0.9, 60, 0.22 * fade, [0.05, 0.08, 0.01]);
      for (let i = 0; i < n; i++) { const v = C.length && i % 3 ? C[i % C.length] : null, cx = v ? v.x : x + Math.sin(i * 12.9) * rx * 0.8, cy = v ? v.y - v.h * 0.55 : y - 10 + Math.cos(i * 7.3) * 50, ax = v ? v.w * 0.6 + 14 : 46, ay = v ? v.h * 0.5 : 34, ph = i * 2.4,
        px = cx + Math.sin(t * (6 + (i % 5)) + ph) * ax + Math.sin(t * 13 + ph * 2) * 7, py = cy + Math.sin(t * (7.7 + (i % 4)) + ph * 1.7) * ay + Math.cos(t * 11 + ph) * 6, an = Math.atan2(Math.cos(t * (7.7 + (i % 4)) + ph * 1.7), Math.cos(t * (6 + (i % 5)) + ph));
        spr(rd, S.taper, px, py, 9, 4, an, i % 6 ? [0.07, 0.09, 0.02] : [0.2, 0.26, 0.04], fade, 0); if (i % 7 === 0) glow(rd, px, py, 4, pl.core, 0.6 * fade); } } });
    for (const v of C) rise('poison', v.x, v.y - v.h * 0.5, 2, 20); flashLight(x, y, 220, pl.body, 0.35, 0.4);
  },
  // a dirge: slow dark waves of sound, black notes sinking through the area
  note(a, x, y, r, sk, T) { const sh = PAL.shadow; shoutWaves(a, sk.el, T.W, Math.min(240, r * 0.8), { n: 4, slow: 1.9, col: sh.rim, deep: sh.deep, quiet: true });
    for (let i = N(12); i > 0; i--) G.parts.add({ shape: ['n_q', 'n_e', 'n_h', 'n_e2'][i % 4], x: x + rnd(-1, 1) * Math.min(r, 230), y: y - rnd(30, 130), vx: rnd(-14, 14), vy: rnd(24, 60), life: rnd(0.9, 1.5), size: rnd(18, 26), rot: rnd(-0.4, 0.4), spin: rnd(-0.5, 0.5), col: i % 3 ? [0.3, 0.22, 0.42] : sh.rim, add: 0, fin: 0.2, curl: 30 });
    floorPulse(a.x, floorY(a), Math.min(230, r * 0.8), { body: sh.rim, deep: sh.deep, hot: sh.rim }, { a: 0.55, life: 0.9 }); },
  // a flashbang: small. A two-frame pop, a ring, sparks, a late curl of smoke
  flash(a, x, y, r, sk, T) { const pl = PAL.holy; pop(x, y, 30, WHITE, 0.6, 0.035);
    fx({ life: 0.16, paint(rd, e, u) { flare(rd, x, y, 54 * (0.6 + u * 0.6), pl.core, 1 - u, 0.3, 0.7); glow(rd, x, y, 22, pl.body, 0.7 * (1 - u)); } }); shockRing(x, y, 64, 56, pl.core, { delay: 0.03, life: 0.22, a: 0.8 });
    sparks(x, y, 10, { col: pl.core, cool: pl.deep, speed: 320, life: 0.4, floor: floorY({ x, y: y + 40 }) }); after(0.1, () => smoke(x, y - 6, 3, { r: 8, size: 26, grow: 2, life: 0.9, col: [0.5, 0.48, 0.46], a: 0.4, rise: 40, front: true })); flashLight(x, y, 340, pl.core, 1, 0.16); flash(0.07); },
};
const BLINK = { spirit: 1, wind: 1 };
function flashHook(a, sk, info, T) {
  const o = info.o;
  if (sk.kind === 'blink') return !!BLINK[sk.fx] && info.shape === 'thrust' && !o.follow;      // the plain streak of a blink we draw
  if (sk.kind !== 'curse' || info.shape !== 'rune' || !CURSE[sk.fx]) return false;
  const x = o.x, y = o.y - 30, r = o.w / 1.1; if (seen(x, r)) CURSE[sk.fx](a, x, y, r, sk, T, inEllipse(a, x, y, r, r * 0.6, 12));
  return true;
}

// ------------------------------------------------------------------ blinks (spirit, wind)
function blinkHook(a, sk, info, T) {
  if (!BLINK[sk.fx]) return false;
  const x0 = info.x0, y0 = info.y0, x1 = a.x, y1 = a.y, c0 = y0 - a.h * 0.5, c1 = a.cy, d = Math.sign(x1 - x0) || a.face, dist = Math.abs(x1 - x0), gy0 = floorY({ x: x0, y: y0 }), gy1 = floorY(a);
  if (sk.fx === 'spirit') { const pl = palOf(sk.el);
    fx({ life: 0.45, paint(rd, e, u) { const a2 = (1 - u) * (1 - u); spr(rd, S.pillar, x0, y0 - 70, 46 * (1 - u * 0.5), 140, 0, pl.deep, 0.6 * a2, 1); seg(rd, S.taper, x1, c1, x0, c0, 42 * (1 - u * 0.6), pl.deep, 0.5 * a2, 1); seg(rd, S.taper, x1, c1, x0, c0, 12, pl.core, 0.8 * a2, 1); } });
    motes(x0, c0, 10, { r: 26, col: pl.core, rise: 110, life: 0.9, size: 10 }); for (let i = N(8); i > 0; i--) { const q = Math.random(); motes(lerp(x0, x1, q), lerp(c0, c1, q), 1, { r: 10, col: i % 2 ? pl.core : pl.hot, rise: 40, life: 0.7, size: 8 }); }
    floorPulse(x1, gy1, 80, pl, { life: 0.4, a: 0.8 }); risingRings(a, gy1, pl, 2); motes(x1, c1, 8, { r: 30, col: pl.hot, rise: 80, life: 0.8, size: 9 }); flashLight(x1, c1, 240, pl.body, 0.8, 0.3);
  } else { const tintc = sk.el === 'phys' || sk.el === 'holy' ? WIND : pal(sk.el).core;
    fx({ life: 0.34, paint(rd, e, u) { const a2 = (1 - u) * (1 - u), mx = lerp(x0, x1, 0.5 + 0.2 * u); spr(rd, S.gust, mx, (c0 + c1) / 2, d * (dist + 80), 78, 0, tintc, 0.75 * a2, 1); for (let i = 0; i < 4; i++) spr(rd, S.taper, lerp(x0, x1, 0.35 + 0.1 * i + 0.2 * u), c1 - 34 + i * 22, -d * (dist * 0.6), 6, 0, WHITE, 0.5 * a2, 1); } });
    dust(x0, gy0, 6, -d, { speed: 220, size: 24, a: 0.45 }); dust(x1, gy1, 5, d, { speed: 160, size: 22, a: 0.4 });
    fx({ life: 0.3, paint(rd, e, u) { for (const s of [-1, 1]) spr(rd, S.gust, x1 + s * (16 + 50 * easeOut(u)), c1, s * 80, 50, 0, tintc, 0.6 * (1 - u), 1); } }); flashLight(x1, c1, 200, tintc, 0.5, 0.25);
  }
  return true;
}
const puffHook = (a, sk) => sk.kind === 'summon' || (sk.kind === 'blink' && !!BLINK[sk.fx]);
const curseHook = (a, sk) => sk.kind === 'curse' && !!CURSE[sk.fx];

// ------------------------------------------------------------------ the cast flourish: a three-frame glint at the weapon tip
const NO_GLINT = { melee: 1, whirl: 1, leap: 1, dash: 1 };
function castHook(a, sk, info, T) {
  if (T.W.tier < 2 || NO_GLINT[sk.kind] || sk.attack) return false;
  const [mx, my] = muzzle(a), pl = palOf(sk.el);
  fx({ life: 0.05, paint(rd, e, u) { spr(rd, S.streak, mx, my, 10, 2.4, 0.5, pl.core, 1 - u * 0.5, 1); spr(rd, S.streak, mx, my, 7, 2, 2.07, pl.core, 1 - u * 0.5, 1); glow(rd, mx, my, 2.5, WHITE, 1); } });
  return false;      // (a flourish only: the families still get the event)
}

export const DEFS = {
  fx: {
    aura_buff: { name: 'Element Auras', cat: 'aura', desc: 'The cast rolls a front of the element out both ways along the floor and lifts rings of it round the hero from feet to head; then a quiet ring at the feet for the whole buff with the element\'s motif riding it (gold motes, flame licks, standing crystals, bubbles, drops on a heartbeat, crackles, pennant notches), far half behind him.', uses: 'Buff fx aura and shout that are not arcane / astral / shadow: Fanaticism, Holy Freeze Aura, Beacon of Valor, Bloodlust, Horn of Winter, Hunter\'s Call, Fire Aura, Overclock, Battle Orders ...; stacked auras take wider rings.' },
    aura_shout: { name: 'Shout Waves', cat: 'aura', desc: 'Crescents of sound leave the mouth both ways, growing and thinning over a dark edge, dust kicked along the floor, a floor pulse.', uses: 'Buff fx shout (Battle Orders, Battle Command, Blood Howl), curse fx shout (Howl, Taunt, Draconic Roar, Dragon Fear), the Barbarian\'s transformations.' },
    aura_shell: { name: 'Shells by Material', cat: 'aura', desc: 'A shell snaps shut and stays while the buff lasts, by material: a gold glass dome with a sliding glint, a ring of standing ice crystals, orbiting wyrm scales, stones, kite shields that drop in with a thud, bones, blades or chakrams, a wobbling slime membrane, a static cage of re-jagged arcs; the far half is drawn behind the hero.', uses: 'Buff fx shield (not arcane / astral / shadow) and fx bone: Holy Shield, Bastion of Faith, Ice Armor, Deep Freeze, Icebound Fortitude, Wyrm Scale, Dragon Scales, Stone Skin, Shield Wall, Hold the Line, Flak Vest, Blade Barrier, Chakram Shield, Gale Barrier, Slime Armor, Bone Armor, Bone Shield.' },
    aura_wraps: { name: 'Wraps', cat: 'aura', desc: 'Looks that circle the body: bands of wind crossing in front one way and behind the other, feathers, panes of mirror glass turning face-on and edge-on, the Bard\'s notes over a faint staff, smoke hanging at the feet.', uses: 'Buff fx wind (Windrunner, Feather Fall, Tailwind Aura, Flowing Water), feather (Feathered Cloak), mirror (Celestial Mirror), note (Hymn of Mending, Ballad of Valor, Song of Swiftness, Symphony of Storms, Magnum Opus), smoke (Stealth).' },
    aura_transform: { name: 'Transformation', cat: 'aura', desc: 'Motes are drawn in while the class\'s form is inscribed upright behind the hero (a cross rosette, a crest on crossed lances, a lotus, wings and claw rakes, hexagonal frost, crackling spokes, blood cracks, a leaf wreath with vines, ooze rings, cogs); then the moment: a column of light behind him, a thin hot shaft, a shock ring, streaks rising, a floor pulse, the form\'s own burst and a beat of hit-stop; then a louder ring with a turning inscription (a halo for the holy).', uses: 'Buff fx transform that is not arcane / astral / shadow: Crusade, Avatar of Dawn, Avatar of the Wild, Lich Form, Wrath of the Berserker, Avatar of Carnage, Dragonsoul, Avatar of Storms, Purgatory, Rock Legend, Colossal Form, Slime God, Ironclad Juggernaut, Hero\'s Ascension, Paragon Form, Ironclad Wyrmform, True Dragon Form, Mech Suit, Avatar of Enlightenment.' },
    aura_heal: { name: 'Healing Light', cat: 'aura', desc: 'A shaft drops onto each healed hero in four frames, then a hero-wide column behind him, warm at the floor and cool up high, a fainter one over him with streaks rising; a flare and a ring on the floor where it lands, motes and tokens spiralling up (leaves of light, blood drops, bubbles, bones, cogs and sparks).', uses: 'Every heal: Rebirth, Rallying Cry, Rune Tap, Cannibalize, Repair Kit, Mantra of Healing, Crimson Vial, Mend Bones.' },
    aura_summon: { name: 'Summon Arrivals', cat: 'aura', desc: 'An arrival per kind: a soul circle with grave dirt and bones (the dead), a drop-in thud with dust and cracks (totems, banners, drums, cauldrons, golems), drops flying in to a splat (slimes, grubs, hives), a ring of fire with flame swirling up (dragons, hydras), a column of light and a crest (knights, guardians, ancients), sparks, steam and a small bolt (machines), a gust and feathers (birds), a spirit glow gathering (wolves, bears), glass slivers (clones), gathering vapour (clouds), a blade in a ring of runes (rune weapons).', uses: 'Every summon cast; the plain puffs are swallowed.' },
    aura_curse: { name: 'Curses', cat: 'aura', desc: 'Thorned vines whipping up round every victim and wilting (thorn); chains of ice links crossing over each victim, then shattering (frost); a swarm of black flies settling on the victims (locust); slow dark sound waves and sinking notes (note); a small two-frame pop with a ring and sparks (flash); shout waves (shout).', uses: 'Entangling Roots, Chains of Ice, Infest, Dirge of Sorrow, Flashbang, Howl, Taunt, Draconic Roar, Dragon Fear.' },
    aura_blink: { name: 'Spirit Walk and Gusts', cat: 'aura', desc: 'Spirit: a fading column where he stood, a tapering gold streak to where he is, motes along it, rings rising round him. Wind: a gust stretched along the path, speed lines, dust kicked back at the start and forward at the end.', uses: 'Blink fx spirit (Spirit Walk) and wind (Zen Dash, Tempest Dash when the storm family does not take it).' },
    aura_glint: { name: 'Cast Glint', cat: 'aura', desc: 'A ten-unit glint at the weapon tip for three frames.', uses: 'Every cast of tier 2 and up that is not a melee move.' },
  },
  skill: {}, looks: {},
  hooks: { buff: buffHook, heal: healHook, summon: summonHook, curse: curseHook, flash: flashHook, blink: blinkHook, puff: puffHook, cast: castHook, status: statusHook },
};
