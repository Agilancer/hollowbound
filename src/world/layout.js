// Map layouts. A map is footholds (one-way platforms and solid ground), ropes/ladders and anchor pads, in world
// units (the hero is ~100 tall; a jump clears ~124 up and ~110 across; walk 215/s).
// Maps in src/data/world.js are compact descriptors; build() composes one from named set pieces with a seeded
// generator, so the same map is always the same place.
//
// ─────────────────────────────── THE RULES THESE LAYOUTS FOLLOW ───────────────────────────────
// Taken from classic MapleStory hunting grounds and towns (measured from GMS v83 map data: footholds, ladderRopes,
// portals and spawns of ~36 maps via maplestory.io; movement numbers from meowdb.com/msclassic guides) and from
// Castlevania: Symphony of the Night (Dosh Manziari "Economy and thematic structure", GMTK Boss Keys, Igarashi's
// Game Developer interview, vgmuseum/castlevaniadungeon stage notes, J. Lewin's level analysis).
//
//  M1  Tiers are not jumpable. Lanes stack 1.6x-4.7x the jump height apart in Maple (240px lanes over a 77px jump);
//      here TIER = 190 over a 124 jump. You change tier by a rope, a ladder, a stair or a chain of deliberate hops.
//  M2  A deliberate hop is 0.7-0.85 of the jump: HOP = 95 (half a tier), so two hops make a tier. A gap you are meant
//      to jump is 60-90 wide; anything wider is not a jump, it is a drop or a rope.
//  M3  Ziggurat stacking: the ground lane runs the whole map; each lane above is 55-85% of the one under it and sits
//      over it, so a fall lands you one lane down, never in a hole. No bottomless pits anywhere (SotN: no fall deaths).
//  M4  Ropes hang ~80 units in from a lane's end (a second one mid-lane when it is long), stop short of the floor so
//      you hop to catch them; ladders reach the floor and lean on something (a wall, a cliff, a tower, a house).
//  M5  Exits stand on the ground lane 2-10% in from the map's ends on a clear pad; a hidden exit goes on the top tier
//      off the main route; a vertical map puts its way in and its way out at opposite ends of the climb.
//  M6  Lanes are sized for a pack: 600-1300 long. Spawns follow lane length (~4 per 1000 units) in packs of 2-4 of
//      a kind; nothing spawns on a stair tread, a stepping block, an exit pad or beside an NPC (safe spots).
//  M7  A field loops: out along the ground, up at the far end, back along the upper lanes (joined end to end by
//      90-unit hops), so you can circle the map without walking back over ground you just emptied.
//  M8  Towns are flat and safe: one street, NPCs on the street at doors, roofs as the upper route (roofline hops of
//      60 between houses), ladders leaning 45 in from a roof's end, exits in the open street, one tall landmark.
//  S1  Every map (room) has one landmark shape that names it: a gully under a bridge, a knoll with a crown, a ruin,
//      a mausoleum, a cliff, a chasm, a channel, a dais under a canopy, a grand staircase, a well, a stair tower.
//  S2  Corridors connect, shafts climb. A horizontal room is a floor with galleries; a vertical room alternates its
//      ledges left and right so that every level is crossed before the next way up (switchback), with a full rest
//      floor every few levels and an express ladder as a shortcut back down (loops).
//  S3  Stairs are walked, not jumped: solid flights (RISE 38 a step) join floors of a room; open flights stand in
//      front of the wall and lead to a gallery's end. A long stair ends in a payoff (dais, alcove, the exit).
//  S4  No dead-end ledge without a reason: a ledge that leads nowhere holds the elite, the hidden exit, a vantage
//      over the lane below (its role is 'perch' / 'alcove') — otherwise it is part of a route.
//  S5  Everything stands on something. A platform records its role and what holds it (plat.role / plat.support /
//      plat.attach): columns to the floor, brackets on the wall, chains only from a ledge that exists above it, a
//      span between two masses, a solid block; only earth and root clods (wilds, forest, march, caves) float.
//  S6  Boss floors stay clean: one flat court at least 1800 long, galleries only at its sides (floods need a ledge to
//      climb, pools are dropped at the edges, waves are jumped on the floor), symmetric like the Colosseum.
//  S7  Terrain pairs with its tenants: archers and casters on the galleries and perches, brutes and chargers on the
//      long floors, a pack in the pit under the bridge, flyers in the shafts.
//
// ─────────────────────────────── WHAT A PLATFORM CARRIES (for the scene dresser) ───────────────────────────────
//   ground   true for solid masses (earth/stone down to the bottom of the map; their sides are walls)
//   role     'ground' | 'stair' (a tread: solid when ground, an open flight otherwise) | 'lane' (plain hunting ledge)
//            | 'floor' (a storey of a tower/ruin) | 'gallery' | 'catwalk' | 'wallwalk' | 'balcony' | 'roof' (town
//            house: a facade is drawn under it) | 'slab' (mausoleum roof) | 'bridge' | 'outcrop' | 'landing' | 'step'
//            (a hop ledge) | 'block' (solid stepping block, small) | 'perch' | 'alcove' (dead ends with a reason)
//   support  'none' (floats) | 'columns' | 'arches' | 'brackets' | 'chains' | 'span' | 'solid' | 'building'
//   attach   'left' | 'right' (its end is built into a wall or cliff there) | 'back' (the wall behind) | undefined
//   piece    the set piece it belongs to ('gully', 'knoll', 'ruin', ...); tier (storey above its local floor);
//   small    stepping blocks and stair treads (no spawns, no props, not a raid ledge)
//   nl / nr  the foothold you step onto walking off its left / right end (same level or one stair step; of a step up
//            and a step down equally near, the one up: the first tread of an open flight leads on to the second), or null
// geo also carries: stairs [{ treads, dir, x1, x2, yTop, yBot }] (open flights), pads { left, right, top }, groundY
// (the main floor), lowY (the lowest floor), theme flags { inside, earthy }.
import { AREAS } from '../data/world.js';
import { THEMES } from '../data/themes.js';
import { KITWALK, WALK_STEP } from '../data/kitwalk.js';
import { KITS } from '../data/kits.js';
import { KIT_UP, selectKit, fitWalks } from './kitfit.js';
import { STAIR } from '../game/body.js';

export function rng(seed) {
  let s = (seed >>> 0) || 1;
  const r = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  r.int = (a, b) => a + Math.floor(r() * (b - a + 1));
  r.pick = (a) => a[Math.floor(r() * a.length)];
  r.chance = (p) => r() < p;
  return r;
}
export const hashStr = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };

export const TIER = 190;          // vertical gap between rope-linked tiers
export const HOP = 95;            // a deliberate hop up (half a tier)
export const RISE = 38;           // one stair step (walked, never jumped: see STAIR in body.js)
export const RUN = 58;            // one stair tread
const GAP = 90;                   // a deliberate hop across
const INSIDE = new Set(['catacombs', 'sewers', 'caves', 'hall', 'arena', 'barrow', 'cistern', 'ossuary', 'gatehouse', 'vault', 'mycelium', 'cinder', 'aqueduct', 'starless', 'velhall', 'velchapel', 'veldungeon']);
const EARTHY = new Set(['wilds', 'forest', 'march', 'caves', 'barrow']);
const clampN = (v, a, b) => Math.max(a, Math.min(b, v));
/** The biome kits a map's walkways come from: its own `kits`, else its area's, else its theme's (data/kits.js). */
export const kitsFor = (def) => { if (def.kits) return def.kits; const A = AREAS[def.area] || {}; if (A.kits) return A.kits; const T = THEMES[def.theme || A.theme] || {}, ks = T.kits || [];
  // one builder a map: where a theme names two kits each map takes one of them (the first where the theme's textures are that kit's own)
  return ks.length > 1 && !T.tex && !def.special ? [ks[hashStr((def.id || '') + ':kit') % ks.length]] : ks; };
// The uneven pieces of those kits (data/kitwalk.js): sagging bridges, stairs and ramps, lifts. A layout that uses one is built
// to the art's own measure (ART pieces below), so the feet follow the boards and nothing is stretched to fit.
function artLib(kits) {
  const L = { sag: [], stair: [], lift: [] };
  for (const [id, e] of Object.entries(KITWALK)) { if (!kits.includes(e.kit) || e.skip) continue;
    if (e.type === 'sag') L.sag.push({ id, ...e }); else if (e.type === 'stair' || e.type === 'ramp') { if (Math.abs(e.rise) >= 60 * KIT_UP && Math.abs(e.rise) <= 150 * KIT_UP) L.stair.push({ id, ...e }); }
    else if (e.type === 'lift' && e.hang) L.lift.push({ id, ...e }); }
  return L;
}

// ------------------------------------------------------------------ the builder
// Pieces work in elevations (e, up is positive, 0 = the map's first floor); finish() turns them into y.
class Builder {
  constructor(r, w, th) { this.r = r; this.w = w; this.P = []; this.R = []; this.S = []; this.mx = null; this.piece = ''; this.inside = th.inside; this.earthy = th.earthy; this.ladders = th.ladders; this.top = null; this.A = []; this.lib = artLib(th.kits || []); this.usedArt = new Map(); this.kit = !!th.sel; }
  X(x) { return this.mx == null ? x : this.mx - x; }
  span(a, b) { a = Math.round(this.X(a)); b = Math.round(this.X(b)); return a < b ? [a, b] : [b, a]; }
  /** What holds a ledge of this role up in this kind of place (rule S5). */
  sup(role) {
    if (role === 'bridge') return 'span'; if (role === 'block') return 'solid'; if (role === 'roof') return 'building';
    if (this.earthy) return 'none';
    if (role === 'balcony' || role === 'step' || role === 'landing' || role === 'alcove' || role === 'outcrop') return 'brackets';
    if (role === 'catwalk') return this.inside ? 'brackets' : 'columns';
    if (role === 'gallery' || role === 'wallwalk') return 'arches';
    return 'columns';
  }
  ground(a, b, e, o) { const [x1, x2] = this.span(a, b); if (x2 - x1 < 2) return null; const p = { x1, x2, y: -e, ground: true, tier: 0, role: 'ground', piece: this.piece, ...o }; this.P.push(p); return p; }
  ledge(a, b, e, tier, role = 'lane', o) { const [x1, x2] = this.span(a, b); const p = { x1, x2, y: -e, tier, role, support: this.sup(role), piece: this.piece, ...o }; if (o && o.attach && this.mx != null) p.attach = o.attach === 'left' ? 'right' : o.attach === 'right' ? 'left' : o.attach; this.P.push(p); return p; }
  /** One of the kit's uneven pieces of a kind, the least used so far (null when the map's kits have none). ok: a filter. */
  pickArt(kind, ok) { let best = null, bs = 1e9; for (const q of this.lib[kind]) { if (ok && !ok(q)) continue; const s = (this.usedArt.get(q.id) || 0) * 10 + this.r(); if (s < bs) { bs = s; best = q; } } if (best) this.usedArt.set(best.id, (this.usedArt.get(best.id) || 0) + 1); return best; }
  /** Stand a piece of kit art with its left edge at x and its top row at elevation eTop, and lay footholds along its deck
   *  from xa to xb (the whole piece by default): short level treads that follow the measured walk line, each a walked step
   *  from the next. Returns { lo, hi, treads } (lo / hi: the elevation of its left / right end). o.cut: its foot is sunk to there. */
  walkArt(q, x, eTop, o = {}) {
    let flip = !!o.flip, xa0 = o.xa, xb0 = o.xb; if (this.mx != null) { x = this.mx - x - q.w; flip = !flip; if (xa0 != null) [xa0, xb0] = [this.mx - o.xb, this.mx - o.xa]; }
    x = Math.round(x); const mx = this.mx; this.mx = null;
    const P = flip ? q.prof.slice().reverse() : q.prof, n = P.length - 1, X = (i) => x + Math.min(q.w, flip ? q.w - (n - i) * WALK_STEP : i * WALK_STEP), at = (i) => (flip && i === 0 ? x : X(i));
    const xa = xa0 ?? x, xb = xb0 ?? x + q.w, treads = [], segs = []; let a = 0;
    for (let i = 1; i <= n; i++) {
      if (i < n && Math.abs(P[i] - P[a]) <= 8) continue;
      const s = Math.max(xa, at(a)), t = Math.min(xb, i === n ? x + q.w : at(i)); let m = 0; for (let k = a; k < i; k++) m += P[k]; m = Math.round(m / (i - a));
      if (t - s >= 4) segs.push({ s, t, m });
      a = i;
    }
    // no tread narrower than a foot is long: a sliver joins the tread beside it that is nearer its height (a hop lands on a tread, not a ledge of one sample)
    for (let k = 0; segs.length > 1 && k < segs.length;) { const g = segs[k]; if (g.t - g.s >= 32) { k++; continue; }
      const A = segs[k - 1], B = segs[k + 1], into = !A ? B : !B ? A : Math.abs(A.m - g.m) <= Math.abs(B.m - g.m) ? A : B, wi = into.t - into.s, wg = g.t - g.s;
      into.m = Math.round((into.m * wi + g.m * wg) / (wi + wg)); into.s = Math.min(into.s, g.s); into.t = Math.max(into.t, g.t); segs.splice(k, 1); k = Math.max(0, k - 1); }
    for (const g of segs) treads.push(this.ledge(g.s, g.t, eTop - g.m, o.tier ?? 1, o.role || 'stair', { small: true, support: 'solid', art: true }));
    this.A.push({ id: q.id, x, eTop, flip, cut: o.cut, piece: this.piece }); this.mx = mx;
    return { treads, lo: treads.length ? -treads[0].y : eTop, hi: treads.length ? -treads[treads.length - 1].y : eTop };
  }
  /** A lift: a deck hanging by its own chains, centred on c at elevation e. */
  lift(q, c, e, tier) {
    const [dx, dw, dy] = q.deck, x = Math.round((this.mx != null ? this.mx - c : c) - dx - dw / 2), mx = this.mx; this.mx = null;
    const p = this.ledge(x + dx + 4, x + dx + dw - 4, e, tier, 'landing', { small: true, support: 'solid', art: true });
    this.A.push({ id: q.id, x, eTop: e + dy, hang: q.hang, piece: this.piece }); this.mx = mx; return p;
  }
  /** A solid stepping block standing on whatever is under it (a plinth, a stump, a crate of stone). */
  block(a, b, e, tier = 1) { return this.ledge(a, b, e, tier - 0.6, 'block', { small: true }); }
  /** A rope or ladder hanging from `top` at x; it runs down to the first surface under it (finish). side: the rope
   *  hangs just off the end of a solid mass (a ladder against a cliff) and you step off sideways at the top. */
  rope(x, top, o = {}) { if (!top) return; const q = { x: Math.round(this.X(x)), top, ladder: this.ladders /* one kind of climb a map: th.climb */, side: !!o.side }; this.R.push(q); return q; }
  /** Solid stairs in the ground from elevation e0 at x to e1, going right; returns the x where the far level begins. */
  gstairs(x, e0, e1, run = RUN) { const n = Math.max(1, Math.ceil(Math.abs(e1 - e0) / RISE - 0.01)), d = (e1 - e0) / n; for (let i = 1; i < n; i++) this.ground(x + (i - 1) * run, x + i * run, e0 + d * i, { role: 'stair' }); return x + (n - 1) * run; }
  /** An open flight of stairs standing on the floor at eF and leading to the end (at xTop) of a ledge at eT.
   *  dir +1: it rises to the right (its treads lie left of xTop). Returns the x of its foot. */
  ostairs(xTop, eF, eT, dir, tier = 1) {
    const n = Math.round((eT - eF) / RISE), treads = [];
    for (let i = 1; i < n; i++) { const xa = xTop - dir * (n - i) * RUN; treads.push(this.ledge(xa, xa + dir * RUN, eF + i * RISE, tier - 0.6, 'stair', { small: true, support: 'solid' })); }
    this.S.push({ treads, eF, eT }); return xTop - dir * (n - 1) * RUN;
  }
  /** How a ledge one tier up is reached on foot. On a kit map it is the kit's own stair art (the layout is cut to it: `w` is the
   *  room it takes on the floor, `rise` how high it climbs, so the ledge stands where the stair ends), else a ladder; where there
   *  is no kit, a plain flight of treads. maxW: the room there is. */
  stairPlan(maxW = 1e9, rise = TIER) {
    const q = this.kit ? this.pickArt('stair', s => s.w <= maxW && Math.abs(s.rise) + 5 >= rise - 62 && Math.abs(s.rise) + 5 <= rise + 60) : null;
    if (q) { const lowP = Math.max(q.prof[0], q.prof[q.prof.length - 1]), hiP = Math.min(q.prof[0], q.prof[q.prof.length - 1]); return { q, w: q.w, rise: lowP - hiP + 5 }; }
    return this.kit ? { ladder: true, w: 0, rise } : { w: (Math.round(rise / RISE) - 1) * RUN, rise };
  }
  /** Build the flight of a stairPlan: its head at xTop (the end of the ledge it leads to), its foot on the floor at eF.
   *  dir +1: it rises to the right. Returns { e (the elevation the ledge stands at), to(ledge) (call with the ledge once made) }. */
  flight(st, xTop, eF, dir, tier = 1) {
    if (st.q) { const q = st.q, up = q.rise > 0, lowP = Math.max(q.prof[0], q.prof[q.prof.length - 1]);
      const w = this.walkArt(q, dir > 0 ? xTop - q.w : xTop, eF + lowP + 5, { flip: dir > 0 ? !up : up, cut: eF, tier: tier - 0.6 }), t = w.treads, E = Math.max(w.lo, w.hi), hiT = -t[0].y > -t[t.length - 1].y ? t[0] : t[t.length - 1]; hiT.y = -E;
      // (the stair's foot lies on the floor: a tread a hand above it is the floor, not a foothold of its own; one is stepped up onto from the next)
      for (const p of t.filter(p => -p.y - eF < 12)) { this.P.splice(this.P.indexOf(p), 1); t.splice(t.indexOf(p), 1); }
      this.S.push({ treads: t.slice().sort((u, v) => v.y - u.y), eF, eT: E }); return { e: E, to() {} }; }
    if (st.ladder) return { e: eF + st.rise, to: (ledge) => { this.rope(xTop + dir * 84, ledge, { ladder: true }); } };
    this.ostairs(xTop, eF, eF + st.rise, dir, tier); return { e: eF + st.rise, to() {} };
  }
}

// ------------------------------------------------------------------ set pieces for maps that run sideways
// Each piece fills x1..x2 with ground (no holes), starts on elevation e and returns the elevation it ends on.
// `sym` pieces end where they began and may be mirrored, so routes zigzag from bay to bay.
const PIECES = {
  // The hunting ground: a ground lane, a long lane over it, a shorter one over that (M1, M3, M4, M6).
  lanes: { sym: 1, f(b, x1, x2, e, o) {
    b.ground(x1, x2, e); const a = x1 + GAP / 2, z = x2 - GAP / 2, role = o.role || 'lane';
    const segs = z - a > 1750 ? [[a, (a + z) / 2 - GAP / 2], [(a + z) / 2 + GAP / 2, z]] : [[a, z]];
    segs.forEach(([s, t]) => {
      const L1 = b.ledge(s, t, e + TIER, 1, role); b.rope(s + 90, L1); if (t - s > 1050) b.rope(s + (t - s) * 0.6, L1);
      let lo = s, hi = t, up = L1;
      for (let k = 2; k <= o.tiers && hi - lo > 560; k++) { const len = (hi - lo) * (0.56 + b.r() * 0.12), right = k % 2 === 0; if (right) lo = hi - len; else hi = lo + len;
        const L = b.ledge(lo, hi, e + k * TIER, k, k === o.tiers && k > 2 ? 'perch' : role); b.rope(right ? lo + 90 : hi - 90, L); up = L; }
      o.top(up);
    });
    return e; } },
  // Maple's Path of Time: lanes centred one over the other, ropes at alternate ends.
  zig: { sym: 1, f(b, x1, x2, e, o) {
    b.ground(x1, x2, e); let a = x1 + GAP / 2, z = x2 - GAP / 2, up = null;
    for (let k = 1; k <= Math.max(2, o.tiers) && z - a > 300; k++) { const L = b.ledge(a, z, e + k * TIER, k, k >= 3 && k === o.tiers ? 'perch' : 'lane'); b.rope(k % 2 ? a + 90 : z - 90, L); if (k === 1 && z - a > 1100) b.rope(a + (z - a) * 0.62, L);
      const cut = (z - a) * (k === 1 ? 0.17 : 0.2); a += cut; z -= cut; up = L; }
    o.top(up); return e; } },
  // A knoll: the ground rises in three walked terraces to a hilltop; a lane lies over each slope and a crown over
  // the top, each one hop from the last (no rope needed: the hill itself is the way up).
  knoll: { sym: 1, f(b, x1, x2, e, o) {
    // (a knoll needs room: its hilltop is at least a pack's length; in a short bay it is plain lanes, never a sliver with a post on it)
    if (x2 - x1 < 1080) return PIECES.lanes.f(b, x1, x2, e, o);
    const m = 130, run = x2 - x1 > 1400 ? 200 : x2 - x1 >= 1280 ? 150 : 100, xs = b.gstairs(x1 + m, e, e + HOP, run), xe = x2 - m - 2 * run;
    b.ground(x1, x1 + m, e); b.ground(xs, xe, e + HOP); b.gstairs(xe, e + HOP, e, run); b.ground(x2 - m, x2, e);
    const La = b.ledge(x1 + GAP / 2, xs - 12, e + TIER, 1, 'lane'), Lb = b.ledge(xe + 12, x2 - GAP / 2, e + TIER, 1, 'lane');
    b.rope(x1 + GAP / 2 + 90, La);
    const crown = b.ledge(xs + 34, xe - 34, e + TIER + HOP, 2, 'perch'); if (xe - xs > 900) b.rope((xs + xe) / 2, crown);
    o.top(crown); void Lb; return e; } },
  // A gully under a bridge: stairs down into a pit where a pack waits, a raised deck across it, a rope from the deck.
  gully: { sym: 1, f(b, x1, x2, e, o) {
    const lip = o.lip || 150, d = o.depth || 4 * RISE, xa = x1 + lip, xb = x2 - lip;
    b.ground(x1, xa, e); const xf = b.gstairs(xa, e, e - d), n = Math.ceil(d / RISE - 0.01), xg = xb - (n - 1) * RUN;
    b.ground(xf, xg, e - d, { sunk: d }); b.gstairs(xg, e - d, e); b.ground(xb, x2, e);
    const deck = b.ledge(xa, xb, e + 84, 1, 'bridge'); b.rope((xa + xb) / 2 + 60, deck); o.top(deck); return e; } },
  causeway: { sym: 1, f(b, x1, x2, e, o) { return PIECES.gully.f(b, x1, x2, e, { ...o, lip: 120, depth: 2 * RISE }); } },
  // A ruined tower: two or three stacked floors with ladders inside, lanes running up to it on both sides.
  ruin: { sym: 1, f(b, x1, x2, e, o) {
    b.ground(x1, x2, e); const c = (x1 + x2) / 2, W = x2 - x1;
    const F1 = b.ledge(c - 240, c + 240, e + TIER, 1, 'floor'), F2 = b.ledge(c - 240, c + 60, e + 2 * TIER, 2, 'floor');
    b.rope(c + 170, F1, { ladder: true }); b.rope(c - 170, F2, { ladder: true }); let up = F2;
    if (o.tiers >= 3) { up = b.ledge(c - 240, c - 30, e + 3 * TIER, 3, 'perch'); b.rope(c - 80, up, { ladder: true }); }
    if (W > 1150) { const A = b.ledge(x1 + GAP / 2, c - 240 - GAP, e + TIER, 1, 'lane'), Z = b.ledge(c + 240 + GAP, x2 - GAP / 2, e + TIER, 1, 'lane'); b.rope(x1 + GAP / 2 + 90, A); b.block(c + 245, c + 325, e + HOP); void Z; }
    else b.block(c + 250, c + 420, e + HOP);
    o.top(up); return e; } },
  // A mausoleum: a slab roof on columns with a stepped crown, stone steps at its side, lanes either side.
  mausoleum: { sym: 1, f(b, x1, x2, e, o) {
    b.ground(x1, x2, e); const c = (x1 + x2) / 2, W = x2 - x1;
    const roof = b.ledge(c - 300, c + 300, e + TIER, 1, 'slab'), crown = b.ledge(c - 140, c + 140, e + TIER + HOP, 2, 'perch');
    if (W > 1250) { const A = b.ledge(x1 + GAP / 2, c - 300 - GAP, e + TIER, 1, 'lane'), Z = b.ledge(c + 300 + GAP, x2 - GAP / 2, e + TIER, 1, 'lane'); b.rope(x1 + GAP / 2 + 90, A); b.block(c - 300 - GAP + 5, c - 305, e + HOP); void Z; }
    else b.block(c - 480, c - 310, e + HOP);
    b.rope(c + 220, roof); o.top(crown); return e; } },
  // A cliff: a ladder against its face, a lane level with its top one hop away, a lane over the plateau.
  cliffUp: { f(b, x1, x2, e, o) {
    const xc = Math.round(x1 + (x2 - x1) * 0.42), lo = b.ground(x1, xc, e), hi = b.ground(xc, x2, e + TIER);
    b.rope(xc - 16, hi, { ladder: true, side: true });
    const L = b.ledge(x1 + GAP / 2, xc - GAP, e + TIER, 1, o.role || 'lane'); b.rope(x1 + GAP / 2 + 90, L);
    const U = b.ledge(xc + 230, x2 - GAP / 2, e + 2 * TIER, 1, o.role || 'lane'); b.rope(xc + 320, U); o.top(U); void lo; return e + TIER; } },
  cliffDown: { f(b, x1, x2, e, o) { b.mx = x1 + x2; PIECES.cliffUp.f(b, x1, x2, e - TIER, o); b.mx = null; return e - TIER; } },
  // A grand stair in the ground: a walked flight a whole tier high joining two floors of the room.
  stairUp: { f(b, x1, x2, e, o) {
    const xa = Math.round((x1 + x2) / 2 - 140), xs = b.gstairs(xa, e, e + TIER, 70); b.ground(x1, xa, e); b.ground(xs, x2, e + TIER);
    if (xa - 70 - (x1 + GAP / 2) >= 260) { const L = b.ledge(x1 + GAP / 2, xa - 70, e + TIER, 1, o.role || 'gallery'); b.rope(x1 + GAP / 2 + 90, L); }
    if (x2 - GAP / 2 - (xs + 170) >= 260) { const U = b.ledge(xs + 170, x2 - GAP / 2, e + 2 * TIER, 1, o.role || 'gallery'); b.rope(xs + 260, U); o.top(U); }
    return e + TIER; } },
  stairDown: { f(b, x1, x2, e, o) { b.mx = x1 + x2; PIECES.stairUp.f(b, x1, x2, e - TIER, o); b.mx = null; return e - TIER; } },
  // A boss court: one clean floor, galleries at its sides only (S6).
  court: { sym: 1, w: 1.75, f(b, x1, x2, e, o) {
    b.ground(x1, x2, e); const wl = Math.min(620, (x2 - x1) * 0.24), a = x1 + GAP / 2, z = x2 - GAP / 2, role = b.inside ? 'gallery' : 'lane';
    const A = b.ledge(a, a + wl, e + TIER, 1, role), Z = b.ledge(z - wl, z, e + TIER, 1, role);
    b.rope(a + wl - 90, A, { ladder: true }); b.rope(z - wl + 90, Z, { ladder: true }); b.block(a + wl + 10, a + wl + 180, e + HOP); b.block(z - wl - 180, z - wl - 10, e + HOP);
    if (o.tiers >= 3) { const U = b.ledge(a, a + wl * 0.6, e + 2 * TIER, 2, 'perch'); b.rope(a + wl * 0.6 - 80, U); o.top(U); } else o.top(A);
    void Z; return e; } },
  // Castle battlements: a wall walk on its arcade, a tower at one end with ladders inside, a firing step.
  battlement: { sym: 1, f(b, x1, x2, e, o) {
    b.ground(x1, x2, e); const a = x1 + GAP / 2, z = x2 - GAP / 2, c = (a + z) / 2;
    const walk = b.ledge(a, z, e + TIER, 1, 'wallwalk'); b.rope(z - 110, walk, { ladder: true });
    const T1 = b.ledge(a, a + 340, e + 2 * TIER, 2, 'floor'); b.rope(a + 270, T1, { ladder: true }); let up = T1;
    if (o.tiers >= 3) { up = b.ledge(a, a + 340, e + 3 * TIER, 3, 'perch'); b.rope(a + 70, up, { ladder: true }); }
    if (z - a > 1000) b.ledge(c + 40, c + 280, e + TIER + HOP, 1.4, 'step');
    o.top(up); return e; } },
  // A gallery on arches with an open flight of stairs up to its end and a ladder at the other.
  gallery: { sym: 1, f(b, x1, x2, e, o) {
    b.ground(x1, x2, e); const W = x2 - x1, z = x2 - GAP / 2, s1 = b.stairPlan(W - 520), gx = x1 + GAP / 2 + s1.w + 16, c = Math.round((x1 + x2) / 2);
    const f1 = b.flight(s1, gx, e, 1, 1), G1 = b.ledge(gx, z, f1.e, 1, 'gallery'); f1.to(G1); b.rope(z - 130, G1, { ladder: true }); let up = G1;
    if (o.tiers >= 2 && W > 1000) { const x2a = Math.max(c + 40, gx + 60), s2 = b.stairPlan(x2a - gx - 40), f2 = b.flight(s2, x2a, f1.e, 1, 2), G2 = b.ledge(x2a, z, f2.e, 2, o.tiers > 2 ? 'gallery' : 'alcove'); f2.to(G2); up = G2;
      if (o.tiers >= 3 && z - c > 700) { up = b.ledge(c + 330, z, f2.e + TIER, 3, 'alcove'); b.rope(c + 420, up, { ladder: true }); } }
    o.top(up); return e; } },
  // A colonnade: two gallery halves over the floor with a landing in the gap between them (hop down, hop up).
  colonnade: { sym: 1, f(b, x1, x2, e, o) {
    b.ground(x1, x2, e); const a = x1 + GAP / 2, z = x2 - GAP / 2, c = Math.round((a + z) / 2), role = o.role || 'gallery';
    const A = b.ledge(a, c - 130, e + TIER, 1, role), Z = b.ledge(c + 130, z, e + TIER, 1, role); b.rope(a + 110, A, { ladder: true }); if (z - a > 1000) b.rope(z - 110, Z, { ladder: true });
    b.block(c - 110, c + 110, e + HOP); let up = A;
    if (o.tiers >= 2) { b.ledge(c - 110, c + 110, e + TIER + HOP, 1.4, 'landing'); up = b.ledge(c - 300, c + 300, e + 2 * TIER, 2, 'alcove'); }
    o.top(up); return e; } },
  // A dais: two walked steps up to a raised floor under a canopy, galleries either side.
  dais: { sym: 1, f(b, x1, x2, e, o) {
    const W = x2 - x1, xa = Math.round(x1 + W * 0.3), xe = Math.round(x2 - W * 0.3) - RUN, c = Math.round((x1 + x2) / 2), h = 2 * RISE;
    b.ground(x1, xa, e); const xs = b.gstairs(xa, e, e + h); b.ground(xs, xe, e + h); const xr = b.gstairs(xe, e + h, e); b.ground(xr, x2, e);
    const can = b.ledge(c - 210, c + 210, e + h + TIER, 1, 'perch'); b.rope(c + 150, can);
    const A = b.ledge(x1 + GAP / 2, xa - 70, e + TIER, 1, 'gallery'), Z = b.ledge(xr + 70, x2 - GAP / 2, e + TIER, 1, 'gallery'); b.rope(x1 + GAP / 2 + 90, A, { ladder: true }); b.rope(x2 - GAP / 2 - 90, Z, { ladder: true });
    o.top(can); return e; } },
  // A shaft of alternating ledges up to an alcove (the reward at the top of a climb), galleries running to it.
  shaft: { sym: 1, f(b, x1, x2, e, o) {
    b.ground(x1, x2, e); const c = Math.round((x1 + x2) / 2), a = x1 + GAP / 2, z = x2 - GAP / 2;
    if (c - 350 - a >= 260) { const A = b.ledge(a, c - 350, e + TIER, 1, 'gallery'); b.rope(a + 90, A, { ladder: true }); }          // (a gallery, or nothing: never a stub)
    b.block(c - 260, c - 90, e + HOP); b.ledge(c - 40, c + 200, e + TIER, 1, 'landing'); b.ledge(c - 270, c - 20, e + TIER + HOP, 1.4, 'step');
    const alc = b.ledge(c - 40, Math.min(c + 440, z), e + 2 * TIER, 2, 'alcove');
    if (z - (c + 290) > 260) { const Z = b.ledge(c + 290, z, e + TIER, 1, 'gallery'); b.rope(z - 90, Z, { ladder: true }); }
    o.top(alc); return e; } },
  // A chasm: a pit a tier and a half deep under a rope bridge, ladders down both walls, a rope from the bridge.
  chasm: { sym: 1, f(b, x1, x2, e, o) {
    const lip = Math.max(200, Math.round((x2 - x1 - 900) / 2)), xa = x1 + lip, xb = x2 - lip, d = TIER + HOP;
    const L = b.ground(x1, xa, e); b.ground(xa, xb, e - d, { pit: true }); const R = b.ground(xb, x2, e);
    const br = b.ledge(xa, xb, e, 0.4, 'bridge'); b.rope(xa + 16, L, { ladder: true, side: true }); b.rope(xb - 16, R, { ladder: true, side: true }); b.rope((xa + xb) / 2, br);
    if (lip > 330) { const A = b.ledge(x1 + GAP / 2, xa - 60, e + TIER, 1, 'outcrop'); b.rope(x1 + GAP / 2 + 90, A); const Z = b.ledge(xb + 60, x2 - GAP / 2, e + TIER, 1, 'outcrop'); b.rope(x2 - GAP / 2 - 90, Z); o.top(A); }
    return e; } },
  // A channel: the floor steps down into a trough, a catwalk runs over it from ladder to ladder.
  channel: { sym: 1, f(b, x1, x2, e, o) {
    const lip = 190, xa = x1 + lip, xb = x2 - lip, d = 2 * RISE;
    b.ground(x1, xa, e); const xf = b.gstairs(xa, e, e - d); b.ground(xf, xb - RUN, e - d); b.gstairs(xb - RUN, e - d, e); b.ground(xb, x2, e);
    const a = x1 + GAP / 2, z = x2 - GAP / 2, cat = b.ledge(a, z, e + TIER, 1, 'catwalk'); b.rope(a + 90, cat, { ladder: true }); if (z - a > 1000) b.rope(z - 90, cat, { ladder: true }); let up = cat;
    if (o.tiers >= 2) { const c = (a + z) / 2, hw = (z - a) * 0.24; up = b.ledge(c - hw, c + hw, e + 2 * TIER, 2, 'catwalk'); b.rope(c + hw - 90, up, { ladder: true }); }
    o.top(up); return e; } },
  // A great hall: galleries stacked over the floor, each reached by an open flight from the one below.
  hallStack: { sym: 1, f(b, x1, x2, e, o) {
    b.ground(x1, x2, e); const W = x2 - x1, z = x2 - GAP / 2, s1 = b.stairPlan(W - 520), gx = x1 + GAP / 2 + s1.w + 16;
    const f1 = b.flight(s1, gx, e, 1, 1), G1 = b.ledge(gx, z, f1.e, 1, 'gallery'); f1.to(G1); b.rope(z - 110, G1, { ladder: true }); let up = G1;
    if (o.tiers >= 2) { const z2 = z - Math.round(W * 0.12), s2 = b.stairPlan(z2 - gx - 420), a2 = gx + Math.max(300, Math.round(W * 0.2), s2.w + 30), f2 = b.flight(s2, a2, f1.e, 1, 2), G2 = b.ledge(a2, z2, f2.e, 2, 'gallery'); f2.to(G2); b.rope(z2 - 90, G2, { ladder: true }); up = G2;
      if (o.tiers >= 3) { const a3 = a2 + 150, s3 = b.stairPlan(z2 - 70 - a3 - 260), z3 = z2 - (s3.q ? s3.w : 4 * RUN) - 70;
        if (z3 - a3 >= 260) { const f3 = b.flight(s3, z3, f2.e, -1, 3), G3 = b.ledge(a3, z3, f3.e, 3, o.tiers > 3 ? 'gallery' : 'alcove'); f3.to(G3); up = G3;
          if (o.tiers >= 4 && z3 - a3 > 520) { up = b.ledge(a3 + 60, a3 + 60 + (z3 - a3) * 0.5, f3.e + TIER, 4, 'alcove'); b.rope(a3 + 150, up, { ladder: true }); } } } }
    o.top(up); return e; } },
  flat: { sym: 1, f(b, x1, x2, e) { b.ground(x1, x2, e); return e; } },
  // ART. A ravine under a sagging rope bridge (two, with a rock stack between, where there is room): the bridge is the
  // biome's own, the ravine is cut to its length, the boards dip under the feet. Ladders down both walls, lanes over the lips.
  ravine: { sym: 1, f(b, x1, x2, e, o) {
    const W = x2 - x1, two = W > 1450, A = b.pickArt('sag', q => q.w <= W - 520), B = two ? b.pickArt('sag', q => q !== A && q.w <= W - 520) || A : null;
    if (!A) return PIECES.chasm.f(b, x1, x2, e, o);
    const d = TIER + HOP, stack = two ? 150 : 0, pit = (q) => q.w - 2 * q.post, tot = pit(A) + (two ? pit(B) + stack : 0), xa = Math.round((x1 + x2 - tot) / 2), xb = xa + tot;
    const L = b.ground(x1, xa, e); let x = xa;
    for (const q of two ? [A, B] : [A]) {
      const z = x + pit(q); b.ground(x, z, e - d, { pit: true }); const t = b.walkArt(q, x - q.post, e + q.top, { xa: x, xb: z, role: 'bridge', tier: 0.4 });
      if (q === A && two) { b.ground(z, z + stack, e); x = z + stack; } else x = z; void t;
    }
    const R = b.ground(xb, x2, e); b.rope(xa + 16, L, { ladder: true, side: true }); b.rope(xb - 16, R, { ladder: true, side: true });
    if (xa - x1 > 420) { const U = b.ledge(x1 + GAP / 2, xa - 70, e + TIER, 1, 'outcrop'); b.rope(x1 + GAP / 2 + 90, U); o.top(U); }
    if (x2 - xb > 420) { const V = b.ledge(xb + 70, x2 - GAP / 2, e + TIER, 1, 'outcrop'); b.rope(x2 - GAP / 2 - 90, V); o.top(V); }
    return e; } },
  // ART. An overpass: the biome's own stairs (or ramp) climb from each lip to a deck over a sunken lane where a pack waits.
  // The deck is as high as the stair art rises, so the flight is walked tread by tread exactly as it is drawn.
  overpass: { sym: 1, w: 1.3, f(b, x1, x2, e, o) {
    const W = x2 - x1, q = b.pickArt('stair', s => s.w * 2 + 520 <= W);
    if (!q) return PIECES.gully.f(b, x1, x2, e, o);
    const up = q.rise > 0, lowP = Math.max(q.prof[0], q.prof[q.prof.length - 1]), eTop = e + lowP + 5, d = 2 * RISE;
    const lip = q.w + 110, xa = x1 + lip, xb = x2 - lip;
    b.ground(x1, xa, e); const xf = b.gstairs(xa, e, e - d), xg = xb - RUN; b.ground(xf, xg, e - d, { sunk: d }); b.gstairs(xg, e - d, e); b.ground(xb, x2, e);
    const s1 = b.walkArt(q, xa - q.w - 6, eTop, { flip: !up, cut: e }), E = Math.max(s1.lo, s1.hi);
    const deck = b.ledge(xa - 6, xb + 6, E, 1, 'catwalk');
    const s2 = b.walkArt(q, xb + 6, eTop, { flip: up, cut: e });
    for (const s of [s1, s2]) { const t = s.treads, hiT = -t[0].y > -t[t.length - 1].y ? t[0] : t[t.length - 1]; hiT.y = -E; b.S.push({ treads: t.slice().sort((u, v) => v.y - u.y), eF: e, eT: E }); }
    b.rope(Math.round((xa + xb) / 2) + 40, deck); if (xb - xa > 900) { const U = b.ledge((xa + xb) / 2 - 240, (xa + xb) / 2 + 240, E + TIER, 2, 'perch'); b.rope((xa + xb) / 2 - 150, U); o.top(U); } else o.top(deck);
    return e; } },
};
PIECES.murder = { sym: 1, f: (b, x1, x2, e, o) => PIECES.colonnade.f(b, x1, x2, e, { ...o, role: 'balcony' }) };
PIECES.shelf = { sym: 1, f: (b, x1, x2, e, o) => PIECES.lanes.f(b, x1, x2, e, { ...o, role: 'outcrop' }) };

// Layout recipes by map id (world.js may give `plan` itself). Anything not listed gets a recipe from its shape.
const PLANS = {
  wilds_1: ['lanes', 'knoll', 'overpass', 'lanes'], wilds_2: ['knoll', 'lanes', 'overpass', 'lanes', 'knoll'], wilds_3: ['lanes', 'ruin', 'ravine', 'knoll', 'lanes'],
  wilds_4: ['lanes', 'ravine', 'court', 'overpass'], wilds_5: ['zig', 'knoll', 'zig'],
  forest_1: ['lanes', 'knoll', 'lanes', 'ravine'], forest_2: ['knoll', 'lanes', 'ruin', 'overpass', 'lanes'], forest_3: ['lanes', 'knoll', 'cliffUp', 'lanes', 'cliffDown'],
  forest_5: ['ravine', 'lanes', 'court', 'knoll'], forest_6: ['zig', 'ruin', 'zig'],
  grave_1: ['lanes', 'mausoleum', 'knoll', 'lanes'], grave_2: ['knoll', 'lanes', 'overpass', 'mausoleum', 'lanes'], grave_3: ['mausoleum', 'lanes', 'overpass', 'ruin', 'lanes'],
  grave_5: ['mausoleum', 'court', 'mausoleum', 'lanes'],
  march_1: ['causeway', 'lanes', 'causeway', 'knoll'], march_2: ['lanes', 'overpass', 'knoll', 'causeway', 'lanes'], march_3: ['knoll', 'court', 'causeway', 'ruin', 'lanes'],
  march_5: ['lanes', 'causeway', 'ruin', 'lanes', 'cliffUp'],
  castle_1: ['lanes', 'knoll', 'ruin', 'lanes', 'battlement'], castle_2: ['battlement', 'lanes', 'overpass', 'battlement', 'ruin'],
  castle_4: ['gallery', 'dais', 'colonnade', 'gallery'], castle_5: ['hallStack', 'court', 'hallStack'], castle_6: ['gallery', 'dais', 'stairUp', 'gallery'],
  sewers_1: ['gallery', 'channel', 'colonnade', 'channel'], sewers_2: ['channel', 'gallery', 'channel', 'shaft', 'channel'], sewers_h: ['hallStack', 'shaft'],
  sewers_3: ['hallStack', 'channel', 'hallStack'], sewers_4: ['channel', 'court', 'channel', 'gallery'],
  cata_2: ['gallery', 'colonnade', 'shaft', 'dais', 'gallery'], cata_3: ['dais', 'gallery', 'colonnade', 'stairDown', 'gallery'], cata_4: ['hallStack', 'court', 'hallStack'],
  cata_5: ['colonnade', 'dais', 'shaft'],
  caves_1: ['shelf', 'chasm', 'shelf', 'cliffUp'], caves_2: ['shelf', 'chasm', 'cliffDown', 'shelf', 'chasm'], caves_4: ['shelf', 'court', 'chasm', 'shelf'], caves_5: ['zig', 'chasm', 'zig'],
  brw_1: ['gallery', 'shaft', 'dais'], brw_2: ['hallStack', 'dais', 'hallStack'], brw_3: ['colonnade', 'chasm', 'gallery'],
  cis_1: ['stairDown', 'channel', 'stairDown'], cis_2: ['channel', 'gallery', 'channel'],
  oss_1: ['colonnade', 'dais', 'colonnade'], oss_2: ['hallStack', 'shaft', 'hallStack'], oss_3: ['gallery', 'dais', 'shaft', 'gallery'],
  gate_1: ['murder', 'dais', 'murder'], gate_2: ['battlement', 'dais', 'battlement'],
  vault_1: ['colonnade', 'dais', 'colonnade', 'dais', 'colonnade'], vault_2: ['hallStack', 'dais', 'shaft', 'dais', 'hallStack'],
  breach: ['zig', 'court', 'zig'],
};
const TOWERS = { wilds_mill: 'floors', forest_4: 'chimney', grave_4: 'floors', sewers_5: 'well', cata_1: 'stairs', caves_3: 'chimney', march_4: 'lean', castle_3: 'wall', cis_3: 'well', gate_3: 'stairs' };
function defaultPlan(shape, th, r, boss) {
  const mid = boss ? 'court' : null;
  if (shape === 'tiers') return th.inside || !th.earthy ? ['hallStack', mid || 'dais', 'hallStack'] : ['zig', mid || 'knoll', 'zig'];
  if (th.inside) return th.earthy ? ['shelf', mid || 'chasm', 'shelf', 'cliffUp'] : r.chance(0.5) ? ['gallery', mid || 'dais', 'colonnade', 'shaft', 'gallery'] : ['colonnade', 'gallery', mid || 'dais', 'shaft', 'colonnade'];
  const dip = r.chance(0.5) ? 'overpass' : 'ravine';          // (each falls back to a plain gully or chasm where the map's kits have no such art)
  if (th.earthy) return r.chance(0.5) ? ['lanes', 'knoll', mid || dip, 'lanes', 'ruin'] : ['knoll', 'lanes', mid || 'ruin', dip, 'lanes'];
  return r.chance(0.5) ? ['battlement', 'lanes', mid || dip, 'ruin', 'lanes'] : ['lanes', 'ruin', mid || 'battlement', 'lanes', dip];
}

function sideways(b, desc, plan) {
  const w = b.w, GATE = 440, tiers = desc.tiers ?? 2, wt = (n) => (PIECES[n] && PIECES[n].w) || 1;
  let names = plan.filter(n => PIECES[n]); if (!names.length) names = ['lanes'];
  const avail = w - 2 * GATE, tot = () => names.reduce((s, n) => s + wt(n), 0);
  while (names.length > 1 && avail / tot() < 860) names.splice(names.findIndex((n, i) => n === 'lanes' || i === names.length - 1), 1);
  while (avail / tot() > 1500) names.splice(1 + Math.floor(b.r() * (names.length - 1)), 0, 'lanes');
  const unit = avail / tot(), bounds = []; let x = GATE, e = 0, hi = null;
  b.piece = 'gate'; b.ground(0, GATE, 0);
  names.forEach((n, i) => {
    const W = i === names.length - 1 ? w - GATE - x : Math.round(unit * wt(n) / 2) * 2, pc = PIECES[n]; b.piece = n;
    if (pc.sym && ((i + (desc.flip || 0)) & 1)) b.mx = x + x + W;
    const top = (p) => { if (p && (!hi || -p.y > -hi.y + 1 || (Math.abs(p.y - hi.y) < 2 && Math.abs((p.x1 + p.x2) / 2 - w / 2) < Math.abs((hi.x1 + hi.x2) / 2 - w / 2)))) hi = p; };
    const e0 = e; e = pc.f(b, x, x + W, e, { tiers, top }) ?? e; b.mx = null; x += W; bounds.push({ x, e, e0 });
  });
  b.piece = 'gate'; b.ground(x, w, e);
  // where two upper lanes meet across a bay's edge with a hop between them, a pillar in the gap makes the hop route
  // up from the ground as well (M2); where only one lane ends there, the pillar stands beside its end
  b.piece = 'pillar';
  for (const bd of bounds.slice(0, -1)) {
    const near = b.P.filter(p => !p.ground && !p.small && Math.abs(-p.y - (bd.e + TIER)) < 2 && (Math.abs(p.x1 - bd.x) < 50 || Math.abs(p.x2 - bd.x) < 50));
    if (!near.length || b.R.some(q => Math.abs(q.x - bd.x) < 70) || b.P.some(p => p.small && p.x1 < bd.x + 60 && p.x2 > bd.x - 60)) continue;
    if (b.P.some(p => p.ground && Math.abs(-p.y - bd.e) > 1 && p.x1 < bd.x + 42 && p.x2 > bd.x - 42)) continue;
    b.block(bd.x - 40, bd.x + 40, bd.e + HOP);
  }
  b.top = hi;
}

// ------------------------------------------------------------------ vertical maps
function tower(b, desc, style) {
  const w = b.w, T = desc.tiers ?? 6, M = 90, c = Math.round(w / 2); b.ground(0, w, 0); b.piece = style; let top = null;
  if (style === 'stairs' || style === 'switchback') {
    // floors alternate off the left and right walls; the way up is at the far end of each (S2), as stairs or ladders
    let eK = 0;
    for (let k = 1; k <= T; k++) { const left = k % 2 === 1, a = left ? M : Math.round(w * 0.38), z = left ? Math.round(w * 0.62) : w - M;
      // (stairs: each flight stands on the floor below, in the open third of the shaft beyond this floor's end; each floor where its flight ends)
      const st = style === 'stairs' ? b.stairPlan(Math.round(w * 0.38) - M - 30) : null, fl = st ? b.flight(st, left ? z : a, eK, left ? -1 : 1, k) : null; eK = fl ? fl.e : k * TIER;
      const p = b.ledge(a, z, eK, k, 'floor', { attach: left ? 'left' : 'right' });
      if (fl) fl.to(p); else b.rope(left ? z - 70 : a + 70, p, { ladder: true });
      if (k >= 2) b.rope(left ? M + 120 : w - M - 120, p, { ladder: true });          // the express ladder at the wall (two floors down)
      top = p; }
  } else if (style === 'chimney') {
    // shelves alternate off the walls; a ladder of small steps runs up the middle between them (hops), ropes at the walls
    for (let k = 1; k <= T; k++) { const left = k % 2 === 1, p = b.ledge(left ? M : c + 40, left ? c - 40 : w - M, k * TIER, k, 'outcrop', { attach: left ? 'left' : 'right' });
      if (k === 1) b.block(c - 60, c + 60, HOP); else b.ledge(c - 60, c + 60, (k - 1) * TIER + HOP, k - 0.6, 'step', { small: true });
      b.rope(left ? M + 130 : w - M - 130, p); if (k >= 3) b.rope(left ? M + 420 : w - M - 420, p);
      top = p; }
  } else if (style === 'well') {
    // balconies ring the walls, a platform hangs in the middle at every half level: a spiral of hops, ladders at the walls
    const lf = b.inside ? b.pickArt('lift', q => q.deck[1] >= 110) : null, lf2 = lf && (b.pickArt('lift', q => q.deck[1] >= 110) || lf), hw = lf ? Math.round(Math.min(lf.deck[1], lf2.deck[1]) / 2) + 62 : 230;
    for (let k = 1; k <= T; k++) { const left = k % 2 === 1, p = b.ledge(left ? M : c + hw, left ? c - hw : w - M, k * TIER, k, 'balcony', { attach: left ? 'left' : 'right' });
      if (k === 1) b.block(c - 200, c + 200, HOP); else if (lf) b.lift(k % 2 ? lf : lf2, c, (k - 1) * TIER + HOP, k - 0.6); else b.ledge(c - 200, c + 200, (k - 1) * TIER + HOP, k - 0.6, 'landing', { support: 'chains' });
      b.rope(left ? M + 120 : w - M - 120, p, { ladder: true }); top = p; }
  } else if (style === 'wall') {
    // a tower at each end (stacked floors, ladders inside), wall walks between them, scaffold lanes in the bailey
    const tw = 430;
    for (let k = 1; k <= T; k++) {
      const L = b.ledge(M, M + tw, k * TIER, k, 'floor', { attach: 'left' }), R = b.ledge(w - M - tw, w - M, k * TIER, k, 'floor', { attach: 'right' });
      b.rope(M + (k % 2 ? 330 : 100), L, { ladder: true }); b.rope(w - M - (k % 2 ? 100 : 330), R, { ladder: true });
      if (k % 3 === 0) b.ledge(M + tw + GAP, w - M - tw - GAP, k * TIER, k, 'wallwalk');
      else { const s = k % 3 === 1 ? -1 : 1, p = b.ledge(c + s * 60 - 330, c + s * 60 + 330, k * TIER, k, 'lane'); b.rope(c + s * 60 - s * 240, p); }
      top = k % 2 ? L : R; }
  } else {
    // 'floors' / 'lean': a wide floor, a narrower landing, a wide floor...; ladders alternate sides; 'lean' drifts
    for (let k = 1; k <= T; k++) { const wide = k % 2 === 1, cx = c + (style === 'lean' ? Math.round((k - T / 2) * 42) : 0), hw = Math.round(w * (wide ? 0.37 : 0.21));
      const s = k % 4 < 2 ? 1 : -1, lx = cx + s * Math.round(w * 0.15);
      if (wide && k > 1 && k < T && k % 4 === 3) { const A = b.ledge(cx - hw, cx - GAP / 2, k * TIER, k, 'floor'), Z = b.ledge(cx + GAP / 2, cx + hw, k * TIER, k, 'floor'); b.rope(lx, s > 0 ? Z : A, { ladder: true }); top = s > 0 ? Z : A; }
      else { const p = b.ledge(cx - hw, cx + hw, k * TIER, k, wide ? 'floor' : 'landing'); b.rope(lx, p, { ladder: true }); if (wide && k >= 3) b.rope(cx - s * (hw - 110), p); top = p; } }
  }
  b.top = top;
}

// ------------------------------------------------------------------ arenas, halls, towns
function arena(b, desc) {
  const w = b.w, M = 90, c = Math.round(w / 2), bw = clampN(Math.round(w * 0.2), 480, 760); b.ground(0, w, 0); b.piece = 'arena';
  const A = b.ledge(M, M + bw, TIER, 1, 'balcony', { attach: 'left' }), Z = b.ledge(w - M - bw, w - M, TIER, 1, 'balcony', { attach: 'right' });
  b.rope(M + bw - 100, A, { ladder: true }); b.rope(w - M - bw + 100, Z, { ladder: true }); b.block(M + bw + 10, M + bw + 180, HOP); b.block(w - M - bw - 180, w - M - bw - 10, HOP);
  const hw = Math.round(bw * 0.42), C = b.ledge(c - hw, c + hw, TIER, 1, 'gallery'); b.rope(c + hw - 90, C, { ladder: !!desc.open });
  if (desc.open) b.rope(c - hw + 90, C, { ladder: true }); else b.block(c - hw - 180, c - hw - 10, HOP);          // (`open`: a throne room's floor stays clear)
  if (w >= 3800 || (desc.tiers ?? 1) >= 2) { const U = b.ledge(M, M + bw * 0.6, 2 * TIER, 2, 'balcony', { attach: 'left' }), V = b.ledge(w - M - bw * 0.6, w - M, 2 * TIER, 2, 'balcony', { attach: 'right' }); b.rope(M + 110, U, { ladder: true }); b.rope(w - M - 110, V, { ladder: true }); }
  b.top = C;
}
function hall(b, desc) {
  const w = b.w, M = 90, c = Math.round(w / 2); b.ground(0, w, 0); b.piece = 'hall';
  const sa = b.stairPlan(c - M - 400), sz = b.stairPlan(c - M - 400), ha = Math.max(260, sa.w + 40), hz = Math.max(260, sz.w + 40);          // (the two flights face one another across the middle of the hall)
  const fa = b.flight(sa, c - ha, 0, -1, 1), fz = b.flight(sz, c + hz, 0, 1, 1);
  const A = b.ledge(M, c - ha, fa.e, 1, 'gallery', { attach: 'left' }), Z = b.ledge(c + hz, w - M, fz.e, 1, 'gallery', { attach: 'right' }); fa.to(A); fz.to(Z);
  b.rope(M + 110, A, { ladder: true }); b.rope(w - M - 110, Z, { ladder: true });
  b.top = A;
}
function town(b, desc) {
  // one street; rows of two or three houses whose roofs are the upper route (hops of 60 between them, a ladder
  // leaning at each end of a row); the exits stand in the gaps; one tall landmark (a bell tower with a gallery)
  const w = b.w, r = b.r; b.ground(0, w, 0); b.piece = 'town';
  const keep = [[0, 450], [w - 450, w]]; for (const po of desc.portals || []) { const f = +po.at; if (f) keep.push([f * w - 270, f * w + 270]); }
  const free = (a, z) => !keep.some(k => a < k[1] && z > k[0]);
  const rows = []; let x = 470 + r.int(0, 80);
  while (x < w - 900) {
    const n = r.int(2, 3), row = []; let hx = x;
    for (let i = 0; i < n; i++) { const L = r.int(420, 560); if (hx + L > w - 460 || !free(hx - 10, hx + L + 10)) break; row.push([hx, hx + L]); hx += L + 60; }
    if (row.length) { rows.push(row); x = hx + r.int(360, 620); } else x += 120;
  }
  const mid = rows.length ? rows.reduce((a, q) => (Math.abs((q[0][0] + q[q.length - 1][1]) / 2 - w * 0.45) < Math.abs((a[0][0] + a[a.length - 1][1]) / 2 - w * 0.45) ? q : a)) : null;
  rows.forEach((row, ri) => {
    // (a desert town's flat roofs step: one, two and three storeys, each a hop from the next)
    const base = 285, roofs = row.map(([a, z], i) => {
      return b.ledge(a, z, desc.stepped ? [304, 209, 304, 399][(i + ri * 2) % 4] : base + ((i + ri) % 2 ? RISE : 0), 1, 'roof'); });
    b.rope(row[0][0] + 45, roofs[0], { ladder: true }); if (row.length > 1) b.rope(row[row.length - 1][1] - 45, roofs[roofs.length - 1], { ladder: true });
  });
}

// ------------------------------------------------------------------ build
/**
 * desc: { id, w, shape:'town'|'field'|'tiers'|'tower'|'cavern'|'arena'|'hall', tiers, seed, theme, plan, portals, npcs, boss }
 * returns { w, h, groundY, lowY, plats:[{x1,x2,y,ground,tier,role,support,...}], ropes:[{x,y1,y2,ladder,top,bot,tx}], stairs, pads, tiers, shape }
 */
export function build(desc) {
  const r = rng(desc.seed || hashStr(desc.id || 'map')), shape = desc.shape || 'field', theme = desc.theme || 'wilds';
  const th = { inside: INSIDE.has(theme) || !!(THEMES[theme] || {}).backwall, earthy: EARTHY.has(theme) || !!(THEMES[theme] || {}).earthy, ladders: false, kits: desc.kits || (THEMES[theme] || {}).kits || [] };
  // One kind of climb a map, never ropes and ladders side by side: ladders where the place has ladder art (always in towns, towers and
  // interiors), ropes on one open-air map in three (climbing nets on half of those whose kit has one), ropes where there is no ladder art.
  { const T = THEMES[theme] || {}, ks = th.kits.map(k => KITS[k]).filter(Boolean), hasLad = ks.some(k => (k.ladders || []).length) || (T.ladders || []).length > 0 || String(T.rope || '').startsWith('ladder'), hasNet = ks.some(k => (k.nets || []).some(n => KITWALK[n.id]));
    const h = hashStr((desc.id || 'map') + ':climb'), open = !th.inside && shape !== 'town' && shape !== 'tower';
    th.climb = String(T.rope || '').startsWith('ladder') || (hasLad && !(open && h % 3 === 0)) ? 'ladder' : hasNet && (h >> 4) % 2 === 0 ? 'net' : 'rope'; th.ladders = th.climb === 'ladder'; }
  const tiers = desc.tiers ?? ({ town: 1, field: 2, tiers: 3, tower: 6, cavern: 2, arena: 1, hall: 1 }[shape] ?? 2);
  const w = desc.w || ({ town: 4600, field: 5200, tiers: 4400, tower: 2000, cavern: 4800, arena: 2600, hall: 3000 }[shape] || 4800);
  // the map's builder: the pieces of its kits its walks are made of (the scene's KitSet draws the same from the same seed)
  { const ks = th.kits.map(k => KITS[k]).filter(Boolean); th.sel = ks.length && shape !== 'town' ? selectKit(ks, rng(hashStr(desc.id || 'map') ^ 0x51ab), th.inside) : null; }
  const b = new Builder(r, w, th), d = { ...desc, tiers, flip: r.int(0, 1), stepped: ((THEMES[theme] || {}).facade || {}).style === 'adobe' };
  const plan = desc.plan || PLANS[desc.id];
  if (plan) sideways(b, d, plan);
  else if (shape === 'town') town(b, d);
  else if (shape === 'tower') tower(b, d, TOWERS[desc.id] || (th.earthy ? 'chimney' : r.pick(['switchback', 'stairs', 'floors'])));
  else if (shape === 'arena') arena(b, d);
  else if (shape === 'hall') hall(b, d);
  else sideways(b, d, defaultPlan(shape, th, r, !!desc.boss));
  return finish(b, tiers, shape, th);
}
/** The layout of a map from world.js (its area gives the theme). */
export function buildFor(def) { return build({ id: def.id, w: def.w, shape: def.shape, tiers: def.tiers, seed: def.seed, plan: def.plan, open: def.open, portals: def.portals, npcs: def.npcs, boss: def.boss, theme: def.theme || (AREAS[def.area] || {}).theme, kits: kitsFor(def) }); }

function finish(b, tiers, shape, th) {
  const w = b.w; let P = b.P.filter(p => p && p.x2 - p.x1 >= 2);
  for (const p of P) { p.x1 = clampN(p.x1, 0, w); p.x2 = clampN(p.x2, 0, w); }
  // runs of ground on one level become one foothold (a monster's beat, the boss's floor)
  const gs = P.filter(p => p.ground).sort((a, c) => a.x1 - c.x1), dead = new Set();
  for (let i = 0; i < gs.length - 1; i++) { const a = gs[i], c = gs[i + 1]; if (Math.abs(a.x2 - c.x1) <= 1 && Math.abs(a.y - c.y) < 0.5 && a.role === 'ground' && c.role === 'ground') { c.x1 = a.x1; if (a.piece !== 'gate') c.piece = a.piece; dead.add(a); for (const q of b.R) if (q.top === a) q.top = c; } }
  P = P.filter(p => !dead.has(p));
  // elevations -> y: 420 of headroom over the highest foothold
  const hiE = Math.max(...P.map(p => -p.y)), loE = Math.min(...P.filter(p => p.ground).map(p => -p.y)), y0 = Math.round(hiE + 420);
  for (const p of P) p.y = Math.round(y0 + p.y);
  const lowY = y0 - loE, h = lowY + 300;
  // every raised walk is a piece of the map's kit standing on its own feet (kitfit.js): the ledge goes to where the feet land
  if (th.sel) fitWalks(P, { sel: th.sel, w, why: globalThis.FIT_WHY, r: rng(hashStr('fit') ^ Math.round(w * 7 + P.length * 131)) });
  // the main floor: the ground level with the most length
  const byY = new Map(); for (const p of P) if (p.ground && p.role === 'ground') byY.set(p.y, (byY.get(p.y) || 0) + p.x2 - p.x1);
  const groundY = [...byY.entries()].sort((a, c) => c[1] - a[1])[0][0];
  // ropes: down to the first surface under them
  const ropes = [];
  for (const q of b.R) {
    const top = q.top; let bot = null; for (const p of P) if (p !== top && q.x >= p.x1 && q.x <= p.x2 && p.y > top.y + 30 && (!bot || p.y < bot.y)) bot = p;
    if (!bot) continue;
    if (th.sel && bot.y - top.y <= 108 && bot.y - top.y - (q.ladder ? 14 : 44) < 60) continue;          // (a low boardwalk is stepped up onto: no rope a hand long)
    const rp = { x: q.x, y1: top.y, y2: bot.y - (q.ladder ? 14 : 44), ladder: q.ladder, top, bot };
    if (q.x < top.x1 || q.x > top.x2) { rp.side = true; rp.tx = clampN(q.x, top.x1 + 2, top.x2 - 2); }
    ropes.push(rp);
  }
  P.sort((a, c) => c.y - a.y || a.x1 - c.x1);
  // walk neighbours: what you step onto walking off an end (same level, or one stair step up or down)
  for (const p of P) for (const [k, x] of [['nl', p.x1 - 1], ['nr', p.x2 + 1]]) { let best = null; for (const q of P) { if (q === p || x < q.x1 || x > q.x2) continue; const dy = Math.abs(q.y - p.y), bd = best ? Math.abs(best.y - p.y) : 1e9; if (dy <= STAIR && (dy < bd - 0.5 || (dy < bd + 0.5 && q.y < best.y))) best = q; } p[k] = best; }
  const stairs = b.S.map(s => { const t = s.treads; return { treads: t, dir: t[0].x1 < t[t.length - 1].x1 ? 1 : -1, x1: Math.min(...t.map(p => p.x1)), x2: Math.max(...t.map(p => p.x2)), yTop: y0 - s.eT, yBot: y0 - s.eF }; });
  const geo = { w, h, groundY, lowY, plats: P, ropes, stairs, tiers, shape, inside: th.inside, earthy: th.earthy, climb: th.climb, arts: b.A.map(a => ({ ...a, y: y0 - a.eTop, cut: a.cut == null ? null : y0 - a.cut })) };
  // the top of the climb: where a 'top' exit stands
  const ledges = P.filter(p => !p.ground && !p.small && p.x2 - p.x1 >= 200);
  let top = b.top && P.includes(b.top) ? b.top : null; if (!top) top = ledges.sort((a, c) => a.y - c.y || Math.abs((a.x1 + a.x2) / 2 - w / 2) - Math.abs((c.x1 + c.x2) / 2 - w / 2))[0] || null;
  geo.pads = { top };
  return geo;
}

// ------------------------------------------------------------------ anchors
/** The highest surface at x that is at or below y (what a thing dropped there lands on). */
export function surfaceAt(map, x, y) {
  let best = null;
  for (const p of map.plats) if (x >= p.x1 && x <= p.x2 && p.y >= y - 2 && (!best || p.y < best.y)) best = p;
  return best;
}
/** Ground platform under x (lowest). */
export function groundAt(map, x) {
  let best = null;
  for (const p of map.plats) if (p.ground && x >= p.x1 && x <= p.x2 && (!best || p.y > best.y)) best = p;
  return best || map.plats[0];
}
/**
 * Where a portal or an NPC given as `at` ('left' | 'right' | 'top' | 'mid' | a fraction of the width) and an optional
 * `tier` stands: on a foothold with room for it, clear of ropes, stairs, blocks and (for o.clear) of ledges overhead,
 * as near to the asked-for x as that allows. taken: [{x, y}] already placed (kept o.apart away).
 */
export function anchor(geo, at, tier, o = {}) {
  const w = geo.w, taken = o.taken || [], apart = o.apart ?? 300, clear = o.clear ?? 280, m = o.margin ?? 110;
  if (at === 'top' && geo.pads.top) { const p = geo.pads.top; let x = (p.x1 + p.x2) / 2; const rp = geo.ropes.filter(q => q.top === p || q.bot === p); if (rp.some(q => Math.abs(q.x - x) < 130)) { const c = [p.x1 + 110, p.x2 - 110, x - 180, x + 180].filter(v => v > p.x1 + 70 && v < p.x2 - 70 && !rp.some(q => Math.abs(q.x - v) < 120)); if (c.length) x = c[0]; } return { x, y: p.y, plat: p }; }
  const x0 = at === 'left' ? 190 : at === 'right' ? w - 190 : at === 'mid' || at === 'top' ? w / 2 : clampN(+at || 0.5, 0.03, 0.97) * w;
  let cands = tier ? geo.plats.filter(p => !p.ground && !p.small && Math.round(p.tier) === tier && p.x2 - p.x1 >= 2 * m + 20) : [];
  if (!cands.length) cands = geo.plats.filter(p => p.ground && p.role !== 'stair' && p.x2 - p.x1 >= 2 * m + 20);
  if (!cands.length) cands = geo.plats.filter(p => p.ground);
  let best = null, bs = 1e18;
  for (const p of cands) {
    const a = Math.min(p.x1 + m, (p.x1 + p.x2) / 2), z = Math.max(p.x2 - m, (p.x1 + p.x2) / 2);
    if (Math.max(a - x0, x0 - z) > 1400) continue;
    for (let x = a; x <= z; x += 20) {
      let s = Math.abs(x - x0) + Math.abs(p.y - geo.groundY) * 0.15;
      for (const q of geo.ropes) if (Math.abs(q.x - x) < 130 && (q.top === p || q.bot === p)) s += 900;
      for (const q of geo.plats) { if (q === p || q.ground || x < q.x1 - 70 || x > q.x2 + 70 || q.y >= p.y) continue; const up = p.y - q.y; if (q.small && up < 230) s += 900; else if (up < clear) s += o.over ?? 420; }
      for (const q of geo.plats) if (q.ground && q !== p && q.y < p.y - 60 && x > q.x1 - 150 && x < q.x2 + 150) s += 500;      // not hard against a cliff
      for (const t of taken) if (Math.abs(t.x - x) < apart && Math.abs(t.y - p.y) < 120) s += 700;
      if (s < bs) { bs = s; best = { x, y: p.y, plat: p }; }
    }
  }
  if (best) return best;
  const p = groundAt(geo, x0); return { x: clampN(x0, p.x1 + 20, p.x2 - 20), y: p.y, plat: p };
}
/** Where every exit and NPC of a map stands. */
export function anchorsFor(geo, def) {
  const taken = [], portals = [], npcs = [];
  for (const po of def.portals || []) { const pos = anchor(geo, po.at, po.tier, { taken, clear: 300, apart: 320, over: 1300 }); /* an exit stands in the open, never under a ledge */ taken.push(pos); portals.push(pos); }
  for (const n of def.npcs || []) { const pos = anchor(geo, n.at, def.kind === 'town' ? 0 : n.tier, { taken, clear: 140, apart: 90, margin: 70 }); taken.push(pos); npcs.push(pos); }
  // the storage chest of a town (map.js): on the street near its middle, or where the map's `chest: { at }` says
  const chest = def.kind === 'town' || def.chest ? anchor(geo, def.chest?.at ?? 0.44, 0, { taken, clear: 140, apart: 150, margin: 90 }) : null;
  return { portals, npcs, chest };
}

/**
 * Where the monsters of a map live (rules M6, S4, S7): packs of 2-4 of a kind on one lane, lanes filled in proportion
 * to their length, shooters and casters on the galleries and perches, brutes and chargers on the long floors, the
 * elite on a dead-end perch; nothing on a tread, a block, an exit pad, beside an NPC or under a rope.
 * o: { scale, info(mobId) -> { ai, w, fly } | null, breach }. Returns [{ mob, x, y, plat, elite?, breach? }].
 */
export function spawnPlan(geo, def, A, o = {}) {
  const r = rng(hashStr(def.id) + 17), scale = o.scale ?? 1.6, info = o.info || (() => null), out = [];
  const lanes = geo.plats.filter(p => !p.small && p.role !== 'stair' && p.x2 - p.x1 >= 240);
  if (!lanes.length) return out;
  const used = new Map(lanes.map(p => [p, 0])), cap = (p) => Math.max(1, Math.floor((p.x2 - p.x1 - 60) / 150));
  const blocked = (p, x) => A.portals.some(po => Math.abs(po.x - x) < 330 && Math.abs(po.y - p.y) < 60) || A.npcs.some(n => Math.abs(n.x - x) < 220 && Math.abs(n.y - p.y) < 60)
    || geo.ropes.some(q => Math.abs(q.x - x) < 110 && (q.top === p || q.bot === p)) || geo.plats.some(q => q.small && q.x1 < x + 50 && q.x2 > x - 50 && q.y < p.y && p.y - q.y < 200);
  const fits = (p, x) => x > p.x1 + 46 && x < p.x2 - 46 && !blocked(p, x) && !out.some(s => s.plat === p && Math.abs(s.x - x) < 58);
  const pref = (I, p) => { if (!I) return 0; const len = p.x2 - p.x1, shooter = I.ai === 'ranged' || I.ai === 'caster' || I.ai === 'beamer', heavy = I.ai === 'brute' || I.ai === 'charger' || I.ai === 'nova' || I.ai === 'boss';
    let s = 0; if (shooter) s += p.ground ? 0.3 : -0.2; if (heavy) s += p.ground || len >= 800 ? -0.25 : 0.5; if ((I.w || 0) > 150 && len < 520) s += 2; if (I.fly && !p.ground) s -= 0.1; return s; };
  const pack = (mobId, n, opts) => {
    const I = mobId ? info(mobId) : null; let best = null, bs = 1e9; const room = Math.max(84, Math.min(170, ((I && (I.ww || I.w)) || 0) * 0.75));      // (a pack stands shoulder to shoulder, not in one another)
    for (const p of lanes) { const u = used.get(p), c = cap(p); if (u >= c + 1) continue; const s = u / c + r() * 0.4 + pref(I, p) + (opts && opts.elite ? (p.role === 'perch' || p.role === 'alcove' ? -1 : 0) : 0); if (s < bs) { bs = s; best = p; } }
    if (!best) best = lanes[Math.floor(r() * lanes.length)];
    const p = best; let placed = 0;
    for (let tries = 0; tries < 14 && placed < n; tries++) {
      const cx = p.x1 + 60 + r() * Math.max(1, p.x2 - p.x1 - 120);
      for (let i = 0; i < n * 3 && placed < n; i++) { const x = cx + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (room + r() * 40); if ((!fits(p, x) || out.some(s => s.plat === p && Math.abs(s.x - x) < room - 26)) && tries < 13) continue; if (x < p.x1 + 30 || x > p.x2 - 30) continue; out.push({ mob: mobId, x: Math.round(x), y: p.y, plat: p, ...opts }); used.set(p, used.get(p) + 1); placed++; }
    }
    return placed;
  };
  if (o.breach) { for (let i = 0; i < 8; i++) pack(null, 3, { breach: true }); return out; }
  for (const [mobId, n0] of def.mobs || []) { if (o.known && !o.known(mobId)) continue; let n = Math.round(n0 * scale); while (n > 0) { const k = Math.min(n, n >= 5 ? r.int(2, 4) : n <= 4 && n > 2 ? r.int(2, n) : n); n -= pack(mobId, k) || k; } }
  if (def.elite && (!o.known || o.known(def.elite))) pack(def.elite, 1, { elite: true });
  return out;
}
