// Spell effects: every projectile, by fx key (after Velscour's src/gfx/spellfx_missile.js, rebuilt for a side view).
// See spellfx.js for the registry and the slots. One look per flying thing for every user (heroes, summons, monsters):
// fletched arrows on a fine ribbon, hot tracers, spears with a wake, lumpy fireballs licking back, swirling orbs,
// crackling sparks, gold lances, goo that wobbles and splats, rockets and fused bombs, faceted ice, ghost skulls and
// wisps, flapping crows, moths, feathers, runes, wind crescents, spinning steel and tumbling stones. A monster's shot
// keeps its element over a dark bed with a thin hostile rim (a physical one is hostile red-orange through and through).
// Also the boomerang's look (rangLook) and the ground saw's (sawLook), used by game/classfx.js.
import { G, rnd, clamp, S, TAU, pal, PAL, spr, sprM, seg, glow, hot, disc, under, flare, path, mix, mul, ramp, WHITE, INK, SOOT, DUST, STEEL, STEEL_BODY,
  HOSTILE, HOSTILE_DARK, HOSTILE_HOT, Ribbon, sparks, embers, puffs, smoke, debris, shards, motes, dust, groundAt, mark, jag, seeded,
  light, flashLight, N, lerp, noise1, crowded, phone, fx, easeOut3 , shade, FK } from './kit.js';
import { defShape } from './shapes.js';
import { explode, KIND } from './elem.js';
import { drawMesh } from '../fx3d.js';
import { drawShield3D } from '../shields3d.js';
import { drawSteel } from '../machines3d.js';

// ------------------------------------------------------------------ textures (pointing right, painted in their own colours)
const INKC = 'rgba(10,8,14,0.95)';
const poly = (g, pts, fill, stroke, lw = 1.4) => { g.beginPath(); pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.closePath(); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.lineJoin = 'round'; g.stroke(); } };
defShape('ms_skull', 56, 48, (g) => {      // a ghost skull in three-quarter view, jaw agape
  g.fillStyle = '#ece6d4'; g.strokeStyle = INKC; g.lineWidth = 2; g.beginPath(); g.arc(24, 20, 17, 0, TAU); g.fill(); g.stroke();
  poly(g, [[26, 30], [48, 28], [50, 36], [30, 40]], '#ece6d4', INKC, 2); poly(g, [[22, 40], [44, 42], [42, 47], [24, 46]], '#d2cab4', INKC, 1.6);
  g.fillStyle = '#ece6d4'; g.beginPath(); g.arc(24, 20, 15.6, 0, TAU); g.fill();
  g.fillStyle = 'rgba(70,60,40,0.3)'; g.beginPath(); g.arc(20, 26, 15, 0.3, 2.6); g.fill();
  g.fillStyle = '#fff'; g.beginPath(); g.ellipse(18, 10, 8, 4, -0.5, 0, TAU); g.fill();
  g.fillStyle = INKC; g.beginPath(); g.ellipse(30, 20, 5.5, 6.5, 0.2, 0, TAU); g.fill(); g.beginPath(); g.ellipse(43, 21, 3.2, 5, 0.1, 0, TAU); g.fill(); poly(g, [[38, 27], [41, 32], [36, 32]], INKC);
  g.strokeStyle = INKC; g.lineWidth = 1.2; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(32 + i * 4.5, 34); g.lineTo(32 + i * 4.5, 39); g.stroke(); }
});
const crow = (name, up) => defShape(name, 72, 56, (g) => {
  const D = '#17131f', M = '#2c2638', L = '#4a4260';
  poly(g, [[4, 26], [24, 26], [26, 32], [2, 36]], D, INKC);      // tail
  poly(g, up ? [[26, 28], [10, 2], [24, 8], [30, 4], [38, 12], [44, 10], [46, 26]] : [[26, 30], [12, 54], [24, 48], [32, 52], [38, 44], [46, 44], [46, 30]], M, INKC);
  g.strokeStyle = L; g.lineWidth = 1.2; for (let i = 0; i < 4; i++) { g.beginPath(); up ? (g.moveTo(30 + i * 4, 26), g.lineTo(18 + i * 7, 8 + i)) : (g.moveTo(30 + i * 4, 31), g.lineTo(18 + i * 7, 48 - i)); g.stroke(); }
  g.fillStyle = D; g.strokeStyle = INKC; g.lineWidth = 1.5; g.beginPath(); g.ellipse(36, 29, 17, 7.5, -0.05, 0, TAU); g.fill(); g.stroke(); g.beginPath(); g.arc(54, 25, 7, 0, TAU); g.fill(); g.stroke();
  poly(g, [[59, 22], [71, 27], [59, 29]], '#3a3340', INKC, 1.2);
  g.fillStyle = 'rgba(255,255,255,0.16)'; g.beginPath(); g.ellipse(34, 25, 12, 2.6, -0.05, 0, TAU); g.fill();
});
crow('ms_crow0', true); crow('ms_crow1', false);
defShape('ms_moth', 32, 28, (g) => { poly(g, [[15, 13], [3, 1], [1, 12], [10, 15]], '#fff', INKC, 1); poly(g, [[15, 13], [27, 1], [30, 12], [20, 15]], '#fff', INKC, 1); poly(g, [[14, 15], [5, 26], [12, 22]], '#ddd', INKC, 1); poly(g, [[17, 15], [26, 26], [19, 22]], '#ddd', INKC, 1); g.fillStyle = '#5a5248'; g.beginPath(); g.ellipse(15.5, 14, 2.4, 7, 0, 0, TAU); g.fill(); g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.arc(7, 8, 2, 0, TAU); g.arc(24, 8, 2, 0, TAU); g.fill(); });
defShape('ms_cres', 64, 160, (g) => {      // a wind crescent, convex to the right: a crisp leading edge, a soft body thinning to its horns
  const cx = -8, cy = 80, R = 70;
  for (let i = 0; i < 26; i++) { const k = i / 25, r = R - 2 - k * 30; g.strokeStyle = `rgba(255,255,255,${0.5 * (1 - k) * (1 - k)})`; g.lineWidth = 2.4; g.beginPath(); g.arc(cx + k * 16, cy, r, -1.05 + k * 0.5, 1.05 - k * 0.5); g.stroke(); }
  g.strokeStyle = '#fff'; g.lineCap = 'round'; for (let i = 0; i < 30; i++) { const t = i / 29, a = -1.12 + t * 2.24; g.lineWidth = 0.6 + 3.6 * Math.sin(t * Math.PI); g.beginPath(); g.arc(cx, cy, R, a, a + 0.09); g.stroke(); }
});
defShape('ms_dagger', 64, 16, (g) => { poly(g, [[26, 3], [63, 8], [26, 13]], '#e4e9ee', INKC); poly(g, [[26, 8], [63, 8], [26, 13]], '#8d98a4'); g.strokeStyle = '#fff'; g.lineWidth = 1; g.beginPath(); g.moveTo(27, 5); g.lineTo(56, 7.4); g.stroke(); poly(g, [[22, 1], [26, 1], [26, 15], [22, 15]], '#c9a756', INKC, 1.2); poly(g, [[7, 5], [22, 5], [22, 11], [7, 11]], '#4a3324', INKC, 1.2); g.fillStyle = '#c9a756'; g.strokeStyle = INKC; g.beginPath(); g.arc(5, 8, 3.4, 0, TAU); g.fill(); g.stroke(); });
defShape('ms_kunai', 64, 16, (g) => { poly(g, [[28, 8], [42, 1.5], [63, 8], [42, 14.5]], '#aab4be', INKC); poly(g, [[28, 8], [63, 8], [42, 14.5]], '#5d6873'); g.strokeStyle = '#fff'; g.lineWidth = 1; g.beginPath(); g.moveTo(42, 3); g.lineTo(60, 7.6); g.stroke(); poly(g, [[12, 5.5], [29, 5.5], [29, 10.5], [12, 10.5]], '#6a2c2c', INKC, 1.2); g.strokeStyle = 'rgba(0,0,0,0.4)'; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(15 + i * 4, 5.5); g.lineTo(13 + i * 4, 10.5); g.stroke(); } g.strokeStyle = INKC; g.lineWidth = 4.4; g.beginPath(); g.arc(7, 8, 4.4, 0, TAU); g.stroke(); g.strokeStyle = '#aab4be'; g.lineWidth = 2; g.beginPath(); g.arc(7, 8, 4.4, 0, TAU); g.stroke(); });
defShape('ms_link', 20, 12, (g) => { g.strokeStyle = INKC; g.lineWidth = 5; g.beginPath(); g.ellipse(10, 6, 7, 3.4, 0, 0, TAU); g.stroke(); g.strokeStyle = '#d8d8e2'; g.lineWidth = 2.4; g.beginPath(); g.ellipse(10, 6, 7, 3.4, 0, 0, TAU); g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = 1; g.beginPath(); g.ellipse(10, 6, 7, 3.4, 0, 3.4, 4.6); g.stroke(); });
defShape('ms_hook', 40, 40, (g) => { g.lineCap = 'round'; g.lineJoin = 'round'; for (const [c, w] of [[INKC, 7], ['#d8d8e2', 3.6]]) { g.strokeStyle = c; g.lineWidth = w; for (const s of [-1, 0, 1]) { g.beginPath(); g.moveTo(4, 20); g.quadraticCurveTo(22, 20 + s * 4, 30, 20 + s * 13); g.lineTo(s ? 22 : 37, 20 + s * 17); g.stroke(); } } });
defShape('ms_gem', 64, 32, (g) => {      // a cut prism: a long hexagonal crystal, lit facets above, deep ones below
  const P = [[62, 16], [44, 3], [16, 3], [2, 16], [16, 29], [44, 29]]; poly(g, P, 'rgb(170,170,170)');
  poly(g, [[62, 16], [44, 3], [40, 12]], 'rgb(255,255,255)'); poly(g, [[44, 3], [16, 3], [20, 12], [40, 12]], 'rgb(235,235,235)'); poly(g, [[16, 3], [2, 16], [20, 12]], 'rgb(200,200,200)');
  poly(g, [[62, 16], [40, 12], [40, 20]], 'rgb(215,215,215)'); poly(g, [[40, 12], [20, 12], [20, 20], [40, 20]], 'rgb(250,250,250)'); poly(g, [[2, 16], [20, 12], [20, 20]], 'rgb(150,150,150)');
  poly(g, [[62, 16], [44, 29], [40, 20]], 'rgb(120,120,120)'); poly(g, [[44, 29], [16, 29], [20, 20], [40, 20]], 'rgb(95,95,95)'); poly(g, [[16, 29], [2, 16], [20, 20]], 'rgb(70,70,70)');
  poly(g, P, null, INKC, 1.5);
});

// ------------------------------------------------------------------ helpers
const PI = Math.PI;
const AN = (e) => { TD = (e.dist || 0) + 26; return Math.atan2(e.vy, e.vx); };
/** the size of a shot: its own (e.size: the skill's) grown a little by the skill's weight */
const SZ = (e, T) => e.size * (0.92 + 0.13 * T.W.tier);
const HP = { hot: HOSTILE_HOT, core: HOSTILE_HOT, body: HOSTILE, deep: mul(HOSTILE, 0.6), dark: HOSTILE_DARK, life: [HOSTILE_HOT, HOSTILE_HOT, HOSTILE, mul(HOSTILE, 0.6)], rim: HOSTILE, cyan: HOSTILE_HOT, smoke: SOOT };
const PL = (o, T) => (T.hostile && KIND(o.el) === 'phys' ? HP : pal(o.el));
/** a sprite whose art points right, turned along the flight and never drawn belly-up */
function along(rd, sh, x, y, w, h, a, col, al = 1, add = 0) { const c = Math.cos(a), s = Math.sin(a), f = c < 0 ? -1 : 1; sprM(rd, sh, x, y, c * w, s * w, -s * h * f, c * h * f, col, al, add); }
/** a hot tapered streak: blunt at the head (x, y), thinning to nothing L behind it */
let TD = 1e9;
function tracer(rd, x, y, a, L, w, col, al, add = 1) { if (L > TD) L = TD; spr(rd, S.taper, x - Math.cos(a) * L * 0.5, y - Math.sin(a) * L * 0.5, L, w, a + PI, col, al, add); }
/** a flat sprite spinning in its own plane, laid over by `sq` (a thrown disc seen at an angle) */
function spun(rd, sh, x, y, w, h, rot, sq, col, al = 1, add = 0) { const c = Math.cos(rot), s = Math.sin(rot); sprM(rd, sh, x, y, c * w, s * w * sq, -s * h, c * h * sq, col, al, add); }
/** a monster's shot: a dark bed under it (call first) ... */
function bed(rd, e, r, T, a = 0.5) { if (T.hostile) spr(rd, S.glow, e.x, e.y, r * 3.2, r * 3.2, 0, HOSTILE_DARK, a, 0); }
/** ... and a thin hostile rim round it (call last): two broken arcs turning, never a hard circle */
function rim(rd, e, r, T) { if (!T.hostile) return; spr(rd, S.arc, e.x, e.y, r * 2.5, r * 2.5, e.t * 9, HOSTILE, 0.9, 1); spr(rd, S.arc, e.x, e.y, r * 2.5, r * 2.5, e.t * 9 + PI, HOSTILE, 0.5, 1); }
/** the same for a long shot: a hostile hairline along its length */
function rimL(rd, e, a, L, w, T) { if (!T.hostile) return; const c = Math.cos(a), s = Math.sin(a); spr(rd, S.streak, e.x - c * L * 0.45 - s * w, e.y - s * L * 0.45 + c * w, L * 1.1, 4, a, HOSTILE, 0.9, 1); spr(rd, S.streak, e.x - c * L * 0.45 + s * w, e.y - s * L * 0.45 - c * w, L * 1.1, 4, a, HOSTILE, 0.9, 1); }
// a 3D mesh, at most a few a frame (each is its own little render): false = draw the sprite
let mF = -1, mN = 0;
function steel(rd, kind, x, y, o) { if (G.frame !== mF) { mF = G.frame; mN = 0; } if (mN >= 6 || phone() || crowded()) return false; if (!drawSteel(rd, kind, x, y, o)) return false; mN++; return true; }
function mesh(rd, name, x, y, o) { if (G.frame !== mF) { mF = G.frame; mN = 0; } if (mN >= 6 || phone() || crowded()) return false; if (!drawMesh(rd, name, x, y, o)) return false; mN++; return true; }
// impact bits are rate-limited: a volley landing is one picture, not twelve
let bF = -1, bN = 0;
const bitOk = () => { if (G.frame !== bF) { bF = G.frame; bN = 0; } return bN++ < 4; };
/** the light bits a shot throws where it lands (the element's hit itself is drawn by hitFx) */
function bits(el, x, y, n, a, T, gy = null) {
  if (!bitOk()) return; const pl = T && T.hostile && KIND(el) === 'phys' ? HP : pal(el), k = KIND(el), back = a + PI;
  if (k === 'cold') { shards(x, y, n + 2, { col: pl.core, speed: 260, dir: back, arc: 2.4, floor: gy, size: 8, life: 0.5 }); motes(x, y, 2, { r: 10, col: pl.core, shape: 'rime', size: 11, rise: 10, life: 0.5 }); }
  else if (k === 'tox') for (let i = N(n + 2); i > 0; i--) { const q = back + rnd(-1.3, 1.3), v = rnd(100, 280); G.parts.add({ shape: 'drop', x, y, vx: Math.cos(q) * v, vy: Math.sin(q) * v - 80, g: 1000, life: rnd(0.4, 0.7), size: rnd(5, 10), asp: 1.7, orient: true, col: i % 3 ? pl.body : pl.core, add: 0.35, floor: gy, bounce: 0 }); }
  else if (k === 'dark') for (let i = N(Math.max(1, n - 1)); i > 0; i--) G.parts.add({ shape: 'wisp', x: x + rnd(-8, 8), y, vy: -rnd(40, 110), life: rnd(0.4, 0.7), size: rnd(16, 26), col: pl.body, add: 0.5, a: 0.7, fin: 0.2, curl: 40 });
  else if (k === 'holy' || k === 'arc') { motes(x, y, n, { r: 12, col: pl.core, rise: 70, life: 0.5, size: 9 }); sparks(x, y, 2, { col: pl.core, cool: pl.deep, speed: 220, dir: back, arc: 2.6, life: 0.25, g: 300 }); }
  else sparks(x, y, n, { col: k === 'phys' && pl !== HP ? [1, 0.88, 0.62] : pl.core, cool: k === 'phys' && pl !== HP ? [0.6, 0.3, 0.1] : pl.deep, speed: 300, dir: back, arc: 2.2, life: 0.26, floor: gy });
}
/** a small burst of the element where a shot with no blast of its own ends (the canonical explosion, halved) */
function pop(o, e, T, r) { if (o.exp || !bitOk()) return; explode(e.x, e.y, r, o.el, { ...T.W, n: T.W.n * 0.5, big: false, ult: false }, { air: true, quiet: true }); }
/** a shot spent at the end of its range: it thins out into a few motes */
function fizz(e, pl, n = 3) { if (!bitOk()) return; motes(e.x, e.y, n, { r: 8, col: pl.core, rise: 20, life: 0.4, size: 7, speed: 50 }); }
function drip(x, y, pl, s = 1) { G.parts.add({ shape: 'drop', x: x + rnd(-4, 4), y, vx: rnd(-10, 10), vy: rnd(10, 50), g: 800, life: rnd(0.3, 0.5), size: rnd(4, 7) * s, asp: 1.7, orient: true, col: pl.body, add: 0.35, bounce: 0 }); }
const every = (n) => G.frame % n === 0;
const WIND = { core: [0.96, 0.99, 0.97], body: [0.72, 0.9, 0.86], deep: [0.3, 0.5, 0.5] };

// ------------------------------------------------------------------ arrows: a fletched shaft, a fine ribbon, an element sheath
function arrow(o, e, T) {
  const pl = PL(o, T), k = KIND(o.el), el = k !== 'phys', H = T.hostile, hotT = el || H || T.W.tier >= 1, rb = new Ribbon(9);
  const c0 = H ? HOSTILE : el ? pl.deep : [0.85, 0.4, 0.1], c1 = H ? HOSTILE_HOT : el ? pl.body : [1, 0.8, 0.45];
  return {
    tick(e2, dt) { rb.push(dt, e2.x, e2.y); if (el && every(3)) { if (k === 'tox') drip(e2.x, e2.y, pl); else motes(e2.x, e2.y, 1, { r: 4, col: pl.core, rise: 8, life: 0.3, size: 6 }); } },
    draw(rd, e2) {
      const a = AN(e2), s = SZ(e2, T), c = Math.cos(a), sn = Math.sin(a), L = 84 * s, hx = e2.x - c * L * 0.42, hy = e2.y - sn * L * 0.42;
      rb.draw(rd, e2.x, e2.y, 5 * s, el || H ? pl.body : [0.8, 0.86, 0.92], el ? 0.6 : 0.3);
      if (hotT) { tracer(rd, e2.x, e2.y, a, L * 1.9, 10 * s, c0, 0.45); tracer(rd, e2.x, e2.y, a, L * 1.2, 4.4 * s, c1, 0.7); }
      seg(rd, S.soft, hx - c * L * 0.5, hy - sn * L * 0.5 + 1.5, hx + c * L * 0.4, hy + sn * L * 0.4 + 1.5, 5 * s, INK, 0.4, 0);      // a hairline under it on bright walls
      along(rd, S.arrowF, hx, hy, L, L / 6, a, H ? HOSTILE_HOT : WHITE, 1, 0);
      if (el) { spr(rd, S.streak, hx, hy, L * 1.1, 9 * s, a, pl.body, 0.5 + 0.15 * Math.sin(e2.t * 30), 1); hot(rd, e2.x + c * 3, e2.y + sn * 3, 9 * s, pl.body, 0.9, pl.hot); light(e2.x, e2.y, 110 * s, pl.body, 0.45); }
      rimL(rd, e2, a, L, 5 * s, T);
    },
    hit(e2) { const a = AN(e2); if (el) bits(o.el, e2.x, e2.y, 3, a, T); else if (bitOk()) shards(e2.x, e2.y, 2, { col: [0.5, 0.38, 0.24], speed: 200, dir: a + PI, arc: 1.8, size: 7, life: 0.4, add: 0 }); },
    end(e2, t, p) { if (!t && p) { dust(e2.x, p.y, 2, 0, { speed: 70, size: 16, a: 0.3 }); } },
  };
}
// ------------------------------------------------------------------ bullets: a thin hot tracer, brightest at the slug
function bullet(o, e, T) {
  const pl = PL(o, T), el = KIND(o.el) !== 'phys' || T.hostile, C = el ? [pl.hot, pl.core, pl.body, pl.deep] : [[1, 0.98, 0.9], [1, 0.88, 0.54], [1, 0.62, 0.18], [0.66, 0.25, 0.05]];
  return {
    draw(rd, e2) {
      const a = AN(e2), s = SZ(e2, T), c = Math.cos(a), sn = Math.sin(a), L = 150 * s;
      seg(rd, S.soft, e2.x - c * Math.min(L, TD) * 0.6, e2.y - sn * L * 0.6 + 2, e2.x, e2.y + 2, 4 * s, INK, 0.3, 0);
      tracer(rd, e2.x, e2.y, a, L, 12 * s, C[3], 0.7); tracer(rd, e2.x, e2.y, a, L * 0.72, 6.4 * s, C[2], 0.95); tracer(rd, e2.x, e2.y, a, L * 0.42, 3.2 * s, C[1], 1);
      glow(rd, e2.x, e2.y, 9 * s, C[2], 0.55); glow(rd, e2.x + c * 2, e2.y + sn * 2, 3.4 * s, C[0], 1);
      if (T.W.tier >= 2) spr(rd, S.shock, e2.x - c * 10 * s, e2.y - sn * 10 * s, 12 * s, 34 * s, a, C[1], 0.5, 1);      // a heavy round drags a little pressure cone
    },
    hit(e2) { if (bitOk()) sparks(e2.x, e2.y, 3, { col: C[1], cool: C[3], speed: 340, dir: AN(e2) + PI, arc: 1.6, life: 0.2, size: 14 }); },
  };
}
// ------------------------------------------------------------------ spears, javelins, bones, lances: a shaft with a wake
function spear(o, e, T) {
  const pl = PL(o, T), k = KIND(o.el), H = T.hostile, rb = new Ribbon(11), seed = (Math.random() * 1e5) | 0;
  const bone = k === 'tox' || (k === 'phys' && ((T.root && /necro|witch|death/.test(T.root.cls || '')) || /Bone/.test(o.name || ''))), spiral = /Spiral/.test(o.name || '');
  const sh = k === 'cold' ? S.spearI : bone ? S.spearB : S.lance, tint = k === 'cold' ? pl.core : k === 'tox' ? [0.78, 0.95, 0.6] : k === 'holy' ? [1, 0.92, 0.62] : k === 'light' ? [0.82, 0.9, 1] : H ? HOSTILE_HOT : WHITE;
  const wk = k === 'phys' && !H ? (bone ? [0.86, 0.82, 0.7] : STEEL) : pl.body, wd = k === 'phys' && !H ? (bone ? [0.4, 0.36, 0.28] : STEEL_BODY) : pl.deep;
  return {
    tick(e2, dt) { rb.push(dt, e2.x, e2.y); if (!every(3)) return; if (k === 'cold') motes(e2.x, e2.y, 1, { r: 6, col: pl.core, shape: 'rime', size: 11, rise: 0, life: 0.4 }); else if (k === 'tox') drip(e2.x, e2.y, pl); else if (k !== 'phys') motes(e2.x, e2.y, 1, { r: 6, col: pl.core, rise: 12, life: 0.35, size: 7 }); },
    draw(rd, e2) {
      const a = AN(e2), s = SZ(e2, T), c = Math.cos(a), sn = Math.sin(a), L = 124 * s, w = L * (sh === S.lance ? 0.125 : 0.19), hx = e2.x - c * L * 0.4, hy = e2.y - sn * L * 0.4;
      rb.draw(rd, e2.x, e2.y, 22 * s, wd, 0.5); rb.draw(rd, e2.x, e2.y, 7 * s, wk, 0.55);
      for (const sd of [-1, 1]) { const q = a + PI + sd * (0.1 + 0.03 * Math.sin(e2.t * 22 + sd)); spr(rd, S.taper, e2.x + Math.cos(q) * L * 0.6 - sn * sd * 5 * s, e2.y + Math.sin(q) * L * 0.6 + c * sd * 5 * s, L * 1.2, 8 * s, q, wk, 0.42, 1); }      // the wake peeling off the point
      if (k !== 'phys' || H) { glow(rd, e2.x, e2.y, 22 * s, pl.deep, 0.6); tracer(rd, e2.x + c * 8 * s, e2.y + sn * 8 * s, a, L * 2, 16 * s, pl.body, 0.42); }
      seg(rd, S.soft, hx - c * L * 0.5, hy - sn * L * 0.5 + 2, hx + c * L * 0.45, hy + sn * L * 0.45 + 2, 8 * s, INK, 0.4, 0);
      along(rd, sh, hx, hy, L, w, a, tint, 1, k === 'cold' ? 0.2 : 0);
      if (spiral) for (let i = 0; i < 5; i++) { const u = i / 4, ph = e2.t * 26 - i * 1.3, d = L * (0.1 - u * 0.95), off = Math.sin(ph) * 11 * s; spr(rd, S.streak, e2.x + c * d - sn * off, e2.y + sn * d + c * off, 44 * s, 5 * s, a + Math.cos(ph) * 0.5, STEEL, 0.6 * (1 - u * 0.6) * (0.4 + 0.6 * Math.abs(Math.cos(ph))), 1); }
      if (k === 'light') { const R = seeded(seed + Math.floor(e2.t / 0.04) * 31); for (let i = 0; i < 2; i++) { const d0 = L * (0.1 - R() * 0.7), d1 = d0 - L * (0.2 + R() * 0.25), p = jag(e2.x + c * d0, e2.y + sn * d0, e2.x + c * d1 - sn * (R() - 0.5) * 30 * s, e2.y + sn * d1 + c * (R() - 0.5) * 30 * s, 0.4, R, 9); path(rd, p, 7, 3, pl.deep, 0.5, 1, S.soft); path(rd, p, 2.4, 1, pl.body, 1, 1); path(rd, p, 1, 0.5, WHITE, 1, 1); } }
      if (k === 'holy') flare(rd, e2.x + c * 4, e2.y + sn * 4, 20 * s, pl.core, 0.7, a, 0.5);
      if (k !== 'phys') { hot(rd, e2.x + c * 4, e2.y + sn * 4, 9 * s, pl.body, 0.85, pl.hot); light(e2.x, e2.y, 150 * s, pl.body, 0.55); }
      rimL(rd, e2, a, L, 8 * s, T);
    },
    hit(e2) { const a = AN(e2); if (bone && k === 'phys') { if (bitOk()) shards(e2.x, e2.y, 4, { col: [0.86, 0.82, 0.7], speed: 240, dir: a + PI, arc: 2, size: 7, life: 0.45, add: 0 }); } else bits(o.el, e2.x, e2.y, 4, a, T); },
    end(e2, t) { if (!t) fizz(e2, k === 'phys' ? { core: wk } : pl); },
  };
}
// ------------------------------------------------------------------ the fireball: a lumpy burning head licking back, a small white heart
function fireball(o, e, T) {
  const F = PL(o, T), H = T.hostile, rb = new Ribbon(10), seed = rnd(100), lf = F.life || [F.hot, F.core, F.body, F.deep];
  return {
    tick(e2, dt) {
      rb.push(dt, e2.x, e2.y); const s = SZ(e2, T), r = 15 * s;
      if (every(2)) puffs(e2.x - e2.vx * 0.02, e2.y - e2.vy * 0.02, 1, { r: r * 0.3, size: r * 1.1, grow: 0.5, speed: 30, life: 0.3, ramp: lf.slice(1), a: 0.45, g: -90 });
      if (every(5)) embers(e2.x, e2.y, 1, { r: r * 0.5, rise: 110, life: 0.6, ramp: lf.slice(1) });
      if (every(7) && !crowded()) smoke(e2.x - e2.vx * 0.05, e2.y - e2.vy * 0.05 - r * 0.4, 1, { r: 4, size: r * 1.1, life: 0.7, a: 0.3, rise: 50 });
    },
    draw(rd, e2) {
      const a = AN(e2), s = SZ(e2, T), r = 15 * s, c = Math.cos(a), sn = Math.sin(a), t = e2.t;
      under(rd, e2.x - c * r * 0.5, e2.y - sn * r * 0.5, r * 2.1, r * 1.7, 0.4, H ? HOSTILE_DARK : F.dark);
      rb.draw(rd, e2.x, e2.y, r * 1.7, F.deep, 0.55); rb.draw(rd, e2.x, e2.y, r * 0.7, F.body, 0.6);
      glow(rd, e2.x, e2.y, r * 2.4, F.deep, 0.55);
      shade(rd, FK.fire, e2.x - c * r * 2.3, e2.y - sn * r * 2.3, r * 3.1, r * 6.4, a - PI / 2, F.body, 0.95, 0.8, 0, seed + t * 0.6);      // one long living flame streaming back off it (fxshader.js)
      for (let i = 4; i >= 0; i--) {      // tongues streaming back: pointed tips, round bellies, each on its own beat
        const ph = seed + i * 1.7, d = r * (0.35 + i * 0.4), wob = (noise1(t * 7, ph) - 0.5) * r * 0.9, len = r * (1.7 + 1.1 * noise1(t * 9, ph * 2)) * (1 - i * 0.07), x = e2.x - c * d - sn * wob, y = e2.y - sn * d + c * wob - i * 2;
        spr(rd, S['tongue' + (i % 3)], x - c * len * 0.3, y - sn * len * 0.3, len * 0.56, len, a - PI / 2 + wob * 0.012, ramp(lf, 0.3 + i * 0.17), 0.85 - i * 0.1, 1);
      }
      for (let i = 0; i < 4; i++) { const q = t * (5 + i) + i * 1.6 + seed, ox = Math.cos(q) * r * 0.32 - c * r * 0.2, oy = Math.sin(q) * r * 0.32 - sn * r * 0.2; spr(rd, S['puff' + i], e2.x + ox, e2.y + oy, r * 1.55, r * 1.55, q, i < 2 ? F.deep : F.body, 0.5, 1); }      // the churning body
      shade(rd, FK.blast, e2.x, e2.y, r * 3.3, r * 3.3, a, F.body, 1, 0.8, 0.2 + 0.05 * Math.sin(t * 9), seed + t * 1.3);      // the head: a ball of fire turning over on itself
      glow(rd, e2.x + c * r * 0.15, e2.y + sn * r * 0.15, r * 0.8, F.core, 0.85);
      glow(rd, e2.x + c * r * 0.34, e2.y + sn * r * 0.34, r * 0.28, F.hot, 0.95);      // the only white-hot: a small heart at the front
      rim(rd, e2, r, T); light(e2.x, e2.y, 240 * s, F.body, 0.8);
    },
    hit(e2) { pop(o, e2, T, 30 * SZ(e2, T)); },
    end(e2, t, p) { if (!t) pop(o, e2, T, 26 * SZ(e2, T)); },
  };
}
// ------------------------------------------------------------------ ice shards: a faceted crystal (3D), a cyan ribbon, rime
function shard(o, e, T) {
  const pl = PL(o, T), rb = new Ribbon(11);
  return {
    tick(e2, dt) { rb.push(dt, e2.x, e2.y); if (every(3)) motes(e2.x, e2.y, 1, { r: 6, col: pl.core, shape: 'rime', size: 11, rise: -10, life: 0.45 }); if (every(6)) shards(e2.x, e2.y, 1, { col: pl.core, speed: 60, size: 5, life: 0.35 }); },
    draw(rd, e2) {
      const a = AN(e2), s = SZ(e2, T), c = Math.cos(a), sn = Math.sin(a);
      bed(rd, e2, 14 * s, T); rb.draw(rd, e2.x, e2.y, 18 * s, pl.deep, 0.55); rb.draw(rd, e2.x, e2.y, 5 * s, pl.body, 0.8);
      tracer(rd, e2.x, e2.y, a, 120 * s, 12 * s, pl.body, 0.35);
      under(rd, e2.x, e2.y, 20 * s, 14 * s, 0.3, pl.dark); glow(rd, e2.x, e2.y, 26 * s, pl.deep, 0.5);
      if (!mesh(rd, 'shard', e2.x - c * 8 * s, e2.y - sn * 8 * s, { scale: 21 * s, ang: a, rot: [0, 0, e2.t * 7], tint: [0.9, 1.05, 1.2], glow: mul(pl.body, 0.5) })) spr(rd, S.crystal, e2.x - c * 12 * s, e2.y - sn * 12 * s, 22 * s, 58 * s, a + PI / 2, pl.core, 1, 0.2);
      const tw = Math.max(0, Math.sin(e2.t * 23)); flare(rd, e2.x + c * 16 * s, e2.y + sn * 16 * s, 16 * s * (0.6 + tw * 0.6), pl.hot, 0.5 + 0.4 * tw, 0.6, 0.7);
      rim(rd, e2, 16 * s, T); light(e2.x, e2.y, 150 * s, pl.body, 0.55);
    },
    hit(e2) { bits(o.el, e2.x, e2.y, 5, AN(e2), T); },
    end(e2, t) { if (!t) bits(o.el, e2.x, e2.y, 3, AN(e2), T); },
  };
}
// ------------------------------------------------------------------ orbs: an inner swirl, a broken skin, motes in orbit
function orb(o, e, T) {
  const pl = PL(o, T), k = KIND(o.el), dark = k === 'dark', H = T.hostile, rb = new Ribbon(10), seed = (Math.random() * 1e5) | 0, c2 = dark ? PAL.shadow.rim : pl.cyan || pl.core;
  return {
    tick(e2, dt) {
      rb.push(dt, e2.x, e2.y); if (!every(4)) return; const s = SZ(e2, T);
      if (k === 'cold') motes(e2.x, e2.y, 1, { r: 10 * s, col: pl.core, shape: 'rime', size: 12, rise: -20, life: 0.5 });
      else if (dark) G.parts.add({ shape: 'wisp', x: e2.x + rnd(-6, 6), y: e2.y, vy: -rnd(20, 60), life: 0.5, size: rnd(14, 22) * s, col: pl.body, add: 0.4, a: 0.6, fin: 0.2, curl: 30 });
      else if (k === 'light') sparks(e2.x, e2.y, 1, { col: pl.core, cool: pl.deep, speed: 160, life: 0.25, g: 900 });
      else if (k === 'tox') drip(e2.x, e2.y + 8 * s, pl);
      else if (k === 'arc' && every(8)) G.parts.add({ shape: 'rune' + ((Math.random() * 8) | 0), x: e2.x, y: e2.y, vy: -30, life: 0.5, size: 13 * s, col: pl.core, fin: 0.2, a: 0.8 });
      else motes(e2.x, e2.y, 1, { r: 8 * s, col: pl.core, rise: 10, life: 0.35, size: 6 });
    },
    draw(rd, e2) {
      const s = SZ(e2, T), r = 15 * s, t = e2.t, x = e2.x, y = e2.y, pu = 1 + 0.08 * Math.sin(t * 26);
      bed(rd, e2, r, T); rb.draw(rd, x, y, r * 1.5, dark ? INK : pl.deep, dark ? 0.7 : 0.55, dark ? 0 : 1); rb.draw(rd, x, y, r * 0.5, dark ? pl.body : pl.body, 0.7);
      under(rd, x, y, r * 1.6, r * 1.6, dark ? 0.95 : 0.4, dark ? INK : pl.dark);
      glow(rd, x, y, r * 2.5 * pu, pl.deep, dark ? 0.45 : 0.6);
      if (dark) glow(rd, x, y, r * 1.05, INK, 1, 0); else glow(rd, x, y, r * 1.25, pl.body, 0.5);
      for (let i = 0; i < 3; i++) spr(rd, S.arc, x, y, r * (2.3 - i * 0.55), r * (2.3 - i * 0.55), (i % 2 ? -1 : 1) * t * (9 + i * 4) + i * 2, i === 0 ? (dark ? c2 : pl.body) : i === 1 ? pl.core : c2, i === 0 ? 0.9 : 0.75, 1);      // the swirl winding into the heart
      if (k === 'light') { const R = seeded(seed + Math.floor(t / 0.04) * 31); for (let i = 0; i < 3; i++) { const q = R() * TAU, d = r * (1.2 + R() * 0.9), p = jag(x, y, x + Math.cos(q) * d, y + Math.sin(q) * d, 0.4, R, 7); path(rd, p, 6, 2, pl.deep, 0.5, 1, S.soft); path(rd, p, 2.2, 0.8, pl.body, 1, 1); path(rd, p, 0.9, 0.4, WHITE, 1, 1); } }
      if (k === 'cold' || k === 'arc' || k === 'holy' || k === 'dark') shade(rd, FK.orb, x, y, r * 3.4 * pu, r * 3.4 * pu, 0, dark ? pl.body : pl.body, 0.95, dark ? 0.6 : 1, 0, seed * 0.001, c2);      // a swirling heart in a bright skin (fxshader.js)
      else if (k === 'cold') spr(rd, S.rime, x, y, r * 1.9, r * 1.9, t * 2.4, pl.hot, 0.8, 0.7);
      for (let i = 0; i < 3; i++) { const q = t * 7 + i * TAU / 3, z = Math.sin(q); glow(rd, x + Math.cos(q) * r * 1.5, y + z * r * 0.5 * (i - 1 || 0.6), 3.4 * s, c2, z > 0 ? 1 : 0.45); }      // motes on tilted orbits, dimmer behind
      glow(rd, x, y, r * 0.5, dark ? pl.body : pl.core, dark ? 0.7 : 0.9); glow(rd, x, y, r * 0.2, WHITE, dark ? 0.5 : 1);
      rim(rd, e2, r, T); light(x, y, 200 * s, H ? HOSTILE : pl.body, 0.7);
    },
    hit(e2) { pop(o, e2, T, 30 * SZ(e2, T)); },
    end(e2, t) { if (!t) fizz(e2, pl, 4); },
  };
}
// ------------------------------------------------------------------ sparks: a short live bolt, re-jagged on holds
function spark(o, e, T) {
  const pl = PL(o, T), seed = (Math.random() * 1e5) | 0;
  return {
    tick(e2) { if (every(3)) sparks(e2.x, e2.y, 1, { col: pl.core, cool: pl.deep, speed: 170, life: 0.28, g: 1000 }); },
    draw(rd, e2) {
      const a = AN(e2), s = SZ(e2, T), c = Math.cos(a), sn = Math.sin(a), L = Math.min(96, 20 + e2.dist) * s, R = seeded(seed + Math.floor(e2.t / 0.04) * 31), tx = e2.x - c * L, ty = e2.y - sn * L;
      bed(rd, e2, 12 * s, T);
      const p = jag(tx, ty, e2.x, e2.y, 0.34, R, 8);
      path(rd, p, 3, 6, INK, 0.35, 0, S.soft); path(rd, p, 6, 16 * s, pl.deep, 0.55, 1, S.soft); path(rd, p, 1.6, 4.4 * s, pl.body, 1, 1); path(rd, p, 0.7, 1.8 * s, WHITE, 1, 1);
      for (let i = 0; i < 2; i++) { const u = 0.3 + R() * 0.5, j = (Math.floor(u * (p.length / 2 - 1))) * 2, q = a + PI + (R() < 0.5 ? -1 : 1) * (0.6 + R() * 0.7), d = (16 + R() * 22) * s, f = jag(p[j], p[j + 1], p[j] + Math.cos(q) * d, p[j + 1] + Math.sin(q) * d, 0.4, R, 6); path(rd, f, 2.2, 0.8, pl.body, 0.85, 1); }
      hot(rd, e2.x, e2.y, 12 * s, pl.body, 1); flare(rd, e2.x, e2.y, 15 * s, pl.core, 0.7, R() * 3, 0.7);
      rim(rd, e2, 11 * s, T); light(e2.x, e2.y, 170 * s, pl.body, 0.6 + 0.3 * R());
    },
    hit(e2) { bits(o.el, e2.x, e2.y, 4, AN(e2), T); },
    end(e2, t) { if (!t && bitOk()) sparks(e2.x, e2.y, 3, { col: pl.core, cool: pl.deep, speed: 200, life: 0.25 }); },
  };
}
// ------------------------------------------------------------------ the holy bolt: a lance of gold light, a small cross at its head
function bolt(o, e, T) {
  const pl = PL(o, T), rb = new Ribbon(9);
  return {
    tick(e2, dt) { rb.push(dt, e2.x, e2.y); if (every(3)) motes(e2.x, e2.y, 1, { r: 6, col: pl.core, rise: 40, life: 0.45, size: 8 }); },
    draw(rd, e2) {
      const a = AN(e2), s = SZ(e2, T), c = Math.cos(a), sn = Math.sin(a), L = Math.min(150, 40 + e2.dist) * s;
      bed(rd, e2, 12 * s, T); seg(rd, S.soft, e2.x - c * L * 0.7, e2.y - sn * L * 0.7 + 2, e2.x, e2.y + 2, 9 * s, pl.dark, 0.4, 0);
      rb.draw(rd, e2.x, e2.y, 12 * s, pl.deep, 0.45);
      tracer(rd, e2.x + c * 10 * s, e2.y + sn * 10 * s, a, L * 1.25, 22 * s, pl.deep, 0.55); tracer(rd, e2.x + c * 8 * s, e2.y + sn * 8 * s, a, L, 10 * s, pl.body, 0.95); tracer(rd, e2.x + c * 6 * s, e2.y + sn * 6 * s, a, L * 0.7, 3.6 * s, pl.hot, 1);
      spr(rd, S.streak, e2.x, e2.y, 46 * s, 5 * s, a + PI / 2, pl.core, 0.9, 1); spr(rd, S.streak, e2.x - c * 9 * s, e2.y - sn * 9 * s, 26 * s, 3.4 * s, a + PI / 2, pl.body, 0.7, 1);      // the cross-guard of light
      glow(rd, e2.x, e2.y, 13 * s, pl.body, 0.7); glow(rd, e2.x + c * 3, e2.y + sn * 3, 4.4 * s, pl.hot, 1);
      rim(rd, e2, 11 * s, T); light(e2.x, e2.y, 170 * s, pl.body, 0.6);
    },
    hit(e2) { bits(o.el, e2.x, e2.y, 4, AN(e2), T); },
    end(e2, t) { if (!t) fizz(e2, pl, 4); },
  };
}
// ------------------------------------------------------------------ goo: a blob that wobbles, stretches, drips and splats
function blob(o, e, T) {
  const pl = PL(o, T), seed = rnd(10);
  const splat = (e2, gy) => { if (o.exp) return; const s = SZ(e2, T); bits(o.el, e2.x, e2.y, 6, AN(e2), T, gy); const gp = gy != null ? { y: gy } : groundAt(e2.x, e2.y, 90); if (gp) mark('splat', e2.x, gp.y, 70 * s, { el: o.el, dur: 3 }); if (bitOk()) puffs(e2.x, e2.y, 2, { size: 26 * s, grow: 1.6, speed: 40, life: 0.6, ramp: [mul(pl.body, 0.55), mul(pl.deep, 0.8), mul(pl.deep, 0.4)], a: 0.45, add: 0.25, g: -14, fin: 0.2 }); };
  return {
    tick(e2) { if (every(4)) drip(e2.x, e2.y + 6, pl, SZ(e2, T)); if (every(11)) G.parts.add({ shape: 'bubble', x: e2.x, y: e2.y, vy: -20, life: 0.4, size: 5, size2: 12, col: pl.core, a: 0.8 }); },
    draw(rd, e2) {
      const a = AN(e2), s = SZ(e2, T), c = Math.cos(a), sn = Math.sin(a), wb = Math.sin(e2.t * 19 + seed), st = 1 + clamp(Math.hypot(e2.vx, e2.vy) / 2600, 0, 0.3), w = 30 * s * (1 - 0.12 * wb) / st, h = 46 * s * (1 + 0.12 * wb) * st;
      bed(rd, e2, 14 * s, T); under(rd, e2.x, e2.y, 22 * s, 18 * s, 0.4, pl.dark); glow(rd, e2.x, e2.y, 26 * s, pl.deep, 0.5);
      for (let i = 1; i <= 2; i++) { const d = (20 + i * 15) * s, wv = Math.sin(e2.t * 13 + i * 2 + seed) * 5 * s; spr(rd, S.drop, e2.x - c * d - sn * wv, e2.y - sn * d + c * wv, (13 - i * 3) * s, (22 - i * 5) * s, a - PI / 2, pl.body, 0.95, 0.2); }      // drops it sheds, strung out behind
      spr(rd, S.drop, e2.x - c * h * 0.18, e2.y - sn * h * 0.18, w + 4, h + 4, a - PI / 2, mul(pl.deep, 0.45), 1, 0);
      spr(rd, S.drop, e2.x - c * h * 0.18, e2.y - sn * h * 0.18, w, h, a - PI / 2, pl.body, 1, 0.22);
      glow(rd, e2.x + c * 3 * s - sn * -5 * s, e2.y + sn * 3 * s - 5 * s, 4 * s, pl.hot, 0.8);      // the wet glint
      rim(rd, e2, 15 * s, T); light(e2.x, e2.y, 130 * s, pl.body, 0.45);
    },
    hit(e2) { splat(e2, null); },
    end(e2, t, p) { if (!t) splat(e2, p ? p.y : null); },
  };
}
// ------------------------------------------------------------------ rockets: a finned body on a hot flame, a rolling smoke trail
function rocket(o, e, T) {
  const F = PAL.fire, seed = rnd(10);
  return {
    tick(e2) {
      const s = SZ(e2, T), a = AN(e2), bx = e2.x - Math.cos(a) * 40 * s, by = e2.y - Math.sin(a) * 40 * s;
      if (every(2)) smoke(bx, by, 1, { r: 3, size: 20 * s, grow: 2.4, life: 0.9, a: 0.5, rise: 26, col: [0.3, 0.28, 0.27], speed: 14, front: true });
      if (every(3)) puffs(bx, by, 1, { size: 16 * s, grow: 0.5, speed: 30, life: 0.2, ramp: F.life.slice(1), a: 0.5 });
      if (every(4)) sparks(bx, by, 1, { col: F.core, cool: F.deep, speed: 150, dir: a + PI, arc: 0.9, life: 0.3, g: 500, size: 10 });
    },
    draw(rd, e2) {
      const a = AN(e2), s = SZ(e2, T), c = Math.cos(a), sn = Math.sin(a), L = 40 * s, fl = 0.75 + 0.5 * noise1(e2.t * 22, seed), nx = e2.x - c * L * 0.9, ny = e2.y - sn * L * 0.9;
      bed(rd, e2, 16 * s, T);
      glow(rd, nx, ny, 26 * s * fl, F.deep, 0.7);
      spr(rd, S.tongue0, nx - c * 20 * s * fl, ny - sn * 20 * s * fl, 17 * s, 54 * s * fl, a - PI / 2, F.body, 0.9, 1); spr(rd, S.tongue1, nx - c * 11 * s * fl, ny - sn * 11 * s * fl, 10 * s, 32 * s * fl, a - PI / 2, F.core, 1, 1);
      glow(rd, nx, ny, 6 * s, F.hot, 1);
      seg(rd, S.soft, e2.x - c * L, e2.y - sn * L + 3, e2.x, e2.y + 3, 12 * s, INK, 0.4, 0);
      along(rd, S.rocketM, e2.x - c * L * 0.45, e2.y - sn * L * 0.45, L, L * 0.375, a, T.hostile ? HOSTILE_HOT : WHITE, 1, 0);
      rimL(rd, e2, a, L, 9 * s, T); light(nx, ny, 200 * s, F.body, 0.8);
    },
    hit(e2) { pop(o, e2, T, 34 * SZ(e2, T)); },
    end(e2, t) { if (!t) pop(o, e2, T, 30 * SZ(e2, T)); },
  };
}
// ------------------------------------------------------------------ bombs: a tumbling iron shell, a spitting fuse
function bomb(o, e, T) {
  const F = PAL.fire, dir = e.vx < 0 ? -1 : 1;
  return {
    tick(e2) { const s = SZ(e2, T), q = e2.t * 9 * dir - PI / 2, fx = e2.x + Math.cos(q) * 21 * s, fy = e2.y + Math.sin(q) * 21 * s; if (every(2)) sparks(fx, fy, 1, { col: F.core, cool: F.deep, speed: 130, life: 0.25, g: 600, size: 9 }); if (every(5)) smoke(fx, fy, 1, { r: 2, size: 9 * s, grow: 2, life: 0.5, a: 0.3, rise: 30, col: [0.4, 0.38, 0.36] }); },
    draw(rd, e2) {
      const s = SZ(e2, T), rot = e2.t * 9 * dir, q = rot - PI / 2, fx = e2.x + Math.cos(q) * 21 * s, fy = e2.y + Math.sin(q) * 21 * s, fl = 0.6 + 0.4 * Math.sin(e2.t * 47);
      bed(rd, e2, 15 * s, T); under(rd, e2.x, e2.y + 2, 20 * s, 20 * s, 0.35);
      glow(rd, e2.x, e2.y, 30 * s, F.deep, 0.4);
      spr(rd, S.bomb, e2.x, e2.y, 38 * s, 44 * s, rot, T.hostile ? [1, 0.75, 0.65] : WHITE, 1, 0);
      spr(rd, S.arc, e2.x, e2.y, 48 * s, 48 * s, rot * 0.7, F.body, 0.4, 1);
      hot(rd, fx, fy, 8 * s * (0.7 + fl * 0.5), F.body, 1, F.hot); flare(rd, fx, fy, 10 * s * fl, F.core, 0.8, e2.t * 9, 0.8);
      if (/Sticky/.test(o.name || '')) glow(rd, e2.x, e2.y, 7 * s, [1, 0.15, 0.1], Math.sin(e2.t * 20) > 0 ? 0.9 : 0.2);
      rim(rd, e2, 15 * s, T); light(fx, fy, 110 * s, F.body, 0.5);
    },
    hit(e2) { pop(o, e2, T, 34 * SZ(e2, T)); },
  };
}
// ------------------------------------------------------------------ the prism: a cut crystal splitting its light into three fringes
const RGB = [[1, 0.16, 0.28], [0.22, 1, 0.44], [0.24, 0.44, 1]];
function prism(o, e, T) {
  const pl = PL(o, T), rb = new Ribbon(12);
  return {
    tick(e2, dt) { rb.push(dt, e2.x, e2.y); if (every(4)) motes(e2.x, e2.y, 1, { r: 8, col: RGB[(G.frame / 4 | 0) % 3], rise: 10, life: 0.4, size: 7 }); },
    draw(rd, e2) {
      const a = AN(e2), s = SZ(e2, T), c = Math.cos(a), sn = Math.sin(a), t = e2.t, L = 56 * s, fc = 0.6 + 0.4 * Math.abs(Math.sin(t * 9));
      bed(rd, e2, 14 * s, T); under(rd, e2.x, e2.y, 24 * s, 18 * s, 0.4, pl.dark);
      for (let i = 0; i < 3; i++) { const off = (i - 1) * 7 * s; rb.draw(rd, e2.x - sn * off, e2.y + c * off, 10 * s, RGB[i], 0.6); }      // the fringes fan apart behind it; white only where they overlap
      glow(rd, e2.x, e2.y, 28 * s, pl.deep, 0.55);
      along(rd, S.ms_gem, e2.x - c * 6 * s, e2.y - sn * 6 * s, L, L * 0.5 * fc, a, mix(pl.core, WHITE, 0.5), 1, 0.25);
      spr(rd, S.streak, e2.x - c * 6 * s, e2.y - sn * 6 * s, L * 1.2, 4 * s, a + 0.5, RGB[0], 0.6, 1); spr(rd, S.streak, e2.x - c * 6 * s, e2.y - sn * 6 * s, L * 1.2, 4 * s, a - 0.5, RGB[2], 0.6, 1);
      flare(rd, e2.x + c * 16 * s, e2.y + sn * 16 * s, 22 * s * fc, WHITE, 0.9 * fc, t * 2, 0.7);
      rim(rd, e2, 15 * s, T); light(e2.x, e2.y, 180 * s, pl.body, 0.6);
    },
    hit(e2) { if (!bitOk()) return; for (let i = 0; i < 3; i++) shards(e2.x, e2.y, 2, { col: RGB[i], speed: 260, size: 8, life: 0.45, add: 0.8 }); },
    end(e2, t) { if (!t) fizz(e2, pl, 4); },
  };
}
// ------------------------------------------------------------------ ghost skulls and spirits: a pale head on a wavering wisp
function skull(o, e, T) {
  const pl = PL(o, T), dark = KIND(o.el) === 'dark', acc = dark ? PAL.shadow.rim : pl.core, rb = new Ribbon(14, 1 / 50), seed = rnd(10);
  return {
    tick(e2, dt) { rb.push(dt, e2.x, e2.y); if (every(5)) G.parts.add({ shape: 'wisp', x: e2.x + rnd(-8, 8), y: e2.y + rnd(-6, 6), vx: -e2.vx * 0.1, vy: -rnd(20, 60), life: 0.55, size: rnd(16, 26) * SZ(e2, T), col: pl.body, add: 0.45, a: 0.6, fin: 0.2, curl: 30 }); },
    draw(rd, e2) {
      const a = AN(e2), s = SZ(e2, T), c = Math.cos(a), sn = Math.sin(a), t = e2.t, bob = Math.sin(t * 11 + seed) * 2.4 * s, x = e2.x, y = e2.y + bob, f = c < 0 ? -1 : 1;
      bed(rd, e2, 16 * s, T);
      rb.draw(rd, x, y, 32 * s, INK, 0.55, 0, S.ribbon, 7 * s, t); rb.draw(rd, x, y, 26 * s, pl.deep, 0.6, 1, S.ribbon, 7 * s, t); rb.draw(rd, x, y, 9 * s, pl.body, 0.7, 1, S.ribbon, 9 * s, t + 1);
      under(rd, x, y, 24 * s, 22 * s, 0.6, INK); glow(rd, x, y, 30 * s, pl.deep, 0.6);
      along(rd, S.ms_skull, x, y, 46 * s, 39 * s, a * 0.35 + (f < 0 ? PI : 0), dark ? [0.86, 0.82, 0.95] : mix(pl.hot, WHITE, 0.5), 1, 0);
      const ex = x + f * 5 * s, ey = y - 3 * s; glow(rd, ex, ey, 5 * s, acc, 0.95); glow(rd, ex + f * 11 * s, ey + 1 * s, 3.6 * s, acc, 0.9);      // the one bright accent: its eyes
      rim(rd, e2, 18 * s, T); light(x, y, 150 * s, acc, 0.45);
    },
    hit(e2) { bits(o.el, e2.x, e2.y, 4, AN(e2), T); },
    end(e2, t) { if (!t) bits(o.el, e2.x, e2.y, 3, AN(e2), T); },
  };
}
function spirit(o, e, T) {
  const pl = PL(o, T), rb = new Ribbon(14, 1 / 50), seed = rnd(10);
  return {
    tick(e2, dt) { rb.push(dt, e2.x, e2.y); if (every(4)) motes(e2.x, e2.y, 1, { r: 8, col: pl.core, rise: 30, life: 0.5, size: 8, curl: 30 }); },
    draw(rd, e2) {
      const a = AN(e2), s = SZ(e2, T), c = Math.cos(a), sn = Math.sin(a), t = e2.t, x = e2.x, y = e2.y + Math.sin(t * 10 + seed) * 3 * s;
      bed(rd, e2, 14 * s, T); under(rd, x, y, 20 * s, 18 * s, 0.35, pl.dark);
      rb.draw(rd, x, y, 30 * s, pl.deep, 0.6, 1, S.ribbon, 9 * s, t); rb.draw(rd, x, y, 13 * s, pl.body, 0.8, 1, S.ribbon, 9 * s, t); rb.draw(rd, x, y, 4 * s, pl.hot, 0.8, 1, S.ribbon, 9 * s, t);
      spr(rd, S.wisp, x - c * 20 * s, y - sn * 20 * s, 30 * s, 50 * s, a - PI / 2, pl.body, 0.6, 1);
      glow(rd, x, y, 30 * s, pl.deep, 0.55); glow(rd, x, y, 15 * s, pl.body, 0.9); glow(rd, x + c * 2, y + sn * 2, 8 * s, pl.hot, 0.95);
      for (const sd of [-1, 1]) spr(rd, S.glow, x + c * 5 * s - sn * sd * 4.4 * s, y + sn * 5 * s + c * sd * 4.4 * s, 4.4 * s, 6.4 * s, a, pl.dark, 0.9, 0);      // two hollow eyes
      rim(rd, e2, 15 * s, T); light(x, y, 170 * s, pl.body, 0.55);
    },
    hit(e2) { bits(o.el, e2.x, e2.y, 4, AN(e2), T); },
    end(e2, t) { if (!t) fizz(e2, pl, 4); },
  };
}
// ------------------------------------------------------------------ the death grip: a hooked chain paid out from the hand
function chain(o, e, T) {
  const pl = PL(o, T), own = T.owner, col = [0.7, 0.64, 0.84];
  return {
    draw(rd, e2) {
      const a = AN(e2), s = SZ(e2, T), hx = own && !own.dead ? own.x + (own.face || 1) * 18 : e2.x - Math.cos(a) * 80, hy = own && !own.dead ? own.cy - 6 : e2.y - Math.sin(a) * 80;
      const dx = e2.x - hx, dy = e2.y - hy, len = Math.hypot(dx, dy) || 1, la = Math.atan2(dy, dx), n = Math.min(44, Math.floor(len / (11 * s))), sag = Math.min(26, len * 0.05) * Math.max(0, 1 - e2.t * 2.2);
      seg(rd, S.soft, hx, hy, e2.x, e2.y, 14 * s, pl.deep, 0.4, 1);
      for (let i = 0; i < n; i++) { const u = (i + 0.5) / n, x = hx + dx * u, y = hy + dy * u + Math.sin(u * PI) * sag + Math.sin(u * 18 - e2.t * 30) * 2.4 * (1 - u); if (i % 2) spr(rd, S.ms_link, x, y, 15 * s, 9 * s, la, col, 1, 0); else spr(rd, S.ms_link, x, y, 15 * s, 4 * s, la, mul(col, 0.8), 1, 0); }
      const k = (e2.t * 2.4) % 1; glow(rd, hx + dx * k, hy + dy * k, 7 * s, PAL.shadow.rim, 0.8 * Math.sin(k * PI));      // a cold glint running up the links
      under(rd, e2.x, e2.y, 20 * s, 20 * s, 0.6, INK); glow(rd, e2.x, e2.y, 26 * s, pl.deep, 0.6);
      if (!steel(rd, 'hook', e2.x, e2.y, { len: 54 * s, ang: la, roll: e2.t * 3, pitch: 0.2 })) along(rd, S.ms_hook, e2.x + Math.cos(la) * 8 * s, e2.y + Math.sin(la) * 8 * s, 40 * s, 40 * s, la, col, 1, 0);
      spr(rd, S.arc, e2.x, e2.y, 44 * s, 44 * s, e2.t * 12, PAL.shadow.rim, 0.6, 1);
      rim(rd, e2, 16 * s, T); light(e2.x, e2.y, 130 * s, pl.body, 0.4);
    },
    hit(e2) { bits(o.el, e2.x, e2.y, 3, AN(e2), T); if (bitOk()) sparks(e2.x, e2.y, 3, { col: STEEL, cool: [0.4, 0.3, 0.5], speed: 240, life: 0.2 }); },
  };
}
// ------------------------------------------------------------------ stars, comets, flares, gravity, stardust (the arcane sorcerer's sky)
function starmissile(o, e, T) {
  const pl = PL(o, T), cy = pl.cyan || pl.core, rb = new Ribbon(16, 1 / 55);
  return {
    tick(e2, dt) { rb.push(dt, e2.x, e2.y); if (every(3)) motes(e2.x, e2.y, 1, { r: 6, col: every(2) ? cy : pl.core, rise: 0, life: 0.45, size: 8, speed: 40 }); },
    draw(rd, e2) {
      const s = SZ(e2, T), t = e2.t, tw = 0.8 + 0.2 * Math.sin(t * 31);
      bed(rd, e2, 13 * s, T); rb.draw(rd, e2.x, e2.y, 22 * s, pl.deep, 0.6); rb.draw(rd, e2.x, e2.y, 9 * s, pl.body, 0.8); rb.draw(rd, e2.x, e2.y, 3 * s, cy, 0.9);
      under(rd, e2.x, e2.y, 18 * s, 18 * s, 0.4, pl.dark); glow(rd, e2.x, e2.y, 26 * s, pl.deep, 0.6);
      spr(rd, S.star, e2.x, e2.y, 44 * s * tw, 44 * s * tw, t * 6, pl.body, 1, 1); spr(rd, S.star, e2.x, e2.y, 26 * s, 26 * s, -t * 9, cy, 0.9, 1);
      glow(rd, e2.x, e2.y, 5 * s, WHITE, 1);
      rim(rd, e2, 14 * s, T); light(e2.x, e2.y, 170 * s, pl.body, 0.6);
    },
    hit(e2) { pop(o, e2, T, 28 * SZ(e2, T)); },
    end(e2, t) { if (!t) fizz(e2, pl, 5); },
  };
}
function comet(o, e, T) {
  const pl = PL(o, T), rb = new Ribbon(18, 1 / 50), seed = rnd(10);
  return {
    tick(e2, dt) { rb.push(dt, e2.x, e2.y); const s = SZ(e2, T); if (every(2)) motes(e2.x - e2.vx * 0.03, e2.y - e2.vy * 0.03, 1, { r: 9 * s, col: pl.core, shape: every(4) ? 'rime' : 'mote', size: 10, rise: -30, life: 0.6, speed: 30 }); if (every(5)) shards(e2.x, e2.y, 1, { col: pl.core, speed: 90, size: 6, life: 0.5 }); },
    draw(rd, e2) {
      const a = AN(e2), s = SZ(e2, T), c = Math.cos(a), sn = Math.sin(a), r = 14 * s, fk = 0.85 + 0.3 * noise1(e2.t * 14, seed);
      bed(rd, e2, r, T); rb.draw(rd, e2.x, e2.y, r * 2.6, pl.deep, 0.5); rb.draw(rd, e2.x, e2.y, r * 0.9, pl.body, 0.7);
      tracer(rd, e2.x + c * r, e2.y + sn * r, a, 210 * s * fk, r * 3.2, pl.deep, 0.5); tracer(rd, e2.x + c * r * 0.6, e2.y + sn * r * 0.6, a, 150 * s * fk, r * 1.5, pl.body, 0.7); tracer(rd, e2.x, e2.y, a, 90 * s, r * 0.5, pl.hot, 0.9);
      for (const sd of [-1, 1]) tracer(rd, e2.x - sn * sd * r * 0.5, e2.y + c * sd * r * 0.5, a + sd * 0.09, 120 * s * fk, r * 0.5, pl.core, 0.4);
      under(rd, e2.x, e2.y, r * 1.4, r * 1.4, 0.35, pl.dark); glow(rd, e2.x, e2.y, r * 2.2, pl.deep, 0.6);
      spr(rd, S.crystal, e2.x, e2.y, r * 1.5, r * 2.3, a + PI / 2 + e2.t * 3, pl.core, 1, 0.3); glow(rd, e2.x + c * r * 0.3, e2.y + sn * r * 0.3, r * 0.6, pl.hot, 0.9);
      spr(rd, S.shock, e2.x + c * r * 0.6, e2.y + sn * r * 0.6, r * 1.6, r * 3.4, a, pl.core, 0.5, 1);      // the bow shock
      rim(rd, e2, r * 1.1, T); light(e2.x, e2.y, 230 * s, pl.body, 0.7);
    },
    hit(e2) { pop(o, e2, T, 32 * SZ(e2, T)); },
    end(e2, t) { if (!t) pop(o, e2, T, 26 * SZ(e2, T)); },
  };
}
function sunflare(o, e, T) {
  const pl = PL(o, T), rb = new Ribbon(11), lf = pl.life;
  return {
    tick(e2, dt) { rb.push(dt, e2.x, e2.y); if (every(3)) embers(e2.x, e2.y, 1, { r: 8, rise: 60, life: 0.5, ramp: lf.slice(1) }); },
    draw(rd, e2) {
      const a = AN(e2), s = SZ(e2, T), r = 12 * s, t = e2.t, pu = 1 + 0.1 * Math.sin(t * 24);
      bed(rd, e2, r, T); under(rd, e2.x, e2.y, r * 2, r * 2, 0.35, pl.dark);
      rb.draw(rd, e2.x, e2.y, r * 2.2, pl.deep, 0.55); rb.draw(rd, e2.x, e2.y, r * 0.8, pl.core, 0.75);
      tracer(rd, e2.x, e2.y, a, 130 * s, r * 2, pl.body, 0.5);
      glow(rd, e2.x, e2.y, r * 2.6 * pu, pl.deep, 0.6);
      for (let i = 0; i < 6; i++) { const q = t * 2.2 + i * TAU / 6, L = r * (2.6 + 0.9 * Math.sin(t * 13 + i * 2.1)); spr(rd, S.taper, e2.x + Math.cos(q) * L * 0.5, e2.y + Math.sin(q) * L * 0.5, L, r * 0.55, q, i % 2 ? pl.body : pl.core, 0.75, 1); }      // the corona's rays, breathing
      glow(rd, e2.x, e2.y, r * 1.1, pl.core, 0.9); glow(rd, e2.x, e2.y, r * 0.45, pl.hot, 1);
      rim(rd, e2, r * 1.2, T); light(e2.x, e2.y, 220 * s, pl.body, 0.75);
    },
    hit(e2) { pop(o, e2, T, 30 * SZ(e2, T)); },
    end(e2, t) { if (!t) fizz(e2, pl, 5); },
  };
}
function gravorb(o, e, T) {
  const pl = PL(o, T), acc = KIND(o.el) === 'dark' ? PAL.shadow.rim : WHITE, rb = new Ribbon(12);
  return {
    tick(e2, dt) { rb.push(dt, e2.x, e2.y); if (!every(3)) return; const s = SZ(e2, T), q = rnd(TAU), d = rnd(40, 60) * s; G.parts.add({ shape: 'mote', x: e2.x + Math.cos(q) * d + e2.vx * 0.22, y: e2.y + Math.sin(q) * d + e2.vy * 0.22, vx: -Math.cos(q) * d * 4.4, vy: -Math.sin(q) * d * 4.4, life: 0.22, size: 8, size2: 2, col: pl.core, a: 0.9 }); },      // dust falling in
    draw(rd, e2) {
      const s = SZ(e2, T), r = 14 * s, t = e2.t, x = e2.x, y = e2.y;
      bed(rd, e2, r, T); rb.draw(rd, x, y, r * 1.8, INK, 0.7, 0); rb.draw(rd, x, y, r * 0.6, pl.body, 0.6);
      glow(rd, x, y, r * 3, pl.deep, 0.6);
      disc(rd, S.arc, x, y, r * 2.2, 0.34, -t * 10, pl.body, 0.9, 1); disc(rd, S.arc, x, y, r * 2.2, 0.34, -t * 10 + PI, pl.body, 0.55, 1);      // the far side of the accretion ring
      glow(rd, x, y, r * 1.5, INK, 1, 0); glow(rd, x, y, r * 1.15, INK, 1, 0);      // the hole itself: no light at all
      spr(rd, S.arc, x, y, r * 2.05, r * 2.05, t * 5, acc, 0.75, 1);      // a thin lensed rim
      spr(rd, S.streak, x, y + r * 0.12, r * 4.6, r * 0.34, -0.12, pl.core, 0.75, 1); spr(rd, S.streak, x, y + r * 0.12, r * 3, r * 0.14, -0.12, WHITE, 0.8, 1);      // the near side crossing in front
      rim(rd, e2, r * 1.3, T); light(x, y, 160 * s, pl.body, 0.5);
    },
    hit(e2) { pop(o, e2, T, 30 * SZ(e2, T)); },
    end(e2, t) { if (!t) fizz(e2, pl, 4); },
  };
}
function stardust(o, e, T) {
  const pl = PL(o, T), cols = [pl.cyan || pl.core, pl.body, [1, 0.95, 0.7]], rb = new Ribbon(12), seed = rnd(10);
  return {
    tick(e2, dt) { rb.push(dt, e2.x, e2.y); if (every(2)) motes(e2.x, e2.y, 1, { r: 10 * SZ(e2, T), col: cols[(G.frame >> 1) % 3], rise: -20, life: 0.6, size: 8, speed: 30 }); },
    draw(rd, e2) {
      const s = SZ(e2, T), t = e2.t;
      bed(rd, e2, 13 * s, T); rb.draw(rd, e2.x, e2.y, 20 * s, pl.deep, 0.5); rb.draw(rd, e2.x, e2.y, 5 * s, cols[0], 0.7);
      under(rd, e2.x, e2.y, 20 * s, 20 * s, 0.3, pl.dark); glow(rd, e2.x, e2.y, 26 * s, pl.deep, 0.5);
      for (let i = 0; i < 4; i++) { const q = t * (4 + i) + i * 1.9 + seed, d = i ? 12 * s : 0, tw = 0.35 + 0.65 * Math.abs(Math.sin(t * (9 + i * 3) + i)), sz = (i ? 20 : 34) * s * tw; spr(rd, S.star, e2.x + Math.cos(q) * d, e2.y + Math.sin(q) * d * 0.8, sz, sz, i * 0.4, cols[i % 3], 0.95, 1); }
      glow(rd, e2.x, e2.y, 4 * s, WHITE, 1);
      rim(rd, e2, 14 * s, T); light(e2.x, e2.y, 140 * s, pl.body, 0.5);
    },
    hit(e2) { bits(o.el, e2.x, e2.y, 5, AN(e2), T); },
    end(e2, t) { if (!t) fizz(e2, pl, 5); },
  };
}
// ------------------------------------------------------------------ crows, moths, feathers, runes (the carrion witch's flock)
function crowFlock(o, e, T) {
  const R3 = { quarter: 0.5, clip: 'fly', loop: true, ember: 2.5, light: 0.62, sat: 0.7 };
  const pl = PL(o, T), seed = rnd(10), rb = new Ribbon(8), DARK = [0.88, 0.84, 1];
  const one = (rd, x, y, a, w, ph, t) => { const fr = Math.floor(t * 13 + ph) % 2; along(rd, fr ? S.ms_crow1 : S.ms_crow0, x, y + (fr ? 2 : -2), w, w * 0.78, a * 0.5, DARK, 1, 0); const f = Math.cos(a) < 0 ? -1 : 1; glow(rd, x + f * w * 0.27, y - w * 0.08, w * 0.05, PAL.shadow.rim, 0.95); };
  return {
    tick(e2, dt) { rb.push(dt, e2.x, e2.y); if (every(9)) G.parts.add({ shape: 'feather', x: e2.x + rnd(-10, 10), y: e2.y, vx: -e2.vx * 0.1 + rnd(-20, 20), vy: rnd(10, 50), g: 120, life: 0.7, size: 7, asp: 2.6, rot: rnd(TAU), spin: rnd(-6, 6), col: [0.2, 0.17, 0.26], add: 0, fin: 0.1, curl: 40 }); },
    draw(rd, e2) {
      const a = AN(e2), s = SZ(e2, T), c = Math.cos(a), sn = Math.sin(a), t = e2.t;
      bed(rd, e2, 16 * s, T); rb.draw(rd, e2.x, e2.y, 26 * s, INK, 0.45, 0); rb.draw(rd, e2.x, e2.y, 8 * s, pl.body, 0.45);
      glow(rd, e2.x, e2.y, 30 * s, pl.deep, 0.5);
      for (let i = 2; i >= 1; i--) { const d = (26 + i * 12) * s, off = (i === 1 ? -1 : 1) * (15 + 5 * Math.sin(t * 5 + i + seed)) * s; one(rd, e2.x - c * d - sn * off, e2.y - sn * d + c * off, a, 38 * s, seed + i * 0.6, t); }      // two wingmates
      // the lead crow is the live 3D raven (assets/models/beasts/raven.glb) where 3D is up; the painted crow otherwise
      R3.k = 26 * s; R3.face = c < 0 ? -1 : 1; R3.pitch = clamp(sn * R3.face * -0.6, -0.5, 0.5); R3.t = t + seed;
      if (!mesh(rd, 'raven', e2.x, e2.y + 10 * s, R3)) one(rd, e2.x, e2.y, a, 60 * s, seed, t);
      rim(rd, e2, 18 * s, T);
    },
    hit(e2) { bits(o.el, e2.x, e2.y, 3, AN(e2), T); if (bitOk()) for (let i = N(4); i > 0; i--) G.parts.add({ shape: 'feather', x: e2.x, y: e2.y, vx: rnd(-140, 140), vy: -rnd(20, 160), g: 260, drag: 1.5, life: 0.8, size: 8, asp: 2.6, rot: rnd(TAU), spin: rnd(-8, 8), col: [0.2, 0.17, 0.26], add: 0, fin: 0.1, curl: 50 }); },
  };
}
function locust(o, e, T) {
  const pl = PL(o, T), seed = rnd(10), n = 6;
  return {
    tick(e2) { if (every(4)) motes(e2.x + rnd(-14, 14), e2.y + rnd(-12, 12), 1, { r: 4, col: pl.core, rise: -24, life: 0.6, size: 6, a: 0.8 }); },      // scale dust sifting down
    draw(rd, e2) {
      const a = AN(e2), s = SZ(e2, T), t = e2.t, f = Math.cos(a) < 0 ? -1 : 1;
      bed(rd, e2, 18 * s, T); under(rd, e2.x, e2.y, 28 * s, 22 * s, 0.3, pl.dark); glow(rd, e2.x, e2.y, 34 * s, pl.deep, 0.45);
      for (let i = 0; i < n; i++) {
        const ph = seed + i * 2.1, x = e2.x + Math.sin(t * (5 + i * 0.7) + ph) * (10 + i * 3.4) * s - f * i * 5 * s, y = e2.y + Math.cos(t * (6.3 + i * 0.5) + ph * 1.3) * (7 + i * 2.2) * s, fl = Math.abs(Math.sin(t * 34 + ph)), w = (i ? 17 : 24) * s;
        glow(rd, x, y, w * 0.9, pl.body, 0.45); sprM(rd, S.ms_moth, x, y, w * (0.25 + 0.75 * fl) * f, 0, 0, w * 0.88, mix(pl.hot, WHITE, 0.3), 1, 0.25);
      }
      rim(rd, e2, 20 * s, T); light(e2.x, e2.y, 130 * s, pl.body, 0.4);
    },
    hit(e2) { bits(o.el, e2.x, e2.y, 4, AN(e2), T); },
    end(e2, t) { if (!t) fizz(e2, pl, 5); },
  };
}
function feather(o, e, T) {
  const pl = PL(o, T), dark = KIND(o.el) === 'dark', rb = new Ribbon(9), seed = rnd(10), tint = dark ? [0.62, 0.52, 0.86] : [0.8, 0.83, 0.9], edge = dark ? PAL.shadow.rim : STEEL;
  return {
    tick(e2, dt) { rb.push(dt, e2.x, e2.y); if (every(8)) G.parts.add({ shape: 'feather', x: e2.x, y: e2.y, vx: rnd(-20, 20), vy: rnd(10, 40), g: 80, life: 0.5, size: 4, asp: 2.6, rot: rnd(TAU), spin: rnd(-6, 6), col: mul(tint, 0.5), add: 0, fin: 0.1, curl: 40 }); },
    draw(rd, e2) {
      const a = AN(e2), s = SZ(e2, T), c = Math.cos(a), sn = Math.sin(a), roll = 0.45 + 0.55 * Math.abs(Math.cos(e2.t * 13 + seed)), L = 60 * s;
      bed(rd, e2, 12 * s, T); rb.draw(rd, e2.x, e2.y, 8 * s, dark ? pl.body : [0.8, 0.86, 0.92], 0.5);
      tracer(rd, e2.x, e2.y, a, L * 1.6, 7 * s, dark ? pl.deep : STEEL_BODY, 0.4);
      if (dark) glow(rd, e2.x - c * L * 0.3, e2.y - sn * L * 0.3, 20 * s, pl.deep, 0.55);
      seg(rd, S.soft, e2.x - c * L * 0.8, e2.y - sn * L * 0.8 + 2, e2.x, e2.y + 2, 7 * s, INK, 0.35, 0);
      spr(rd, S.feather, e2.x - c * L * 0.42, e2.y - sn * L * 0.42, 23 * s * roll, L, a + PI / 2, tint, 1, 0);
      spr(rd, S.streak, e2.x - c * L * 0.3 - sn * 4 * s * roll, e2.y - sn * L * 0.3 + c * 4 * s * roll, L * 0.9, 3 * s, a, edge, 0.75 * roll, 1);      // the honed edge catching the light
      glow(rd, e2.x, e2.y, 3.4 * s, edge, 0.9);
      rim(rd, e2, 12 * s, T);
    },
    hit(e2) { bits(o.el, e2.x, e2.y, 3, AN(e2), T); },
  };
}
function rune(o, e, T) {
  const pl = PL(o, T), dark = KIND(o.el) === 'dark', acc = dark ? PAL.shadow.rim : pl.cyan || pl.core, rb = new Ribbon(11), sh = S['rune' + ((Math.random() * 8) | 0)];
  return {
    tick(e2, dt) { rb.push(dt, e2.x, e2.y); if (every(6)) G.parts.add({ shape: 'rune' + ((Math.random() * 8) | 0), x: e2.x, y: e2.y, vy: -rnd(10, 40), life: 0.5, size: 11 * SZ(e2, T), col: pl.core, fin: 0.2, a: 0.7 }); },
    draw(rd, e2) {
      const s = SZ(e2, T), t = e2.t, r = 15 * s, pu = 0.85 + 0.15 * Math.sin(t * 17);
      bed(rd, e2, r, T); rb.draw(rd, e2.x, e2.y, r * 1.5, dark ? INK : pl.deep, 0.6, dark ? 0 : 1); rb.draw(rd, e2.x, e2.y, r * 0.5, pl.body, 0.75);
      under(rd, e2.x, e2.y, r * 1.6, r * 1.6, 0.8, INK); glow(rd, e2.x, e2.y, r * 2.3, pl.deep, 0.6);
      disc(rd, S.glyph, e2.x, e2.y, r * 1.5, 0.92, t * 3.2, pl.body, 0.75, 1);      // a little hex circle turning round the rune
      spr(rd, S.arc, e2.x, e2.y, r * 2.6, r * 2.6, -t * 8, acc, 0.6, 1);
      spr(rd, sh, e2.x, e2.y, r * 1.7 * pu, r * 1.7 * pu, Math.sin(t * 6) * 0.15, mix(pl.core, WHITE, 0.4), 1, 0.6);
      rim(rd, e2, r * 1.1, T); light(e2.x, e2.y, 150 * s, pl.body, 0.5);
    },
    hit(e2) { bits(o.el, e2.x, e2.y, 3, AN(e2), T); if (bitOk()) G.parts.add({ shape: 'rune' + ((Math.random() * 8) | 0), x: e2.x, y: e2.y - 10, vy: -50, life: 0.6, size: 24, size2: 34, col: pl.core, fin: 0.1, a: 0.9 }); },
    end(e2, t) { if (!t) fizz(e2, pl, 4); },
  };
}
// ------------------------------------------------------------------ the wind crescent: a blade of pressure with a crisp leading edge
function wave(o, e, T) {
  const k = KIND(o.el), W = k === 'phys' && !T.hostile ? WIND : PL(o, T), seed = rnd(10);
  return {
    tick(e2) { if (!every(3)) return; const s = SZ(e2, T), gp = groundAt(e2.x, e2.y, 70 * s); if (gp) dust(e2.x, gp.y, 1, e2.vx < 0 ? 1 : -1, { speed: 90, size: 18, a: 0.3 }); G.parts.add({ shape: 'taper', x: e2.x, y: e2.y + rnd(-34, 34) * s, vx: -e2.vx * 0.25, vy: 0, life: 0.2, size: rnd(26, 46) * s, asp: 0.1, orient: true, rot: Math.atan2(0, -e2.vx), col: W.body, a: 0.6 }); },
    draw(rd, e2) {
      const a = AN(e2), s = SZ(e2, T), c = Math.cos(a), sn = Math.sin(a), h = 132 * s * (1 + 0.04 * Math.sin(e2.t * 30 + seed)), w = h * 0.4, g = Math.min(1, e2.t * 12);
      bed(rd, e2, 20 * s, T);
      for (let i = 2; i >= 1; i--) spr(rd, S.ms_cres, e2.x - c * (w * 0.5 + i * 15 * s), e2.y - sn * (w * 0.5 + i * 15 * s), w * (1 + i * 0.25), h * (1 - i * 0.12) * g, a, W.deep, 0.34 / i, 1);      // its own after-images
      spr(rd, S.ms_cres, e2.x - c * w * 0.5 + 2, e2.y - sn * w * 0.5 + 3, w, h * g, a, INK, 0.3, 0);
      spr(rd, S.ms_cres, e2.x - c * w * 0.5, e2.y - sn * w * 0.5, w * 1.15, h * g * 1.04, a, W.deep, 0.6, 1);
      spr(rd, S.ms_cres, e2.x - c * w * 0.5, e2.y - sn * w * 0.5, w, h * g, a, W.body, 0.75, 1);
      spr(rd, S.ms_cres, e2.x - c * w * 0.3, e2.y - sn * w * 0.3, w * 0.5, h * g * 0.86, a, W.core, 0.8, 1);
      for (let i = 0; i < 3; i++) { const off = (i - 1) * h * 0.3, L = (90 + 40 * noise1(e2.t * 8, seed + i)) * s; tracer(rd, e2.x - c * w * 0.4 - sn * off, e2.y - sn * w * 0.4 + c * off, a, L, 4 * s, W.body, 0.45); }      // speed lines off its back
      rim(rd, e2, 22 * s, T); light(e2.x, e2.y, 160 * s, W.body, 0.4);
    },
    hit(e2) { if (bitOk()) sparks(e2.x, e2.y, 3, { col: W.core, cool: W.deep, speed: 260, dir: AN(e2), arc: 1.4, life: 0.2 }); },
    end(e2, t) { if (!t && bitOk()) { const a = AN(e2); for (let i = 0; i < 4; i++) G.parts.add({ shape: 'taper', x: e2.x, y: e2.y + rnd(-40, 40), vx: Math.cos(a) * rnd(200, 420), vy: rnd(-60, 60), drag: 3, life: 0.25, size: rnd(30, 50), asp: 0.1, orient: true, rot: a, col: W.body, a: 0.6 }); } },
  };
}
// ------------------------------------------------------------------ spinning steel: axes, swords, shields, shuriken (a smear disc, a fine ribbon)
const SPIN = {
  axe: { sh: 'axe', w: 66, h: 66, rate: 15, sq: 1, tint: WHITE },
  blade: { sh: 'blade', w: 22, h: 88, rate: 19, sq: 1, tint: WHITE },
  shuriken: { sh: 'shuriken', w: 46, h: 46, rate: 30, sq: 0.8, tint: [0.86, 0.9, 0.96] },
  chakram: { sh: 'chakram', w: 56, h: 56, rate: 26, sq: 0.7, tint: [0.9, 0.92, 0.98] },
  rang: { sh: 'rang', w: 58, h: 58, rate: 24, sq: 0.7, tint: [0.3, 0.8, 0.7] },
  tshield: { sh: 'shield', w: 50, h: 56, rate: 17, sq: 0.62, tint: WHITE },
  pshield: { sh: 'shield', w: 54, h: 60, rate: 15, sq: 0.62, tint: [1, 0.9, 0.6] },
  hammer: { sh: 'hammer', w: 46, h: 62, rate: 13, sq: 1, tint: [1, 0.92, 0.66] },
};
/** The thrown pieces that have 3D models: the Lancer's shield turning about its upright axis as it flies, the Paladin's
 *  Blessed Shield flat like a discus spinning in its own plane (the round model, a thinner slab of holy light), the
 *  Paladin's hammer tumbling end over end. False when 3D cannot draw (the painted piece is drawn instead). */
function spin3d(rd, kind, x, y, s, rot, e2, k) {
  if (kind === 'tshield') return drawShield3D(rd, 'round', x, y, { k: 1.15 * s, yaw: rot * 0.6, tilt: 0.15 });
  if (kind === 'pshield') return drawShield3D(rd, 'round', x, y, { k: 1.25 * s, yaw: 0, tilt: 1.05, rot: [0, 0, rot], bones: { root: { sz: 0.5 } }, glow: k === 'holy' ? [0.35, 0.3, 0.12] : null });
  if (kind === 'shuriken') return steel(rd, 'shuriken', x, y, { len: 50 * s, spin: rot, tint: k === 'dark' ? [0.7, 0.62, 0.9] : null });      // Velscour's steel (gfx/machines3d.js)
  if (kind === 'chakram') return mesh(rd, 'chakram', x, y, { scale: 30 * s, rot: [0, 0, rot], tilt: 0.8, yaw: 0.25 });
  if (kind === 'hammer') return drawMesh(rd, 'hammer', x, y, { k: 2.3 * s, yaw: 0.35, tilt: 0.2, rot: [0, 0, -rot], glow: [1, 0.85, 0.4] });
  return false;
}
function spinner(kind) {
  const D = SPIN[kind];
  return (o, e, T) => {
    const pl = PL(o, T), k = KIND(o.el), el = k !== 'phys' || T.hostile, dark = k === 'dark', dir = e.vx < 0 ? -1 : 1, rb = new Ribbon(11), sm = el ? pl.body : STEEL, acc = dark ? PAL.shadow.rim : el ? pl.core : WHITE;
    const tint = dark ? [0.62, 0.55, 0.82] : k === 'holy' && kind === 'blade' ? [1, 0.93, 0.7] : T.hostile ? HOSTILE_HOT : D.tint;
    return {
      tick(e2, dt) { rb.push(dt, e2.x, e2.y); if (el && every(4)) { if (dark) G.parts.add({ shape: 'wisp', x: e2.x, y: e2.y, vy: -rnd(20, 60), life: 0.45, size: rnd(14, 22), col: pl.body, add: 0.4, a: 0.6, fin: 0.2, curl: 30 }); else motes(e2.x, e2.y, 1, { r: 8, col: pl.core, rise: 20, life: 0.4, size: 7 }); } },
      draw(rd, e2) {
        const s = SZ(e2, T), rot = e2.t * D.rate * dir, R = Math.max(D.w, D.h) * 0.6 * s, x = e2.x, y = e2.y;
        bed(rd, e2, R * 0.6, T); rb.draw(rd, x, y, R * 1.1, el ? pl.deep : STEEL_BODY, el ? 0.55 : 0.32); rb.draw(rd, x, y, R * 0.3, sm, 0.55);
        under(rd, x, y, R * 1.1, R * 1.1 * D.sq, dark ? 0.7 : 0.3, INK);
        if (el) glow(rd, x, y, R * 1.7, pl.deep, 0.55);
        disc(rd, S.arc, x, y, R * 1.12, D.sq, rot * 0.83, sm, 0.5, 1); disc(rd, S.arc, x, y, R * 1.12, D.sq, rot * 0.83 + PI, acc, 0.32, 1);      // the smear of its spin
        if (!spin3d(rd, kind, x, y, s, rot, e2, k)) spun(rd, S[D.sh], x, y, D.w * s, D.h * s, rot, D.sq, tint, 1, 0);
        const gl = Math.max(0, Math.sin(rot * 2)); if (gl > 0.6) flare(rd, x + Math.cos(rot) * R * 0.5, y + Math.sin(rot) * R * 0.5 * D.sq, R * 0.6 * gl, acc, gl, 0.4, 0.6);      // a glint as an edge turns to the light
        if (k === 'holy') { spr(rd, S.streak, x, y, R * 3, 4 * s, 0, pl.core, 0.55, 1); spr(rd, S.streak, x, y, R * 2, 4 * s, PI / 2, pl.core, 0.5, 1); }
        if (el) light(x, y, 150 * s, pl.body, 0.5);
        rim(rd, e2, R * 0.9, T);
      },
      hit(e2) { if (el) bits(o.el, e2.x, e2.y, 3, AN(e2), T); else if (bitOk()) sparks(e2.x, e2.y, 4, { col: [1, 0.88, 0.62], cool: [0.6, 0.3, 0.1], speed: 320, life: 0.22 }); },
    };
  };
}
// ------------------------------------------------------------------ thrown points: knives tumbling end over end, kunai flying true
function dagger(o, e, T) {
  const pl = PL(o, T), k = KIND(o.el), el = k !== 'phys' || T.hostile, dir = e.vx < 0 ? -1 : 1, rb = new Ribbon(8), ph = rnd(TAU);
  return {
    tick(e2, dt) { rb.push(dt, e2.x, e2.y); if (k === 'tox' && every(4)) drip(e2.x, e2.y, pl); },
    draw(rd, e2) {
      const s = SZ(e2, T), a = AN(e2), rot = a + (e2.t * 26 + ph) * dir, L = 52 * s, c = Math.cos(rot), sn = Math.sin(rot);
      rb.draw(rd, e2.x, e2.y, 12 * s, el ? pl.deep : STEEL_BODY, el ? 0.55 : 0.35); rb.draw(rd, e2.x, e2.y, 3.4 * s, el ? pl.body : STEEL, 0.6);
      spr(rd, S.arc, e2.x, e2.y, L * 1.15, L * 1.15, rot + 0.6, el ? pl.body : STEEL, 0.4, 1);
      if (T.hostile || !steel(rd, 'dagger', e2.x, e2.y, { len: L, ang: rot, roll: 0.5, pitch: 0.25 })) { spr(rd, S.ms_dagger, e2.x + 1, e2.y + 2, L, L * 0.25, rot, INK, 0.4, 0); spr(rd, S.ms_dagger, e2.x, e2.y, L, L * 0.25, rot, T.hostile ? HOSTILE_HOT : WHITE, 1, 0); }
      if (el) { spr(rd, S.streak, e2.x + c * L * 0.2, e2.y + sn * L * 0.2, L * 0.7, 5 * s, rot, pl.body, 0.7, 1); glow(rd, e2.x, e2.y, 16 * s, pl.deep, 0.5); }
      glow(rd, e2.x + c * L * 0.46, e2.y + sn * L * 0.46, 3.4 * s, el ? pl.core : WHITE, 0.9);
      rim(rd, e2, 13 * s, T);
    },
    hit(e2) { if (el) bits(o.el, e2.x, e2.y, 3, AN(e2), T); else if (bitOk()) sparks(e2.x, e2.y, 3, { col: [1, 0.88, 0.62], cool: [0.6, 0.3, 0.1], speed: 300, dir: AN(e2) + PI, arc: 1.8, life: 0.2 }); },
  };
}
function kunai(o, e, T) {
  const pl = PL(o, T), k = KIND(o.el), el = k !== 'phys' || T.hostile, rb = new Ribbon(9), seed = rnd(10);
  return {
    tick(e2, dt) { rb.push(dt, e2.x, e2.y); if (!el || !every(3)) return; if (k === 'tox') drip(e2.x, e2.y, pl); else if (k === 'fire') embers(e2.x, e2.y, 1, { r: 5, rise: 70, life: 0.4 }); else motes(e2.x, e2.y, 1, { r: 5, col: pl.core, rise: 10, life: 0.3, size: 6 }); },
    draw(rd, e2) {
      const s = SZ(e2, T), a = AN(e2), c = Math.cos(a), sn = Math.sin(a), L = 56 * s, hx = e2.x - c * L * 0.42, hy = e2.y - sn * L * 0.42;
      rb.draw(rd, e2.x, e2.y, 6 * s, el ? pl.body : [0.8, 0.86, 0.92], el ? 0.6 : 0.3);
      if (el) { tracer(rd, e2.x, e2.y, a, L * 2.6, 13 * s, pl.deep, 0.5); tracer(rd, e2.x, e2.y, a, L * 1.6, 5.4 * s, pl.body, 0.75); } else tracer(rd, e2.x, e2.y, a, L * 1.8, 5 * s, STEEL_BODY, 0.4);
      if (k === 'fire') for (let i = 0; i < 2; i++) { const len = (30 + 22 * noise1(e2.t * 11, seed + i * 3)) * s, d = L * (0.5 + i * 0.4); spr(rd, S['tongue' + i], e2.x - c * (d + len * 0.3), e2.y - sn * (d + len * 0.3) - i * 2, len * 0.5, len, a - PI / 2, i ? pl.body : pl.core, 0.8, 1); }      // the paper tag burning off its ring
      seg(rd, S.soft, hx - c * L * 0.5, hy - sn * L * 0.5 + 2, hx + c * L * 0.4, hy + sn * L * 0.4 + 2, 5 * s, INK, 0.4, 0);
      if (T.hostile || !steel(rd, 'kunai', e2.x - c * L * 0.1, e2.y - sn * L * 0.1, { len: L, ang: a, roll: e2.t * 9 + seed, pitch: 0.2 })) along(rd, S.ms_kunai, hx, hy, L, L * 0.25, a, T.hostile ? HOSTILE_HOT : WHITE, 1, 0);
      if (el) { spr(rd, S.streak, e2.x - c * L * 0.2, e2.y - sn * L * 0.2, L * 0.7, 6 * s, a, pl.body, 0.6, 1); hot(rd, e2.x, e2.y, 7 * s, pl.body, 0.9, pl.hot); light(e2.x, e2.y, 100 * s, pl.body, 0.4); }
      rimL(rd, e2, a, L, 5 * s, T);
    },
    hit(e2) { bits(o.el, e2.x, e2.y, 3, AN(e2), T); },
  };
}
// ------------------------------------------------------------------ stones: a tumbling boulder (3D), crumbs and dust off it
function rock(o, e, T) {
  const dir = e.vx < 0 ? -1 : 1, H = T.hostile, rb = new Ribbon(8);
  return {
    tick(e2, dt) { rb.push(dt, e2.x, e2.y); const s = SZ(e2, T); if (every(5)) debris(e2.x, e2.y, 1, { speed: 90, size: 5 * s, life: 0.5, arc: TAU }); if (every(4)) smoke(e2.x, e2.y, 1, { r: 6, size: 16 * s, grow: 1.8, life: 0.45, a: 0.28, rise: 10, col: DUST, speed: 10 }); },
    draw(rd, e2) {
      const s = SZ(e2, T), t = e2.t, r = 19 * s;
      bed(rd, e2, r, T); rb.draw(rd, e2.x, e2.y, r * 1.5, H ? mul(HOSTILE, 0.6) : DUST, H ? 0.5 : 0.22, H ? 1 : 0);
      under(rd, e2.x + 2, e2.y + 3, r * 1.3, r * 1.3, 0.4);
      if (!mesh(rd, 'boulder', e2.x, e2.y, { scale: r, rot: [t * 4.2, t * 2.6, t * 6 * dir], tint: H ? [1, 0.72, 0.6] : [0.92, 0.86, 0.78] })) spr(rd, S.rock, e2.x, e2.y, r * 2.1, r * 2.1, t * 7 * dir, H ? [0.8, 0.55, 0.45] : [0.66, 0.6, 0.54], 1, 0);
      spr(rd, S.arc, e2.x, e2.y, r * 2.5, r * 2.5, t * 6 * dir, H ? HOSTILE : [0.8, 0.74, 0.66], H ? 0 : 0.22, 1);
      rim(rd, e2, r * 1.1, T);
    },
    hit(e2) { if (!o.exp && bitOk()) { debris(e2.x, e2.y, 5, { speed: 300, size: 9, arc: TAU }); smoke(e2.x, e2.y, 3, { r: 12, size: 30, life: 0.6, a: 0.4, col: DUST, rise: 20, front: true }); } },
    end(e2, t, p) { if (!t && !o.exp && p) { debris(e2.x, p.y - 4, 5, { speed: 280, size: 9, floor: p.y }); dust(e2.x, p.y, 4, 0, { speed: 150 }); mark('crack', e2.x, p.y, 70, { dur: 3 }); } },
  };
}

// ------------------------------------------------------------------ the boomerang (game/classfx.js spawnRang asks here)
/** A thrown boomerang's look: a LARGE spinning blade (the 3D 'boomerang'; chakrams and shuriken keep their own shapes)
 *  inside a motion-smear disc, on a long ribbon, with a flare where it turns for home. e: classfx's rang (x, y, spin,
 *  back, hold, t). paint(rd, x, y, size, spin, tilt) draws the old sprite (the fallback). Returns { tick, draw }. */
export function rangLook(o, e, T, skin, gcol, size, paint) {
  const W = T.W, K = Math.pow(size, 0.55) * (1.45 + 0.13 * W.tier), R = 34 * K, rb = new Ribbon(20, 1 / 55), el = KIND(o.el) !== 'phys', pl = pal(o.el), hotc = mix(gcol, WHITE, 0.55), deep = mul(gcol, 0.5);
  const tint = [Math.min(1.5, skin.c[0] * 1.55 + 0.1), Math.min(1.5, skin.c[1] * 1.55 + 0.1), Math.min(1.5, skin.c[2] * 1.55 + 0.1)], SQ = 0.6;
  let wasBack = false;
  return {
    tick(e2, dt) {
      rb.push(dt, e2.x, e2.y);
      if (e2.back && !wasBack) { wasBack = true; const x = e2.x, y = e2.y; flashLight(x, y, 200 * K, gcol, 0.7, 0.2); sparks(x, y, 6, { col: hotc, cool: deep, speed: 300, life: 0.25, g: 300 });      // the turn at the apex: it bites the air
        fx({ life: 0.22, paint(rd, f, u) { const q = 0.5 + 0.5 * easeOut3(u); spr(rd, S.shock, x, y, R * 3.4 * q, R * 3.4 * q * SQ, 0, hotc, 0.8 * (1 - u), 1); flare(rd, x, y, R * 1.5 * (0.6 + u), hotc, 1 - u, 0.3, 0.6); } }); }
      if (every(2)) G.parts.add({ shape: 'taper', x: e2.x + rnd(-R, R) * 0.7, y: e2.y + rnd(-R, R) * 0.4, vx: rnd(-40, 40), vy: rnd(-40, 40), life: 0.2, size: rnd(22, 40) * K, asp: 0.1, rot: rnd(TAU), col: every(4) ? hotc : gcol, a: 0.55 });      // air torn off the rim
      if (el && every(4)) motes(e2.x, e2.y, 1, { r: R * 0.6, col: pl.core, rise: 10, life: 0.4, size: 8 });
    },
    draw(rd, e2) {
      const x = e2.x, y = e2.y, sp = e2.spin, pu = 1 + 0.05 * Math.sin(e2.t * 40);
      rb.draw(rd, x, y, R * 1.5, deep, 0.5); rb.draw(rd, x, y, R * 0.8, gcol, 0.5); rb.draw(rd, x, y, R * 0.2, hotc, 0.75);
      under(rd, x, y + 3, R * 1.5, R * 1.5 * SQ, 0.4);
      spr(rd, S.glow, x, y, R * 3.4, R * 3.4 * SQ, 0, deep, 0.45, 1);
      for (let i = 0; i < 3; i++) disc(rd, S.arc, x, y, R * (1.22 - i * 0.17) * pu, SQ, sp * (0.72 - i * 0.1) + i * 2.1, i === 1 ? hotc : gcol, 0.55 - i * 0.13, 1);      // the smear disc: three nested arcs chasing each other
      disc(rd, S.arc, x, y, R * 1.22 * pu, SQ, sp * 0.72 + PI, hotc, 0.26, 1);
      if ((skin.shape && skin.shape !== 'chakram') || !mesh(rd, skin.shape === 'chakram' ? 'chakram' : 'boomerang', x, y, { scale: R * 0.95, rot: [0, 0, sp], tint, glow: skin.glow ? mul(skin.glow, 0.5) : null, tilt: Math.acos(SQ), yaw: 0.25 })) paint(rd, x, y, K * 1.05, sp, SQ);
      const gl = Math.max(0, Math.sin(sp * 2)); if (gl > 0.5) flare(rd, x + Math.cos(sp) * R * 0.8, y + Math.sin(sp) * R * 0.8 * SQ, R * 0.55 * gl, WHITE, gl, 0.4, 0.6);      // an edge catching the light
      light(x, y, 190 * K, gcol, 0.55);
    },
  };
}
/** The ground saw's look (classfx saw): a big toothed disc in a spin smear, a rooster tail of sparks and grit, a hot
 *  line where it bites the floor. Returns { tick(e, dt), draw(rd, e, s, y, fade) }: s its diameter, y its hub. */
export function sawLook(o, e, T) {
  const dir = o.dir, pl = pal(o.el), el = KIND(o.el) !== 'phys', hotc = el ? pl.core : [1, 0.86, 0.55], cool = el ? pl.deep : [0.7, 0.3, 0.06];
  return {
    tick(e2) {
      sparks(e2.x - dir * 14, e2.y - 3, 2, { col: hotc, cool, speed: 520, dir: dir > 0 ? PI + 0.75 : -0.75, arc: 0.9, life: 0.4, floor: e2.y, size: 20 });
      if (every(3)) debris(e2.x - dir * 10, e2.y - 4, 1, { speed: 260, size: 6, dir: dir > 0 ? PI + 0.9 : -0.9, arc: 0.8, floor: e2.y, life: 0.5 });
      if (every(4)) dust(e2.x - dir * 20, e2.y, 1, -dir, { speed: 120, size: 20, a: 0.35 });
      if (every(10)) mark('crack', e2.x - dir * 30, e2.y, 60, { dur: 2, a: 0.8 });
    },
    draw(rd, e2, s, y, fade) {
      const rot = e2.t * 26 * dir, x = e2.x;
      under(rd, x, y + 3, s * 0.62, s * 0.62, 0.4 * fade);
      for (let i = 1; i <= 2; i++) spr(rd, S.saw, x - dir * i * s * 0.13, y, s, s, rot - i * 0.5 * dir, [0.6, 0.64, 0.72], 0.22 * fade / i, 0);      // after-images
      spr(rd, S.saw, x, y, s, s, rot, [0.74, 0.78, 0.86], fade, 0);
      spr(rd, S.arc, x, y, s * 1.1, s * 1.1, rot * 1.15, STEEL, 0.5 * fade, 1); spr(rd, S.arc, x, y, s * 1.1, s * 1.1, rot * 1.15 + PI, hotc, 0.3 * fade, 1); spr(rd, S.arc, x, y, s * 0.74, s * 0.74, -rot * 0.8, WHITE, 0.22 * fade, 1);
      if (el) glow(rd, x, y, s * 0.8, pl.deep, 0.45 * fade);
      spr(rd, S.streak, x - dir * s * 0.3, e2.y - 3, s * 1.5, 9, 0, cool, 0.8 * fade, 1); hot(rd, x - dir * s * 0.08, e2.y - 4, 13, hotc, fade);      // where the teeth bite
      light(x, e2.y - 10, s * 1.5, hotc, 0.4 * fade);
    },
  };
}

// ------------------------------------------------------------------ the registry
const ENT = (name, desc, uses) => ({ name, cat: 'missile', desc, uses });
export const DEFS = {
  fx: {
    ms_arrow: ENT('Fletched arrow', 'The painted fletched shaft on a fine ribbon; a hot tapered tracer for tier 1+ and elemental arrows, an element sheath and a glowing head; hostile ones in the hostile palette with a hairline.', 'fx arrow: the Ranger\'s arrows (phys / poison / light), monsters\' archers and ballistas.'),
    ms_bullet: ENT('Tracer round', 'Three nested tapered streaks cooling back from a white slug over a dark hairline; heavy rounds drag a pressure cone.', 'fx bullet: every Gunner shot.'),
    ms_spear: ENT('Spear with a wake', 'A bone, ice or steel shaft (spearB / spearI / lance) on a wide ribbon, two slivers peeling off the point; spiral streaks for Spiral Lance, crawling arcs for lightning, a cross flare for holy.', 'fx spear: Bone Spear, Plague Spear, Glacial Spike, Spiral Lance, Gungnir, Sunspear, Sunlance Volley.'),
    ms_fireball: ENT('Lumpy fireball', 'Churning puffs deep red outside round a yellow heart with one small white-hot core at the front, five noisy tongues streaming back, trail puffs, embers and late smoke; bursts through the element explosion.', 'fx fireball: Fireball, Lava Burst, Fireball Spit and the other fire orbs.'),
    ms_shard: ENT('Ice shard', 'The 3D shard spinning on its axis (sprite crystal as fallback), a cyan ribbon, a twinkling tip, rime shed behind; shatters into splinters.', 'fx shard: Frost Bolt, Cryo Shell.'),
    ms_orb: ENT('Swirling orb', 'Three counter-turning arcs winding into a hot heart over a dark bed, motes on tilted orbits; shadow is an ink ball with a teal rim, lightning throws re-jagged arcs, cold carries a rime star.', 'fx orb: Prism Bolt, Arcane Orb, Frozen Orb, Ball Lightning, Piercing Void; monsters\' and bosses\' orbs (hostile rim).'),
    ms_spark: ENT('Crackling spark', 'A short live bolt along the flight re-jagged every 40 ms with two side forks and a hot head, shedding sparks on gravity.', 'fx spark: Charged Bolt, Elemental Shock.'),
    ms_bolt: ENT('Holy lance', 'Three nested gold tapers with a thin white core and a cross-guard of light at the head, motes rising off it.', 'fx bolt: Holy Bolt, Chi Bolt.'),
    ms_blob: ENT('Goo blob', 'A shaded drop that wobbles and stretches with speed, strings of smaller drops behind, drips and bubbles; splats into droplets, a miasma puff and a pool on the floor.', 'fx blob: Slime Ball, Primal Glob, Gloop Cannon, Rot Bolt; monsters\' spit.'),
    ms_rocket: ENT('Rocket', 'The painted finned rocket on a flickering two-tongue flame with a white nozzle, rolling smoke and sparks behind.', 'fx rocket: Rocket Launcher, Rocket Barrage, Incendiary Shell.'),
    ms_bomb: ENT('Fused bomb', 'A tumbling iron shell with a spitting fuse (hot point, star flare, sparks, a thread of smoke); Sticky Bomb blinks red.', 'fx bomb: Frag Grenade, Sticky Bomb; monsters\' bombs.'),
    ms_prism: ENT('Prism', 'A cut crystal turning in flight whose trail splits into red, green and blue ribbons (white only where they overlap), a star glint at the tip.', 'fx prism: Prismatic Refractor.'),
    ms_skull: ENT('Ghost skull', 'A pale three-quarter skull bobbing on a wavering triple ribbon (ink, deep, body), wisps lifting off, its eyes the one teal accent.', 'fx skull: Bone Spirit, Death Coil.'),
    ms_spirit: ENT('Spirit wisp', 'A bright head with two hollow eyes on a swaying three-layer tail and a wisp plume, motes drifting up.', 'fx spirit: Wisp Bolt, Ancestral Bolt.'),
    ms_chain: ENT('Hooked chain', 'Links paid out from the caster\'s hand to a three-clawed grapnel, a cold glint running up the chain, a teal arc round the hook.', 'fx chain: Death Grip.'),
    ms_starmissile: ENT('Star missile', 'Two counter-spinning four-point stars on a long three-layer tail (deep, magenta, cyan) shedding sparkles.', 'fx starmissile: Star Missiles.'),
    ms_comet: ENT('Comet', 'A faceted ice nucleus behind a bow shock with a long flickering three-layer coma, two side streamers, rime and splinters shed.', 'fx comet: Comet.'),
    ms_flare: ENT('Solar flare', 'A small sun: a white heart in a yellow disc with six breathing corona rays, a warm tracer and embers.', 'fx flare: Solar Wind.'),
    ms_gravorb: ENT('Gravity orb', 'A lightless ink ball inside an accretion ring (far arcs behind it, a bright streak crossing in front), a thin lensed rim, dust falling in.', 'fx gravorb: Gravity Bolt.'),
    ms_stardust: ENT('Stardust', 'Four twinkling stars of three pastel hues tumbling round each other on a dust ribbon.', 'fx stardust: Twinkle.'),
    ms_crow: ENT('Crow flock', 'A big painted crow and two wingmates flapping on two frames, teal eyes, an ink ribbon, feathers shed and burst on a hit.', 'fx crow: Crow Swarm.'),
    ms_locust: ENT('Moth swarm', 'Six pale moths on their own loops, wings beating, in a soft glow with scale dust sifting down.', 'fx locust: Moon Moths.'),
    ms_feather: ENT('Feather blade', 'A quill flying point-first and rolling on its axis, a honed edge that glints (teal for shadow), a thin tracer.', 'fx feather: Feather Blades, Moonlit Hex.'),
    ms_rune: ENT('Hex rune', 'A stroke rune pulsing inside a turning glyph circle and a teal arc over ink, little runes shed behind.', 'fx rune: Hex Bolt.'),
    ms_wave: ENT('Wind crescent', 'A tall crescent of pressure with a crisp leading edge, two after-images and speed lines off its back, dust kicked along the floor.', 'fx wave: Wind Slash, Razor Wind Arc.'),
    ms_spin: ENT('Spinning steel', 'The painted weapon spun in its own plane inside a two-arc smear disc on a ribbon, a glint as an edge turns; holy and shadow tints, a cross of light on blessed ones.', 'fx axe, blade, shuriken, chakram, tshield, pshield, hammer: Double Throw, Blade Barrage, Rune Blade Throw, Shuriken, Shield Throw, Shield Disc, Blessed Shield.'),
    ms_dagger: ENT('Thrown knife', 'A painted dagger tumbling end over end in a smear arc on a thin ribbon; poison ones glow green and drip.', 'fx dagger3: Throwing Knife, Fan of Knives, Ricochet Blade, Poisoned Volley.'),
    ms_kunai: ENT('Kunai', 'A painted kunai flying true on an element tracer; fire ones trail two burning tongues, poison ones drip.', 'fx kunai: Kunai Burst, Poison Darts.'),
    ms_rock: ENT('Tumbling boulder', 'The 3D boulder tumbling (painted rock as fallback) with crumbs and dust off it; cracks the floor where it lands.', 'fx rock: Boulder Toss; monsters\' boulders (hostile rim).'),
    ms_rang: ENT('Great boomerang', 'A large 3D boomerang spinning inside a three-arc motion-smear disc on a long three-layer ribbon, torn air off the rim, a shock flare where it turns for home.', 'Every boomerang, chakram and windmill shuriken thrown by spawnRang (Boomerang Knight, Ninja).'),
    ms_saw: ENT('Ground saw', 'A toothed disc with after-images in a spin smear, a rooster tail of sparks and grit, a hot line and cracks where it bites the floor.', 'classfx saw: Buzzsaw, Razor Ring Fissure.'),
  },
  skill: {},
  looks: {
    proj: {
      arrow, bullet, spear, fireball, shard, orb, spark, bolt, blob, rocket, bomb, prism, skull, spirit, chain, starmissile, comet, flare: sunflare, gravorb, stardust,
      crow: crowFlock, locust, feather, rune, wave, rock, dagger3: dagger, kunai,
      axe: spinner('axe'), blade: spinner('blade'), shuriken: spinner('shuriken'), chakram: spinner('chakram'), rang: spinner('rang'), tshield: spinner('tshield'), pshield: spinner('pshield'), hammer: spinner('hammer'),
    },
  },
  hooks: {},
};
