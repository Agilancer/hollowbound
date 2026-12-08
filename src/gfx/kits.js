// Walkways built from the "style lock" art (src/data/kits.js, cut by tools/kits): a theme that names kits
// (`kits: ['marsh', ...]`) has its ledges, ladders, ropes, chains and columns drawn from those biomes' own pieces.
// Feet stand on a piece's `top`, its DECK: rails, posts, lamps and statues rise behind the figures and are never walked.
import { KITS } from '../data/kits.js';
import { rng } from '../world/layout.js';
import { PIERS, MOUNTS, POST, MAT, DECK, PMAT, POUR, POSTS, BODY, COL, THICK, LOW } from '../data/kitpiers.js';

const mk = (w, h) => { const c = new OffscreenCanvas(Math.max(1, Math.ceil(w)), Math.max(1, Math.ceil(h))); return [c, c.getContext('2d')]; };
export const kitsOf = (th) => (th.kits || []).map(id => KITS[id]).filter(Boolean);
let IDX = null;
/** Any walked piece of any kit by its id (the art the layouts place by name: data/kitwalk.js). */
export const pieceById = (id) => { if (!IDX) { IDX = new Map(); for (const k of Object.values(KITS)) for (const v of Object.values(k)) if (Array.isArray(v)) for (const q of v) { if (q && q.id) IDX.set(q.id, q); if (q && q.L) for (const o of [q.L, q.R, ...(q.M || [])]) IDX.set(o.id, o); } } return IDX.get(id); };
/** A kit's set dressing: `dress: ['marsh', 'velscour.hall']` on a theme adds it to the theme's own props. */
export const dressOf = (th) => (th.dress || []).flatMap(q => { const [k, set = 'biome'] = q.split('.');
  if (set === 'pillars') return (KITS[k]?.pillars || []).filter(p => p.h >= 260 && p.w < 150).map(p => ({ tag: 'set', weight: 1, layer: 'back', on: 'floor', h: p.h, anchor: [p.w / 2, p.h - 2], box: [0, 0, p.w, p.h], up: 2, light: null, src: p.src, rect: p.rect }));
  return KITS[k]?.props?.[set] || []; });

// What the cutter cannot know. GROWN: pieces drawn growing out of the ground (rubble, roots, a snow bank at their feet) go only
// where that base really meets the ground. SHELVED: ends that read as pipes and inserts with a cut edge stay in the library.
// FEET: the true piers of a piece whose end piers were drawn a step shorter than the rest: [x, w, the row they end on].
// (and the rock clods of the built kits: a clod of earth sits on the ground it grew from, never up on a pole)
const GROWN = new Set(['platform_12#13', 'platform_15#5', 'platform_16#6', 'platform_14#11', 'platform_14#16', 'new_05A#0', 'new_05C#10', 'new_03A#0', 'new_03A#1', 'new_03A#2', 'new_03A#4', 'new_03B#11', 'new_04A#0', 'new_04A#1', 'new_04A#2', 'new_04A#7', 'new_04A#11', 'new_04B#10', 'new_04B#21', 'new_04C#9',
  // (the marsh's walks drawn standing in the water, reeds round their feet; the river's with rubble heaped at theirs)
  'new_01A#0', 'new_01A#1', 'new_01A#6', 'new_01A#12', 'new_01A#13', 'new_01B#2', 'new_01C#13', 'platform_10#0', 'platform_10#4', 'platform_10#7', 'platform_10#17']);
const SHELVED = new Set(['new_09A#17', 'new_03B#18']);
const FEET = { 'traversal_01#6': [[0, 93], [188, 45], [341, 45], [481, 92]], 'traversal_04#4': [[23, 23, 193], [163, 28], [318, 29], [444, 25, 193]] };
// GROUNDED: pieces with machinery that only makes sense standing on the ground (the mill's waterwheel).
const GROUNDED = new Set(['platform_07#0']);
// BANKED: decks drawn with a lump of cliff at their ends: they span from bank to bank, never stand free.
const BANKED = new Set(['platform_16#0', 'platform_16#1', 'platform_16#5']);
// What a piece stands on is measured from its art (data/kitpiers.js, tools/kits/piers.py): every pier, leg and root, [x, w, yb, sh].
// All of them are carried down to whatever lies beneath, so an arcade never ends on a hanging arch and no trestle stands on one leg.
// Corbels and brackets are the seats of pillars (MOUNTS): a post of the kit's own stands under each, a stride apart at least.
const known = (q) => ({ ...q, feet: PIERS[q.id] || null, mounts: MOUNTS[q.id] || null });
void FEET;
// REACH: how far a drawn leg may be carried to meet what is under it. The art is never stretched (the owner's call, 2026-12-07:
// stretched piers, stacked spouts and reed bases tiled into posts read as trash): a piece stands where its own legs reach the
// floor, and a walk higher than any piece's legs floats as drawn, as platforms do in the genre.
export const REACH = 10;
// (a leg that reaches nothing has its foot broken off: on approval only, ?ends=1|2 to preview: 1 slight, 2 deeper)
const ENDS = +(new URLSearchParams(globalThis.location?.search || '').get('ends') || 0);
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
  constructor(at, kits, bms, seed, opts = {}) {
    this.at = at; this.bms = bms; this.r = rng(seed); this.used = new Map(); this.kits = kits; this.inside = !!opts.inside;
    const all = (k) => kits.flatMap(q => q[k] || []);
    this.wholes = [...all('spans'), ...all('plats')].map(known); this.stones = all('stones');
    this.mods = all('mods').filter(m => !SHELVED.has(m.L.id)).map(m => ({ ...m, L: known(m.L), R: known(m.R), M: m.M.filter(q => !SHELVED.has(q.id)).map(known) })).filter(m => m.M.length);
    this.stones = this.stones.map(known);
    // One builder a map: where the kits hold both timber and stone pieces (data/kitpiers.js MAT), the map keeps to one of them, so a
    // stone arcade never stands on a timber deck. The family with more pieces is the likelier; a map's seed decides.
    { const fam = (q) => MAT[q.id] || 's', nW = this.wholes.filter(q => fam(q) === 'w').length, nS = this.wholes.length - nW;
      if (nW >= 2 && nS >= 2) { const pick = this.r() < nW / (nW + nS) ? 'w' : 's'; this.family = pick; this.wholes = this.wholes.filter(q => fam(q) === pick);
        const ms = this.mods.filter(m => fam(m.L) === pick); if (ms.length || this.wholes.some(q => q.seg)) this.mods = ms; }
      else if (nW && nS) { const pick = nW > nS ? 'w' : 's'; this.family = pick; const ws = this.wholes.filter(q => fam(q) === pick); if (ws.length >= 2) { this.wholes = ws; const ms = this.mods.filter(m => fam(m.L) === pick); if (ms.length || ws.some(q => q.seg)) this.mods = ms; } } }
    // (a plank-topped stone arch belongs to neither family: it is left out where the family has enough without it)
    { const pure = this.wholes.filter(q => !LOW[q.id] || LOW[q.id][0] === (MAT[q.id] || 's')); if (pure.length >= 2 && pure.some(q => q.seg)) this.wholes = pure; }
    // one builder: of what is left, the pieces of one colour (those near the colour most of them share)
    { const col = (q) => COL[q.id] || [90, 90, 90], d = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]); let best = null, bn = -1;
      for (const q of this.wholes) { const n = this.wholes.filter(o => d(col(o), col(q)) < 52).length + (q.seg ? 0.5 : 0) + this.r() * 0.4; if (n > bn) { bn = n; best = q; } }
      if (best) { const keep = this.wholes.filter(o => d(col(o), col(best)) < 52); if (keep.length >= 2 && keep.some(q => q.seg)) { this.wholes = keep; const ms = this.mods.filter(m => d(col(m.L), col(best)) < 60); if (ms.length) this.mods = ms; } } }
    if (this.inside) this.stones = [];          // (a clod of earth and grass does not belong in a built room)
    // the kit's own post (its cleanest pier shaft): columns, stepping blocks and stair masses are cut from it
    // every pier shaft of the map's kits, with its material and colour (data/kitpiers.js POSTS)
    this.shafts = kits.flatMap(k => { const id = Object.keys(KITS).find(n => KITS[n] === k); return (POSTS[id] || []).filter(P => !GROWN.has(P.id)).map(P => ({ ...P, q: pieceById(P.id) })).filter(P => P.q); });          // (never from a grown piece's foot: reeds and rubble tiled read as chain mail)
    this.post0 = null; for (const k of kits) { const id = Object.keys(KITS).find(n => KITS[n] === k), P = id && POST[id], q = P && !GROWN.has(P.id) && pieceById(P.id); if (q) { this.post0 = { q, ...P }; break; } }
    if (!this.post0 && this.shafts.length) this.post0 = this.shafts[0];          // (the kit's post was a grown foot: its cleanest shaft, POSTS come best first)
    this.ladders = all('ladders'); this.pillars = all('pillars').filter(q => q.seg); this.ropes = [...all('vines'), ...all('ropes')]; this.chains = all('chains');
  }
  static async make(at, th, page, seed) {
    const kits = kitsOf(th); if (!kits.length) return null; const bms = new Map();
    for (const src of new Set(kits.flatMap(k => k.pages))) bms.set(src, await page(src));
    return new KitSet(at, kits, bms, seed, { inside: !!th.backwall });
  }
  /** A piece's own pier as a post (the stoutest clean shaft it has), or null. */
  refOf(q) { if (GROWN.has(q.id)) return null; let best = null; for (const [x, w, yb, sh, bh = 0] of q.feet || []) if (w >= 12 && w <= 60 && sh >= 12 && (!best || Math.min(sh, 48) - Math.abs(w - 28) > Math.min(best.sh, 48) - Math.abs(best.w - 28))) best = { q, x, w, y0: yb - bh - Math.min(sh, 64), yb: yb - bh, sh }; return best; }
  /** What a pillar under piece q is cut from, so that it MATCHES it in style and colour: q's own pier; else a pier shaft of the map's
   *  kits of the same material and nearly the same colour; else a block of q's own body; else the nearest shaft of its material. */
  refFor(q) {
    if (!q) return this.post0; if (this._rf?.has(q.id)) return this._rf.get(q.id); (this._rf ??= new Map());
    // (what it must match is what is UNDER the deck: LOW)
    const [mat, col] = LOW[q.id] || [MAT[q.id] || 's', COL[q.id] || [90, 90, 90]], d = (c) => Math.abs(c[0] - col[0]) + Math.abs(c[1] - col[1]) + Math.abs(c[2] - col[2]);
    const own = this.refOf(q), same = this.shafts.filter(P => P.m === mat).sort((a, b) => d(a.c) - d(b.c) - (a.w - b.w) * 0.6);
    let r = own && (PMAT[q.id] || mat) === mat ? { ...own, m: mat } : null;
    if (!r && BODY[q.id] && (MAT[q.id] || 's') === mat && (mat !== 'w' || BODY[q.id][4] === 'w')) { const [x, w, y0, y1] = BODY[q.id]; r = { q, x, w, y0, yb: y1, sh: y1 - y0, body: true, m: mat }; }          // (its own ashlar, its own timber)
    if (!r && same.length) r = { ...same[0], sh: same[0].yb - same[0].y0 };
    if (!r) r = own || this.post0;
    this._rf.set(q.id, r); return r;
  }
  /** The post of this map: the pier of the piece most of its walks are made of (so posts, blocks and stairs match what is built
   *  here, timber under timber, stone under stone), else the kit's own. Settled once the ledges are laid. */
  get postRef() {
    if (this._ref === undefined) { let best = null, n = 0; for (const [q, c] of this.used) { const r = q.id && q.top != null && this.refFor(q); if (r && c * 10 + q.w / 100 > n) { n = c * 10 + q.w / 100; best = r; } } this._ref = best || this.post0 || null; }
    return this._ref;
  }
  put(g, q, dx, dy, sx = 0, sw = q.w, sy = 0, sh = q.h) { const bm = this.bms.get(q.src); if (bm && sw > 0 && sh > 0) g.drawImage(bm, q.rect[0] + sx, q.rect[1] + sy, sw, sh, dx, dy, sw, sh); }
  /** The least used of what fits, so one map does not show the same bridge four times. */
  pick(list, badness) {
    let best = null, bc = 1e9;
    for (const q of list) { const c = badness(q) + (this.used.get(q) || 0) * 26 + this.r() * 22; if (c < bc) { bc = c; best = q; } }
    if (best) this.used.set(best, (this.used.get(best) || 0) + 1);
    return best;
  }

  /** The chunks of a ledge. env: { full: the surface right under the whole of it ({ y, ground }) or null, under(x): the surface under
   *  x (or null), portal(x): an exit stands there, room: how far over it the next thing is }. */
  ledge(p, env) {
    const L = p.x2 - p.x1, floor = env.full, room = env.room ?? 400, drop = floor ? floor.y - p.y : 0;
    const blocked = (q) => { let n = 0; const x0 = (p.x1 + p.x2 - q.w) / 2; for (const [fx, fw] of q.feet || []) if (env.portal(x0 + fx + fw / 2)) n++; return n; };
    const fits = (q) => {
      if (q.top > room - 24) return false;
      if (BANKED.has(q.id) && p.role !== 'bridge') return false;
      const deep = q.h - q.top;
      if (GROWN.has(q.id) || GROUNDED.has(q.id)) return !!floor && floor.ground && drop <= deep + 3 && drop > deep - 60;
      if (q.feet) {          // it stands: every pier must have something under it, no farther than a pier can sensibly be carried
        const x0 = (p.x1 + p.x2 - q.w) / 2;
        const st = PMAT[q.id] !== 'w';
        for (const [fx, fw, yb] of q.feet) { const s = env.under(Math.max(p.x1 - 20, Math.min(p.x2 + 20, x0 + fx + fw / 2)), st); if (!s) return false; const ext = s.y - p.y - (yb - q.top); if (ext > REACH || ext < (s.ground ? -70 : -16)) return false; }
        return true;
      }
      return true;
    };
    const bad = (q) => blocked(q) * 240;
    const whole = this.wholes.filter(q => q.w >= L - 8 && q.w <= L + 46 + L * 0.06 && fits(q));
    const stone = L < 170 && floor && floor.ground ? this.stones.filter(q => q.w >= L - 12 && q.w <= L + 44 && drop <= q.h - q.top + 4 && drop > q.h - q.top - 70) : [];          // (a rock stands near the ground it grew from: never a clod on a pole)
    const mod = this.mods.filter(m => m.L.w + m.R.w <= L + 12 && m.L.top < room && m.R.top < room);
    if (stone.length && (!whole.length || this.r() < 0.6)) return [this.sliced(p, this.pick(stone, q => Math.abs(q.w - L - 8) + bad(q)), 0, env)];
    if (whole.length && (!mod.length || this.r() < 0.72)) return [this.sliced(p, this.pick(whole, q => Math.abs(q.w - L - 10) * 0.6 - (q.feet ? 30 : 0) + bad(q)), 0, env)];
    // a long walk: a whole span drawn longer at its least visible join, as often as the plain modular run
    const long = L < 360 ? [] : this.wholes.filter(q => q.seg && q.w > 250 && q.seg[1] - q.seg[0] >= 70 && (q.cost || 0) < 9 && q.w - (q.seg[1] - q.seg[0]) <= L - 30 && L <= q.w * 2.1 && fits(q));
    if (long.length && (!mod.length || this.r() < 0.62 || room < 260)) return [this.sliced(p, this.pick(long, q => Math.abs(q.w - L) * 0.12 + (q.cost || 0) * 3 + bad(q)), L, env)];
    if (mod.length) return this.modular(p, this.pick(mod, m => ((m.L.h - m.L.top) < drop - 4 || !floor ? 0 : 60)), env);
    // nothing the length: a whole piece with its middle shortened (or repeated) at its least visible join
    const cut = this.wholes.filter(q => q.seg && q.w - (q.seg[1] - q.seg[0]) <= L + 10 && fits(q));
    if (cut.length) return [this.sliced(p, this.pick(cut, q => Math.abs(q.w - L) * 0.2 + (q.cost || 0) * 3 + bad(q)), L, env)];
    const m = this.mods.length ? this.pick(this.mods, o => Math.abs(o.L.w + o.R.w - L)) : null;
    if (m) return this.modular(p, m, env);
    const sl = this.slab(p); return sl ? [sl] : null;
  }
  /** Nothing of the kit comes in this length: a plain slab of the map's own stone or timber (courses of the pier its walks stand on,
   *  their deck on top), so the odd landing is still this builder's work. The scene's last pass stands it on posts of the same. */
  slab(p) {
    const q = [...this.used.keys()].filter(o => o.id && o.seg && o.top != null).sort((a, b) => this.used.get(b) - this.used.get(a))[0] || this.wholes.find(o => o.seg) || this.wholes[0], P = q && this.refFor(q);
    if (!P) return null;
    const W = p.x2 - p.x1 + 8, x0 = p.x1 - 4, wk = 4, H = Math.max(14, Math.min(30, (THICK[q.id] ?? 20) + 2)), [c, g] = mk(W, H + wk); g.imageSmoothingEnabled = false;
    if (!this.deckTop(g, W, wk, H, q)) return null;          // (the deck alone, as the walks beside it are drawn: no body of tiled pier under it)
    for (let i = 0; i < 3; i++) { g.globalCompositeOperation = 'source-atop'; g.fillStyle = `rgba(0,0,0,${0.5 - i * 0.14})`; g.fillRect(W - (i + 1) * 3, 0, 3, H + wk); } g.globalCompositeOperation = 'source-over';
    p.kitQ = 'slab'; p.kitDeck = (P.m || MAT[q.id] || 's') === 'w' ? 'w' : 's'; p.kitRef = P; p.kitDeep = H;
    return { r: this.at.addCanvas(c, 'map'), x: x0, y: p.y - wk, w: W, h: H + wk, x2: x0 + W, ledge: true, rise: wk };
  }
  /** Nothing of a piece shows below the surface it stands on or hangs over: column by column, what is under that line is cut away. */
  clip(g, W, H, x0, yLine, env) {
    for (let x = 0; x < W; x += 4) { const s = env.under(x0 + x + 2); if (!s) continue; const y = yLine(s); if (y < H) g.clearRect(x, Math.max(0, y), 4, H - y); }
  }
  /** One piece as drawn, or (L given) made L long by repeating or dropping part of its `seg`. Every pier it has is carried down to
   *  what lies under it. */
  sliced(p, q, L, env) {
    const W = L ? L + 8 : q.w, x0 = Math.round((p.x1 + p.x2 - W) / 2), runs = [];
    if (!L || W === q.w) runs.push([0, q.w, 0]);
    else {
      const [s, e] = q.seg, tail = q.w - e, end = W - tail; runs.push([0, Math.min(s, end), 0]);
      for (let x = s; x < end;) { const w = Math.min(e - s, end - x); runs.push([s, w, x]); x += w; }
      runs.push([e, tail, end]);
    }
    // What holds it. A pier of the piece's own plain kind is carried down as it is; under every other terminal (a statue pier, a tower
    // that ends in a pendant, a corbel, a bracket) a PILLAR stands, cut from the piece's own pier shaft, so it matches in style and colour.
    const PR = this.refFor(q), PW = this.widthOf(PR), legs = [], pil = [], held = [], loose = [], stone = PMAT[q.id] !== 'w'; let H = q.h;
    p.kitQ = q.id; p.kitDeck = DECK[q.id] || 's'; p.kitRef = PR; p.kitDeep = THICK[q.id] ?? q.h - q.top;
    const plain = (fw, sh) => sh >= 12 && !(stone && fw < 22) && (!PR || PR.q !== q || Math.abs(fw - PR.w) <= 8);          // (a thin stone pier is not carried on as a pencil: a stout pillar stands under it)
    for (const [sx, w, dx] of runs) for (const [fx, fw, yb, sh, bh = 0, bx = fx, bw = fw] of q.feet || []) {
      if (fx + fw / 2 < sx || fx + fw / 2 > sx + w) continue;
      const X = dx + fx - sx, wx = x0 + X + fw / 2, s = env.under(wx, stone), ext = s ? s.y - p.y - (yb - q.top) + 4 : 1e9;
      if (ext > REACH) { loose.push([X, fx, fw, yb, sh, bh, dx + bx - sx, bw]); continue; }          // (out of reach: the piece floats there as drawn)
      if (plain(fw, sh) && bx >= sx && bx + bw <= sx + w + 2) { legs.push([X, fx, fw, yb, sh, ext, [bh, bx, bw]]); held.push(wx); if (ext > 0) H = Math.max(H, yb + ext); }
      else held.push(wx);          // (a terminal that already meets the floor: it stands on it as drawn)
    }
    if (PW && REACH > 600) for (const [sx, w, dx] of runs) for (const [mx, myb, , front] of q.mounts || []) {          // (no pillars under corbels: they are drawn as corbels)
      if (mx < sx || mx > sx + w) continue; const X = dx + mx - sx, wx = x0 + X, s = env.under(wx, (MAT[q.id] || 's') === 's'); if (!s || env.portal(wx)) continue;
      const atEnd = X < 70 || X > W - 70;          // (the end of the piece: it is never left hanging)
      if (!front && held.some(t => Math.abs(t - wx) < (atEnd ? PW + 8 : STRIDE - 20))) continue;          // (corbels in a close row: a pillar every stride, not a cage)
      if (front && held.some(t => Math.abs(t - wx) < (atEnd ? PW : STRIDE - 20))) continue;          // (pendants in a close row: a pillar under every other one, as under corbels)
      const ext = s.y - p.y - (myb - q.top) + 4; if (ext < 10 || ext > 620) continue; held.push(wx); pil.push([X, myb, ext, front]); H = Math.max(H, myb + ext);
    }
    if (REACH > 600) for (const [sx, w, dx] of runs) for (const [wx, ww, wyb] of POUR[q.id] || []) { if (wx < sx || wx + ww > sx + w) continue; const s2 = env.under(x0 + dx + wx - sx + ww / 2); if (s2) { const ext = s2.y - p.y - (wyb - q.top) + 2; if (ext > 4 && ext < 620) H = Math.max(H, wyb + ext); } }
    const [c, g] = mk(W, H); g.imageSmoothingEnabled = false;
    for (const [X, myb, ext, front, wide] of pil) if (!front) { if (wide && wide > PW + 6) this.mass(g, Math.round(X - wide / 2), myb - 3, wide, ext + 3, 0, PR); else this.postInto(g, X, myb - 3, ext + 3, PR); }          // (behind the corbel that seats it)
    for (const [sx, w, dx] of runs) this.put(g, q, dx, 0, sx, w, 0, q.h);
    for (const [X, fx, fw, yb, sh, bh, BX, bw] of loose) this.broken(g, X, fw, BX, bw, yb, sh, bh, q.top + (THICK[q.id] ?? 0), !stone);
    for (const [X, fx, fw, yb, sh, ext, B] of legs) if (ext > 0) this.leg(g, q, X, fx, fw, ext, 0, yb, sh, B);
    // a spout's water runs on down to what is under it
    for (const [sx, w, dx] of runs) for (const [wx, ww, wyb, wsh] of POUR[q.id] || []) { if (wx < sx || wx + ww > sx + w) continue; const X = dx + wx - sx, s2 = env.under(x0 + X + ww / 2); if (!s2) continue; const ext = s2.y - p.y - (wyb - q.top) + 2;
      if (ext > 4 && ext < REACH) { if (wyb + ext > c.height) continue; this.leg(g, q, X, wx, ww, ext, 0, wyb, wsh, [0, wx, ww]); } }
    for (const [X, myb, ext, front] of pil) if (front) { g.clearRect(Math.round(X - PW / 2), myb, PW, H - myb); this.postInto(g, X, myb, ext, PR); }          // (over the pendant it replaces)
    this.clip(g, W, H, x0, (s) => s.y - p.y + q.top + (s.ground ? 6 : 2), env);
    if (held.length) p.kitFeet = held.map(x => ({ x, w: PW || 20 }));
    return { r: this.at.addCanvas(c, 'map'), x: x0, y: p.y - q.top, w: W, h: H, x2: x0 + W, ledge: true, rise: q.top };
  }
  /** A pier or leg that reaches nothing (the walk floats): its foot is taken off and its end broken, so it reads as the stump of
   *  something that went on down, never as a square end waiting for a floor. Stone ends ragged, course by course; timber splinters
   *  to a point. A few rows of the art's own pixels are cleared (one per world unit), the new edge shaded a step: nothing is drawn.
   *  X/fw the shaft, BX/bw its foot, yb the row the foot ends on, sh the shaft's clean height, bh the foot's, floor: the deck's
   *  underside (the cut never reaches it). */
  broken(g, X, fw, BX, bw, yb, sh, bh, floor, wood) {
    if (!ENDS) return;
    const keep = Math.max(floor + 3, yb - bh - sh + 4), cut0 = Math.min(yb - keep, bh + 2 + (wood ? 2 : 0)), deep = Math.max(0, Math.min(yb - keep - cut0, (wood ? 10 : 7) * (ENDS > 1 ? 1.8 : 1)));
    if (yb - keep < 2) return;
    let h = (X * 73856093 ^ yb * 19349663) >>> 0; const rnd = () => ((h = (h * 1103515245 + 12345) >>> 0) >>> 16) / 65536;
    const x0 = Math.min(X, BX), x1 = Math.max(X + fw, BX + bw);
    g.save();
    for (let x = x0; x < x1; x++) {
      const inShaft = x >= X && x < X + fw, t = fw > 1 ? (x - X) / (fw - 1) : 0.5;
      // timber: a splintered point (longest a little off centre); stone: broken courses, two units a step
      const c = !inShaft ? cut0 + deep + 2 : wood ? cut0 + Math.round(deep * Math.min(1, Math.abs(t - 0.42) * 2.2) + rnd() * 2) : cut0 + 2 * Math.round((deep * (0.25 + 0.75 * rnd())) / 2);
      const y = Math.min(yb, Math.max(keep, yb - c));
      g.clearRect(x, y, 1, yb - y + 2);
      if (inShaft) { g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(0,0,0,0.42)'; g.fillRect(x, y - 2, 1, 2); g.globalCompositeOperation = 'source-over'; }
    }
    g.restore();
  }
  /** A pier or post carried on down to the floor: the stretch above its base (mirrored every other time, so it never steps), then the base. */
  leg(g, q, X, fx, fw, ext, oy = 0, fy = q.h, sh = 0, B = null) {
    const bm = this.bms.get(q.src); if (!bm) return;
    const flare = B && B[0] > 0, bh = flare ? B[0] : 0;
    const base = flare ? 0 : sh ? Math.max(2, Math.min(9, sh >> 2)) : Math.min(9, q.h >> 3), seg = sh ? Math.max(4, Math.min(34, sh - base - 2)) : Math.max(6, Math.min(34, (fy - q.top) >> 1)), y0 = fy - bh - base - seg, yb = oy + fy - bh - base;
    // (a flared foot is lifted off and set down again at the bottom: the shaft runs through where it was)
    if (flare) g.clearRect(X + B[1] - fx, oy + fy - bh, B[2], bh + 2);
    const total = ext + bh;
    for (let y = 0, k = 0; y < total; y += seg, k++) {
      const h = Math.min(seg, total - y); g.save();
      if (k & 1) g.drawImage(bm, q.rect[0] + fx, q.rect[1] + y0, fw, h, X, yb + y, fw, h);
      else { g.translate(0, yb + y + h); g.scale(1, -1); g.drawImage(bm, q.rect[0] + fx, q.rect[1] + y0 + seg - h, fw, h, X, 0, fw, h); }
      g.restore();
    }
    if (flare) this.put(g, q, X + B[1] - fx, oy + fy - bh + ext, B[1], B[2], fy - bh, bh);
    else this.put(g, q, X, yb + ext, fx, fw, fy - base, base);
  }
  /** A ledge of any length from the biome's modular set: end, middles in turn (the last one cut to fit), end. Its piers go down to
   *  what is under them (no two nearer than a stride: a walk on sticks reads as a cage). */
  modular(p, m, env) {
    const W = p.x2 - p.x1 + 10, parts = [];
    if (W < m.L.w + m.R.w) { const hl = Math.floor(W / 2); parts.push([m.L, 0, hl, 0], [m.R, m.R.w - (W - hl), W - hl, hl]); }
    else {
      parts.push([m.L, 0, m.L.w, 0]); let x = m.L.w - LAP, i = Math.floor(this.r() * m.M.length); const end = W - m.R.w;          // (the parts lap: their ragged ends must not show the sky between)
      while (x < end) { const q = m.M[i++ % m.M.length], left = end + LAP - x; let w = Math.min(q.w, left); if (left - w > 0 && left - w < 24) w = left - 24; parts.push([q, 0, w, x]); x += w; if (x < end) x -= LAP; }
      parts.push([m.R, 0, m.R.w, end]);
    }
    const top = Math.max(...parts.map(q => q[0].top)), legY = [], loose = []; let last = -1e9, H = top + Math.max(...parts.map(q => q[0].h - q[0].top));
    p.kitQ = m.L.id; p.kitDeck = DECK[m.L.id] || 's'; p.kitDeep = THICK[m.L.id] ?? m.L.h - m.L.top;
    for (const [q, sx, w, dx] of parts) for (const [fx, fw, yb, sh, bh = 0, bx = fx, bw = fw] of q.feet || []) {
      const at = p.x1 - 5 + dx + fx - sx + fw / 2, s = env.under(at, PMAT[q.id] !== 'w'), ext = s ? s.y - p.y - (yb - q.top) + 4 : 1e9;
      if (ext > REACH && fx >= sx && fx + fw <= sx + w + 1) { loose.push([q, dx + fx - sx, fw, dx + bx - sx, bw, yb, sh, bh]); continue; }
      if (ext < 4 || ext > REACH || Math.abs(at - last) < STRIDE || fx < sx || fx + fw > sx + w + 1 || env.portal(at)) continue;
      last = at; legY.push([q, dx + fx - sx, fx, fw, ext, yb, sh, [bh, bx, bw]]); H = Math.max(H, top - q.top + yb + ext);
    }
    const PR = this.refFor(m.L); p.kitRef = PR; const pil = [], PW = PR ? PR.w : 0, taken = legY.map(l => p.x1 - 5 + l[1] + l[3] / 2);
    if (PW && REACH > 600) for (const [q, sx, w, dx] of parts) for (const [mx, myb] of q.mounts || []) {
      if (mx < sx || mx > sx + w) continue; const X = dx + mx - sx, wx = p.x1 - 5 + X, s = env.under(wx); if (!s || env.portal(wx) || taken.some(t => Math.abs(t - wx) < STRIDE)) continue;
      const ext = s.y - p.y - (myb - q.top) + 4; if (ext < 10 || ext > 620) continue; taken.push(wx); pil.push([X, top - q.top + myb, ext, wx]); H = Math.max(H, top - q.top + myb + ext);
    }
    if (legY.length || pil.length) p.kitFeet = [...legY.map(l => ({ x: p.x1 - 5 + l[1] + l[3] / 2, w: l[3] })), ...pil.map(m => ({ x: m[3], w: PW }))];
    const max = 2000, out = [];
    for (let cx = 0; cx < W; cx += max) {
      const w = Math.min(max, W - cx), [c, g] = mk(w, H); g.imageSmoothingEnabled = false; g.save(); g.translate(-cx, 0);
      for (const [X, yT, ext] of pil) this.postInto(g, X, yT - 3, ext + 3, PR);
      for (const [q, sx, pw, dx] of parts) this.put(g, q, dx, top - q.top, sx, pw);
      for (const [q, X, fw, BX, bw, yb, sh, bh] of loose) this.broken(g, X, fw, BX, bw, top - q.top + yb, sh, bh, top + (THICK[q.id] ?? 0), PMAT[q.id] === 'w');
      for (const [q, X, fx, fw, ext, yb, sh, B] of legY) this.leg(g, q, X, fx, fw, ext, top - q.top, yb, sh, B);
      g.restore(); this.clip(g, w, H, p.x1 - 5 + cx, (s) => s.y - p.y + top + (s.ground ? 6 : 2), env);
      out.push({ r: this.at.addCanvas(c, 'map'), x: p.x1 - 5 + cx, y: p.y - top, w, h: H, x2: p.x1 - 5 + cx + w, ledge: true, rise: top });
    }
    return out;
  }
  /** The walked top of a solid block or stair tread: the upper `h` rows of a deck across canvas width W, walk line at y = wk. */
  deckTop(g, W, wk, h, q0 = null) {
    // (the top of a block is the deck of what the map is built of: the piece its post comes from, else a modular middle)
    const ms = this.mods; this.deck ??= ms.length ? Math.floor(this.r() * ms.length) : 0;
    const main = q0 && q0.seg ? q0 : this.postRef && this.postRef.q.seg ? this.postRef.q : null, m = main ? null : ms[this.deck], q = main || (m ? m.M[0] : this.wholes.find(o => o.seg)); if (!q) return false;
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
    const ok = this.pillars.filter(q => q.w <= maxW && q.h - (q.seg[1] - q.seg[0]) <= H && H <= q.h + (q.seg[1] - q.seg[0]) * 2.2 + 8); if (!ok.length) return this.post(H);
    const q = this.pick(ok, o => Math.abs(o.h - H) * 0.35), [s, e] = q.seg, [c, g] = mk(q.w, H), end = H - (q.h - e);
    this.put(g, q, 0, 0, 0, q.w, 0, s);
    for (let y = s; y < end;) { const h = Math.min(e - s, end - y); this.put(g, q, 0, y, 0, q.w, s, h); y += h; }
    this.put(g, q, 0, end, 0, q.w, e, q.h - e);
    return { r: this.at.addCanvas(c, 'map'), w: q.w, h: H };
  }
  /** The kit's post drawn into g: centred on x, from row y down for H. */
  stoneRef(P) { return (P.m || MAT[P.q.id] || 's') === 's'; }
  /** A stone pier thinner than a hero's shoulders is doubled (two shafts back to back): heavy masonry does not stand on pencils. */
  stout(P) { return !!P && (P.m || MAT[P.q.id] || 's') === 's' && P.w < 28; }
  /** How wide a pillar cut from P stands: a stone one is never thinner than a hero's shoulders. */
  widthOf(P) { return !P ? 0 : this.stoneRef(P) ? Math.max(36, P.w) : P.w; }
  postInto(g, x, y, H, P = this.postRef) {
    if (H >= 40 && this.pillars.length) { const ok = this.pillars.filter(q => q.w <= 64 && q.h - (q.seg[1] - q.seg[0]) <= H); if (ok.length) { const q = ok.sort((a, b) => Math.abs(a.w - 40) - Math.abs(b.w - 40))[0], [s0, e0] = q.seg, end = H - (q.h - e0), X = Math.round(x - q.w / 2);
      this.put(g, q, X, y, 0, q.w, 0, s0); for (let yy = s0; yy < end;) { const hh = Math.min(e0 - s0, end - yy); this.put(g, q, X, y + yy, 0, q.w, s0, hh); yy += hh; } this.put(g, q, X, y + end, 0, q.w, e0, q.h - e0); return; } }          // (the castle kit's own columns: capital, shaft, base)
    if (!P || H < 4) return;
    if (this.widthOf(P) > P.w) { const W = this.widthOf(P); this.mass(g, Math.round(x - W / 2), y, W, H, 0, P); this.foot(g, Math.round(x - W / 2), y + H, W, P); return; } const sh = P.yb - P.y0, base = Math.max(2, Math.min(9, sh >> 2));
    this.leg(g, P.q, Math.round(x - P.w / 2), P.x, P.w, Math.max(1, H - base), y - (P.yb - base), P.yb, sh);
  }
  /** A plinth under a built-up pillar: a course a little wider than the shaft, lit on top, so it stands on something. */
  foot(g, X, yBot, W, P = this.postRef) { this.mass(g, X - 4, yBot - 10, W + 8, 10, 3, P); g.fillStyle = 'rgba(255,240,210,0.16)'; g.fillRect(X - 4, yBot - 10, W + 8, 2); g.fillStyle = 'rgba(0,0,0,0.34)'; g.fillRect(X, yBot - 12, W, 2); }
  /** A post H tall cut from the kit's own pier (data/kitpiers.js POST): its shaft repeated (mirrored every other time), its foot. */
  post(H, P = this.postRef) {
    if (!P || H < 6) return null;
    if (this.widthOf(P) > P.w) { const W = this.widthOf(P), [c, g] = mk(W + 8, H); g.imageSmoothingEnabled = false; this.mass(g, 4, 0, W, H, 0, P); this.foot(g, 4, H, W, P); return { r: this.at.addCanvas(c, 'map'), w: W + 8, h: H }; }
    const { q, x, w, y0, yb } = P, [c, g] = mk(w, H), sh = yb - y0;
    g.imageSmoothingEnabled = false; g.translate(0, -(yb - Math.max(2, Math.min(9, sh >> 2)))); this.leg(g, q, 0, x, w, H - Math.max(2, Math.min(9, sh >> 2)), 0, yb, sh);
    return { r: this.at.addCanvas(c, 'map'), w, h: H };
  }
  /** A solid mass of the kit's own stone or timber (a stepping block, the body of a stair): its pier shaft laid side by side, turned
   *  about every other time so the courses meet, and tiled from the world's x so neighbouring masses run on. False when it has no post. */
  mass(g, X, Y, W, H, ox = 0, P = this.postRef) {
    const bm = P && this.bms.get(P.q.src); if (!bm) return false;
    const { q, x, w, y0, yb } = P, sh = Math.max(8, Math.min(48, yb - y0 - 4)), sy = q.rect[1] + yb - 2 - sh, sx = q.rect[0] + x;
    g.save(); g.beginPath(); g.rect(X, Y, W, H); g.clip();
    const k0 = Math.floor(ox / w);
    for (let k = k0; (k - k0) * w - (ox - k0 * w) < W; k++) { const dx = X + (k - k0) * w - (ox - k0 * w);
      for (let y = 0; y < H; y += sh) { g.save(); const fx = k & 1; g.translate(dx + (fx ? w : 0), Y + y); g.scale(fx ? -1 : 1, 1); g.drawImage(bm, sx, sy, w, sh, 0, 0, w, sh); g.restore(); } }
    if (W > P.w * 2 + 4) for (let y = sh; y < H; y += sh) { g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(X, Y + y - 1, W, 2); g.fillStyle = 'rgba(255,240,210,0.07)'; g.fillRect(X, Y + y + 1, W, 1); }          // (a bed joint between the courses of a wide mass)          // (plain courses: turned left to right only, so the joints meet and nothing kaleidoscopes)
    g.restore(); return true;
  }
}
