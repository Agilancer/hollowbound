// Hand edits on top of the generated maps (the level editor, editor.html). The generator still makes every map; an
// edit in src/data/edits.js is laid over its output where the game already reads it:
//   geo      a snapshot of the whole foothold layout (plats, ropes, stairs, art pieces), replacing the generated
//            one (layout.js buildFor). A rope keeps x, y1, ladder and t (the index of the ledge it hangs from); how far
//            down it reaches is worked out again (relink), so it always reaches what is under it.
//   portals  { 'i:target': [x, y] }   where an exit stands (anchorsFor); i is its index in the map's portals
//   npcs     { npcId: [x, y] }        where a townsperson stands (anchorsFor)
//   spawns   [{ mob, x, y, elite }]   the monsters' spawn points, replacing the plan (spawnPlan; not the Breach)
//   boss     [x, y]                   where the boss stands (map.js loadMap)
//   props    { del: [key], move: { key: [x, y, flip] }, add: [{ ref, layer, x, y, flip }] }   set dressing
//            (scene.js, after placeProps). key = layer|ref|x|y of a piece as the dresser placed it, ref = src#rect@h.
//   base     geoHash of the generator's layout the edit was made on. When the generator (or the map's recipe in
//            world.js) changes, the edit still applies, with a warning: look at the map in the editor again.
// A point [x, y] stands on the foothold at that height under x; one that no longer has a foothold there is dropped
// (or falls back to the generated spot), never left in the air.
import { EDITS } from '../data/edits.js';
import { linkWalks } from './layout.js';
export { EDITS };

const SCENE_ONLY = new Set(['block', 'kit', 'roof', 'nl', 'nr']);       // (fields the scene and the walk links put on a plat)
export const editOf = (id) => (EDITS && EDITS[id]) || null;
export const portalKey = (po, i) => i + ':' + (po.to || po.dungeon || '');
export const refOf = (d) => d.src + '#' + (d.rect ? d.rect.join(',') : '') + '@' + d.h;
export const propKey = (layer, e) => layer + '|' + refOf(e.d) + '|' + Math.round(e.x) + '|' + Math.round(e.y);

/** A short fingerprint of a layout: the footholds and ropes as the generator made them. */
export function geoHash(geo) {
  let h = 2166136261 >>> 0; const f = (v) => { h = Math.imul(h ^ (Math.round(v) & 0xffffffff), 16777619) >>> 0; };
  f(geo.w); for (const p of geo.plats) { f(p.x1); f(p.x2); f(p.y); f(p.ground ? 1 : 0); } for (const r of geo.ropes) { f(r.x); f(r.y1); }
  return h.toString(36);
}

/** The layout as plain data (what the editor works on and edits.js keeps). */
export function snapGeo(geo) {
  const ix = new Map(geo.plats.map((p, i) => [p, i]));
  const plats = geo.plats.map(p => { const o = {}; for (const k in p) { const v = p[k]; if (!SCENE_ONLY.has(k) && v != null && typeof v !== 'object' && typeof v !== 'function') o[k] = v; } return o; });
  const ropes = geo.ropes.map(r => { const o = { x: r.x, y1: r.y1, t: ix.has(r.top) ? ix.get(r.top) : -1 }; if (r.ladder) o.ladder = true; return o; });
  const stairs = (geo.stairs || []).map(s => ({ t: s.treads.map(p => ix.get(p)).filter(i => i != null), yTop: s.yTop, yBot: s.yBot }));
  const arts = (geo.arts || []).map(a => JSON.parse(JSON.stringify(a)));
  return { w: geo.w, plats, ropes, stairs, arts, top: geo.pads && geo.pads.top ? ix.get(geo.pads.top) : -1 };
}

/** Lay a snapshot over a generated layout of the same map (which keeps what the snapshot does not carry: shape, climb...). */
export function applySnap(geo, s) {
  const P = s.plats.map(o => ({ ...o }));
  geo.w = s.w || geo.w; geo.plats = P;
  geo.ropes = s.ropes.map(r => { const o = { x: r.x, y1: r.y1, ladder: !!r.ladder }; if (P[r.t]) o.top = P[r.t]; return o; });
  geo.stairs = (s.stairs || []).map(st => { const t = st.t.map(i => P[i]).filter(Boolean); return t.length ? { treads: t, yTop: st.yTop, yBot: st.yBot } : null; }).filter(Boolean);
  geo.arts = (s.arts || []).map(a => JSON.parse(JSON.stringify(a)));
  geo.pads = { top: P[s.top] || null };
  return relink(geo);
}

const SIDE = 120;           // how far off its ledge's end a rope may hang (it is stepped onto from the ledge's end)
/** What the snapshot leaves out, worked out from the footholds: rope ends, walk neighbours, stairs' extent, floor levels. */
export function relink(geo) {
  const P = geo.plats;
  P.sort((a, c) => c.y - a.y || a.x1 - c.x1);
  const out = [];
  for (const q of geo.ropes) {
    // (q.top: the ledge it hangs from, kept by the snapshot; else the nearest at its height, the one at exactly its height first)
    let top = q.top && P.includes(q.top) ? q.top : null, td = 1e9;
    if (!top) for (const p of P) { const dy = Math.abs(p.y - q.y1); if (dy >= 4) continue; const d = q.x < p.x1 ? p.x1 - q.x : q.x > p.x2 ? q.x - p.x2 : 0; if (d <= SIDE && d + dy * 200 < td) { td = d + dy * 200; top = p; } }
    let bot = null; for (const p of P) if (p !== top && q.x >= p.x1 && q.x <= p.x2 && p.y > q.y1 + 30 && (!bot || p.y < bot.y)) bot = p;
    if (!bot) continue;
    const rp = { x: q.x, y1: top ? top.y : q.y1, y2: bot.y - (q.ladder ? 14 : 44), ladder: !!q.ladder, top, bot };
    if (top && (q.x < top.x1 || q.x > top.x2)) { rp.side = true; rp.tx = Math.min(top.x2 - 2, Math.max(top.x1 + 2, q.x)); }
    out.push(rp);
  }
  geo.ropes = out;
  linkWalks(P);
  for (const s of geo.stairs || []) { const t = s.treads; s.dir = t[0].x1 < t[t.length - 1].x1 ? 1 : -1; s.x1 = Math.min(...t.map(p => p.x1)); s.x2 = Math.max(...t.map(p => p.x2)); }
  const gs = P.filter(p => p.ground);
  if (gs.length) {
    const byY = new Map(); for (const p of gs) if (p.role === 'ground' || !p.role) byY.set(p.y, (byY.get(p.y) || 0) + p.x2 - p.x1);
    const best = [...(byY.size ? byY : new Map(gs.map(p => [p.y, p.x2 - p.x1]))).entries()].sort((a, c) => c[1] - a[1])[0];
    geo.groundY = best[0]; geo.lowY = Math.max(...gs.map(p => p.y)); geo.h = geo.lowY + 300;
  }
  delete geo.lowGround;
  if (geo.pads && geo.pads.top && !P.includes(geo.pads.top)) geo.pads.top = null;
  return geo;
}

/** buildFor's last step: the map's hand-made layout, if it has one. */
export function applyGeoEdit(geo, def) {
  const ed = editOf(def.id); if (!ed) return geo;
  const h = geoHash(geo); if (ed.base && ed.base !== h) { geo.stale = true; if (!applyGeoEdit.warned?.has(def.id)) { (applyGeoEdit.warned = applyGeoEdit.warned || new Set()).add(def.id); console.warn(`edits.js: ${def.id} was edited on another layout (the generator or its recipe changed since); check it in the editor`); } }
  geo.base = h;
  if (ed.geo) { applySnap(geo, ed.geo); geo.edited = true; }
  return geo;
}

/** The foothold a point [x, y] stands on: one at that height under x, else the first surface under it. */
export function standAt(geo, x, y) {
  let best = null;
  for (const p of geo.plats) if (Math.abs(p.y - y) < 8 && x >= p.x1 - 2 && x <= p.x2 + 2 && (!best || Math.abs(p.y - y) < Math.abs(best.y - y))) best = p;
  if (!best) for (const p of geo.plats) if (x >= p.x1 && x <= p.x2 && p.y >= y - 40 && (!best || p.y < best.y)) best = p;
  return best ? { x: Math.min(best.x2, Math.max(best.x1, x)), y: best.y, plat: best } : null;
}
