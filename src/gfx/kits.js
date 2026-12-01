// Walkways built from the "style lock" art (src/data/kits.js, cut by tools/kits): a theme that names kits
// (`kits: ['marsh', ...]`) has its ledges, ladders, ropes, chains and columns drawn from those biomes' own pieces.
// Feet stand on a piece's `top`, its DECK: rails, posts, lamps and statues rise behind the figures and are never walked.
import { KITS } from '../data/kits.js';
import { rng } from '../world/layout.js';

const mk = (w, h) => { const c = new OffscreenCanvas(Math.max(1, Math.ceil(w)), Math.max(1, Math.ceil(h))); return [c, c.getContext('2d')]; };
export const kitsOf = (th) => (th.kits || []).map(id => KITS[id]).filter(Boolean);
let IDX = null;
/** Any walked piece of any kit by its id (the art the layouts place by name: data/kitwalk.js). */
export const pieceById = (id) => { if (!IDX) { IDX = new Map(); for (const k of Object.values(KITS)) for (const v of Object.values(k)) if (Array.isArray(v)) for (const q of v) if (q && q.id) IDX.set(q.id, q); } return IDX.get(id); };
/** A kit's set dressing: `dress: ['marsh', 'velscour.hall']` on a theme adds it to the theme's own props. */
export const dressOf = (th) => (th.dress || []).flatMap(q => { const [k, set = 'biome'] = q.split('.');
  if (set === 'pillars') return (KITS[k]?.pillars || []).filter(p => p.h >= 260 && p.w < 150).map(p => ({ tag: 'set', weight: 1, layer: 'back', on: 'floor', h: p.h, anchor: [p.w / 2, p.h - 2], box: [0, 0, p.w, p.h], up: 2, light: null, src: p.src, rect: p.rect }));
  return KITS[k]?.props?.[set] || []; });

// What the cutter cannot know. GROWN: pieces drawn growing out of the ground (rubble, roots, a snow bank at their feet) go only
// where that base really meets the ground. SHELVED: ends that read as pipes and inserts with a cut edge stay in the library.
// FEET: the true piers of a piece whose end piers were drawn a step shorter than the rest: [x, w, the row they end on].
const GROWN = new Set(['new_05A#0', 'new_05C#10', 'new_03A#0', 'new_03A#1', 'new_03A#2', 'new_03A#4', 'new_03B#11', 'new_04A#0', 'new_04A#1', 'new_04A#2', 'new_04A#7', 'new_04A#11', 'new_04B#10', 'new_04B#21', 'new_04C#9']);
const SHELVED = new Set(['new_09A#17', 'new_03B#18']);
const FEET = { 'traversal_01#6': [[0, 93], [188, 45], [341, 45], [481, 92]], 'traversal_04#4': [[23, 23, 193], [163, 28], [318, 29], [444, 25, 193]] };
const known = (q) => (FEET[q.id] ? { ...q, feet: FEET[q.id] } : q);
const STICK = 15, STRIDE = 130, LAP = 5;          // no leg thinner, no two nearer on a modular run (a walk on sticks reads as a cage); how far its parts lap

/** `tex: { wall, floor: [..], body, column }` on a theme: names of its first kit's textures, in place of the theme's own. */
export function kitTex(th) {
  const T = th.tex && KITS[th.kits?.[0]]?.tex; if (!T) return th;
  const o = { ...th }, { wall, floor, body, column } = th.tex, ref = (n) => ({ src: T[n].src, rect: T[n].rect, scale: 1 });
  if (floor) o.gstrips = floor.map(n => ({ ...T[n] })); if (body) o.gmat = ref(body); if (column) o.cmat = ref(column);
  if (wall) o.backwall = { tex: ref(wall), tint: [1, 1, 1], alpha: 1, dim: 0.18 };
  return o;
}

export class KitSet {
  constructor(at, kits, bms, seed) {
    this.at = at; this.bms = bms; this.r = rng(seed); this.used = new Map(); this.kits = kits;
    const all = (k) => kits.flatMap(q => q[k] || []);
    this.wholes = [...all('spans'), ...all('plats')].map(known); this.stones = all('stones');
    this.mods = all('mods').filter(m => !SHELVED.has(m.L.id)).map(m => ({ ...m, M: m.M.filter(q => !SHELVED.has(q.id)) })).filter(m => m.M.length);
    this.ladders = all('ladders'); this.pillars = all('pillars').filter(q => q.seg); this.ropes = [...all('vines'), ...all('ropes')]; this.chains = all('chains');
  }
  static async make(at, th, page, seed) {
    const kits = kitsOf(th); if (!kits.length) return null; const bms = new Map();
    for (const src of new Set(kits.flatMap(k => k.pages))) bms.set(src, await page(src));
    return new KitSet(at, kits, bms, seed);
  }
  put(g, q, dx, dy, sx = 0, sw = q.w, sy = 0, sh = q.h) { const bm = this.bms.get(q.src); if (bm && sw > 0 && sh > 0) g.drawImage(bm, q.rect[0] + sx, q.rect[1] + sy, sw, sh, dx, dy, sw, sh); }
  /** The least used of what fits, so one map does not show the same bridge four times. */
  pick(list, badness) {
    let best = null, bc = 1e9;
    for (const q of list) { const c = badness(q) + (this.used.get(q) || 0) * 26 + this.r() * 22; if (c < bc) { bc = c; best = q; } }
    if (best) this.used.set(best, (this.used.get(best) || 0) + 1);
    return best;
  }

  /** The chunks of a ledge. `floor` = { y, ground } right under it (or null), `legs` = it may stand on that floor,
   *  `clear(x)` = a leg may come down there, `room` = how far over it the next thing is. */
  ledge(p, floor, legs, clear, room = 400) {
    const L = p.x2 - p.x1, drop = floor ? floor.y - p.y : 0;
    const fits = (q) => {
      if (q.top > room - 24) return false;
      const deep = q.h - q.top;
      if (GROWN.has(q.id)) return !!floor && floor.ground && drop <= deep + 3 && drop > deep - 60;
      if (q.stands || q.feet) {       // drawn standing: its feet reach the floor, or it is sunk into the ground a little
        if (q.feet && legs && floor && drop >= deep - 4 && drop < 640) return true;
        return !!floor && floor.ground && drop <= deep && drop > deep - 70;
      }
      return !floor || deep < drop - 4 || floor.ground && deep < drop + 30;
    };
    const whole = this.wholes.filter(q => q.w >= L - 8 && q.w <= L + 46 + L * 0.06 && fits(q));
    const stone = L < 170 ? this.stones.filter(q => q.w >= L - 12 && q.w <= L + 44 && fits(q)) : [];
    const mod = this.mods.filter(m => m.L.w + m.R.w <= L + 12 && m.L.top < room && m.R.top < room);
    if (stone.length && (!whole.length || this.r() < 0.6)) return [this.sliced(p, this.pick(stone, q => Math.abs(q.w - L - 8)), 0, floor, legs, clear)];
    if (whole.length && (!mod.length || this.r() < 0.72)) return [this.sliced(p, this.pick(whole, q => Math.abs(q.w - L - 10) * 0.6 - (legs && q.feet ? 30 : 0)), 0, floor, legs, clear)];
    // a long walk: a whole span drawn longer at its least visible join, as often as the plain modular run
    const long = L < 360 ? [] : this.wholes.filter(q => q.seg && q.w > 250 && q.seg[1] - q.seg[0] >= 70 && (q.cost || 0) < 9 && q.w - (q.seg[1] - q.seg[0]) <= L - 30 && L <= q.w * 2.1 && fits(q));
    if (long.length && (!mod.length || this.r() < 0.62)) return [this.sliced(p, this.pick(long, q => Math.abs(q.w - L) * 0.12 + (q.cost || 0) * 3), L, floor, legs, clear)];
    if (mod.length) return this.modular(p, this.pick(mod, m => ((m.L.h - m.L.top) < drop - 4 || !floor ? 0 : 60)), floor, legs, clear);
    // nothing the length: a whole piece with its middle shortened (or repeated) at its least visible join
    const cut = this.wholes.filter(q => q.seg && q.w - (q.seg[1] - q.seg[0]) <= L + 10 && fits(q));
    if (cut.length) return [this.sliced(p, this.pick(cut, q => Math.abs(q.w - L) * 0.2 + (q.cost || 0) * 3), L, floor, legs, clear)];
    const m = this.mods.length ? this.pick(this.mods, o => Math.abs(o.L.w + o.R.w - L)) : null;
    return m ? this.modular(p, m, floor, legs, clear) : null;
  }
  /** One piece as drawn, or (L given) made L long by repeating or dropping part of its `seg`. */
  sliced(p, q, L, floor, legs, clear) {
    const W = L ? L + 8 : q.w, x0 = Math.round((p.x1 + p.x2 - W) / 2), drop = floor ? floor.y - p.y : 0, deep = q.h - q.top, runs = [];
    if (!L || W === q.w) runs.push([0, q.w, 0]);
    else {
      const [s, e] = q.seg, tail = q.w - e, end = W - tail; runs.push([0, Math.min(s, end), 0]);
      for (let x = s; x < end;) { const w = Math.min(e - s, end - x); runs.push([s, w, x]); x += w; }
      runs.push([e, tail, end]);
    }
    const ext = legs && floor && q.feet && drop > deep ? drop - deep + 3 : 0, bury = floor && floor.ground && deep > drop ? Math.max(0, deep - drop - 5) : 0;
    const [c, g] = mk(W, q.h + ext - bury); g.imageSmoothingEnabled = false;
    for (const [sx, w, dx] of runs) this.put(g, q, dx, 0, sx, w, 0, q.h - bury);
    if (ext) {
      p.kitFeet = [];
      for (const [sx, w, dx] of runs) for (const [fx, fw, fy = q.h] of q.feet) {
        if (fx < sx || fx + fw > sx + w + 2 || fw < STICK) continue;
        const X = dx + fx - sx; if (!clear(x0 + X + fw / 2)) continue;
        this.leg(g, q, X, fx, fw, ext + q.h - fy, 0, fy); p.kitFeet.push({ x: x0 + X + fw / 2, w: fw });
      }
    }
    return { r: this.at.addCanvas(c, 'map'), x: x0, y: p.y - q.top, w: W, h: q.h + ext - bury, x2: x0 + W, ledge: true, rise: q.top };
  }
  /** A pier or post carried on down to the floor: the stretch above its base (mirrored every other time, so it never steps), then the base. */
  leg(g, q, X, fx, fw, ext, oy = 0, fy = q.h) {
    const bm = this.bms.get(q.src); if (!bm) return;
    const base = Math.min(9, q.h >> 3), seg = Math.max(6, Math.min(34, (fy - q.top) >> 1)), y0 = fy - base - seg, yb = oy + fy - base;
    for (let y = 0, k = 0; y < ext; y += seg, k++) {
      const h = Math.min(seg, ext - y); g.save();
      if (k & 1) g.drawImage(bm, q.rect[0] + fx, q.rect[1] + y0, fw, h, X, yb + y, fw, h);
      else { g.translate(0, yb + y + h); g.scale(1, -1); g.drawImage(bm, q.rect[0] + fx, q.rect[1] + y0 + seg - h, fw, h, X, 0, fw, h); }
      g.restore();
    }
    this.put(g, q, X, yb + ext, fx, fw, fy - base, base);
  }
  /** A ledge of any length from the biome's modular set: end, middles in turn (the last one cut to fit), end. */
  modular(p, m, floor, legs, clear) {
    const W = p.x2 - p.x1 + 10, parts = [];
    if (W < m.L.w + m.R.w) { const hl = Math.floor(W / 2); parts.push([m.L, 0, hl, 0], [m.R, m.R.w - (W - hl), W - hl, hl]); }
    else {
      parts.push([m.L, 0, m.L.w, 0]); let x = m.L.w - LAP, i = Math.floor(this.r() * m.M.length); const end = W - m.R.w;          // (the parts lap: their ragged ends must not show the sky between)
      while (x < end) { const q = m.M[i++ % m.M.length], left = end + LAP - x; let w = Math.min(q.w, left); if (left - w > 0 && left - w < 24) w = left - 24; parts.push([q, 0, w, x]); x += w; if (x < end) x -= LAP; }
      parts.push([m.R, 0, m.R.w, end]);
    }
    const top = Math.max(...parts.map(q => q[0].top)), drop = floor ? floor.y - p.y : 0, legY = []; let last = -1e9, H = top + Math.max(...parts.map(q => q[0].h - q[0].top));
    if (legs && floor) for (const [q, sx, w, dx] of parts) for (const [fx, fw] of q.feet || []) {
      const ext = drop - (q.h - q.top) + 3, at = p.x1 - 5 + dx + fx - sx + fw / 2;
      if (ext < 4 || ext > 520 || fw < STICK || Math.abs(at - last) < STRIDE || fx < sx || fx + fw > sx + w + 1 || !clear(at)) continue;
      last = at;
      legY.push([q, dx + fx - sx, fx, fw, ext]); H = Math.max(H, top + drop + 4);
    }
    if (legY.length) p.kitFeet = legY.map(l => ({ x: p.x1 - 5 + l[1] + l[3] / 2, w: l[3] }));
    const max = 2000, out = [];
    for (let cx = 0; cx < W; cx += max) {
      const w = Math.min(max, W - cx), [c, g] = mk(w, H); g.imageSmoothingEnabled = false; g.translate(-cx, 0);
      for (const [q, sx, pw, dx] of parts) this.put(g, q, dx, top - q.top, sx, pw);
      for (const [q, X, fx, fw, ext] of legY) this.leg(g, q, X, fx, fw, ext, top - q.top);
      out.push({ r: this.at.addCanvas(c, 'map'), x: p.x1 - 5 + cx, y: p.y - top, w, h: H, x2: p.x1 - 5 + cx + w, ledge: true, rise: top });
    }
    return out;
  }
  /** The walked top of a solid block or stair tread: the upper `h` rows of a deck across canvas width W, walk line at y = wk. */
  deckTop(g, W, wk, h) {
    const ms = this.mods; this.deck ??= ms.length ? Math.floor(this.r() * ms.length) : 0;
    const m = ms[this.deck], q = m ? m.M[0] : this.wholes.find(o => o.seg); if (!q) return false;
    const s = m ? 2 : q.seg[0], sw = m ? q.w - 4 : q.seg[1] - s, up = Math.min(3, q.top);
    for (let x = 0; x < W; x += sw) this.put(g, q, x, wk - up, s, Math.min(sw, W - x), q.top - up, Math.min(h, q.h - q.top + up));
    return true;
  }
  /** A repeating strand (rope, vine, chain) as one region: a whole number of periods, at least 64 tall, hard pixels. */
  strand(q) {
    const n = Math.ceil(64 / q.period), [x, y, w, h] = q.rect, [c, g] = mk(w * 2, h * n * 2), bm = this.bms.get(q.src); if (!bm) return null;
    g.imageSmoothingEnabled = false; for (let i = 0; i < n; i++) g.drawImage(bm, x, y, w, h, 0, i * h * 2, w * 2, h * 2);
    return { r: this.at.addCanvas(c, 'map'), w, h: h * n };
  }
  any(list) { return list.length ? list[Math.floor(this.r() * list.length)] : null; }
  /** A column H tall: capital, shaft repeated or shortened at its seam, base; null when none of the kit's can be that tall. */
  column(H, maxW = 100) {
    const ok = this.pillars.filter(q => q.w <= maxW && q.h - (q.seg[1] - q.seg[0]) <= H && H <= q.h + (q.seg[1] - q.seg[0]) * 2.2 + 8); if (!ok.length) return null;
    const q = this.pick(ok, o => Math.abs(o.h - H) * 0.35), [s, e] = q.seg, [c, g] = mk(q.w, H), end = H - (q.h - e);
    this.put(g, q, 0, 0, 0, q.w, 0, s);
    for (let y = s; y < end;) { const h = Math.min(e - s, end - y); this.put(g, q, 0, y, 0, q.w, s, h); y += h; }
    this.put(g, q, 0, end, 0, q.w, e, q.h - e);
    return { r: this.at.addCanvas(c, 'map'), w: q.w, h: H };
  }
}
