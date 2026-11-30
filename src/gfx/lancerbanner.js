// The Lancer's war banner, after Velscour's src/gfx/lancerbanner.js: a verlet cloth pinned to the crossbar of a pole on
// his back, dragged by his movement (air drag, inertia, a flutter that grows with speed). It unrolls with his Valor
// (game/sigs.js, Rally the Order) and blazes when full. The physics and the shading are Velscour's, in Velscour's px;
// what differs is the projection (side view) and the drawing: the grid is rasterised on the CPU as textured triangles
// into an atlas slot, so it is an ordinary sprite (light tint, outline, alpha, draw order) and works without 3D too.
// Art: assets/fx/lancer/banner_skin.png (48x96) and banner_pole.png (64x200), Velscour's, as they are. A Lancer who has
// been to the Banner Studio (ui/win_banner.js, hero.data.banner) flies a skin from gfx/bannergen.js (Velscour's, copied);
// `banner = { skin: id }` is one of the painted banners (data/banners.js), chosen on the Hero sheet.
// Physics frame, in Velscour px (a hero is 60 tall): a = screen right, b = toward the viewer, h = up. Screen y = b / 2 - h.
import { G, clamp } from '../state.js';
import { asset } from '../core/paths.js';
import { BANNERS, BANNER_IX, BANNER_SHEET, BANNER_COLS } from '../data/banners.js';
import { SlotPool } from '../gpu/atlas.js';
import { SHAPES } from './fx.js';
import { outlineOf } from './beasts3d.js';
import { getBannerSkin, getBannerRoll, bannerKey, BANNER_SHAPES, BANNER_COLORS, BANNER_PATTERNS, PATTERN_COLORS, BANNER_EMBLEMS, EMBLEM_COLORS } from './bannergen.js';

export const BANNER = Object.freeze({
  texel: 2,                       // texels per Velscour px for both images
  skin: { w: 48, h: 96 },         // texels; 24 x 48 px
  pole: { w: 64, h: 200, ax: 32, ay: 200, barY: 24 },
  cols: 5, rows: 9,               // mesh nodes: 4 x 8 quads, grid lines every 12 texels in the skin
  mount: 26, back: 4,             // the pole rises 26 px above his feet, behind him
});
const C = BANNER.cols, R = BANNER.rows, T = BANNER.texel, PO = BANNER.pole, N = C * R;
const CW = BANNER.skin.w / T, CH = BANNER.skin.h / T, BAR = (PO.ay - PO.barY) / T;
const GRAV = 900, DRAG = 2.6, STEP = 1 / 60, ITER = 6, VIEW = [0, 2 / Math.sqrt(5), 1 / Math.sqrt(5)];
const LIGHT = (() => { const l = [-0.5, 0.6, 0.8], n = Math.hypot(...l); return l.map((v) => v / n); })();
const K = 100 / 60, RES = 2, S = K * RES;                                // world units per Velscour px; slot px per world unit
const SW = 480, SH = 448, OX = SW / 2, OY = SH - 10;                     // a slot, and where his feet are in it
const BEHIND = 4;                                                        // the mount stands this far (px) behind his middle

// ------------------------------------------------------------------ art
const art = { skin: null, pole: null, loading: false };
function pixels(src, w, h) {
  const c = new OffscreenCanvas(w, h), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(src, 0, 0);
  return { w, h, px: g.getImageData(0, 0, w, h).data };
}
/** The rolled-up part of the cloth: the skin's average opaque colour, darkened. */
function rollOf(im) { let r = 0, g = 0, b = 0, n = 0; const d = im.px; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 128) { r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; } return n ? [r / n * 0.6, g / n * 0.6, b / n * 0.6] : [28, 52, 112]; }
export function preloadBanner() {
  if (art.loading) return art; art.loading = true;
  for (const k of ['skin', 'pole']) G.rd.atlas.bitmap(asset(`fx/lancer/banner_${k}.png`)).then((bm) => { const im = pixels(bm, bm.width, bm.height); if (k === 'skin') im.roll = rollOf(im); art[k] = im; }).catch((e) => console.warn('lancer banner', e.message));
  G.rd.atlas.bitmap(asset(BANNER_SHEET)).then((bm) => createImageBitmap(bm)).then((bm) => { art.sheet = bm; }).catch((e) => console.warn('lancer banners', e.message));
  return art;
}
const cuts = new Map();
/** One painted banner off the sheet (the Order's V until it has loaded). */
function painted(id) {
  const i = BANNER_IX[id]; if (!i || !art.sheet) return art.skin;
  let s = cuts.get(i);
  if (!s) { const { w, h } = BANNER.skin, c = new OffscreenCanvas(w, h); c.getContext('2d').drawImage(art.sheet, (i % BANNER_COLS) * w, Math.floor(i / BANNER_COLS) * h, w, h, 0, 0, w, h); s = pixels(c, w, h); s.roll = rollOf(s); cuts.set(i, s); }
  return s;
}
const made = new Map();
/** The skin of a design from the Banner Studio. */
function skinOf(cfg) {
  if (!cfg) return art.skin; if (cfg.skin) return painted(cfg.skin);
  const k = bannerKey(cfg); let s = made.get(k);
  if (!s) {
    const c = getBannerSkin(cfg), hex = getBannerRoll(cfg);
    s = pixels(c, c.width, c.height); s.roll = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    made.set(k, s); if (made.size > 64) made.delete(made.keys().next().value);
  }
  return s;
}
/** Your own design; a stranger's comes from the name (most fly a painted banner, some the Order's V or a design of their own). */
export function designOf(a) {
  if (a.isPlayer || a.data.banner) return a.data.banner || null;
  if (a._ban !== undefined) return a._ban;
  let s = 7; for (const ch of a.name || '') s = (s * 31 + ch.charCodeAt(0)) >>> 0;
  const r = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }, of = (o) => { const k = Object.keys(o); return k[(r() * k.length) | 0]; };
  const t = r(); if (t < 0.1) return (a._ban = null);
  if (t < 0.82) return (a._ban = { skin: BANNERS[1 + ((r() * (BANNERS.length - 1)) | 0)].id });
  const d = { shape: of(BANNER_SHAPES), color: of(BANNER_COLORS), pattern: of(BANNER_PATTERNS), patternColor: of(PATTERN_COLORS), emblem: of(BANNER_EMBLEMS), emblemColor: of(EMBLEM_COLORS) };
  if (d.color === 'obsidian' && d.emblemColor === 'obsidian') d.emblemColor = 'gold';
  return (a._ban = d);
}

// ------------------------------------------------------------------ the cloth (Velscour's)
/** Where crossbar node i sits, for a pole leaning th radians (screen clockwise). */
function pin(m, th, i, out) {
  const dx = (i / (C - 1) - 0.5) * CW, cs = Math.cos(th), sn = Math.sin(th);
  out[0] = m[0] + dx * cs + BAR * sn; out[1] = m[1] + 1.5; out[2] = m[2] + BAR * cs - dx * sn;
  return out;
}
const LINKS = (() => {      // [i, j, kind, stiffness]; kind: 0 across, 1 down, 2 diagonal, 3 bend across, 4 bend down
  const L = [];
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
    const i = r * C + c;
    if (c < C - 1) L.push([i, i + 1, 0, 1]);
    if (r < R - 1) L.push([i, i + C, 1, 1]);
    if (c < C - 1 && r < R - 1) L.push([i, i + C + 1, 2, 0.3], [i + 1, i + C, 2, 0.3]);
    if (c < C - 2) L.push([i, i + 2, 3, 0.25]);
    if (r < R - 2) L.push([i, i + 2 * C, 4, 0.25]);
  }
  return L;
})();
const TRIS = (() => {
  const t = [];
  for (let r = 0; r < R - 1; r++) for (let c = 0; c < C - 1; c++) { const i = r * C + c; t.push({ v: [i, i + 1, i + C + 1], b: 0, key: 0, dark: 0 }, { v: [i, i + C + 1, i + C], b: 0, key: 0, dark: 0 }); }
  return t;
})();
const REST = new Float64Array(5), q = [0, 0, 0], mm = [0, 0, 0];
function build(m, unf) {
  const pos = new Float64Array(N * 3), old = new Float64Array(N * 3);
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) { pin(m, 0, c, q); const k = (r * C + c) * 3; pos[k] = old[k] = q[0]; pos[k + 1] = old[k + 1] = q[1]; pos[k + 2] = old[k + 2] = q[2] - (r / (R - 1)) * CH * unf; }
  return { pos, old, m: m.slice(), pm: m.slice(), th: 0, om: 0, va: 0, vh: 0, acc: 0, t: 0, unf };
}
/** Advance a banner: m = the shoulder mount [a, b, h], f = how unfurled (0..1, Valor), blaze = full Valor (a harder flutter). */
export function stepBanner(st, m, dt, f, blaze) {
  const target = 0.18 + 0.82 * f;
  let cl = st.cloth;
  if (!cl || Math.hypot(m[0] - cl.m[0], m[2] - cl.m[2]) > 80) cl = st.cloth = build(m, cl ? cl.unf : target);      // a portal or a blink: hang it fresh
  if (!(dt > 0)) return cl;
  { // his velocity, smoothed, and the pole's lean (a spring driven by his acceleration)
    const va = (m[0] - cl.m[0]) / dt, vh = (m[2] - cl.m[2]) / dt, k = Math.min(1, dt * 12), ova = cl.va;
    cl.va += (va - cl.va) * k; cl.vh += (vh - cl.vh) * k;
    cl.om += (-90 * cl.th - 9 * cl.om - (cl.va - ova) / dt * 0.0009) * dt; cl.th = clamp(cl.th + cl.om * dt, -0.14, 0.14);
  }
  cl.unf += (target - cl.unf) * Math.min(1, dt * 3);
  for (let i = 0; i < 3; i++) { cl.pm[i] = cl.m[i]; cl.m[i] = m[i]; }
  cl.acc = Math.min(cl.acc + dt, STEP * 4);
  const { pos, old } = cl, sp = Math.hypot(cl.va, cl.vh * 0.5);
  const sw = CW / (C - 1), sh = CH / (R - 1) * cl.unf; REST[0] = sw; REST[1] = sh; REST[2] = Math.hypot(sw, sh); REST[3] = sw * 2; REST[4] = sh * 2;
  const flut = (blaze ? 260 : 70) + sp * 1.1, freq = blaze ? 11 : 6 + sp * 0.02;
  const ceil = m[2] + BAR + 10, hr = 8, hh = m[2] - BANNER.mount + 58, cx = m[0] + (st.face || 1) * BEHIND, cy = m[1] + BANNER.back, floor = m[2] - BANNER.mount + 2;
  let n = 0;
  while (cl.acc >= STEP && n < 4) {
    n++; cl.acc -= STEP; cl.t += STEP;
    const u = Math.min(1, n * STEP / Math.max(dt, STEP)); for (let i = 0; i < 3; i++) mm[i] = cl.pm[i] + (m[i] - cl.pm[i]) * u;
    for (let i = C; i < N; i++) { // free nodes: verlet with gravity, air drag and flutter
      const k = i * 3, r = (i / C) | 0, c = i % C, w = r / (R - 1);
      const vx = (pos[k] - old[k]) / STEP, vy = (pos[k + 1] - old[k + 1]) / STEP, vz = (pos[k + 2] - old[k + 2]) / STEP;
      const wave = Math.sin(cl.t * freq - r * 0.8 + c * 0.5) * flut * w;
      old[k] = pos[k]; old[k + 1] = pos[k + 1]; old[k + 2] = pos[k + 2];
      pos[k] += vx * STEP * 0.995 - DRAG * vx * STEP * STEP;
      pos[k + 1] += vy * STEP * 0.995 + (wave - DRAG * vy) * STEP * STEP;
      pos[k + 2] += vz * STEP * 0.995 + (-GRAV - DRAG * vz) * STEP * STEP;
    }
    for (let c = 0; c < C; c++) { pin(mm, cl.th, c, q); const k = c * 3; for (let i = 0; i < 3; i++) { old[k + i] = pos[k + i]; pos[k + i] = q[i]; } }
    for (let it = 0; it < ITER; it++) {
      for (const [i, j, kind, stiff] of LINKS) {
        const a = i * 3, b = j * 3, dx = pos[b] - pos[a], dy = pos[b + 1] - pos[a + 1], dz = pos[b + 2] - pos[a + 2];
        const d = Math.hypot(dx, dy, dz) || 1e-6, wi = i < C ? 0 : 1, wj = j < C ? 0 : 1, ws = wi + wj;
        if (!ws) continue;
        const g = ((d - REST[kind]) / d) * stiff / ws;
        pos[a] += dx * g * wi; pos[a + 1] += dy * g * wi; pos[a + 2] += dz * g * wi;
        pos[b] -= dx * g * wj; pos[b + 1] -= dy * g * wj; pos[b + 2] -= dz * g * wj;
      }
      for (let i = C; i < N; i++) { // keep out of his head and shoulders, and off the ground
        const k = i * 3;
        if (pos[k + 2] < hh) { const dx = pos[k] - cx, dy = pos[k + 1] - cy, d = Math.hypot(dx, dy); if (d < hr) { const e = d > 1e-3 ? hr / d : 0; if (e) { pos[k] = cx + dx * e; pos[k + 1] = cy + dy * e; } else pos[k + 1] = cy - hr; } }
        if (pos[k + 2] < floor) pos[k + 2] = floor;
        if (pos[k + 2] > ceil) pos[k + 2] = ceil;
      }
    }
  }
  for (let i = 0; i < pos.length; i++) if (!Number.isFinite(pos[i])) { st.cloth = build(m, target); break; }
  return st.cloth;
}

// ------------------------------------------------------------------ the raster
const BUF = new Uint8Array(SW * SH * 4), PX = new Uint32Array(BUF.buffer), X = new Float64Array(N), Y = new Float64Array(N);
const box = [0, 0, 0, 0];      // what the last raster touched: x0, y0, x1, y1
const touch = (x, y) => { if (x < box[0]) box[0] = x; if (y < box[1]) box[1] = y; if (x > box[2]) box[2] = x; if (y > box[3]) box[3] = y; };
const put = (x, y, r, g, b) => { PX[y * SW + x] = 0xff000000 | b << 16 | g << 8 | r; touch(x, y); };
function tri(t, sk, unf) {
  const [i0, i1, i2] = t.v, x0 = X[i0], y0 = Y[i0], x1 = X[i1], y1 = Y[i1], x2 = X[i2], y2 = Y[i2], den = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2);
  if (Math.abs(den) < 1e-6) return;
  const a = Math.max(0, Math.floor(Math.min(x0, x1, x2))), b = Math.min(SW - 1, Math.ceil(Math.max(x0, x1, x2))), c = Math.max(0, Math.floor(Math.min(y0, y1, y2))), d = Math.min(SH - 1, Math.ceil(Math.max(y0, y1, y2)));
  const u0 = (i0 % C) / (C - 1), u1 = (i1 % C) / (C - 1), u2 = (i2 % C) / (C - 1), v0 = ((i0 / C) | 0) / (R - 1), v1 = ((i1 / C) | 0) / (R - 1), v2 = ((i2 / C) | 0) / (R - 1);
  const k = 1 - t.dark, e = -0.02, px = sk.px, w = sk.w, h = sk.h;
  for (let y = c; y <= d; y++) for (let x = a; x <= b; x++) {
    const p = x + 0.5, r = y + 0.5, l0 = ((y1 - y2) * (p - x2) + (x2 - x1) * (r - y2)) / den, l1 = ((y2 - y0) * (p - x2) + (x0 - x2) * (r - y2)) / den, l2 = 1 - l0 - l1;
    if (l0 < e || l1 < e || l2 < e) continue;
    const tx = clamp(((l0 * u0 + l1 * u1 + l2 * u2) * w) | 0, 0, w - 1), ty = clamp(((l0 * v0 + l1 * v1 + l2 * v2) * unf * h) | 0, 0, h - 1), o = (ty * w + tx) * 4;
    if (px[o + 3] >= 128) put(x, y, px[o] * k, px[o + 1] * k, px[o + 2] * k + 12 * t.dark);
  }
}
function pole(cl, x, y) {
  const im = art.pole, cs = Math.cos(cl.th), sn = Math.sin(cl.th), k = T / S, r = PO.w / 2 / k + PO.h / k * Math.abs(sn) + 2;
  const a = Math.max(0, Math.floor(x - r)), b = Math.min(SW - 1, Math.ceil(x + r)), c = Math.max(0, Math.floor(y - PO.h / k - 8)), d = Math.min(SH - 1, Math.ceil(y + 8));
  for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) {
    const dx = i + 0.5 - x, dy = j + 0.5 - y, tx = Math.floor((dx * cs + dy * sn) * k + PO.ax), ty = Math.floor((-dx * sn + dy * cs) * k + PO.ay);
    if (tx < 0 || ty < 0 || tx >= im.w || ty >= im.h) continue;
    const o = (ty * im.w + tx) * 4; if (im.px[o + 3] >= 128) put(i, j, im.px[o], im.px[o + 1], im.px[o + 2]);
  }
}
/** The cloth still rolled up along the bottom edge: a lit line along its top, its underside in shade. */
function roll(col, half) {
  for (let s = 0; s < C - 1; s++) {
    const i = (R - 1) * C + s, x0 = X[i], y0 = Y[i], dx = X[i + 1] - x0, dy = Y[i + 1] - y0, L = dx * dx + dy * dy || 1e-6;
    const a = Math.max(0, Math.floor(Math.min(x0, x0 + dx) - half)), b = Math.min(SW - 1, Math.max(x0, x0 + dx) + half), c = Math.max(0, Math.floor(Math.min(y0, y0 + dy) - half)), d = Math.min(SH - 1, Math.max(y0, y0 + dy) + half);
    for (let y = c; y <= d; y++) for (let x = a; x <= b; x++) {
      const u = clamp(((x + 0.5 - x0) * dx + (y + 0.5 - y0) * dy) / L, 0, 1), ey = y + 0.5 - y0 - u * dy; if (Math.hypot(x + 0.5 - x0 - u * dx, ey) > half) continue;
      const along = (s + u) / (C - 1); if (along < 0.035 || along > 0.965) continue;      // (no wider than the cloth: its drawn edge is inset)
      const v = ey / half, hi = v > -0.6 && v < -0.25 ? 0.3 : 0, k = (v < -0.6 ? 1.25 : v < 0.3 ? 1.1 : v < 0.65 ? 0.75 : 0.5) * (1 - hi);
      put(x, y, Math.min(255, col[0] * k + 255 * hi), Math.min(255, col[1] * k + 255 * hi), Math.min(255, col[2] * k + 255 * hi));
    }
  }
}
function raster(cl, sk, feet) {
  const { pos, m } = cl;
  for (let i = 0; i < N; i++) { const k = i * 3; X[i] = OX + (pos[k] - feet[0]) * S; Y[i] = OY + ((pos[k + 1] - m[1]) / 2 - (pos[k + 2] - feet[1])) * S; }
  for (const t of TRIS) { // painter's order along the view, and a shade from the face normal
    const a = t.v[0] * 3, b = t.v[1] * 3, c = t.v[2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
    const facing = nx * VIEW[0] + ny * VIEW[1] + nz * VIEW[2], lit = Math.abs(nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]);
    t.dark = clamp(0.42 - lit * 0.42 + (facing < 0 ? 0.18 : 0), 0, 0.7);
    t.b = (pos[a + 1] + pos[b + 1] + pos[c + 1]) / 3; t.key = 2 * t.b + (pos[a + 2] + pos[b + 2] + pos[c + 2]) / 3;
  }
  TRIS.sort((u, v) => u.key - v.key);
  box[0] = SW; box[1] = SH; box[2] = -1; box[3] = -1;
  for (const t of TRIS) if (t.b < m[1]) tri(t, sk, cl.unf);
  pole(cl, OX + (m[0] - feet[0]) * S, OY - (m[2] - feet[1]) * S);
  for (const t of TRIS) if (t.b >= m[1]) tri(t, sk, cl.unf);
  if (cl.unf < 0.97) roll(sk.roll, 1.5 * S);
}

// ------------------------------------------------------------------ on his back
let pool = null; const worn = [];
function slotFor(st) {
  if (st.slot) return st.slot;
  for (let i = worn.length - 1; i >= 0; i--) if (G.frame - worn[i].used > 300) { pool.give(worn[i].slot); worn[i].slot = null; worn[i].cloth = null; worn.splice(i, 1); }
  if (worn.length >= 12) return null;
  pool = pool || new SlotPool(G.rd.atlas, SW, SH, 4);
  st.slot = pool.take(); if (!st.slot) return null;
  st.box = [0, 0, SW - 1, SH - 1]; worn.push(st); return st.slot;      // (a recycled slot: all of it is overwritten once)
}
const M = [1, 0, 0, 1, 0, 0], OT = [1, 1, 1, 0.9], OF = [0, 0, 0, 1], DX = [1, 0.7, 0, -0.7, -1, -0.7, 0, 0.7], DY = [0, 0.7, 1, 0.7, 0, -0.7, -1, -0.7], mt = [0, 0, 0], feet = [0, 0];
/** Called before a Lancer's body is drawn (gfx/draw.js). pose: { lift, rot, k (size), tint [r,g,b,a] }. */
export function drawLancerBanner(rd, a, pose) {
  preloadBanner(); if (!art.pole || !art.skin) return false;
  const b = a.body, st = a._banner || (a._banner = { cloth: null, slot: null, last: G.time, frame: -1, face: b.face < 0 ? -1 : 1 });
  const slot = slotFor(st); if (!slot) return false; st.used = G.frame;
  let f = a.isPlayer || a.inParty ? clamp((a.sig ? a.sig.n : 0) / 100, 0, 1) : st.f;
  if (f === undefined) { let s = 3; for (const ch of a.name || '') s = (s * 37 + ch.charCodeAt(0)) % 997; f = st.f = 0.62 + 0.36 * s / 997; }
  if (st.frame !== G.frame || !st.cloth) {
    const dt = clamp(G.time - st.last, 0, 0.1); st.last = G.time; st.frame = G.frame;
    st.face += ((b.face < 0 ? -1 : 1) - st.face) * Math.min(1, dt * 10);
    feet[0] = b.x / K; feet[1] = (pose.lift - b.y) / K;
    mt[0] = feet[0] - st.face * BEHIND; mt[1] = -BANNER.back; mt[2] = feet[1] + BANNER.mount;
    const cl = a.dead && st.cloth ? st.cloth : stepBanner(st, mt, dt, f, f >= 1);
    if (a.dead) { feet[0] = cl.m[0] + st.face * BEHIND; feet[1] = cl.m[2] - BANNER.mount; }      // (he falls with it: the cloth keeps its last shape)
    PX.fill(0); raster(cl, skinOf(designOf(a)), feet);
    const o = st.box, x0 = Math.min(o[0], box[0]), y0 = Math.min(o[1], box[1]), x1 = Math.max(o[2], box[2]), y1 = Math.max(o[3], box[3]);
    if (x1 >= x0) rd.device.queue.writeTexture({ texture: rd.atlas.tex, origin: [slot.x + x0, slot.y + y0, slot.layer] }, BUF, { offset: (y0 * SW + x0) * 4, bytesPerRow: SW * 4, rowsPerImage: SH }, [x1 - x0 + 1, y1 - y0 + 1]);
    for (let i = 0; i < 4; i++) o[i] = box[i];
  }
  const x = b.x, y = b.y - pose.lift, sc = pose.k, al = pose.tint[3], w = SW / RES, h = SH / RES, lx = -OX / RES, ly = -OY / RES;
  const rot = a.dead ? pose.rot : 0, cs = Math.cos(rot) * sc, sn = Math.sin(rot) * sc;
  M[0] = cs; M[1] = sn; M[2] = -sn; M[3] = cs; M[4] = x; M[5] = y;
  if (f >= 1 && !a.dead) { const gs = 60 * K * 1.4; rd.quad(SHAPES.glow, x - st.face * BEHIND * K - gs / 2, y - 90 * K * sc - gs / 2, gs, gs, [0.54, 0.72, 1, (0.4 + 0.2 * Math.sin(G.time * 8)) * al], null, 1); }
  if (G.settings.outlines && !a.dead) {
    const O = outlineOf(a), solid = al >= 0.99;
    // (ink only: the bright rim would turn a pole this thin into a neon tube)
    OT[3] = solid ? 0.9 : al * al * al * 0.45; OF[0] = O.ink[0] * 0.45; OF[1] = O.ink[1] * 0.45; OF[2] = O.ink[2] * 0.45;
    for (let i = 0; i < 8; i++) { M[4] = x + DX[i]; M[5] = y + DY[i]; rd.affine(slot, M, lx, ly, w, h, OT, OF, 0); }
    M[4] = x; M[5] = y;
  }
  rd.affine(slot, M, lx, ly, w, h, pose.tint, null, 0);
  return true;
}
