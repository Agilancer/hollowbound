// The kits' walk pieces as the layout and the scene both see them (the owner's overhaul, 2026-12-08).
//  1. SCALE. A kit's walks are drawn at KIT_UP times their art (2: the scale of its ladders, ropes, vines and props, and of the heroes
//     who walk them: at 1 a deck was a doll's-house plank beside a 100-unit hero). Every measured length of a walk piece is scaled
//     once, here; its sheet is enlarged with hard pixels by the scene (`src@2`).
//  2. FIT. A raised walk is a real piece of the kit standing on its own drawn legs: the layout asks fitWalks() which piece each ledge
//     is, and moves the ledge up or down (within MOVE, never breaking a hop or a walked step) so that the piece's feet land on what
//     is under it. Nothing is stretched (REACH); what no piece fits floats as drawn. The scene draws the piece the layout chose.
import { KITS } from '../data/kits.js';
import { PIERS, MOUNTS, POST, POSTS, POUR, BODY, THICK, MAT, LOW as UNDER, COL } from '../data/kitpiers.js';
import { KITWALK } from '../data/kitwalk.js';

export const KIT_UP = Math.max(1, Math.round(+(new URLSearchParams(globalThis.location?.search || '').get('kitup') || 2)));
if (KIT_UP > 1) {
  const u = KIT_UP, sc = (a, n) => { for (let i = 0; i < n && i < a.length; i++) if (typeof a[i] === 'number') a[i] *= u; };
  const piece = (q) => { if (!q || q._up) return; q._up = u; for (const f of ['w', 'h', 'top']) if (typeof q[f] === 'number') q[f] *= u; if (q.seg) q.seg = q.seg.map(v => v * u); if (q.rect) q.rect = q.rect.map(v => v * u); if (q.src) q.src += '@' + u; };
  for (const K of Object.values(KITS)) { for (const f of ['spans', 'plats', 'stones', 'stairs', 'ramps', 'sags', 'lifts']) for (const q of K[f] || []) piece(q); for (const m of K.mods || []) { piece(m.L); piece(m.R); for (const q of m.M || []) piece(q); } }
  for (const T of [PIERS, POUR]) for (const L of Object.values(T)) for (const a of L) sc(a, 7);
  for (const L of Object.values(MOUNTS)) for (const a of L) sc(a, 3);
  for (const k of Object.keys(THICK)) THICK[k] *= u;
  for (const a of Object.values(BODY)) sc(a, 4);
  for (const P of [...Object.values(POST), ...Object.values(POSTS).flat()]) for (const f of ['x', 'w', 'y0', 'yb']) if (typeof P[f] === 'number') P[f] *= u;
  // the walk lines of the uneven pieces (sagging bridges, stairs, lifts): the same samples, twice as many of them (nets keep their own scale)
  for (const e of Object.values(KITWALK)) { if (e.type === 'net') continue;
    for (const f of ['w', 'h', 'top', 'post', 'rise']) if (typeof e[f] === 'number') e[f] *= u;
    if (e.deck) e.deck = e.deck.map(v => v * u); if (e.hang) e.hang = e.hang.map(v => v * u);
    if (e.prof) { const p = e.prof, o = []; for (let i = 0; i < p.length - 1; i++) for (let k = 0; k < u; k++) o.push(Math.round((p[i] + (p[i + 1] - p[i]) * k / u) * u)); o.push(p[p.length - 1] * u); e.prof = o; } }
}

// REACH: how far a drawn leg may be carried to meet what is under it. The art is never stretched (the owner's call, 2026-12-07:
// stretched piers, stacked spouts and reed bases tiled into posts read as trash): a piece stands where its own legs reach.
export const REACH = 10;
// MOVE: how far the layout may raise or lower a ledge to stand a piece on its feet. SINK: how far a foot may go into what it stands on.
// (a walk may come down as far as LOW over what is under it: many kits' trestles and arcades stand a hero and a bit high, and a
// low walk is still a walk; it may go up by RAISE)
// (LOW: a hero and a head's clearance over the ground; STACK: over another walk, where the upper piece's body fills the space
// between: both critics threw out walks stacked a hero apart)
export const MOVE = 96, RAISE = 60, LOW = 124, STACK = 150, GROW = 220;
const SINK = { ground: 46, ledge: 10, grown: 14, stone: 64 };

// What the cutter cannot know. GROWN: pieces drawn growing out of the ground (rubble, roots, a snow bank at their feet) go only
// where that base really meets the ground. SHELVED: ends that read as pipes and inserts with a cut edge stay in the library.
// (and the rock clods of the built kits: a clod of earth sits on the ground it grew from, never up on a pole)
export const GROWN = new Set(['platform_12#13', 'platform_15#5', 'platform_16#6', 'platform_14#11', 'platform_14#16', 'new_05A#0', 'new_05C#10', 'new_03A#0', 'new_03A#1', 'new_03A#2', 'new_03A#4', 'new_03B#11', 'new_04A#0', 'new_04A#1', 'new_04A#2', 'new_04A#7', 'new_04A#11', 'new_04B#10', 'new_04B#21', 'new_04C#9',
  // (the marsh's walks drawn standing in the water, reeds round their feet; the river's with rubble heaped at theirs)
  'new_01A#0', 'new_01A#1', 'new_01A#6', 'new_01A#12', 'new_01A#13', 'new_01B#2', 'new_01C#13', 'platform_10#0', 'platform_10#4', 'platform_10#7', 'platform_10#17']);
// (and the goblins' sagging walk: its boards dip and rise, so a level foothold drawn with it reads as a ramp that joins nothing)
export const SHELVED = new Set(['new_09A#17', 'new_03B#18', 'platform_14#8']);
// GROUNDED: pieces with machinery that only makes sense standing on the ground (the mill's waterwheel).
export const GROUNDED = new Set(['platform_07#0']);
// BANKED: decks drawn with a lump of cliff at their ends: they span from bank to bank, never stand free.
export const BANKED = new Set(['platform_16#0', 'platform_16#1', 'platform_16#5']);
/** A piece with what it stands on (data/kitpiers.js): every pier, leg and root [x, w, yb, sh, ...], and the seats of its corbels. */
export const known = (q) => ({ ...q, feet: PIERS[q.id] || null, mounts: MOUNTS[q.id] || null });

/** One builder a map: of the kits' pieces, those of one family (timber or stone) and one colour. r: the map's kit rng (the scene's
 *  KitSet and the layout draw the same numbers from it, so both see the same pieces). Returns { wholes, stones, mods, family }. */
export function selectKit(kits, r, inside) {
  const S = {};
  const all = (k) => kits.flatMap(q => q[k] || []);
  S.wholes = [...all('spans'), ...all('plats')].map(known); S.stones = all('stones');
  S.mods = all('mods').filter(m => !SHELVED.has(m.L.id)).map(m => ({ ...m, L: known(m.L), R: known(m.R), M: m.M.filter(q => !SHELVED.has(q.id)).map(known) })).filter(m => m.M.length);
  S.stones = S.stones.map(known);
  // One builder a map: where the kits hold both timber and stone pieces (data/kitpiers.js MAT), the map keeps to one of them, so a
  // stone arcade never stands on a timber deck. The family with more pieces is the likelier; a map's seed decides.
  { const fam = (q) => MAT[q.id] || 's', nW = S.wholes.filter(q => fam(q) === 'w').length, nS = S.wholes.length - nW;
  if (nW >= 2 && nS >= 2) { const pick = r() < nW / (nW + nS) ? 'w' : 's'; S.family = pick; S.wholes = S.wholes.filter(q => fam(q) === pick);
  const ms = S.mods.filter(m => fam(m.L) === pick); if (ms.length || S.wholes.some(q => q.seg)) S.mods = ms; }
  else if (nW && nS) { const pick = nW > nS ? 'w' : 's'; S.family = pick; const ws = S.wholes.filter(q => fam(q) === pick); if (ws.length >= 2) { S.wholes = ws; const ms = S.mods.filter(m => fam(m.L) === pick); if (ms.length || ws.some(q => q.seg)) S.mods = ms; } } }
  // (a plank-topped stone arch belongs to neither family: it is left out where the family has enough without it)
  { const pure = S.wholes.filter(q => !UNDER[q.id] || UNDER[q.id][0] === (MAT[q.id] || 's')); if (pure.length >= 2 && pure.some(q => q.seg)) S.wholes = pure; }
  // one builder: of what is left, the pieces of one colour (those near the colour most of them share)
  { const col = (q) => COL[q.id] || [90, 90, 90], d = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]); let best = null, bn = -1;
  for (const q of S.wholes) { const n = S.wholes.filter(o => d(col(o), col(q)) < 52).length + (q.seg ? 0.5 : 0) + r() * 0.4; if (n > bn) { bn = n; best = q; } }
  if (best) { const keep = S.wholes.filter(o => d(col(o), col(best)) < 52); if (keep.length >= 2 && keep.some(q => q.seg)) { S.wholes = keep; const ms = S.mods.filter(m => d(col(m.L), col(best)) < 60); if (ms.length) S.mods = ms; } } }
  if (inside) S.stones = [];          // (a clod of earth and grass does not belong in a built room)
  return S;
}

/** How piece q lies over a ledge x1..x2: as drawn (L = 0), or made L long by repeating or dropping part of its `seg`.
 *  Returns { x0, W, runs: [[sx, w, dx]], feet: [{ x, yb }] } (x: the world x of a foot's middle). */
export function layPiece(q, x1, x2, L) {
  const W = L ? L + 8 : q.w, x0 = Math.round((x1 + x2 - W) / 2), runs = [];
  if (!L || W === q.w) runs.push([0, q.w, 0]);
  else { const [s, e] = q.seg, tail = q.w - e, end = W - tail;
    if (W < s + tail) { const hl = Math.round(W * s / (s + tail)); runs.push([0, hl, 0], [q.w - (W - hl), W - hl, hl]); }          // (shorter than its two ends: they meet, what was between them left out)
    else { runs.push([0, s, 0]); for (let x = s; x < end;) { const w = Math.min(e - s, end - x); runs.push([s, w, x]); x += w; } runs.push([e, tail, end]); } }
  const feet = []; for (const [sx, w, dx] of runs) for (const f of q.feet || []) { const c = f[0] + f[1] / 2; if (c < sx || c > sx + w) continue; feet.push({ x: x0 + dx + f[0] - sx + f[1] / 2, yb: f[2] }); }
  return { x0, W, runs, feet };
}

/**
 * Which piece each raised walk of a map is, and where it stands. P: the map's footholds (y down; the ground and the kit's uneven art
 * stay where they are). Ledges are taken from the lowest up; each gets the piece that stands best on what is under it (`p.fit =
 * { id, L }`, L = 0 as drawn or the length it is made) and is moved by up to MOVE so the feet land. A move never breaks a route:
 * what could be hopped or walked between two footholds before can be after. o: { sel (selectKit), r }.
 */
export function fitWalks(P, o) {
  const { sel, r } = o, used = new Map(), STEP = 46;
  for (const p of P) p.y0 = p.y;
  const gapX = (a, b) => Math.max(0, Math.max(a.x1, b.x1) - Math.min(a.x2, b.x2)), near = (o, t) => Math.max(o.x1, t.x1 - 70) <= Math.min(o.x2, t.x2 + 70);
  const under = (p, x) => { let b = null; for (const q of P) if (q !== p && !q.art && x >= q.x1 - 2 && x <= q.x2 + 2 && q.y > p.y0 + 30 && (!b || q.y < b.y)) b = q; return b; };
  const ledges = P.filter(p => !p.ground && !p.art && !p.roof && p.role !== 'stair').sort((a, b) => b.y0 - a.y0 || a.x1 - b.x1);
  for (const p of ledges) {
    const L = p.x2 - p.x1, mid = (p.x1 + p.x2) / 2, small = !!p.small || L < 190;
    // how far it may move: every hop and every walked step it is part of must survive
    const u0 = under(p, mid), sh = u0 ? u0.y - u0.y0 : 0;          // (what it stands over came down: it may follow)
    let dLo = -RAISE + Math.min(0, sh), dHi = MOVE + Math.max(0, sh);
    // (the platform graph's own rules, game/brain.js buildNav: a hop up is at most 108 with the two within 70 of one another; a hop
    // across a gap g rises at most min(70, (104 - g) / 0.55), none past 104, and falls at most 108)
    for (const q of P) { if (q === p) continue; const g = gapX(p, q), d0 = q.y0 - p.y0, d = q.y - p.y0;
      if (g <= 6 && Math.abs(d0) <= STEP) { dLo = dHi = 0; break; }          // (a walked step: a stair's head, a bridge at its banks)
      if (g > 112 || Math.abs(d0) > 108) continue;
      if (d0 > 0 && near(q, p)) { dLo = Math.max(dLo, d - 108); dHi = Math.min(dHi, d - 1); }          // q hops up onto it
      if (d0 < 0 && near(p, q)) { dLo = Math.max(dLo, d + 1); dHi = Math.min(dHi, d + 108); }          // it hops up onto q
      if (g > 2) { const rm = g > 104 ? 0 : Math.min(70, (104 - g) / 0.55);
        if (d0 <= rm) { dLo = Math.max(dLo, d - rm); dHi = Math.min(dHi, d + 108); }          // q hops across to it
        if (-d0 <= rm) { dLo = Math.max(dLo, d - 108); dHi = Math.min(dHi, d + rm); } } }          // it hops across to q
    dLo = Math.ceil(dLo); dHi = Math.floor(dHi);
    // (it never closes on what lies under any part of it: a hero and a head over the ground, a storey over another walk; what was
    // nearer than that to begin with, a step half a tier under it, keeps its distance)
    for (const q of P) { if (q === p || q.art || q.y0 <= p.y0 || Math.min(p.x2, q.x2) - Math.max(p.x1, q.x1) < 20) continue;
      dHi = Math.min(dHi, q.y - p.y0 - Math.min(q.y0 - p.y0, small ? 60 : q.ground ? LOW : STACK)); }
    if (dLo > dHi) { dLo = dHi = 0; }
    // how far each end may be carried on: clear of the next walk at its level (a hop between them stays as it is), of the map's ends
    // and of ground that rises to it
    let gl = Math.min(GROW, p.x1 - 60), gr = Math.min(GROW, o.w - 60 - p.x2);
    for (const q of P) { if (q === p || Math.abs(q.y0 - p.y0) > (q.ground ? 60 : 200) || (q.ground && q.y0 > p.y0 + 60)) continue;
      if (q.x2 <= p.x1 + 2) { const g = p.x1 - q.x2; gl = Math.min(gl, g <= 112 ? 0 : g - 120); } else if (q.x1 >= p.x2 - 2) { const g = q.x1 - p.x2; gr = Math.min(gr, g <= 112 ? 0 : g - 120); } else if (!q.ground || q.y0 < p.y0 + 46) gl = gr = 0; }
    gl = Math.max(0, gl); gr = Math.max(0, gr);
    let best = null, bs = 1e9;
    const tryPiece = (q, mode, stone, grow = 0, ends = false) => {
      const el = grow ? Math.min(gl, Math.max(grow - gr, Math.round(grow / 2))) : 0, x1 = p.x1 - el, x2 = p.x2 + (grow - el);
      const lay = stone ? { feet: [{ x: mid, yb: q.h }, { x: p.x1 + 12, yb: q.h }, { x: p.x2 - 12, yb: q.h }] } : layPiece(q, x1, x2, mode);
      if (!lay.feet.length) return; const grown = GROWN.has(q.id) || GROUNDED.has(q.id), top = Math.max(...lay.feet.map(f => f.yb)), bot = Math.min(...lay.feet.map(f => f.yb)), all = top - bot <= SINK.ground + REACH;
      let lo = -1e9, hi = 1e9; const needs = [];
      for (const f of lay.feet) { if (!all && f.yb < top - SINK.ground) continue;          // (every foot lands, the longer ones a little way into the ground; where they differ by more, a short brace is not what it stands on)
        const s = under(p, Math.max(x1 - 20, Math.min(x2 + 20, f.x))); if (!s) return; if ((grown || stone) && !s.ground) return;
        const need = (s.y - p.y0) - (f.yb - q.top), sink = stone ? SINK.stone : grown ? SINK.grown : s.ground ? SINK.ground : SINK.ledge;
        needs.push(need); lo = Math.max(lo, need - (stone ? 4 : REACH)); hi = Math.min(hi, need + sink); }
      const a = Math.max(lo, dLo), b = Math.min(hi, dHi); if (a > b || !needs.length) return;
      needs.sort((u, v) => u - v); const d = Math.round(Math.max(a, Math.min(b, needs[needs.length - 1])));          // (the shortest foot lands)
      const sunk = needs.reduce((t, n) => t + Math.max(0, d - n), 0) / needs.length;
      const len = ends ? 0 : mode ? 10 + (q.cost || 0) * 3 + Math.max(0, L / q.w - 2.2) * 30 + (q.seg[1] - q.seg[0] < 60 * KIT_UP ? 14 : 0) : Math.abs(q.w - L - 10) * 0.3;
      const s = Math.abs(d) * 0.35 + sunk * 0.4 + (ends ? 30 : len) + grow * 0.06 + (used.get(q.id) || 0) * 26 + r() * 22 - (grown ? 8 : 0);
      if (s < bs) { bs = s; best = { q, mode, d, stone, x1, x2 }; }
    };
    if (small && sel.stones.length) for (const q of sel.stones) if (q.w >= L - 12 && q.w <= L + 44 + (p.role === 'block' ? 120 : 0)) tryPiece(q, 0, true);
    for (const q of sel.wholes) { if (!q.feet || (BANKED.has(q.id) && p.role !== 'bridge')) continue; const min = q.seg ? q.w - (q.seg[1] - q.seg[0]) : q.w;
      if (q.w >= L - 8 && q.w <= L + 46 + L * 0.06 + (p.role === 'block' ? 130 : 0)) tryPiece(q, 0, false);
      else if (q.seg && min <= L + 10 && !small) tryPiece(q, L, false);
      else if (q.seg && !small && L + 8 >= min * 0.5 && L >= 280) tryPiece(q, L, false, 0, true);          // (its two ends alone)
      // the walk is cut to the art: where the piece is longer than the ledge the layout asked for, the ledge grows to the piece
      else if (!small && q.seg && min - 8 - L <= gl + gr) tryPiece(q, min - 8, false, min - 8 - L);
      else if (!small && !q.seg && q.w - 30 - L > 0 && q.w - 30 - L <= gl + gr) tryPiece(q, 0, false, q.w - 30 - L); }
    if (!best) {          // (it floats as drawn; o.why counts the reasons for tools/check_fit.mjs)
      if (o.why && !small) { const legged = sel.wholes.filter(q => q.feet), fits = legged.filter(q => (q.seg ? q.w - (q.seg[1] - q.seg[0]) - 8 - L <= gl + gr : Math.abs(q.w - 30 - L) <= gl + gr + 40)).length;
        const k = !legged.length ? 'kit has no legged piece' : !fits ? 'no piece that length' : dLo === 0 && dHi === 0 ? 'fixed by a stair or step' : p.tier >= 2 ? 'upper tier: height' : 'height'; o.why[k] = (o.why[k] || 0) + 1; }
      continue; }
    p.y = p.y0 + best.d; p.fit = { id: best.q.id, L: best.mode }; if (best.x1 != null && !best.stone) { p.x1 = best.x1; p.x2 = best.x2; } used.set(best.q.id, (used.get(best.q.id) || 0) + 1);
    if (p.role === 'block' && best.q.w > L + 44) { const hw = Math.round((best.q.w - 30) / 2); p.x1 = Math.round(mid - hw); p.x2 = Math.round(mid + hw); }          // (a stepping stone as wide as the rock it is)
  }
  for (const p of P) delete p.y0;
}
