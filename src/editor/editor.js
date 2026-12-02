// VELSCOUR : HOLLOWBOUND — the level editor (editor.html).
//
// The real game draws the map (same renderer, layout, scene and dressing), frozen; a 2D canvas over it shows the
// footholds, ropes, exits, townsfolk, spawns, the boss and the set dressing, and lets you move, add and remove them.
// Nothing here changes the generator: an edit is a small record per map (src/data/edits.js, format in
// world/edits.js) that the game lays over the generated map as it loads. After every change the map is rebuilt from
// its edit exactly as the game would build it, so what you see is what plays. Play (P) runs the game in place.
// Save writes src/data/edits.js through tools/editor_server.mjs; with any other server, Export downloads it.
import { G } from '../state.js';
import { Renderer } from '../gpu/renderer.js';
import { initInput, endFrame, down } from '../core/input.js';
import { game } from '../game/game.js';
import { MAPS, AREAS, DUNGEONS } from '../data/world.js';
import { THEMES } from '../data/themes.js';
import { anchorsFor, spawnPlan, buildFor } from '../world/layout.js';
import { EDITS, snapGeo, geoHash, portalKey, refOf } from '../world/edits.js';
import { navCheck } from '../world/navcheck.js';
import { buildNav } from '../game/brain.js';
import { mobDef } from '../game/bestiary.js';
import { kitFor } from '../game/items.js';
import { pieceById } from '../gfx/kits.js';
import { asset } from '../core/paths.js';

const $ = (s) => document.querySelector(s);
const canvas = $('#game'), ov = $('#ov'), og = ov.getContext('2d');
const STEP = 1 / 120, DRAFT = 'hb_editor_draft', EDGE = 30, PORTAL_RX = 62;
const clone = (o) => (o == null ? o : JSON.parse(JSON.stringify(o)));
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const MAP_IX = new Map(MAPS.map((m, i) => [m.id, i]));
const DUNGEON_OF = new Map(); for (const d of DUNGEONS) for (const r of d.rooms || []) DUNGEON_OF.set(r, d);
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const E = {
  id: null, def: null, inst: null, gen: null, base: '', W: null,
  undo: [], redo: [], before: null,
  sel: null, hover: null, drag: null, tool: 'select', mode: 'edit',
  x: 0, y: 0, u: 0.7, mx: 0, my: 0, wx: 0, wy: 0,
  show: { geo: true, marks: true, props: false, dim: false },
  anch: { portals: [], npcs: [] }, genSpawns: [], genBoss: null,
  issues: null, loading: false, again: false, saved: '', canSave: false,
  palRef: null, palMob: null, space: false, dpr: 1,
};
window.EDITOR = E;

// ------------------------------------------------------------------------------------------------ the edit record
const snap = () => E.W.geo || E.gen;                         // the layout being edited (the generator's until it is touched)
const ownGeo = () => (E.W.geo || (E.W.geo = clone(E.gen)));
const ownSpawns = () => (E.W.spawns || (E.W.spawns = clone(E.genSpawns)));
const ownProps = () => { const p = E.W.props || (E.W.props = {}); p.del = p.del || []; p.move = p.move || {}; p.add = p.add || []; return p; };
/** The record as edits.js keeps it: empty parts dropped, nothing at all when nothing is left. */
function cleaned(W) {
  const o = { base: E.base };
  if (W.geo && JSON.stringify(W.geo) !== JSON.stringify(E.gen)) o.geo = W.geo;
  if (W.portals && Object.keys(W.portals).length) o.portals = W.portals;
  if (W.npcs && Object.keys(W.npcs).length) o.npcs = W.npcs;
  if (W.spawns) o.spawns = W.spawns;
  if (W.boss) o.boss = W.boss;
  if (W.props) { const p = {}; if (W.props.del?.length) p.del = W.props.del; if (W.props.move && Object.keys(W.props.move).length) p.move = W.props.move; if (W.props.add?.length) p.add = W.props.add; if (Object.keys(p).length) o.props = p; }
  return Object.keys(o).length > 1 ? o : null;
}
function publish() { const c = cleaned(E.W); if (c) EDITS[E.id] = clone(c); else delete EDITS[E.id]; }
/** Every change goes begin() -> change E.W -> commit(): one undo step, the draft kept, the map rebuilt. */
function begin() { if (E.before == null) E.before = JSON.stringify(E.W); }
function commit(o = {}) {
  const prev = E.before; E.before = null; const now = JSON.stringify(E.W);
  if (prev == null || prev === now) { if (o.force) rebuild(); return; }
  E.undo.push(prev); if (E.undo.length > 300) E.undo.shift(); E.redo.length = 0;
  publish(); keepDraft(); rebuild(); ui.refresh();
}
function undo() { if (!E.undo.length) return; E.redo.push(JSON.stringify(E.W)); E.W = JSON.parse(E.undo.pop()); afterHistory(); }
function redo() { if (!E.redo.length) return; E.undo.push(JSON.stringify(E.W)); E.W = JSON.parse(E.redo.pop()); afterHistory(); }
function afterHistory() { publish(); keepDraft(); validSel(); rebuild(); ui.refresh(); }
/** Unsaved work survives a reload of the page (only while it differs from the file). */
function keepDraft() { try { const now = JSON.stringify(EDITS); if (now === E.saved) localStorage.removeItem(DRAFT); else localStorage.setItem(DRAFT, JSON.stringify({ t: Date.now(), edits: EDITS, file: E.saved })); } catch {} ui.dirty(); }

// ------------------------------------------------------------------------------------------------ opening a map
function instFor(def) {                // dungeon and raid rooms are built as the party sees them (fewer, harder monsters)
  const D = DUNGEON_OF.get(def.id); if (!D) return null;
  return { id: D.id, name: D.name, raid: D.kind === 'raid', level: D.level, rooms: D.rooms, i: D.rooms.indexOf(def.id), bossName: D.boss?.name, from: D.entrance || 'hh_square' };
}
async function open(id, o = {}) {
  const def = MAPS[MAP_IX.get(id)]; if (!def) { ui.msg('No map ' + id, 'bad'); return; }
  if (E.mode === 'play' && !o.follow) setMode('edit', true);
  E.id = id; E.def = def; E.inst = instFor(def);
  const raw = buildFor(def, { raw: true }); E.gen = snapGeo(raw); E.base = geoHash(raw); E.climb = raw.climb;
  E.W = clone(EDITS[id]) || { base: E.base }; E.stale = !!(EDITS[id] && EDITS[id].base && EDITS[id].base !== E.base);
  E.undo.length = 0; E.redo.length = 0; E.before = null; E.sel = null; E.hover = null; E.issues = null; ui.issues(); ui.msg('');
  try { history.replaceState(null, '', '?' + new URLSearchParams({ ...Object.fromEntries(new URLSearchParams(location.search)), map: id })); } catch {}
  if (!o.follow) { await rebuild(false); home(); } else await afterLoad();
  ui.refresh(); ui.palette();
}
/** The map rebuilt from its edit, as the game builds it: one build at a time, and any number of calls while one is
 * under way fold into a single next one. The view stays where it is (keep), or is left to the caller. */
let chain = Promise.resolve(), queued = null;
function rebuild(keep = true) {
  if (queued) { queued.keep = queued.keep && keep; return chain; }
  const job = queued = { keep };
  chain = chain.then(async () => {
    queued = null; E.loading = true; ui.busy(true); const cx = E.x, cy = E.y;
    try { await game.travel(E.id, null, E.inst); }
    catch (e) { console.error(e); ui.msg('Could not build ' + E.id + ': ' + (e.message || e), 'bad'); }
    E.loading = false; ui.busy(!!queued);
    if (job.keep) { E.x = cx; E.y = cy; }
    await afterLoad();
  });
  return chain;
}
async function afterLoad() {
  const M = G.map; if (!M) return;
  G.actors = G.actors.filter(a => a.kind !== 'hero' || a === G.player);           // (no passers-by while editing)
  E.anch = anchorsFor(M.geo, E.def);
  E.genSpawns = M.spawns.filter(s => !s.boss && !s.breach).map(s => ({ mob: s.mob, x: Math.round(s.x), y: s.y, ...(s.elite ? { elite: true } : {}) }));
  const b = M.spawns.find(s => s.boss); E.genBoss = b ? [Math.round(b.x), b.y] : null; E.bossName = b ? b.name || mobDef(b.mob)?.name : '';
  if (E.issues) runCheck(true);
  ui.refresh();
}
function home() {                       // the whole height of the map in view, at the entry (or the middle)
  const geo = G.map.geo, f = G.cam.fit; if (!f) return;
  E.u = clamp(f.viewH / Math.min(geo.h + 80, 1700), 0.12, 3);
  const vw = f.viewW / E.u, vh = f.viewH / E.u, P = G.player, side = 300 / G.cam.fit.cssZoom / E.u;
  E.x = clamp((P ? P.x : geo.w / 2) - (vw - side) / 2, -60, Math.max(-60, geo.w - vw + side + 60)); E.y = geo.h - vh + 20;
}
function fitAll() { const geo = G.map.geo, f = G.cam.fit; E.u = clamp(Math.min(f.viewW / (geo.w + 200), f.viewH / (geo.h + 120)), 0.06, 3); const vw = f.viewW / E.u, vh = f.viewH / E.u; E.x = geo.w / 2 - vw / 2; E.y = geo.h - vh + 20; }

// ------------------------------------------------------------------------------------------------ geometry helpers
/** Where a rope hangs from and down to, worked out as the game does (world/edits.js relink). */
function ropeEnds(g, r) {
  const P = g.plats; let top = P[r.t] || null;
  if (!top) { let td = 1e9; for (const p of P) { const dy = Math.abs(p.y - r.y1); if (dy >= 4) continue; const d = r.x < p.x1 ? p.x1 - r.x : r.x > p.x2 ? r.x - p.x2 : 0; if (d <= 120 && d + dy * 200 < td) { td = d + dy * 200; top = p; } } }
  let bot = null; for (const p of P) if (p !== top && r.x >= p.x1 && r.x <= p.x2 && p.y > r.y1 + 30 && (!bot || p.y < bot.y)) bot = p;
  return { top, bot, y1: top ? top.y : r.y1, y2: bot ? bot.y - (r.ladder ? 14 : 44) : r.y1 + 80 };
}
/** The surface a thing set down at (x, y) stands on: the first foothold under it (a little above counts). */
function surfaceAt(x, y, slack = 30) { let best = null; for (const p of snap().plats) if (x >= p.x1 && x <= p.x2 && p.y >= y - slack && (!best || p.y < best.y)) best = p; return best; }
function artBox(a) { const q = pieceById(a.id), w = q ? q.w : 200, h = a.cut != null ? Math.max(8, a.cut - a.y + 7) : q ? q.h : 120; return { x1: a.x, x2: a.x + w, y1: a.y, y2: a.y + h }; }
function artTreads(g, a) { const B = artBox(a), out = []; g.plats.forEach((p, i) => { if (p.art && p.x1 >= B.x1 - 6 && p.x2 <= B.x2 + 6 && p.y >= B.y1 - 6 && p.y <= B.y2 + 6) out.push(i); }); return out; }
function delPlat(g, i) {
  g.plats.splice(i, 1);
  g.ropes = g.ropes.filter(r => r.t !== i); for (const r of g.ropes) if (r.t > i) r.t--;
  for (const s of g.stairs || []) s.t = s.t.filter(k => k !== i).map(k => (k > i ? k - 1 : k)); g.stairs = (g.stairs || []).filter(s => s.t.length);
  if (g.top === i) g.top = -1; else if (g.top > i) g.top--;
}
/** A new ledge takes its look from the nearest ledge of the map (its role, what holds it up, which kit piece). */
function ledgeLike(g, x, y) {
  let best = null, bd = 1e18; for (const p of g.plats) { if (p.ground || p.art || p.small) continue; const d = Math.abs((p.x1 + p.x2) / 2 - x) + 3 * Math.abs(p.y - y); if (d < bd) { bd = d; best = p; } }
  const o = { ground: false, tier: 1, role: 'ledge', support: 'none' }; if (best) for (const k of ['tier', 'role', 'support', 'piece']) if (best[k] != null) o[k] = best[k];
  return o;
}

// ------------------------------------------------------------------------------------------------ what is where
const toS = (x, y) => [(x - G.cam.x) * G.cam.cssZoom, (y - G.cam.y) * G.cam.cssZoom];
const toW = (sx, sy) => [sx / G.cam.cssZoom + G.cam.x, sy / G.cam.cssZoom + G.cam.y];
function portals() { return (E.def.portals || []).map((po, i) => ({ po, i, key: portalKey(po, i), x: E.anch.portals[i]?.x, y: E.anch.portals[i]?.y, label: po.label || po.to || po.dungeon })); }
function npcs() { return (E.def.npcs || []).map((n, i) => ({ id: n.id, x: E.anch.npcs[i]?.x, y: E.anch.npcs[i]?.y, name: G.map.npcs.find(a => a.npcId === n.id)?.name || n.id })).filter(n => n.x != null); }
const spawns = () => E.W.spawns || E.genSpawns;
const bossAt = () => E.W.boss || E.genBoss;
function propsList() { const S = G.map && G.map.scene; if (!S) return []; const out = []; for (const L of ['back', 'mid', 'front']) for (const e of S.props[L]) if (e.key && e.B) out.push({ e, L }); return out; }
const findProp = (key) => propsList().find(q => q.e.key === key);
/** Where a marker stands now: [x, y] of an exit, a townsperson, a spawn or the boss. */
function markerAt(h) {
  if (h.k === 'portal') { const p = portals().find(q => q.key === h.key); return p && p.x != null ? [p.x, p.y] : null; }
  if (h.k === 'npc') { const n = npcs().find(q => q.id === h.id); return n ? [n.x, n.y] : null; }
  if (h.k === 'boss') return bossAt();
  if (h.k === 'spawn') { const s = spawns()[h.i]; return s ? [s.x, s.y] : null; }
  return null;
}

/** The thing under the pointer (screen px), the selection's own handles first. */
function pick(sx, sy) {
  const k = G.cam.cssZoom, [wx, wy] = toW(sx, sy), g = snap(), near = (ax, ay, r) => { const [px, py] = toS(ax, ay); return Math.hypot(px - sx, py - sy) <= r; };
  const S = E.sel;
  if (S && S.k === 'plat' && g.plats[S.i] && E.show.geo) { const p = g.plats[S.i]; if (near(p.x1, p.y, 9)) return { k: 'end', i: S.i, side: 1 }; if (near(p.x2, p.y, 9)) return { k: 'end', i: S.i, side: 2 }; }
  if (S && S.k === 'rope' && g.ropes[S.i] && E.show.geo) { const r = g.ropes[S.i], en = ropeEnds(g, r); if (near(r.x, en.y1, 9)) return { k: 'top', i: S.i }; }
  if (E.show.marks) {
    const b = bossAt(); if (b && E.def.boss && wx > b[0] - 60 && wx < b[0] + 60 && wy > b[1] - 150 && wy < b[1] + 4) return { k: 'boss' };
    for (const p of portals()) if (p.x != null && Math.abs(wx - p.x) < PORTAL_RX && wy > p.y - 110 && wy < p.y + 4) return { k: 'portal', i: p.i, key: p.key };
    for (const n of npcs()) if (Math.abs(wx - n.x) < 28 && wy > n.y - 112 && wy < n.y + 4) return { k: 'npc', id: n.id };
    const sp = spawns(); for (let i = sp.length - 1; i >= 0; i--) if (near(sp[i].x, sp[i].y - 22, 12)) return { k: 'spawn', i };
  }
  if (E.show.geo) {
    for (let i = 0; i < g.ropes.length; i++) { const r = g.ropes[i], en = ropeEnds(g, r), [px] = toS(r.x, 0); if (Math.abs(px - sx) <= 6 && wy >= en.y1 - 4 && wy <= en.y2 + 4) return { k: 'rope', i }; }
    let best = null, bd = 8; g.plats.forEach((p, i) => { if (wx < p.x1 - 3 / k || wx > p.x2 + 3 / k) return; const d = Math.abs((wy - p.y) * k); if (d < bd || (d === bd && best && !g.plats[best.i].art && p.art)) { bd = d; best = { k: 'plat', i }; } });
    if (best) { const p = g.plats[best.i]; if (p.art) { const ai = (g.arts || []).findIndex(a => { const B = artBox(a); return p.x1 >= B.x1 - 6 && p.x2 <= B.x2 + 6 && p.y >= B.y1 - 6 && p.y <= B.y2 + 6; }); if (ai >= 0) return { k: 'art', i: ai }; } return best; }
    for (let i = 0; i < (g.arts || []).length; i++) { const B = artBox(g.arts[i]); if (wx > B.x1 && wx < B.x2 && wy > B.y1 && wy < B.y2 && (E.sel?.k === 'art' || E.show.props)) return { k: 'art', i }; }
  }
  if (E.show.props || E.tool === 'prop' || E.sel?.k === 'prop') {
    let best = null, ba = 1e18; for (const { e, L } of propsList()) { const B = e.B; if (wx < B.x1 || wx > B.x2 || wy < B.y1 || wy > B.y2) continue; const a = (B.x2 - B.x1) * (B.y2 - B.y1) * (L === 'back' ? 1.5 : 1); if (a < ba) { ba = a; best = { k: 'prop', key: e.key }; } }
    if (best) return best;
  }
  return null;
}
const same = (a, b) => a && b && a.k === b.k && a.i === b.i && a.key === b.key && a.id === b.id && a.side === b.side;
function validSel() { const g = snap(), s = E.sel; if (!s) return; if ((s.k === 'plat' && !g.plats[s.i]) || (s.k === 'rope' && !g.ropes[s.i]) || (s.k === 'spawn' && !spawns()[s.i]) || (s.k === 'art' && !(g.arts || [])[s.i])) E.sel = null; }

// ------------------------------------------------------------------------------------------------ pointer
const snapV = (v, ev) => (ev.shiftKey ? Math.round(v / 10) * 10 : Math.round(v));
ov.addEventListener('contextmenu', (e) => e.preventDefault());
ov.addEventListener('pointerdown', (ev) => {
  if (E.mode !== 'edit' || !G.map) return;
  ov.setPointerCapture(ev.pointerId); document.activeElement?.blur?.();
  const [wx, wy] = toW(ev.offsetX, ev.offsetY);
  if (ev.button === 1 || ev.button === 2 || E.space) { E.drag = { pan: true, sx: ev.offsetX, sy: ev.offsetY, x: E.x, y: E.y }; ov.className = 'panning'; return; }
  if (ev.button !== 0) return;
  if (E.tool === 'ledge') { E.drag = { ledge: true, x0: snapV(wx, ev), y0: snapV(wy, ev), x1: snapV(wx, ev) }; return; }
  if (E.tool === 'rope') return addRope(wx, wy);
  if (E.tool === 'prop') return addProp(wx, wy, ev);
  if (E.tool === 'spawn') return addSpawn(wx, wy);
  const h = pick(ev.offsetX, ev.offsetY);
  if (!h) { E.sel = null; ui.refresh(); E.drag = { pan: true, sx: ev.offsetX, sy: ev.offsetY, x: E.x, y: E.y }; return; }
  if (h.k !== 'end' && h.k !== 'top') E.sel = h; ui.refresh();
  begin();
  const D = E.drag = { h, wx, wy, moved: false, g0: clone(E.W), ox: 0, oy: 0 };
  if (h.k === 'prop') { const q = findProp(h.key); if (q) D.p0 = [q.e.x, q.e.y]; }
  const m = markerAt(h); if (m) { D.ox = m[0] - wx; D.oy = m[1] - wy; }          // (a marker keeps the grip it was picked up by)
});
ov.addEventListener('pointermove', (ev) => {
  E.mx = ev.offsetX; E.my = ev.offsetY; const [wx, wy] = toW(ev.offsetX, ev.offsetY); E.wx = wx; E.wy = wy;
  const D = E.drag;
  if (!D) { E.hover = E.mode === 'edit' && E.tool === 'select' ? pick(ev.offsetX, ev.offsetY) : null; ov.className = E.space ? 'pan' : E.hover ? (E.hover.k === 'end' ? 'ew' : E.hover.k === 'top' ? 'ns' : 'move') : ''; return; }
  if (D.pan) { const k = G.cam.cssZoom; E.x = D.x - (ev.offsetX - D.sx) / k; E.y = D.y - (ev.offsetY - D.sy) / k; return; }
  if (D.ledge) { D.x1 = snapV(wx, ev); return; }
  const dx = snapV(wx - D.wx, ev), dy = snapV(wy - D.wy, ev); if (!D.moved && Math.abs(dx) + Math.abs(dy) < 2) return; D.moved = true;
  dragTo(D, dx, dy, wx, wy, ev);
});
ov.addEventListener('pointerup', (ev) => {
  const D = E.drag; E.drag = null; ov.className = E.space ? 'pan' : '';
  if (!D) return;
  if (D.pan) return;
  if (D.ledge) return addLedge(D, ev);
  if (!D.moved) { E.before = null; return; }
  if (D.bad) { E.W = D.g0; E.before = null; ui.msg(D.bad, 'bad'); rebuild(); return; }
  commit();
});
ov.addEventListener('wheel', (ev) => {
  ev.preventDefault(); if (E.mode !== 'edit') return;
  if (ev.shiftKey || Math.abs(ev.deltaX) > Math.abs(ev.deltaY)) { const k = G.cam.cssZoom; E.x += (ev.deltaX || ev.deltaY) / k; return; }
  const [wx, wy] = toW(ev.offsetX, ev.offsetY), f = Math.exp(-ev.deltaY * (ev.ctrlKey ? 0.01 : 0.0015));
  E.u = clamp(E.u * f, 0.08, 4); applyCam(); E.x = wx - ev.offsetX / G.cam.cssZoom; E.y = wy - ev.offsetY / G.cam.cssZoom;
}, { passive: false });

/** One drag step: D.g0 is the record as it was when the drag began, so every step starts again from there. */
function dragTo(D, dx, dy, wx, wy, ev) {
  const h = D.h; D.bad = null;
  if (h.k === 'plat' || h.k === 'end' || h.k === 'rope' || h.k === 'top' || h.k === 'art') {
    E.W.geo = clone(D.g0.geo || E.gen); const g = E.W.geo;
    if (h.k === 'plat') { const p = g.plats[h.i]; p.x1 += dx; p.x2 += dx; p.y += dy; for (const r of g.ropes) if (r.t === h.i) { r.x += dx; r.y1 = p.y; } }
    else if (h.k === 'end') { const p = g.plats[h.i]; if (h.side === 1) p.x1 = Math.min(p.x2 - 16, p.x1 + dx); else p.x2 = Math.max(p.x1 + 16, p.x2 + dx); for (const r of g.ropes) if (r.t === h.i && ropeEnds(g, r).top !== p) D.bad = 'A rope would be left with nothing to hang from'; }
    else if (h.k === 'art') { const a = g.arts[h.i], ts = artTreads(clone(D.g0.geo || E.gen), a); a.x += dx; a.y += dy; if (a.cut != null) a.cut += dy; for (const i of ts) { g.plats[i].x1 += dx; g.plats[i].x2 += dx; g.plats[i].y += dy; } for (const r of g.ropes) if (ts.includes(r.t)) { r.x += dx; r.y1 = g.plats[r.t].y; } }
    else if (h.k === 'rope') { const r = g.ropes[h.i], top = g.plats[r.t]; r.x += dx; if (top && (r.x < top.x1 - 120 || r.x > top.x2 + 120)) D.bad = 'A rope hangs from a ledge (or just off its end)'; }
    else if (h.k === 'top') { const r = g.ropes[h.i]; let best = -1, bd = 1e9; g.plats.forEach((p, i) => { const d = r.x < p.x1 ? p.x1 - r.x : r.x > p.x2 ? r.x - p.x2 : 0; const s = d + Math.abs(p.y - wy) * 2; if (d <= 120 && s < bd && Math.abs(p.y - wy) * G.cam.cssZoom < 40) { bd = s; best = i; } }); if (best >= 0) { r.t = best; r.y1 = g.plats[best].y; } else D.bad = 'Drop the rope\'s top on a ledge'; }
    return;
  }
  if (h.k === 'prop') {          // (the piece itself moves on screen at once; the rebuild on release confirms it)
    const q = findProp(h.key); if (!q || !D.p0) return; const e = q.e, nx = D.p0[0] + dx, ny = D.p0[1] + dy, mx = nx - e.x, my = ny - e.y;
    e.x = nx; e.y = ny; e.B = { x1: e.B.x1 + mx, x2: e.B.x2 + mx, y1: e.B.y1 + my, y2: e.B.y2 + my }; if (e.lt) { e.lt.x += mx; e.lt.y += my; }
    E.W = clone(D.g0); setPropPos(h.key, nx, ny, e.flip); return;
  }
  // markers stand on the foothold under the pointer
  const x = Math.round(wx + D.ox), p = surfaceAt(x, wy + D.oy); E.W = clone(D.g0);
  if (!p) { D.bad = 'Nothing to stand on there'; D.at = [x, wy]; return; }
  D.at = [x, p.y];
  if (h.k === 'portal') (E.W.portals = E.W.portals || {})[h.key] = [x, p.y];
  else if (h.k === 'npc') (E.W.npcs = E.W.npcs || {})[h.id] = [x, p.y];
  else if (h.k === 'boss') E.W.boss = [x, p.y];
  else if (h.k === 'spawn') { const s = ownSpawns()[h.i]; s.x = x; s.y = p.y; }
}
function setPropPos(key, x, y, flip) {
  const P = ownProps(); x = Math.round(x); y = Math.round(y);
  if (key.startsWith('add:')) { const a = P.add[+key.slice(4)]; if (a) { a.x = x; a.y = y; a.flip = !!flip; } }
  else P.move[key] = [x, y, flip ? 1 : 0];
}

// ------------------------------------------------------------------------------------------------ tools
function addLedge(D, ev) {
  const x1 = Math.min(D.x0, D.x1), x2 = Math.max(D.x0, D.x1); if (x2 - x1 < 20) { ui.msg('Drag across to draw a ledge'); return; }
  begin(); const g = ownGeo(), p = { x1, x2, y: D.y0, ...ledgeLike(g, (x1 + x2) / 2, D.y0) }; g.plats.push(p);
  E.sel = { k: 'plat', i: g.plats.length - 1 }; if (!ev.altKey) setTool('select'); commit();
}
function addRope(wx, wy) {
  const g = snap(), k = G.cam.cssZoom; let best = -1, bd = 14;
  g.plats.forEach((p, i) => { if (wx < p.x1 - 2 || wx > p.x2 + 2) return; const d = Math.abs(p.y - wy) * k; if (d < bd) { bd = d; best = i; } });
  if (best < 0) { ui.msg('Click on a ledge to hang a rope from it'); return; }
  begin(); const G2 = ownGeo(), p = G2.plats[best], r = { x: Math.round(wx), y1: p.y, t: best }; if (E.climb === 'ladder' || G2.ropes.some(q => q.ladder)) r.ladder = true;
  if (!ropeEnds(G2, r).bot) { E.before = null; ui.msg('Nothing under that point for the rope to reach', 'bad'); return; }
  G2.ropes.push(r); E.sel = { k: 'rope', i: G2.ropes.length - 1 }; commit();
}
function addProp(wx, wy, ev) {
  const d = E.palRef && G.map.scene.palette.get(E.palRef); if (!d) { ui.msg('Pick a piece in the list on the left first'); return; }
  const wall = d.on === 'wall' || d.tag === 'hanging' || d.tag === 'wall', layer = d.layer === 'front' ? 'mid' : d.layer || 'mid';
  let y = Math.round(wy); if (!wall) { const p = surfaceAt(wx, wy); if (!p) { ui.msg('Nothing to stand it on there', 'bad'); return; } y = p.y + (layer === 'back' ? -3 : 2); }
  begin(); const P = ownProps(); P.add.push({ ref: E.palRef, layer, x: Math.round(wx), y, flip: ev.shiftKey ? 1 : 0 }); E.sel = { k: 'prop', key: 'add:' + (P.add.length - 1) }; commit();
}
function addSpawn(wx, wy) {
  if (E.def.special === 'breach') { ui.msg('The Breach throws the whole bestiary at you: its spawns are not set by hand', 'bad'); return; }
  const mob = E.palMob; if (!mob) { ui.msg('Pick a monster in the list on the left first'); return; }
  const p = surfaceAt(wx, wy); if (!p) { ui.msg('Nothing to stand on there', 'bad'); return; }
  begin(); const S = ownSpawns(); S.push({ mob, x: Math.round(wx), y: p.y }); E.sel = { k: 'spawn', i: S.length - 1 }; commit();
}
function delSel() {
  const s = E.sel; if (!s) return; begin();
  if (s.k === 'plat') { const g = ownGeo(); if (g.plats[s.i].ground && g.plats.filter(p => p.ground).length < 2) { E.before = null; ui.msg('The map needs some ground', 'bad'); return; } delPlat(g, s.i); }
  else if (s.k === 'rope') ownGeo().ropes.splice(s.i, 1);
  else if (s.k === 'art') { const g = ownGeo(), ts = artTreads(g, g.arts[s.i]).sort((a, b) => b - a); g.arts.splice(s.i, 1); for (const i of ts) delPlat(g, i); }
  else if (s.k === 'spawn') ownSpawns().splice(s.i, 1);
  else if (s.k === 'prop') { const P = ownProps(); if (s.key.startsWith('add:')) P.add.splice(+s.key.slice(4), 1); else { P.del.push(s.key); delete P.move[s.key]; } }
  else if (s.k === 'portal' || s.k === 'npc' || s.k === 'boss') { E.before = null; return resetSel(); }
  E.sel = null; commit();
}
function resetSel() {
  const s = E.sel; if (!s) return; begin();
  if (s.k === 'portal' && E.W.portals) delete E.W.portals[s.key];
  if (s.k === 'npc' && E.W.npcs) delete E.W.npcs[s.id];
  if (s.k === 'boss') delete E.W.boss;
  if (s.k === 'prop' && !s.key.startsWith('add:') && E.W.props?.move) delete E.W.props.move[s.key];
  commit();
}
function dupSel() {
  const s = E.sel; if (!s) return; begin();
  if (s.k === 'plat') { const g = ownGeo(), p = { ...g.plats[s.i], y: g.plats[s.i].y - 150 }; delete p.art; g.plats.push(p); E.sel = { k: 'plat', i: g.plats.length - 1 }; }
  else if (s.k === 'spawn') { const S = ownSpawns(), o = { ...S[s.i], x: S[s.i].x + 70 }; delete o.elite; S.push(o); E.sel = { k: 'spawn', i: S.length - 1 }; }
  else if (s.k === 'prop') { const q = findProp(s.key); if (q) { const P = ownProps(), L = q.L; P.add.push({ ref: refOf(q.e.d), layer: L, x: Math.round(q.e.x + (q.e.B.x2 - q.e.B.x1) + 10), y: Math.round(q.e.y), flip: q.e.flip ? 1 : 0 }); E.sel = { k: 'prop', key: 'add:' + (P.add.length - 1) }; } }
  else { E.before = null; return; }
  commit();
}
/** Arrow keys: the selection by a unit (or ten); a burst of presses is one undo step and one rebuild. */
function nudge(dx, dy) {
  const s = E.sel; if (!s) { const k = G.cam.cssZoom; E.x += dx * 40 / k; E.y += dy * 40 / k; return; }
  if (s.k === 'art' && E.loading) return;
  if (E.before == null) begin();
  const D = { h: s, wx: 0, wy: 0, g0: clone(E.W), ox: 0, oy: 0 };
  if (s.k === 'prop') { const q = findProp(s.key); if (!q) return; D.p0 = [q.e.x, q.e.y]; dragTo(D, dx, dy); }
  else { const m = markerAt(s); if (m) { if (dy) return ui.msg('Drag a marker to put it on another foothold'); dragTo(D, dx, 0, m[0] + dx, m[1] - 6); } else dragTo(D, dx, dy); }
  if (D.bad) { E.W = D.g0; ui.msg(D.bad, 'bad'); return; }
  clearTimeout(E.nudgeTimer); E.nudgeTimer = setTimeout(() => commit(), 350);
}
function flipSel() { const s = E.sel; if (!s || s.k !== 'prop') return; const q = findProp(s.key); if (!q) return; begin(); setPropPos(s.key, q.e.x, q.e.y, !q.e.flip); commit(); }

// ------------------------------------------------------------------------------------------------ keys
addEventListener('keydown', (ev) => {
  const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '');
  const ctl = ev.ctrlKey || ev.metaKey, k = ev.key.toLowerCase();
  if (ctl && k === 's') { ev.preventDefault(); save(); return; }
  if (typing) { if (ev.key === 'Escape') document.activeElement.blur(); return; }
  if (E.mode === 'play') { if (ev.key === 'Escape' || (k === 'p' && !ctl)) { ev.preventDefault(); setMode('edit'); } return; }
  if (ctl && k === 'z') { ev.preventDefault(); ev.shiftKey ? redo() : undo(); return; }
  if (ctl && k === 'y') { ev.preventDefault(); redo(); return; }
  if (ctl && k === 'd') { ev.preventDefault(); dupSel(); return; }
  if (ctl) return;
  if (ev.code === 'Space') { ev.preventDefault(); E.space = true; if (!E.drag) ov.className = 'pan'; return; }
  const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key];
  if (arrows) { ev.preventDefault(); const m = ev.shiftKey ? 10 : 1; nudge(arrows[0] * m, arrows[1] * m); return; }
  const tools = { v: 'select', l: 'ledge', r: 'rope', o: 'prop', m: 'spawn' };
  if (tools[k]) { setTool(tools[k]); return; }
  if (k === 'delete' || k === 'backspace') { ev.preventDefault(); delSel(); return; }
  if (k === 'escape') { if (E.drag && !E.drag.pan) { E.W = E.drag.g0 || E.W; E.drag = null; E.before = null; rebuild(); } else { E.sel = null; setTool('select'); ui.refresh(); } $('#helpBox').hidden = true; return; }
  if (k === 'p') { setMode('play'); return; }
  if (k === 'c') { runCheck(); return; }
  if (k === 'f') { flipSel(); return; }
  if (k === 'h') { home(); return; }
  if (k === 'a') { fitAll(); return; }
  if (k === '[') { step(-1); return; }
  if (k === ']') { step(1); return; }
  if (k === '?' || k === '/') { $('#helpBox').hidden = !$('#helpBox').hidden; return; }
});
addEventListener('keyup', (ev) => { if (ev.code === 'Space') { E.space = false; if (!E.drag) ov.className = ''; } });
addEventListener('blur', () => { E.space = false; });
const step = (d) => { const i = MAP_IX.get(E.id) + d; if (MAPS[i]) open(MAPS[i].id); };

// ------------------------------------------------------------------------------------------------ play
function setMode(m, quiet) {
  if (m === E.mode) return;
  if (m === 'play') {
    if (E.loading) return;
    E.mode = 'play'; document.body.classList.add('play'); E.sel = null; E.hover = null; ui.refresh();
    const P = G.player, geo = G.map.geo, cx = clamp(E.x + G.cam.viewW / 2, 60, geo.w - 60);
    P.body.place(geo, cx, E.y + G.cam.viewH * 0.45); P.hp = P.maxHp; P.dead = false; P.alpha = 1; P.inv = 1.5;
    for (const k in down) down[k] = false; game.applyZoom(); G.cam.x = P.x - G.cam.viewW / 2; G.cam.y = P.y - G.cam.viewH * 0.64; game.clampCam();
    ui.msg('Playing — arrows / WASD to move, Space to jump, Up at an exit to go through. P or Esc: back to editing');
  } else {
    E.mode = 'edit'; document.body.classList.remove('play');
    const c = G.cam; E.u = c.fit ? c.zoom / c.fit.zoom : E.u; E.x = c.x; E.y = c.y; G.auto = false;
    if (!quiet) rebuild();
    ui.msg('');
  }
}

// ------------------------------------------------------------------------------------------------ check
function runCheck(quiet) {
  const M = G.map; if (!M) return;
  const geo = M.geo, nav = buildNav(geo), A = anchorsFor(geo, E.def), S = spawnPlan(geo, E.def, A, { breach: E.def.special === 'breach' });
  const r = navCheck(geo, E.def, nav, A, S), unheld = M.scene?.sup?.unheld || 0;
  E.issues = { ...r, unheld }; ui.issues(); if (!quiet) ui.msg(r.errs.length ? r.errs.length + ' problem(s): see the list on the right' : 'Layout checks pass', r.errs.length ? 'bad' : 'ok');
}

// ------------------------------------------------------------------------------------------------ save
function fmtEdits() {
  const ids = Object.keys(EDITS).sort((a, b) => (MAP_IX.get(a) ?? 1e9) - (MAP_IX.get(b) ?? 1e9) || a.localeCompare(b));
  const J = JSON.stringify, rows = (arr, ind) => '[\n' + arr.map(x => ind + '  ' + J(x)).join(',\n') + '\n' + ind + ']';
  const map = (e) => { const out = []; for (const [k, v] of Object.entries(e)) {
    if (k === 'geo') { const g = Object.entries(v).map(([gk, gv]) => (Array.isArray(gv) && gv.length && typeof gv[0] === 'object' ? `      ${J(gk)}: ${rows(gv, '      ')}` : `      ${J(gk)}: ${J(gv)}`)); out.push(`    "geo": {\n${g.join(',\n')}\n    }`); }
    else if (k === 'spawns') out.push(`    "spawns": ${rows(v, '    ')}`);
    else if (k === 'props') { const g = Object.entries(v).map(([pk, pv]) => (pk === 'move' ? `      "move": {\n${Object.entries(pv).map(([mk, mv]) => `        ${J(mk)}: ${J(mv)}`).join(',\n')}\n      }` : `      ${J(pk)}: ${rows(pv, '      ')}`)); out.push(`    "props": {\n${g.join(',\n')}\n    }`); }
    else out.push(`    ${J(k)}: ${J(v)}`); } return '{\n' + out.join(',\n') + '\n  }'; };
  return `// Hand edits to the generated maps, made in the level editor (editor.html) and written here by it (Save with
// \`node tools/editor_server.mjs\`, or Export and replace this file). One entry per map id; the format is in
// src/world/edits.js. A map without an entry is exactly what the generator makes. Edit maps in the editor, not here.
export const EDITS = {
${ids.map(id => `  ${J(id)}: ${map(EDITS[id])}`).join(',\n')}${ids.length ? '\n' : ''}};
`;
}
async function save() {
  const text = fmtEdits();
  if (E.canSave) {
    try { const r = await fetch('__editor/edits', { method: 'PUT', body: text, headers: { 'content-type': 'text/javascript' } }); if (!r.ok) throw new Error(await r.text()); E.saved = JSON.stringify(EDITS); keepDraft(); $('#notice').hidden = true; ui.msg('Saved src/data/edits.js (' + Object.keys(EDITS).length + ' map' + (Object.keys(EDITS).length === 1 ? '' : 's') + ' with edits). Commit it to keep it.', 'ok'); return; }
    catch (e) { ui.msg('Save failed: ' + (e.message || e) + ' — downloading instead', 'bad'); }
  }
  download(text); ui.msg('Downloaded edits.js: put it in src/data/ (or run node tools/editor_server.mjs to save in place)');
}
function download(text) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/javascript' })); a.download = 'edits.js'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }

// ------------------------------------------------------------------------------------------------ drawing
function applyCam() {
  const c = G.cam, f = c.fit; if (!f) return;
  c.zoom = f.zoom * E.u; c.cssZoom = f.cssZoom * E.u; c.viewW = f.viewW / E.u; c.viewH = f.viewH / E.u; c.x = E.x; c.y = E.y; c.shake = 0;
}
const COL = { ground: '#ff7a1a', ledge: '#ffa53a', small: '#ffd84a', art: '#c9b9a0', rope: '#2aa8ff', bad: '#ff4b40', sel: '#ffffff', hov: '#ffe7b0', portal: '#c050ff', npc: '#5ee08a', spawn: '#ff5a4a', elite: '#ffc040', boss: '#ff2a2a', prop: 'rgba(120,230,255,.55)' };
function drawOverlay() {
  const W = ov.width / E.dpr, H = ov.height / E.dpr; og.setTransform(E.dpr, 0, 0, E.dpr, 0, 0); og.clearRect(0, 0, W, H);
  if (!G.map || !E.W) return;
  if (E.mode === 'play') return;
  if (E.show.dim) { og.fillStyle = 'rgba(0,0,0,.55)'; og.fillRect(0, 0, W, H); }
  const k = G.cam.cssZoom, g = snap(), S = E.sel, Hv = E.hover, isSel = (h) => same(h, S), isHov = (h) => same(h, Hv);
  const line = (x1, y1, x2, y2, c, w = 2, dash) => { const [a, b] = toS(x1, y1), [c2, d] = toS(x2, y2); og.strokeStyle = c; og.lineWidth = w; og.setLineDash(dash || []); og.beginPath(); og.moveTo(a, b); og.lineTo(c2, d); og.stroke(); og.setLineDash([]); };
  const dot = (x, y, r, c, fill = true) => { const [a, b] = toS(x, y); og.beginPath(); og.arc(a, b, r, 0, Math.PI * 2); if (fill) { og.fillStyle = c; og.fill(); } og.strokeStyle = fill ? 'rgba(0,0,0,.8)' : c; og.lineWidth = fill ? 1.5 : 2; og.stroke(); };
  const text = (s, x, y, c = '#fff', al = 'center', px = 12) => { const [a, b] = toS(x, y); og.font = `600 ${px}px system-ui,sans-serif`; og.textAlign = al; og.textBaseline = 'bottom'; og.lineWidth = 3; og.strokeStyle = 'rgba(0,0,0,.85)'; og.strokeText(s, a, b); og.fillStyle = c; og.fillText(s, a, b); };
  const rect = (x1, y1, x2, y2, c, w = 1.5, dash, fill) => { const [a, b] = toS(x1, y1), [c2, d] = toS(x2, y2); if (fill) { og.fillStyle = fill; og.fillRect(a, b, c2 - a, d - b); } og.strokeStyle = c; og.lineWidth = w; og.setLineDash(dash || []); og.strokeRect(a, b, c2 - a, d - b); og.setLineDash([]); };
  // the map's ends
  line(EDGE, -400, EDGE, g.plats.reduce((m, p) => Math.max(m, p.y), 0) + 300, 'rgba(255,255,255,.25)', 1, [6, 6]); line(g.w - EDGE, -400, g.w - EDGE, g.plats.reduce((m, p) => Math.max(m, p.y), 0) + 300, 'rgba(255,255,255,.25)', 1, [6, 6]);
  // set dressing
  const showP = E.show.props || E.tool === 'prop';
  for (const { e } of propsList()) { const h = { k: 'prop', key: e.key }, s = isSel(h), hv = isHov(h); if (!showP && !s && !hv) continue; const B = e.B; rect(B.x1, B.y1, B.x2, B.y2, s ? COL.sel : hv ? COL.hov : COL.prop, s ? 2 : 1, s || hv ? null : [3, 3]); if (s || hv) text((e.d.tag || 'prop') + (e.key.startsWith('add:') ? ' (added)' : (E.W.props?.move?.[e.key] ? ' (moved)' : '')), (B.x1 + B.x2) / 2, B.y1 - 2, s ? '#fff' : COL.hov, 'center', 11); }
  if (E.show.geo) {
    // art pieces (a sagging bridge, a stair, a lift: their treads move with them)
    (g.arts || []).forEach((a, i) => { const h = { k: 'art', i }, B = artBox(a); if (isSel(h) || isHov(h)) { rect(B.x1, B.y1, B.x2, B.y2, isSel(h) ? COL.sel : COL.hov, 1.5, [5, 4]); text('art piece ' + a.id, (B.x1 + B.x2) / 2, B.y1 - 3, '#fff', 'center', 11); } });
    // footholds: ground orange (and its cliff sides), ledges amber, stepping blocks yellow, art treads grey
    const foot = (p, x) => { let y = null; for (const q of g.plats) if (q !== p && q.ground && x >= q.x1 && x <= q.x2 && (y == null || q.y < y)) y = q.y; return y; };
    g.plats.forEach((p, i) => {
      const h = { k: 'plat', i }, s = isSel(h) || (S?.k === 'art' && artTreads(g, g.arts[S.i] || {}).includes(i)), hv = isHov(h) || (Hv?.k === 'end' && Hv.i === i) || (Hv?.k === 'art' && artTreads(g, g.arts[Hv.i] || {}).includes(i));
      const c = s ? COL.sel : hv ? COL.hov : p.art ? COL.art : p.ground ? COL.ground : p.small ? COL.small : COL.ledge;
      line(p.x1, p.y, p.x2, p.y, c, s ? 4 : p.ground ? 3.5 : 3, p.art && !s ? [6, 4] : null);
      if (p.ground) for (const [x, d] of [[p.x1, -2], [p.x2, 2]]) { const y = foot(p, x + d); if (y != null && y > p.y) line(x, p.y, x, y, c, 1.5, [3, 3]); }
      if (s && !p.art) { for (const x of [p.x1, p.x2]) { const [a, b] = toS(x, p.y); og.fillStyle = '#fff'; og.fillRect(a - 5, b - 5, 10, 10); og.strokeStyle = '#000'; og.lineWidth = 1; og.strokeRect(a - 5, b - 5, 10, 10); } }
      if (s || hv) text(`${p.ground ? 'ground' : p.role || 'ledge'}${p.small ? ' (block)' : ''}  ${p.x1}–${p.x2}  y ${p.y}`, (p.x1 + p.x2) / 2, p.y - 6, s ? '#fff' : COL.hov, 'center', 11);
    });
    // ropes and ladders (red: nothing to hang from, or nothing under them)
    g.ropes.forEach((r, i) => {
      const h = { k: 'rope', i }, s = isSel(h) || (Hv?.k === 'top' && Hv.i === i), hv = isHov(h), en = ropeEnds(g, r), ok = en.top && en.bot, c = s ? COL.sel : hv ? COL.hov : ok ? COL.rope : COL.bad;
      if (r.ladder) { line(r.x - 7 / k * 1.6, en.y1, r.x - 7 / k * 1.6, en.y2, c, 2); line(r.x + 7 / k * 1.6, en.y1, r.x + 7 / k * 1.6, en.y2, c, 2); } else line(r.x, en.y1, r.x, en.y2, c, 3);
      if (s) dot(r.x, en.y1, 6, '#fff');
      if (!ok) text(!en.top ? 'rope: nothing to hang from' : 'rope: nothing below', r.x, en.y1 - 4, COL.bad, 'center', 11);
    });
  }
  if (E.show.marks) {
    // exits
    for (const p of portals()) { if (p.x == null) continue; const h = { k: 'portal', i: p.i, key: p.key }, live = E.drag && same(E.drag.h, h) && E.drag.at, x = live ? E.drag.at[0] : p.x, y = live ? E.drag.at[1] : p.y, s = isSel(h), hv = isHov(h); rect(x - PORTAL_RX, y - 110, x + PORTAL_RX, y, s ? COL.sel : hv ? COL.hov : COL.portal, s ? 2.5 : 2, null, 'rgba(192,80,255,.10)'); text('⇄ ' + p.label + (E.W.portals?.[p.key] ? ' (moved)' : ''), x, y - 112, s ? '#fff' : '#e3b8ff'); }
    // townsfolk
    for (const n of npcs()) { const h = { k: 'npc', id: n.id }, live = E.drag && same(E.drag.h, h) && E.drag.at, x = live ? E.drag.at[0] : n.x, y = live ? E.drag.at[1] : n.y, s = isSel(h), hv = isHov(h); rect(x - 26, y - 112, x + 26, y, s ? COL.sel : hv ? COL.hov : COL.npc, s ? 2.5 : 1.5, null, 'rgba(94,224,138,.10)'); text(n.name + (E.W.npcs?.[n.id] ? ' (moved)' : ''), x, y - 114, s ? '#fff' : '#b9f5cf', 'center', 11); }
    // spawns
    spawns().forEach((sp, i) => { const h = { k: 'spawn', i }, s = isSel(h), hv = isHov(h); dot(sp.x, sp.y - 22, sp.elite ? 10 : 8, s ? COL.sel : hv ? COL.hov : sp.elite ? COL.elite : COL.spawn); line(sp.x, sp.y - 14, sp.x, sp.y, s ? '#fff' : 'rgba(255,90,74,.8)', 1.5); if (s || hv || k >= 0.9) text((sp.elite ? '★ ' : '') + (mobDef(sp.mob)?.name || sp.mob), sp.x, sp.y - 33, s ? '#fff' : sp.elite ? '#ffd27a' : '#ffb1a8', 'center', 10); });
    // the boss
    const b = bossAt(); if (b && E.def.boss) { const h = { k: 'boss' }, live = E.drag && same(E.drag.h, h) && E.drag.at, x = live ? E.drag.at[0] : b[0], y = live ? E.drag.at[1] : b[1], s = isSel(h), hv = isHov(h); rect(x - 60, y - 150, x + 60, y, s ? COL.sel : hv ? COL.hov : COL.boss, s ? 3 : 2, [8, 4], 'rgba(255,40,40,.08)'); text('☠ ' + (E.bossName || 'boss') + (E.W.boss ? ' (moved)' : ''), x, y - 152, s ? '#fff' : '#ff9a90'); }
  }
  // the problems the check found
  if (E.issues) for (const q of E.issues.errs) if (q.x != null) { dot(q.x, q.y - 40, 14, COL.bad, false); text('!', q.x, q.y - 32, COL.bad, 'center', 16); }
  // what a tool is about to do
  const D = E.drag;
  if (D && D.ledge) { const x1 = Math.min(D.x0, D.x1), x2 = Math.max(D.x0, D.x1); line(x1, D.y0, x2, D.y0, '#fff', 4, [8, 4]); text(`${x2 - x1} wide, y ${D.y0}`, (x1 + x2) / 2, D.y0 - 6); }
  if (D && D.bad && D.at) { dot(D.at[0], D.at[1] - 20, 9, COL.bad); }
  if (!D && E.mode === 'edit') {
    if (E.tool === 'ledge') { const [x, y] = [Math.round(E.wx), Math.round(E.wy)]; line(x - 40, y, x + 40, y, 'rgba(255,255,255,.6)', 2, [4, 4]); }
    if (E.tool === 'rope' || E.tool === 'spawn' || E.tool === 'prop') { const p = E.tool === 'rope' ? null : surfaceAt(E.wx, E.wy); if (p) dot(E.wx, p.y, 5, '#fff'); else if (E.tool === 'rope') line(E.wx, E.wy, E.wx, E.wy + 60, 'rgba(255,255,255,.6)', 2, [4, 4]); }
  }
}

// ------------------------------------------------------------------------------------------------ the panels
const ui = {
  msg(t, kind = '') { const m = $('#msg'); m.textContent = t || ''; m.className = kind; clearTimeout(ui._mt); if (t && kind !== 'bad') ui._mt = setTimeout(() => { if (m.textContent === t) m.textContent = ''; }, 6000); },
  busy(on) { $('#busy').hidden = !on; },
  dirty() { const d = JSON.stringify(EDITS) !== E.saved; $('#save').textContent = d ? 'Save •' : 'Save'; $('#save').title = d ? 'Unsaved edits — write src/data/edits.js (Ctrl+S)' : 'Nothing new to save (Ctrl+S)'; ui.edited(); },
  edited() {
    const s = $('#edited'), ids = Object.keys(EDITS).sort((a, b) => (MAP_IX.get(a) ?? 0) - (MAP_IX.get(b) ?? 0));
    s.innerHTML = `<option value="">Edited maps (${ids.length})</option>` + ids.map(id => `<option value="${esc(id)}">${esc(id)} — ${esc(MAPS[MAP_IX.get(id)]?.name || '?')}</option>`).join(''); s.value = '';
  },
  refresh() {
    if (!E.def) return;
    $('#undo').disabled = !E.undo.length; $('#redo').disabled = !E.redo.length;
    for (const b of document.querySelectorAll('[data-tool]')) b.classList.toggle('on', b.dataset.tool === E.tool);
    $('#play').classList.toggle('on', E.mode === 'play'); $('#play').firstChild.textContent = E.mode === 'play' ? 'Stop ' : 'Play ';
    $('#mapq').value = E.id; $('#pal').hidden = !(E.tool === 'prop' || E.tool === 'spawn') || E.mode === 'play';
    ui.inspector();
  },
  inspector() {
    const el = $('#insp'), s = E.sel, g = snap(), d = E.def, area = AREAS[d.area];
    const row = (label, html) => `<div class="row"><span>${label}</span>${html}</div>`;
    const num = (id, v) => `<input type="number" data-f="${id}" value="${v}">`, chk = (id, v) => `<input type="checkbox" data-f="${id}" ${v ? 'checked' : ''}>`;
    let h = '';
    if (!s) {
      const ed = cleaned(E.W) || {}, bits = [];
      if (ed.geo) bits.push('layout'); if (ed.portals) bits.push(Object.keys(ed.portals).length + ' exit(s)'); if (ed.npcs) bits.push(Object.keys(ed.npcs).length + ' townsfolk'); if (ed.spawns) bits.push('spawns'); if (ed.boss) bits.push('boss spot');
      if (ed.props) { const p = ed.props; if (p.add) bits.push(p.add.length + ' added prop(s)'); if (p.move) bits.push(Object.keys(p.move).length + ' moved prop(s)'); if (p.del) bits.push(p.del.length + ' removed prop(s)'); }
      h += `<h3>${esc(d.name)}</h3><p>${esc(d.id)} · ${esc(d.kind)} · ${esc(d.shape || '')} · ${esc(area?.name || d.area)}</p>`;
      h += `<p>${g.w} wide · ${g.plats.length} footholds · ${g.ropes.length} ${E.climb === 'ladder' ? 'ladders' : 'ropes'} · ${spawns().length} spawns · level ${d.level || area?.level?.[0] || '?'}</p>`;
      h += `<p>theme <span class="tag">${esc(d.theme || area?.theme || '')}</span>${E.inst ? ` room ${E.inst.i + 1} of <span class="tag">${esc(E.inst.name)}</span>` : ''}</p>`;
      h += `<h4>Edits on this map</h4><p>${bits.length ? bits.map(b => `<span class="tag">${b}</span>`).join(' ') : 'None: this is the generator\'s map.'}</p>`;
      if (E.stale) h += `<p class="warn">⚠ The generator (or this map's recipe in world.js) has changed since these edits were made. They still apply; look the map over.</p>`;
      h += `<div class="btns">${E.W.props?.del?.length ? '<button data-a="restoreProps">Restore removed props</button>' : ''}${E.W.spawns ? '<button data-a="resetSpawns">Generated spawns</button>' : ''}${E.W.geo ? '<button data-a="resetGeo">Generated layout</button>' : ''}${bits.length ? '<button data-a="resetMap">Reset whole map</button>' : ''}</div>`;
      h += `<h4>Select</h4><p>Click a line, marker or (with Props on) a piece of dressing. Drag to move; drag a ledge's end squares to stretch it; drag a rope's top dot onto another ledge. Del removes, Ctrl+D copies, arrows nudge (Shift ×10). Press ? for all keys.</p>`;
    } else if (s.k === 'plat') {
      const p = g.plats[s.i]; if (!p) return (el.innerHTML = '');
      h += `<h3>${p.ground ? 'Ground' : p.small ? 'Stepping block' : 'Ledge'} #${s.i}</h3>`;
      h += row('x from', num('x1', p.x1)) + row('x to', num('x2', p.x2)) + row('y', num('y', p.y)) + row('width', `<span>${p.x2 - p.x1}</span>`);
      h += row('ground', chk('ground', p.ground)) + row('block', chk('small', p.small) + '<small>a solid step from the floor</small>');
      if (!p.ground) h += row('held by', `<select data-f="support">${['none', 'columns', 'arches', 'solid', 'chains', 'posts'].concat(p.support && !['none', 'columns', 'arches', 'solid', 'chains', 'posts'].includes(p.support) ? [p.support] : []).map(v => `<option ${v === (p.support || 'none') ? 'selected' : ''}>${v}</option>`).join('')}</select>`);
      h += row('role', `<input data-f="role" value="${esc(p.role || '')}">`) + row('tier', num('tier', p.tier ?? 0));
      if (p.art) h += `<p class="warn">A tread of an art piece (bridge, stair, lift): move the whole piece by dragging its art.</p>`;
      h += `<div class="btns"><button data-a="dup">Copy above (Ctrl+D)</button><button data-a="del">Delete (Del)</button></div>`;
    } else if (s.k === 'rope') {
      const r = g.ropes[s.i]; if (!r) return (el.innerHTML = ''); const en = ropeEnds(g, r);
      h += `<h3>${r.ladder ? 'Ladder' : 'Rope'} #${s.i}</h3>` + row('x', num('rx', r.x)) + row('from y', `<span>${en.y1}</span>`) + row('down to', `<span>${en.bot ? en.y2 : '—'}</span>`) + row('ladder', chk('ladder', r.ladder));
      h += `<p>Drag the dot at its top onto another ledge to hang it from that one. It always reaches down to what is under it.</p><p>One kind of climb a map: the art follows the map (${esc(E.climb)}), whatever this box says.</p>`;
      h += `<div class="btns"><button data-a="del">Delete (Del)</button></div>`;
    } else if (s.k === 'art') {
      const a = (g.arts || [])[s.i]; if (!a) return (el.innerHTML = '');
      h += `<h3>Art piece</h3><p><span class="tag">${esc(a.id)}</span> ${esc(a.piece || '')}</p>` + row('x', `<span>${a.x}</span>`) + row('y', `<span>${a.y}</span>`) + `<p>Its treads move with it. Its timbers are drawn as the kit made them.</p><div class="btns"><button data-a="del">Delete piece and treads</button></div>`;
    } else if (s.k === 'portal') {
      const p = portals().find(q => q.key === s.key); h += `<h3>Exit</h3><p>to <span class="tag">${esc(p?.label || '')}</span></p>` + row('x', `<span>${p?.x}</span>`) + row('y', `<span>${p?.y}</span>`) + `<p>Drag it along the footholds. Exits are named in world.js; here you only set where it stands.</p>${E.W.portals?.[s.key] ? '<div class="btns"><button data-a="reset">Back to the generated spot</button></div>' : ''}`;
    } else if (s.k === 'npc') {
      const n = npcs().find(q => q.id === s.id); h += `<h3>${esc(n?.name || s.id)}</h3><p>${esc(s.id)}</p>` + row('x', `<span>${n?.x}</span>`) + `<p>Drag to move. Who stands here is set in world.js.</p>${E.W.npcs?.[s.id] ? '<div class="btns"><button data-a="reset">Back to the generated spot</button></div>' : ''}`;
    } else if (s.k === 'boss') {
      const b = bossAt(); h += `<h3>${esc(E.bossName || 'Boss')}</h3>` + row('x', `<span>${b?.[0]}</span>`) + row('y', `<span>${b?.[1]}</span>`) + `<p>Where the boss stands when the map loads.</p>${E.W.boss ? '<div class="btns"><button data-a="reset">Back to the generated spot</button></div>' : ''}`;
    } else if (s.k === 'spawn') {
      const sp = spawns()[s.i]; if (!sp) return (el.innerHTML = ''); const ids = mobsOf();
      h += `<h3>Spawn point #${s.i}</h3>` + row('monster', `<select data-f="mob">${(ids.includes(sp.mob) ? ids : [sp.mob, ...ids]).map(id => `<option value="${esc(id)}" ${id === sp.mob ? 'selected' : ''}>${esc(mobDef(id)?.name || id)}</option>`).join('')}</select>`) + row('x', num('sx', sp.x)) + row('elite', chk('elite', sp.elite));
      h += `<p>Once you change a spawn the map keeps its own list (${spawns().length} points) instead of the generated one.</p><div class="btns"><button data-a="dup">Copy (Ctrl+D)</button><button data-a="del">Delete (Del)</button></div>`;
    } else if (s.k === 'prop') {
      const q = findProp(s.key); if (!q) { h += '<p>That piece is being rebuilt…</p>'; } else {
        const e = q.e, added = s.key.startsWith('add:');
        h += `<h3>${esc(e.d.tag || 'Prop')}</h3><p><span class="tag">${esc(e.d.src.split('/').pop())}</span> ${e.d.h} tall</p>` + row('x', num('px', Math.round(e.x))) + row('y', num('py', Math.round(e.y))) + row('flip', chk('flip', e.flip) + '<small>F</small>');
        h += row('layer', `<select data-f="layer">${['back', 'mid', 'front'].map(v => `<option ${v === q.L ? 'selected' : ''}>${v}</option>`).join('')}</select>`);
        h += `<p>${added ? 'Added by hand.' : E.W.props?.move?.[s.key] ? 'Moved from where the dresser put it.' : 'Placed by the dresser.'} Back pieces sit behind the figures, mid with them, front over them.</p>`;
        h += `<div class="btns"><button data-a="dup">Copy (Ctrl+D)</button><button data-a="del">Delete (Del)</button>${!added && E.W.props?.move?.[s.key] ? '<button data-a="reset">Back to where it was</button>' : ''}</div>`;
      }
    }
    el.innerHTML = h;
  },
  issues() {
    const el = $('#issues'), I = E.issues; if (!I) { el.innerHTML = ''; return; }
    let h = '<h4>Check</h4>';
    if (!I.errs.length) h += '<div class="good">✓ Every foothold reachable both ways; exits, townsfolk, spawns and ropes sound.</div>';
    h += I.errs.map((q, i) => `<div class="err" data-go="e${i}">✗ ${esc(q.msg)}</div>`).join('');
    if (I.unheld) h += `<div class="tight">${I.unheld} ledge(s) with nothing holding them up</div>`;
    if (I.tight.length) h += `<div class="tight" style="cursor:default">Low headroom (a warning):</div>` + I.tight.map((q, i) => `<div class="tight" data-go="t${i}">· ${esc(q.msg)}</div>`).join('');
    el.innerHTML = h;
  },
  palette() {
    const el = $('#palList'), f = ($('#palq').value || '').toLowerCase();
    if (E.tool === 'spawn') {
      const ids = mobsOf(); if (!E.palMob || !ids.includes(E.palMob)) E.palMob = ids[0] || null;
      el.innerHTML = '<div class="cat">This map\'s monsters</div>' + ids.filter(id => !f || (mobDef(id)?.name || id).toLowerCase().includes(f)).map(id => `<div class="mob ${id === E.palMob ? 'on' : ''}" data-mob="${esc(id)}">${esc(mobDef(id)?.name || id)}<br><small>${esc(id)}${id === E.def.elite ? ' · elite' : ''}</small></div>`).join('') || '<p>No monsters on this map.</p>';
      return;
    }
    const pal = G.map?.scene?.palette; if (!pal) { el.innerHTML = ''; return; }
    const groups = new Map(); for (const [ref, d] of pal) { const tag = /env\/px\/banners/.test(d.src) ? 'banners' : d.tag || 'other'; if (f && !(tag + ' ' + d.src).toLowerCase().includes(f)) continue; if (!groups.has(tag)) groups.set(tag, []); groups.get(tag).push([ref, d]); }
    el.innerHTML = [...groups].sort((a, b) => (a[0] === 'banners') - (b[0] === 'banners') || a[0].localeCompare(b[0])).map(([tag, l]) => `<div class="cat">${esc(tag)} (${l.length})</div><div class="grid">${l.map(([ref, d]) => `<div class="it ${ref === E.palRef ? 'on' : ''}" data-ref="${esc(ref)}" title="${esc(d.tag || '')} · ${esc(d.src.split('/').pop())} · ${d.h} tall"></div>`).join('')}</div>`).join('');
    for (const it of el.querySelectorAll('.it')) thumb(it, pal.get(it.dataset.ref));
  },
};
const mobsOf = () => [...new Set([...(E.def.mobs || []).map(m => m[0]), ...(E.def.elite ? [E.def.elite] : []), ...spawns().map(s => s.mob)])].filter(id => mobDef(id));
const IMG = new Map();
function thumb(el, d) {
  if (!d || !d.rect) return; let im = IMG.get(d.src); if (!im) { im = new Image(); im.src = asset(d.src); IMG.set(d.src, im); }
  const draw = () => { const [x, y, w, h] = d.rect, s = Math.min(62 / w, 62 / h, d.up > 1 ? 2 : 1), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * s)); c.height = Math.max(1, Math.round(h * s)); const g = c.getContext('2d'); g.imageSmoothingEnabled = s < 1; g.drawImage(im, x, y, w, h, 0, 0, c.width, c.height); el.appendChild(c); };
  if (im.complete && im.naturalWidth) draw(); else im.addEventListener('load', draw, { once: true });
}
function setTool(t) { E.tool = t; E.hover = null; if (t !== 'select' && E.drag) E.drag = null; ui.refresh(); if (t === 'prop' || t === 'spawn') ui.palette(); ui.msg({ ledge: 'Drag across to draw a ledge (it takes its look from the nearest ledge). Alt: keep drawing.', rope: 'Click a ledge to hang a ' + (E.climb === 'ladder' ? 'ladder' : 'rope') + ' from it there.', prop: 'Pick a piece on the left, then click where it stands (Shift: flipped). Wall pieces hang where you click.', spawn: 'Pick a monster on the left, then click a foothold.' }[t] || ''); }

// inspector edits
$('#side').addEventListener('change', (ev) => {
  const f = ev.target.dataset.f, s = E.sel; if (!f || !s) return; const v = ev.target.type === 'checkbox' ? ev.target.checked : ev.target.type === 'number' ? Math.round(+ev.target.value) : ev.target.value;
  begin();
  if (s.k === 'plat') { const g = ownGeo(), p = g.plats[s.i];
    if (f === 'x1') p.x1 = Math.min(v, p.x2 - 16); else if (f === 'x2') p.x2 = Math.max(v, p.x1 + 16); else if (f === 'y') { p.y = v; for (const r of g.ropes) if (r.t === s.i) r.y1 = v; }
    else if (f === 'ground' || f === 'small') { if (v) p[f] = true; else delete p[f]; } else if (f === 'tier') p.tier = v; else if (f === 'role' || f === 'support') p[f] = v; }
  else if (s.k === 'rope') { const r = ownGeo().ropes[s.i]; if (f === 'rx') r.x = v; if (f === 'ladder') { if (v) r.ladder = true; else delete r.ladder; } }
  else if (s.k === 'spawn') { const sp = ownSpawns()[s.i]; if (f === 'mob') sp.mob = v; if (f === 'elite') { if (v) sp.elite = true; else delete sp.elite; } if (f === 'sx') { const p = surfaceAt(v, sp.y - 10); if (p) sp.x = v; } }
  else if (s.k === 'prop') { const q = findProp(s.key); if (q) { const e = q.e;
    if (f === 'px' || f === 'py' || f === 'flip') setPropPos(s.key, f === 'px' ? v : e.x, f === 'py' ? v : e.y, f === 'flip' ? v : e.flip);
    if (f === 'layer') { const P = ownProps(); if (s.key.startsWith('add:')) P.add[+s.key.slice(4)].layer = v; else { P.del.push(s.key); delete P.move[s.key]; P.add.push({ ref: refOf(e.d), layer: v, x: Math.round(e.x), y: Math.round(e.y), flip: e.flip ? 1 : 0 }); E.sel = { k: 'prop', key: 'add:' + (P.add.length - 1) }; } } } }
  commit();
});
$('#side').addEventListener('click', (ev) => {
  const a = ev.target.dataset.a, go = ev.target.dataset.go;
  if (go && E.issues) { const q = go[0] === 'e' ? E.issues.errs[+go.slice(1)] : E.issues.tight[+go.slice(1)]; if (q && q.x != null) { E.x = q.x - G.cam.viewW / 2; E.y = q.y - G.cam.viewH / 2; } return; }
  if (!a) return;
  if (a === 'del') return delSel(); if (a === 'dup') return dupSel(); if (a === 'reset') return resetSel();
  begin();
  if (a === 'restoreProps' && E.W.props) E.W.props.del = [];
  if (a === 'resetSpawns') delete E.W.spawns;
  if (a === 'resetGeo') { delete E.W.geo; E.sel = null; }
  if (a === 'resetMap') { if (!confirm('Throw away every edit on ' + E.id + '?')) { E.before = null; return; } E.W = { base: E.base }; E.sel = null; }
  commit();
});
$('#palList').addEventListener('click', (ev) => { const it = ev.target.closest('[data-ref],[data-mob]'); if (!it) return; if (it.dataset.ref) E.palRef = it.dataset.ref; if (it.dataset.mob) E.palMob = it.dataset.mob; for (const o of $('#palList').querySelectorAll('.on')) o.classList.remove('on'); it.classList.add('on'); });
$('#palq').addEventListener('input', () => ui.palette());
for (const b of document.querySelectorAll('[data-tool]')) b.addEventListener('click', () => setTool(b.dataset.tool));
$('#undo').onclick = undo; $('#redo').onclick = redo; $('#play').onclick = () => setMode(E.mode === 'play' ? 'edit' : 'play'); $('#check').onclick = () => runCheck();
$('#save').onclick = save; $('#export').onclick = () => { download(fmtEdits()); ui.msg('Downloaded edits.js'); };
$('#prev').onclick = () => step(-1); $('#next').onclick = () => step(1);
$('#help').onclick = () => { $('#helpBox').hidden = !$('#helpBox').hidden; };
$('#helpBox').onclick = () => { $('#helpBox').hidden = true; };
$('#edited').onchange = (ev) => { if (ev.target.value) open(ev.target.value); };
$('#mapq').addEventListener('change', (ev) => { const v = ev.target.value.trim(), id = MAP_IX.has(v) ? v : (MAPS.find(m => m.name.toLowerCase() === v.toLowerCase()) || MAPS.find(m => (m.id + ' ' + m.name).toLowerCase().includes(v.toLowerCase())))?.id; if (id) { ev.target.blur(); open(id); } else ui.msg('No map matches "' + v + '"', 'bad'); });
for (const [id, key] of [['showGeo', 'geo'], ['showMarks', 'marks'], ['showProps', 'props'], ['dim', 'dim']]) $('#' + id).onchange = (ev) => { E.show[key] = ev.target.checked; E.hover = null; ev.target.blur(); };
$('#helpBox').innerHTML = `<h2>Level editor</h2><p>The game builds every map from its recipe in world.js; this editor keeps your changes to a map as a small record in <b>src/data/edits.js</b> that the game lays over the generated map as it loads. After each change the map is rebuilt exactly as the game builds it. Save writes the file when the page is served by <b>node tools/editor_server.mjs</b>; otherwise Export downloads it. Unsaved work is kept in this browser until you save.</p>
<table>
<tr><td>V L R O M</td><td>Tools: select, ledge, rope / ladder, prop, spawn</td></tr>
<tr><td>Drag</td><td>Move what is under the pointer. Ledge ends stretch it; a rope's top dot moves it to another ledge; markers stand on the foothold under the pointer. Shift: steps of 10.</td></tr>
<tr><td>Space + drag, right or middle drag, drag on empty space</td><td>Pan</td></tr>
<tr><td>Wheel</td><td>Zoom at the pointer (Shift + wheel pans)</td></tr>
<tr><td>H / A</td><td>Whole height in view / whole map in view</td></tr>
<tr><td>Arrows</td><td>Nudge the selection by 1 (Shift: 10); pan when nothing is selected</td></tr>
<tr><td>Del · Ctrl+D · F</td><td>Delete · copy · flip a prop</td></tr>
<tr><td>Ctrl+Z · Ctrl+Shift+Z</td><td>Undo · redo</td></tr>
<tr><td>P</td><td>Play from the middle of the view (P or Esc to come back). Walking through an exit opens that map.</td></tr>
<tr><td>C</td><td>Run the layout checks (as tools/check_nav.mjs): click a problem to go there</td></tr>
<tr><td>[ ]</td><td>Previous / next map</td></tr>
<tr><td>Ctrl+S</td><td>Save</td></tr>
</table>
<p>What stays generated: the art of the ground and ledges (from the theme's kits), what holds a ledge up, the far layers and the town houses. Exits and townsfolk can be moved but not added (that is world.js). A ledge you add takes its look from the nearest ledge. If the generator or a map's recipe changes later, its edits still apply and the editor warns you to look again.</p>`;

// ------------------------------------------------------------------------------------------------ boot
function fit() {
  E.dpr = Math.min(devicePixelRatio || 1, 2); game.resize(innerWidth, innerHeight, E.dpr);
  ov.width = Math.round(innerWidth * E.dpr); ov.height = Math.round(innerHeight * E.dpr); ov.style.width = innerWidth + 'px'; ov.style.height = innerHeight + 'px';
  document.documentElement.style.setProperty('--barH', $('#bar').offsetHeight + 'px');          // (the bar wraps on a narrow window)
}
let last = performance.now(), acc = 0;
function frame() {
  requestAnimationFrame(frame);
  const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now;
  try {
    G.events.length = 0;
    if (E.mode === 'play' && G.map && !G.loading) {
      acc += dt; let n = 0; while (acc >= STEP && n < 8) { game.update(STEP); acc -= STEP; n++; } if (n >= 8) acc = 0;
      if (G.map.def.id !== E.id && !G.loading && !E.following) { E.following = true; open(G.map.def.id, { follow: true }).finally(() => { E.following = false; }); }
    } else { acc = 0; G.time += dt; endFrame(); if (G.text) G.text.tick(); if (G.map) { applyCam(); G.rd.post.dark = 0; G.rd.post.flash = 0; G.rd.post.lowHp = 0; } }
    game.render();
    drawOverlay();
    if (E.mode === 'edit' && G.map) $('#coords').textContent = `x ${Math.round(E.wx)}  y ${Math.round(E.wy)}  ·  ${Math.round(E.u * 100)}%`;
  } catch (e) { if (!frame.err || now - frame.err > 4000) { frame.err = now; console.error(e); } }
}
async function boot() {
  try { G.rd = await Renderer.create(canvas); }
  catch (e) { document.body.innerHTML = `<p style="padding:30px;color:#eee">The editor draws with the game's WebGPU renderer: ${esc(e.message || e)}. Use a current Chrome or Edge.</p>`; return; }
  G.game = game; window.HOLLOWBOUND = { G, game, editor: E };
  game.save = () => {};                                          // (the editor's stand-in hero is never saved)
  initInput(); addEventListener('resize', fit); fit();
  await game.boot();
  $('#maplist').innerHTML = MAPS.map(m => `<option value="${esc(m.id)}">${esc(m.name)} · ${esc(AREAS[m.area]?.name || m.area)} · ${m.kind}</option>`).join('');
  // the edits as saved, then any unsaved draft from an earlier visit
  E.saved = JSON.stringify(EDITS);
  try { const r = await fetch('__editor/ping', { cache: 'no-store' }); E.canSave = r.ok && (await r.text()).includes('hollowbound'); } catch {}
  try { const d = JSON.parse(localStorage.getItem(DRAFT) || 'null'); if (d && d.edits && JSON.stringify(d.edits) !== E.saved) {
    const keep = clone(EDITS); for (const k of Object.keys(EDITS)) delete EDITS[k]; Object.assign(EDITS, d.edits);
    const moved = d.file != null && d.file !== E.saved;          // (edits.js itself changed since: a pull, or a save from another tab)
    const n = $('#notice'); n.hidden = false; n.innerHTML = `<span>Unsaved edits from ${new Date(d.t).toLocaleString()} restored (${Object.keys(d.edits).length} map(s) with edits).${moved ? ' <b>src/data/edits.js has changed since</b>: keeping these replaces it when you save.' : ''}</span><button id="nkeep">Keep</button><button id="ndrop">Discard them</button>`;
    $('#nkeep').onclick = () => { n.hidden = true; }; $('#ndrop').onclick = async () => { for (const k of Object.keys(EDITS)) delete EDITS[k]; Object.assign(EDITS, keep); localStorage.removeItem(DRAFT); n.hidden = true; await open(E.id); ui.dirty(); };
  } } catch {}
  ui.dirty();
  if (!E.canSave) $('#save').title += ' — this server cannot write files, so Save downloads edits.js (run node tools/editor_server.mjs to save in place)';
  const q = new URLSearchParams(location.search), first = MAP_IX.has(q.get('map')) ? q.get('map') : 'forest_2', cls = q.get('cls') || 'paladin', lvl = +(q.get('lvl') || 40);
  const c = { v: 1, slot: 'editor', name: 'Editor', cls, lvl, xp: 0, sp: lvl - 1, equip: {}, ranks: {}, bar: [], autoSkills: true, gold: 0, bag: [], bagMax: 40, potions: { hp: 99, mp: 99 }, etc: {},
    quests: { active: {}, done: { _editor: 1 } }, map: first, guild: { name: 'Editors' }, kills: 0, deaths: 0, settings: { ...G.settings, music: 0, sfx: 0, amb: 0 }, autoGear: true, created: Date.now() };
  const kit = kitFor(cls, lvl, 1); c.equip = { weapon: kit.weapon, body: kit.body, head: kit.head }; if (kit.offhand) c.equip.offhand = kit.offhand;
  G.settings.music = G.settings.sfx = G.settings.amb = 0;
  await game.begin(c);
  requestAnimationFrame(frame);
  await open(first);
  setTool('select');
}
boot();
