// The hero compositor, ported from Velscour (src/core/gearart.js, src/gfx/heldart.js,
// src/core/helmetfit.js). A hero is one still image: the armor cell IS the body, recoloured
// by a palette ("finish"); a helmet cell is fitted over the head; the weapon and off-hand
// are laid in the fists from the baked held-gear sets. All of Velscour's fit data is used
// as-is (gear.json head offsets, helmet index/placements, held index fists + per-design offs).
import { PALETTES } from '../data/gear.js';
import { HELD_PER, HELD_START, heldSetOf } from '../data/held.js';

import { ASSETS } from '../core/paths.js';
import { GEMS } from '../data/bling.js';
import { CH, buildMask, brightSpots } from './blingmask.js';
const BASE = ASSETS + 'sprites/gear/', HELD = ASSETS + 'sprites/held/';
// Bumped with every rebuild of the gear art, so a cached gear.json never meets another atlas.
const V = '?v=nocturne-10';
const MARTIAL = new Set(['monk', 'rogue', 'ninja']);
const FINISH_K = { ninja: 0.35, rogue: 0.5 };
export const FW = 128, FH = 192, FEET = 183, HEAD_TOP = 75;
export const FHX = 204;         // rows of a composed hero: the frame, and room under it for a long blade's point
export const ELEMENT_COL = {
  holy: [255, 216, 96], fire: [255, 106, 32], cold: [122, 208, 255], light: [170, 190, 255], poison: [138, 255, 80],
  shadow: [160, 112, 255], arcane: [74, 168, 255], acid: [80, 255, 144], blood: [255, 48, 64], astral: [200, 210, 255], phys: [255, 216, 160],
};
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const hexToRgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mk = (w, h) => new OffscreenCanvas(w, h);

async function img(url) { const r = await fetch(url); if (!r.ok) throw new Error(url); return createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); }
function pixels(im) { const c = mk(im.width, im.height), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0); return x.getImageData(0, 0, im.width, im.height); }
const json = (url) => fetch(url).then(r => { if (!r.ok) throw new Error(url); return r.json(); });

const classes = new Map();      // cls -> { meta, armor(ImageData), amask(Uint8Array) }
const helmSets = {};            // 'helmet' | 'martial' -> { meta, atlas(ImageData), placements, boxes }
const heldSets = new Map();     // set -> { meta, img, data(ImageData) }
let heldIndex = null;
const pending = new Map();
const once = (k, fn) => { let p = pending.get(k); if (!p) { p = fn(); pending.set(k, p); } return p; };

function atlasBoxes(atlas, meta) {
  const [cw, ch] = meta.frame, boxes = [];
  for (let row = 0; row < meta.designs.length; row++) for (let col = 0; col < meta.cols; col++) {
    let x0 = cw, y0 = ch, x1 = -1, y1 = -1;
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
      if (!atlas.data[((row * ch + y) * atlas.width + col * cw + x) * 4 + 3]) continue;
      if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y;
    }
    boxes[row * meta.cols + col] = x1 >= 0 ? [x0, y0, x1 + 1, y1 + 1] : [0, 0, 0, 0];
  }
  return boxes;
}
const helmKind = (cls) => (MARTIAL.has(cls) ? 'martial' : 'helmet');
const loadHelms = (kind) => once('helm:' + kind, async () => {
  const dir = BASE + (kind === 'martial' ? 'helmets_martial/' : 'helmets/');
  const [meta, im, placements] = await Promise.all([json(dir + 'index.json'), img(dir + 'atlas.webp'), json(dir + 'placements.json').catch(() => ({ classes: {} }))]);
  const atlas = pixels(im);
  helmSets[kind] = { meta, atlas, placements, boxes: atlasBoxes(atlas, meta) };
});
export const loadHeldIndex = () => once('heldindex', async () => { heldIndex = await json(HELD + 'index.json' + V); });
const loadHeldSet = (set) => once('held:' + set, async () => {
  const [meta, im] = await Promise.all([json(HELD + set + '.json'), img(HELD + set + '.webp')]);
  heldSets.set(set, { meta, img: im, data: pixels(im) });
});

/** Load everything needed to compose `cls` wearing `look`. */
export function loadLook(cls, look) {
  const jobs = [once('cls:' + cls, async () => {
    const dir = BASE + cls + '/';
    const [meta, armor, mask] = await Promise.all([json(dir + 'gear.json' + V), img(dir + 'armor.webp' + V), img(dir + 'armor_mask.png' + V)]);
    const md = pixels(mask).data, amask = new Uint8Array(md.length / 4);
    for (let i = 0; i < amask.length; i++) amask[i] = md[i * 4];
    classes.set(cls, { cls, meta, armor: pixels(armor), amask });
  }), loadHeldIndex()];
  if (look?.helm) jobs.push(loadHelms(helmKind(cls)));
  for (const slot of ['weapon', 'offhand']) {
    const it = look?.[slot], set = it && heldSetOf(it.base, slot, cls);
    if (set) jobs.push(loadHeldSet(set));
  }
  return Promise.all(jobs);
}
// ---------------------------------------------------------------- high-resolution art (Settings, G.settings.hiResHero)
// Velscour's smooth 512x768 frames (gear/<class>/hd/NN.webp) and helmet atlases (atlas_hd.webp): the painted artwork the
// pixel art was cut from, on the same grid at HD4 x its size, so fists, helmet fits, masks and palettes are shared.
export const HD4 = 4;
const armorArt = new Map(), helmArt = {}, heldArt = new Map();       // (a few armor frames and held sheets are kept; a helmet atlas stays)
const keep = (map, key, n, make) => { let a = map.get(key); if (a) map.delete(key); else { a = make(); a.catch(() => map.delete(key)); } map.set(key, a); if (map.size > n) map.delete(map.keys().next().value); return a; };
// held gear rendered at HD4 (tools/heldhd): a sheet a set and rarity, art and palette mask; null when missing (smoothHeld then)
async function hiResHeld(cls, slot, it) {
  const set = it && heldSetOf(it.base, slot, cls), R = it && clamp(it.rarity | 0, 0, 5); if (!set) return null;
  try {
    const idx = await once('heldhd', () => json(HELD + 'hd/index.json' + V)); if (!idx.sets[set]) return null;
    const [art, mask] = await keep(heldArt, set + '_' + R, 24, () => Promise.all([img(HELD + `hd/${set}_${R}.webp` + V), img(HELD + `hd/${set}_${R}.png` + V)]));
    return { art, mask, at: idx.sets[set] };
  } catch (e) { console.warn('high-res held art', e.message); return null; }
}
/** The high-res images of what `look` wears: { armor, helm }, or null when any is missing (then the pixel art is drawn). */
export async function loadHiRes(cls, look) {
  const src = classes.get(cls); if (!src) return null;
  const id = clamp(look.armor[0] | 0, 1, src.meta.armor.n), key = cls + '/hd/' + String(id).padStart(2, '0') + '.webp', kind = helmKind(cls);
  const a = keep(armorArt, key, 12, () => img(BASE + key));
  if (look.helm && !helmArt[kind]) (helmArt[kind] = img(BASE + (kind === 'martial' ? 'helmets_martial/' : 'helmets/') + 'atlas_hd.webp')).catch(() => { helmArt[kind] = null; });
  try { const [armor, helm, weapon, offhand] = await Promise.all([a, look.helm ? helmArt[kind] : null, hiResHeld(cls, 'weapon', look.weapon), hiResHeld(cls, 'offhand', look.offhand)]); return { armor, helm, weapon, offhand }; } catch (e) { console.warn('high-res hero art', e.message); return null; }
}
/** A high-res armor frame in palette `pi`, drawn at hd x the hero frame; the skin mask is the pixel art's, smoothed up to it. */
function hiResBody(im, src, id, pi, hd) {
  const { meta, armor, amask } = src, [fw, fh] = meta.frame, w = fw * hd, h = fh * hd, pal = PALETTES[pi] || PALETTES[0];
  const c = mk(w, h), x = c.getContext('2d', { willReadFrequently: true });
  x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, w, h);
  if (!pal.k) return c;
  const px = x.getImageData(0, 0, w, h), d = px.data, L = luts(pi), k = pal.k * (FINISH_K[src.cls] ?? 1);
  id = clamp(id | 0, 1, meta.armor.n);
  const ox = ((id - 1) % meta.cols) * fw, oy = Math.floor((id - 1) / meta.cols) * fh, aw = armor.width;
  const m = (u, v) => amask[(oy + clamp(v, 0, fh - 1)) * aw + ox + clamp(u, 0, fw - 1)] / 255;
  for (let y = 0; y < h; y++) {
    const v = (y + 0.5) / hd - 0.5, v0 = Math.floor(v), fv = v - v0;
    for (let i = 0; i < w; i++) {
      const o = (y * w + i) * 4; if (!d[o + 3]) continue;
      const u = (i + 0.5) / hd - 0.5, u0 = Math.floor(u), fu = u - u0;
      const skin = (m(u0, v0) * (1 - fu) + m(u0 + 1, v0) * fu) * (1 - fv) + (m(u0, v0 + 1) * (1 - fu) + m(u0 + 1, v0 + 1) * fu) * fv;
      if (skin < 0.99) recolorPx(d, o, L, k * (1 - skin));
    }
  }
  x.putImageData(px, 0, 0); return c;
}
export const gearMeta = (cls) => classes.get(cls)?.meta || null;
export const helmMeta = (cls) => helmSets[helmKind(cls)]?.meta || null;

// ---------------------------------------------------------------- palettes (as Velscour)
const lutCache = new Map();
export function luts(pi) {
  let L = lutCache.get(pi); if (L) return L; L = {};
  for (const [m, stops] of Object.entries(PALETTES[pi].ramps)) {
    const rgb = stops.map(hexToRgb), n = rgb.length - 1, t = new Float32Array(256 * 3);
    for (let i = 0; i < 256; i++) {
      const u = (i / 255) * n, j = Math.min(n - 1, Math.floor(u)), f = u - j;
      for (let c = 0; c < 3; c++) t[i * 3 + c] = (rgb[j][c] * (1 - f) + rgb[j + 1][c] * f) / 255;
    }
    L[m] = t;
  }
  lutCache.set(pi, L); return L;
}
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function recolorPx(d, i, L, k) {
  const r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), dd = mx - mn, s = mx > 0 ? dd / mx : 0;
  let h = 0;
  if (dd > 1e-6) h = mx === r ? (((g - b) / dd) % 6 + 6) % 6 * 60 : mx === g ? ((b - r) / dd + 2) * 60 : ((r - g) / dd + 4) * 60;
  const lum = r * 0.299 + g * 0.587 + b * 0.114, warm = h >= 12 && h <= 62 ? 1 : 0;
  let wT = ss(0.35, 0.55, s) * ss(0.42, 0.62, mx) * warm;
  let wL = ss(0.25, 0.45, s) * (1 - ss(0.42, 0.62, mx)) * warm;
  const wN = (1 - ss(0.2, 0.42, s)) * (1 - wT) * (1 - wL);
  const rest = Math.max(0, 1 - wT - wN - wL), bright = ss(0.42, 0.62, mx), wC = rest * (1 - warm);
  wT += rest * warm * bright; wL += rest * warm * (1 - bright);
  const li = Math.round(clamp((lum - 0.02) * 1.2, 0, 1) * 255) * 3;
  let nr = 0, ng = 0, nb = 0;
  if (wN > 0) { nr += L.metal[li] * wN; ng += L.metal[li + 1] * wN; nb += L.metal[li + 2] * wN; }
  if (wC > 0) { nr += L.cloth[li] * wC; ng += L.cloth[li + 1] * wC; nb += L.cloth[li + 2] * wC; }
  if (wT > 0) { nr += L.trim[li] * wT; ng += L.trim[li + 1] * wT; nb += L.trim[li + 2] * wT; }
  if (wL > 0) { nr += L.leather[li] * wL; ng += L.leather[li + 1] * wL; nb += L.leather[li + 2] * wL; }
  const nl = nr * 0.299 + ng * 0.587 + nb * 0.114, f = (lum + 0.01) / (nl + 0.01);
  d[i] = (r * (1 - k) + Math.min(1, nr * f) * k) * 255;
  d[i + 1] = (g * (1 - k) + Math.min(1, ng * f) * k) * 255;
  d[i + 2] = (b * (1 - k) + Math.min(1, nb * f) * k) * 255;
}
function toCanvas(px, w, h) { const c = mk(w, h); c.getContext('2d').putImageData(new ImageData(px, w, h), 0, 0); return c; }

// The finishing grade on every composed hero (the owner's pick, "grade 1 balanced"): the class art reads washed out
// beside the scenery, so blacks are set deeper, contrast gets a gentle S-curve about `pivot`, and colour is lifted
// (`vib` lifts the dull colours more than the vivid ones). It runs on the finished image only: the gear recolour data
// and palettes above are untouched. Set HERO_GRADE to null to see the art ungraded.
export const HERO_GRADE = { black: 0.035, white: 0.94, contrast: 0.28, pivot: 0.42, sat: 1.2, vib: 0.15 };
let gradeLut = null;
function gradeHero(c, x) {
  const G = HERO_GRADE; if (!G) return;
  if (!gradeLut) { gradeLut = new Float32Array(256);
    for (let i = 0; i < 256; i++) { const v = clamp((i / 255 - G.black) / (G.white - G.black), 0, 1), t = v - G.pivot;
      gradeLut[i] = clamp(G.pivot + t * (1 + G.contrast) - Math.sign(t) * t * t * G.contrast * 0.9, 0, 1); } }
  const im = x.getImageData(0, 0, c.width, c.height), d = im.data, L = gradeLut;
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const r = L[d[i]], g = L[d[i + 1]], b = L[d[i + 2]], y = r * 0.299 + g * 0.587 + b * 0.114;
    const s = Math.max(Math.abs(r - y), Math.abs(g - y), Math.abs(b - y)), k = G.sat + G.vib * (1 - clamp(s * 3, 0, 1));
    d[i] = clamp(y + (r - y) * k, 0, 1) * 255; d[i + 1] = clamp(y + (g - y) * k, 0, 1) * 255; d[i + 2] = clamp(y + (b - y) * k, 0, 1) * 255;       // (the clamped array rounds)
  }
  x.putImageData(im, 0, 0);
}

function armorPixels(src, id, pi) {
  const { meta, armor, amask } = src, [fw, fh] = meta.frame;
  id = clamp(id | 0, 1, meta.armor.n);
  const sx = ((id - 1) % meta.cols) * fw, sy = Math.floor((id - 1) / meta.cols) * fh, aw = armor.width;
  const out = new Uint8ClampedArray(fw * fh * 4), pal = PALETTES[pi] || PALETTES[0], L = pal.k ? luts(pi) : null;
  const k = pal.k * (FINISH_K[src.cls] ?? 1);
  for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) {
    const si = (sy + y) * aw + sx + x, o = (y * fw + x) * 4;
    if (!armor.data[si * 4 + 3]) continue;
    out[o] = armor.data[si * 4]; out[o + 1] = armor.data[si * 4 + 1]; out[o + 2] = armor.data[si * 4 + 2]; out[o + 3] = armor.data[si * 4 + 3];
    if (L && !amask[si]) recolorPx(out, o, L, k);
  }
  return out;
}
function helmetPixels(cls, id, pi, art = null) {
  const data = helmSets[helmKind(cls)], [cw, ch] = data.meta.frame;
  const hc = data.meta.classes.includes(cls) ? cls : 'barbarian', col = data.meta.classes.indexOf(hc);
  const sx = col * cw, sy = (id - 1) * ch, aw = data.atlas.width;
  const out = new Uint8ClampedArray(cw * ch * 4), pal = PALETTES[pi] || PALETTES[0], L = pal.k ? luts(pi) : null;
  let D = data.atlas.data, W = aw, x0 = sx, y0 = sy;
  if (art) {       // the same cell of the high-res atlas
    const t = mk(cw, ch).getContext('2d', { willReadFrequently: true });
    t.drawImage(art, sx, sy, cw, ch, 0, 0, cw, ch); D = t.getImageData(0, 0, cw, ch).data; W = cw; x0 = y0 = 0;
  }
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
    const si = (y0 + y) * W + x0 + x, o = (y * cw + x) * 4;
    if (!D[si * 4 + 3]) continue;
    out[o] = D[si * 4]; out[o + 1] = D[si * 4 + 1]; out[o + 2] = D[si * 4 + 2]; out[o + 3] = D[si * 4 + 3];
    if (L) recolorPx(out, o, L, pal.k * (FINISH_K[cls] ?? 1));
  }
  return { px: out, box: data.boxes[(id - 1) * data.meta.cols + col] || [0, 0, cw, ch], hc };
}
// src/core/helmetfit.js
function resolveHelmetFit(meta, placements, cls, design, headTop) {
  const f = meta.fit, [w] = meta.frame;
  const fb = { x: f.xAnchor - w * f.scaleX / 2 + (f.xOffset || 0),
    y: headTop + f.baselineOffset - (f.sourceBaseline || 0) * f.scaleY + (f.yOffset || 0), scaleX: f.scaleX, scaleY: f.scaleY, rotation: 0 };
  return { ...fb, ...(placements?.classes?.[cls]?.[String(design)] || {}) };
}

// ---------------------------------------------------------------- held gear
const MAT = { 1: 'metal', 2: 'trim', 3: 'leather' };
function heldSprite(S, d, finish, element) {
  const [x, y, w, h] = d.held, aw = S.data.width, src = S.data.data;
  return recolourHeld(src, aw, x, y, src, aw, d.mask[0], d.mask[1], w, h, finish, element);
}
// the same piece from the HD4 sheets: { c, ox, oy } (its canvas at hd, and where it lies from the pixel sprite's corner, art px)
function bigHeld(A, i, finish, element, hd) {
  const [x, y, w, h, ox, oy] = A.at[i], cut = (im) => { const g = mk(w, h).getContext('2d', { willReadFrequently: true }); g.drawImage(im, -x, -y); return g.getImageData(0, 0, w, h).data; };
  let c = recolourHeld(cut(A.art), w, 0, 0, cut(A.mask), w, 0, 0, w, h, finish, element);
  if (hd !== HD4) { const o = mk(Math.round(w * hd / HD4), Math.round(h * hd / HD4)), g = o.getContext('2d'); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, o.width, o.height); c = o; }
  return { c, ox, oy };
}
function recolourHeld(src, aw, x, y, msk, mw, mx, my, w, h, finish, element) {
  const out = new Uint8ClampedArray(w * h * 4);
  const L = finish && PALETTES[finish]?.ramps ? luts(finish) : null, k = finish ? PALETTES[finish].k : 0;
  const ec = ELEMENT_COL[element] || ELEMENT_COL.arcane;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const si = ((y + j) * aw + x + i) * 4, mi = ((my + j) * mw + mx + i) * 4, o = (j * w + i) * 4;
    if (!src[si + 3]) continue;
    let r = src[si] / 255, g = src[si + 1] / 255, b = src[si + 2] / 255;
    out[o + 3] = src[si + 3];
    const code = msk[mi + 3] ? Math.round(msk[mi] / 40) : 0, lum = r * 0.299 + g * 0.587 + b * 0.114;
    if (code === 4) {
      const s = Math.min(1.35, lum * 1.7), wh = Math.max(0, lum - 0.72) * 2.4;
      out[o] = Math.min(255, ec[0] * s * (1 - wh) + 255 * wh); out[o + 1] = Math.min(255, ec[1] * s * (1 - wh) + 255 * wh); out[o + 2] = Math.min(255, ec[2] * s * (1 - wh) + 255 * wh);
    } else if (L && MAT[code]) {
      const t = L[MAT[code]] || L.metal, li = Math.round(lum * 255) * 3, nr = t[li], ng = t[li + 1], nb = t[li + 2];
      const f = (lum + 0.01) / (nr * 0.299 + ng * 0.587 + nb * 0.114 + 0.01);
      out[o] = (r * (1 - k) + Math.min(1, nr * f) * k) * 255; out[o + 1] = (g * (1 - k) + Math.min(1, ng * f) * k) * 255; out[o + 2] = (b * (1 - k) + Math.min(1, nb * f) * k) * 255;
    } else { out[o] = r * 255; out[o + 1] = g * 255; out[o + 2] = b * 255; }
  }
  return toCanvas(out, w, h);
}
/** Held gear has no high-res art: its pixel sprite enlarged for a smooth figure. Edges are traced (Scale2x, with a
 *  tolerance, as the bakes are shaded), the rest is smoothed, and the outline drawn firm again. */
function smoothHeld(spr, hd) {
  const w = spr.width, h = spr.height, s = new Int32Array(spr.getContext('2d').getImageData(0, 0, w, h).data.buffer), o = new Int32Array(w * h * 4), W = w * 2;
  const near = (a, b) => a === b || (((a >>> 24) > 127) === ((b >>> 24) > 127) && ((a >>> 24) < 128 || Math.abs((a & 255) - (b & 255)) + Math.abs((a >> 8 & 255) - (b >> 8 & 255)) + Math.abs((a >> 16 & 255) - (b >> 16 & 255)) < 48));
  const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : s[y * w + x]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = at(x, y), a = at(x, y - 1), b = at(x + 1, y), c = at(x - 1, y), d = at(x, y + 1), i = y * 2 * W + x * 2, cut = !near(b, c) && !near(a, d);
    o[i] = cut && near(c, a) ? a : p; o[i + 1] = cut && near(a, b) ? b : p; o[i + W] = cut && near(d, c) ? c : p; o[i + W + 1] = cut && near(b, d) ? d : p;
  }
  // (room round the edge, so the filter does not clip it)
  const t = mk(W + 4, h * 2 + 4); t.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(o.buffer), W, h * 2), 2, 2);
  const c = mk((w + 2) * hd, (h + 2) * hd), x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
  x.filter = `blur(${hd * 0.55}px)`; x.drawImage(t, 0, 0, c.width, c.height);      // the silhouette from a blur (it rounds the steps off), the colours over it
  x.filter = 'none'; x.globalCompositeOperation = 'source-atop'; x.drawImage(t, 0, 0, c.width, c.height);
  const im = x.getImageData(0, 0, c.width, c.height), px = im.data;
  for (let i = 3; i < px.length; i += 4) if (px[i]) px[i] = ss(0.28, 0.58, px[i] / 255) * 255;
  x.putImageData(im, 0, 0); return c;
}
/** A held design's bag icon (48x48 canvas), recolour-free. */
export function heldIconRect(set, idx) { const S = heldSets.get(set); const d = S?.meta.designs[idx]; return d ? { img: S.img, rect: d.icon } : null; }

// ---------------------------------------------------------------- gems and the effects' mask
/** A set stone, on the heroes' pixel grid: dark setting, the gem's colour, one lit facet. */
function setGem(x, hd, gx, gy, code, smooth) {
  const g = GEMS[code.slice(0, -1)], t = +code.slice(-1); if (!g) return; gx = Math.floor(gx); gy = Math.floor(gy);
  const css = (c, k) => `rgb(${c.map(v => Math.round(clamp(v * k, 0, 1) * 255)).join(',')})`, px = (a, b, col, w = 1, h = 1) => { x.fillStyle = col; x.fillRect((gx + a) * hd, (gy + b) * hd, w * hd, h * hd); };
  if (smooth) {      // a cut stone in its setting, for the high-res figure: the same size, drawn as a shape
    const poly = (r, col, pts) => { x.fillStyle = col; x.beginPath(); for (const [a, b] of pts) x.lineTo((gx + 0.5 + a * r) * hd, (gy + 0.5 + b * r) * hd); x.closePath(); x.fill(); }, r = t >= 3 ? 1.9 : 1.6;
    poly(r + 0.75, '#140c10', [[0, -1], [0.8, 0], [0, 1], [-0.8, 0]]); poly(r, css(g.c1, 0.75), [[0, -1], [0.8, 0], [0, 1], [-0.8, 0]]);
    poly(r, css(g.c1, 1.15), [[0, -1], [0.8, 0], [0, 0.1], [-0.8, 0]]); poly(r * 0.62, css(g.c2, 1), [[0, -1], [0, 0], [-0.8, 0]]); if (t >= 2) poly(r * 0.3, '#ffffff', [[-0.5, -1.6], [0.3, -0.9], [-0.5, -0.2], [-1.2, -0.9]]);
    return;
  }
  px(-1, -2, '#140c10', 3, 5); px(-2, -1, '#140c10', 5, 3);
  if (t >= 3) px(-1, -1, css(g.c1, 0.75), 3, 3); else { px(0, -1, css(g.c1, 0.8), 1, 3); px(-1, 0, css(g.c1, 0.8), 3, 1); }
  px(0, 0, css(g.c1, 1.15)); px(0, -1, css(g.c2, 1)); px(-1, 0, css(g.c2, 0.9)); if (t >= 2) px(-1, -1, '#ffffff');
}
/** The label of the topmost piece at every hero pixel (blingmask.js), from the pieces as they were drawn. */
function labelsOf(cls, id, body, helm, pcs, src) {
  const label = new Uint8Array(FW * FH), put = (data, lb) => { for (let i = 0; i < FW * FH; i++) if (data[i * 4 + 3] > 100) label[i] = lb; };
  const one = mk(FW, FH), ox = one.getContext('2d', { willReadFrequently: true });
  const layer = (fn) => { ox.clearRect(0, 0, FW, FH); ox.save(); fn(ox); ox.restore(); return ox.getImageData(0, 0, FW, FH).data; };
  const piece = (p) => put(layer(g => { g.imageSmoothingEnabled = false; g.drawImage(p.spr, p.x, p.y); }), CH[p.slot] + 1);
  for (const p of pcs) if (p.behind) piece(p);
  put(layer(g => g.drawImage(body, 0, 0)), CH.body + 1);
  { const { meta, amask, armor } = src, [fw, fh] = meta.frame, n = clamp(id | 0, 1, meta.armor.n), sx = ((n - 1) % meta.cols) * fw, sy = Math.floor((n - 1) / meta.cols) * fh;      // (skin and hair are never lit)
    for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) if (label[y * FW + x] === CH.body + 1 && amask[(sy + y) * armor.width + sx + x]) label[y * FW + x] = 255; }
  if (helm) put(layer(helm), CH.head + 1);
  for (const p of pcs) if (!p.behind) piece(p);
  return label;
}
/** Where things sit on this figure, in hero pixels: gem sockets and sparkle spots per piece, hands, wrists, neck, ears. */
function spotsOf(mask, pcs, fists, feetY, helmed) {
  const S = {}, b = mask.boxes;
  for (const p of pcs) {
    const q = p.d.pts || {}, at = (v) => [p.f[0] + v[0], p.f[1] + v[1]];
    const ln = q.line && !Array.isArray(q.line[0][0]) ? [at(q.line[0]), at(q.line[1])] : null;
    S[p.slot] = { sock: (q.slots || []).map(at), pts: brightSpots(mask, CH[p.slot], 8), line: ln, tip: q.tip ? at(q.tip) : null };
    if (!S[p.slot].sock.length) S[p.slot].sock = S[p.slot].pts.slice(0, 4);
  }
  // the head: the figure's top rows; the neck and ears follow from it
  let hx = 0, n = 0, top = 1e9; for (const ch of [CH.head, CH.body]) for (const o of mask.sets[ch]) { const y = ((o / 176) | 0) - 24; if (y < top) top = y; }
  for (const ch of [CH.head, CH.body]) for (const o of mask.sets[ch]) { const y = ((o / 176) | 0) - 24; if (y < Math.max(top, 75) + 20) { hx += o % 176 - 24; n++; } }
  hx = n ? hx / n : 64; const hy = 92;
  S.headC = [hx, hy]; S.ears = [[hx - 8, hy + 2], [hx + 8, hy + 2]]; S.neck = [hx, 108];
  S.head = { sock: [[hx, helmed ? 80 : 84]], pts: helmed ? brightSpots(mask, CH.head, 6) : [[hx - 5, 80], [hx + 5, 80], [hx, 76]], line: null };
  S.head.sock = helmed ? brightSpots(mask, CH.head, 4, (x, y) => y < 96).slice(0, 4) : S.head.sock;
  const torso = (x, y) => y > 106 && y < 150 && Math.abs(x - hx) < 22 && Math.hypot(x - fists.R[0], y - fists.R[1]) > 8 && Math.hypot(x - fists.L[0], y - fists.L[1]) > 8;
  const chest = brightSpots(mask, CH.body, 5, torso);
  S.body = { sock: chest.length ? chest : [[hx, 118]], pts: brightSpots(mask, CH.body, 12), line: [[hx, feetY - 8], [hx, 104]] };
  S.hands = { sock: [fists.R, fists.L], pts: [fists.R, fists.L, [fists.R[0] - 3, fists.R[1] - 3], [fists.L[0] + 3, fists.L[1] - 3]], line: null };
  const fb = b[CH.feet]; S.feet = { sock: fb ? [[fb[0] - 24 + 5, feetY - 6], [fb[2] - 24 - 5, feetY - 6]] : [[hx - 8, feetY - 6], [hx + 8, feetY - 6]], pts: fb ? brightSpots(mask, CH.feet, 4) : [], line: null };
  if (S.feet.pts.length < 2) S.feet.pts = S.feet.sock;
  S.wrists = [[fists.R[0] + 1, fists.R[1] - 7], [fists.L[0] - 1, fists.L[1] - 7]]; S.fists = [fists.R, fists.L];
  return S;
}

/** Held sets whose tip is where spells and shots come out: staves, wands, crooks, the lute, bows, crossbows, pistols. */
const CAST_FROM_TIP = new Set(['firestaves', 'totemstaves', 'crooks', 'bonewands', 'starwands', 'lutes', 'bows', 'crossbows', 'pistols']);

/**
 * Compose a hero. look = { armor:[design,finish], helm:[design,finish]|null,
 *   weapon:{base,rarity,idx,finish,element}|null, offhand:{...}|null }.
 * Returns { canvas, hd, tip:[x,y]|null (a casting / shooting weapon's tip, art px), hand:[x,y] (the weapon's fist) } — canvas is FW*hd x FHX*hd.
 * `art` (loadHiRes) draws the high-res art, smooth; without it the pixel art, enlarged as it is.
 * Everything must have been loaded with loadLook first.
 */
export function composeHero(cls, look, hd = 2, art = null) {
  const src = classes.get(cls); if (!src) return null;
  const { meta } = src, [fw, fh] = meta.frame;
  const a = look.armor || [1, 0];
  const c = mk(fw * hd, FHX * hd), x = c.getContext('2d', { willReadFrequently: true });
  const body = toCanvas(armorPixels(src, a[0], a[1] | 0), fw, fh);
  // held pieces
  const fists = heldIndex?.fists?.[cls], F = fists ? fists[clamp(a[0], 1, fists.length) - 1] : null;
  const pcs = [];
  if (F) for (const slot of ['weapon', 'offhand']) {
    const it = look[slot]; if (!it) continue;
    const set = heldSetOf(it.base, slot, cls), S = set && heldSets.get(set); if (!S) continue;
    const R = clamp(it.rarity | 0, 0, 5), i = HELD_START[R] + clamp(it.idx | 0, 0, HELD_PER[R] - 1), d = S.meta.designs[i];
    if (!d || pcs.some(p => p.hand === S.meta.hand)) continue;
    const f = F[S.meta.hand];
    pcs.push({ S, d, hand: S.meta.hand, x: f[0] + d.off[0], y: f[1] + d.off[1], f, behind: +S.meta.behind || 0, shadow: S.meta.shadow,
      spr: heldSprite(S, d, it.finish | 0, it.element || d.element), slot, it, i });
  }
  x.imageSmoothingEnabled = false;
  if (art) for (const p of pcs) p.big = art[p.slot] ? bigHeld(art[p.slot], p.i, p.it.finish | 0, p.it.element || p.d.element, hd) : { c: smoothHeld(p.spr, hd), ox: -1, oy: -1 };
  const drawPiece = (p) => (p.big ? x.drawImage(p.big.c, (p.x + p.big.ox) * hd, (p.y + p.big.oy) * hd) : x.drawImage(p.spr, p.x * hd, p.y * hd, p.spr.width * hd, p.spr.height * hd));
  for (const p of pcs) if (p.behind) drawPiece(p);
  x.drawImage(art ? hiResBody(art.armor, src, a[0], a[1] | 0, hd) : body, 0, 0, fw * hd, fh * hd);
  let helmDraw = null;
  if (look.helm && helmSets[helmKind(cls)]) {
    const H = helmSets[helmKind(cls)], id = clamp(look.helm[0] | 0, 1, H.meta.designs.length);
    const { px, box, hc } = helmetPixels(cls, id, look.helm[1] | 0, art && art.helm);
    const f = resolveHelmetFit(H.meta, H.placements, hc, id, meta.headTop ?? 75);
    const [x0, y0, x1, y1] = box, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const [hdx, hdy] = meta.armor?.head?.[a[0] - 1] || [0, 0];
    const hc2 = toCanvas(px, ...H.meta.frame);
    helmDraw = (g) => { g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.translate(f.x + cx * f.scaleX + hdx, f.y + cy * f.scaleY + hdy); g.rotate((f.rotation || 0) * Math.PI / 180); g.scale(f.scaleX, f.scaleY); g.drawImage(hc2, -cx, -cy); };
    x.save(); x.scale(hd, hd); helmDraw(x); x.restore();
    x.imageSmoothingEnabled = false;
  }
  for (const p of pcs) {           // contact shadow, darkening only the hero under the piece
    const sh = p.shadow; if (!sh || p.behind) continue;
    const from = p.big ? p.big.c : p.spr, t = mk(from.width, from.height), tx = t.getContext('2d');
    tx.drawImage(from, 0, 0); tx.globalCompositeOperation = 'source-in'; tx.fillStyle = '#0c0806'; tx.fillRect(0, 0, t.width, t.height);
    x.globalAlpha = sh[2]; x.globalCompositeOperation = 'source-atop';
    if (p.big) x.drawImage(t, (p.x + p.big.ox + sh[0]) * hd, (p.y + p.big.oy + sh[1]) * hd); else x.drawImage(t, (p.x + sh[0]) * hd, (p.y + sh[1]) * hd, t.width * hd, t.height * hd);
    x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
  }
  for (const p of pcs) if (!p.behind) drawPiece(p);
  const w = pcs.find(p => p.slot === 'weapon');
  // spells leave from the tip only of a weapon that casts or shoots (CAST_FROM_TIP); a blade, axe, mace or spear casts from the fist
  const tip = w && CAST_FROM_TIP.has(w.S.meta.set) && w.d.pts?.tip ? [w.f[0] + w.d.pts.tip[0], w.f[1] + w.d.pts.tip[1]] : null;
  gradeHero(c, x);
  // the effects' mask and spots (gfx/bling.js), and the stones set into the art
  let mask = null, spots = null;
  const fz = F || { R: [48, 133], L: [88, 133] }, feetY = meta.feet || FEET;
  { const one = mk(FW, FH), ox = one.getContext('2d', { willReadFrequently: true }); ox.imageSmoothingEnabled = !!art; ox.imageSmoothingQuality = 'high'; ox.drawImage(c, 0, 0, FW, FHX);
    const label = labelsOf(cls, a[0], body, helmDraw, pcs, src); mask = buildMask(label, ox.getImageData(0, 0, FW, FH).data, fz, feetY);
    spots = spotsOf(mask, pcs, fz, feetY, !!helmDraw);
    const setAll = (code, at) => { if (code && at) code.split(',').forEach((g, i) => { if (at[i]) setGem(x, hd, at[i][0], at[i][1], g, !!art); }); };
    if (look.gems) { setAll(look.gems.body, spots.body.sock); if (helmDraw) setAll(look.gems.helm, spots.head.sock); }
    for (const p of pcs) if (look[p.slot] && look[p.slot].gems) setAll(look[p.slot].gems, spots[p.slot].sock); }
  return { canvas: c, hd, tip, hand: w ? w.f : F ? F.R : [48, 133], mask, spots };
}

/** Design choices available to a class: armor bands by rarity name and helmet ids by rarity. */
export function designsFor(cls) {
  const m = gearMeta(cls), h = helmMeta(cls);
  return { n: m?.armor.n || 0, armor: m?.armor.bands || {}, helms: h ? h.designs.map(d => ({ id: d.id, rarity: d.rarity })) : [] };
}
