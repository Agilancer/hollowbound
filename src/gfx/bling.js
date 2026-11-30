// The shine of worn gear. Three layers, all worked out from what a hero shows (game/items.js shownEquip):
//   surface and aura   shader layers over each piece's own shape (gpu/blingshader.js, masks from gfx/blingmask.js):
//                      scrolls, gems and tempering (+3 sheen, +5 glow, +13 crackle ...)
//   sparkles           a pattern per gem, played on that piece's sockets, edges and highlights (PATTERNS)
//   radiance           what the whole outfit adds up to: ground ring, orbiting lights, light columns, a crown of shards
// Sparkles are stateless (a function of the clock and the spot), so a hundred heroes cost nothing between frames.
// Settings > Gear effects: 2 full, 1 subtle (strangers' surface only), 0 off.
import { G, clamp } from '../state.js';
import { SHAPES } from './fx.js';
import { light } from './light.js';
import { CH } from './blingmask.js';
import { FX, GEMS, SCROLLS, blingScore, radianceOf } from '../data/bling.js';
import { GEAR_FX, PALETTES, fxColor } from '../data/gear.js';
import { rarityColor } from '../game/items.js';
import { shownOf } from './sprites.js';

const TAU = Math.PI * 2, PART = { back: 0, skin: 1, front: 2 };
const hex = (h) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const fr = (v) => v - Math.floor(v);
const hash = (n) => fr(Math.sin(n * 127.1 + 11.7) * 43758.5453);
const WHITE = [1, 1, 1], GOLD = [1, 0.84, 0.4];
const hueRgb = (h) => { const f = (o) => clamp(Math.abs(fr(h + o) * 6 - 3) - 1, 0, 1); return [f(0), f(2 / 3), f(1 / 3)]; };

// ------------------------------------------------------------------ what a hero shows
const PIECES = ['body', 'head', 'feet', 'hands', 'offhand', 'weapon'];
const ORDER = { weapon: 4, head: 2, offhand: 2, body: 1 };
const STRENGTH = { weapon: 1, offhand: 0.9, head: 0.85, body: 0.62, hands: 0.75, feet: 0.45 };      // (a figure must stay readable under its finery)
function specOf(a) {
  const eq = shownOf(a) || {}, S = { layers: [], spark: [], plus: [], jewels: [], score: 0, rank: 0, asc: 0, col: GOLD, col2: WHITE, fx: null, fxCol: null, any: false };
  const tally = new Map(), vote = (c1, c2, w) => { const k = c1.join(); const t = tally.get(k) || { c1, c2, w: 0 }; t.w += w; tally.set(k, t); };
  for (const slot in eq) {
    const it = eq[slot]; if (!it) continue; S.score += blingScore(it);
    const gems = (it.sock || []).map((s, i) => (s && GEMS[s.g] ? { g: GEMS[s.g], t: s.t, i } : null)).filter(Boolean), sum = gems.reduce((n, s) => n + s.t + 1, 0);
    let top = null; { const by = new Map(); for (const s of gems) by.set(s.g, (by.get(s.g) || 0) + s.t + 1); for (const [g, w] of by) { if (!top || w > top.w) top = { g, w }; vote(g.c1, g.c2, w); } }
    const sc = it.ench && SCROLLS[it.ench.id]; if (sc) vote(sc.c1, sc.c2, it.ench.lv * 3);
    const ch = CH[slot], k = STRENGTH[slot];
    if (ch === undefined) {          // jewellery: no picture of its own, so its stones and scroll are the show
      const c = top ? top.g : sc; S.jewels.push({ slot, c1: c ? c.c1 : hex(rarityColor(it.rarity)), c2: c ? c.c2 : WHITE, pat: top ? top.g.pat : null, t: top ? Math.max(...gems.map(s => s.t)) : -1, ench: sc ? it.ench.lv : 0, fx: sc ? sc.fx : null, w: it.rarity + (it.plus || 0) / 3 });
      continue;
    }
    if (sc) {
      const lv = 3 + it.ench.lv * 4, B = top ? mix(sc.c2, top.g.c1, 0.35) : sc.c2;
      S.layers.push({ ch, kind: FX[sc.fx], A: sc.c1, B, lv, a: k });
      if (top && sum >= 4) S.layers.push({ ch, kind: FX[top.g.fx], A: top.g.c1, B: top.g.c2, lv: Math.min(8, sum), a: k * 0.45, skinOnly: true });
    } else if (top) S.layers.push({ ch, kind: sum >= 3 ? FX[top.g.fx] : FX.glow, A: top.g.c1, B: gems.length > 1 ? mix(top.g.c2, gems[gems.length - 1].g.c1, 0.3) : top.g.c2, lv: Math.min(10, 1 + sum), a: k * (sum >= 3 ? 0.85 : 0.4) });
    const p = it.plus || 0, own = top ? top.g.c1 : sc ? sc.c1 : p >= 15 ? [1, 0.8, 0.3] : p >= 13 ? [1, 0.25, 0.85] : p >= 11 ? [1, 0.2, 0.15] : p >= 9 ? [0.72, 0.25, 1] : p >= 7 ? [0.15, 0.75, 1] : GOLD;      // (bare steel has a colour for each step)
    if (p >= 3) S.layers.push({ ch, kind: FX.sheen, A: p >= 7 ? own : mix(own, WHITE, 0.3), B: WHITE, lv: p >= 7 ? p + 2 : p >= 5 ? 7 : 4, a: k * (0.7 + p * 0.025), skinOnly: p < 7 });
    if (p >= 5) S.layers.push({ ch, kind: FX.glow, A: own, B: WHITE, lv: Math.min(13, p), a: k * (sc || top ? 0.5 : 0.95), outOnly: true, step: true });
    const main = slot !== 'feet' && slot !== 'hands';          // (the lower body stays dark enough to read)
    if (p >= 13 && main) S.layers.push({ ch, kind: FX.bolt, A: own, B: WHITE, lv: 14, a: Math.min(1, k * 1.3), outOnly: p < 15, step: true });
    if (p >= 15 && main) { S.layers.push({ ch, kind: FX.flame, A: own, B: WHITE, lv: 15, a: Math.min(1, k * 1.3), outOnly: true, step: true }); S.asc++; }
    if (p >= 9) S.plus.push({ slot, p, c1: own, c2: WHITE });
    // one pattern per kind of gem, on the sockets it sits in
    const seen = new Map(); for (const s of gems) { const e = seen.get(s.g) || { slot, pat: s.g.pat, c1: s.g.c1, c2: s.g.c2, t: 0, n: 0, at: [] }; e.t = Math.max(e.t, s.t); e.n++; e.at.push(s.i); seen.set(s.g, e); }
    for (const e of seen.values()) S.spark.push(e);
    if (slot === 'body' && it.look && it.look[2] >= 0 && GEAR_FX[it.look[2]]) { S.fx = GEAR_FX[it.look[2]]; const c = fxColor(S.fx, PALETTES[it.look[1]] || null, it.rarity); S.fxCol = c ? hex(c) : hex(rarityColor(it.rarity)); S.layers.push({ ch, kind: FX.glow, A: S.fxCol, B: WHITE, lv: Math.round((S.fx.glow || 0.2) * 7), a: 0.55, outOnly: true }); }
  }
  let b = null, c = null; for (const t of tally.values()) { if (!b || t.w > b.w) { c = b; b = t; } else if (!c || t.w > c.w) c = t; }
  if (b) { S.col = b.c1; S.col2 = c && c.w > b.w * 0.35 ? c.c1 : b.c2; }
  S.rank = radianceOf(S.score); if (S.rank >= 5) S.layers.unshift({ ch: CH.body, kind: FX.solar, A: S.col, B: S.col2, lv: 12, a: 0.5, outOnly: true });
  S.layers.sort((x, y) => PIECES.indexOf(Object.keys(CH)[x.ch]) - PIECES.indexOf(Object.keys(CH)[y.ch]));
  // a budget of light for the whole figure: what each layer gets shrinks as layers pile up, the gems' patterns go to the showiest pieces
  const by = {}, sorted = [...S.layers].sort((x, y) => y.lv * y.a - x.lv * x.a); let total = 0;
  for (const L of sorted) if (!L.skinOnly && !L.step && !by[L.ch]) { by[L.ch] = 1; total += L.a; }
  const k = Math.min(1, 3 / Math.max(0.1, total)), seen = {}; for (const L of sorted) { const n = L.step ? 1 : (seen[L.ch] = (seen[L.ch] || 0) + 1); L.out = L.a * (L.step ? Math.max(0.55, k) * (total > 2 ? 0.3 : 1) : k * (n > 1 ? 0.5 : 1)); L.a *= n === 1 ? Math.max(0.6, k) : n === 2 ? 0.45 : 0.25; }
  S.spark.sort((x, y) => (y.t * 2 + y.n + (ORDER[y.slot] || 0)) - (x.t * 2 + x.n + (ORDER[x.slot] || 0))); if (S.spark.length > 4) S.spark.length = 4;
  S.sparkK = S.spark.length > 2 ? 0.8 : 1;
  S.any = !!(S.layers.length || S.spark.length || S.jewels.length || S.plus.length || S.rank || S.fx);
  return S;
}
export function blingOf(a) {
  const now = G.frame; if (!a._bl || now - a._blF > 45 || a._blE !== a.equip) { a._bl = specOf(a); a._blF = now + (a.uid % 13); a._blE = a.equip; a._blS = hash(a.uid); }
  if (a._blC === undefined || (now + a.uid) % 20 === 0) { let n = 0; for (const o of G.actors) if (o !== a && o.kind === 'hero' && !o.dead && Math.abs(o.x - a.x) < 80 && Math.abs(o.body.y - a.body.y) < 90) n++; a._blC = n; }
  return a._bl;
}
/** How much of its finery a hero shows: your own all of it, strangers half, and a crowd shares the light between them. */
const share = (a) => a._blOwn && a._blC < 3 ? 1 : (a.isPlayer ? 1 : a.inParty ? 0.8 : 0.6) / (a.isPlayer ? 1 : 1 + a._blC * 0.4);
const thin = (a) => !a.isPlayer && a._blC >= 3;
const level = (a) => { const s = G.settings.bling ?? 2; return s <= 0 || a.dead ? 0 : s === 1 && !a.isPlayer ? 1 : 2; };
const shown = (a) => a.alpha * (a.spawnT > 0 ? clamp(1 - a.spawnT / 0.3, 0, 1) : 1);

// ------------------------------------------------------------------ pixel sprites for the sparkles
let PX = null;
function px() {
  if (PX) return PX;
  const bake = (w, h, fn) => { const c = new OffscreenCanvas(w, h), g = c.getContext('2d'); g.fillStyle = '#fff'; fn((x, y, a = 1, ww = 1, hh = 1) => { g.globalAlpha = a; g.fillRect(x, y, ww, hh); }); return G.rd.atlas.addCanvas(c, 'keep'); };
  // a glint in four sizes: 3, 5, 7 and 11 pixels across, brightest in the middle
  const star = (r) => bake(r * 2 + 1, r * 2 + 1, (p) => { for (let i = -r; i <= r; i++) { const a = 1 - Math.abs(i) / (r + 1) * 0.85; p(r + i, r, a); if (i) p(r, r + i, a); } if (r > 2) for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) p(r + x, r + y, r > 3 ? 0.75 : 0.4); });
  PX = { star: [star(1), star(2), star(3), star(5)],
    cross: bake(7, 7, (p) => { for (let i = 0; i < 7; i++) { p(i, i, 0.8); if (i !== 3) p(6 - i, i, 0.8); } p(3, 3); }),
    flake: bake(7, 7, (p) => { p(3, 0, 0.8, 1, 7); p(0, 3, 0.8, 7, 1); for (const [x, y] of [[1, 1], [5, 1], [1, 5], [5, 5]]) p(x, y, 0.65); p(2, 2, 0.5); p(4, 2, 0.5); p(2, 4, 0.5); p(4, 4, 0.5); }),
    dia: bake(5, 7, (p) => { p(2, 0, 1); p(1, 1, 1, 3, 1); p(0, 2, 0.9, 5, 2); p(1, 4, 0.75, 3, 1); p(2, 5, 0.6, 1, 2); }),
    ring: bake(9, 9, (p) => { for (const [x, y, w, h] of [[3, 0, 3, 1], [3, 8, 3, 1], [0, 3, 1, 3], [8, 3, 1, 3], [1, 2, 1, 1], [2, 1, 1, 1], [6, 1, 1, 1], [7, 2, 1, 1], [1, 6, 1, 1], [2, 7, 1, 1], [6, 7, 1, 1], [7, 6, 1, 1]]) p(x, y, 1, w, h); }) };
  return PX;
}
const T4 = [0, 0, 0, 0], SM = [0, 0, 0, 0, 0, 0];
let R = null, AL = 1, MX = null, SP = null;      // the hero being drawn: renderer, alpha, transform, sprite
let HX = 0, HY = 0, guard = false;               // the face: what plays in front of it is faint
const veil = (X, Y, r = 0) => (guard && Math.abs(X - HX) < 10 + r && Math.abs(Y - HY) < 12 + r ? 0.22 : 1);
const wx = (x, y) => MX[0] * (x - SP.ax) + MX[2] * (y - SP.ay) + MX[4], wy = (x, y) => MX[1] * (x - SP.ax) + MX[3] * (y - SP.ay) + MX[5];
function spr(r, X, Y, w, h, c, a, add = 1) { if (a <= 0.02) return; T4[0] = c[0]; T4[1] = c[1]; T4[2] = c[2]; T4[3] = Math.min(1, a * AL) * veil(X, Y, Math.min(5, w * 0.3)); R.quad(r, X - w / 2, Y - h / 2, w, h, T4, null, add); }
const dot = (X, Y, s, c, a, add = 1) => spr(G.rd.atlas.white, X, Y, s, s, c, a, add);
/** A glint of k 0..1 (how far it has flared): the pixel sprite of that size, white-hot in the middle. */
function glint(X, Y, k, c, a = 1) { const P = px(), i = k > 0.8 ? 3 : k > 0.5 ? 2 : k > 0.25 ? 1 : 0, r = P.star[i]; spr(r, X, Y, r.w, r.h, c, a); if (i > 1) dot(X, Y, 1, WHITE, a); }
function seg(x0, y0, x1, y1, w, c, a, add = 1) {
  const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy); if (L < 0.5 || a <= 0.02) return;
  SM[0] = dx / L; SM[1] = dy / L; SM[2] = -dy / L; SM[3] = dx / L; SM[4] = x0; SM[5] = y0; T4[0] = c[0]; T4[1] = c[1]; T4[2] = c[2]; T4[3] = Math.min(1, a * AL) * Math.min(veil(x0, y0), veil(x1, y1), veil((x0 + x1) / 2, (y0 + y1) / 2));
  R.affine(G.rd.atlas.white, SM, 0, -w / 2, L, w, T4, null, add);
}
/** A jagged bolt between two points, redrawn a dozen times a second. */
function bolt(x0, y0, x1, y1, c, a, seed, amp = 0.2) {
  const n = 4 + Math.floor(Math.hypot(x1 - x0, y1 - y0) / 14), nx = -(y1 - y0), ny = x1 - x0; let px0 = x0, py0 = y0;
  for (let i = 1; i <= n; i++) { const u = i / n, j = i === n ? 0 : (hash(seed + i * 3.7) - 0.5) * 2 * amp, X = x0 + (x1 - x0) * u + nx * j, Y = y0 + (y1 - y0) * u + ny * j; seg(px0, py0, X, Y, 2.4, c, a * 0.6); seg(px0, py0, X, Y, 1, mix(c, WHITE, 0.6), a); px0 = X; py0 = Y; }
}
const at = (pts, i) => pts[((i % pts.length) + pts.length) % pts.length];

// ------------------------------------------------------------------ the gems' patterns
// (e: the gem's entry { c1, c2, t (grade 0..4), n (how many of it) }, socks: its sockets, pts: bright spots of the piece, A: the piece's spots, s: seed)
const pw = (e) => Math.min(1.6, 0.55 + e.t * 0.16 + (e.n - 1) * 0.12);
const PATTERNS = {
  embers(e, socks, pts, A, s, t) { const n = Math.min(9, 3 + e.t * 2); for (let i = 0; i < n; i++) { const u = fr(t * (0.45 + hash(s + i) * 0.4) + hash(s + i * 7)), p = at(pts, i * 3 + Math.floor(t * 0.4 + i)), X = wx(p[0], p[1]) + Math.sin(u * 7 + i * 2) * 5, Y = wy(p[0], p[1]) - u * (20 + e.t * 5); dot(X, Y, u < 0.5 ? 2 : 1.3, mix(e.c2, e.c1, u), (1 - u) * 1.1); if (i % 3 === 0 && u < 0.2) glint(X, Y, 0.4, e.c2, 0.8); } },
  snow(e, socks, pts, A, s, t) { const n = 3 + e.t + e.n, P = px(); for (let i = 0; i < n; i++) { const u = fr(t * 0.28 + hash(s + i * 5)), p = at(pts, i * 2 + 1), X = wx(p[0], p[1]) + Math.sin(u * 5 + i) * 8, Y = wy(p[0], p[1]) - 6 + u * 30, big = (i & 1) === 0; spr(big ? P.flake : P.star[0], X, Y, big ? 7 : 3, big ? 7 : 3, mix(e.c2, WHITE, 0.4), Math.sin(u * Math.PI) * 0.95); } for (let i = 0; i < 2 + (e.t >> 1); i++) { const p = at(pts, i * 4 + 2), k = Math.pow(Math.max(0, Math.sin(t * 1.9 + i * 2.3 + s * 9)), 12); if (k > 0.05) glint(wx(p[0], p[1]), wy(p[0], p[1]), k, e.c2, k); } },
  helix(e, socks, pts, A, s, t) {
    const L = A.line || [at(pts, 0), at(pts, 1)], x0 = wx(L[0][0], L[0][1]), y0 = wy(L[0][0], L[0][1]), x1 = wx(L[1][0], L[1][1]), y1 = wy(L[1][0], L[1][1]), len = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / len, ny = (x1 - x0) / len, r = Math.min(26, (A.line ? 5 : 7) + e.t + len * 0.06), n = 10 + e.t * 3;
    for (let k = 0; k < 2; k++) for (let i = 0; i < n; i++) { const u = fr(i / n + t * 0.16), q = u * (5 + len * 0.07) + t * 2.4 + k * Math.PI, z = Math.cos(q), o = Math.sin(q) * r * (0.6 + 0.4 * Math.sin(u * Math.PI)); dot(x0 + (x1 - x0) * u + nx * o, y0 + (y1 - y0) * u + ny * o, z > 0 ? 2.2 : 1.4, k ? e.c2 : e.c1, (z > 0 ? 1 : 0.35) * Math.sin(u * Math.PI)); } },
  arcs(e, socks, pts, A, s, t) {
    const P = socks.length > 1 ? socks : [socks[0], at(pts, 1), at(pts, 3)], f = Math.floor(t * 12), gate = hash(f + s * 91) < 0.4 + e.t * 0.09;
    if (gate) { const i = Math.floor(hash(f * 1.7 + s) * P.length), a = at(P, i), b = hash(f * 2.3 + s) < 0.5 ? at(P, i + 1) : at(pts, Math.floor(hash(f + s * 3) * pts.length)); if (a && b && Math.hypot(a[0] - b[0], a[1] - b[1]) < (A.line ? 60 : 20)) { bolt(wx(a[0], a[1]), wy(a[0], a[1]), wx(b[0], b[1]), wy(b[0], b[1]), e.c1, 0.9, f + s * 57, 0.14); glint(wx(b[0], b[1]), wy(b[0], b[1]), 0.6, e.c2, 0.9); } }
    if (e.t >= 2 && hash(f + s * 13) < 0.16 + e.t * 0.04) { const p = at(pts, Math.floor(hash(f * 3.1 + s) * pts.length)), g = hash(f * 5.3) * TAU, l = 8 + e.t * 2, X = wx(p[0], p[1]), Y = wy(p[0], p[1]); bolt(X, Y, X + Math.cos(g) * l, Y + Math.sin(g) * l, e.c1, 0.7, f * 2 + s, 0.3); } },
  orbit(e, socks, pts, A, s, t) { const P = px(), c = A.c, n = 2 + e.n + (e.t >> 1), rx = A.rx + 7, ry = Math.max(5, A.rx * 0.34); for (let i = 0; i < n; i++) { const q = t * (1.1 + e.t * 0.12) + i / n * TAU, z = Math.sin(q), X = wx(c[0], c[1]) + Math.cos(q) * rx, Y = wy(c[0], c[1]) + z * ry; spr(P.dia, X, Y, z > 0 ? 5 : 4, z > 0 ? 7 : 5.5, mix(e.c1, e.c2, 0.5 + 0.5 * z), z > 0 ? 1 : 0.45); if (z > 0) dot(X - 0.5, Y - 1, 1, WHITE, 0.9); for (let k = 1; k < 4; k++) { const w = q - k * 0.13; dot(X - Math.cos(q) * rx + Math.cos(w) * rx, Y - z * ry + Math.sin(w) * ry, 1.2, e.c1, (z > 0 ? 0.6 : 0.3) * (1 - k / 4)); } } },
  burst(e, socks, pts, A, s, t) { const n = Math.min(3, 1 + (e.t >> 1)); for (let i = 0; i < n; i++) { const cyc = t * (0.5 + e.t * 0.06) + hash(s + i * 3), u = fr(cyc), p = i < e.n ? at(socks, i) : at(pts, i + Math.floor(cyc) * 3); if (u > 0.34) continue; const k = Math.sin(u / 0.34 * Math.PI), X = wx(p[0], p[1]), Y = wy(p[0], p[1]), l = Math.min(13, 6 + e.t * 1.8) * k; seg(X - l, Y, X + l, Y, 1, mix(e.c1, WHITE, 0.5), k * 0.9); seg(X, Y - l, X, Y + l, 1, mix(e.c1, WHITE, 0.5), k * 0.9); if (e.t >= 3) { const d = l * 0.5; seg(X - d, Y - d, X + d, Y + d, 1, e.c1, k * 0.7); seg(X - d, Y + d, X + d, Y - d, 1, e.c1, k * 0.7); } glint(X, Y, k, WHITE, k); spr(SHAPES.glow, X, Y, l * 1.6, l * 1.6, e.c1, k * 0.35); } },
  chase(e, socks, pts, A, s, t) { const n = pts.length; if (n < 2) return; const sp = t * (1.6 + e.t * 0.3), tail = 7 + e.t * 2; for (let k = 0; k < tail; k++) { const q = sp - k * 0.12, i = Math.floor(q), u = q - i, a = at(pts, i), b = at(pts, i + 1), f = 1 - k / tail, X = wx(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u), Y = wy(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u), c = hueRgb(fr(t * 0.25 + k * 0.06)); if (!k) glint(X, Y, 0.9, mix(c, WHITE, 0.4), 1); else dot(X, Y, f > 0.5 ? 2.2 : 1.3, c, f); } for (let i = 0; i < n; i++) { const k = Math.pow(Math.max(0, Math.sin(t * 2.2 - i * 1.1)), 8); if (k > 0.05) glint(wx(pts[i][0], pts[i][1]), wy(pts[i][0], pts[i][1]), k * 0.55, hueRgb(fr(i / n + t * 0.2)), k); } },
  smoke(e, socks, pts, A, s, t) { const n = Math.min(7, 4 + e.t); for (let i = 0; i < n; i++) { const u = fr(t * 0.32 + hash(s + i * 4)), p = at(pts, i * 2), X = wx(p[0], p[1]) + Math.sin(u * 4 + i * 2.1) * 7, Y = wy(p[0], p[1]) - u * (22 + e.t * 3), sz = 8 + u * 14; spr(SHAPES.smoke, X, Y, sz, sz, [0.05, 0.02, 0.09], Math.sin(u * Math.PI) * 0.5, 0); if (i % 2) dot(X, Y, 1.4, e.c2, Math.sin(u * Math.PI)); } },
  pulse(e, socks, pts, A, s, t) { const P = px(), b = fr(t * 0.541); for (let i = 0; i < Math.min(4, e.at ? e.at.length : 1); i++) { const p = at(socks, i), X = wx(p[0], p[1]), Y = wy(p[0], p[1]); for (const o of [0, 0.19]) { const u = fr(b - o); if (u < 0.4) { const k = u / 0.4, sz = 6 + k * (16 + e.t * 5); spr(P.ring, X, Y, sz, sz, e.c1, (1 - k) * 0.9); } } glint(X, Y, 0.3 + 0.5 * Math.max(0, Math.sin(b * TAU)), e.c2, 0.8); } for (let i = 0; i < 2 + e.t; i++) { const u = fr(t * 0.5 + hash(s + i * 9)), p = at(pts, i * 3), X = wx(p[0], p[1]), Y = wy(p[0], p[1]) + u * u * 26; spr(G.rd.atlas.white, X, Y, 1.4, 2.6, e.c1, (1 - u) * 0.9); } },
  constel(e, socks, pts, A, s, t) { const n = Math.min(pts.length, 4 + e.t), on = fr(t * 0.2) * (n + 2); for (let i = 0; i < n; i++) { const a = pts[i], b = at(pts, i + 1), X = wx(a[0], a[1]), Y = wy(a[0], a[1]), k = 0.45 + 0.55 * Math.sin(t * (1.3 + hash(i + s)) + i * 2); if (i < n - 1 && Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) < 46) seg(X, Y, wx(b[0], b[1]), wy(b[0], b[1]), 0.9, mix(e.c1, e.c2, 0.4), clamp(on - i, 0, 1) * clamp((n + 2 - on) * 1.5, 0, 1) * 0.75); glint(X, Y, 0.25 + k * 0.5, mix(e.c2, WHITE, 0.3), 0.5 + 0.5 * k); } },
  flare(e, socks, pts, A, s, t) { const n = 2 + (e.t >> 1); for (let i = 0; i < n; i++) { const u = fr(t * 0.42 + i / n + hash(s + i)), a = at(pts, i * 2), b = at(pts, i * 2 + 3), x0 = wx(a[0], a[1]), y0 = wy(a[0], a[1]), dx = clamp(wx(b[0], b[1]) - x0, -11, 11), dy = clamp(wy(b[0], b[1]) - y0, -9, 9), h = Math.sin(u * Math.PI) * (5 + e.t * 1.6), m = 7; let lx = x0, ly = y0; for (let k = 1; k <= m; k++) { const v = k / m, X = x0 + dx * v + (A.out || 0) * h * Math.sin(v * Math.PI) * 0.6, Y = y0 + dy * v - h * Math.sin(v * Math.PI); seg(lx, ly, X, Y, 2.6, e.c1, Math.sin(u * Math.PI) * 0.45); seg(lx, ly, X, Y, 1, e.c2, Math.sin(u * Math.PI)); lx = X; ly = Y; } } },
  bubbles(e, socks, pts, A, s, t) { const P = px(), n = 4 + (e.t >> 1); for (let i = 0; i < n; i++) { const u = fr(t * 0.36 + hash(s + i * 6)), p = at(pts, i * 2 + 1), X = wx(p[0], p[1]) + Math.sin(u * 8 + i) * 3, Y = wy(p[0], p[1]) - u * 24, sz = 3 + hash(i + s) * 3; if (u > 0.88) glint(X, Y, 0.5, e.c2, 1); else { spr(P.ring, X, Y, sz, sz, i & 1 ? e.c1 : e.c2, 0.85); dot(X - sz * 0.2, Y - sz * 0.2, 1, WHITE, 0.7); } } },
};
// Velscour's worn effects (data/gear.js GEAR_FX): its emitters
const EMIT = {
  mote: (p, i, u, c) => glint(wx(p[0], p[1]) + Math.sin(u * 6 + i) * 4, wy(p[0], p[1]) - u * 16, Math.sin(u * Math.PI) * 0.5, c, Math.sin(u * Math.PI) * 0.9),
  ember: (p, i, u, c) => dot(wx(p[0], p[1]) + Math.sin(u * 7 + i) * 5, wy(p[0], p[1]) - u * 26, 1.8 - u, mix([1, 0.9, 0.5], c, u), 1 - u),
  spark: (p, i, u, c) => { if (u < 0.3) { const g = hash(i * 7.7) * TAU, r = u * 40; dot(wx(p[0], p[1]) + Math.cos(g) * r, wy(p[0], p[1]) + Math.sin(g) * r, 1.4, mix(WHITE, c, u * 3), 1 - u * 3); } },
  frost: (p, i, u, c) => spr(px().flake, wx(p[0], p[1]) + Math.sin(u * 4 + i) * 6, wy(p[0], p[1]) + u * 20, 5, 5, c, Math.sin(u * Math.PI) * 0.8),
  smoke: (p, i, u) => spr(SHAPES.smoke, wx(p[0], p[1]) + Math.sin(u * 4 + i) * 5, wy(p[0], p[1]) - u * 20, 8 + u * 12, 8 + u * 12, [0.06, 0.03, 0.1], Math.sin(u * Math.PI) * 0.4, 0),
  flame: (p, i, u, c) => spr(SHAPES.flame, wx(p[0], p[1]), wy(p[0], p[1]) - u * 18, 7 * (1 - u), 12 * (1 - u), mix([1, 0.85, 0.4], c, u), (1 - u) * 0.55),
  rune: (p, i, u, c) => spr(px().cross, wx(p[0], p[1]) + Math.sin(i) * 9, wy(p[0], p[1]) - u * 22, 7, 7, c, Math.sin(u * Math.PI) * 0.8),
};

// ------------------------------------------------------------------ drawing
function box(e, slot) {
  const c = CH[slot], P = e.parts && e.parts[c], A = e.spots && e.spots[slot]; if (!A) return null;
  if (A.c === undefined) { if (P) { A.c = [P.x + P.w / 2, P.y + P.h / 2]; A.rx = Math.min(34, Math.max(8, (P.w - 44) / 2)); A.out = A.c[0] < 64 ? -1 : 1; } else { A.c = A.sock[0] || [64, 120]; A.rx = 8; A.out = 1; } if (!A.pts.length) A.pts = A.sock.length ? A.sock : [A.c]; }
  return A;
}
const ground = (a) => (a.body.plat ? a.body.y : null);

/** Behind the figure: the auras outside its gear, the ring at its feet, the far half of what orbits it. */
export function blingBack(rd, a, sp, M, lift) {
  const lv = level(a); if (!lv || !sp.spots) return; const S = blingOf(a); if (!S.any) return;
  R = rd; MX = M; SP = sp; guard = false; const sh = share(a), slim = thin(a); AL = shown(a) * sh; const t = G.time + a._blS * 40, b = a.body, gy = ground(a);
  if (S.rank >= 2 && gy != null && lv > 1 && !slim) {
    const w = 74 + S.rank * 12, k = 0.75 + 0.25 * Math.sin(t * 2); spr(SHAPES.glow, b.x, gy, w * 1.2, w * 0.3, S.col, 0.2 * k, 0.5); spr(SHAPES.wave, b.x, gy, w, w * 0.24, S.col, 0.32 * k, 0.5);
    if (S.rank >= 3 || (S.fx && S.fx.ring)) { const m = SM, w2 = w * 0.86, q = t * 0.5; m[0] = Math.cos(q) * w2; m[1] = Math.sin(q) * w2 * 0.22; m[2] = -Math.sin(q) * w2; m[3] = Math.cos(q) * w2 * 0.22; m[4] = b.x; m[5] = gy; T4[0] = S.col2[0]; T4[1] = S.col2[1]; T4[2] = S.col2[2]; T4[3] = 0.4 * AL; rd.affine(SHAPES.rune, m, -0.5, -0.5, 1, 1, T4, null, 1); }
    if (S.rank >= 4) for (let i = 0; i < 5 + S.rank; i++) { const u = fr(t * 0.35 + hash(i + a._blS)), X = b.x + (hash(i * 3.3) - 0.5) * w, H = 30 + hash(i) * 40; spr(SHAPES.pillar, X, gy - 8 - u * 60 - H * 0.2, 4 + hash(i * 5) * 4, H, i & 1 ? S.col : S.col2, Math.sin(u * Math.PI) * 0.3, 0.6); }
  }
  if (S.asc >= 2 && gy != null && lv > 1 && !slim) { const q = -t * 0.8, w = 96, m = SM; m[0] = Math.cos(q) * w; m[1] = Math.sin(q) * w * 0.22; m[2] = -Math.sin(q) * w; m[3] = Math.cos(q) * w * 0.22; m[4] = b.x; m[5] = gy; T4[0] = 1; T4[1] = 0.85; T4[2] = 0.4; T4[3] = Math.min(1, 0.95 * AL); rd.affine(SHAPES.rune, m, -0.5, -0.5, 1, 1, T4, null, 1); for (let i = 0; i < 6; i++) { const u = fr(t * 0.5 + i / 6); dot(b.x + (hash(i * 9) - 0.5) * 70, gy - u * 34, 2, GOLD, 1 - u); } }
  if (S.rank >= 5 && lv > 1 && !slim) {        // Ascended: rays turning behind the shoulders
    const c = sp.spots.neck, X = wx(c[0], c[1] + 8), Y = wy(c[0], c[1] + 8); spr(SHAPES.glow, X, Y, 120, 120, S.col, 0.22 + 0.04 * Math.sin(t * 2.4), 0.4);
    const fl = Math.sin(t * 1.8) * 0.1, P = px();
    for (const side of [-1, 1]) for (let i = 0; i < 7; i++) {          // seven feathers a side, stepped on the pixel grid, shortest at the hip
      const up = 1 - i / 6, q = -0.1 - up * 1.2 - fl * (0.4 + up), len = 26 + up * 34, col = i & 1 ? S.col : S.col2, rx = X + side * 5, ry = Y - 4 + i * 4;
      for (let d = 8; d < len; d += 3) { const f = d / len, z = q + f * 0.55, a = (1 - f * 0.65) * 0.8, w = Math.round(6 * Math.sin((0.2 + f * 0.8) * Math.PI)) + 2; spr(G.rd.atlas.white, Math.round(rx + side * Math.cos(z) * d), Math.round(ry + Math.sin(z) * d), 4, w, mix(WHITE, col, 0.45 + f * 0.55), a, 0.35); }
      const z = q + 0.55; if (Math.sin(t * 2.2 + i * 1.7 + side) > 0.75) spr(P.star[1], rx + side * Math.cos(z) * len, ry + Math.sin(z) * len, 5, 5, WHITE, 0.9);
    }
  }
  for (const L of S.layers) { const P = sp.parts && sp.parts[L.ch]; if (P && !L.skinOnly) rd.bling(P.r, M, P.x - sp.ax, P.y - sp.ay, P.w, P.h, L.A, L.out * AL * (lv > 1 ? 1 : 0.6), L.B, a._blS, L.kind | (PART.back << 5) | (L.ch << 7) | (clamp(Math.round(L.lv), 0, 15) << 10)); }
  orbs(a, S, t, false, lv);
  if (lv > 1 && !slim && (S.rank >= 1 && a.isPlayer || S.rank >= 4)) light(b.x, a.cy, 120 + S.rank * 34, S.col, 0.05 + S.rank * 0.025);
}
/** Over the figure: what shines on the gear itself, and every sparkle. */
export function blingFront(rd, a, sp, M, lift) {
  const lv = level(a); if (!lv || !sp.spots) return; const S = blingOf(a); if (!S.any) return;
  R = rd; MX = M; SP = sp; const sh = share(a), slim = thin(a), hc = sp.spots.headC; HX = wx(hc[0], hc[1]); HY = wy(hc[0], hc[1]); guard = true; AL = shown(a) * Math.max(0.5, sh); const t = G.time + a._blS * 40, b = a.body;
  for (const L of S.layers) {
    const P = sp.parts && sp.parts[L.ch]; if (!P) continue; const code = L.kind | (L.ch << 7) | (clamp(Math.round(L.lv), 0, 15) << 10), al = L.a * AL;
    if (!L.outOnly) rd.bling(P.r, M, P.x - sp.ax, P.y - sp.ay, P.w, P.h, L.A, al * (lv > 1 ? 1 : 0.6), L.B, a._blS, code | (PART.skin << 5));
    if (L.ch < 2 && !L.skinOnly && !slim) rd.bling(P.r, M, P.x - sp.ax, P.y - sp.ay, P.w, P.h, L.A, L.out * AL, L.B, a._blS, code | (PART.front << 5));      // a weapon lights the arm that holds it
  }
  if (lv < 2 || !near(a)) return;
  AL = shown(a) * sh; if (slim) { jewels(S, sp, t); return; }
  const few = G.settings.quality < 1 && !a.isPlayer;
  for (const e of S.spark) { const A = box(sp, e.slot); if (!A || few) continue; const socks = e.at.map(i => A.sock[i]).filter(Boolean); AL = shown(a) * sh * pw(e) * S.sparkK; PATTERNS[e.pat](e, socks.length ? socks : A.pts, A.pts, A, hash(e.at[0] + e.slot.length * 3.1 + a._blS), t); }
  AL = shown(a) * sh;
  // every stone catches the light now and then
  for (const e of S.spark) { const A = box(sp, e.slot); if (!A) continue; for (const i of e.at) { const p = A.sock[i]; if (!p) continue; const k = Math.pow(Math.max(0, Math.sin(t * (1.2 + e.t * 0.1) + i * 2.1 + e.slot.length)), 10); if (k > 0.06) glint(wx(p[0], p[1]), wy(p[0], p[1]), k * (0.4 + e.t * 0.13), mix(e.c2, WHITE, 0.5), k); } }
  // tempering: +9 sparks, +11 circling motes, +15 a slow star over the piece
  for (const p of S.plus) {
    const A = box(sp, p.slot); if (!A || (p.slot !== 'weapon' && p.slot !== 'offhand' && p.slot !== 'head')) continue; const n = Math.min(4, p.p - 7);
    for (let i = 0; i < n; i++) { const c = Math.floor(t * 0.9 + hash(i)), u = fr(t * 0.9 + hash(i)), q = at(A.pts, Math.floor(hash(i * 3 + c) * 99)); if (u < 0.4) glint(wx(q[0], q[1]), wy(q[0], q[1]), Math.sin(u / 0.4 * Math.PI) * 0.75, p.c1, Math.sin(u / 0.4 * Math.PI)); }
    if (p.p >= 13) { const f = Math.floor(t * 10), L = A.pts; for (let i = 0; i < 2; i++) { const q = L[Math.floor(hash(f + i * 17 + p.slot.length) * L.length)], g = (i ? -1 : 1) * (0.2 + hash(f * 3 + i) * 1.1) - Math.PI / 2, l = 11 + hash(f + i) * 7; if (q) { const X = wx(q[0], q[1]), Y = wy(q[0], q[1]); bolt(X, Y, X + Math.cos(g) * l, Y + Math.sin(g) * l, p.c1, 1, f * 3 + i, 0.22); glint(X, Y, 0.4, p.c1, 1); } } }
    if (p.p >= 11) for (let i = 0; i < 3; i++) { const q = t * 2 + i / 3 * TAU + p.slot.length, X = wx(A.c[0], A.c[1]) + Math.cos(q) * (A.rx + 5), Y = wy(A.c[0], A.c[1]) + Math.sin(q) * (A.rx + 5) * 0.45; dot(X, Y, 2, p.c1, 0.9); dot(X, Y, 1, WHITE, 1); }
  }
  jewels(S, sp, t);
  if (S.fx && S.fx.parts && !few) { const pts = sp.spots.body.pts; if (pts.length) for (const q of S.fx.parts) { const n = Math.min(9, Math.ceil(q.rate / 3)), f = EMIT[q.kind]; if (f) for (let i = 0; i < n; i++) f(at(pts, i * 5 + 1), i, fr(t * 0.55 + hash(i * 2.7 + q.rate)), S.fxCol); } }
  orbs(a, S, t, true, lv);
  guard = false;
  if (S.rank >= 4) {                  // a crown of shards over the head (Transcendent), a broken halo behind it (Ascended)
    const P = px(), c = sp.spots.headC, X = wx(c[0], c[1]), Y = wy(c[0], c[1]) - 38 + Math.sin(t * 1.6) * 1.5, n = S.rank >= 5 ? 9 : 6;
    for (let i = 0; i < n; i++) { const q = t * 0.8 + i / n * TAU, z = Math.sin(q); spr(P.dia, X + Math.cos(q) * 17, Y + z * 4 - Math.abs(Math.cos(i * 2)) * 2, 4 + z, 6 + z * 1.5, i & 1 ? S.col : S.col2, 0.7 + 0.3 * z); }
    if (S.rank >= 5) { spr(SHAPES.ring, X, Y + 1, 46, 15, S.col2, 0.65); glint(X, Y - 8, 0.6 + 0.4 * Math.sin(t * 3), mix(S.col, WHITE, 0.6), 1); }
  }
  if (S.rank >= 1 && b.plat && Math.abs(b.vx) > 60 && !G.paused) { const n = Math.floor(G.time * (5 + S.rank * 3)); if (a._blN !== n) { a._blN = n; G.parts.add({ shape: S.rank > 2 && n % 3 === 0 ? 'star' : 'mote', x: b.x - b.face * 10 + (hash(n) - 0.5) * 16, y: b.y - 3 - hash(n * 3) * 8, vy: -14 - hash(n * 5) * 24, life: 0.45 + S.rank * 0.12, size: 6 + S.rank * 1.6, size2: 2, col: n & 1 ? S.col : S.col2, a: 0.8, spin: 2, front: false }); } }
}
const near = (a) => a.isPlayer || Math.abs(a.x - G.cam.cx) < G.cam.viewW * 0.62;
/** Orbiting lights: the radiance's own from Resplendent up, and the armour's (GEAR_FX orbs). Drawn in two halves, round the figure. */
function orbs(a, S, t, front, lv) {
  if (lv < 2 || !near(a)) return; const o = S.fx && S.fx.orbs, c0 = SP.spots.body.c || [64, 130], X = wx(c0[0], 132), Y = wy(c0[0], 132);
  const go = (n, r, spd, sz, pat, trail, col) => { for (let i = 0; i < n; i++) for (let k = trail ? 5 : 0; k >= 0; k--) {
    const dir = pat === 'double' && i % 2 ? -1 : 1, q = (t - k * 0.045) * spd * dir + i / n * TAU, z = Math.sin(q); if ((z > 0) !== front) continue;
    let x = Math.cos(q) * r, y = z * r * 0.3; if (pat === 'eight') { x = Math.sin(q) * r; y = Math.sin(q * 2) * r * 0.42; } else if (pat === 'wobble') y += Math.sin(q * 3 + i) * r * 0.3; else if (pat === 'double') y += (i % 2 ? 1 : -1) * r * 0.35;
    const f = 1 - k / 6; if (k) dot(X + x, Y + y, sz * 0.6 * f, col, 0.55 * f); else { spr(SHAPES.glow, X + x, Y + y, sz * 4.5, sz * 4.5, col, 0.7); dot(X + x, Y + y, sz * 0.8, mix(col, WHITE, 0.7), 1); } } };
  if (o) go(o.n, 62 * o.r * 0.82, o.speed, o.size * 0.9, o.pattern, o.trail, S.fxCol);
  if (S.rank >= 3) go(S.rank >= 5 ? 6 : S.rank, 50, 1.7, 3, S.rank >= 5 ? 'double' : 'wobble', true, S.col2);
}
/** Rings on the fists, bracelets round the wrists, a pendant at the neck, stones at the ears. */
function jewels(S, sp, t) {
  const Q = sp.spots; let nr = 0;
  for (const j of S.jewels) {
    const on = (p, o) => { const k = Math.pow(Math.max(0, Math.sin(t * 1.7 + o)), 8), X = wx(p[0], p[1]), Y = wy(p[0], p[1]); dot(X, Y, j.t >= 2 || j.w > 4 ? 2 : 1.4, j.c1, 0.95); if (k > 0.05) glint(X, Y, k * (0.35 + Math.max(0, j.t) * 0.13 + j.ench * 0.08), mix(j.c2, WHITE, 0.4), k); return [X, Y]; };
    if (j.slot === 'amulet') { const n = Q.neck, [X, Y] = on([n[0], n[1] + 7], 0); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) dot(wx(n[0] + s * (6 - i * 2), n[1] + 1 + i * 2), wy(n[0] + s * (6 - i * 2), n[1] + 1 + i * 2), 1, mix(GOLD, j.c1, 0.3), 0.75); if (j.t >= 1 || j.ench) spr(SHAPES.glow, X, Y, 16 + j.t * 3, 16 + j.t * 3, j.c1, 0.3 + 0.12 * Math.sin(t * 2.6)); }
    else if (j.slot.startsWith('earring')) { const e = Q.ears[j.slot === 'earring' ? 0 : 1], [X, Y] = on([e[0], e[1] + Math.sin(t * 2.6) * 0.6], 1.6 + nr); if (j.t >= 2) for (let i = 0; i < 2 + j.ench; i++) { const u = fr(t * 0.6 + i / (2 + j.ench)); dot(X, Y + u * 12, 1.2, j.c2, 1 - u); } }
    else if (j.slot.startsWith('bracelet')) { const w = Q.wrists[j.slot === 'bracelet' ? 0 : 1], X = wx(w[0], w[1]), Y = wy(w[0], w[1]), n = 8 + Math.max(0, j.t) * 2; for (let i = 0; i < n; i++) { const q = t * 2.2 + i / n * TAU, z = Math.sin(q); dot(X + Math.cos(q) * 6.5, Y + z * 2.2, z > 0 ? 1.6 : 1, i % 3 ? j.c1 : j.c2, (z > 0 ? 0.95 : 0.35) * (i % 2 || j.t > 0 ? 1 : 0.4)); } }
    else { const f = Q.fists[nr < 2 ? 0 : 1], o = nr % 2 ? 2 : -2; on([f[0] + o, f[1] + 1], nr * 1.3); if (j.ench) { const q = t * 3 + nr; dot(wx(f[0], f[1]) + Math.cos(q) * 8, wy(f[0], f[1]) + Math.sin(q) * 5, 1.6, j.c2, 0.9); } nr++; }
  }
}
