// Auto-play. With AUTO on, the director decides what the hero is doing (the next quest
// step, a level-appropriate hunting ground, a trip to the alchemist) and finds the way
// there across maps; the Bot (brain.js) does the walking and the fighting.
import { G, emit, pick, chance } from '../state.js';
import { MAPS, DUNGEONS, AREAS } from '../data/world.js';
import { NPCS } from '../data/npcs.js';
import { QUESTS } from '../data/quests.js';
import * as Q from './quests.js';
import { MAP_BY_ID } from '../world/map.js';

const npcMap = new Map(), mobMaps = new Map(), adj = new Map();
for (const m of MAPS) {
  for (const n of m.npcs || []) npcMap.set(n.id, m.id);
  if (!m.dungeon) for (const [id] of m.mobs || []) { if (!mobMaps.has(id)) mobMaps.set(id, []); mobMaps.get(id).push(m.id); }
  if (m.boss && !m.dungeon) { if (!mobMaps.has(m.boss.id)) mobMaps.set(m.boss.id, []); mobMaps.get(m.boss.id).push(m.id); }
  if (m.elite && !m.dungeon) { if (!mobMaps.has(m.elite)) mobMaps.set(m.elite, []); mobMaps.get(m.elite).push(m.id); }
  if (!m.dungeon) adj.set(m.id, (m.portals || []).filter(p => p.to && !MAP_BY_ID.get(p.to)?.dungeon).map(p => p.to));
}
function route(from, ok) {            // BFS over portals; returns [path of map ids] to the nearest map where ok(id)
  const prev = new Map([[from, null]]), q = [from];
  while (q.length) { const c = q.shift(); if (ok(c)) { const path = []; for (let x = c; x; x = prev.get(x)) path.unshift(x); return path; } for (const n of adj.get(c) || []) { if (prev.has(n)) continue; const d = MAP_BY_ID.get(n); if (d.kind === 'hall' && !G.char.guild) continue; prev.set(n, c); q.push(n); } }
  return null;
}
// Where a quest's next step happens, for the tracker ('here', a map, an area), and what to walk to on this
// map to get there (the NPC, or the portal that starts the shortest way).
function questTarget(q) {
  const o = Q.objective(q); if (!o) return null;
  if (o.npc) { const m = npcMap.get(o.npc); return m ? { ok: (id) => id === m, npc: o.npc } : null; }
  if (o.map) return { ok: (id) => id === o.map };
  if (o.mob) { const ms = mobMaps.get(o.mob) || []; return ms.length ? { ok: (id) => ms.includes(id) } : null; }
  if (o.area) return { ok: (id) => { const d = MAP_BY_ID.get(id); return d && d.area === o.area && d.kind === 'field'; }, area: o.area };
  if (o.dungeon) { const D = DUNGEONS.find(d => d.id === o.dungeon); return D ? { ok: (id) => id === D.entrance, dungeon: D } : null; }
  return null;
}
export function questWhere(q) {
  const t = questTarget(q), M = G.map; if (!t || !M) return '';
  if (M.instance) return '';
  if (t.ok(M.def.id)) return t.dungeon ? t.dungeon.name : 'here';
  if (t.area) return AREAS[t.area]?.name || '';
  const path = route(M.def.id, t.ok); return path ? MAP_BY_ID.get(path[path.length - 1])?.name || '' : '';
}
export function questGuide(q) {
  const t = questTarget(q), M = G.map; if (!t || !M || M.instance) return null;
  if (t.ok(M.def.id)) {
    if (t.npc) { const a = M.npcs.find(n => n.npcId === t.npc); return a ? { actor: a } : null; }
    if (t.dungeon) { const po = M.portals.find(p => p.dungeon === t.dungeon.id); return po ? { portal: po } : null; }
    return null;
  }
  const path = route(M.def.id, t.ok); if (!path || path.length < 2) return null;
  const po = M.portals.find(p => p.to === path[1]); return po ? { portal: po } : null;
}

const BEYOND = Math.max(...MAPS.filter(m => m.kind === 'field' && !m.special && m.level).map(m => m.level)) + 2;          // (the roads end at the Throne Above, 100: world_act.js)
export class Director {
  constructor(h) { this.h = h; this.t = 0; this.key = ''; this.idle = 0; }
  set(key, goal) { if (this.key === key) return; this.key = key; this.h.bot.goal = goal; this.h.bot.roamTo = null; }
  /** Walk to the portal that leads toward `path[1]`, and take it. */
  hop(path) {
    const M = G.map, next = path[1], po = M.portals.find(p => p.to === next); if (!po) return this.grind();
    if (this.look()) return;
    this.set('hop:' + next, { type: 'goto', x: po.x, plat: po.plat, tol: 30, then: () => { this.key = ''; G.game.usePortal(po); } });
  }
  /** Passing through open country, now and then up to a ledge for a look round before going on. True while on the way up. */
  look() {
    const M = G.map, c = G.char, k = M.def.kind;
    if (this.lookMap !== M) { this.lookMap = M; this.lookN = k === 'field' && !M.def.special && chance(0.6) ? 1 : 0; this.lookEnd = G.time + 40; }
    if (this.lookN <= 0 || G.time > this.lookEnd || c.potions.hp < 4 || c.bag.length > c.bagMax - 4) return false;
    if (this.key === 'look') return true;
    const to = this.h.bot.vantage(); if (!to || to.plat.ground) { this.lookN = 0; return false; }
    this.set('look', { type: 'goto', x: to.x, plat: to.plat, tol: 40, then: () => { this.key = ''; this.lookN--; } });
    return true;
  }
  grind(filter, key = 'grind') { this.set(key + G.map.def.id, { type: 'grind', filter, range: 6000 }); }
  toMap(ok) { const path = route(G.map.def.id, ok); if (!path) return false; if (path.length > 1) { this.hop(path); return true; } return false; }
  bestGround() {
    const L = this.h.lvl; let best = null; if (L > BEYOND) return 'breach';          // past the last road: the Breach grows with you, to the cap
    for (const m of MAPS) { if (m.kind !== 'field' || m.special || m.hidden || !m.level || m.level > L + 1) continue; if (!best || m.level > best.level) best = m; }
    return best ? best.id : 'wilds_1';
  }
  npc(id, then) {
    const mid = npcMap.get(id); if (!mid) return this.hunt();
    if (G.map.def.id !== mid) { if (!this.toMap(m => m === mid)) this.hunt(); return; }
    const a = G.map.npcs.find(n => n.npcId === id); if (!a) return this.hunt();
    this.set('npc:' + id + (then ? ':t' : ''), { type: 'goto', x: a.x + (this.h.x < a.x ? -50 : 50), plat: a.body.plat, tol: 30, then: () => { this.key = ''; then(a); } });
  }
  hunt() { const id = this.bestGround(); if (G.map.def.id !== id && !G.map.instance) { if (this.toMap(m => m === id)) return; } this.grind(); }
  tick(dt) {
    this.t -= dt; if (this.t > 0) return; this.t = 0.5;
    const P = this.h, c = G.char, M = G.map; if (P.dead || G.loading) return;
    // inside a dungeon: clear the room, then on through the far door
    if (M.instance) {
      const inst = M.instance, i = inst.rooms.indexOf(M.def.id);
      if (!M.cleared) return this.grind(null, 'inst');
      const next = inst.rooms[i + 1], po = next ? M.portals.find(p => p.to === next) : null;
      if (po) return this.set('door' + next, { type: 'goto', x: po.x, plat: po.plat, tol: 30, then: () => { this.key = ''; G.game.usePortal(po); } });
      if (G.drops.length && (this.idle += 0.5) < 8) return;
      this.idle = 0; this.key = ''; G.game.leaveDungeon(); return;
    }
    // places you walked into on purpose are not left on auto: the Pit, the Breach
    const far = M.def.special === 'breach' && P.lvl > BEYOND;
    if (G.game.duel || (M.def.special === 'breach' && !far) || M.def.kind === 'arena') return this.grind(null, 'stay');
    // the bag: more room when gold allows (a reserve is kept for potions), to town when it is full, and there junk is sold and
    // what is worth keeping but not wearing goes into the storage chest (enlarged in its turn when it fills)
    const g = G.game, tight = c.bag.length > c.bagMax - 6;
    if (tight) { const cost = g.bagCost(); if (cost && c.gold >= cost * 2 + 300) g.buyBag(true); }
    if (M.def.kind !== 'town' && c.bag.length > c.bagMax - (far ? 4 : 2) && G.time > (this.townT || 0)) { if (this.toMap(m => MAP_BY_ID.get(m)?.kind === 'town')) return; }      // to town to sell and store, then back
    if (M.def.kind === 'town') {
      if (c.bag.length > c.bagMax - 8) { g.sellJunk(true); this.townT = G.time + 240; }          // (not straight back if the bag would not empty)
      const ch = (M.chests || [])[0], sp = ch ? g.spare().length : 0;
      if (sp && (sp >= 3 || c.bag.length > c.bagMax - 12)) {
        let room = g.stashMax() - (c.stash || []).length;
        if (room < sp) { const cost = g.stashCost(); if (cost && c.gold >= cost * 2 + 300 && g.buyStash(true)) room += g.STORE.chestStep; }
        if (room > 0) return this.set('chest', { type: 'goto', x: ch.x + (P.x < ch.x ? -46 : 46), plat: ch.plat, tol: 30, then: () => { this.key = ''; g.useChest(ch); } });
      }
    }
    // potions
    if (c.potions.hp < 4 && c.gold >= 150) return this.npc('wren', () => { const s = G.game.shopStock('shop:potions', 'wren'); const hp = s.find(x => x.pot === 'hp'), mp = s.find(x => x.pot === 'mp'); const n = Math.max(1, Math.min(15, Math.floor(c.gold * 0.5 / hp.price))); G.game.buy(hp, n); if (P.cls !== 'barbarian' && c.potions.mp < 6) G.game.buy(mp, Math.max(1, Math.min(8, Math.floor(c.gold * 0.3 / mp.price)))); G.game.sellJunk(true); });
    // quests. What can be done on this map comes first: hand in, take every quest on offer here (no limit to how many are
    // held), work the ones whose next step is here. Then the same further afield, the main quest ahead of the rest.
    const act = Q.activeList().sort((a, b) => (b.main ? 1 : 0) - (a.main ? 1 : 0)), here = (id) => M.npcs.some(n => n.npcId === id);
    const handIn = (q) => this.npc(q.turnin || q.giver, (a) => { a.speak(pick(q.done || ['Well done.']), 'npc', 5); a.sayDur = 5; G.game.turnInQuest(q.id); });
    const take = (id) => this.npc(id, (a) => { const qs = Q.offersOf(id); if (!qs.length) return; a.speak(pick(qs[0].offer || ['I have work for you.']), 'npc', 5); a.sayDur = 5; for (const q of qs) G.game.acceptQuest(q.id); });
    const done = act.filter(q => Q.complete(q)), dh = done.find(q => here(q.turnin || q.giver)); if (dh) return handIn(dh);
    const oh = M.npcs.find(n => Q.offersOf(n.npcId).length); if (oh) return take(oh.npcId);
    const work = (q) => {
      const o = Q.objective(q); if (!o) return false;
      if (o.npc) { this.npc(o.npc, (a) => { a.speak(pick(q.progress || ['...']), 'npc', 4); a.sayDur = 4; Q.onTalk(o.npc); }); return true; }
      if (o.map) { const tl = MAP_BY_ID.get(o.map)?.level || 1; if (tl > P.lvl + 4) return false; return this.toMap(m => m === o.map); }
      if (o.mob) { const maps = mobMaps.get(o.mob) || []; if (!maps.length) return false; const lv = MAP_BY_ID.get(maps[0]).level || 1; if (lv > P.lvl + 3) return false; if (!maps.includes(M.def.id)) return this.toMap(m => maps.includes(m)); this.grind(a => a.def && a.def.id === o.mob, 'q' + o.mob); return true; }
      if (o.area) { if (M.def.area !== o.area || M.def.kind !== 'field') { const L = P.lvl; if (this.toMap(m => { const d = MAP_BY_ID.get(m); return d.area === o.area && d.kind === 'field' && !d.special && (d.level || 1) <= L + 2; })) return true; return o.area === 'breach' && this.toMap(m => m === 'breach'); } this.grind(); return true; }
      if (o.dungeon) { const D = DUNGEONS.find(d => d.id === o.dungeon); if (!D || D.level > P.lvl + 2) return false; if (M.def.id !== D.entrance) return this.toMap(m => m === D.entrance); const po = M.portals.find(p => p.dungeon === D.id); if (!po) return false; this.set('dg' + D.id, { type: 'goto', x: po.x, plat: po.plat, tol: 30, then: () => { this.key = ''; G.game.enterDungeon(D.id); } }); return true; }
      return false;
    };
    const open = act.filter(q => !Q.complete(q));
    for (const q of open) { const t = questTarget(q); if (t && t.ok(M.def.id) && work(q)) return; }
    if (done.length) return handIn(done[0]);
    for (const q of open) if (work(q)) return;
    const offers = QUESTS.filter(q => Q.canOffer(q) && npcMap.has(q.giver) && (q.level || 1) <= P.lvl + 1).sort((a, b) => (b.main ? 1 : 0) - (a.main ? 1 : 0) || (a.level || 1) - (b.level || 1));
    if (offers.length) return take(offers[0].giver);
    this.hunt();
  }
}
