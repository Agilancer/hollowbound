// The look of a map: terrain baked from the theme's textures, procedural far silhouettes
// behind a shader sky, props from Velscour's packs, town facades, ropes and portals.
// Everything is baked once on canvases when the map loads and lives in 'map' atlas pages.
import { G, clamp } from '../state.js';
import { THEMES } from '../data/themes.js';
import { AREA_BANNERS, BANNER_IX, bannerProp } from '../data/banners.js';
import { rng, hashStr, kitsFor } from '../world/layout.js';
import { KITWALK } from '../data/kitwalk.js';
import { asset } from '../core/paths.js';
import { KitSet, dressOf, kitTex, pieceById } from './kits.js';
import { SHAPES } from './fx.js';
import { pixelShapes, flicker } from './light.js';

const CH = 1016;                 // chunk width
const AP = 2;                    // the grid the composed terrain (ground, blocks, columns) is laid out on, in world units
const tsc = (t) => (t && t.scale) || 1;          // a tile's own scale (world units per texel)
const GROUND_H = 210;
// Feet on the ground: a floor's walk line runs THROUGH its top face, FACE_UP units of the face behind the line and
// FACE_DOWN in front of it (tools/themes_new/refs.py sets a ground strip's `walk` and `lip` to match; sprites.js stands
// every figure with the line between its far and its near foot).
const FACE_UP = 6, FACE_DOWN = 8;
const mk = (w, h) => { const c = new OffscreenCanvas(Math.max(1, Math.ceil(w)), Math.max(1, Math.ceil(h))); return [c, c.getContext('2d')]; };
// A canvas measured in grid units (AP world units each) but holding one pixel per world unit, so the original tiles
// land on it texel for texel: the art is never resampled, only the shading drawn over it sits on the grid.
const mkGrid = (w, h) => { const [c, g] = mk(Math.ceil(w) * AP, Math.ceil(h) * AP); g.scale(AP, AP); return [c, g]; };
// Source art is drawn at its own resolution. A canvas longer than an atlas page allows is the one exception: it is
// drawn `div` times smaller (smoothed) so a very long ledge or ladder still appears.
const MAXPX = 2040;
const fit = (px) => Math.max(1, Math.ceil(px / MAXPX));
const rgb = (c, a = 1) => `rgba(${(c[0] * 255) | 0},${(c[1] * 255) | 0},${(c[2] * 255) | 0},${a})`;
const bmCache = new Map();
const texKey = (t) => (typeof t === 'string' ? t : t.src + '#' + (t.rect || []).join(','));
/** A texture source: a path, or { src, rect } (one tile cut from a sheet). */
const bitmap = (tex) => {
  if (!tex) return Promise.resolve(null);
  if (typeof tex === 'string') return bitmapFile(tex);
  const k = texKey(tex); let p = bmCache.get(k);
  if (!p) { p = bitmapFile(tex.src).then(bm => (bm && tex.rect ? createImageBitmap(bm, tex.rect[0], tex.rect[1], tex.rect[2], tex.rect[3]) : bm)).catch(() => null); bmCache.set(k, p); }
  return p;
};
const bitmapFile = (path) => { let p = bmCache.get(path); if (!p) { p = fetch(asset(path)).then(r => { if (!r.ok) throw new Error(path); return r.blob(); }).then(b => createImageBitmap(b)).catch(() => null); bmCache.set(path, p); if (bmCache.size > 90) bmCache.delete(bmCache.keys().next().value); } return p; };
function tile(g, bm, x, y, w, h, scale = 1, ox = 0) {
  if (!bm) { g.fillStyle = '#2a2622'; g.fillRect(x, y, w, h); return; }
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.imageSmoothingEnabled = false;
  const tw = bm.width * scale, th = bm.height * scale;
  for (let ty = y; ty < y + h; ty += th) for (let tx = x - ((ox % tw) + tw) % tw; tx < x + w; tx += tw) g.drawImage(bm, tx, ty, tw, th);
  g.restore();
}

// What holds a stone ledge up (after main's polish pass, on the art-pixel grid): a column of the theme's own stone from
// the ledge's underside down to whatever lies beneath it, or in an interior a chain from the ceiling or the ledge
// above where nothing does. Earth, roots and rock clods float as the genre allows; the stepping stones are solid
// blocks already. Columns keep clear of ropes, ladders and portals, and the prop placer treats them as solid.
const EARTHY = new Set(['wilds', 'forest', 'march', 'caves', 'barrow']);
function supports(S, M, th, r, tex, tsc0, own = false) {
  const at = G.rd.atlas, geo = M.geo, inside = !!th.backwall;
  // a column: 22 x 256 grid units of the stone, banded light (lit left edge, flutes, a shadowed right side)
  const [c, g] = mkGrid(22, 256); tile(g, tex, 0, 0, 22, 256, tsc0 / AP, 0);
  for (const [x0, w, col] of [[0, 2, 'rgba(0,0,0,.55)'], [2, 2, 'rgba(255,240,210,.12)'], [7, 1, 'rgba(0,0,0,.3)'], [11, 1, 'rgba(0,0,0,.3)'], [15, 1, 'rgba(0,0,0,.3)'], [16, 3, 'rgba(0,0,0,.25)'], [19, 3, 'rgba(0,0,0,.6)']]) { g.fillStyle = col; g.fillRect(x0, 0, w, 256); }
  if (!own) { g.fillStyle = 'rgba(8,6,14,.3)'; g.fillRect(0, 0, 22, 256); }          // (own: cut from the ledges' own stone, so it keeps their light)
  const shaft = at.addCanvas(c, 'map');
  const [c2, g2] = mkGrid(30, 8); tile(g2, tex, 0, 0, 30, 8, tsc0 / AP, 0); g2.fillStyle = 'rgba(255,240,210,.14)'; g2.fillRect(0, 0, 30, 1); g2.fillStyle = 'rgba(0,0,0,.5)'; g2.fillRect(0, 6, 30, 2); g2.fillStyle = 'rgba(8,6,14,.25)'; g2.fillRect(0, 0, 30, 8);
  const cap = at.addCanvas(c2, 'map');
  S.sup = { shaft, cap, cols: [], own };
  const below = (x, y) => { let b = null; for (const q of geo.plats) if (x > q.x1 + 14 && x < q.x2 - 14 && q.y > y + 40 && (!b || q.y < b.y)) b = q; return b; };
  const above = (x, y) => { let b = null; for (const q of geo.plats) if (!q.ground && x > q.x1 + 14 && x < q.x2 - 14 && q.y < y - 60 && (!b || q.y > b.y)) b = q; return b; };
  const clear = (x, y0, y1) => !geo.ropes.some(o => Math.abs(o.x - x) < 48 && o.y2 > y0 - 20 && o.y1 < y1 + 20) && !M.portals.some(po => Math.abs(po.x - x) < 150 && po.y > y0 && po.y - 250 < y1);
  // a corbel: a quarter arch of the same stone (under a balcony against its wall, and as the spring of a gallery's arches)
  { const [c3, g3] = mkGrid(24, 24); tile(g3, tex, 0, 0, 24, 24, tsc0 / AP, 0); g3.fillStyle = 'rgba(8,6,14,.3)'; g3.fillRect(0, 0, 24, 24); g3.fillStyle = 'rgba(255,240,210,.12)'; g3.fillRect(0, 0, 24, 1); g3.fillStyle = 'rgba(0,0,0,.55)'; g3.fillRect(0, 0, 2, 24);
    g3.globalCompositeOperation = 'destination-out'; g3.beginPath(); g3.arc(24, 24, 21, 0, 7); g3.fill(); g3.globalCompositeOperation = 'source-over';
    { const d = g3.getImageData(0, 0, 48, 48), a = d.data; for (let k = 3; k < a.length; k += 4) a[k] = a[k] > 120 ? 255 : 0; g3.putImageData(d, 0, 0); }
    S.sup.brace = at.addCanvas(c3, 'map'); S.sup.braces = []; }
  // What holds a ledge is what the layout says holds it (layout.js S5): columns to the floor, arches (columns with
  // sprung corbels), brackets under the end built into a wall, chains only from a ledge that exists above, and
  // nothing at all for spans, solid blocks, houses and the earth clods that float.
  const yUnder = (p) => p.y + LEDGE_BAND - 10;
  for (const p of geo.plats) {
    if (p.ground || p.roof || p.block || p.art) continue;
    if (p.kitFeet?.length) { for (const f of p.kitFeet) S.sup.cols.push({ x: f.x, y0: yUnder(p), y1: (below(f.x, p.y) || p).y + 4, own: true }); continue; }          // (stands on its own piers: solid, nothing to draw)
    const sup = p.support, len = p.x2 - p.x1, yU = p.y + LEDGE_BAND - 10;
    if (S.kit && sup !== 'chains') continue;          // (a kit's walks stand on their own legs or float as drawn: kits.js REACH)
    if (sup === 'columns' || sup === 'arches') {
      const n = Math.max(1, Math.round(len / (sup === 'arches' ? 300 : 460))), xs = [];
      if (len < 300) xs.push((p.x1 + p.x2) / 2); else for (let k = 0; k <= n; k++) xs.push(p.x1 + 48 + (len - 96) * k / n);
      for (const x0 of xs) { const x = Math.round(x0 / AP) * AP, b = below(x, p.y);
        if (!(b && b.y - p.y < 620 && clear(x, p.y, b.y))) continue;
        const col = S.kit && S.kit.column(Math.round(b.y + 4 - p.y - 8)); if (col) { S.sup.cols.push({ x, y0: p.y + 8, y1: b.y + 4, art: col }); continue; }          // (from just under the walk line: the ledge's own art covers its head)
        S.sup.cols.push({ x, y0: yU, y1: b.y + 4 });
        if (sup === 'arches' && b.y - p.y > 130) S.sup.braces.push({ x: x + 22, y: yU, f: 1 }, { x: x - 22, y: yU, f: -1 }); }
    } else if (sup === 'brackets' && !p.kit) {
      const at2 = p.attach === 'left' ? [[p.x1 + 4, 1]] : p.attach === 'right' ? [[p.x2 - 4, -1]] : [[p.x1 + 30, 1], [p.x2 - 30, -1], ...(len > 520 ? [[(p.x1 + p.x2) / 2 - 24, -1], [(p.x1 + p.x2) / 2 + 24, 1]] : [])];
      for (const [x, f] of at2) S.sup.braces.push({ x, y: yU, f });
    } else if (sup === 'chains') {
      for (const x0 of len < 300 ? [(p.x1 + p.x2) / 2] : [p.x1 + 40, p.x2 - 40]) { const x = Math.round(x0), a = above(x, p.y); if (a && p.y - a.y < 520 && clear(x, a.y + 20, p.y)) S.chains.push({ x, y1: a.y + LEDGE_BAND - 12, y2: p.y + 4 }); }
    }
  }
  // ---- nothing hangs in the air. Whatever the pass above left unheld (earth and rock clods, timber with no legs of its own, a ledge
  // whose columns had no clear place to stand, a bracket piece away from any wall) is held now, by the first of these that makes
  // sense: its end built into a wall or cliff (a brace under it), posts to whatever lies beneath wherever there is a clear place
  // for one, chains from the ledge above or (indoors) the ceiling, and failing all of those a post under its middle regardless.
  const held = (p) => (p.kitFeet && p.kitFeet.length) || S.sup.cols.some(c => !c.own && c.x > p.x1 - 2 && c.x < p.x2 + 2 && c.y0 > p.y - 2 && c.y0 < p.y + 44)
    || S.chains.some(c => c.x > p.x1 - 2 && c.x < p.x2 + 2 && Math.abs(c.y2 - p.y) < 8) || S.sup.braces.some(b => b.x > p.x1 - 30 && b.x < p.x2 + 30 && Math.abs(b.y - (p.y + LEDGE_BAND - 10)) < 4);
  const cliff = (p, x, side) => geo.plats.some(q => q.ground && q.y <= p.y + 6 && (side < 0 ? Math.abs(q.x2 - x) < 14 : Math.abs(q.x1 - x) < 14));          // a ground mass that rises to it at that end
  // (a post is cut from the pier of the ledge it holds; a stone one goes on down behind a timber deck to stone or the ground)
  const post = (p, x, b) => { const ref = p.kitRef, stone = S.kit && ref && S.kit.stoneRef(ref); while (stone && b && !b.ground && (b.kitDeck === 'w' || !((b.kitFeet || []).length >= 3 || supOf(b).some(sx => Math.abs(sx - x) < 56)))) { const n = below(x, b.y); if (!n) break; b = n; }
    const yU = p.y + LEDGE_BAND - 10, H = Math.round(b.y + 4 - p.y - 8), col = S.kit && (S.kit.pillars.length ? S.kit.column(H) : null) || S.kit && (ref ? S.kit.post(H, ref) : S.kit.column(H)); S.sup.cols.push(col ? { x, y0: p.y + 8, y1: b.y + 4, art: col } : { x, y0: yU, y1: b.y + 4 }); };
  // The rule (both critics, and the owner's mark-ups): a ledge has a support within a stride of each end, and no stretch of it
  // runs more than about 380 between supports. Posts stand over a post of the tier below where one is near.
  S.sup.unheld = 0;
  if (S.kit) return;          // (the owner's call, 2026-12-07: on a kit map nothing is propped up with stretched art; a high walk floats)
  const colXs = () => S.sup.cols.map(c => c.x);
  const supOf = (p) => [...(p.kitFeet || []).map(f => f.x), ...S.sup.cols.filter(c => !c.own && c.x > p.x1 - 2 && c.x < p.x2 + 2 && c.y0 > p.y - 2 && c.y0 < p.y + 44).map(c => c.x), ...S.chains.filter(c => c.x > p.x1 - 2 && c.x < p.x2 + 2 && Math.abs(c.y2 - p.y) < 8).map(c => c.x)].sort((a, b) => a - b);
  const span = (p) => cliff(p, p.x1, -1) && cliff(p, p.x2, 1) && geo.plats.some(q => q.ground && Math.abs(q.y - p.y) < 8 && Math.abs(q.x2 - p.x1) < 14) && p.x2 - p.x1 < 520;          // (a deck between two banks at its own level; a long one still wants piers)
  const wants = (p) => { const len = p.x2 - p.x1, have = supOf(p), want = [], END = len < 220 ? len / 2 : 46;
    if (!have.length) { if (len < 220) want.push((p.x1 + p.x2) / 2); else { const n = Math.max(1, Math.ceil((len - 92) / 380)); for (let k = 0; k <= n; k++) want.push(p.x1 + 46 + (len - 92) * k / n); } }
    else {
      if (have[0] - p.x1 > 120 && !(p.attach === 'left' || cliff(p, p.x1, -1))) want.push(p.x1 + END);
      if (p.x2 - have[have.length - 1] > 120 && !(p.attach === 'right' || cliff(p, p.x2, 1))) want.push(p.x2 - END);
      // (what stands ON it: a pier of the tier above that comes down in mid span gets a post right under it)
      const hold = have.slice(), exact = [];
      for (const c of S.sup.cols) if (c.x > p.x1 + 14 && c.x < p.x2 - 14 && Math.abs(c.y1 - (p.y + 4)) < 8 && c.y0 < p.y - 60) { const near = Math.min(...hold.map(h => Math.abs(h - c.x)));
        if (near > 56 && ((p.kitFeet || []).length < 3 || near > 150) && !exact.some(e => Math.abs(e - c.x) < 90)) { exact.push(c.x); hold.push(c.x); } }
      const all = [...hold, ...want].sort((u, v) => u - v);
      for (let k = 0; k < all.length - 1; k++) { const gap = all[k + 1] - all[k]; if (gap > 430) { const n = Math.ceil(gap / 380); for (let q = 1; q < n; q++) want.push(all[k] + gap * q / n); } }
      want.unshift(...exact); want.exact = exact.length;
    }
    return { have, want, len }; };
  const ledges = geo.plats.filter(p => !(p.ground || p.roof || p.block || p.art));
  // pass 1: posts, wherever one can stand clear (a rope or an exit in the way moves it along the ledge)
  const softClear = (x, y0, y1) => !M.portals.some(po => Math.abs(po.x - x) < 64 && po.y > y0 && po.y - 220 < y1);
  for (const strict of [true, false, false]) for (const p of strict ? ledges : ledges.slice().sort((u, v) => u.y - v.y)) { /* the second pass runs from the top down: what a chain hangs from is settled first */
    if (span(p)) continue; const { have, want, len } = wants(p), put = have.slice(), yU = p.y + LEDGE_BAND - 10;
    if (strict && !S.kit && !have.length) {          // (no kit: a brace where its end is built into a wall or a cliff)
      if (p.attach === 'left' || p.x1 < 100 || cliff(p, p.x1, -1)) S.sup.braces.push({ x: p.x1 + 4, y: yU, f: 1 });
      if (p.attach === 'right' || p.x2 > geo.w - 100 || cliff(p, p.x2, 1)) S.sup.braces.push({ x: p.x2 - 4, y: yU, f: -1 });
    }
    const free = (x) => { if (x < p.x1 + 14 || x > p.x2 - 14) return null; const b = below(x, p.y); return b && b.y - p.y < 900 && (strict ? clear(x, p.y, b.y) : softClear(x, p.y, b.y) && !geo.ropes.some(o => Math.abs(o.x - x) < 26 && o.y2 > p.y - 20 && o.y1 < b.y + 20)) && !put.some(q => Math.abs(q - x) < 80) ? b : null; };
    let wi = 0; for (const x0 of want) {
      let x = Math.round(x0 / AP) * AP, b = null;
      if (wi++ < (want.exact || 0)) { for (const d of [0, -12, 12, -24, 24]) if ((b = free(x + d))) { x += d; break; } if (b) { post(p, x, b); put.push(x); } continue; }          /* under the pier it carries, or not at all */
      const near = strict ? colXs().filter(cx => Math.abs(cx - x) < 110 && !put.includes(cx)).sort((u, v) => Math.abs(u - x) - Math.abs(v - x))[0] : null;          // (over a post of the tier below)
      if (near != null && (b = free(near))) x = near;
      for (let d = 0; !b && d <= (strict ? Math.min(160, len / 2) : len / 2); d += 18) for (const sg of d ? [-1, 1] : [1]) { const xx = x + sg * d; if ((b = free(xx))) { x = xx; break; } }
      if (b) { post(p, x, b); put.push(x); continue; }
      // pass 2 only: a chain UP to a ledge that is itself held near there (a chain holds what hangs at its lower end), or an interior's ceiling
      if (!strict) { const a = above(x, p.y), aOk = a && supOf(a).some(sx => Math.abs(sx - x) < 200); if (aOk || (inside && !a)) { S.chains.push({ x: Math.round(x), y1: aOk ? a.y + LEDGE_BAND - 12 : 0, y2: p.y + 4 }); put.push(x); } }
    }
  }
  for (const p of ledges) { if (span(p) || supOf(p).length) continue;
    let ok = false; for (const x0 of [(p.x1 + p.x2) / 2, p.x1 + 20, p.x2 - 20]) { const x = Math.round(x0 / AP) * AP, b = below(x, p.y) || geo.plats.filter(q => q !== p && x >= q.x1 && x <= q.x2 && q.y > p.y + 20).sort((u, v) => u.y - v.y)[0]; if (b) { post(p, x, b); ok = true; break; } }
    if (!ok && !S.sup.braces.some(b => b.x > p.x1 - 30 && b.x < p.x2 + 30 && Math.abs(b.y - (p.y + LEDGE_BAND - 10)) < 4)) S.sup.unheld++;
  }
}
function drawSupports(rd, S, vx0, vx1, LT) {
  const U = S.sup; if (!U || U.shaft.layer < 0) return;
  const D = U.own ? [LT[0], LT[1], LT[2], 1] : [LT[0] * 0.82, LT[1] * 0.82, LT[2] * 0.85, 1], r = U.shaft;
  for (const c of U.cols) {
    if (c.own || c.x < vx0 - 60 || c.x > vx1 + 60 || c.y1 - c.y0 < 8) continue;
    if (c.art) { if (c.art.r.layer >= 0) rd.quad(c.art.r, c.x - c.art.w / 2, c.y0, c.art.w, c.art.h); continue; }          // (a kit's own post: lit as the ledge it holds, so the two match)
    for (let y = c.y0; y < c.y1; y += 512) { const hgt = Math.min(512, c.y1 - y); rd.quad({ layer: r.layer, u0: r.u0, u1: r.u1, v0: r.v0, v1: r.v0 + (r.v1 - r.v0) * hgt / 512 }, c.x - 22, y, 44, hgt, D); }
    rd.quad(U.cap, c.x - 30, c.y1 - 16, 60, 16, D); rd.quad(U.cap, c.x - 30, c.y0, 60, 16, D);          // (a base and a capital)
  }
  if (U.brace && U.brace.layer >= 0) for (const b of U.braces) { if (b.x < vx0 - 60 || b.x > vx1 + 60) continue; rd.affine(U.brace, [b.f, 0, 0, 1, b.x, b.y], 0, 0, 48, 48, D); }
}

const DEV_KITS = new URLSearchParams(globalThis.location?.search || '').get('kits');          // (?kits=marsh,river: try kits on any map)
const dressed = (th0) => { const th = kitTex(DEV_KITS ? { ...th0, kits: DEV_KITS.split(',') } : th0); return (th.dress ? { ...th, props: [...(th.props || []), ...dressOf(th)] } : th); };
export async function buildScene(M) {
  const at = G.rd.atlas, geo = M.geo, th00 = THEMES[M.def.theme || M.area.theme] || THEMES.wilds, mk0 = kitsFor(M.def), th = dressed(mk0.length && mk0 !== th00.kits ? { ...th00, kits: mk0 } : th00), r = rng(hashStr(M.def.id) ^ 0x9e3779b9);
  const S = { theme: th, platSprites: [], stairs: [], chunks: [], far: [], props: { far: [], back: [], mid: [], front: [] }, buildings: [], lights: [], ropes: [], chains: [], deep: null, wall: null, light: th.light || [1, 1, 1] };
  Object.assign(G.rd.sky, { top: th.sky.top, mid: th.sky.mid, bot: th.sky.bot, fog: th.sky.fog, orb: th.sky.orb.slice(), orbCol: th.sky.orbCol, stars: th.sky.stars, vignette: th.sky.vignette, dark: 0 });
  const [top, fill, ledge, wall] = await Promise.all([bitmap(th.ground.top), bitmap(th.ground.fill), bitmap(th.ledge.tex), th.backwall ? bitmap(th.backwall.tex) : null]);
  // (`src@2`: a sheet enlarged with hard pixels, for the kit walks drawn at KIT_UP)
  const pages = new Map(); const page = (src) => { if (!pages.has(src)) { const [f, up] = src.split('@'); pages.set(src, up ? bitmapFile(f).then(bm => bm && createImageBitmap(bm, { resizeWidth: bm.width * +up, resizeHeight: bm.height * +up, resizeQuality: 'pixelated' })) : bitmapFile(src)); } return pages.get(src); };
  // the platform-topper kit and the pixel materials (tools/themes_new/refs.py: kit, strip, mat)
  const K = th.kit, kbm = K ? await page(K.flat_turf_or_paving.src) : null, seamBm = K && K.seam ? await bitmap(K.seam) : null;          // (the topper's own seamless stone: its blocks and columns are cut from it)
  const KS = await KitSet.make(at, th, page, hashStr(M.def.id) ^ 0x51ab); S.kit = KS;          // (the biome's own walkways: gfx/kits.js)
  const gmat = th.gmat ? await bitmap(th.gmat) : null, cmat = th.cmat ? await bitmap(th.cmat) : null;
  const GS = th.gstrips || [], gstrip = GS.length ? GS[Math.floor(r() * GS.length)] : null, gsbm = gstrip ? await page(gstrip.src) : null;
  const town = M.def.kind === 'town';
  // the moon (or dead sun) rides above the tallest far layer, never behind a silhouette
  if (!th.backwall && th.far && th.far.length) { const o = G.rd.sky.orb, top = 0.94 - Math.max(...th.far.map(f => f.height)) * 1.25; if (o[1] + o[2] * 1.4 > top) o[1] = Math.max(0.07, top - o[2] * 1.6); }

  // ---- ground: fill body, a top band of the walk surface, a lip, and side cliffs where it steps. The tiles keep
  // their own resolution; the shading over them is banded, not smooth.
  const grounds = geo.plats.filter(p => p.ground);
  for (let gi = 0; gi < grounds.length; gi++) {
    const p = grounds[gi], L = grounds[gi - 1], R = grounds[gi + 1];
    if (gsbm) { S.chunks.push(...groundStrip(at, p, L, R, gsbm, gstrip, gmat || fill, th, r)); continue; }
    for (let x = p.x1; x < p.x2; x += CH) {
      const w = Math.min(CH, p.x2 - x), cw = Math.ceil(w / AP), chh = Math.ceil(GROUND_H / AP), [c, g] = mkGrid(cw, chh);
      tile(g, fill, 0, 0, cw, chh, tsc(th.ground.fill) / AP, x / AP);
      tile(g, top, 0, 0, cw, Math.round(34 / AP), tsc(th.ground.top) / AP, x / AP);
      // banded falloff into the dark below the walk surface
      for (const [y0, a] of [[17, 0.1], [20, 0.12], [34, 0.12], [52, 0.14], [74, 0.16]]) { g.fillStyle = `rgba(0,0,0,${a})`; g.fillRect(0, Math.round(y0), cw, chh); g.globalAlpha = 1; }
      g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(0, 16, cw, 2);
      g.fillStyle = 'rgba(255,240,210,0.16)'; g.fillRect(0, 0, cw, 1);
      lip(g, th.ground, cw, r, 1 / AP);
      // cliff faces where it drops to lower ground (or at the map's edge): a lit rim, then banded shade
      const edge = (left) => { for (let i = 0; i < 4; i++) { g.fillStyle = `rgba(0,0,0,${0.62 - i * 0.14})`; g.fillRect(left ? i * 3 : cw - (i + 1) * 3, 1, 3, chh); } g.fillStyle = 'rgba(255,240,210,0.12)'; g.fillRect(left ? 0 : cw - 1, 0, 1, 18); };
      if (x === p.x1 && (!L || L.y > p.y)) edge(true);
      if (x + w >= p.x2 && (!R || R.y > p.y)) edge(false);
      S.chunks.push({ r: at.addCanvas(c, 'map'), x, y: p.y - FACE_UP, w: cw * AP, h: chh * AP, x2: x + w });
    }
  }
  if (th.stairs && th.stairs.rect && !gsbm) { const st = propSprite({ src: th.stairs.src, rect: th.stairs.rect, h: 80 }); for (let gi = 0; gi < grounds.length - 1; gi++) { const a = grounds[gi], b = grounds[gi + 1]; if (a.y === b.y) continue; const up = b.y < a.y; S.stairs.push({ s: st, x: a.x2, y: Math.max(a.y, b.y), up, h: Math.abs(a.y - b.y) }); } }
  { const [c, g] = mk(512, 512); tile(g, gmat || fill, 0, 0, 512, 512, gmat ? tsc(th.gmat) : tsc(th.ground.fill), 0); /* the deep earth is the ground's own body, darker */ strata(g, 512, 512, 0, rng(hashStr(M.def.id) ^ 77)); g.fillStyle = 'rgba(2,2,5,0.86)'; g.fillRect(0, 0, 512, 512); S.deep = { r: at.sub(at.addCanvas(c, 'map'), 1, 1, 510, 510), grounds }; }

  // a pit is backed by the dark of the earth, not by the sky (the banks are thick)
  S.pits = [...grounds.filter(p => p.sunk).map(p => ({ x1: p.x1 - Math.ceil(p.sunk / 38) * 58 - 4, x2: p.x2 + Math.ceil(p.sunk / 38) * 58 + 4, y1: p.y - p.sunk + 8, y2: p.y + 8 })), ...grounds.filter(p => p.pit).map(p => { const L = grounds.find(q => Math.abs(q.x2 - p.x1) < 3 && q.y < p.y), R = grounds.find(q => Math.abs(q.x1 - p.x2) < 3 && q.y < p.y); return L && R ? { x1: p.x1 - 2, x2: p.x2 + 2, y1: Math.max(L.y, R.y) + 8, y2: p.y + 8 } : null; })].filter(Boolean);
  // ---- ledges: every ledge is built from the theme's own ledge art as a 3-slice (end cap, a repeating middle, end
  // cap), so a ledge of any length reads as one solid piece of the set and never as a texture strip with teeth.
  // One main style per map (a second for the little stepping stones), bridges now and then on long spans.
  const LS = th.ledgeSprites || [], BR = th.bridges || [];
  const mainL = LS.length ? LS[Math.floor(r() * LS.length)] : null, stepL = LS.length ? LS[Math.floor(r() * LS.length)] : null;
  const blocks = [], blockChunks = [];
  for (const p of geo.plats) {
    if (p.ground || p.art) continue;
    if (town && !p.small) { p.roof = true; continue; }               // town ledges are rooftops (drawn with the building)
    const len = p.x2 - p.x1;
    if (KS) {
      let under = null, room = 400; for (const q of geo.plats) if (q !== p && q.x1 < p.x2 - 10 && q.x2 > p.x1 + 10) { if (q.y > p.y && q.x1 <= p.x1 + 10 && q.x2 >= p.x2 - 10 && (!under || q.y < under.y)) under = q; if (q.y < p.y) room = Math.min(room, p.y - q.y); }
      // (no stepping blocks on a kit map: a block is the kit's art tiled into a wall, and reads as wallpaper. The small ledges are the kit's own small pieces)
      // what a pier of it would stand on at x (the nearest foothold under it), and whether an exit stands there
      // (masonry bears on the ground, on a true arcade (three piers or more), or on a ledge that has a pier of its own right under that point)
      const carries = (q, x) => q.kitDeck !== 'w' && ((q.kitFeet || []).length >= 3 || (q.kitFeet || []).some(f => Math.abs(f.x - x) < 56));
      // (stone: a stone pier does not stop on a timber deck: it goes on down behind it to stone or to the ground)
      const env = { full: under, room, under: (x, stone) => { let b = null; for (const q of geo.plats) if (q !== p && !q.art && x >= q.x1 - 2 && x <= q.x2 + 2 && q.y > p.y + 30 && !(stone && !q.ground && !carries(q, x)) && (!b || q.y < b.y)) b = q; return b; },          // (nor on a thin shelf: masonry bears on masonry or on the ground)
        portal: (x) => M.portals.some(po => Math.abs(po.x - x) < 74 && po.y > p.y && po.y - p.y < 640) };
      const cs = KS.ledge(p, env); if (cs) { p.kit = true; S.chunks.push(...cs); continue; }
    }
    // a stepping stone half-way up is built as a solid block rising from the floor under it (it reads as something
    // you can stand on, never as a plank hanging in the air)
    if (K && kbm) {
      let below = null; if (p.small) for (const q of geo.plats) if (q !== p && q.x1 <= p.x1 + 10 && q.x2 >= p.x2 - 10 && q.y > p.y && (!below || q.y < below.y)) below = q;
      if (below && below.y - p.y < 300) p.block = below.y;
      const tl = kitLedge(at, kbm, K, p, r, p.block ? { bm: seamBm || cmat || gmat || fill, sc: seamBm ? 1 : tsc(cmat ? th.cmat : gmat ? th.gmat : th.ground.fill), h: p.block - p.y, own: !!seamBm } : null); if (p.block) { tl.block = true; blockChunks.push(tl); } else S.chunks.push(tl); continue;
    }
    if (p.small) { let below = null; for (const q of geo.plats) if (q !== p && q.x1 <= p.x1 + 10 && q.x2 >= p.x2 - 10 && q.y > p.y && (!below || q.y < below.y)) below = q;
      if (below && below.y - p.y < 300) { p.block = below.y; const bw = Math.ceil((len + 8) / AP), bh = Math.ceil((below.y - p.y + 14) / AP), [c, g] = mkGrid(bw, bh);
        tile(g, fill, 0, 0, bw, bh, tsc(th.ground.fill) / AP, p.x1 / AP); tile(g, top, 0, 0, bw, Math.round(30 / AP), tsc(th.ground.top) / AP, p.x1 / AP);
        for (const [y0, a] of [[14, 0.12], [17, 0.14], [28, 0.16]]) { g.fillStyle = `rgba(0,0,0,${a})`; g.fillRect(0, y0, bw, bh); }
        g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(0, 14, bw, 2); g.fillStyle = 'rgba(255,240,210,0.16)'; g.fillRect(0, 0, bw, 1);
        lip(g, th.ground, bw, r, 1 / AP);
        for (const left of [true, false]) for (let i = 0; i < 3; i++) { g.fillStyle = `rgba(0,0,0,${0.5 - i * 0.14})`; g.fillRect(left ? i * 2 : bw - (i + 1) * 2, 1, 2, bh); }
        S.chunks.push({ r: at.addCanvas(c, 'map'), x: p.x1 - 4, y: p.y - 5, w: bw * AP, h: bh * AP, x2: p.x2 + 4 }); continue; } }
    const L3 = !p.small && BR.length && len > 380 && r() < 0.3 ? BR[Math.floor(r() * BR.length)] : p.small ? stepL : mainL;
    const bm = L3 ? await page(L3.src) : null;
    if (bm) { S.chunks.push(...slice3(at, bm, L3, p)); continue; }
    for (let x = p.x1; x < p.x2; x += CH) {
      const w = Math.min(CH, p.x2 - x), H = 78, [c, g] = mk(w, H);
      ledgeArt(g, ledge, th.ledge.style, w, H, x === p.x1, x + w >= p.x2, r, x);
      S.chunks.push({ r: at.addCanvas(c, 'map'), x, y: p.y - 6, w, h: H, x2: x + w, ledge: true });
    }
  }
  // ---- the stepping blocks and stair treads, in the kit's own stone or timber. A block gives way to a structure whose art reaches
  // into it (an arcade's end tower, a bridge's abutment): its face stops short of that, so the two never run into one another.
  for (const p of blocks) {
    let x1 = p.x1 - 5, x2 = p.x2 + 5;
    // its body goes down to the GROUND under it (through a deck it seems to stand on: stone and crib-work bear on the earth)
    let base = p.block; { let lo = null; for (const q of geo.plats) if (q.ground && q.x1 <= p.x1 + 10 && q.x2 >= p.x2 - 10 && q.y > p.y && q.y - p.y < 640 && (!lo || q.y < lo.y)) lo = q; if (lo) base = Math.max(base, lo.y); }
    if (p.role !== 'stair') for (const c of S.chunks) { if (!c.ledge || c.y > base || c.y + c.h < p.y - 4) continue;
      if (c.x2 > x1 - 44 && c.x2 < x1 + 50 && c.x < x1) x1 = c.x2 - 16; else if (c.x < x2 + 44 && c.x > x2 - 50 && c.x2 > x2) x2 = c.x + 16; }          // (no slit between a block and the pier beside it: it runs in behind)
    const ch = kitBlock(at, KS, p, r, { bm: cmat || gmat || fill, sc: tsc(cmat ? th.cmat : gmat ? th.gmat : th.ground.fill), h: base - p.y, x1, x2 }); ch.block = true; blockChunks.push(ch);
  }
  S.chunks.unshift(...blockChunks);
  { const g0 = S.chunks.filter(c => !c.ledge || c.block), led = S.chunks.filter(c => c.ledge && !c.block).sort((u, v) => u.y - v.y); S.chunks = [...g0, ...led]; }          // (upper ledges first: a pier that runs past a lower deck goes behind it)          // (first: the ground's top band and the ledges are drawn over a block's foot and flanks)
  // ---- the uneven kit art the layout placed by name (sagging bridges, stairs and ramps, lifts): drawn as it is, where
  // its footholds were laid; a stair's foot is sunk to the ground it stands on, a lift hangs by chains from what is over it
  for (const a of geo.arts || []) {
    const q = pieceById(a.id), bm = q && await page(q.src); if (!bm) continue;
    const H = a.cut != null ? Math.max(8, Math.min(q.h, Math.round(a.cut - a.y + 7))) : q.h, [c, g] = mk(q.w, H); g.imageSmoothingEnabled = false;
    if (a.flip) { g.translate(q.w, 0); g.scale(-1, 1); } g.drawImage(bm, q.rect[0], q.rect[1], q.w, H, 0, 0, q.w, H);
    S.chunks.push({ r: at.addCanvas(c, 'map'), x: a.x, y: a.y, w: q.w, h: H, x2: a.x + q.w, ledge: true });
    for (const hx of a.hang || []) { const X = a.x + hx; let up = null; for (const o of geo.plats) if (!o.ground && X > o.x1 + 6 && X < o.x2 - 6 && o.y < a.y - 20 && (!up || o.y > up.y)) up = o;
      if (up || th.backwall) S.chains.push({ x: X, y1: up ? up.y + 28 : 0, y2: a.y + 3 }); }
  }
  // ---- what holds a stone ledge up: columns down to whatever lies beneath, or chains from above where
  // nothing does (earth, roots and rock clods float as the genre allows; pieces with legs carry their own)
  // (a topper kit's ledges stand on columns of the topper's own seamless stone: same hue, same light)
  { const seam = !KS ? seamBm : null; if (!town) supports(S, M, th, r, seam || cmat || ledge || fill, seam ? 1 : cmat ? tsc(th.cmat) : tsc(th.ledge.tex), !!seam); }
  // ---- backwall (interiors)
  if (wall) { const sc = tsc(th.backwall.tex), N = (n) => Math.max(1, Math.round(512 / (n * sc))) * n * sc, WW = N(wall.width), WH = N(wall.height), [c, g] = mk(WW, WH); tile(g, wall, 0, 0, WW, WH, tsc(th.backwall.tex), 0); const t = th.backwall.tint; g.globalCompositeOperation = 'multiply'; g.fillStyle = rgb(t); g.fillRect(0, 0, WW, WH); g.globalCompositeOperation = 'source-over'; g.fillStyle = `rgba(0,0,0,${th.backwall.dim ?? 0.42})`; g.fillRect(0, 0, WW, WH);
    // big soft stains and damp patches (wrapping at the edges) so the wall repeats every 512 units, not every tile
    for (let i = 0; i < 9; i++) { const cx = r() * WW, cy = r() * WH, rr = 70 + r() * 150, dark = r() < 0.7, gr = g.createRadialGradient(0, 0, 0, 0, 0, rr);
      gr.addColorStop(0, dark ? 'rgba(0,0,0,0.32)' : 'rgba(255,240,210,0.07)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr;
      for (const dx of [-WW, 0, WW]) for (const dy of [-WH, 0, WH]) { g.save(); g.translate(cx + dx, cy + dy); g.scale(1, 0.75 + r() * 0.0); g.fillRect(-rr, -rr, rr * 2, rr * 2); g.restore(); } }
    S.wall = { r: at.sub(at.addCanvas(c, 'map'), 1, 1, WW - 2, WH - 2), w: WW, h: WH, alpha: th.backwall.alpha ?? 1 }; }
  // ---- far silhouettes
  // (open air: a faint bank of cloud rides behind everything, so the sky has depth before the first ridge)
  const farList = th.backwall || !th.far || !th.far.length || th.far.some(f => f.kind === 'clouds') ? th.far || [] : [{ kind: 'cloudbank', color: th.sky.mid.map((v, k) => Math.max(v * 1.35, th.sky.bot[k] * 0.62) + 0.035), parallax: 0.04, height: 0.7, sky: true }, ...th.far];
  for (const f of farList) { const [c0, g0] = mk(1016, 420), lit = []; silhouette(g0, f.kind, 1016, 420, r, lit);
    // (a hard edge at the figures' own pixel size, the haze inside in flat bands: no blocks coarser than the heroes, no airbrush)
    { const d = g0.getImageData(0, 0, 1016, 420), a = d.data; for (let i = 0; i < a.length; i += 4) { a[i + 3] = a[i + 3] > 110 ? 255 : 0; a[i] = a[i + 1] = a[i + 2] = Math.min(255, Math.round(a[i] / 21) * 21); } g0.putImageData(d, 0, 0); }
    const c = c0;
    // aerial perspective: the farther a layer, the more of the horizon's light it takes (the nearest stays the darkest)
    const sk = th.sky.top, fi = farList.filter(q => !q.sky).indexOf(f), fn = Math.max(1, farList.filter(q => !q.sky).length - 1), air = th.backwall || f.sky ? 0 : 0.56 - 0.4 * fi / fn;
    const col = f.color.map((v, k) => Math.max(v, sk[k] * 1.25 + 0.05) * (1 - air) + (th.sky.mid[k] * 0.55 + th.sky.bot[k] * 0.45) * air);
    let glow = null; if (lit.length) { const [c2, g2] = mk(1016, 420); g2.fillStyle = '#fff'; for (const dx of [-1016, 0, 1016]) for (const [lx, ly, lw, lh] of lit) g2.fillRect(Math.round(lx + dx), Math.round(ly), lw, lh); glow = at.addCanvas(c2, 'map'); }
    S.far.push({ r: at.addCanvas(c, 'map'), color: f.sky ? f.color : col, parallax: f.parallax, height: f.height, glow, sky: !!f.sky }); }
  // ---- ropes
  S.ropeTex = at.addCanvas(ropeArt(th.rope), 'map'); S.ropeKind = th.rope; S.chainTex = at.addCanvas(ropeArt('chain'), 'map'); S.ropeW = S.ropeKind.startsWith('ladder') ? 34 : 22; S.ropeH = 64; S.chainW = 13; S.chainH = 64;
  if (KS) { const a = KS.any(KS.ropes), b = KS.any(KS.chains), ra = a && KS.strand(a), cb = b && KS.strand(b); if (ra) { S.ropeTex = ra.r; S.ropeW = ra.w; S.ropeH = ra.h; S.ropeKind = 'kit'; } if (cb) { S.chainTex = cb.r; S.chainW = cb.w; S.chainH = cb.h; } }
  // ---- ladders: every rope flagged as a ladder (and every climbable in a ladder-themed map) gets one seamless ladder
  { const Ld = KS && KS.ladders.length ? KS.any(KS.ladders) : th.ladders && th.ladders.length ? th.ladders[Math.floor(r() * th.ladders.length)] : null, bm = Ld ? await page(Ld.src) : null;
    S.ladders = new Map();
    // one kind of climb a map (layout.js th.climb): every climbable is a ladder standing to the floor, or every one a rope, or every one a net
    if (bm && geo.climb === 'ladder') for (const rp of geo.ropes) S.ladders.set(rp, ladderCanvas(at, bm, Ld, rp.y1 - 18, rp.y2 + 6));
    const nets = KS ? KS.kits.flatMap(k => k.nets || []).filter(n => KITWALK[n.id]) : [];
    if (geo.climb === 'net' && nets.length) { const n = nets[Math.floor(r() * nets.length)], nb = await page(n.src); if (nb) for (const rp of geo.ropes) S.ladders.set(rp, netCanvas(at, nb, n, KITWALK[n.id].mesh, rp.y2 + 30 - (rp.y1 - 18))); } }
  // ---- town facades under the rooftops
  if (town && th.facade) await facades(S, M, th, r);
  // ---- props (their sheets first: pixel-grid art is enlarged onto the atlas as it is placed)
  const sheets = new Map(); for (const src of new Set((th.props || []).filter(d => d.up > 1).map(d => d.src))) sheets.set(src, await page(src));
  if (housesOf(M).length || M.def.flags) { const src = bannerProp('order', 'wall').src; sheets.set(src, await page(src)); }
  placeProps(S, M, th, r, sheets);
  // ---- portal frames + rune disc
  const doors = th.doors || [];
  for (const po of M.portals) { po.door = null; po.doorH = 0; }
  M.scene = S;
  return S;
}

function lip(g, gr, w, r, sc = 1) {
  g.save(); g.scale(sc, sc); w /= sc; lipBody(g, gr, w, r); g.restore();
}
function lipBody(g, gr, w, r) {
  const c = gr.lipColor || [0.3, 0.4, 0.2];
  if (gr.lip === 'grass' || gr.lip === 'moss') {
    for (let x = 0; x < w; x += 3) { const h = gr.lip === 'moss' ? 3 + r() * 6 : 4 + r() * 11, k = 0.55 + r() * 0.6; g.fillStyle = rgb([c[0] * k, c[1] * k, c[2] * k]); g.fillRect(x, 1 - (gr.lip === 'grass' ? h * 0.55 : 0), 2 + r() * 2, h); }
    g.fillStyle = rgb([c[0] * 0.5, c[1] * 0.5, c[2] * 0.5], 0.8); g.fillRect(0, 3, w, 3);
  } else if (gr.lip === 'slime') { for (let x = 0; x < w; x += 9 + r() * 22) { const h = 5 + r() * 26; g.fillStyle = rgb(c, 0.75); g.beginPath(); g.roundRect(x, 0, 5 + r() * 6, h, 4); g.fill(); } g.fillStyle = rgb(c, 0.8); g.fillRect(0, 0, w, 4); }
  else if (gr.lip === 'snow') { g.fillStyle = rgb(c); for (let x = 0; x < w; x += 14) { g.beginPath(); g.ellipse(x + 7, 3, 12, 5 + r() * 5, 0, 0, 7); g.fill(); } }
  else if (gr.lip === 'bone') { for (let x = 8; x < w; x += 26 + r() * 60) { g.fillStyle = rgb(c, 0.9); g.beginPath(); g.arc(x, 4, 4 + r() * 3, 0, 7); g.fill(); g.fillRect(x + 6, 3, 9 + r() * 10, 3); } }
  else if (gr.lip === 'ash') { for (let x = 0; x < w; x += 4) { g.fillStyle = rgb(c, 0.25 + r() * 0.4); g.fillRect(x, 0, 4, 2 + r() * 4); } }
  else if (gr.lip === 'stone') { g.fillStyle = rgb(c, 0.55); g.fillRect(0, 0, w, 3); for (let x = 30; x < w; x += 60 + r() * 120) { g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(x, 0, 2, 5); } }
}
/** The body of the ground is not one flat fill: broken seams of strata every forty-odd units and stones bedded in it,
 *  in flat tones on the art's grid (no gradients). Drawn on a canvas at one pixel per world unit, from row y0 down. */
function strata(g, w, H, y0, rr) {
  for (let y = y0 + rr() * 20; y < H - 6; y += 34 + rr() * 22) for (let x = -rr() * 60; x < w;) { const l = 40 + rr() * 110, yy = Math.round(y / 2) * 2 + ((rr() * 3) | 0) * 2;
    g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(Math.round(x), yy, Math.round(l), 2); g.fillStyle = 'rgba(255,240,210,0.07)'; g.fillRect(Math.round(x) + 2, yy + 2, Math.round(l) - 4, 2); x += l + rr() * 40; }
  for (let n = Math.round(w * (H - y0) / 7000); n > 0; n--) { const sw = 2 * Math.round(6 + rr() * 13), sh = 2 * Math.round(3 + rr() * 6), x = 2 * Math.round(rr() * (w - sw) / 2), y = 2 * Math.round((y0 + 6 + rr() * (H - y0 - sh - 12)) / 2);
    g.fillStyle = 'rgba(0,0,0,0.34)'; g.fillRect(x, y, sw, sh); g.fillStyle = 'rgba(255,240,210,0.10)'; g.fillRect(x + 2, y, sw - 4, 2); g.fillStyle = 'rgba(255,240,210,0.05)'; g.fillRect(x + 2, y + 2, sw - 4, sh - 4); g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x + 2, y + sh - 2, sw - 2, 2); }
}
/** A ledge from the biome's topper kit, at one world unit per pixel: its left end cap, flats (plain and weathered, at
 * random, the last one cut to fit exactly), its right end cap. With `block`, the stepping stone's body of the theme's
 * material runs down to the floor under it. */
function kitLedge(at, bm, K, p, r, block) {
  const over = 6, W = Math.ceil(p.x2 - p.x1 + over * 2), wk = K.walk, top = 0, bodyH = block ? Math.ceil(block.h + 14) : 0;
  const H = Math.max(K.flat_turf_or_paving.rect[3], K.suspended_ledge.rect[3]) + bodyH, [c, g] = mk(W, H); g.imageSmoothingEnabled = false;
  const put = (q, sx, sw, dx, dy = 0) => { const [rx, ry, , rh] = q.rect; if (sw > 0) g.drawImage(bm, rx + sx, ry, sw, rh, dx, dy, sw, rh); };
  if (block) {    // body first: the material, banded dark toward the floor, lit left edge and shadowed right
    const mh = bodyH; tile(g, block.bm, 0, 16, W, mh, block.sc, p.x1); if (!block.own) for (const [y0, a] of [[16, 0.16], [40, 0.14], [80, 0.14]]) { g.fillStyle = `rgba(0,0,0,${a})`; g.fillRect(0, y0, W, mh + 16 - y0); }
    for (let i = 0; i < 3; i++) { g.fillStyle = `rgba(0,0,0,${0.5 - i * 0.14})`; g.fillRect(W - (i + 1) * 3, 16, 3, mh); } g.fillStyle = 'rgba(255,240,210,0.1)'; g.fillRect(0, 16, 2, mh);
    if (!block.own) { g.fillStyle = 'rgba(8,6,14,0.3)'; g.fillRect(0, 16, W, mh); }          // (own: the topper's own stone keeps the ledges' light, so the block matches them)
    for (let k = 0; k < W * mh / 900; k++) { const cx = Math.floor(r() * W / AP) * AP, cy = 18 + Math.floor(r() * (mh - 4) / AP) * AP; g.fillStyle = r() < 0.75 ? 'rgba(0,0,0,0.45)' : 'rgba(255,240,210,0.12)'; g.fillRect(cx, cy, AP * (1 + (r() * 3 | 0)), AP); }      // chips and cracks
  }
  const cl = K.left_end_cap.rect[2], cr = K.right_end_cap.rect[2];
  if (!block && W <= K.suspended_ledge.rect[2] + 8 && W >= K.suspended_ledge.rect[2] - 30) { const q = K.suspended_ledge, sw = q.rect[2]; put(q, 0, sw, Math.round((W - sw) / 2)); }
  else if (W < cl + cr) { const hl = Math.floor(W / 2); put(K.left_end_cap, 0, hl, 0); put(K.right_end_cap, cr - (W - hl), W - hl, hl); }
  else {
    put(K.left_end_cap, 0, cl, 0); let x = cl; const end = W - cr;
    while (x < end) { const q = end - x >= 124 || end - x < 62 ? (r() < 0.35 ? K.weathered_flat : K.flat_turf_or_paving) : K.single_tile_flat, sw = Math.min(q.rect[2], end - x); put(q, 0, sw, x); x += sw; }
    put(K.right_end_cap, 0, cr, end);
  }
  return { r: at.addCanvas(c, 'map'), x: p.x1 - over, y: p.y - wk, w: W, h: H, x2: p.x2 + over, ledge: true };
}
/** A solid stepping block or stair tread in a kit's own deck: the theme's material down to the floor, the deck's top across it. */
function kitBlock(at, KS, p, r, b) {
  const X1 = b.x1 ?? p.x1 - 5, X2 = b.x2 ?? p.x2 + 5, W = Math.ceil(X2 - X1), H = Math.ceil(b.h + 2), wk = 4, [c, g] = mk(W, H + wk); g.imageSmoothingEnabled = false;
  // the body: the kit's own stone or timber (its pier, course on course), so a block belongs to the walks beside it; the theme's material where a kit has none
  if (KS.mass(g, 3, wk, W - 6, H, X1)) { /* the kit's own stone, in its own light */ }
  else { tile(g, b.bm, 3, wk, W - 6, H, b.sc, p.x1); for (const [y0, a] of [[wk, 0.3], [wk + 34, 0.12], [wk + 80, 0.14]]) { g.fillStyle = `rgba(6,5,12,${a})`; g.fillRect(3, y0, W - 6, H); } }
  for (let i = 0; i < 3; i++) { g.fillStyle = `rgba(0,0,0,${0.5 - i * 0.14})`; g.fillRect(W - 3 - (i + 1) * 3, wk, 3, H); } g.fillStyle = 'rgba(255,240,210,0.1)'; g.fillRect(3, wk, 2, H);
  KS.deckTop(g, W, wk, 20); g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(3, wk + 17, W - 6, 4);
  return { r: at.addCanvas(c, 'map'), x: X1, y: p.y - wk, w: W, h: H + wk, x2: X2, ledge: true };
}
/** A run of ground with a themed walk surface (an 071-080 topper repeated along it) over a body of the theme's
 * material, at one world unit per pixel, in chunks; cliff faces shaded where it drops to lower ground. */
function groundStrip(at, p, L, R, bm, st, body, th, r) {
  const out = [], [rx, ry, rw, rh] = st.rect, wk = st.walk, H = GROUND_H + wk;
  for (let x = p.x1; x < p.x2; x += CH) {
    const w = Math.min(CH, p.x2 - x), [c, g] = mk(w, H); g.imageSmoothingEnabled = false;
    tile(g, body, 0, wk + 10, w, H - wk - 10, tsc(th.gmat || th.ground.fill), x);
    for (const [y0, a] of [[wk + 30, 0.12], [wk + 56, 0.16], [wk + 84, 0.2], [wk + 112, 0.24], [wk + 140, 0.3], [wk + 170, 0.36]]) { g.fillStyle = `rgba(4,3,8,${a})`; g.fillRect(0, y0, w, H - y0); }          // (the earth falls into the dark under the walk: the play surface is what reads)
    strata(g, w, H, wk + 40, rng(hashStr('strata') ^ (x * 31 + p.y)));
    { const sh0 = p.role === 'stair' ? Math.min(rh, (st.lip ?? wk + FACE_DOWN) + 2) : rh; for (let sx = -(((x % rw) + rw) % rw); sx < w; sx += rw) g.drawImage(bm, rx, ry, rw, sh0, sx, 0, rw, sh0); }          // (a stair tread shows its walk surface only: a frieze under every tread would read as a row of boxes)
    { const lip = st.lip ?? wk + FACE_DOWN; g.fillStyle = 'rgba(8,6,14,0.34)'; g.fillRect(0, lip, w, H - lip); g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, lip, w, 2); }      // the walk lip bright, everything under it a step down (the floor never competes with the play surface)
    const edge = (left) => { for (let i = 0; i < 4; i++) { g.fillStyle = `rgba(0,0,0,${0.6 - i * 0.13})`; g.fillRect(left ? i * 5 : w - (i + 1) * 5, wk + 2, 5, H); } };
    if (x === p.x1 && (!L || L.y > p.y + 60)) edge(true);          // (a cliff's face is shaded; the treads of a stair are one slope, not a row of boxes)
    if (x + w >= p.x2 && (!R || R.y > p.y + 60)) edge(false);
    out.push({ r: at.addCanvas(c, 'map'), x, y: p.y - wk, w, h: H, x2: x + w });
  }
  return out;
}
/** A ledge of any length from a 3-slice of the source sprite: its own left end + first repeat, the repeat as often as
 * it takes, and the last repeat + right end, so both joins are the sprite's own pixels (L.ap world units per source
 * pixel). One canvas per ledge. */
function slice3(at, bm, L, p) {
  const [rx, ry, , rh] = L.rect, over = 6, ap = L.ap || AP;
  const W = Math.ceil((p.x2 - p.x1 + over * 2) / ap), div = fit(W);
  const head = L.seg[1] - L.capL[0], tail = L.capR[1] - L.seg[0], sw = L.seg[1] - L.seg[0];
  const [c, g] = mk(W / div, rh / div); g.scale(1 / div, 1 / div); g.imageSmoothingEnabled = div > 1;
  const put = (sx, sw2, dx) => { if (sw2 > 0) g.drawImage(bm, rx + sx, ry, sw2, rh, dx, 0, sw2, rh); };
  if (W < head + tail) { const hl = Math.floor(W / 2); put(L.capL[0], hl, 0); put(L.capR[1] - (W - hl), W - hl, hl); }
  else {
    put(L.capL[0], head, 0); let x = head; const end = W - tail;
    while (x < end) { const w = Math.min(sw, end - x); put(L.seg[0], w, x); x += w; }
    put(L.seg[0], tail, end);
  }
  return [{ r: at.addCanvas(c, 'map'), x: p.x1 - over, y: p.y - L.top * ap, w: W * ap, h: rh * ap, x2: p.x1 - over + W * ap, ledge: true }];
}
/** A ladder of any height: one rung period of its art (Ld.ap world units per pixel) stacked from the floor up (the
 * bottom rung always sits the same height above the floor), rails standing a little proud of the ledge it leads onto.
 * Art on the heroes' pixel grid (Ld.up) is drawn that many times larger with hard pixels, as the heroes are. */
/** A climbing net H tall: its beam and first knots, the knot rows repeated, its frayed end. */
function netCanvas(at, bm, n, mesh, H) {
  const [rx, ry, rw, rh] = n.rect, [y0, y1] = mesh, tail = Math.min(44, rh - y1); H = Math.max(Math.round(H), y1 + tail); const [c, g] = mk(rw, H); g.imageSmoothingEnabled = false;
  g.drawImage(bm, rx, ry, rw, y1, 0, 0, rw, y1);
  for (let y = y1; y < H - tail; y += y1 - y0) { const h = Math.min(y1 - y0, H - tail - y); g.drawImage(bm, rx, ry + y0, rw, h, 0, y, rw, h); }
  g.drawImage(bm, rx, ry + rh - tail, rw, tail, 0, H - tail, rw, tail);
  return { r: at.addCanvas(c, 'map'), w: rw, h: H };
}
function ladderCanvas(at, bm, Ld, top, bot) {
  const [rx, ry, rw, rh] = Ld.rect, ap = Ld.ap || AP, H = Math.ceil((bot - top) / ap), up = (Ld.up || 1) / fit(H * (Ld.up || 1));
  const [c, g] = mk(rw * up, H * up); g.scale(up, up); g.imageSmoothingEnabled = up < 1;
  for (let y = H; y > 0; y -= rh) { const h = Math.min(rh, y); g.drawImage(bm, rx, ry + rh - h, rw, h, 0, y - h, rw, h); }
  return { r: at.addCanvas(c, 'map'), w: rw * ap, h: H * ap };
}
function ledgeArt(g, tex, style, w, H, capL, capR, r, ox) {
  const T = 30;
  g.save(); g.beginPath(); g.roundRect(0, 5, w, T, [capL ? 4 : 0, capR ? 4 : 0, capR ? 7 : 0, capL ? 7 : 0]); g.clip();
  tile(g, tex, 0, 5, w, T, 1, ox);
  const sh = g.createLinearGradient(0, 5, 0, 5 + T); sh.addColorStop(0, 'rgba(255,255,255,0.16)'); sh.addColorStop(0.18, 'rgba(0,0,0,0)'); sh.addColorStop(0.6, 'rgba(0,0,0,0.3)'); sh.addColorStop(1, 'rgba(0,0,0,0.75)');
  g.fillStyle = sh; g.fillRect(0, 5, w, T); g.restore();
  g.strokeStyle = 'rgba(0,0,0,0.8)'; g.lineWidth = 2; g.beginPath(); g.roundRect(1, 6, w - 2, T - 1, [capL ? 4 : 0, capR ? 4 : 0, capR ? 7 : 0, capL ? 7 : 0]); g.stroke();
  g.fillStyle = 'rgba(255,255,255,0.38)'; g.fillRect(capL ? 4 : 0, 6, w - (capL ? 4 : 0) - (capR ? 4 : 0), 2); g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, 14, w, 2);
  // what hangs beneath
  const y0 = 5 + T;
  if (style === 'wood') { for (let x = 28; x < w - 10; x += 150) { g.fillStyle = '#1c130c'; g.fillRect(x, y0, 9, 22); g.beginPath(); g.moveTo(x + 9, y0); g.lineTo(x + 36, y0); g.lineTo(x + 9, y0 + 22); g.fill(); } }
  else if (style === 'root') { for (let x = 6; x < w; x += 14 + r() * 30) { const h = 8 + r() * 38; g.strokeStyle = `rgba(${30 + r() * 20},${22 + r() * 12},14,0.95)`; g.lineWidth = 1.5 + r() * 3; g.beginPath(); g.moveTo(x, y0 - 2); g.quadraticCurveTo(x + (r() - 0.5) * 22, y0 + h * 0.6, x + (r() - 0.5) * 16, y0 + h); g.stroke(); } }
  else if (style === 'bone') { for (let x = 10; x < w; x += 22 + r() * 44) { g.fillStyle = `rgba(${170 + r() * 50},${160 + r() * 40},${130 + r() * 30},0.9)`; const h = 5 + r() * 16; g.beginPath(); g.moveTo(x - 3, y0 - 1); g.lineTo(x + 3, y0 - 1); g.lineTo(x, y0 + h); g.fill(); } }
  else if (style === 'iron') { for (let x = 12; x < w; x += 34) { g.fillStyle = '#0c0c0e'; g.beginPath(); g.arc(x, 20, 3.2, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,0.25)'; g.beginPath(); g.arc(x - 1, 19, 1.2, 0, 7); g.fill(); } for (let x = 40; x < w - 20; x += 190) { g.strokeStyle = '#0e0e10'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, y0); g.lineTo(x, y0 + 30); g.stroke(); } }
  else { for (let x = 8; x < w; x += 18 + r() * 46) { const h = 4 + r() * 14, wd = 6 + r() * 16; g.fillStyle = `rgba(${12 + r() * 14},${12 + r() * 12},${12 + r() * 12},0.95)`; g.beginPath(); g.moveTo(x, y0 - 1); g.lineTo(x + wd, y0 - 1); g.lineTo(x + wd * 0.5 + (r() - 0.5) * 6, y0 + h); g.fill(); } }
  // a soft shadow cast down from the ledge
  const sd = g.createLinearGradient(0, y0, 0, H); sd.addColorStop(0, 'rgba(0,0,0,0.34)'); sd.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = sd; g.fillRect(6, y0, w - 12, H - y0);
}
function ropeArt(kind) {
  const [c, g] = mk(26, 64);
  if (kind === 'chain') { g.strokeStyle = '#8a8a90'; g.lineWidth = 3; for (let y = 0; y < 64; y += 16) { g.beginPath(); g.ellipse(13, y + 5, 4, 7, 0, 0, 7); g.stroke(); g.beginPath(); g.moveTo(13, y + 10); g.lineTo(13, y + 17); g.stroke(); } }
  else if (kind === 'ladder_wood' || kind === 'ladder_iron') { g.fillStyle = kind === 'ladder_iron' ? '#3a3d44' : '#5a3c22'; g.fillRect(2, 0, 4, 64); g.fillRect(20, 0, 4, 64); g.fillStyle = kind === 'ladder_iron' ? '#6a6e78' : '#8a6238'; for (let y = 6; y < 64; y += 16) g.fillRect(2, y, 22, 4); }
  else if (kind === 'vine' || kind === 'root') { g.strokeStyle = kind === 'vine' ? '#2f5a26' : '#4a3422'; g.lineWidth = 5; g.beginPath(); g.moveTo(13, 0); g.bezierCurveTo(4, 16, 22, 32, 13, 64); g.stroke(); if (kind === 'vine') { g.fillStyle = '#4f8a36'; for (let y = 6; y < 64; y += 15) { g.beginPath(); g.ellipse(y % 30 ? 6 : 20, y, 6, 3, 0.6, 0, 7); g.fill(); } } }
  else { g.fillStyle = '#2a1e10'; g.fillRect(7, 0, 12, 64); g.fillStyle = '#a8875a'; g.fillRect(9, 0, 8, 64); g.fillStyle = '#d8bc8a'; g.fillRect(9, 0, 3, 64); g.strokeStyle = '#4a361e'; g.lineWidth = 2; for (let y = -8; y < 64; y += 8) { g.beginPath(); g.moveTo(9, y + 8); g.lineTo(17, y); g.stroke(); } return c; }
  if (false) { g.fillStyle = '#7a6140'; g.fillRect(10, 0, 6, 64); g.strokeStyle = '#3d2f1c'; g.lineWidth = 1.5; for (let y = -6; y < 64; y += 7) { g.beginPath(); g.moveTo(10, y + 6); g.lineTo(16, y); g.stroke(); } g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(10, 0, 2, 64); }
  return c;
}

// ---- far layers: white silhouettes, tinted at draw time. Tile horizontally.
function silhouette(g, kind, W, H, r, lit = []) {
  g.fillStyle = '#fff';
  const wrap = (fn) => { for (const dx of [-W, 0, W]) { g.save(); g.translate(dx, 0); fn(); g.restore(); } };
  const base = (y0, amp, step) => { const pts = []; for (let x = 0; x <= W; x += step) pts.push([x, y0 + (r() - 0.5) * amp]); pts[pts.length - 1][1] = pts[0][1]; return pts; };
  const fillPts = (pts) => { g.beginPath(); g.moveTo(0, H); for (const p of pts) g.lineTo(p[0], p[1]); g.lineTo(W, H); g.fill(); };
  // every far layer is hazier toward the horizon: paler at its base, a shade darker at its crown
  const haze = g.createLinearGradient(0, 0, 0, H); haze.addColorStop(0, 'rgb(150,150,150)'); haze.addColorStop(0.55, 'rgb(205,205,205)'); haze.addColorStop(1, 'rgb(255,255,255)'); g.fillStyle = haze;
  if (kind === 'mountains') {
    // a broken ridgeline by midpoint displacement (wraps at the seam), with a second lower range in front
    const ridge = (base, amp, rough) => { let pts = [base, base - amp * (0.4 + r() * 0.6), base]; for (let it = 0, a = amp; it < 6; it++, a *= rough) { const n = []; for (let i = 0; i < pts.length - 1; i++) { n.push(pts[i]); n.push((pts[i] + pts[i + 1]) / 2 + (r() - 0.5) * a); } n.push(pts[pts.length - 1]); pts = n; } return pts; };
    for (const [base, amp, rough, shade] of [[H * 0.62, H * 0.5, 0.56, 0.78], [H * 0.8, H * 0.3, 0.6, 1]]) {
      const pts = ridge(base, amp, rough); g.globalAlpha = 1; g.fillStyle = shade < 1 ? `rgb(${150 * shade | 0},${150 * shade | 0},${150 * shade | 0})` : haze;
      g.beginPath(); g.moveTo(0, H); pts.forEach((y, i) => g.lineTo(i / (pts.length - 1) * W, Math.max(6, y))); g.lineTo(W, H); g.fill();
      // scree and snow-less crags: a few darker faces under the peaks
      g.fillStyle = 'rgba(0,0,0,0.16)'; for (let i = 2; i < pts.length - 2; i += 3) if (pts[i] < pts[i - 2] && pts[i] < pts[i + 2]) { const x = i / (pts.length - 1) * W; g.beginPath(); g.moveTo(x, pts[i]); g.lineTo(x + 26 + r() * 30, pts[i] + 70 + r() * 60); g.lineTo(x - 6, pts[i] + 90 + r() * 40); g.fill(); }
    }
    return;
  }
  // ---- kinds drawn whole (they wrap at the seam by construction: every wave fits the width a whole number of times)
  const wave = (x, parts) => parts.reduce((s, [n, a, ph]) => s + Math.sin((x / W) * Math.PI * 2 * n + ph) * a, 0);
  const band = (y0, parts, shade) => { g.fillStyle = shade == null ? haze : `rgb(${shade},${shade},${shade})`; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 4) g.lineTo(x, y0 + wave(x, parts)); g.lineTo(W, H); g.fill(); };
  if (kind === 'dunes') {
    // three ranks of dunes: long windward backs, short slip faces (a skewed wave), the nearest the palest at its foot
    const sk = (x, n, a, ph) => { const t = ((x / W) * n + ph) % 1, u = t < 0.72 ? t / 0.72 : 1 - (t - 0.72) / 0.28; return -a * (u * u * (3 - 2 * u)); };
    for (const [y0, n, a, ph, shade] of [[H * 0.6, 2, H * 0.3, r(), 150], [H * 0.74, 3, H * 0.22, r(), 190], [H * 0.88, 5, H * 0.13, r(), null]]) {
      g.fillStyle = shade == null ? haze : `rgb(${shade},${shade},${shade})`; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 3) g.lineTo(x, y0 + sk(x, n, a, ph) + wave(x, [[7, 3, ph * 9]])); g.lineTo(W, H); g.fill();
      g.fillStyle = 'rgba(0,0,0,0.14)'; for (let k = 0; k < n; k++) { const xc = ((0.72 - ph + k + 8) % n) / n * W; g.beginPath(); g.moveTo(xc, y0 - a); g.lineTo(xc + W * 0.28 / n, y0 + 4); g.lineTo(xc + W * 0.1 / n, y0 + 6); g.fill(); }          // the slip faces in shade
    }
    return;
  }
  if (kind === 'peaks') {
    // sharp snow peaks: two ranks by midpoint displacement, a white cap wherever a summit stands clear
    const ridge = (base, amp, rough) => { let pts = [base, base - amp * (0.6 + r() * 0.4), base - amp * 0.2, base - amp * (0.5 + r() * 0.5), base]; for (let it = 0, a = amp * 0.7; it < 5; it++, a *= rough) { const n = []; for (let i = 0; i < pts.length - 1; i++) { n.push(pts[i]); n.push((pts[i] + pts[i + 1]) / 2 + (r() - 0.5) * a); } n.push(pts[pts.length - 1]); pts = n; } return pts; };
    for (const [base, amp, rough, shade] of [[H * 0.66, H * 0.6, 0.6, 0.7], [H * 0.84, H * 0.42, 0.62, 1]]) {
      const pts = ridge(base, amp, rough), X = (i) => i / (pts.length - 1) * W; g.fillStyle = shade < 1 ? `rgb(${150 * shade | 0},${150 * shade | 0},${150 * shade | 0})` : haze;
      g.beginPath(); g.moveTo(0, H); pts.forEach((y, i) => g.lineTo(X(i), Math.max(6, y))); g.lineTo(W, H); g.fill();
      for (let i = 2; i < pts.length - 2; i++) { if (!(pts[i] < pts[i - 1] && pts[i] < pts[i + 1] && pts[i] < base - amp * 0.3)) continue; const x = X(i), y = Math.max(6, pts[i]), d = 26 + r() * 30;
        g.fillStyle = '#fff'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + d * 0.9, y + d * 1.1); g.lineTo(x + d * 0.45, y + d * 0.8); g.lineTo(x + d * 0.2, y + d * 1.25); g.lineTo(x - d * 0.15, y + d * 0.85); g.lineTo(x - d * 0.5, y + d * 1.15); g.lineTo(x - d * 0.8, y + d); g.fill();
        g.fillStyle = 'rgba(0,0,0,0.2)'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + d * 1.5, y + d * 2.4); g.lineTo(x + d * 0.3, y + d * 2.8); g.fill(); }
    }
    return;
  }
  if (kind === 'cloudbank') {
    // high thin cloud: long streaks in three ranks, the sky showing between them (drawn behind every open-air skyline)
    const rr = rng(977 + Math.floor(r() * 99));
    for (let k = 0; k < 3; k++) { const cx = (k + rr() * 0.8) * W / 3, yb = H * (0.52 + rr() * 0.26), big = 40 + rr() * 30, lobes = 5 + Math.floor(rr() * 3), wid = big * (3 + rr() * 2.5); g.fillStyle = 'rgb(225,225,225)';
      wrap(() => { for (let q = 0; q < lobes; q++) { const u = q / (lobes - 1) - 0.5, rad = big * (0.45 + (1 - Math.abs(u) * 1.7) * 0.6 + rr() * 0.15); g.beginPath(); g.arc(cx + u * wid, yb - rad * 0.5, Math.max(6, rad), Math.PI, 0); g.fill(); } g.fillRect(cx - wid / 2 - big * 0.4, yb - big * 0.3, wid + big * 0.8, big * 0.36); }); }          // towering banks low in the sky
    for (const [y0, y2, n, shade] of [[H * 0.08, H * 0.3, 4, 215], [H * 0.3, H * 0.55, 5, 235], [H * 0.55, H * 0.8, 4, 255]]) {
      g.fillStyle = `rgb(${shade},${shade},${shade})`;
      for (let k = 0; k < n; k++) { const cx = (k + rr() * 0.9) * W / n, cy = y0 + rr() * (y2 - y0), rx = 80 + rr() * 150, ry = 2 + rr() * 4; wrap(() => { g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(cx + rx * 0.5, cy + ry * 1.3, rx * 0.6, ry * 0.7, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(cx - rx * 0.45, cy - ry * 1.2, rx * 0.5, ry * 0.6, 0, 0, 7); g.fill(); }); }
    }
    return;
  }
  if (kind === 'clouds') {
    // banks of cloud: lobed tops, flat undersides, three ranks rising out of a floor of haze
    const rr = rng(4242 + Math.floor(r() * 99));
    for (const [yb, n, big, shade] of [[H * 0.5, 4, 70, 140], [H * 0.72, 5, 56, 185], [H * 0.9, 7, 44, null]]) {
      g.fillStyle = shade == null ? haze : `rgb(${shade},${shade},${shade})`; g.fillRect(0, yb, W, H - yb);
      for (let k = 0; k < n; k++) { const cx = (k + rr() * 0.8) * W / n, lobes = 4 + Math.floor(rr() * 4), wid = big * (2.2 + rr() * 2); wrap(() => { for (let q = 0; q < lobes; q++) { const u = q / (lobes - 1) - 0.5, rad = big * (0.5 + (1 - Math.abs(u) * 1.6) * 0.5 + rr() * 0.2); g.beginPath(); g.arc(cx + u * wid, yb - rad * 0.55, Math.max(8, rad), 0, 7); g.fill(); } g.fillRect(cx - wid / 2 - big * 0.5, yb - big * 0.5, wid + big, big); }); }
    }
    return;
  }
  fillPts(base(H * 0.86, kind === 'city' ? 4 : 14, 60)); g.fillStyle = haze;
  const items = [];
  const n = { town: 9, ruins: 8, deadtrees: 12, forest: 26, spires: 7, graves: 20, pillars: 7, cave: 16, pipes: 6, castle: 3, pyramids: 4, city: 13, palms: 9, masts: 7, farm: 6, briar: 9 }[kind] || 8;
  for (let i = 0; i < n; i++) items.push((i + r() * 0.7) * W / n);
  wrap(() => { const rr = rng(1234 + kind.length * 77);
    for (const x of items) {
      const y = H * 0.87;
      if (kind === 'farm') {          // hedgerows and windbreaks, a barn, a windmill on the rise
        const t = rr(); g.strokeStyle = '#fff'; g.lineCap = 'round';
        for (let k = 0; k < 7; k++) { const hx = x + k * 26 - 40, hh = 16 + rr() * 16; g.beginPath(); g.arc(hx, y - hh * 0.4, hh, Math.PI, 0); g.fill(); }
        if (t < 0.3) { const mx = x + 30, mh = 150 + rr() * 50; g.beginPath(); g.moveTo(mx - 26, y + 8); g.lineTo(mx - 15, y - mh); g.lineTo(mx + 15, y - mh); g.lineTo(mx + 26, y + 8); g.fill(); g.beginPath(); g.moveTo(mx - 20, y - mh); g.lineTo(mx, y - mh - 26); g.lineTo(mx + 20, y - mh); g.fill();
          g.lineWidth = 4; const a0 = rr() * 1.5; for (let k = 0; k < 4; k++) { const a = a0 + k * Math.PI / 2, ex = mx + Math.cos(a) * 88, ey = y - mh + 4 + Math.sin(a) * 88; g.beginPath(); g.moveTo(mx, y - mh + 4); g.lineTo(ex, ey); g.stroke(); g.save(); g.translate(mx, y - mh + 4); g.rotate(a); g.fillRect(26, 2, 60, 15); g.restore(); } }
        else if (t < 0.62) { const w = 90 + rr() * 60, h = 46 + rr() * 22; g.fillRect(x, y - h, w, h + 10); g.beginPath(); g.moveTo(x - 10, y - h); g.lineTo(x + w * 0.5, y - h - 44); g.lineTo(x + w + 10, y - h); g.fill(); if (rr() < 0.5) lit.push([x + w * 0.5 - 3, y - h + 12, 6, 9]); }
        else { for (let k = 0; k < 3; k++) { const tx = x + k * 34, th2 = 80 + rr() * 70; g.fillRect(tx - 2, y - th2 * 0.5, 5, th2 * 0.5 + 10); g.beginPath(); g.ellipse(tx, y - th2 * 0.62, 17 + rr() * 9, th2 * 0.4, 0, 0, 7); g.fill(); } }
        for (let k = 0; k < 5; k++) g.fillRect(x + 60 + k * 22, y - 18, 3, 26); g.fillRect(x + 56, y - 14, 100, 3); }
      else if (kind === 'briar') {          // a wall of thorn: great arching canes, a gap now and then, spines along them
        const hh = 120 + rr() * 150, span = 90 + rr() * 80; g.strokeStyle = '#fff'; g.lineCap = 'round';
        for (let k = 0; k < 3; k++) { const o = k * 22, lw = 11 - k * 3; g.lineWidth = lw; g.beginPath(); g.moveTo(x - o, y + 10); g.bezierCurveTo(x - o + 8, y - hh * (1 - k * 0.12), x + span + o - 8, y - hh * (1 - k * 0.12), x + span + o, y + 10); g.stroke();
          for (let q = 0.1; q < 0.95; q += 0.11) { const tq = q, bxq = Math.pow(1 - tq, 3) * (x - o) + 3 * Math.pow(1 - tq, 2) * tq * (x - o + 8) + 3 * (1 - tq) * tq * tq * (x + span + o - 8) + Math.pow(tq, 3) * (x + span + o), byq = Math.pow(1 - tq, 3) * (y + 10) + 3 * (1 - tq) * tq * (y - hh * (1 - k * 0.12)) + Math.pow(tq, 3) * (y + 10); g.beginPath(); g.moveTo(bxq - 3, byq); g.lineTo(bxq + (rr() - 0.5) * 6, byq - 12 - rr() * 8); g.lineTo(bxq + 3, byq); g.fill(); } }
        g.fillRect(x - 30, y - 30, span + 60, 44); }
      else if (kind === 'pyramids') { const t = rr();
        if (t < 0.6) { const hw = 110 + rr() * 150, h = hw * (0.62 + rr() * 0.1); g.beginPath(); g.moveTo(x - hw, y + 8); g.lineTo(x, y - h); g.lineTo(x + hw, y + 8); g.fill(); const f = g.fillStyle; g.fillStyle = 'rgba(0,0,0,0.2)'; g.beginPath(); g.moveTo(x, y - h); g.lineTo(x + hw, y + 8); g.lineTo(x + hw * 0.18, y + 8); g.fill(); if (rr() < 0.5) { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(x, y - h); g.lineTo(x + hw * 0.12, y - h * 0.88); g.lineTo(x - hw * 0.12, y - h * 0.88); g.fill(); } g.fillStyle = f; }
        else if (t < 0.85) { const h = 120 + rr() * 110, w = 13 + rr() * 6; g.beginPath(); g.moveTo(x - w, y + 8); g.lineTo(x - w * 0.6, y - h); g.lineTo(x, y - h - 20); g.lineTo(x + w * 0.6, y - h); g.lineTo(x + w, y + 8); g.fill(); }
        else { const w = 150 + rr() * 80, h = 70 + rr() * 30; for (let k = 0; k * 26 < w; k++) g.fillRect(x + k * 26, y - h, 11, h + 10); g.fillRect(x - 8, y - h - 12, w + 12, 14); g.fillRect(x - 12, y - 8, w + 20, 18); } }
      else if (kind === 'city') {          // a walled gothic city: the curtain wall, gables and chimneys crowding over it, a tower or a steeple now and then
        const w = 50 + rr() * 50, h = 110 + rr() * 150, t = rr();
        g.fillRect(x - 60, y - 64, W / n + 70, 80); for (let k = -60; k < W / n + 10; k += 18) g.fillRect(x + k, y - 74, 10, 12);                                    // the wall and its merlons
        g.fillRect(x, y - h, w, h); g.beginPath(); g.moveTo(x - 6, y - h); g.lineTo(x + w / 2, y - h - 36 - rr() * 40); g.lineTo(x + w + 6, y - h); g.fill();
        g.fillRect(x + w * 0.68, y - h - 44, 8, 40); if (rr() < 0.5) g.fillRect(x + w * 0.2, y - h - 30, 7, 28);
        for (let fy = y - h + 14; fy < y - 84; fy += 26) for (let fx = x + 9; fx < x + w - 10; fx += 17) if (rr() < 0.3) lit.push([fx, fy, 5, 8]);
        if (t < 0.22) { const tw = 30 + rr() * 16, th = h + 110 + rr() * 110, tx = x + w + 8; g.fillRect(tx, y - th, tw, th); g.beginPath(); g.moveTo(tx - 5, y - th); g.lineTo(tx + tw / 2, y - th - 90 - rr() * 50); g.lineTo(tx + tw + 5, y - th); g.fill(); g.fillRect(tx + tw / 2 - 1, y - th - 150, 2, 30); for (let fy = y - th + 20; fy < y - 90; fy += 46) if (rr() < 0.6) lit.push([tx + tw / 2 - 3, fy, 6, 12]); }
        else if (t < 0.36) { const tw = 44, th = h + 50 + rr() * 60, tx = x + w + 4; g.fillRect(tx, y - th, tw, th); for (let k = 0; k < tw; k += 13) g.fillRect(tx + k - 2, y - th - 11, 8, 12); if (rr() < 0.7) lit.push([tx + 19, y - th + 24, 6, 10]); }
      }
      else if (kind === 'palms') { const h = 110 + rr() * 150, lean = (rr() - 0.5) * 60, t = rr();
        if (t < 0.7) { g.strokeStyle = '#fff'; g.lineCap = 'round'; g.lineWidth = 7; g.beginPath(); g.moveTo(x, y + 8); g.quadraticCurveTo(x + lean * 0.2, y - h * 0.5, x + lean, y - h); g.stroke();
          g.lineWidth = 5; for (let k = 0; k < 7; k++) { const a = -Math.PI * (0.02 + k / 6 * 0.96), L = 44 + rr() * 26; g.beginPath(); g.moveTo(x + lean, y - h); g.quadraticCurveTo(x + lean + Math.cos(a) * L * 0.7, y - h + Math.sin(a) * L * 0.9 - 8, x + lean + Math.cos(a) * L, y - h + Math.sin(a) * L * 0.4 + 22); g.stroke(); } }
        else for (let k = 0; k < 9; k++) { g.strokeStyle = '#fff'; g.lineWidth = 2.5; const rx = x + k * 7 - 30, rh = 26 + rr() * 40; g.beginPath(); g.moveTo(rx, y + 8); g.lineTo(rx + (rr() - 0.5) * 10, y - rh); g.stroke(); } }
      else if (kind === 'masts') { const t = rr();
        if (t < 0.5) { const h = 170 + rr() * 140; g.fillRect(x, y - h, 5, h + 10); for (const f of [0.28, 0.52, 0.76]) { const yw = 34 + (1 - f) * 40; g.fillRect(x - yw / 2 + 2, y - h * f, yw, 3); } g.strokeStyle = '#fff'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x + 2, y - h); g.lineTo(x - 70, y - 8); g.moveTo(x + 2, y - h); g.lineTo(x + 74, y - 8); g.stroke(); g.beginPath(); g.moveTo(x - 80, y - 14); g.quadraticCurveTo(x, y + 22, x + 86, y - 18); g.lineTo(x + 70, y + 12); g.lineTo(x - 66, y + 12); g.fill(); if (rr() < 0.6) lit.push([x + 40, y - 12, 5, 5]); }
        else if (t < 0.75) { const h = 130 + rr() * 60; g.fillRect(x, y - h, 9, h + 10); g.save(); g.translate(x + 4, y - h); g.rotate(-0.5); g.fillRect(0, -4, 120, 7); g.restore(); g.fillRect(x + 104, y - h - 56, 2, 60 + rr() * 50); g.fillRect(x - 14, y - 20, 38, 30); }
        else { const w = 110 + rr() * 60, h = 60 + rr() * 30; g.fillRect(x, y - h, w, h + 10); g.beginPath(); g.moveTo(x - 6, y - h); g.lineTo(x + w / 2, y - h - 34); g.lineTo(x + w + 6, y - h); g.fill(); for (let fx = x + 14; fx < x + w - 12; fx += 24) if (rr() < 0.35) lit.push([fx, y - h + 16, 6, 9]); } }
      else if (kind === 'town') { const w = 60 + rr() * 70, h = 60 + rr() * 90; for (let fx = x + 10; fx < x + w - 10; fx += 20) if (rr() < 0.4) lit.push([fx, y - h + 14 + Math.floor(rr() * 2) * 24, 6, 9]); g.fillRect(x, y - h, w, h + 40); g.beginPath(); g.moveTo(x - 8, y - h); g.lineTo(x + w / 2, y - h - 30 - rr() * 50); g.lineTo(x + w + 8, y - h); g.fill(); if (rr() < 0.5) g.fillRect(x + w * 0.7, y - h - 50, 10, 40); if (rr() < 0.2) { g.fillRect(x + 10, y - h - 150, 18, 150); g.beginPath(); g.moveTo(x + 4, y - h - 150); g.lineTo(x + 19, y - h - 215); g.lineTo(x + 34, y - h - 150); g.fill(); } }
      else if (kind === 'ruins') { const h = 70 + rr() * 150, w = 18 + rr() * 14; g.fillRect(x, y - h, w, h + 30); if (rr() < 0.6) { const s = 60 + rr() * 60; g.fillRect(x + s, y - h * 0.8, w, h + 30); g.beginPath(); g.arc(x + (s + w) / 2, y - h * 0.8, (s + w) / 2, Math.PI, Math.PI * (1.5 + rr() * 0.5)); g.lineTo(x + (s + w) / 2, y - h * 0.8); g.fill(); } g.fillRect(x - 6, y - h, w + 12, 8); }
      else if (kind === 'deadtrees') { const h = 90 + rr() * 170; g.lineWidth = 5 + rr() * 6; g.strokeStyle = '#fff'; g.lineCap = 'round'; const br = (bx, by, len, ang, d) => { const ex = bx + Math.cos(ang) * len, ey = by + Math.sin(ang) * len; g.lineWidth = Math.max(1, d * 2.2); g.beginPath(); g.moveTo(bx, by); g.lineTo(ex, ey); g.stroke(); if (d > 1) { br(ex, ey, len * 0.66, ang - 0.4 - rr() * 0.5, d - 1); br(ex, ey, len * 0.62, ang + 0.3 + rr() * 0.6, d - 1); } }; br(x, y + 10, h * 0.42, -Math.PI / 2 + (rr() - 0.5) * 0.2, 4); }
      else if (kind === 'forest') { const h = 110 + rr() * 200, w = 34 + rr() * 30; g.fillRect(x - 3, y - h * 0.3, 6, h * 0.3 + 20); for (let k = 0; k < 4; k++) { const yy = y - h * 0.2 - k * h * 0.2, ww = w * (1 - k * 0.2); g.beginPath(); g.moveTo(x - ww, yy); g.lineTo(x, yy - h * 0.32); g.lineTo(x + ww, yy); g.fill(); } }
      else if (kind === 'spires') { const h = 150 + rr() * 220, w = 26 + rr() * 30; g.fillRect(x, y - h, w, h + 40); g.beginPath(); g.moveTo(x - 6, y - h); g.lineTo(x + w / 2, y - h - 70 - rr() * 60); g.lineTo(x + w + 6, y - h); g.fill(); g.fillRect(x - 30, y - h * 0.45, w + 60, h * 0.45 + 30); for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(x - 30 + k * 30, y - h * 0.45); g.lineTo(x - 22 + k * 30, y - h * 0.45 - 26); g.lineTo(x - 14 + k * 30, y - h * 0.45); g.fill(); } }
      else if (kind === 'graves') { const t = rr(); if (t < 0.45) { g.fillRect(x, y - 44, 7, 50); g.fillRect(x - 11, y - 34, 29, 7); } else if (t < 0.85) { g.beginPath(); g.roundRect(x, y - 38, 26, 46, [12, 12, 0, 0]); g.fill(); } else { g.fillRect(x, y - 110, 34, 116); g.beginPath(); g.moveTo(x - 6, y - 110); g.lineTo(x + 17, y - 140); g.lineTo(x + 40, y - 110); g.fill(); } }
      else if (kind === 'pillars') { const w = 34 + rr() * 26; g.fillRect(x, 0, w, H); g.fillRect(x - 10, 0, w + 20, 26); g.fillRect(x - 8, H * 0.8, w + 16, 30); if (rr() < 0.5) { g.beginPath(); g.arc(x + w + 70, 30, 70, Math.PI, 0); g.lineTo(x + w + 140, 0); g.lineTo(x + w, 0); g.fill(); } }
      else if (kind === 'cave') { const w = 20 + rr() * 50, h = 40 + rr() * 170; g.beginPath(); g.moveTo(x - w, 0); g.lineTo(x + w, 0); g.lineTo(x + (rr() - 0.5) * 12, h); g.fill(); if (rr() < 0.6) { const h2 = 30 + rr() * 110, xx = x + 40; g.beginPath(); g.moveTo(xx - w * 0.8, H); g.lineTo(xx + w * 0.8, H); g.lineTo(xx, H - h2 - 40); g.fill(); } }
      else if (kind === 'pipes') { const yy = 40 + rr() * (H * 0.6), t = 16 + rr() * 22; g.fillRect(x, yy, 120 + rr() * 160, t); g.fillRect(x + 30, yy, t, H); g.fillRect(x + 22, yy + 60, t + 16, 10); g.beginPath(); g.arc(x + 200, H * 0.9, 90, Math.PI, 0); g.rect(x + 100, 0, 20, H); g.fill('evenodd'); }
      else if (kind === 'castle') { const w = 300; for (let fx = x + 30; fx < x + w - 30; fx += 44) if (rr() < 0.5) lit.push([fx, y - 84, 6, 14]); g.fillRect(x, y - 120, w, 160); for (let k = 0; k < w; k += 24) g.fillRect(x + k, y - 136, 14, 18); for (const tx of [x - 30, x + w - 30]) { const h = 210 + rr() * 80; g.fillRect(tx, y - h, 62, h + 30); for (let k = 0; k < 62; k += 22) g.fillRect(tx + k, y - h - 16, 14, 18); if (rr() < 0.6) { g.beginPath(); g.moveTo(tx - 6, y - h - 14); g.lineTo(tx + 31, y - h - 90); g.lineTo(tx + 68, y - h - 14); g.fill(); } } }
    } });
  // fade the top edge detail slightly and thicken the base
  const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(255,255,255,0.0)');
}

// ---- props
function propSprite(d, bm) {
  const at = G.rd.atlas, url = asset(d.src);
  // art on the heroes' pixel grid (tools/themes_new/pixel.py): enlarged `up` times with hard pixels, as the heroes are,
  // so the linear sampler shows crisp art pixels and not a blur
  if (d.up > 1 && d.rect && bm) { const [x, y, w, h] = d.rect, u = d.up, [c, g] = mk(w * u, h * u); g.imageSmoothingEnabled = false; g.drawImage(bm, x, y, w, h, 0, 0, w * u, h * u);
    const r = at.addCanvas(c, 'map'); if (r) return { r, w, h, ax: d.anchor ? d.anchor[0] : w / 2, ay: d.anchor ? d.anchor[1] : h, k: d.h / h, def: d }; }
  if (d.rect) { const [x, y, w, h] = d.rect; return { r: at.cell(url, x, y, w, h, 'map'), w, h, ax: d.anchor ? d.anchor[0] : w / 2, ay: d.anchor ? d.anchor[1] : h, k: d.h / h, def: d }; }
  const r = at.get(url, 'map'); const sp = { r, w: 0, h: 0, ax: d.anchor ? d.anchor[0] : null, ay: d.anchor ? d.anchor[1] : null, k: 1, def: d, full: true };
  return sp;
}
const pickW = (list, r) => { let t = 0; for (const p of list) t += p.weight || 1; let x = r() * t; for (const p of list) { x -= p.weight || 1; if (x <= 0) return p; } return list[0]; };
// Set dressing: every piece stands where a set dresser could say why (the tags are tools/themes_new/spec.py TAGS).
// Nothing is scattered. The map's ANCHORS are found first (doors, portals, shopkeepers, ladder feet, terrace steps,
// lane ends, columns, and once the layouts name them, a platform's `role`), and each kind of piece is placed against
// the anchors that give it a job:
//   gate    behind the portal at a road's end           stall   behind a shopkeeper (a cart beside the first)
//   well    one, in the widest open stretch, a bench by it      board/sign  by a portal, on its inner side
//   lamp    at doors, street portals, ladder feet and terrace steps; then a street's rhythm where a stretch is unlit
//   fire, banner   in pairs flanking a dungeon door or any portal indoors
//   tree, set, lone  the back wall's composition: one to a bay, evenly spaced, trees at the lane's ends, never the same
//           piece twice in sight; goods/offerings at a monument's foot, plants at a tree's foot
//   bound   runs of two or three along a boundary: a lane's ends and the edge of a terrace
//   grave   rows of three to five, evenly spaced, a path between rows       work  stations of one or two pieces
//   siege   at a lane's end, facing out            rubble  at the foot of columns        goods  by doors, stalls, stations
//   ledges  at most one small piece, at an end: the landing in the middle stays clear to fight on
//   wall    interior fixtures in a steady rhythm at one height, light and ornament alternating
//   hang    one lantern under the middle of a long gallery, mounted on its underside
// Physically: a piece stands wholly on its foothold, clear of ledges (back-wall architecture may tuck its top behind
// one), ladders, portals, townsfolk, doors and other pieces. Back pieces stand at the back of the floor's top face,
// mid pieces on the walk line with the figures, front tufts at its front edge.
const SOFT = new Set(['wilds', 'forest', 'march', 'caves', 'barrow', 'marsh', 'thornwood', 'mycelium']);      // earth, roots and rock: plants grow on their ledges
const LEDGE_BAND = 40;                                  // how far a ledge's art reaches below its walk line
const housesOf = (M) => (M.def.banners || AREA_BANNERS[M.def.area] || []).filter(id => id in BANNER_IX);
function placeProps(S, M, th, r, sheets) {
  const geo = M.geo, props = (th.props || []).filter(d => d.tag), cache = new Map(), placed = [], last = new Map();
  const town = M.def.kind === 'town', inside = !!th.backwall, K = th.kit;
  if (S.sup) for (const c of S.sup.cols) placed.push({ x1: c.x - 30, x2: c.x + 30, y1: c.y0, y2: c.y1 });      // the columns are solid
  const sp = (d) => { let s = cache.get(d); if (!s) { s = propSprite(d, sheets.get(d.src)); cache.set(d, s); } return s; };
  const k = (d) => d.h / (d.rect ? d.rect[3] : d.h), wOf = (d) => ((d.box ? d.box[2] - d.box[0] : d.rect[2]) * k(d));
  // world box of d placed with its anchor at (x, y)
  const boxAt = (d, x, y, flip) => { const kk = k(d), b = d.box || [0, 0, d.rect[2], d.rect[3]], ax = d.anchor[0], ay = d.anchor[1];
    const xa = (b[0] - ax) * kk, xb = (b[2] - ax) * kk; return { x1: flip ? x - xb : x + xa, x2: flip ? x - xa : x + xb, y1: y + (b[1] - ay) * kk, y2: y + (b[3] - ay) * kk }; };
  const hitsLedge = (B, self) => geo.plats.some(q => q !== self && !q.roof && B.x2 > q.x1 - 6 && B.x1 < q.x2 + 6 && B.y2 > q.y - 6 && B.y1 < (q.block || q.y + LEDGE_BAND));
  const hitsRope = (B) => geo.ropes.some(q => q.x > B.x1 - 56 && q.x < B.x2 + 56 && q.y2 + 60 > B.y1 && q.y1 - 30 < B.y2);
  const hitsPortal = (B, m = 150) => M.portals.some(po => po.x > B.x1 - m && po.x < B.x2 + m && po.y > B.y1 - 40 && po.y - 260 < B.y2);
  const hitsNpc = (B) => M.npcSpots.some(n => n > B.x1 - 60 && n < B.x2 + 60);
  const hitsProp = (B, gap) => placed.some(o => B.x2 + gap > o.x1 && B.x1 - gap < o.x2 && B.y2 > o.y1 && B.y1 < o.y2);
  const hitsBuilding = (B) => S.buildings.some(b => B.x2 > b.x - 20 && B.x1 < b.x + b.w + 20);
  const hitsDoor = (B) => (S.doors || []).some(d => B.x2 > d.x - 48 && B.x1 < d.x + 48);
  const hitsStairs = (B) => S.stairs.some(st => B.x2 > st.x - 150 && B.x1 < st.x + 150);
  const floorUnder = (x, y) => { let gy = null; for (const q of geo.plats) if (x > q.x1 && x < q.x2 && q.y > y + 8 && q.y - y < 280 && (gy == null || q.y < gy)) gy = q.y; return gy; };
  const put = (layer, d, x, y, flip, B) => {
    placed.push(B); last.set(d, x);
    const e = { s: sp(d), x, y, flip, d, B }; S.props[layer].push(e);
    if (d.light) {      // the light sits on the flame (gen.py measured it), and knows the floor beneath it
      const kk = k(d), b = d.box || [0, 0, d.rect[2], d.rect[3]], f = d.flame || [(b[0] + b[2]) / 2, b[1] + (b[3] - b[1]) * 0.3, 8];
      const lx = x + (flip ? -1 : 1) * (f[0] - d.anchor[0]) * kk, ly = y + (f[1] - d.anchor[1]) * kk;
      S.lights.push({ x: lx, y: ly, col: d.light, r: clamp(f[2] * kk * 3.4, 30, 64), R: clamp(d.h * 0.95, 105, 175), gy: floorUnder(lx, ly), seed: r() * 9 });
    }
    return e;
  };
  const clone = (d, x) => last.has(d) && Math.abs(last.get(d) - x) < 1000;     // the same big piece twice on one screen reads as a copy
  // back-wall architecture may run up behind a ledge if the ledge hides its whole top (it reads as built under it)
  const tucked = (B, self) => { const qs = geo.plats.filter(q => q !== self && !q.roof && B.x2 > q.x1 - 6 && B.x1 < q.x2 + 6 && B.y2 > q.y - 6 && B.y1 < q.y + LEDGE_BAND);
    return qs.length === 1 && qs[0].x1 <= B.x1 + 6 && qs[0].x2 >= B.x2 - 6 && B.y1 >= qs[0].y + 2 && B.y1 <= qs[0].y + LEDGE_BAND - 10 && B.y2 - qs[0].y > 120; };
  /** Stand d on foothold p with its anchor at x. o: { flip, gap, portal (may stand at a portal), npc (may stand by one), twin (no copy check) }. */
  const stand = (d, x, p, o = {}) => {
    if (!d || !p || (d.on === 'floor' && !p.ground)) return null;
    if (d.tag === 'lamp' && M.portals.some(po => Math.abs(po.x - x) < 175 && Math.abs(po.y - p.y) < 60)) return null;          // never right behind an arriving hero
    const layer = d.layer === 'front' ? 'mid' : d.layer, flip = o.flip ?? r() < 0.5, y = p.y + (layer === 'back' ? -3 : 2), B = boxAt(d, x, y, flip);
    if (B.x1 < p.x1 + 6 || B.x2 > p.x2 - 6) return null;                                    // wholly on its own foothold
    if (hitsLedge(B, p)) return null;
    // (a tall piece under a ledge reads as something holding it up, in the wrong stone: nothing over a hero's height and a fifth stands under one)
    if (d.h > 120 && d.on !== 'wall' && d.on !== 'hang' && geo.plats.some(q => q !== p && !q.ground && !q.roof && q.y < p.y - 20 && p.y - q.y < 700 && B.x2 > q.x1 - 10 && B.x1 < q.x2 + 10)) return null;
    void tucked;
    if (hitsRope(B) || (!o.portal && hitsPortal(B, o.pm ?? 150)) || (!o.npc && hitsNpc(B)) || hitsProp(B, o.gap ?? 22) || hitsDoor(B)) return null;
    if (layer === 'back' && d.h > 150 && hitsBuilding(B)) return null;                     // big back pieces stand between houses, not in them
    if (p.ground && d.h > 90 && hitsStairs(B)) return null;
    if (!o.twin && d.h > 90 && clone(d, x)) return null;
    return put(layer, d, x, y, flip, B);
  };
  /** The first place d fits, trying x then stepping away from it (dir = +1/-1, or 0 for both sides). */
  const near = (d, x, p, dir = 0, o = {}, reach = 5, step = 26) => { for (let i = 0; i <= reach; i++) for (const s of dir ? [dir] : i ? [1, -1] : [1]) { const e = stand(d, x + s * i * step, p, o); if (e) return e; } return null; };
  const of = (tag, maxH = 1e9, minH = 0) => props.filter(d => d.tag === tag && d.layer !== 'front' && d.h <= maxH && d.h >= minH);
  const pick = (tag, maxH, minH) => { const l = of(tag, maxH, minH); return l.length ? pickW(l, r) : null; };
  /** A clump beside a placed piece e (dir = which side): n small pieces of a tag, touching. */
  const beside = (e, p, tag, n = 1, dir = r() < 0.5 ? 1 : -1, maxH = 90) => { let edge = dir > 0 ? e.B.x2 : e.B.x1, c = 0;
    for (let i = 0; i < n; i++) { const d = pick(tag, maxH); if (!d) break; const q = near(d, edge + dir * (wOf(d) / 2 + 4), p, dir, { gap: 2, twin: true, npc: true, pm: 120 }, 2, 14); if (!q) break; edge = dir > 0 ? q.B.x2 : q.B.x1; c++; } return c; };

  // ---- the anchors
  const grounds = geo.plats.filter(p => p.ground && !p.small && p.role !== 'stair' && !p.pit).sort((a, b) => a.x1 - b.x1), platOf = (x, y) => geo.plats.find(q => Math.abs(q.y - y) < 4 && x >= q.x1 - 2 && x <= q.x2 + 2);
  const lane = (x) => grounds.find(p => x >= p.x1 && x <= p.x2);
  const steps = []; for (let i = 0; i < grounds.length - 1; i++) { const a = grounds[i], b = grounds[i + 1]; if (a.y !== b.y) steps.push({ x: a.x2, up: a.y < b.y ? a : b, dir: a.y < b.y ? -1 : 1 }); }
  const portals = M.portals.filter(po => !po.hidden).map(po => ({ po, x: po.x, p: po.plat || platOf(po.x, po.y), end: po.x < 420 ? -1 : po.x > geo.w - 420 ? 1 : 0, grand: !!(po.dungeon || po.kind) }));
  const vendors = (M.npcs || []).filter(n => n.N && /^shop/.test(n.N.role || '') && n.body.plat && n.body.plat.ground);
  const feet = geo.ropes.map(o => ({ x: o.x, p: platOf(o.x, o.y2) })).filter(f => f.p && f.p.ground);
  const A = S.anchors = { doors: S.doors || [], portals, vendors, feet, steps };

  // ---- 0. a stage set by hand: `stage: [{ p: 'velscour.chapel', i, at: 0..1, up, glow }]` on a map (a boss's hall)
  for (const f of M.def.stage || []) { const d = dressOf({ dress: [f.p] })[f.i], x = f.at * geo.w, p = lane(x) || grounds[0]; if (!d) continue;
    const y = f.up ? p.y - f.up : p.y, e = put('back', d, x, y, !!f.flip, boxAt(d, x, y, !!f.flip)); if (f.glow) S.lights.push({ x, y: y - d.h * 0.55, col: f.glow, r: 150, R: 340, gy: null, seed: r() * 9, soft: true }); }
  // ---- 1. gateways: the portal at a road's end stands in the gate
  for (const a of portals) if (a.end && a.p && a.p.ground) { const d = pick('gate'); if (d) { a.gate = stand(d, a.x, a.p, { portal: true, npc: true, flip: false }); if (a.gate) { a.gate.gate = true; a.po.gate = a.gate; } } }
  // ---- 2. shopkeepers stand at their stalls; a cart is drawn up beside the first one
  { let carted = false; for (const n of vendors) { const d = pick('stall'); if (!d) break; const e = near(d, n.x, n.body.plat, 0, { npc: true, twin: true }, 3, 30); if (e && !carted) { const c = pick('cart'); if (c) carted = !!near(c, (n.x < geo.w / 2 ? e.B.x2 : e.B.x1) + (n.x < geo.w / 2 ? 1 : -1) * (wOf(c) / 2 + 10), n.body.plat, n.x < geo.w / 2 ? 1 : -1, { gap: 4 }, 3); } if (e) beside(e, n.body.plat, 'goods', 1 + (r() < 0.5 ? 1 : 0)); } }
  // ---- 3. portals: a street portal gets a lamp on one side and a signpost (the first one a notice board) on the
  // other; a dungeon door, and any portal indoors, is flanked by a pair of fires or standards
  { let board = false; for (const a of portals) { const p = a.p; if (!p) continue;
      const inner = a.end ? -a.end : (a.x < geo.w / 2 ? 1 : -1), pair = (a.grand || inside) && (of('fire', 150).length || of('banner').length);
      if (pair) { const d = pick(r() < 0.7 && of('fire', 150).length ? 'fire' : 'banner', 200) || pick('fire', 150); for (const s of [-1, 1]) near(d, a.x + s * (118 + wOf(d) / 2), p, s, { portal: true, twin: true, gap: 6, flip: s < 0 }, 3, 16); }
      else { const d = pick('lamp'); if (d) near(d, a.x - inner * 190, p, -inner, { portal: true, twin: true, flip: inner > 0 }, 3);
        const sg = !board && pick('board') ? pick('board') : pick('sign'); if (sg && p.ground) { if (near(sg, a.x + inner * (150 + wOf(sg) / 2), p, inner, { portal: true, flip: inner < 0 }, 4) && sg.tag === 'board') board = true; } } } }
  // ---- 4. doors: a lamp on the latch side, the trade's goods on the other
  for (const dr of A.doors) { const p = lane(dr.x); if (!p) continue; const d = pick('lamp'); if (d) near(d, dr.x - 92, p, -1, { twin: true, npc: true, flip: false }, 2, 18);
    if (r() < 0.7) { const g = pick('goods', 90); if (g) { const e = near(g, dr.x + 78 + wOf(g) / 2, p, 1, { twin: true, gap: 4 }, 2, 16); if (e && r() < 0.6) beside(e, p, 'goods', 1, 1); } } }
  // ---- 5. the square's well or fountain: one, in the widest open stretch, with a bench beside it
  { const d = pick('well'); if (d && grounds.length) { let best = null;
      for (const p of grounds) { let run = null; for (let x = p.x1 + 60; x <= p.x2 - 60; x += 30) { const B = boxAt(d, x, p.y, false), free = !(hitsPortal(B, 200) || hitsNpc(B) || hitsProp(B, 40) || hitsDoor(B) || hitsRope(B) || hitsLedge(B, p) || hitsStairs(B));
          if (free) { run = run || { p, a: x }; run.b = x; if (!best || run.b - run.a > best.b - best.a) best = run; } else run = null; } }
      if (best && best.b - best.a >= 60) { const e = stand(d, (best.a + best.b) / 2, best.p, { flip: false }); if (e) { const s = pick('seat'); if (s) near(s, e.B.x2 + 26 + wOf(s) / 2, best.p, 1, { gap: 8 }, 3) || near(s, e.B.x1 - 26 - wOf(s) / 2, best.p, -1, { gap: 8 }, 3); } } } }
  // ---- 6. ladder feet and terrace steps are lit (outdoors and in mines; halls have their wall lights)
  if (!inside || !props.some(d => d.on === 'wall' && d.light)) {
    for (const f of feet) { const d = pick('lamp'); if (d && !S.lights.some(l => Math.abs(l.x - f.x) < 320 && Math.abs((l.gy ?? l.y) - f.p.y) < 60)) near(d, f.x + (f.x < (f.p.x1 + f.p.x2) / 2 ? 1 : -1) * 64, f.p, f.x < (f.p.x1 + f.p.x2) / 2 ? 1 : -1, { twin: true }, 3); }
    for (const st of steps) { const d = pick('lamp'); if (d && !S.lights.some(l => Math.abs(l.x - st.x) < 360)) near(d, st.x + st.dir * 60, st.up, st.dir, { twin: true }, 3); }
  }
  // ---- 7. siege engines at the ends of a lane, facing out; boundaries in runs at a lane's ends and along a terrace's edge
  if (grounds.length) { const L = grounds[0], R = grounds[grounds.length - 1];
    for (const [p, dir] of [[L, -1], [R, 1]]) { const d = pick('siege'); if (d && r() < 0.8) near(d, (dir < 0 ? p.x1 + 300 : p.x2 - 300), p, -dir, { flip: dir > 0 }, 6, 40); }
    const run = (d, x, p, dir, n) => { let c = 0; for (let i = 0; i < n; i++) { const e = stand(d, x, p, { flip: false, gap: i ? -8 : 20, twin: true }); if (!e) { if (c) break; x += dir * 30; if (i > 1) break; continue; } c++; x += dir * (wOf(d) - 6); } return c; };
    for (const [p, dir] of [[L, 1], [R, -1]]) { const d = pick('bound', 150); if (d) run(d, (dir > 0 ? p.x1 + 14 : p.x2 - 14) + dir * wOf(d) / 2, p, dir, 2 + (r() < 0.5 ? 1 : 0)); }
    for (const st of steps) { const d = pick('bound', 110); if (d && r() < 0.75) run(d, st.x + st.dir * (150 + wOf(d) / 2), st.up, st.dir, 2); }
  }
  // ---- 8. the back wall, bay by bay: trees close a lane's ends, architecture and monuments share the bays between,
  // each centred in its bay; no piece twice in sight. A monument gets offerings at its foot, a tree its undergrowth.
  const bigs = [];
  for (const p of grounds) { const len = p.x2 - p.x1, bayW = th.bays || (town ? 520 : inside ? 600 : 560), n = Math.max(1, Math.round(len / bayW)), recent = [];
    for (let i = 0; i < n; i++) { const cx = p.x1 + (i + 0.5) * len / n, atEnd = (i === 0 && p === grounds[0]) || (i === n - 1 && p === grounds[grounds.length - 1]);
      let pool = !inside && atEnd && of('tree').length ? of('tree') : i % 3 === 1 && of('lone').length ? of('lone') : [...of('set'), ...(inside ? [] : of('tree'))];
      let head = 1e9; for (const q of geo.plats) if (q !== p && !q.roof && q.y < p.y && cx > q.x1 - 90 && cx < q.x2 + 90) head = Math.min(head, p.y - q.y - LEDGE_BAND);      // what hangs over this bay
      pool = pool.filter(d => !recent.includes(d) && (d.h <= head - 8 || (inside && d.layer === 'back'))); 
      let e = null; for (let t = 0; t < 4 && !e && pool.length; t++) { const d = pickW(pool, r); for (const dx of [0, 70, -70, 140, -140]) if ((e = stand(d, cx + dx, p, { gap: 30 }))) break; }
      if (e) { bigs.push({ e, p }); recent.push(e.d); if (recent.length > 3) recent.shift(); }
      else if (!inside && !town && head < 1e9 && r() < 0.7) { const d = pick('plant', Math.min(110, head - 20)), q = d && near(d, cx, p, 0, { twin: true }, 4, 30); if (q) beside(q, p, 'plant', 1 + (r() < 0.5 ? 1 : 0), r() < 0.5 ? 1 : -1, Math.min(90, head - 20)); } } }      // (shade under a ledge: ferns and fungus, not a tree)
  for (const { e, p } of bigs) { const t = e.d.tag;
    if (t === 'tree') { if (r() < 0.75) beside(e, p, 'plant', 1 + (r() < 0.4 ? 1 : 0), r() < 0.5 ? 1 : -1, 110); }
    else if (t === 'lone') { if (r() < 0.5) beside(e, p, r() < 0.5 && of('goods', 90).length ? 'goods' : 'plant', 1); }
    else if (r() < (inside ? 0.45 : 0.6)) beside(e, p, inside ? (r() < 0.5 && of('goods', 90).length ? 'goods' : 'rubble') : (r() < 0.6 ? 'plant' : 'rubble'), 1 + (r() < 0.3 ? 1 : 0)); }
  // ---- 9. what is left of the floor, stretch by stretch: a row of graves, a work station, or nothing (room to fight)
  for (const p of grounds) { let x = p.x1 + 120;
    while (x < p.x2 - 200) { const what = of('grave').length && r() < 0.7 ? 'grave' : of('work').length && r() < 0.6 ? 'work' : null; let made = false;
      if (what === 'grave') { const d = pick('grave'), n = 3 + (r() * 3 | 0), gap = Math.max(86, wOf(d) + 34), row = []; for (let i = 0; i < n; i++) { const e = stand(i % 3 === 2 ? pick('grave') || d : d, x + i * gap, p, { twin: true, gap: 12, flip: false }); if (e) row.push(e); else if (row.length) break; }
        made = row.length >= 2; if (row.length === 1 && r() < 0.5) beside(row[0], p, 'plant', 1); if (made) x = row[row.length - 1].B.x2; }
      else if (what === 'work') { const d = pick('work'), e = near(d, x + wOf(d) / 2, p, 1, { gap: 26 }, 4, 40); if (e) { made = true; if (r() < 0.6) beside(e, p, r() < 0.5 && of('work', 130).length ? 'work' : 'goods', 1, 1, 130); x = e.B.x2 + 120; } }
      x += (made ? 420 : 300) + r() * 320; } }
  // ---- 10. rubble gathers at the foot of the columns
  if (S.sup) for (const c of S.sup.cols) if (r() < 0.3) { const d = pick('rubble', 70), p = platOf(c.x, c.y1 - 4) || geo.plats.find(q => Math.abs(q.y - (c.y1 - 4)) < 8 && c.x > q.x1 && c.x < q.x2); if (d && p) near(d, c.x + (r() < 0.5 ? 1 : -1) * (34 + wOf(d) / 2), p, 0, { gap: 0, twin: true }, 1, 10); }
  // ---- 11. the street's rhythm: where a long stretch of an outdoor lane is still unlit, lamps at even intervals
  if (!inside && of('lamp').length) { const span = town ? 700 : 1500;
    for (const p of grounds) { const xs = [p.x1, ...S.lights.filter(l => l.gy != null && Math.abs(l.gy - p.y) < 6 && l.x > p.x1 && l.x < p.x2).map(l => l.x).sort((a, b) => a - b), p.x2];
      for (let i = 0; i < xs.length - 1; i++) { const gapW = xs[i + 1] - xs[i], n = Math.floor(gapW / span); for (let j = 1; j <= n; j++) near(pick('lamp'), xs[i] + j * gapW / (n + 1), p, 0, { twin: true, npc: true }, 4, 30); } } }
  // ---- 12. ledges, by what the layout says they are (plat.role). A dead end is there for a reason, so it shows it:
  // a perch or an alcove holds a monument, a chest or a fire; a wall-walk has its engine or a brazier at the outer end;
  // a balcony a brazier or goods by its wall; galleries, floors and slabs one small piece at an end on every other
  // ledge; earth lanes and outcrops a plant. Bridges, catwalks, landings, steps, blocks and stairs stay clear.
  { let nth = 0; const end = (d, p, left, o = {}) => d && near(d, left ? p.x1 + 26 + wOf(d) / 2 : p.x2 - 26 - wOf(d) / 2, p, left ? 1 : -1, { twin: true, ...o }, 2, 20), any = (tags, mh) => { for (const t of tags) { const d = pick(t, mh); if (d) return d; } return null; };
    for (const p of geo.plats) { if (p.ground || p.roof || p.small || p.block || p.x2 - p.x1 < 240) continue; const role = p.role || 'lane', wallL = p.attach === 'left', outer = p.attach === 'right' ? true : wallL ? false : (p.x1 + p.x2) / 2 < geo.w / 2;
      if (role === 'perch' || role === 'alcove') { const e = end(any(r() < 0.5 ? ['lone', 'goods', 'fire'] : ['goods', 'fire', 'lone'], 130), p, p.attach ? wallL : r() < 0.5); if (e && r() < 0.6) beside(e, p, 'goods', 1, 0, 70); }
      else if (role === 'wallwalk') { const d = any(['siege', 'fire'], 130); end(d, p, outer, { flip: !outer }); }
      else if (role === 'balcony') end(any(['fire', 'goods'], 110), p, p.attach === 'right' ? false : true);
      else if (role === 'gallery' || role === 'floor' || role === 'slab') { if (nth++ % 2 === 0) end(any([['rubble', 'goods', 'fire', 'grave'][(r() * 4) | 0], 'rubble', 'goods'], 110), p, r() < 0.5); }
      else if ((role === 'lane' || role === 'outcrop') && SOFT.has(M.def.theme || M.area.theme)) { if (nth++ % 2 === 0) end(pick('plant', 100), p, r() < 0.5); } } }
  // ---- 13. undergrowth in front of the figures only where something stands for it to grow against
  { const front = (th.props || []).filter(d => d.layer === 'front' && d.h <= 60);
    if (front.length) for (const { e, p } of bigs) if (r() < 0.5) { const d = pickW(front, r), fx = (r() < 0.5 ? e.B.x1 + 10 : e.B.x2 - 10), B = boxAt(d, fx, p.y + FACE_DOWN, false); if (!hitsPortal(B) && !hitsRope(B) && !hitsNpc(B)) S.props.front.push({ s: sp(d), x: fx, y: p.y + FACE_DOWN, flip: r() < 0.5, d }); } }
  { const lm = props.find(d => d.tag === 'landmark'); if (lm && town) { const mid = geo.w / 2, roofs = geo.plats.filter(q => q.roof).sort((a, b) => Math.abs((a.x1 + a.x2) / 2 - mid) - Math.abs((b.x1 + b.x2) / 2 - mid)); S.props.far.push({ s: sp(lm), x: roofs.length ? (roofs[0].x1 + roofs[0].x2) / 2 : mid, flip: false, d: lm, sc: 1, pf: 1, mark: true }); } }
  // ---- open air: the tall set pieces (trees, towers, mausoleums) also stand in a hazy band behind the play space,
  // moving slower than the world (parallax), so the skyline is full even where the ledges leave no room on the ground
  if (!inside) { const tall = props.filter(d => d.on === 'floor' && d.h >= 170 && d.h < 500 && (d.tag === 'tree' || d.tag === 'set'));
    if (tall.length) for (let x = 150 + r() * 300; x < geo.w + 400; x += 330 + r() * 420) { const d = pickW(tall, r); S.props.far.push({ s: sp(d), x, flip: r() < 0.5, d, sc: 0.5 + r() * 0.12, pf: 0.46 + r() * 0.08 }); } } /* half size and well back: skyline, never something that could be mistaken for a pillar */
  // ---- wall fixtures: interiors only, at one mount height, a steady rhythm of light, ornament, light
  const wallP = props.filter(q => q.on === 'wall'), wLit = wallP.filter(q => q.light), wDec = wallP.filter(q => !q.light);
  if (wallP.length && inside) for (const p of grounds) { const len = p.x2 - p.x1, n = Math.max(1, Math.round(len / 430));
    for (let i = 0; i < n; i++) { const pool = (i % 2 === 0 ? wLit : wDec).length ? (i % 2 === 0 ? wLit : wDec) : wallP, d = pickW(pool, r), y = p.y - 158;
      for (const dx of [0, 50, -50, 100, -100]) { const x = p.x1 + (i + 0.5) * len / n + dx, B = boxAt(d, x, y, false);
        if (B.y2 > p.y - 70 || hitsLedge(B, p) || hitsRope(B) || hitsPortal(B) || hitsProp(B, 24)) continue; put('back', d, x, y, false, B); break; } } }
  // ---- the high walls of a great hall (`grand` on a theme): tall windows and hangings in tiers where the wall is open
  if (th.grand && inside) { const tall = wallP.filter(d => !d.light && d.h >= 185), low = wallP.filter(d => !tall.includes(d) && d.h >= 70), G0 = Math.max(...grounds.map(p => p.y)); let row = 0;
    if (tall.length) for (let up = 250; G0 - up > 60; up += 270, row++) for (let i = 0, x = 190 + (row % 2) * 150; x < geo.w - 150; x += 300, i++) {
      const p = lane(x); if (!p) continue; const d = i % 2 === 0 ? tall[((i >> 1) + row) % tall.length] : low.length ? pickW(low, r) : null; if (!d) continue;
      for (const dx of [0, 40, -40, 80, -80]) { const B0 = boxAt(d, x + dx, 0, false), y = G0 - up - B0.y2, B = boxAt(d, x + dx, y, false);
        if (B.y2 > p.y - 130 || B.x1 < 20 || B.x2 > geo.w - 20 || hitsLedge({ x1: B.x1 - 14, x2: B.x2 + 14, y1: B.y1 - 14, y2: B.y2 + 70 }) || hitsRope(B) || hitsPortal(B, 60) || hitsProp(B, 30)) continue; put('back', d, x + dx, y, false, B); if (d.h >= 185 && d.rect[2] < 104) S.lights.push({ x: (B.x1 + B.x2) / 2, y: (B.y1 + B.y2) / 2, col: [0.9, 0.16, 0.12], r: 80, R: 170, gy: null, seed: r() * 9, soft: true }); break; } } }
  // ---- hanging lanterns: one under the middle of a long gallery, its mount on the ledge's underside
  const hang = props.filter(q => q.on === 'hang'), under = K ? K.flat_turf_or_paving.rect[3] - K.walk - 4 : LEDGE_BAND - 6;
  if (hang.length) for (const p of geo.plats) {
    if (p.ground || p.small || p.roof || p.block || p.x2 - p.x1 < 420 || !['gallery', 'bridge', 'floor', 'slab', 'catwalk', 'wallwalk'].includes(p.role) || p.support === 'none') continue;      // (only under something built)
    const d = pickW(hang, r), x = (p.x1 + p.x2) / 2, y = p.y + under, B = boxAt(d, x, y, false), below = floorUnder(x, p.y + 20);
    if (below == null || below - B.y2 < 130 || hitsRope(B) || hitsProp(B, 16)) continue;
    if (geo.plats.some(q => q !== p && B.x2 > q.x1 && B.x1 < q.x2 && B.y2 > q.y - 6 && B.y1 < q.y + LEDGE_BAND)) continue;
    put('back', d, x, y, false, B);
  }
  // ---- the painted banners (data/banners.js): last, in the room that is left, and on dice of their own, so the rest of
  // the dressing is the same with or without them. Indoors they hang over floors and galleries between the other
  // fixtures, above head height; in the open they stand on poles beside portals and doors and, at castles, down the lane.
  const R = rng(hashStr(M.def.id) ^ 0x51ba77), ids = housesOf(M), defs = new Map(), def = (id, on) => { const q = id + on; if (!defs.has(q)) defs.set(q, bannerProp(id, on)); return defs.get(q); };
  const hangAt = (id, x, p, up = 226) => { const d = def(id, 'wall'), y = p.y - up, B = boxAt(d, x, y, false);
    if (B.x1 < p.x1 + 10 || B.x2 > p.x2 - 10 || hitsLedge(B, p) || hitsRope(B) || hitsPortal(B, 70) || hitsProp(B, 26)) return null;
    return put('back', d, x, y, false, B); };
  const pole = (id, x, p, dir, reach = 4) => near(def(id, 'pole'), x, p, dir, { portal: true, twin: true, flip: false, gap: 12 }, reach, 22);
  for (const f of M.def.flags || []) { const x = f.at * geo.w, p = lane(x) || grounds[0]; if (p && f.banner in BANNER_IX) { if (f.on === 'pole') pole(f.banner, x, p, 0); else hangAt(f.banner, x, p, f.up); } }
  if (!ids.length) return;
  const off = (R() * ids.length) | 0, house = (n) => ids[(off + n) % ids.length]; let n = 0;
  if (inside) for (const p of geo.plats) {
    if (p.small || p.block || p.roof || (!p.ground && (p.x2 - p.x1 < 360 || !['gallery', 'floor', 'slab', 'lane', 'balcony', 'wallwalk'].includes(p.role || 'lane')))) continue;
    const len = p.x2 - p.x1, c = Math.max(1, Math.round(len / 480));
    for (let i = 0; i < c; i++) for (const dx of [0, 60, -60, 120, -120]) if (hangAt(house(n), p.x1 + (i + 0.5) * len / c + dx, p)) { n++; break; }
  } else {
    for (const a of portals) if (a.p && a.p.ground) { let made = false; for (const s of a.end ? [-a.end] : [-1, 1]) if (pole(house(n), a.x + s * 190, a.p, s)) made = true; if (made) n++; }
    A.doors.forEach((dr, i) => { const p = i % 2 ? null : lane(dr.x); if (p && pole(house(n), dr.x + (R() < 0.5 ? -100 : 100), p, 0, 2)) n++; });
    const every = { castle: 900, march: 1500 }[M.area.theme];
    if (every) for (const p of grounds) { const len = p.x2 - p.x1, c = Math.round(len / every); for (let i = 0; i < c; i++) if (pole(house(n), p.x1 + (i + 0.5) * len / c, p, 0, 3)) n++; }
  }
}

// ---- town facades
// A house under each rooftop, drawn at one pixel per world unit from the theme's wall and roof textures. Its style is the
// town's (`facade.style`): 'timber' (a stone ground floor, a jettied half-timbered storey, a shingled roof with dormers and a
// chimney), 'alpine' (the same under deep snow, icicles at the eaves), 'adobe' (flat-roofed mud brick: a parapet, beam ends,
// arched niches, a striped awning over the door), 'tenement' (three brick storeys of small windows under a mansard, chimney
// pots, a washing line). The ridge (or the parapet) is the foothold: everything that rises above it is thin and stands at the back.
const TOPPAD = 120;
async function facades(S, M, th, r) {
  const F = th.facade, at = G.rd.atlas, geo = M.geo, roofs = geo.plats.filter(p => p.roof), style = F.style || 'timber', snow = style === 'alpine';
  const recipes = F.recipes || [];
  S.doors = [];
  const winBm = F.windows && F.windows.length ? await bitmap(F.windows[0].src) : null;
  const px = (g, col, x, y, w, h) => { g.fillStyle = col; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
  let i = 0;
  for (const p of roofs) {
    const g0 = geo.plats.find(q => q.ground && p.x1 >= q.x1 - 1 && p.x1 <= q.x2) || geo.plats.find(q => q.ground);
    const w = p.x2 - p.x1 - 8, x = (p.x1 + p.x2) / 2 - w / 2, full = g0.y - p.y + 9, rec = recipes.length ? recipes[i % recipes.length] : null; i++;
    const X = 30, CW = w + 60, T = TOPPAD, H = full;
    const roofH = style === 'adobe' ? 24 : style === 'tenement' ? 54 : Math.round(Math.min((snow ? 96 : 80) + r() * 22, full * 0.4)), bodyH = H - roofH;
    const floors = style === 'tenement' ? 3 : style === 'adobe' ? (full > 360 ? 3 : full > 250 ? 2 : 1) : 2, gh = style === 'tenement' || (style === 'adobe' && floors === 3) ? Math.round(bodyH / 3) : floors === 1 ? bodyH : Math.round(Math.min(150, bodyH * 0.56)), y1 = roofH, yG = H - gh;          // (yG: where the ground floor begins)
    const [c, g] = mk(CW, H + T); g.imageSmoothingEnabled = false; g.translate(0, T);
    const wallT = await bitmap(rec?.wall || F.wall[i % F.wall.length]), roofT = await bitmap(rec?.roof || F.roof[i % F.roof.length]), found = await bitmap(rec?.base || F.foundation[i % F.foundation.length]);
    const jet = style === 'timber' || snow ? 8 : 0;
    // ---- walls: the upper storey (jettied out over the street on timber houses), then the ground floor in its own stone
    const WS = style === 'adobe' ? 0.5 : 1;          // (mud brick is small: courses a hand high, not blocks the size of a man)
    tile(g, wallT, X - jet, y1, w + jet * 2, yG - y1, WS, i * 37);
    tile(g, style === 'adobe' || style === 'tenement' ? wallT : found, X, yG, w, gh, style === 'adobe' ? WS : style === 'tenement' ? 1 : 0.75, i * 53);
    px(g, 'rgba(8,6,14,0.34)', X - jet, y1, w + jet * 2, yG - y1); px(g, 'rgba(8,6,14,0.46)', X, yG, w, gh);                   // behind the street: a step down from the figures
    for (const [dy, a] of [[0, 0.34], [8, 0.2], [18, 0.1]]) px(g, `rgba(0,0,0,${a})`, X - jet, y1 + dy, w + jet * 2, 10);          // the eaves' shadow
    for (const [dy, a] of [[0, 0.36], [7, 0.16]]) px(g, `rgba(0,0,0,${a})`, X, yG + dy, w, 9);                                    // the jetty's
    for (let k = 0; k < 3; k++) { px(g, `rgba(0,0,0,${0.3 - k * 0.09})`, X + w - (k + 1) * 4, yG, 4, gh); px(g, `rgba(0,0,0,${0.3 - k * 0.09})`, X + w + jet - (k + 1) * 4, y1, 4, yG - y1); }
    px(g, 'rgba(255,236,200,0.1)', X - jet, y1, 2, yG - y1); px(g, 'rgba(255,236,200,0.1)', X, yG, 2, gh);
    const bays = Math.max(2, Math.round(w / 150)), bw = w / bays, DK = '#1b130b', MD = '#3a2a19', LT = '#5a4226';
    if (style === 'timber' || snow) {
      // the frame: posts on the bay lines, a sill and a head rail, a brace in every other panel, the jetty's beam ends
      const beam = (bx, by, bw2, bh) => { px(g, DK, bx, by, bw2, bh); px(g, MD, bx + 1, by + 1, bw2 - 2, bh - 2); px(g, LT, bx + 1, by + 1, bw2 - 2, 1); };
      for (let k = 0; k <= bays; k++) beam(X - jet + (w + jet * 2 - 10) * k / bays, y1, 10, yG - y1);
      beam(X - jet, y1, w + jet * 2, 9); beam(X - jet, yG - 10, w + jet * 2, 10); beam(X - jet, y1 + Math.round((yG - y1) * 0.5), w + jet * 2, 7);
      for (let k = 0; k < bays; k++) { if ((k + i) & 1) continue; const ax = X - jet + (w + jet * 2 - 10) * k / bays + 10, zx = X - jet + (w + jet * 2 - 10) * (k + 1) / bays, ay = y1 + Math.round((yG - y1) * 0.5) + 7, zy = yG - 10, up = (k & 2) === 0;
        g.strokeStyle = DK; g.lineWidth = 7; g.beginPath(); g.moveTo(ax, up ? zy : ay); g.lineTo(zx, up ? ay : zy); g.stroke(); g.strokeStyle = MD; g.lineWidth = 4; g.stroke(); }
      for (let bx = X - jet + 6; bx < X + w + jet - 8; bx += 26) { px(g, DK, bx, yG - 2, 9, 9); px(g, MD, bx + 1, yG - 1, 7, 6); }
      for (const cx of [X, X + w - 12]) { px(g, 'rgba(0,0,0,0.5)', cx, yG, 12, gh); for (let qy = yG + 4; qy < H - 6; qy += 22) px(g, 'rgba(255,236,200,0.09)', cx + 1, qy, 10, 10); }          // corner stones
    } else if (style === 'adobe') {
      // crisp courses over the soft plaster: bed joints a hand apart, perpends staggered, in the props' own pixel grain
      for (let by = y1 + 8, k = 0; by < H - 4; by += 12, k++) { px(g, 'rgba(40,24,12,0.38)', X, by, w, 1); px(g, 'rgba(255,236,200,0.1)', X, by + 1, w, 1); for (let bx = X + (k & 1 ? 14 : 0); bx < X + w; bx += 28) px(g, 'rgba(40,24,12,0.32)', bx, by + 1, 1, 11); }
      for (const [dy, a] of [[0, 0.5], [6, 0.3], [14, 0.16], [24, 0.08]]) px(g, `rgba(0,0,0,${a})`, X, y1 + dy, w, 10);          // the parapet's deep shadow
      for (let bx = X + 22; bx < X + w - 22; bx += 46) { px(g, '#1d130a', bx, y1 + 12, 12, 12); px(g, '#4a3420', bx + 2, y1 + 14, 8, 8); px(g, 'rgba(0,0,0,0.35)', bx + 2, y1 + 24, 12, 16); }          // roof beam ends and their shadows
      px(g, 'rgba(0,0,0,0.28)', X, yG - 3, w, 5); px(g, 'rgba(255,236,200,0.1)', X, yG - 5, w, 2);                                                                                                  // a string course
      for (let k = 0; k < 5; k++) px(g, `rgba(255,220,170,${0.05 + r() * 0.05})`, X + r() * (w - 60), y1 + 30 + r() * (bodyH - 60), 30 + r() * 50, 10 + r() * 18);                                     // patched plaster
    } else {
      for (let f = 1; f < floors; f++) { const sy = y1 + Math.round(bodyH * f / floors); px(g, '#15110f', X, sy - 4, w, 8); px(g, 'rgba(255,236,200,0.14)', X, sy - 4, w, 2); }
      for (const cx of [X, X + w - 14]) for (let qy = y1 + 4; qy < H - 8; qy += 24) { px(g, 'rgba(0,0,0,0.35)', cx, qy, 14, 12); px(g, 'rgba(255,236,200,0.1)', cx + 1, qy + 1, 12, 2); }
    }
    // ---- the door (clear of ladders), its step and lintel
    const ropesHere = geo.ropes.filter(o => o.x > x && o.x < x + w).map(o => o.x - x + X);
    const doorX = [0.28, 0.5, 0.72].map(f => X + w * f).sort((a, b) => Math.min(...ropesHere.map(q => Math.abs(q - b)), 1e9) - Math.min(...ropesHere.map(q => Math.abs(q - a)), 1e9))[0];
    const dk = rec?.door ? F.doors.find(d => d._key && d._key.includes(rec.door)) : null, dd = dk || F.doors[i % F.doors.length], dbm = await bitmap(dd.src);
    let dh = 150, dw = 80; const adobeDoor = style === 'adobe';
    if (dbm) { const ks = Math.max(0.5, Math.round(Math.min(150, gh - 14) / dbm.height * 2) / 2); dw = Math.round(dbm.width * ks); dh = Math.round(dbm.height * ks);
      if (adobeDoor) { g.fillStyle = '#d9c39a'; g.beginPath(); g.arc(Math.round(doorX), H - dh + 6, dw / 2 + 16, Math.PI, 0); g.rect(doorX - dw / 2 - 16, H - dh + 6, dw + 32, dh - 6); g.fill(); g.fillStyle = '#1a120b'; g.beginPath(); g.arc(Math.round(doorX), H - dh + 6, dw / 2 + 7, Math.PI, 0); g.fill(); for (let k = 0; k < 7; k++) { const a = Math.PI + (k + 0.5) * Math.PI / 7; px(g, 'rgba(120,70,40,0.55)', doorX + Math.cos(a) * (dw / 2 + 11) - 2, H - dh + 6 + Math.sin(a) * (dw / 2 + 11) - 2, 4, 4); } }          // an arched surround of pale stone, its voussoirs picked out
      px(g, 'rgba(0,0,0,0.5)', doorX - dw / 2 - 5, H - dh - 8, dw + 10, dh + 8); g.drawImage(dbm, Math.round(doorX - dw / 2), H - dh - 2, dw, dh); px(g, 'rgba(8,6,14,0.2)', doorX - dw / 2, H - dh - 2, dw, dh);
      px(g, '#2a2420', doorX - dw / 2 - 12, H - 7, dw + 24, 7); px(g, 'rgba(255,236,200,0.18)', doorX - dw / 2 - 12, H - 7, dw + 24, 2); S.doors.push({ x: x - X + doorX, y: g0.y, w: dw, h: dh }); }
    if (style === 'adobe') {          // a striped awning on two poles over the door
      const ax = doorX - dw / 2 - 26, aw = dw + 52, ay = H - dh - 30, cols = [['#7a2d22', '#c9b48a'], ['#2f4f6a', '#c9b48a'], ['#6a5a22', '#b9a67c']][i % 3];
      for (let k = 0; k < aw; k += 13) { const dip = Math.round(Math.sin(k / aw * Math.PI) * 4); px(g, cols[(k / 13) & 1], ax + k, ay + dip, 13, 20); px(g, 'rgba(0,0,0,0.3)', ax + k, ay + dip + 16, 13, 4); px(g, cols[(k / 13) & 1], ax + k + 3, ay + dip + 20, 7, 5); }
      px(g, 'rgba(0,0,0,0.4)', ax, ay + 26, aw, 12); px(g, '#2a1c10', ax + 2, ay + 18, 4, H - ay - 18); px(g, '#2a1c10', ax + aw - 6, ay + 18, 4, H - ay - 18);
    }
    // ---- windows: glazed and leaded, lit or dark, with shutters (timber), a sill (snow lies on it), flower boxes now and then
    const win = (wx, wy, ww, wh, lit, arch) => {
      px(g, '#120c08', wx - ww / 2 - 4, wy - 4, ww + 8, wh + 8);
      if (arch) { g.fillStyle = '#120c08'; g.beginPath(); g.arc(Math.round(wx), wy, ww / 2 + 4, Math.PI, 0); g.fill(); }
      px(g, lit ? '#c97a26' : '#131a26', wx - ww / 2, wy, ww, wh); if (arch) { g.fillStyle = lit ? '#c97a26' : '#131a26'; g.beginPath(); g.arc(Math.round(wx), wy, ww / 2, Math.PI, 0); g.fill(); }
      if (lit) { px(g, '#e9a544', wx - ww / 2 + 3, wy + 3, ww - 6, wh * 0.45); px(g, '#f6cd7a', wx - ww / 2 + 5, wy + 5, ww * 0.4, wh * 0.22); } else px(g, 'rgba(120,150,200,0.18)', wx - ww / 2 + 3, wy + 3, ww * 0.4, wh * 0.3);
      for (let k = 1; k < 3; k++) px(g, '#1b130b', wx - ww / 2 + ww * k / 3 - 1, wy - (arch ? ww / 2 : 0), 2, wh + (arch ? ww / 2 : 0)); px(g, '#1b130b', wx - ww / 2, wy + wh * 0.5 - 1, ww, 2);
      px(g, '#2c2018', wx - ww / 2 - 7, wy + wh + 3, ww + 14, 5); px(g, 'rgba(255,236,200,0.2)', wx - ww / 2 - 7, wy + wh + 3, ww + 14, 1);
      if (snow) { px(g, '#dfe8f2', wx - ww / 2 - 7, wy + wh, ww + 14, 4); px(g, '#f7fbff', wx - ww / 2 - 5, wy + wh - 1, ww + 8, 2); }
      if (style === 'timber' || snow) for (const sx of [wx - ww / 2 - 15, wx + ww / 2 + 5]) { px(g, '#1b130b', sx, wy - 3, 10, wh + 6); px(g, ['#3d5a44', '#5a3030', '#3a4a66', '#4a3a22'][i % 4], sx + 1, wy - 2, 8, wh + 4); px(g, 'rgba(0,0,0,0.3)', sx + 1, wy + wh * 0.5, 8, 2); }
      if (lit) for (const [gw, gh2, ga] of [[ww * 0.5 + 22, wh * 0.5 + 22, 0.08], [ww * 0.5 + 12, wh * 0.5 + 12, 0.1]]) px(g, `rgba(255,170,70,${ga})`, wx - gw, wy + wh / 2 - gh2, gw * 2, gh2 * 2);
    };
    const nW = Math.max(1, Math.floor(w / (style === 'tenement' ? 120 : style === 'adobe' ? 150 + (i % 3) * 30 : 175)));
    for (let f = 0; f < floors; f++) {
      const top = f === floors - 1, fy = top ? yG : y1 + Math.round((yG - y1) * f / Math.max(1, floors - 1)), fh = top ? gh : (yG - y1) / Math.max(1, floors - 1), ww = style === 'tenement' ? 30 : style === 'adobe' ? 34 : 42, wh = Math.min(style === 'tenement' ? 46 : 58, fh - 44);
      for (let k = 0; k < nW; k++) { const wx = X + (k + 0.5) * w / nW, wy = fy + Math.round((fh - wh) * (top ? 0.3 : 0.42));
        if (top && wx > doorX - dw / 2 - 46 && wx < doorX + dw / 2 + 46) continue; if (wh < 24) continue;
        const lit = r() < (top ? 0.75 : 0.55); win(wx, wy, ww, wh, lit, style === 'adobe');
        if (lit) S.lights.push({ x: x + wx - X, y: p.y - 7 + wy + wh / 2, col: [1, 0.72, 0.35], r: 40, R: 110, gy: g0.y, seed: r() * 9, soft: true });
        if (!top && style === 'timber' && r() < 0.35) { px(g, '#2a1c10', wx - ww / 2 - 6, wy + wh + 8, ww + 12, 9); for (let q = 0; q < ww + 8; q += 6) px(g, ['#7a2a2a', '#3f6a34', '#8a6a2a'][(q + i) % 3], wx - ww / 2 - 4 + q, wy + wh + 4 + ((q / 6) & 1), 5, 5); } }
    }
    if (style === 'tenement' && w > 300) { const ly = y1 + Math.round(bodyH / 3) + 18, lx = X + 40, lw = w - 80; g.strokeStyle = '#0d0a08'; g.lineWidth = 1; g.beginPath(); g.moveTo(lx, ly); g.quadraticCurveTo(lx + lw / 2, ly + 12, lx + lw, ly); g.stroke();          // a washing line
      for (let k = 0.12; k < 0.9; k += 0.13 + r() * 0.08) { const cx = lx + lw * k, cy = ly + Math.sin(k * Math.PI) * 6; px(g, ['#8a8272', '#6a5a4a', '#7a4a3a', '#4a5a6a'][Math.floor(r() * 4)], cx, cy, 14 + r() * 10, 18 + r() * 12); } }
    // ---- the sign on its bracket by the door
    const signPath = rec?.sign ? (F.signs.find(q => q.includes(rec.sign)) || rec.sign) : F.signs[i % F.signs.length], sbm = signPath && await bitmap(signPath.startsWith('env/') ? signPath : 'env/textures/biome/signs/' + signPath + '.png');
    if (sbm) { const ks = Math.max(0.5, Math.round(60 / sbm.height * 2) / 2), sh2 = Math.round(sbm.height * ks), sw = Math.round(sbm.width * ks), sy = H - dh - 34, sx = Math.round(doorX + dw / 2 + 16); px(g, '#120c08', sx - 6, sy - 6, sw + 14, 4); px(g, '#120c08', sx - 6, sy - 6, 4, 22); px(g, '#120c08', sx + sw / 2 - 1, sy - 4, 2, 6); g.drawImage(sbm, sx, sy, sw, sh2); }
    // ---- the roof. Its top edge (y = 0) is the foothold.
    const roofRows = (y0, y2, xa, xb, step) => { for (let ry = y0 + step; ry < y2; ry += step) { px(g, 'rgba(0,0,0,0.34)', xa, ry, xb - xa, 2); px(g, 'rgba(255,236,200,0.07)', xa, ry + 2, xb - xa, 1); } };
    if (style === 'adobe') {
      tile(g, wallT, X - 6, 0, w + 12, roofH + 4, 1, i * 37); px(g, 'rgba(8,6,14,0.26)', X - 6, 0, w + 12, roofH + 4); px(g, 'rgba(255,236,200,0.2)', X - 6, 0, w + 12, 2); px(g, 'rgba(0,0,0,0.4)', X - 6, roofH, w + 12, 4);
      for (let bx = X - 6; bx < X + w; bx += 64) { px(g, 'rgba(0,0,0,0)', bx, 0, 1, 1); }          // (a plain parapet: the walk is its top)
      for (const cx of [X - 6, X + w - 12]) { tile(g, wallT, cx, -16, 18, 18, WS, 7); px(g, 'rgba(8,6,14,0.3)', cx, -16, 18, 18); px(g, 'rgba(255,236,200,0.2)', cx, -16, 18, 2); }          // corner merlons
      // what rises behind the parapet, a different thing on each house (all of it thin and at the back: the parapet is the walk)
      const v = i % 2, bx = Math.round(X + w * (i & 2 ? 0.3 : 0.68));          // (a dome or a wind tower on every house: the roofline is the town's skyline)
      const lump = (fn) => { g.save(); g.beginPath(); fn(); g.clip(); tile(g, wallT, 0, -T, CW, T + 4, WS, i * 11); px(g, 'rgba(8,6,14,0.34)', 0, -T, CW, T + 4); g.restore(); };
      if (v === 0) { lump(() => { g.arc(bx, 2, 66, Math.PI, 0); g.rect(bx - 70, -10, 140, 14); }); g.fillStyle = 'rgba(255,236,200,0.16)'; g.beginPath(); g.arc(bx - 14, -8, 44, Math.PI * 1.05, Math.PI * 1.5); g.arc(bx - 14, -3, 44, Math.PI * 1.5, Math.PI * 1.05, true); g.fill(); px(g, '#1a120b', bx - 1, -82, 3, 18); px(g, '#c9a24a', bx - 4, -86, 9, 6); }          // a dome and its finial
      else if (v === 1) { lump(() => g.rect(bx - 30, -108, 60, 112)); for (const sx of [-19, -6, 7]) { px(g, '#120c08', bx + sx, -96, 9, 34); px(g, '#120c08', bx + sx, -50, 9, 20); } px(g, 'rgba(255,236,200,0.2)', bx - 30, -108, 60, 2); px(g, 'rgba(0,0,0,0.4)', bx + 22, -108, 8, 112); px(g, '#2a1c10', bx - 35, -112, 70, 5); px(g, 'rgba(0,0,0,0.3)', bx - 30, -56, 60, 3); }          // a wind tower, slotted to the breeze
      if (w > 380) { const bx0 = bx; { const bx = Math.round(X + w * (i & 2 ? 0.74 : 0.24)); if (i % 3 === 0) { for (const [dx, hh] of [[-60, 14], [-36, 28], [-12, 42], [12, 28], [36, 14]]) { lump(() => g.rect(bx + dx, -hh, 24, hh + 4)); px(g, 'rgba(255,236,200,0.2)', bx + dx, -hh, 24, 2); } }          // a stepped pediment
      else { for (const dx of [-54, -18, 18, 54]) { px(g, '#1d130a', bx + dx - 2, -44, 5, 46); } const cols = [['#7a2d22', '#c9b48a'], ['#2f4f6a', '#c9b48a']][i & 1]; for (let k = -58; k < 58; k += 12) { const dip = Math.round(Math.sin((k + 58) / 116 * Math.PI) * 5); px(g, cols[((k + 58) / 12) & 1], bx + k, -50 + dip, 12, 9); px(g, 'rgba(0,0,0,0.3)', bx + k, -43 + dip, 12, 2); } } } void bx0; }          // a roof loggia under a striped shade
      // a screened balcony under one upper window, and pale bands round the storey
      px(g, 'rgba(255,236,200,0.12)', X, y1 + 6, w, 3);
      { const bxx = Math.round(X + w * (i & 1 ? 0.72 : 0.24)), by = y1 + Math.round((yG - y1) * 0.52); px(g, 'rgba(0,0,0,0.42)', bxx - 30, by + 34, 64, 10); px(g, '#2a1a0e', bxx - 32, by, 64, 36); for (let q = 0; q < 6; q++) for (let t = 0; t < 3; t++) px(g, '#0d0805', bxx - 27 + q * 10, by + 5 + t * 10, 5, 5); px(g, '#5a3d22', bxx - 34, by - 3, 68, 4); px(g, '#5a3d22', bxx - 34, by + 34, 68, 4); }
    } else {
      const ov = style === 'tenement' ? 10 : 26, slope = style === 'tenement' ? 16 : 22;
      g.save(); g.beginPath(); g.moveTo(X - ov, roofH + 14); g.lineTo(X - ov + slope, 4); g.lineTo(X + w + ov - slope, 4); g.lineTo(X + w + ov, roofH + 14); g.closePath(); g.clip();
      tile(g, roofT, 0, 0, CW, roofH + 16, 1, i * 29); px(g, 'rgba(14,12,24,0.36)', 0, 0, CW, roofH + 16); roofRows(4, roofH + 14, 0, CW, style === 'tenement' ? 9 : 13);
      for (const [dy, a] of [[roofH - 6, 0.18], [roofH + 2, 0.22]]) px(g, `rgba(0,0,0,${a})`, 0, dy, CW, 20);
      if (snow) { const d = g.getImageData(0, T, CW, roofH + 16); void d; for (let sx = X - ov; sx < X + w + ov; sx += 2) { const depth = Math.round(roofH * (0.46 + 0.1 * Math.sin(sx * 0.021 + i) + 0.05 * Math.sin(sx * 0.067 + i * 2) + 0.025 * Math.sin(sx * 0.21))); if (Math.sin(sx * 0.013 + i * 1.7) > 0.93) continue; px(g, '#cfd9e6', sx, 0, 2, depth + 3); px(g, '#eef3f9', sx, 0, 2, depth); px(g, '#ffffff', sx, 0, 2, Math.max(2, depth * 0.3)); } /* a soft drift line, a bare patch now and then */ }
      g.restore();
      px(g, '#0f0b08', X - ov - 2, roofH + 12, w + ov * 2 + 4, 5); px(g, 'rgba(255,236,200,0.12)', X - ov - 2, roofH + 12, w + ov * 2 + 4, 1);                          // the eave
      if (snow) for (let sx = X - ov + 4; sx < X + w + ov - 4; sx += 9 + Math.floor(r() * 14)) { const L = 6 + Math.floor(r() * 16); px(g, '#dbe7f3', sx, roofH + 16, 3, L); px(g, '#f6fbff', sx, roofH + 16, 1, L - 2); }
      // dormers on a wide roof (timber, tenement)
      const nd = style === 'tenement' ? Math.max(2, Math.floor(w / 150)) : w > 440 ? 2 : w > 300 ? 1 : 0;
      for (let k = 0; k < nd && roofH > 50; k++) { const cx = X + w * (k + 1) / (nd + 1) + (nd === 1 ? w * 0.18 : 0), dwid = 44, dy = roofH - 34;
        g.fillStyle = '#0f0b08'; g.beginPath(); g.moveTo(cx - dwid / 2 - 6, dy + 12); g.lineTo(cx, dy - 14); g.lineTo(cx + dwid / 2 + 6, dy + 12); g.fill();
        g.fillStyle = snow ? '#e6edf5' : '#2c2622'; g.beginPath(); g.moveTo(cx - dwid / 2 - 3, dy + 10); g.lineTo(cx, dy - 10); g.lineTo(cx + dwid / 2 + 3, dy + 10); g.fill();
        px(g, '#1b130b', cx - dwid / 2, dy + 10, dwid, 30); const lit = r() < 0.6; px(g, lit ? '#d68a2e' : '#131a26', cx - 12, dy + 14, 24, 22); if (lit) px(g, '#f2c066', cx - 9, dy + 16, 9, 9); px(g, '#1b130b', cx - 1, dy + 14, 2, 22);
        if (lit) S.lights.push({ x: x + cx - X, y: p.y - 7 + dy + 24, col: [1, 0.72, 0.35], r: 26, R: 70, gy: g0.y, seed: r() * 9, soft: true }); }
      // the ridge: duckboards (the walk), and a chimney at the back standing above it
      px(g, '#120c08', X - 6, 0, w + 12, 12); px(g, snow ? '#e9f0f7' : '#6b5236', X - 4, 1, w + 8, 7); px(g, snow ? '#ffffff' : '#8d7048', X - 4, 1, w + 8, 2); if (!snow) for (let bx = X - 4; bx < X + w + 4; bx += 22) px(g, '#2a1c10', bx, 1, 2, 7);
      const chx = Math.round(X + (i & 1 ? w * 0.16 : w * 0.8)), pots = style === 'tenement' ? 3 : 1;
      for (let k = 0; k < pots; k++) { const cx = chx + k * 34 - (pots - 1) * 17, cw = style === 'tenement' ? 16 : 26, chh = style === 'tenement' ? 30 + (k & 1) * 10 : 46;
        tile(g, found, cx, -chh, cw, chh, 0.75, cx); px(g, 'rgba(8,6,14,0.45)', cx, -chh, cw, chh); px(g, 'rgba(0,0,0,0.4)', cx + cw - 5, -chh, 5, chh); px(g, '#15110f', cx - 3, -chh - 5, cw + 6, 6); px(g, 'rgba(255,236,200,0.16)', cx - 3, -chh - 5, cw + 6, 1);
        if (snow) { px(g, '#eef3f9', cx - 3, -chh - 8, cw + 6, 4); } S.smoke = S.smoke || []; if (k === 0 && r() < 0.7) S.smoke.push({ x: x - X + cx + cw / 2, y: p.y - 7 - chh - 6 }); }
    }
    { const d = g.getImageData(0, 0, CW, H + T), a = d.data; for (let k = 3; k < a.length; k += 4) a[k] = a[k] > 120 ? 255 : 0; g.putImageData(d, 0, 0); }          // crisp edges, as all the art
    S.buildings.push({ r: at.addCanvas(c, 'map'), x: x - 30, y: p.y - 7 - T, w: CW, h: H + T, top: p.y, gy: g0.y });
  }
}
// ------------------------------------------------------------------ drawing
const T4 = [1, 1, 1, 1];
export function drawBack(rd, M) {
  const S = M.scene, cam = G.cam, geo = M.geo; if (!S) return;
  const vx0 = cam.x, vx1 = cam.x + cam.viewW, vy1 = cam.y + cam.viewH;
  // far silhouettes: anchored to the horizon, scrolling slower than the world
  for (const f of S.far) {
    if (f.r.layer < 0) continue;
    const h = cam.viewH * f.height * 1.25, w = h * 1016 / 420, y = cam.y + cam.viewH * (S.theme.backwall ? 1 : 0.94) - h + (geo.groundY - (cam.y + cam.viewH * 0.75)) * f.parallax * 0.25;
    const off = -((cam.x * f.parallax) % w);
    T4[0] = f.color[0]; T4[1] = f.color[1]; T4[2] = f.color[2]; T4[3] = 1;
    for (let x = cam.x + off - w; x < vx1; x += w - 1) rd.quad(f.r, x, y, w, h, T4);
    if (!f.sky) rd.rect(cam.x, y + h - 1, cam.viewW, cam.viewH, T4);
    if (f.glow && f.glow.layer >= 0) { const k = 0.55 + f.parallax; T4[0] = 1 * k; T4[1] = 0.72 * k; T4[2] = 0.36 * k; T4[3] = 1; for (let x = cam.x + off - w; x < vx1; x += w - 1) rd.quad(f.glow, x, y, w, h, T4); }          // lit windows in the distance
  }
  if (S.props.far.length) { const f = S.theme.sky.fog, L = S.light, gy = geo.groundY, hz = cam.y + cam.viewH * 0.82;
    const nf = S.far.filter(q => !q.sky).pop(), nc = nf ? nf.color : f;          // (in the haze of the nearest skyline layer, a shade lighter: one more silhouette)
    const T = [Math.min(1, nc[0] * 1.5 + 0.03), Math.min(1, nc[1] * 1.5 + 0.03), Math.min(1, nc[2] * 1.5 + 0.035), 1];
    for (const q of S.props.far) { const x = q.x + cam.x * (1 - q.pf), y = q.mark ? gy - 2 : gy + 36 + (hz - gy) * (1 - q.pf); if (x < vx0 - 500 || x > vx1 + 500) continue;
      const sp = q.s, r = sp.r; if (!r || r.layer < 0) continue; const k = sp.k * q.sc; rd.affine(r, [k * (q.flip ? -1 : 1), 0, 0, k, x, y], -sp.ax, -sp.ay, sp.w, sp.h, T); } }
  if (S.deep && S.deep.r.layer >= 0) for (const q of S.pits || []) { if (q.x2 < vx0 || q.x1 > vx1) continue; const r0 = S.deep.r;
    for (let x = q.x1; x < q.x2; x += 510) for (let y = q.y1; y < q.y2; y += 510) { const w = Math.min(510, q.x2 - x), hh = Math.min(510, q.y2 - y); rd.quad({ layer: r0.layer, u0: r0.u0, v0: r0.v0, u1: r0.u0 + (r0.u1 - r0.u0) * w / 510, v1: r0.v0 + (r0.v1 - r0.v0) * hh / 510 }, x, y, w, hh); } }
  if (S.wall) { const s = S.wall.w - 2, sh = S.wall.h - 2, a = [1, 1, 1, S.wall.alpha]; for (let x = Math.floor(vx0 / s) * s; x < vx1; x += s) for (let y = Math.floor(cam.y / sh) * sh; y < vy1; y += sh) rd.quad(S.wall.r, x, y, s + 0.5, sh + 0.5, a); }
  for (const b of S.buildings) if (b.x < vx1 && b.x + b.w > vx0) rd.quad(b.r, b.x, b.y, b.w, b.h);
  { const ct = S.chainTex, L = S.light, T = [L[0] * 0.6, L[1] * 0.6, L[2] * 0.62, 1]; if (ct && ct.layer >= 0) for (const c of S.chains) { if (c.x < vx0 - 40 || c.x > vx1 + 40) continue; const st = S.chainH === 64 ? 32 : S.chainH; for (let y = c.y1; y < c.y2; y += st) { const h = Math.min(st, c.y2 - y); rd.quad({ layer: ct.layer, u0: ct.u0, v0: ct.v0, u1: ct.u1, v1: ct.v0 + (ct.v1 - ct.v0) * h / S.chainH }, c.x - S.chainW / 2, y, S.chainW, h, T); } } }
  drawProps(rd, S.props.back, S, S.theme.backDim ?? 0.56, vx0, vx1, [0.92, 0.97, 1.08]);
  // lamp halos: a small stepped glow around each flame, behind its lantern (what the lamp LIGHTS is drawn in the light pass, gfx/light.js)
  { const P = pixelShapes(), t = G.time; for (const l of S.lights) { if (l.x < vx0 - l.r || l.x > vx1 + l.r) continue; rd.quad(P.glow, l.x - l.r, l.y - l.r, l.r * 2, l.r * 2, [l.col[0], l.col[1], l.col[2], (l.soft ? 0.3 : 0.55) * flicker(l, t)], null, 1); } }
}
export function drawTerrain(rd, M) {
  const S = M.scene, cam = G.cam; if (!S) return;
  const vx0 = cam.x, vx1 = cam.x + cam.viewW, vy1 = cam.y + cam.viewH;
  for (const p of S.deep.grounds) { if (p.x2 < vx0 || p.x1 > vx1) continue; const y0 = p.y - 5 + GROUND_H - 1; if (y0 > vy1) continue; for (let x = Math.max(p.x1, Math.floor(vx0 / 510) * 510); x < Math.min(p.x2, vx1); x += 510) { const x0 = Math.max(x, p.x1), w = Math.min(x + 510, p.x2) - x0; for (let y = y0; y < vy1; y += 510) rd.quad(S.deep.r, x0, y, w + 0.5, 510.5); } }
  const LT = [S.light[0], S.light[1], S.light[2], 1];
  drawSupports(rd, S, vx0, vx1, LT);                     // (behind the ledges they carry)
  // ropes and vines: behind the walks, so a rope's head goes in under the deck it is tied to and its foot into the ground or
  // the deck it reaches (no cut end over a deck, none hanging short of the floor)
  { const rt = S.ropeTex, rh = S.ropeH, w = S.ropeW; if (rt && rt.layer >= 0) for (const r of M.geo.ropes) { if (r.x < vx0 - 30 || r.x > vx1 + 30 || (S.ladders && S.ladders.get(r))) continue;
    const yb = r.bot ? r.bot.y + 8 : r.y2; for (let y = r.y1 - 4; y < yb; y += rh) { const h = Math.min(rh, yb - y); rd.quad({ layer: rt.layer, u0: rt.u0, v0: rt.v0, u1: rt.u1, v1: rt.v0 + (rt.v1 - rt.v0) * h / rh }, r.x - w / 2, y, w, h, LT); } } }
  for (const c of S.chunks) if (c.x < vx1 && c.x2 > vx0 && c.y < vy1 && c.r.layer >= 0) rd.quad(c.r, c.x, c.y, c.w, c.h);
  for (const q of S.stairs) { const r = q.s.r; if (!r || r.layer < 0 || q.x < vx0 - 300 || q.x > vx1 + 300) continue; const k = q.h / 80, hw = 128;       // half of the stepped piece, rising toward the higher ground
    const half = { layer: r.layer, u0: q.up ? r.u0 : (r.u0 + r.u1) / 2, u1: q.up ? (r.u0 + r.u1) / 2 : r.u1, v0: r.v0, v1: r.v1 };
    rd.quad(half, q.up ? q.x - hw * k : q.x, q.y - q.h, hw * k, 80 * k, LT); }
  // ladders (they lean on the walk they climb to, in front of it)
  for (const r of M.geo.ropes) { if (r.x < vx0 - 30 || r.x > vx1 + 30) continue; const Lc = S.ladders && S.ladders.get(r); if (Lc && Lc.r.layer >= 0) rd.quad(Lc.r, r.x - Lc.w / 2, r.y1 - 18, Lc.w, Lc.h, LT); }
  drawProps(rd, S.props.mid, S, 1, vx0, vx1);
  // portals: Velscour's free-standing vortex — rune rings on the ground, nested arcs of light sweeping
  // round a tall ellipse, a bright heart, motes rising
  for (const po of M.portals) {
    if (po.x < vx0 - 300 || po.x > vx1 + 300 || po.hidden && !po.found) continue;
    // (its floor rings go behind the gate it stands in, the tear in front of it)
    drawPortal(rd, po.x, po.y, po.color || [1, 0.31, 0.12], po.kind === 'breach' || po.kind === 'raid', po.gate ? () => (S.props.back.includes(po.gate) ? drawProps(rd, [po.gate], S, S.theme.backDim ?? 0.56, vx0, vx1, [0.92, 0.97, 1.08], 1, true) : drawProps(rd, [po.gate], S, 1, vx0, vx1, null, 1, true)) : null);
    const e = G.text.word(po.label, po.dungeon ? '#ffb86a' : '#e8dcc0', 12.5); G.text.draw(rd, e, po.x, po.y - 214);
  }
}
export function drawPortal(rd, x, y, col, rift, between = null) {
  const t = G.time, S2 = 2.9, cy = y - 34 * S2, pulse = 0.85 + 0.15 * Math.sin(t * 3 + x);
  const ell = (shape, rx, ry, ang, tint, add = 1, oy = 0) => { const c = Math.cos(ang), s = Math.sin(ang); rd.affine(SHAPES[shape], [rx * c / 64, ry * s / 64, -rx * s / 64, ry * c / 64, x, cy + oy], -64, -64, 128, 128, tint, null, add); };
  // ground: a soft pool of light and two rune rings turning against each other
  rd.quad(SHAPES.glow, x - 130, y - 34, 260, 62, [col[0], col[1], col[2], 0.5 * pulse], null, 1);
  ell('ring', 104, 30, t * 0.9, [col[0], col[1], col[2], 0.75], 1, 34 * S2 - 3);
  ell('rune', 150, 40, -t * 0.5, [col[0], col[1], col[2], 0.5], 1, 34 * S2 - 3);
  if (between) between();
  // the tear itself: a dark heart (deeper for rifts), then the light
  ell('glow', rift ? 92 : 70, rift ? 150 : 118, 0, [0, 0, 0, rift ? 0.95 : 0.6], 0);
  rd.quad(SHAPES.glow, x - 105, cy - 150, 210, 300, [col[0], col[1], col[2], 0.55 * pulse], null, 1);
  for (let i = 0; i < 7; i++) {
    const k = 1 - i * 0.12, sp = (2 + i * 0.6) * (i % 2 ? 1 : -0.8), w = i % 2 ? col : [1, 1, 1];
    ell('arc', 54 * k * S2 / 2.6, 92 * k * S2 / 2.6, t * sp + i * 1.3, [w[0], w[1], w[2], 0.75 - i * 0.07]);
  }
  ell('glow', 30, 62, 0, [1, 0.96, 0.9, 0.55 + 0.25 * Math.sin(t * 5 + x)]);
  if (rift) for (let i = 0; i < 3; i++) { const a = t * (1.3 + i * 0.4) + i * 2.1; rd.quad(SHAPES.shard, x + Math.cos(a) * 92 - 7, cy + Math.sin(a) * 120 - 14, 14, 28, [col[0] * 0.6, col[1] * 0.6, col[2] * 0.6, 1]); }
  if (G.frame % 4 === 0) G.parts.add({ shape: Math.random() < 0.5 ? 'star' : 'glow', x: x + (Math.random() - 0.5) * 120, y: y - Math.random() * 16, vy: -70 - Math.random() * 130, vx: (Math.random() - 0.5) * 30, life: 1.4, size: 6 + Math.random() * 8, size2: 1, col, front: Math.random() < 0.4 });
}
export function drawFront(rd, M) {
  const S = M.scene; if (!S) return; const cam = G.cam;
  drawProps(rd, S.props.front, S, 0.45, cam.x, cam.x + cam.viewW, null, 0.85);
  if (S.theme.water) drawWater(rd, M, S.theme.water, cam);
  // ground mist: slow banks of fog rolling along the lowest ground, in the colour of the sky's haze
  const f = S.theme.sky.fog, gy = M.geo.groundY, t = G.time, a = (S.theme.backwall ? 0.07 : 0.13) * Math.min(1, f[3] * 2 + 0.3);
  for (let i = 0; i < 7; i++) { const w = 620 + (i % 3) * 180, x = ((i * 517 + t * (14 + i * 3)) % (cam.viewW + w * 2)) - w + cam.x - ((cam.x * 0.15) % 1), y = gy - 150 - (i % 4) * 34 + Math.sin(t * 0.3 + i) * 12; rd.quad(SHAPES.smoke, x, y, w, 250, [f[0] * 1.6 + 0.08, f[1] * 1.6 + 0.08, f[2] * 1.6 + 0.1, a], null, 0.25); }
}
/** Standing water (`water: [r, g, b]` on a theme): a thin sheet over the lowest ground, with slow hard-edged glints on it. */
function drawWater(rd, M, w, cam) {
  const x0 = cam.x - 8, x1 = cam.x + cam.viewW + 8, gy = M.geo.groundY, t = G.time;
  for (const p of M.geo.plats) {
    if (!p.ground || p.small || p.y < gy - 2) continue; const a = Math.max(x0, p.x1), b = Math.min(x1, p.x2); if (b <= a) continue;
    for (const [y, h, al] of [[-3, 1, 0.5], [-2, 14, 0.42], [12, 8, 0.28], [20, 7, 0.14]]) rd.rect(a, p.y + y, b - a, h, h === 1 ? [w[0] * 2.4, w[1] * 2.4, w[2] * 2.4, al] : [w[0], w[1], w[2], al]);
    for (let i = Math.floor(a / 74); i <= b / 74; i++) { const s = Math.sin(i * 12.9) * 43758.5, k = s - Math.floor(s), gx = Math.round(i * 74 + k * 60 + Math.sin(t * 0.5 + i) * 9), gw = Math.round(14 + k * 34 + Math.sin(t * 0.9 + i * 2) * 7);
      if (gx < a || gx + gw > b) continue; rd.rect(gx, Math.round(p.y + k * 18), gw, 1, [w[0] * 2.8, w[1] * 2.9, w[2] * 2.8, 0.25 + k * 0.3]); }
  }
}
function drawProps(rd, list, S, k, vx0, vx1, cool, alpha = 1, gates = false) { const L = S.light, c = cool || [1, 1, 1], t = [L[0] * k * c[0], L[1] * k * c[1], L[2] * k * c[2], alpha]; for (const p of list) { if (p.x < vx0 - 420 || p.x > vx1 + 420 || !!p.gate !== gates) continue; drawProp(rd, p.s, p.x, p.y, p.flip, p.d.light && k > 0.5 ? [1, 1, 1, 1] : t); } }
function drawProp(rd, s, x, y, flip, tint) {
  const r = s.r; if (!r || r.layer < 0) return;
  if (s.full && !s.w) { s.w = r.w; s.h = r.h; s.k = s.def.h / r.h; if (s.ax == null) { s.ax = r.w / 2; s.ay = r.h; } }
  const k = s.k, fx = flip ? -1 : 1;
  rd.affine(r, [k * fx, 0, 0, k, x, y], -s.ax, -s.ay, s.w, s.h, tint);
}

/** Drifting motes for the theme (embers, spores, snow...). */
export function ambient(M, dt) {
  // hearth smoke from the town's chimneys
  if (M.scene?.smoke) for (const q of M.scene.smoke) { if (q.x < G.cam.x - 100 || q.x > G.cam.x + G.cam.viewW + 100 || Math.random() > dt * 2.2) continue; G.parts.add({ shape: 'smoke', x: q.x + (Math.random() - 0.5) * 6, y: q.y, vx: 10 + Math.random() * 14, vy: -26 - Math.random() * 16, life: 3.2, size: 14, size2: 46, col: [0.42, 0.42, 0.46], add: 0, a: 0.32, front: false }); }
  const kind = M.scene?.theme.particles; if (!kind || kind === 'none') return;
  if (kind === 'storm') {          // driving rain, and now and then the whole sky
    const c = G.cam, n = dt * 150; for (let i = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0); i > 0; i--) G.parts.add({ shape: 'spark', x: c.x + Math.random() * (c.viewW + 260), y: c.y - 20, vx: -230, vy: 880 + Math.random() * 260, life: 1.3, size: 26, col: [0.5, 0.62, 0.78], orient: true, a: 0.5, front: Math.random() < 0.4 });
    if (Math.random() < dt * 0.14) { const x = c.x + Math.random() * c.viewW; for (const [s, l] of [[1500, 0.16], [900, 0.4]]) G.parts.add({ shape: 'glow', x, y: c.y + 60, life: l, size: s, col: [0.55, 0.68, 1], a: 0.45, front: false }); }
    return;
  }
  const cam = G.cam, n = { ember: 0.5, ash: 0.5, spore: 0.35, snow: 0.9, leaf: 0.18, firefly: 0.22, drip: 0.25, dust: 0.3, mist: 0.12 }[kind] || 0.2;
  if (Math.random() > n * dt * 60 * 0.25) return;
  const x = cam.x + Math.random() * cam.viewW, y = cam.y + Math.random() * cam.viewH;
  const P = G.parts;
  if (kind === 'ember') P.add({ shape: 'glow', x, y: cam.y + cam.viewH, vx: 20 - Math.random() * 60, vy: -40 - Math.random() * 90, life: 4, size: 5 + Math.random() * 5, col: [1, 0.45, 0.12], front: false });
  else if (kind === 'ash') P.add({ shape: 'dot', x, y: cam.y - 10, vx: -20 - Math.random() * 30, vy: 30 + Math.random() * 40, life: 7, size: 3 + Math.random() * 3, col: [0.5, 0.48, 0.47], add: 0, a: 0.6 });
  else if (kind === 'spore') P.add({ shape: 'glow', x, y, vx: (Math.random() - 0.5) * 20, vy: -8 - Math.random() * 16, life: 5, size: 5 + Math.random() * 6, col: [0.5, 0.9, 0.4], a: 0.6, front: false });
  else if (kind === 'snow') P.add({ shape: 'dot', x, y: cam.y - 10, vx: -30 + Math.random() * 20, vy: 60 + Math.random() * 60, life: 9, size: 3 + Math.random() * 4, col: [0.9, 0.95, 1], add: 0 });
  else if (kind === 'leaf') P.add({ shape: 'shard', x, y: cam.y - 10, vx: -40 - Math.random() * 40, vy: 50 + Math.random() * 40, life: 9, size: 7, col: [0.5, 0.32, 0.12], add: 0, spin: 3 });
  else if (kind === 'firefly') P.add({ shape: 'glow', x, y, vx: (Math.random() - 0.5) * 50, vy: (Math.random() - 0.5) * 30, life: 3, size: 8, col: [0.8, 1, 0.4], front: Math.random() < 0.5 });
  else if (kind === 'drip') P.add({ shape: 'spark', x, y: cam.y, vy: 520, life: 1.6, size: 16, col: [0.4, 0.6, 0.7], orient: true, a: 0.5 });
  else if (kind === 'dust') P.add({ shape: 'dot', x, y, vx: (Math.random() - 0.5) * 14, vy: 4 + Math.random() * 8, life: 6, size: 2.5, col: [0.8, 0.75, 0.6], add: 0.5, a: 0.4, front: false });
  else if (kind === 'mist') P.add({ shape: 'smoke', x, y: cam.y + cam.viewH * (0.6 + Math.random() * 0.3), vx: 12 + Math.random() * 20, life: 9, size: 160, size2: 260, col: [0.5, 0.55, 0.62], add: 0, a: 0.13, front: Math.random() < 0.3 });
}
