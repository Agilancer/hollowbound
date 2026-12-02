// Deeds (data/deeds.js): the hero's tallies (`char.st`), what they have earned (`char.deeds`: id -> when) and the
// title they wear (`char.title`: a deed id). Combat, the forge and the rest call bump()/top(); the loop calls tick().
import { G, emit } from '../state.js';
import { DEEDS, FAMILY } from '../data/deeds.js';
import { BEST } from './bestiary.js';
import { SLOTS } from './items.js';

let all = null, dirty = true, t = 0, seenN = -1, cache = { known: 0, groups: {} };
/** Every deed, the bestiary's families included (they need the loaded bestiary for their sizes). */
export function deedList() {
  if (all) return all; if (!BEST.ready) return DEEDS;
  all = DEEDS.slice();
  for (const k in FAMILY) { const n = (BEST.groups[k] || []).length; if (n < 12) continue; const [label, name] = FAMILY[k], want = Math.min(40, Math.ceil(n * 0.4));
    all.push({ id: 'fam_' + k, cat: 'bestiary', name, desc: `Slay ${want} different creatures of ${label}.`, n: want, of: (v) => v.group(k), gold: 400, title: null }); }
  return all;
}
const st = () => { const c = G.char; return c.st || (c.st = {}); };
export function bump(k, n = 1) { if (!G.char) return; const s = st(); s[k] = (s[k] || 0) + n; dirty = true; }
export function top(k, v) { if (!G.char) return; const s = st(); if (v > (s[k] || 0)) { s[k] = v; dirty = true; } }
export const touch = () => { dirty = true; };

function snapshot() {
  const c = G.char, seen = c.seen || {}, n = Object.keys(seen).length;
  if (n !== seenN) { seenN = n; cache = { known: 0, groups: {} }; for (const id in seen) { const d = BEST.byId.get(id); if (!d) continue; cache.known++; cache.groups[d.grp] = (cache.groups[d.grp] || 0) + 1; } }
  let worn = 0, best = 0; for (const s of SLOTS) { const it = c.equip[s]; if (it) { worn++; if (it.rarity > best) best = it.rarity; } }
  return { lvl: c.lvl, kills: c.kills || 0, deaths: c.deaths || 0, quests: Object.keys(c.quests.done).length, maps: (c.visited || []).length, st: st(), pit: c.duelWins || 0,
    known: cache.known, group: (k) => cache.groups[k] || 0, done: (id) => (c.quests.done[id] ? 1 : 0), worn, bestRarity: best,
    guild: !!c.guild, hall: c.guild ? Object.values(c.guild.up || {}).reduce((a, b) => a + b, 0) : 0, companions: G.roster ? G.roster.filter((f) => f.companion).length : 0 };
}
/** [{ d, have, done, at }] for the Deeds window. */
export function deedState() {
  const v = snapshot(), got = G.char.deeds || {};
  return deedList().map((d) => ({ d, have: Math.min(d.n, d.of(v) || 0), done: !!got[d.id], at: got[d.id] || 0 }));
}
export const deedById = (id) => deedList().find((d) => d.id === id) || null;
export const titleOf = (c) => { const d = c && c.title && c.deeds && c.deeds[c.title] ? deedById(c.title) : null; return d ? d.title : ''; };
export function wearTitle(id) { const c = G.char, d = id ? deedById(id) : null; if (id && !(d && d.title && c.deeds && c.deeds[id])) return false; c.title = id || null; if (G.player) G.player.title = titleOf(c); emit('deeds'); return true; }

/** Award what is newly earned. A hero from before deeds existed is paid for the past quietly, in one line. */
export function check() {
  const c = G.char; if (!c || !BEST.ready) return; dirty = false;
  const v = snapshot(), got = c.deeds || (c.deeds = {}), fresh = [];
  for (const d of deedList()) if (!got[d.id] && (d.of(v) || 0) >= d.n) { got[d.id] = Date.now(); fresh.push(d); }
  if (!fresh.length) return;
  let gold = 0, metal = 0; for (const d of fresh) { gold += d.gold || 0; metal += d.metal || 0; }
  c.gold += gold; if (metal) c.metal = (c.metal || 0) + metal;
  if (!c.title) { const d = fresh.filter((x) => x.title).pop(); if (d) { c.title = d.id; if (G.player) G.player.title = d.title; } }
  if (fresh.length > 3) emit('toast', { text: `${fresh.length} deeds written into your name (+${gold.toLocaleString('en-US')} gold). Open Deeds to read them.`, kind: 'quest' });
  else for (const d of fresh) emit('deed', { d });
  emit('bag'); emit('deeds');
}
let goldWas = null;
export function tickDeeds(dt) {
  const c = G.char; if (!c) return;
  if (goldWas !== null && c.gold > goldWas) bump('gold', c.gold - goldWas);      // every coin that came in, however it came
  goldWas = c.gold;
  t -= dt; if (t > 0) return; t = 2; check();
}
export function deedsBegin() { all = BEST.ready ? null : all; seenN = -1; dirty = true; t = 2.5; goldWas = null; if (G.player) G.player.title = titleOf(G.char); }
