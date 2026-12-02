// A map at runtime: geometry from its descriptor, portals, spawn points, NPCs, and the
// rules of what lives there (fields respawn, dungeon rooms must be cleared, the Breach
// throws the whole bestiary at you).
import { G, emit, rnd, ri, pick, chance, clamp } from '../state.js';
import { MAPS, AREAS, DUNGEONS } from '../data/world.js';
import { NPCS } from '../data/npcs.js';
import { buildFor, anchorsFor, spawnPlan, rng, hashStr } from './layout.js';
import { buildNav } from '../game/brain.js';
import { Actor, Mob } from '../game/actor.js';
import { mobDef, BEST, isEnemy } from '../game/bestiary.js';
import { mobSprite, npcSprite } from '../gfx/sprites.js';
import { buildScene } from '../gfx/scene.js';
import { dropTo, lowest } from '../game/body.js';
import { audio, MUSIC_FOR, AMB_FOR } from '../core/audio.js';

export const MAP_BY_ID = new Map(MAPS.map(m => [m.id, m]));
export const DUNGEON_BY_ID = new Map(DUNGEONS.map(d => [d.id, d]));
const PORTAL_COL = { down: [0.4, 0.95, 0.6], dungeon: [1, 0.55, 0.2], raid: [1, 0.25, 0.2], breach: [0.75, 0.35, 1], hall: [0.4, 1, 0.6], arena: [1, 0.4, 0.3] };


export async function loadMap(id, from, inst) {
  const def = MAP_BY_ID.get(id); if (!def) throw new Error('no map ' + id);
  const area = AREAS[def.area] || { name: def.name, theme: 'wilds', level: [1, 1] };
  G.rd.atlas.reset('map');
  const geo = buildFor(def), A = anchorsFor(geo, def);          // (layout.js: where every exit and NPC stands)
  const M = { def, area, geo, nav: buildNav(geo), portals: [], spawns: [], npcSpots: [], npcs: [], instance: inst || null, kills: 0, t: 0, level: def.level || area.level?.[0] || 1, cleared: false };
  const r = rng(hashStr(def.id) + 17);
  (def.portals || []).forEach((po, pi) => {
    const pos = A.portals[pi], tgt = po.to ? MAP_BY_ID.get(po.to) : null, dg = po.dungeon ? DUNGEON_BY_ID.get(po.dungeon) : null;
    const kind = dg ? (dg.kind === 'raid' ? 'raid' : 'dungeon') : po.style || (tgt && tgt.special === 'breach' ? 'breach' : tgt && tgt.kind === 'hall' ? 'hall' : tgt && tgt.kind === 'arena' ? 'arena' : null);
    M.portals.push({ ...po, ...pos, label: po.label || (dg ? dg.name : tgt ? (tgt.area !== def.area && AREAS[tgt.area] ? AREAS[tgt.area].name : tgt.name) : '?'), color: PORTAL_COL[kind] || [0.45, 0.62, 1], kind, found: !po.hidden });
  });
  // NPCs
  (def.npcs || []).forEach((n, ni) => {
    const N = NPCS[n.id]; if (!N) return;
    const pos = A.npcs[ni]; M.npcSpots.push(pos.x);
    const a = new Actor('npc', pos.x, pos.y); a.npcId = n.id; a.N = N; a.name = N.name; a.title = N.title || ''; a.body.plat = pos.plat; a.h = 108; a.w = 50;
    a.body.face = pos.x > geo.w / 2 ? -1 : 1; a.spec = N.sprite || {}; a.barkT = rnd(6, 40);
    M.npcs.push(a);
  });
  // the storage chest (towns, and maps that ask for one): game/actions.js openChest, gfx/chest3d.js
  M.chests = A.chest ? [{ x: A.chest.x, y: A.chest.y, plat: A.chest.plat, k: 0, open: false, t: 0 }] : [];
  for (const ch of M.chests) M.npcSpots.push(ch.x);
  // spawn points (layout.js spawnPlan): packs on lanes sized for them, away from the doors, the NPCs and the ropes
  const scale = inst ? (inst.raid ? 1.5 : 1.15) : 1.6;
  const info = (id) => { const d = mobDef(id); return d ? { ai: d.ai, w: d.hw || d.w || 0, ww: d.ww || 0, fly: !!d.fly } : null; };
  const plan = def.kind === 'town' ? [] : spawnPlan(geo, def, A, { scale, info, known: (id) => { if (mobDef(id)) return true; console.warn('unknown mob', id, 'in', def.id); return false; }, breach: def.special === 'breach' });
  for (const q of plan) { if (q.elite) continue; M.spawns.push({ mob: q.mob, x: q.x, y: q.y, plat: q.plat, alive: false, t: 0, respawn: inst ? Infinity : 0, ...(q.breach ? { breach: true } : {}) }); }
  const place = (mobId, opts = {}) => { const q = plan.find(k => k.elite) || plan[0]; if (!q) return null; const s = { mob: mobId, x: q.x, y: q.y, plat: q.plat, alive: false, t: 0, respawn: inst ? Infinity : 0, ...opts }; M.spawns.push(s); return s; };
  if (def.special === 'breach') { M.breachPool = BEST.list.filter(d => isEnemy(d) && !d.boss && !d.slime); M.breachBosses = BEST.list.filter(d => isEnemy(d) && d.boss); }
  if (def.elite && mobDef(def.elite)) { const s = place(def.elite, { elite: true }); if (s) { s.respawn = 75; if (!inst && chance(0.55)) s.t = rnd(15, 60); } }
  if (def.boss && mobDef(def.boss.id)) { const g0 = geo.plats.filter(p => p.ground).sort((a, b) => (b.x2 - b.x1) - (a.x2 - a.x1))[0]; M.spawns.push({ mob: def.boss.id, x: inst ? geo.w * 0.62 : (g0.x1 + g0.x2) / 2, y: g0.y, plat: g0, alive: false, t: 0, boss: true, name: def.boss.name, respawn: inst ? Infinity : def.boss.respawn || 180,
    ...(def.boss.rota && !inst ? { rota: def.boss.rota.filter(b => mobDef(b.id)), ri: Math.floor(Date.now() / 3600000) } : {}) }); }          // (rota: the lords of a court hold it in turn, a new one each time it is won, and a different first one by the hour)
  G.map = M;
  G.actors = G.actors.filter(a => a === G.player || (a.kind === 'hero' && a.inParty)); G.drops.length = 0; G.effects.length = 0; G.floaters.length = 0;
  for (const h of G.actors) { h.summons.length = 0; h.target = null; }
  for (const n of M.npcs) { n.sprite = npcSprite(n.spec, 'map'); if (!n.sprite && n.spec.mob && mobDef(n.spec.mob)) { const d = mobDef(n.spec.mob); n.sprite = mobSprite(d, 'map'); n.h = Math.min(150, d.hw); n.sprite = { ...n.sprite, k: n.h / d.h }; } if (!n.sprite) n.heroSpec = n.spec.hero || 'paladin'; G.actors.push(n); }
  await buildScene(M);
  // where the player comes in
  let entry = M.portals.find(p => from && (p.to === from || p.dungeon === from)) || (def.kind === 'town' ? null : M.portals[0]);
  const P = G.player; const ex = entry ? entry.x : geo.w * 0.5, ey = entry ? entry.y : null;
  P.body.place(geo, ex, ey == null ? null : ey - 10); P.inv = 1.5; P.hurtInv = false;
  let i = 0; for (const h of G.actors) if (h.kind === 'hero' && h !== P) { h.body.place(geo, ex - 40 - 30 * i++, ey == null ? null : ey - 10); h.spawnT = 0.3; }
  for (const s of M.spawns) if (!s.t) spawnAt(M, s);
  const mk = inst ? (inst.raid ? 'raid' : def.kind === 'arena' || def.shape === 'arena' ? 'boss' : 'dungeon') : def.area in MUSIC_FOR ? def.area : area.music in MUSIC_FOR && def.kind === 'field' ? area.music : def.kind === 'town' ? 'town' : def.kind === 'hall' ? 'hall' : def.kind === 'arena' ? 'arena' : 'wilds';
  audio.music(MUSIC_FOR[mk] || MUSIC_FOR.wilds); audio.ambience(AMB_FOR[mk] || null); audio.scene(mk);
  emit('mapChanged', { id });
  return M;
}

export function spawnAt(M, s) {
  let def = s.mob ? mobDef(s.mob) : null, lvl = M.level, opts = { spawn: s, elite: !!s.elite, boss: !!s.boss, name: s.name };
  if (s.rota && s.rota.length) { const b = s.rota[s.ri++ % s.rota.length]; def = mobDef(b.id); opts.name = b.name; s.mob = b.id; s.name = b.name; }
  if (s.breach) { def = pick(M.breachPool); lvl = Math.max(1, G.player.lvl + ri(-1, 1)); if (chance(0.06)) opts.elite = true; }
  if (!def) return null;
  if (M.instance) { opts.dungeon = !M.instance.raid; opts.raid = !!M.instance.raid; opts.hpMul = s.boss ? 1 : (M.instance.raid ? 13 : 5); lvl = M.instance.level || lvl; }
  opts.lvl = lvl + (opts.elite ? 1 : 0) + (opts.boss && !M.instance ? 2 : 0);
  const m = new Mob(def, s.x + rnd(-20, 20), s.y, opts);
  m.sprite = mobSprite(def, 'map'); m.body.plat = s.plat; m.body.y = s.y; if (m.body.fly) { m.body.plat = null; m.body.y = s.y - rnd(90, 170); }
  m.body.face = chance(0.5) ? 1 : -1; if (opts.elite) m.aura = [0.9, 0.6, 0.1]; if (opts.boss) m.aura = [0.8, 0.12, 0.1];
  s.alive = true; s.actor = m; G.actors.push(m);
  if (opts.boss && M.t > 2) emit('bossSpawn', { name: m.name });
  return m;
}
/** Extra monsters a boss calls to its side. */
export function bossAdds(M, boss, n) {
  const kinds = (M.def.mobs || []).map(x => x[0]).filter(id => mobDef(id)); const alive = G.actors.filter(a => a.kind === 'mob' && !a.dead && a.add).length;
  for (let i = 0; i < n && alive + i < 8; i++) { const def = kinds.length ? mobDef(pick(kinds)) : pick(BEST.groups.set1); const x = clamp(boss.x + rnd(-300, 300), 80, M.geo.w - 80), p = dropTo(M.geo, x, boss.y - 30) || boss.body.plat; if (!p) continue; const m = new Mob(def, x, p.y, { lvl: boss.lvl - 2, hpMul: M.instance ? (M.instance.raid ? 3 : 1.6) : 1 }); m.sprite = mobSprite(def, 'map'); m.body.plat = p; m.add = true; m.aggro = boss.aggro; m.aggroT = 30; G.actors.push(m); }
}
export function tickMap(M, dt) {
  M.t += dt;
  const STEP = 0.5; M.spT = (M.spT || 0) - dt; if (M.spT > 0) return; M.spT = STEP;
  // a thinned-out map fills back up faster: the fewer left standing, the quicker the rest return
  let alive = 0, n = 0;
  for (const s of M.spawns) { if (s.respawn === Infinity) continue; n++; if (s.alive && !(s.actor && s.actor.remove)) alive++; }
  const tick = STEP * (n && alive < n * 0.5 ? 2 : 1);
  for (const s of M.spawns) {
    if (s.alive) { if (s.actor && s.actor.remove) s.alive = false; continue; }
    if (s.respawn === Infinity) continue;
    if (s.t > 0) { if (s.boss && s.t > 20 && G.game.questWants(s.mob)) s.t = 20;      // a lord your quest names does not keep you waiting three minutes because somebody else got there first
      s.t -= tick; continue; }
    // do not pop into being right on top of the player
    if (Math.abs(s.x - G.player.x) < 170 && Math.abs(s.y - G.player.y) < 120) continue;
    spawnAt(M, s);
  }
  if (M.instance && !M.cleared && M.t > 1.5 && !G.actors.some(a => a.kind === 'mob' && !a.dead)) { M.cleared = true; emit('roomCleared', {}); }
}
