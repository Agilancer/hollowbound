// The flow of the game: boot, new/continue, the frame loop, the player's hands on the
// hero, portals, dungeons and raids, death, saving. UI lives in src/ui and talks to this
// module through G.game (see src/ui/README in the header of ui/ui.js) and G.events.
import { G, emit, rnd, ri, pick, chance, clamp } from '../state.js';
import { down, hit as pressed, endFrame, pollPad, lastInput, pad, lastDevice } from '../core/input.js';
import { audio } from '../core/audio.js';
import { Hero, autoSpend, grantSkills } from './actor.js';
import { Bot, tickMob } from './brain.js';
import { PHYS } from './body.js';
import { cast, ready, tickSummon } from './skillrun.js';
import { tickDots, tickDrops, heal, floater, levelFx, sfxAt, tickFloaters, drawFloaters, tickCombo } from './combat.js';
import { tickLights, drawLights, clearLights } from '../gfx/light.js';
import { SKILLS, xpToNext, CLASSES, classWeapon } from '../data/game.js';
import { loadMap, tickMap, bossAdds, MAP_BY_ID, DUNGEON_BY_ID } from '../world/map.js';
import { MAPS, DUNGEONS } from '../data/world.js';
import { NPCS } from '../data/npcs.js';
import { loadBestiary, mobDef, BEST } from './bestiary.js';
import { bakeShapes, Particles, SHAPES } from '../gfx/fx.js';
import { Text } from '../gfx/text.js';
import { drawActor, drawOverlay, drawShadow, drawDrop } from '../gfx/draw.js';
import { drawBack, drawTerrain, drawFront, ambient } from '../gfx/scene.js';
import { drawGeoLines } from '../gfx/geolines.js';
import { loadNpcMeta, sweepLooks, heroSprite, mobSprite } from '../gfx/sprites.js';
import { loadHeldIndex } from '../gfx/herolook.js';
import * as Q from './quests.js';
import * as S from './social.js';
import { kitFor, makeGear, itemScore, canEquip, POTIONS, setNextItemId, normItem, shownEquip } from './items.js';
import { GEM_IDS, SCROLL_IDS } from '../data/bling.js';
import { TAUNTS, MILESTONES } from '../data/velscour/taunts.js';
import { actions } from './actions.js';
import { Director } from './director.js';
import { givePet, tickPet, drawPet } from './pet.js';
import { tickCritters, drawCritters } from './critters.js';
import { tickSpecials, specialKill } from './specials.js';
import { activeEncounters } from './raid.js';
import { demo3d } from '../gfx/fx3d.js';
import { tickDeeds, deedsBegin, bump } from './deeds.js';
import { tip, tickTips, tipsBegin } from './tips.js';
/** The dodge roll: t seconds at v units/s (easing off), unhurtable for inv, ready again after cd. */
export const DODGE = { t: 0.3, v: 800, inv: 0.34, cd: 1.1 };
/** A draught cannot be drunk again at once: seconds before the next (so a flask is a decision, not a second life bar). */
export const POTION_CD = { hp: 6, mp: 3 };
import { drawChest } from '../gfx/chest3d.js';
export { givePet };

const SAVE_KEY = 'velscour_hollowbound_v1', SLOT_PREFIX = SAVE_KEY + ':';
const newSlot = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
// the single save of earlier builds becomes the first hero slot
function migrateSave() {
  const old = localStorage.getItem(SAVE_KEY); if (!old) return;
  try { const c = JSON.parse(old); if (c && c.cls) { c.slot = c.slot || newSlot(); c.last = c.last || Date.now(); localStorage.setItem(SLOT_PREFIX + c.slot, JSON.stringify(c)); } } catch {}
  localStorage.removeItem(SAVE_KEY);
}
const dust = (a, n) => G.parts.burst(a.x, a.y - 2, n, { shape: 'smoke', speed: 70, life: 0.4, size: 14, size2: 34, col: [0.55, 0.5, 0.45], add: 0, a: 0.35, dir: -Math.PI / 2, arc: Math.PI, front: false });
const timers = [];
const ZOOM_MIN = 0.6, ZOOM_MAX = 2.2;
export const game = {
  ...actions,
  async boot() {
    bakeShapes(G.rd.atlas); G.text = new Text(G.rd.atlas); G.parts = new Particles();
    await Promise.all([loadBestiary(), loadNpcMeta(), loadHeldIndex()]);
    G.heroes = []; G.roster = S.makeRoster(7);
  },
  // Saves: one localStorage entry per hero (SAVE_KEY + ':' + slot), so every hero you have
  // played stays on this device and the title's hero select can pick any of them.
  heroes() {
    const out = [];
    try {
      migrateSave();
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i); if (!k || !k.startsWith(SLOT_PREFIX)) continue;
        try { const c = JSON.parse(localStorage.getItem(k)); if (c && c.cls) out.push({ slot: k.slice(SLOT_PREFIX.length), name: c.name, cls: c.cls, lvl: c.lvl, map: MAP_BY_ID.get(c.map)?.name, guild: c.guild?.name || '', playT: c.playT || 0, last: c.last || 0, kills: c.kills || 0, quests: Object.keys(c.quests?.done || {}).length, equip: c.equip ? shownEquip(c) : {} }); } catch {}
      }
    } catch {}
    return out.sort((a, b) => b.last - a.last || b.lvl - a.lvl);
  },
  hasSave() { return this.heroes().length > 0; },
  saveInfo(slot) { const l = this.heroes(); return (slot ? l.find(i => i.slot === slot) : l[0]) || null; },
  save() {
    const c = G.char; if (!c) return;
    if (!c.slot) c.slot = newSlot();
    c.map = G.map && !G.map.instance ? G.map.def.id : c.map; c.playT = (c.playT || 0) + (G.time - (c._t0 || G.time)); c._t0 = G.time; c.last = Date.now();
    c.roster = G.roster.map(f => [f.id, f.lvl, f.map, f.friend, f.companion ? 1 : 0, f.guild]);
    try { localStorage.setItem(SLOT_PREFIX + c.slot, JSON.stringify(c, (k, v) => (k === '_t0' ? undefined : v))); } catch (e) { console.warn('save failed', e); }
  },
  deleteSave(slot = G.char?.slot) {
    if (!slot) return; try { localStorage.removeItem(SLOT_PREFIX + slot); } catch {}
    if (G.char && G.char.slot === slot) G.char = null;        // so the unload save cannot bring it back
  },
  /** A hero as a file's text: everything the save holds, so it can be carried to another browser or kept safe. */
  exportHero(slot = G.char?.slot) {
    if (G.char && G.char.slot === slot) this.save();
    const raw = slot && localStorage.getItem(SLOT_PREFIX + slot); if (!raw) return null;
    const c = JSON.parse(raw); return { name: `hollowbound-${String(c.name || 'hero').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-lv${c.lvl}.json`, text: JSON.stringify({ game: 'velscour-hollowbound', v: 1, exported: new Date().toISOString(), hero: c }) };
  },
  /** Read a hero back from an exported file. Returns { slot, name, lvl, cls } or throws with a reason a person can read. */
  importHero(text) {
    let d; try { d = JSON.parse(text); } catch { throw new Error('That file is not a Hollowbound hero.'); }
    const c = d && d.game === 'velscour-hollowbound' ? d.hero : null;
    if (!c || typeof c !== 'object' || !CLASSES[c.cls] || typeof c.name !== 'string' || !(c.lvl >= 1) || !c.equip || !Array.isArray(c.bag) || !c.quests) throw new Error('That file is not a Hollowbound hero.');
    c.lvl = Math.min(500, Math.floor(c.lvl)); c.name = c.name.slice(0, 14);
    // the same hero brought back over itself replaces it; anything else becomes a hero of its own
    const mine = c.slot && localStorage.getItem(SLOT_PREFIX + c.slot), same = mine && (() => { try { const o = JSON.parse(mine); return o.name === c.name && o.cls === c.cls && o.created === c.created; } catch { return false; } })();
    if (!same) c.slot = newSlot();
    c.last = Date.now();
    try { localStorage.setItem(SLOT_PREFIX + c.slot, JSON.stringify(c)); } catch { throw new Error('This browser has no room left to keep that hero.'); }
    return { slot: c.slot, name: c.name, lvl: c.lvl, cls: c.cls, replaced: !!same };
  },
  async newGame({ name, cls, slot }) {
    const c = { v: 1, slot: slot || newSlot(), name: name || 'Hero', cls, lvl: 1, xp: 0, sp: 0, equip: {}, ranks: {}, bar: [], autoSkills: false, gold: 60, bag: [], bagMax: 40, potions: { hp: 8, mp: 5 }, etc: {},
      quests: { active: {}, done: {} }, map: 'hh_west', guild: null, kills: 0, deaths: 0, settings: { ...G.settings }, autoGear: true, lootRule: 1, tips: {}, st: {}, deeds: {}, created: Date.now() };
    const kit = kitFor(cls, 1); c.equip = { weapon: kit.weapon, body: kit.body, head: kit.head }; if (kit.offhand) c.equip.offhand = kit.offhand;
    for (const k in c.equip) c.equip[k].rarity = 0;
    G.roster = S.makeRoster(7);                                // the other players start fresh for every hero
    await this.begin(c);
  },
  async loadGame(slot) {
    slot = slot || this.saveInfo()?.slot; if (!slot) throw new Error('no saved hero');
    const c = JSON.parse(localStorage.getItem(SLOT_PREFIX + slot)); c.slot = slot;
    if (c.pet === 'wf0' || /^bs/.test(c.pet || '')) delete c.pet;       // the grey wolf every hero used to start with
    let mx = 1; for (const it of [...c.bag, ...Object.values(c.equip)]) if (it && it.id >= mx) mx = it.id + 1; setNextItemId(mx);
    for (const it of [...c.bag, ...Object.values(c.equip), ...(c.stash || [])]) normItem(it);
    G.roster = S.makeRoster(7);                                // friends, companions and guildmates belong to this hero
    for (const r of c.roster || []) { const f = G.roster[r[0]]; if (f) { f.lvl = Math.max(f.lvl, r[1]); f.map = r[2]; f.friend = r[3]; f.companion = !!r[4]; f.guild = r[5] ?? f.guild; } }
    Object.assign(G.settings, c.settings || {});
    await this.begin(c);
  },
  async begin(c) {
    timers.length = 0; G.char = c; c._t0 = G.time; tipsBegin(); G._sold = null; G.combo = null;
    if (!c.gems) { c.gems = {}; c.scrolls = c.scrolls || {}; c.metal = c.metal || 0; const a = GEM_IDS.slice().sort(() => Math.random() - 0.5); for (let i = 0; i < 3; i++) c.gems[a[i] + ':0'] = 1; c.scrolls[SCROLL_IDS[Math.floor(Math.random() * SCROLL_IDS.length)]] = 1; this.later(14, () => emit('toast', { text: "Zafir's gift: three gems and a scroll. Open your bag, then Gems & upgrades.", kind: 'quest' })); }
    for (const f of G.roster) if (f.name.toLowerCase() === c.name.toLowerCase()) f.name = 'x' + f.name.slice(0, 13) + 'x';      // nobody else answers to your name
    const P = G.player = new Hero(c, 0, 0); P.isPlayer = true; P.guild = c.guild ? c.guild.name : ''; P.guildColor = '#7ae0a0'; P.bot = new Bot(P); P.director = new Director(P);
    G.actors = [P]; G.party = []; G.auto = !!c.auto;
    for (const k of ['music', 'sfx', 'amb']) audio.setVolume(k, G.settings[k]);
    await this.travel(MAP_BY_ID.has(c.map) ? c.map : 'hh_square', MAP_BY_ID.has(c.map) ? c.from || null : null);
    // companions walk with you from the start
    for (const f of G.roster) if (f.companion) this.joinParty(f, true);
    deedsBegin(); G.mode = 'play'; emit('started', {});
    if (!Object.keys(c.quests.done).length && !Object.keys(c.quests.active).length) { const t = G.map.npcs.find(n => n.npcId === 'tobin'); if (t) { P.body.place(G.map.geo, t.x + 72); P.body.face = -1; G.cam.x = P.x - G.cam.viewW / 2; this.clampCam(); } }
    if (!Object.keys(c.quests.done).length && !Object.keys(c.quests.active).length) this.later(1.2, () => emit('toast', { text: 'Welcome to Herrington Hollow. Speak with Old Tobin.', kind: 'quest' }));
  },
  later(t, fn) { timers.push({ t, fn }); },
  /** A showcase of the 3D spell meshes round the player (gfx/fx3d.js): demo3d(), demo3d(true) to repeat, demo3d(false) to stop. */
  demo3d: (repeat) => demo3d(repeat),

  // ---------------------------------------------------------------- travel
  // one journey at a time: a second request waits for the first to arrive
  travel(id, from, inst) { const run = () => this._travel(id, from, inst); this._trip = (this._trip || Promise.resolve()).then(run, run); return this._trip; },
  async _travel(id, from, inst) {
    G.loading = true; emit('loading', { on: true, name: MAP_BY_ID.get(id)?.name });
    G.rd.post.dark = 1;
    const M = await loadMap(id, from, inst || null); clearLights();
    S.populate(M); Q.onMap(); Q.refreshMarks();
    if (M.def.kind === 'town') G.actors = G.actors.filter(a => a.kind !== 'mob');      // the Hollow's streets are safe
    G.heroes = G.actors.filter(a => a.kind === 'hero');
    for (const h of G.heroes) this.petFor(h);
    // you step out of the door you came through, facing into the map, and stand there while the fade clears
    const P = G.player; P.body.face = P.x > M.geo.w / 2 ? -1 : 1; this.arriveT = 1.1;
    const cam = G.cam; cam.x = P.x - cam.viewW / 2 + P.face * 40; cam.y = P.y - cam.viewH * 0.64; this.clampCam();
    // hold the dark until the new place's art is on the GPU: never a frame of bare sky
    for (const t0 = performance.now(); G.rd.atlas.loading > 0 && performance.now() - t0 < 4000;) { G.rd.post.dark = 1; await new Promise(r => setTimeout(r, 30)); }
    G.rd.post.dark = 1;
    G.loading = false; emit('loading', { on: false }); audio.sfx('portal');
    if (!inst) { G.char.map = id; G.char.from = from || null; const v = G.char.visited = G.char.visited || []; if (!v.includes(id)) { if (v.length) audio.sting(M.def.kind === 'town' ? 'bells' : 'found'); v.push(id); } this.save(); }
    if (M.def.kind === 'town') { const P = G.player; P.hp = P.maxHp; if (P.cls !== 'barbarian') P.mp = P.maxMp; }
    return M;
  },
  petFor(h) {
    const fam = (BEST.groups.familiars || []).filter(d => !/slime|puddle/i.test(d.name) && !/^blue/.test(d.sheet)); if (!fam.length) return;
    const id = h.isPlayer ? G.char.pet : h.fake && (h.fake.seed % 100) < 38 ? fam[h.fake.seed % fam.length].id : null; if (id) givePet(h, id, 'map');
  },
  portalNear() { const P = G.player; let best = null; for (const po of G.map.portals) if (Math.abs(po.x - P.x) < 62 && Math.abs(po.y - P.y) < 30) best = po; return best; },
  async usePortal(po) {
    if (G.loading || !po) return;
    const M = G.map, inst = M.instance;
    if (po.dungeon) { emit('dungeonGate', { dungeon: DUNGEON_BY_ID.get(po.dungeon) }); return; }
    if (inst) {
      const i = inst.rooms.indexOf(M.def.id), ti = inst.rooms.indexOf(po.to);
      if (ti > i && !M.cleared) { emit('toast', { text: 'The way is sealed until the room is cleared.' }); audio.sfx('ui_error'); return; }
      if (ti < 0) { await this.leaveDungeon(); return; }
      inst.i = ti; await this.travel(po.to, M.def.id, inst); S.partyLine(ti === inst.rooms.length - 1 ? 'boss_start' : 'pull', { boss: inst.bossName, dungeon: inst.name }); return;
    }
    const tgt = MAP_BY_ID.get(po.to); if (!tgt) return;
    if (tgt.kind === 'hall' && !G.char.guild) { emit('toast', { text: 'The Charterhouse opens only to chartered guilds. Speak with the registrar.' }); audio.sfx('ui_error'); return; }
    await this.travel(po.to, M.def.id);
  },
  async enterDungeon(id) {
    const D = DUNGEON_BY_ID.get(id); if (!D) return;
    const P = G.player, size = D.party || 5, raid = D.kind === 'raid';
    // fill the party from players looking for a group
    const have = G.actors.filter(a => a.kind === 'hero' && a.inParty).length + 1;
    const pool = G.roster.filter(f => !f.inParty && !f.companion).sort(() => Math.random() - 0.5);
    const want = ['paladin', 'lancer', 'bard', 'totem_master'];      // a wall and a mender first, if any are about
    pool.sort((a, b) => (want.includes(b.cls) ? 1 : 0) - (want.includes(a.cls) ? 1 : 0));
    for (let i = have; i < size && pool.length; i++) { const f = pool.shift(); this.joinParty(f, false, Math.max(D.level, Math.min(P.lvl, D.level + 4)) + ri(-1, 1), true); }
    const inst = { id, name: D.name, raid, level: Math.max(D.level, Math.min(P.lvl - 1, D.level + 6)), rooms: D.rooms, i: 0, bossName: D.boss?.name, from: G.map.def.id };
    emit('toast', { text: (raid ? 'Raid formed: ' : 'Party formed: ') + D.name, kind: 'quest' });
    await this.travel(D.rooms[0], G.map.def.id, inst);
    S.partyLine('form', { dungeon: D.name, boss: inst.bossName });
  },
  async leaveDungeon() {
    const inst = G.map.instance; if (!inst) return;
    for (const h of G.actors.filter(a => a.kind === 'hero' && a.inParty && a.tempParty)) this.leaveParty(h, true);
    await this.travel(inst.from, inst.id);
  },
  bossAdds(m, n) { bossAdds(G.map, m, n); },

  // ---------------------------------------------------------------- hooks from combat
  onKill(m) {
    const c = G.char; c.kills++; G.map.kills++; Q.onKill(m); specialKill(m);
    if (G.map.def.special === 'breach' && G.map.kills % 40 === 0) { const lords = G.map.kills % 120 === 0 ? G.map.breachBosses.filter(x => x.knight) : [], d = pick(lords.length ? lords : G.map.breachBosses), s = {      // (every third thing through the Breach is one of the fifty boss knights)
       mob: d.id, x: clamp(G.player.x + 400, 200, G.map.geo.w - 200), y: G.player.y, plat: G.player.body.plat || G.map.geo.plats[0], boss: true, respawn: Infinity }; G.map.spawns.push(s); import('../world/map.js').then(mm => mm.spawnAt(G.map, s)); emit('toast', { text: 'The Breach tears wider. Something vast steps through.', kind: 'boss' }); }
    if (m.boss) { emit('bossDown', { name: m.name }); S.partyLine('win', {}); if (G.map.instance && G.map.def.id === G.map.instance.rooms.at(-1)) { const id = G.map.instance.id, lv = G.map.instance.level; const raid = !!G.map.instance.raid; this.later(1.5, () => { Q.onDungeon(id); bump(raid ? 'raid' : 'dng'); emit('dungeonDone', { dungeon: DUNGEON_BY_ID.get(id) }); G.char.gold += 150 * lv; emit('bag'); }); } }
  },
  questDrops: (m) => Q.questDrops(m),
  questWants: (id) => Q.wants(id),
  onCollect: (n) => Q.onCollect(n),
  onLevel(lvl) {
    Q.onLevel(); S.react('levelup', G.player); this.save(); if (!G.char.autoSkills && !G.auto) tip('level');
    // Velscour notices
    const ms = MILESTONES && MILESTONES[lvl], pool = TAUNTS[pick(Object.keys(TAUNTS))];
    const line = (ms ? ms[1] : pick(pool)).replace(/\{name\}/g, G.char.name).replace(/\{class\}/g, CLASSES[G.char.cls].name).replace(/\{level\}/g, lvl);
    emit('taunt', { lines: line.split('|'), lvl });
  },
  onHeroDied(h) {
    S.react('death', h);
    if (h.inParty || h.companion) { this.later(G.map.instance ? 9 : 6, () => { if (!G.actors.includes(h)) return; h.dead = false; h.deadT = 0; h.hp = h.maxHp * 0.6; h.alpha = 1; h.inv = 2; const L = G.player; h.body.place(G.map.geo, L.x - 40, L.y - 10); levelFx(h); }); if (G.map.instance) S.partyLine('wipe', {}); }
    else if (h.team === 2) { this.duelCheck(); }
    else { S.release(h); this.later(S.folkDied(h) ? 20 : 7, () => { if (!G.actors.includes(h) || !h.dead) return; h.dead = false; h.deadT = 0; h.hp = h.maxHp; h.alpha = 1; const po = G.map.portals.slice().sort((a, b) => Math.abs(a.x - h.x) - Math.abs(b.x - h.x))[0]; h.body.place(G.map.geo, po ? po.x : 200, po ? po.y - 10 : null); h.spawnT = 0.3; }); }      // (a stranger who fell: what hunted it goes home; a healer may come (folk.js), else back at a door)
  },
  async respawn() {
    const P = G.player, c = G.char; c.deaths++; tip('death');
    c.xp = Math.max(0, c.xp - Math.round(xpToNext(c.lvl) * 0.04));
    P.dead = false; P.deadT = 0; P.alpha = 1; P.recompute(true); P.inv = 3; P.hurtInv = false; P.buffs.length = 0; P.dots.length = 0;
    // in a dungeon the party carries you back to the room's door; out in the world you wake in town
    if (G.map.instance) { const po = G.map.portals[0], dir = po && po.x > G.map.geo.w / 2 ? -1 : 1; P.hp = P.maxHp * 0.5; P.body.place(G.map.geo, po ? po.x + dir * 170 : 200, po ? po.y - 10 : null); P.body.face = dir; P.portalLock = 1.5; levelFx(P); emit('toast', { text: 'Your party drags you back to your feet.' }); return; }
    if (G.map.def.kind !== 'town') await this.travel('hh_square', null); else P.body.place(G.map.geo, G.map.geo.w / 2);
    emit('toast', { text: 'You awaken in Herrington Hollow.' });
  },
  usePotion(kind) {
    const c = G.char, P = G.player, cdK = kind === 'hp' ? 'potT' : 'mpotT'; if (P.dead || (P[cdK] || 0) > 0 || !(c.potions[kind] > 0)) return false;
    if (kind === 'hp') { if (P.hp >= P.maxHp) return false; heal(P, P.maxHp * POTIONS.hp.pct); } else { if (P.cls === 'barbarian' || P.mp >= P.maxMp) return false; P.mp = Math.min(P.maxMp, P.mp + P.maxMp * POTIONS.mp.pct); floater(P.x, P.cy - 40, '+', 's'); }
    c.potions[kind]--; P[cdK] = POTION_CD[kind]; audio.sfx('potion'); emit('bag'); return true;
  },

  /** For the music: how many foes are on the hero (or its party) near by (a boss engaged counts two), its life, paused. */
  danger() {
    const P = G.player; let n = 0;
    if (!P.dead) for (const a of G.actors) if (a.kind === 'mob' && !a.dead && a.aggro && (a.aggro === P || a.aggro.inParty) && Math.abs(a.x - P.x) < (a.boss ? 1400 : 650) && Math.abs(a.y - P.y) < 360) n += a.boss ? 2 : 1;
    return { threat: n, hp: P.hp / (P.maxHp || 1), paused: !!(G.paused || G.rotated) };
  },

  // ---------------------------------------------------------------- frame
  update(dt) {
    G.dt = dt; G.time += dt; G.frame++;
    pollPad();
    audio.combat(G.mode === 'play' && !G.loading && G.map && G.player ? this.danger() : null);
    for (let i = timers.length - 1; i >= 0; i--) { const t = timers[i]; t.t -= dt; if (t.t <= 0) { timers.splice(i, 1); try { t.fn(); } catch (e) { console.error(e); } } }
    if (G.mode !== 'play' || G.loading || !G.map) { endFrame(); return; }
    const M = G.map, P = G.player, geo = M.geo;
    if (G.paused || G.rotated) { this.camera(dt); endFrame(); return; }      // (rotated: a phone held upright, ui/touch.js)
    if (G.hitStop > 0) { G.hitStop -= dt; G.parts.update(dt * 0.2); this.camera(dt); return; }       // a breath of freeze on a telling blow
    G.heroes = G.actors.filter(a => a.kind === 'hero' && !a.dead);
    this.controlPlayer(dt);
    for (let i = G.actors.length - 1; i >= 0; i--) {
      const a = G.actors[i];
      a.tickBase(dt);
      if (a.dead) { a.deadT += dt; if (a.kind === 'mob' || a.kind === 'summon') { if (!a.body.fly) a.body.step(geo, dt, 0, {}); if (a.deadT > 1.3) { a.remove = true; G.actors.splice(i, 1); if (a.owner) { const k = a.owner.summons.indexOf(a); if (k >= 0) a.owner.summons.splice(k, 1); } } } else if (a.kind === 'hero') a.body.step(geo, dt, 0, {}); continue; }
      if (a.dots.length) tickDots(a, dt);
      if (a.kind === 'mob') { if (Math.abs(a.x - P.x) < 2600 || a.aggro) { try { tickMob(a, dt); } catch (e) { if (!a._err) { a._err = true; console.error('mob tick failed', a.def && a.def.id, e); } } } }
      else if (a.kind === 'summon') tickSummon(a, dt);
      else if (a.kind === 'hero') {
        // regeneration; rage ebbs away out of battle
        if (a.cls === 'barbarian') { if (!a.target) a.mp = Math.max(0, a.mp - dt * 3); } else a.mp = Math.min(a.maxMp, a.mp + (a.maxMp * 0.012 + 0.6) * dt);
        a.hp = Math.min(a.maxHp, a.hp + (a.stats.regen + (G.map.def.kind === 'town' ? a.maxHp * 0.05 : 0)) * dt);
        if (a.potT > 0) a.potT -= dt; if (a.mpotT > 0) a.mpotT -= dt;
        if (a !== P && a.brain) { try { a.brain.tick(dt); } catch (e) { if (!a._err) { a._err = true; console.error('hero tick failed', a.name, e); } } }
      }
    }
    for (const h of G.heroes) if (h.pet) tickPet(h, dt);
    tickCritters(dt); tickSpecials(dt);
    for (const ch of G.map.chests || []) { if (ch.t > 0 && (ch.t -= dt) <= 0) this.closeChest(); const to = ch.open ? 1 : 0; ch.k = clamp(ch.k + Math.sign(to - ch.k) * dt / 0.7, 0, 1); }      // the storage chest's lid
    for (let i = G.effects.length - 1; i >= 0; i--) { let alive = false; try { alive = G.effects[i].upd(dt); } catch (e) { console.error(e); } if (!alive) G.effects.splice(i, 1); }
    tickDrops(dt); tickCombo(dt); this.soldNote(dt); tickTips(dt); tickDeeds(dt); G.parts.update(dt); ambient(M, dt); tickLights(dt);
    tickFloaters(dt);
    tickMap(M, dt); S.tickSocial(dt); S.driftRoster(dt);
    this.camera(dt);
    { const P = G.player; let bf = false; for (const E of activeEncounters()) if (E.engaged && !E.boss.dead && Math.abs(E.boss.x - P.x) < 2400 && Math.abs(E.boss.y - P.y) < 900) bf = true; G.bossFight = bf; }
    const post = G.rd.post; if (!G.player.dead) post.flash = Math.min(post.flash, 0.25); post.flash = Math.max(0, post.flash - dt * 1.6); post.dark = Math.max(0, post.dark - dt * 2.2); post.lowHp = !P.dead && P.hp < P.maxHp * 0.25 ? 1 - P.hp / (P.maxHp * 0.25) : 0;
    this.saveT = (this.saveT || 0) + dt; if (this.saveT > 30) { this.saveT = 0; this.save(); }
    if (G.frame % 300 === 0) sweepLooks();
    G.text.tick();
    endFrame();
  },
  controlPlayer(dt) {
    const P = G.player, b = P.body, geo = G.map.geo; if (P.dead) return;
    const manual = down.left || down.right || down.attack || down.jump || down.up || down.down || down.dodge;
    if (P.dodgeCd > 0) P.dodgeCd -= dt;
    if (pressed('auto')) this.toggleAuto();
    if (pressed('outlines')) { G.settings.outlines = !G.settings.outlines; G.char.settings = { ...G.settings }; emit('toast', { text: 'Character outlines ' + (G.settings.outlines ? 'on' : 'off') }); }
    if (manual) this.manualT = 1.2; else if (this.manualT > 0) this.manualT -= dt;
    if (pressed('potion')) this.usePotion('hp'); if (pressed('mpotion')) this.usePotion('mp');
    if (pressed('interact')) this.interact();
    if (pressed('loot')) for (const d of G.drops) if (Math.abs(d.x - P.x) < 150 && Math.abs(d.y - P.y) < 90) d.pick = 0, d.fly = d.landed && !d.fly ? 0.001 : d.fly;
    if (this.arriveT > 0) { this.arriveT -= dt; if (G.auto && !(this.manualT > 0)) { b.step(geo, dt, 0, {}); return; } }
    if (G.auto && !(this.manualT > 0)) { P.director.tick(dt); P.bot.tick(dt); this.footsteps(dt); return; }
    let move = (down.right ? 1 : 0) - (down.left ? 1 : 0);
    // forgiving jumps: a press just before landing still jumps (buffer), so does one just after stepping off
    // an edge (coyote time), and letting go early cuts the rise short for a small hop
    if (pressed('jump')) P.jumpBuf = 0.13; else P.jumpBuf = Math.max(0, (P.jumpBuf || 0) - dt);
    const want = { jump: P.jumpBuf > 0 && (!!b.plat || !!b.rope), up: down.up, down: down.down };
    if (P.jumpBuf > 0 && !b.plat && !b.rope && !P.jumped && !(b.dropT > 0) && b.airT < 0.09 && b.vy >= 0 && !(P.status.stun > 0)) { b.vy = -PHYS.jump * b.jumpMul; P.jumped = true; P.jumpBuf = 0; P.squash = 0.12; audio.sfx('jump', { vol: 0.5 }); }
    if (P.jumped && !down.jump && b.vy < -PHYS.jump * 0.3 && !P.hopCut) { b.vy *= 0.55; P.hopCut = true; }
    if (P.portalLock > 0) P.portalLock -= dt;
    // the roll: a short dash you cannot be hurt in; a press just too early still rolls (buffer)
    if (pressed('dodge')) P.dodgeBuf = 0.16; else if (P.dodgeBuf > 0) P.dodgeBuf -= dt;
    if (P.dodgeBuf > 0 && !(P.dodgeT > 0)) this.dodge(move || (lastDevice() === 'pad' ? pad.dodgeDir : 0) || b.face);
    if (P.dodgeT > 0) {
      P.dodgeT -= dt; const u = 1 - Math.max(0, P.dodgeT) / DODGE.t; b.vx = P.dodgeDir * DODGE.v * (1 - u * u * 0.6); b.face = P.dodgeDir;
      if (!b.plat) b.vy = Math.min(b.vy, 260);                                              // (in the air it carries, rather than drops)
      const ev = b.step(geo, dt, 0, {}); if (ev === 'land') { P.squash = -0.12; dust(P, 5); } if (b.plat && G.frame % 5 === 0) dust(P, 1);
      if (P.dodgeT <= 0) { P.dodgeT = 0; b.vx = P.dodgeDir * Math.min(Math.abs(b.vx), PHYS.walk * b.speed); }
      return;
    }
    if (down.up && b.plat && !b.rope && !(P.portalLock > 0)) { const po = this.portalNear(); if (po && pressed('up')) { this.usePortal(po); return; } }
    if (P.status.stun > 0 || P.status.freeze > 0) { move = 0; want.jump = false; }
    if (P.useT > 0 && b.plat && !P.whirl && !P.leaping) move *= 0.15;         // committed to the swing
    if (!P.leaping) { const ev = b.step(geo, dt, move, want); if (b.plat || b.rope) { P.jumped = false; P.hopCut = false; } if (ev === 'jump') { P.jumpBuf = 0; P.jumped = !b.rope && b.vy < -PHYS.jump * 0.5; P.squash = 0.12; audio.sfx('jump', { vol: 0.5 }); dust(P, 4); } else if (ev === 'land') { P.squash = -0.16; audio.sfx('land', { vol: 0.5 }); dust(P, 7); } }
    else b.step(geo, dt, 0, {});
    if (!b.rope) {
      if (down.attack) { const sk = SKILLS[G.char.basic]; if (sk && ready(P, sk)) cast(P, sk, null); }
      for (let i = 0; i < 8; i++) if (down['s' + (i + 1)]) { const sk = SKILLS[G.char.bar[i]]; if (sk) { if (ready(P, sk)) cast(P, sk, null); else if (pressed('s' + (i + 1)) && !P.cd[sk.id] && !P.busy) { emit('toast', { text: P.cls === 'barbarian' ? 'Not enough rage.' : 'Not enough mana.' }); audio.sfx('ui_error'); } } }
    }
    this.footsteps(dt);
  },
  footsteps(dt) { const P = G.player; if (P.body.plat && Math.abs(P.body.vx) > 80) { this.stepT = (this.stepT || 0) - dt; if (this.stepT <= 0) { this.stepT = 0.3; audio.sfx('step', { vol: 0.25 }); } } },
  /** Roll toward dir (-1 / 1). False when the hero cannot (on a rope, stunned, mid-leap, still recovering). */
  dodge(dir) {
    const P = G.player, b = P.body, st = P.status; if (P.dead || P.dodgeCd > 0 || P.dodgeT > 0 || b.rope || P.leaping || P.whirl > 0 || st.stun > 0 || st.freeze > 0 || st.root > 0) return false;
    P.dodgeBuf = 0; P.dodgeT = DODGE.t; P.dodgeDir = dir < 0 ? -1 : 1; P.dodgeCd = DODGE.cd; P.dodgeHit = false;
    P.inv = Math.max(P.inv, DODGE.inv); P.hurtInv = false; P.useT = Math.min(P.useT, 0.05);          // out of a swing's recovery, never out of harm's reach
    if (!b.plat) b.vy *= 0.3;
    P.ghostUntil = G.time + DODGE.t + 0.06; P.ghostCol = [0.75, 0.86, 1]; P.squash = 0.1;
    audio.sfx('jump', { vol: 0.55, rate: 1.5 }); audio.sfx('step', { vol: 0.5, rate: 0.7 }); dust(P, 6); bump('dodge');
    return true;
  },
  /** The loot rule's takings, told now and then in one line (combat.js collect). */
  soldNote(dt) { const S = G._sold; if (!S || !S.n) return; S.t = (S.t || 0) + dt; if (S.t < 6 && S.n < 12) return; emit('toast', { text: `Sold on sight: ${S.n} plain find${S.n > 1 ? 's' : ''} for ${S.g.toLocaleString('en-US')} gold.`, kind: 'loot' }); S.n = 0; S.g = 0; S.t = 0; },
  toggleAuto(v) { G.auto = v ?? !G.auto; G.char.auto = G.auto; emit('auto', { on: G.auto }); audio.sfx('ui_click'); if (G.auto) emit('toast', { text: 'Auto-play on: questing, hunting, looting. (By hand pays 25% more.)' }); },
  camera(dt) {
    this.easeZoom(dt);
    const cam = G.cam, P = G.player, touch = document.body.classList.contains('touch'), portrait = cam.viewH > cam.viewW * 1.15;
    let tx = P.x - cam.viewW * (touch ? 0.42 : 0.5) + P.face * (touch ? 20 : 40);      // on a phone the hero stands left of centre, clear of the button ring
    const ty = P.y - cam.viewH * (portrait ? 0.5 : 0.64);                               // a portrait phone keeps the hero in the upper half, clear of the thumbs
    // in a boss fight the camera leans toward the boss so both stay in frame (the hero never leaves the middle 70%)
    if (G.bossFight) { let b = null; for (const E of activeEncounters()) if (E.engaged && !E.boss.dead && (!b || Math.abs(E.boss.x - P.x) < Math.abs(b.x - P.x))) b = E.boss;
      if (b && Math.abs(b.x - P.x) < cam.viewW * 1.1) { const mid = (P.x + b.x) / 2; let lo = P.x - cam.viewW * 0.72, hi = P.x - cam.viewW * 0.28; const blo = b.x - cam.viewW * 0.82, bhi = b.x - cam.viewW * 0.18; if (Math.max(lo, blo) <= Math.min(hi, bhi)) { lo = Math.max(lo, blo); hi = Math.min(hi, bhi); } tx = clamp(mid - cam.viewW / 2, lo, hi); } }      // (the hero between 28% and 72% across, the boss 18% clear of the edges when both fit)
    const k = 1 - Math.exp(-dt * 5.5);
    if (Math.abs(tx - cam.x) > 4) cam.x += (tx - cam.x) * k; if (Math.abs(ty - cam.y) > 4) cam.y += (ty - cam.y) * (1 - Math.exp(-dt * 4));
    this.clampCam();
    if (cam.shake > 0) cam.shake = Math.max(0, cam.shake - dt * 40);
    cam.cx = cam.x + cam.viewW / 2;
  },
  clampCam() {
    // the lowest ground stays in view above the HUD (G.hudPx: how many CSS px the bottom bar covers)
    const cam = G.cam, geo = G.map.geo; cam.x = geo.w <= cam.viewW ? (geo.w - cam.viewW) / 2 : clamp(cam.x, 0, geo.w - cam.viewW);
    if (geo.lowGround == null) geo.lowGround = Math.max(...geo.plats.filter(p => p.ground).map(p => p.y));
    const bottom = Math.min(geo.h - 60, geo.lowGround + 46 + (G.hudPx || 100) / (cam.cssZoom || 1));
    cam.y = clamp(cam.y, Math.min(0, bottom - cam.viewH), bottom - cam.viewH);
    if (G.bossFight) cam.y = Math.min(bottom - cam.viewH, Math.max(cam.y, Math.min(geo.lowGround, Math.max(geo.groundY, G.player.y)) - cam.viewH + ((G.hudPx || 100) + 60) / (cam.cssZoom || 1)));      // (the arena floor and its warnings stay clear of the hotbar) cam.cx = cam.x + cam.viewW / 2;
  },

  render() {
    const rd = G.rd, cam = G.cam, M = G.map;
    rd.begin();
    if (G.mode !== 'play' || !M || !M.scene) { rd.camera(0, 0, 1); rd.end(G.time, G.time * 30, 0); return; }
    // shake as a quick rolling wobble rather than white noise (it reads as an impact, not a glitch)
    const st = G.time * 61, sk = G.settings.shake === false ? 0 : cam.shake, sx = sk ? (Math.sin(st) * 0.6 + Math.sin(st * 1.73 + 1.3) * 0.4) * sk * 0.6 : 0, sy = sk ? (Math.sin(st * 1.31 + 2.1) * 0.6 + Math.sin(st * 2.17) * 0.4) * sk * 0.6 : 0;
    rd.camera(cam.x + sx, cam.y + sy, cam.zoom);
    const light = M.scene.light, vx0 = cam.x - 300, vx1 = cam.x + cam.viewW + 300;
    rd.fxShade = G.settings.spellFx !== false; rd.fxLow = !(G.settings.quality >= 1);
    rd.addK = G.bossFight ? 0.45 : 1;                                   // a boss fight's effects stay out of the way of the boss
    drawBack(rd, M);
    for (const e of G.effects) if (e.sky) e.draw(rd);                 // (moons and shafts of light in the far air: the only things behind the world)
    drawTerrain(rd, M);
    // everything a spell lays down (circles, scorches, frost, low smoke) lies ON the masonry and the platforms, never behind them
    for (const e of G.effects) if (e.back) e.draw(rd);
    G.parts.draw(rd, false, vx0, vx1);
    for (const e of G.effects) if (e.mid) e.draw(rd);                 // boss telegraphs on the floor, in front of the terrain, behind the fighters
    const vis = G.actors.filter(a => a.x > vx0 && a.x < vx1);
    { const P = G.player, L = light, dark = M.scene.theme.backwall ? 0.2 : 0.1; rd.quad(SHAPES.glow, P.x - 240, P.cy - 220, 480, 440, [L[0], L[1] * 0.95, L[2] * 0.85, dark], null, 1); }        // the hero carries a little light
    for (const a of vis) if (!a.body.fly) drawShadow(rd, a);
    for (const ch of M.chests || []) if (ch.x > vx0 && ch.x < vx1) drawChest(rd, ch, light);
    for (const d of G.drops) if (d.x > vx0 && d.x < vx1) drawDrop(rd, d);
    const order = { npc: 0, mob: 1, summon: 2, hero: 3 };
    vis.sort((p, q) => (p.isPlayer ? 9 : order[p.kind]) - (q.isPlayer ? 9 : order[q.kind]) || p.y - q.y);
    for (const a of vis) if (a.pet && a.kind === 'hero' && !a.dead) drawPet(rd, a, light);
    for (const a of vis) { if (a.kind === 'npc' && !a.sprite) { a.cls = a.heroSpec; a.equip = a.equip || kitFor(a.cls, 12); a.kind = 'hero'; heroSprite(a); a.kind = 'npc'; } drawActor(rd, a, light); }
    drawCritters(rd);
    drawFront(rd, M);                                                 // (foreground dressing first: a spell is never hidden behind it)
    for (const e of G.effects) if (!e.back && !e.mid && !e.over && !e.sky) e.draw(rd);
    G.parts.draw(rd, true, vx0, vx1);
    // the light pass (gfx/light.js): what spells, blasts and lamps light up, then back to plain drawing for labels
    rd.camera(cam.x + sx, cam.y + sy, cam.zoom).lit = true; drawLights(rd, M);
    rd.camera(cam.x + sx, cam.y + sy, cam.zoom);
    if (G.bossFight) { for (const a of vis) if (a.boss && !a.dead) drawActor(rd, a, light); if (!G.player.dead) drawActor(rd, G.player, light); }     // the boss, true-coloured, over the party's spells, and you over the boss
    rd.addK = 1;
    if (G.settings.geoLines) drawGeoLines(rd, M);
    for (const e of G.effects) if (e.over) e.draw(rd);              // boss warnings: over everything, untouched by the light pass
    G._tags = []; G._bub = 0; { const P = G.player; G._fight = G.actors.some(m => m.kind === 'mob' && !m.dead && m.aggro === P); } for (const a of vis) if (a.kind === 'npc') drawOverlay(rd, a); for (const a of vis) if (a.isPlayer) drawOverlay(rd, a); for (const a of vis) if (a.kind !== 'npc' && !a.isPlayer) drawOverlay(rd, a);
    drawFloaters(rd);
    // screen finish
    rd.camera(0, 0, 1); rd.batches[rd.batches.length - 1].post = true; rd.rect(-10, -10, 1, 1, [0, 0, 0, 0]);
    rd.end(G.time, cam.x, cam.y);
  },
  resize(w, h, dpr) {
    const cam = G.cam; G.rd.resize(w, h, dpr);
    const viewH = h < 520 ? 600 : h < 760 ? 680 : 760;
    cam.zoom = (h * dpr) / viewH; cam.viewH = viewH; cam.viewW = (w * dpr) / cam.zoom; cam.cssZoom = h / viewH;
    if (cam.viewW < 760) { cam.viewW = 760; cam.zoom = (w * dpr) / 760; cam.viewH = (h * dpr) / cam.zoom; cam.cssZoom = w / 760; }
    cam.fit = { zoom: cam.zoom, cssZoom: cam.cssZoom, viewW: cam.viewW, viewH: cam.viewH }; this.applyZoom();
  },
  // the player's own zoom (mouse wheel, pinch) on top of the window's fit; cam.user eases toward G.settings.zoom
  zoomBy(f) { if (G.mode !== 'play' || !(f > 0)) return; G.settings.zoom = clamp((G.settings.zoom || 1) * f, ZOOM_MIN, ZOOM_MAX); if (G.char) G.char.settings = { ...G.settings }; },
  applyZoom() { const cam = G.cam, f = cam.fit, u = cam.user || (cam.user = clamp(G.settings.zoom || 1, ZOOM_MIN, ZOOM_MAX)); cam.zoom = f.zoom * u; cam.cssZoom = f.cssZoom * u; cam.viewW = f.viewW / u; cam.viewH = f.viewH / u; },
  easeZoom(dt) {
    const cam = G.cam, P = G.player, want = clamp(G.settings.zoom || 1, ZOOM_MIN, ZOOM_MAX); if (!cam.fit || cam.user === want) return;
    const w0 = cam.viewW, h0 = cam.viewH; cam.user += (want - cam.user) * (1 - Math.exp(-dt * 14)); if (Math.abs(cam.user - want) < 0.002) cam.user = want;
    this.applyZoom(); cam.x = P.x - (P.x - cam.x) * cam.viewW / w0; cam.y = P.y - (P.y - cam.y) * cam.viewH / h0;      // (the hero stays put on screen)
  },
  /** World point -> CSS pixel (for the UI to pin things to actors). */
  toScreen(x, y) { const c = G.cam; return [(x - c.x) * c.cssZoom, (y - c.y) * c.cssZoom]; },
};
