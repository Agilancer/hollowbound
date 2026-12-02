// The simulated MMO: a standing roster of fake players with names, classes, guilds and
// tempers, who populate the maps, grind, loiter, trade-spam, chat in bubbles, hold little
// conversations, shout across the world, react to what you do, join your party or guild.
import { G, emit, rnd, ri, pick, chance, clamp } from '../state.js';
import { CLASS_IDS, className, NPC_MAX_LEVEL } from '../data/game.js';
import { SOLO } from '../data/chatter_solo.js';
import { CONVOS, PARTY, GUILD } from '../data/chatter_convo.js';
import { BARKS, CHATS } from '../data/velscour/townscripts.js';
import { NPCS } from '../data/npcs.js';
import { MAPS, AREAS, DUNGEONS } from '../data/world.js';
import { Hero, autoSpend } from './actor.js';
import { Bot } from './brain.js';
import { kitFor } from './items.js';
import { mobDef } from './bestiary.js';
import { hashStr } from '../world/layout.js';
import * as Q from './quests.js';
import { utter, typing, folkWorld, release } from './folk.js';
export { folkDied, release } from './folk.js';

export const GUILDS = [
  ['Ashen Vow', '#d8b46a'], ['The Ninth Bell', '#9fd0a0'], ['Gravewake', '#b9a8d8'], ['Hollow Crown', '#e8c860'], ['Carrion Court', '#c86a6a'], ['Lampwardens', '#7ae0a0'], ['Black Tide', '#6a8ad0'],
  ['Mourning Veil', '#d0a0c8'], ['Thornwall Irregulars', '#a8c070'], ['The Unburied', '#b0b0a0'], ['Seventh Seal', '#ff8a5a'], ['Bonepickers Union', '#e0d8b8'], ['Cinder Saints', '#ffa040'], ['Quiet Watch', '#8ab8c8'],
  ['Pennyless', '#c8c8c8'], ['Rookery Rats', '#a89070'], ['Oathrot', '#90c060'], ['Vigil of Embers', '#ffb070'], ['Widowmakers', '#e06080'], ['Last Lantern', '#f0e090'], ['Dusk Lancers', '#a090e0'], ['Marrow & Sons', '#e8e0c0'],
  ['Sworn of Nothing', '#9a9aa8'], ['Wyrmtax Collectors', '#70c8b0'],
].map(([name, color], i) => ({ name, color, id: i }));
GUILDS.forEach((g, i) => { g.rival = GUILDS[(i * 7 + 5) % GUILDS.length].name; });
const NA = ['Grave', 'Ash', 'Bone', 'Hollow', 'Mourn', 'Cinder', 'Thorn', 'Dusk', 'Rot', 'Vigil', 'Marrow', 'Gallow', 'Wyrm', 'Raven', 'Crow', 'Sorrow', 'Blight', 'Ember', 'Pale', 'Grim', 'Dread', 'Rust', 'Moth', 'Wick', 'Bell', 'Nettle', 'Shiv', 'Loot', 'Stab', 'Doom'];
const NB = ['maw', 'widow', 'grinder', 'thane', 'wright', 'picker', 'caller', 'sworn', 'bane', 'fang', 'shade', 'mantle', 'lord', 'lass', 'wick', 'born', 'heart', 'hand', 'eater', 'monger', 'smith', 'walker', 'singer', 'biter', 'hoarder'];
const NC = ['Thessaly', 'Aldric', 'Mirelle', 'Osric', 'Ysolde', 'Bram', 'Corvin', 'Elspeth', 'Fenwick', 'Greta', 'Hobb', 'Isolde', 'Jory', 'Kestrel', 'Lucan', 'Maeve', 'Ned', 'Odo', 'Perrin', 'Quill', 'Rosette', 'Silas', 'Tamsin', 'Ulf', 'Varric', 'Wynn', 'Yorick', 'Zeb', 'Cassius', 'Halvard', 'Brina', 'Dain', 'Ottilie', 'Roderick', 'Anselm', 'Marta', 'Finn', 'Hilda', 'Tomas', 'Ilse'];
const FUN = ['SirLootsalot', 'NoHealsForYou', 'xXAshenXx', 'potionpls', 'OneMoreCrypt', 'AFKatWell', 'DefinitelyNotABot', 'GrandmaWren', 'TwoHandedTom', 'stabsworth', 'BigRedCritz', 'healerLFhusband', 'Wolfpelt9', 'lowrolls', 'Velscourslayer3', 'SoupOfBones', 'mrTeeth', 'KnightOfNaps', 'pls_no_ks', 'TankyMcShield', 'iPullEverything', 'Sevenseals', 'crowmother', 'ratking', 'OldManHollow', 'justbrowsing', 'BardWasTaken', 'SlimeDaddy', 'ElderGoblin', 'notTobin'];
function nameFor(i, r) { const t = r(); if (t < 0.22 && FUN.length) return FUN.splice(Math.floor(r() * FUN.length), 1)[0]; if (t < 0.5) return pick(NC) + (r() < 0.35 ? pick(['', 'x', 'z', '_', 'y']) + (r() < 0.4 ? ri(2, 99) : '') : ''); const n = pick(NA) + pick(NB); return r() < 0.3 ? n.toLowerCase() + (r() < 0.5 ? ri(1, 99) : '') : r() < 0.15 ? 'x' + n + 'x' : n; }
const STYLE = ['grinder', 'grinder', 'grinder', 'social', 'trader', 'lfg', 'grinder', 'social'];
const fieldMaps = () => MAPS.filter(m => m.kind === 'field' && !m.special && m.level);
const townMaps = () => MAPS.filter(m => m.kind === 'town');

const ROSTER = 250;
export function makeRoster(seed = 7) {
  let s = seed; const r = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const used = new Set(), list = [], fm = fieldMaps(), tm = townMaps();
  // the first 170 are the folk of these roads (levels 3-40); the rest are veterans, from 41 to the cap, with a few at the very top
  for (let i = 0; i < ROSTER; i++) {
    let name; do { name = nameFor(i, r); } while (used.has(name.toLowerCase()) || name.length > 16); used.add(name.toLowerCase());
    const vet = i >= 170, lvl = !vet ? clamp(Math.round(3 + Math.pow(r(), 1.2) * 35), 3, 40) : i >= ROSTER - 6 ? NPC_MAX_LEVEL : clamp(Math.round(41 + Math.pow(r(), 1.35) * (NPC_MAX_LEVEL - 41)), 41, NPC_MAX_LEVEL), g = r() < 0.72 ? GUILDS[Math.floor(r() * GUILDS.length)] : null;
    const f = { id: i, name, cls: CLASS_IDS[Math.floor(r() * CLASS_IDS.length)], lvl, guild: g ? g.name : '', bad: r() < 0.24, style: STYLE[Math.floor(r() * STYLE.length)], friend: 0, map: null, xpT: 0, seed: Math.floor(r() * 1e9) };
    assign(f, fm, tm, r); list.push(f);
  }
  return list;
}
function assign(f, fm, tm, r = Math.random) {
  if (f.lvl > 50) { f.map = r() < 0.12 ? (MAPS.find(m => m.kind === 'arena') || tm[0]).id : tm[Math.floor(r() * tm.length)].id; return; }      // nothing out there for them any more: they show off in town
  if (f.style === 'trader' || f.style === 'social' || r() < 0.3) { f.map = tm[Math.floor(r() * tm.length)].id; return; }
  // people hunt at or a little under their own level: they are further along than a map's newcomers
  let ok = fm.filter(m => m.level <= f.lvl && m.level >= f.lvl - 6);
  if (!ok.length) ok = fm.filter(m => Math.abs(m.level - f.lvl) <= 4);
  const m = ok.length ? ok[Math.floor(r() * ok.length)] : fm[Math.floor(r() * fm.length)];
  f.map = m.id;
}
export const guildOf = (name) => GUILDS.find(g => g.name === name);

/** Make the live hero for a roster entry. lvl: level-synced to this (parties, dungeons, duels); the finery they have earned stays on show. */
export function spawnFake(f, x, y, lvl) {
  if (!f.data || (lvl && f.data.lvl !== lvl) || f.data.lvl !== (lvl || f.lvl)) { const L = lvl || f.lvl; f.data = { name: f.name, cls: f.cls, lvl: L, equip: kitFor(f.cls, L, f.bad ? 0 : chance(0.2) ? 1 : 0, Math.max(L, f.lvl)), ranks: {}, bar: [], guild: f.guild, sp: Math.max(0, L - 1) }; const h0 = new Hero(f.data, 0, 0); autoSpend(f.data); }
  const h = new Hero(f.data, x, y); h.fake = f; h.guild = f.guild; h.guildColor = guildOf(f.guild)?.color; h.brain = new Bot(h); h.chatT = rnd(3, 30); h.spawnT = 0.3;
  h.body.place(G.map.geo, x, y); f.live = h;
  return h;
}
/** Bring a live veteran down to your level for as long as you travel together (no level-400 stranger clears your dungeon). */
export function syncTo(h, L) {
  const f = h.fake; if (!f || h.lvl <= L) return false;
  const shown = h.equip, d = { name: f.name, cls: f.cls, lvl: L, equip: kitFor(f.cls, L, 0, f.lvl), ranks: {}, bar: [], guild: h.guild, sp: Math.max(0, L - 1) };
  for (const s in shown) { const w = shown[s]; if (!w) continue;                    // the same clothes, at your level's strength
    if (d.equip[s]) Object.assign(d.equip[s], { name: w.name, rarity: w.rarity, look: w.look, sock: w.sock, ench: w.ench, plus: w.plus });
    else d.equip[s] = { ...w, stats: {} }; }
  new Hero(d, 0, 0); autoSpend(d); f.data = h.data = d; h.cd = {}; h.recompute(true); return true;
}
export const SYNC_OVER = 5;
/** How many other players a map holds at once. */
function wantFor(def) {
  if (def.kind === 'town') return 11; if (def.kind === 'hall') return 0; if (def.kind === 'arena') return 4;
  if (def.special === 'breach') return 3; return def.w > 6000 ? 4 : 3;
}
const canCome = (f, def) => !f.inParty && !f.companion && f.map !== def.id && !(f.live && G.actors.includes(f.live)) &&
  (def.kind === 'town' || def.kind === 'arena' || (def.special === 'breach' && f.lvl <= Math.max(50, G.player.lvl + 10)) || (f.lvl >= (def.level || 1) && f.lvl <= (def.level || 1) + 7));
/** The mob kinds the player's own quests ask for (other players leave those to you where they can). */
function playerQuestMobs() { const s = new Set(); try { for (const q of Q.activeList()) { const o = Q.objective(q); if (o && o.mob) s.add(o.mob); } } catch {} return s; }
/** Someone on a hunting map is part-way through a kill quest of their own, for one of the map's kinds. */
function questFor(f, def, avoid, taken, local) {
  if (f.q && f.q.map === def.id && f.q.have < f.q.need && (!local || local.has(f.q.mob))) return f.q;
  let kinds = (def.mobs || []).map(m => m[0]).filter(id => mobDef(id)); if (!kinds.length) return null;
  if (local) { const k = kinds.filter(id => local.has(id)); if (k.length) kinds = k; }        // something that actually lives where they hunt
  let pool = kinds.filter(k => !avoid.has(k)); if (!pool.length) pool = kinds;
  pool.sort((a, b) => (taken.get(a) || 0) - (taken.get(b) || 0) || (hashStr(a) + f.seed) % 97 - (hashStr(b) + f.seed) % 97);
  const mob = pool[0], need = ri(14, 30);
  return { map: def.id, mob, need, have: Math.floor(need * rnd(0.2, 0.7)) };
}
const PERSONA = ['hunter', 'hunter', 'hunter', 'camper', 'camper', 'passer'];
/** Give a live fake its reason to be on this map: where it hunts, what for, at what pace. */
function settle(h, M, slot, nSlots, opts = {}) {
  const def = M.def, f = h.fake, geo = M.geo;
  if (def.kind === 'town' || def.kind === 'arena') { h.brain.goal = { type: 'town' }; return; }
  const doors = M.portals.filter(p => p.to && !p.hidden);
  const persona = opts.persona || (doors.length > 1 && chance(0.6) ? pick(PERSONA) : pick(PERSONA.slice(0, 5)));
  if (persona === 'passer' && doors.length > 1) {          // just walking through to somewhere else (as often as not, past you)
    const P = G.player, past = doors.filter(d => (d.x - h.x) * (P.x - h.x) > 0 && Math.abs(d.x - h.x) > Math.abs(P.x - h.x));
    const far = (past.length && chance(0.6) ? past : doors).slice().sort((a, b) => Math.abs(b.x - h.x) - Math.abs(a.x - h.x))[0];
    h.brain.goal = { type: 'goto', x: far.x, plat: far.plat, tol: 30, then: () => leaveMap(h, far) }; return;
  }
  // each hunter has a stretch of the map to itself, so they spread out instead of trailing each other
  const W = geo.w / nSlots, zx1 = slot * W, zx2 = (slot + 1) * W;
  let zone = [zx1 - 120, zx2 + 120];
  if (opts.near) { const P = G.player; zone = [Math.max(0, P.x - 700), Math.min(geo.w, P.x + 700)]; }      // (one of them works your stretch: their lives play where you can see them)
  if (persona === 'camper') {                                  // farming one ledge's spawns
    const ps = geo.plats.filter(p => !p.small && p.x2 > zx1 && p.x1 < zx2 && M.spawns.some(s => s.plat === p));
    const p = ps.length ? pick(ps) : null; if (p) zone = [Math.max(p.x1, zx1 - 200) - 60, Math.min(p.x2, zx2 + 200) + 60];
  }
  const local = new Set(M.spawns.filter(sp => sp.mob && sp.x >= zone[0] && sp.x <= zone[1]).map(sp => sp.mob));
  f.q = questFor(f, def, opts.avoid || playerQuestMobs(), opts.taken || new Map(), local.size ? local : null);
  h.brain.goal = { type: 'grind', range: 1500, zone, prefer: f.q && f.q.mob, pace: rnd(0.6, 1.7) };
}
function placeIn(M, zone) {
  const ps = M.geo.plats.filter(q => !q.small && (!zone || (q.x2 > zone[0] + 60 && q.x1 < zone[1] - 60))), p = pick(ps.length ? ps : M.geo.plats.filter(q => !q.small));
  const x1 = Math.max(p.x1 + 80, zone ? zone[0] : -1e9), x2 = Math.min(p.x2 - 80, zone ? zone[1] : 1e9);
  return { x: x2 > x1 ? rnd(x1, x2) : (p.x1 + p.x2) / 2, y: p.y - 10 };
}
/** Fill a map with the players who are "there". */
export function populate(M) {
  const def = M.def, P = G.player; if (M.instance || def.kind === 'dungeon' || def.kind === 'raid') return;
  const here = G.roster.filter(f => f.map === def.id && !f.inParty && !f.companion);
  const want = wantFor(def);
  // people drift: top the map up from elsewhere, send the surplus away
  while (here.length < want) { let pool = G.roster.filter(f => canCome(f, def)); if (!pool.length) pool = G.roster.filter(f => f.map !== def.id && !f.inParty && !f.companion && Math.abs(f.lvl - (def.level || P.lvl)) <= 5); if (!pool.length) break; const f = pick(pool); f.map = def.id; here.push(f); }
  for (const f of here.splice(want)) f.map = pick(townMaps()).id;
  const avoid = playerQuestMobs(), taken = new Map(), slots = here.slice().sort(() => Math.random() - 0.5);
  slots.forEach((f, i) => {
    if (f.live && G.actors.includes(f.live)) return;
    const field = def.kind === 'field', zone = field ? [i * def.w / slots.length, (i + 1) * def.w / slots.length] : null;
    const at = placeIn(M, zone), h = spawnFake(f, at.x, at.y);
    G.actors.push(h);
    settle(h, M, i, slots.length, { avoid, taken, persona: field && i === 0 && slots.length > 2 && chance(0.5) ? 'passer' : null, near: field && i === 1 && chance(0.6) });
    if (f.q) taken.set(f.q.mob, (taken.get(f.q.mob) || 0) + 1);
  });
}
/** A fake walks out through a portal: gone from this map, on to wherever it leads. */
export function leaveMap(h, po) {
  const f = h.fake, i = G.actors.indexOf(h); if (i >= 0) G.actors.splice(i, 1);
  release(h);      // (what chased them loses the scent and walks home: folk.js, brain.js evade)
  for (const s of h.summons) s.dead = true; h.target = null;
  G.parts.burst(h.x, h.cy, 10, { shape: 'glow', speed: 60, life: 0.5, size: 20, size2: 6, col: po && po.color ? po.color : [0.5, 0.7, 1], add: 1, a: 0.8 });
  if (f) { f.live = null; const to = po && po.to && MAPS.find(m => m.id === po.to); f.map = to && !to.dungeon ? to.id : pick(townMaps()).id; if (f.q && f.q.have >= f.q.need) { f.q = null; if (f.lvl < NPC_MAX_LEVEL && chance(0.4)) { f.lvl++; f.data = null; } } }
}
/** Now and then someone comes through a portal, and people who finished up here head off. */
let comeT = 25;
function traffic(dt) {
  const M = G.map, def = M.def; if (M.instance || def.kind === 'hall' || def.kind === 'dungeon' || def.kind === 'raid') return;
  const fakes = G.actors.filter(a => a.kind === 'hero' && a.fake && !a.inParty && a.team !== 2);
  // finished their quest here: off to hand it in
  for (const h of fakes) {
    const f = h.fake, g = h.brain && h.brain.goal; if (!f.q || f.q.have < f.q.need || !g || g.type !== 'grind' || h.dead) continue;
    const doors = M.portals.filter(p => p.to && !p.hidden); if (!doors.length) continue;
    const town = doors.find(p => MAPS.find(m => m.id === p.to)?.kind === 'town'), po = town || doors.slice().sort((a, b) => Math.abs(a.x - h.x) - Math.abs(b.x - h.x))[0];
    if (chance(0.5)) say(h, pick(['last one. heading in', 'quest done, cya all', 'finally. back to town', 'ty for the spawns', 'done here o7', 'thats ' + f.q.need + '/' + f.q.need + ', bye']));
    h.brain.goal = { type: 'goto', x: po.x, plat: po.plat, tol: 30, then: () => leaveMap(h, po) };
  }
  const short = wantFor(def) - fakes.length;
  comeT -= dt; if (comeT > 0) return; comeT = short > 1 ? rnd(6, 14) : rnd(14, 34);
  if (short <= 0) return;
  const doors = M.portals.filter(p => p.to && !p.hidden && Math.abs(p.x - G.player.x) > 200), pool = G.roster.filter(f => canCome(f, def));
  if (!doors.length || !pool.length) return;
  const f = pick(pool), po = chance(0.3) ? doors.slice().sort((a, b) => Math.abs(a.x - G.player.x) - Math.abs(b.x - G.player.x))[0] : pick(doors); f.map = def.id;      // (a third come in by the door nearest you)
  const h = spawnFake(f, po.x, po.y - 10); G.actors.push(h);
  G.game.petFor(h);
  const taken = new Map(); for (const o of fakes) if (o.fake.q) taken.set(o.fake.q.mob, (taken.get(o.fake.q.mob) || 0) + 1);
  // take the stretch of map the fewest others are working
  const n = Math.max(wantFor(def), fakes.length + 1), used = new Array(n).fill(0);
  for (const o of fakes) used[Math.min(n - 1, Math.floor(o.x / def.w * n))]++;
  let slot = 0; for (let i = 1; i < n; i++) if (used[i] < used[slot]) slot = i;
  settle(h, M, slot, n, { taken, near: chance(0.3) });
}

// ------------------------------------------------------------------ talk
const areaKey = () => (G.map.def.area in SOLO.per_area ? G.map.def.area : null);
function fill(text, h, extra = {}) {
  const M = G.map, mobs = (M.def.mobs || []).map(m => m[0]), f = h && h.fake;
  const mobName = () => { const a = G.actors.find(o => o.kind === 'mob' && !o.dead); return a ? a.name : 'ghoul'; };
  return text.replace(/\{(\w+)\}/g, (_, k) => {
    switch (k) {
      case 'me': return h ? h.name : ''; case 'you': return G.player.name; case 'cls': return className(h ? h.cls : G.player.cls);
      case 'map': return M.def.name; case 'mob': return mobName(); case 'item': return pick(['Ashen Greaves', 'Vigil Casque', 'Gallows Falchion', 'Mourning Signet', 'Bell-Warden\'s Plate', 'Wyrm-Etched Bow', 'Reliquary Orb', 'Thornwall Aegis', 'Pallid Hood', 'Cinder Rod']);
      case 'gold': return String(pick([40, 120, 250, 500, 800, 1200, 2500, 4000, 9000])); case 'guild': return (f && f.guild) || 'my guild'; case 'rival': return guildOf(f && f.guild)?.rival || pick(GUILDS).name;
      case 'lvl': return String(h ? h.lvl : 1); case 'npc': return pick(Object.values(NPCS)).name; case 'boss': return extra.boss || 'the boss'; case 'dungeon': return extra.dungeon || pick(DUNGEONS).name;
      case 'a': case 'b': case 'c': case 'd': return extra.names ? extra.names['abcd'.indexOf(k)] || 'you' : 'friend';
    } return '';
  });
}
/** A stranger says something: out of a fight it stops and types first (folk.js), then the bubble and the chat line. */
export function say(h, text, kind = 'say', chan = 'say') { if (!typing(h, text, kind, chan)) utter(h, text, kind, chan); }
function soloLine(h) {
  const M = G.map.def, f = h.fake, town = M.kind === 'town' || M.kind === 'arena';
  const r = Math.random(); let cat;
  if (town) cat = f.style === 'trader' && r < 0.6 ? 'trade' : r < 0.3 ? 'town_idle' : r < 0.42 ? 'trade' : r < 0.52 ? 'lore' : r < 0.62 ? (f.bad ? 'rude' : 'kind') : r < 0.72 ? 'lfg' : r < 0.8 ? 'afk' : r < 0.9 && f.guild ? 'rival' : 'town_idle';
  else cat = h.hp < h.maxHp * 0.3 ? 'low_hp' : r < 0.45 ? 'grind' : r < 0.6 && areaKey() ? 'area' : r < 0.7 ? (f.bad ? 'rude' : 'kind') : r < 0.78 ? 'ks' : r < 0.86 ? 'lfg' : r < 0.93 ? 'lore' : 'grind';
  if (r > 0.94) { const pc = SOLO.per_class[h.cls]; if (pc) return pick(pc); }
  const pool = cat === 'area' ? SOLO.per_area[areaKey()] : SOLO[cat]; return pick(pool || SOLO.grind);
}
let convo = null, shoutT = 14, gossipT = 20, guildT = 30, partyT = 6;
export function tickSocial(dt) {
  const M = G.map, P = G.player; if (!M) return;
  const fakes = G.actors.filter(a => a.kind === 'hero' && a.fake && !a.dead);
  traffic(dt); folkWorld(dt);
  // a running conversation plays line by line
  // (the next line of a conversation waits while someone in it is still typing: folk.js)
  if (convo) { if (!convo.cast.some(a => a.brain && a.brain.typing)) convo.t -= dt; if (convo.t <= 0) { const l = convo.lines[convo.i++]; if (!l) convo = null; else { const sp = convo.cast[l[0]]; if (sp && !sp.dead && G.actors.includes(sp)) { say(sp, fill(l[1], sp, { names: convo.names }), convo.kind); const o = convo.cast[(l[0] + 1) % convo.cast.length]; if (o) sp.body.face = o.x >= sp.x ? 1 : -1; } convo.t = 2.2 + l[1].length * 0.04; } } }
  for (const h of fakes) {
    if (h.inParty || h.team === 2) continue;
    h.chatT -= dt;
    if (h.chatT <= 0) {
      h.chatT = rnd(14, 46) * (M.def.kind === 'town' ? 1.9 : 1.5);
      if (Math.abs(h.x - P.x) > 1200) continue;
      // near the player? sometimes speak to them
      if (Math.abs(h.x - P.x) < 240 && Math.abs(h.y - P.y) < 120 && chance(0.25)) { say(h, fill(pick(SOLO.greet_player), h)); continue; }
      // near another player? sometimes start a little scene
      if (!convo && chance(0.33)) { const others = fakes.filter(o => o !== h && !o.inParty && Math.abs(o.x - h.x) < 420 && Math.abs(o.y - h.y) < 80); if (others.length) { startConvo(h, others); continue; } }
      say(h, fill(soloLine(h), h));
    }
  }
  // NPCs mutter and gossip
  gossipT -= dt;
  if (gossipT <= 0) {
    gossipT = rnd(9, 22); const ns = M.npcs.filter(n => Math.abs(n.x - P.x) < 1100);
    if (ns.length) { const n = pick(ns);
      if (!convo && ns.length > 1 && chance(0.3)) { const o = ns.filter(q => q !== n).sort((a, b) => Math.abs(a.x - n.x) - Math.abs(b.x - n.x))[0]; const src = chance(0.6) ? pick(CONVOS.npc_gossip) : pick(CHATS); convo = { cast: [n, o], lines: src.lines.filter(l => l[0] < 2), i: 0, t: 0.5, kind: 'npc', names: [n.name, o.name] }; }
      else { const lines = n.N.idle && n.N.idle.length ? n.N.idle : BARKS.any.map(b => b[0]); const L = pick(lines), [text, pose] = Array.isArray(L) ? L : [L]; n.speak(text, 'npc', 4.5); n.sayDur = 4.5; n.emote = pose || pick(['happy', 'point', 'thinking', 'curious', 'proud', 'worried']); n.emoteT = 4; } }
  }
  // the town crier's horn: world shouts
  shoutT -= dt; if (shoutT <= 0) { shoutT = rnd(16, 40); const f = pick(G.roster); emit('chat', { chan: 'shout', from: f.name, guild: f.guild, text: fill(pick(SOLO.shout), { name: f.name, fake: f, cls: f.cls, lvl: f.lvl }) }); }
  if (G.char.guild) { guildT -= dt; if (guildT <= 0) { guildT = rnd(18, 50); const mates = G.roster.filter(f => f.guild === G.char.guild.name || f.companion); if (mates.length) { const f = pick(mates); emit('chat', { chan: 'guild', from: f.name, text: fill(pick(M.def.kind === 'hall' ? GUILD.hall : GUILD.chat), { name: f.name, fake: f, cls: f.cls, lvl: f.lvl }) }); } } }
  // party banter
  const party = G.actors.filter(a => a.kind === 'hero' && a.inParty && !a.dead);
  if (party.length) { partyT -= dt; if (partyT <= 0) { partyT = rnd(7, 16) * (party.length > 8 ? 0.45 : 1); const h = pick(party), boss = G.actors.find(a => a.kind === 'mob' && a.boss && !a.dead), fighting = G.actors.some(a => a.kind === 'mob' && !a.dead && a.aggro);
    const cat = h.companion && !M.instance ? (fighting ? 'companion_fight' : 'companion_idle') : null;
    const pool = cat ? GUILD[cat] : M.instance && M.instance.raid && chance(0.6) ? PARTY.raid : boss ? (boss.hp < boss.maxHp * 0.3 ? PARTY.boss_low : chance(0.5) ? PARTY.boss_start : PARTY.mid) : fighting ? PARTY.mid : PARTY.idle;
    say(h, fill(pick(pool), h, { boss: boss ? boss.name : null, dungeon: M.instance ? M.instance.name : null }), 'party', 'party'); } }
}
function startConvo(h, others) {
  const M = G.map.def, f = h.fake, o = others[0];
  let pool = M.kind === 'town' ? CONVOS.town : CONVOS.field; const r = Math.random();
  if (M.kind === 'town' && r < 0.2) pool = CONVOS.trade; else if (f.guild && o.fake.guild && f.guild !== o.fake.guild && r < 0.45) pool = CONVOS.rivals; else if (Math.abs(h.x - G.player.x) < 380 && r > 0.8) pool = CONVOS.with_player;
  const c = pick(pool), need = Math.max(...c.lines.map(l => l[0])) + 1, cast = [h, ...others.slice(0, need - 1)]; if (cast.length < need) return;
  for (const a of cast) { a.chatT = rnd(18, 40); if (a.brain && a.brain.goal.type === 'town') { a.brain.wait = c.lines.length * 2.6; } }
  convo = { cast, lines: c.lines, i: 0, t: 0.2, kind: pool === CONVOS.rivals ? 'evil' : 'say', names: cast.map(a => a.name) };
}
/** Bystanders react to something that happened to someone. kind: levelup | death | rare */
export function react(kind, who) {
  const cat = { levelup: 'react_levelup', death: 'react_death', rare: 'react_rare_drop' }[kind]; let n = 0;
  for (const h of G.actors) { if (n >= 3) break; if (h.kind !== 'hero' || !h.fake || h.dead || h === who || Math.abs(h.x - who.x) > 700) continue; if (chance(0.7)) { n++; const d = 0.5 + n * 0.9; G.game.later(d, () => { if (!h.dead && G.actors.includes(h)) say(h, fill(pick(SOLO[cat]), h), h.inParty ? 'party' : 'say'); }); } }
}
export function partyLine(cat, extra) { const party = G.actors.filter(a => a.kind === 'hero' && a.inParty && !a.dead); let i = 0; for (const h of party) { if (i++ >= 3) break; G.game.later(0.4 + i * 1.1, () => { if (!h.dead) say(h, fill(pick(PARTY[cat] || PARTY.idle), h, extra), 'party', 'party'); }); } }
/** Time passes for people off-screen: they level slowly and wander between maps. */
export function driftRoster(dt) {
  const fm = fieldMaps(), tm = townMaps();
  for (const f of G.roster) { if (f.inParty || f.companion) continue; f.xpT += dt * (0.6 + (f.seed % 10) / 10); if (f.xpT > 900 + Math.min(60, f.lvl) * 240) { f.xpT = 0; if (f.lvl < NPC_MAX_LEVEL) f.lvl++; } if (f.map !== G.map.def.id && chance(dt / 240)) assign(f, fm, tm); }
}
export { fill, GUILD, PARTY };
export const SOLO_RIVAL = SOLO.rival, SOLO_GREET = SOLO.greet_player;
