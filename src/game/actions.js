// What the player can do through the UI: talk, trade, gear, skills, parties, guilds,
// duels. Mixed into G.game (methods use `this`).
import { BANNER_IX } from '../data/banners.js';
import { G, emit, rnd, ri, pick, chance, clamp } from '../state.js';
import { audio } from '../core/audio.js';
import { NPCS } from '../data/npcs.js';
import { SKILLS, CLASS_SKILLS, MAX_SKILL_LEVEL } from '../data/game.js';
import { makeGear, itemScore, canEquip, POTIONS, SLOTS, bannerKit, BANNER_KIT_PRICE, slotsFor, bestSlot, rivalOf, wornIn, skinOf, SLOT_NAME } from './items.js';
import { GEMS, GEM_IDS, GEM_TOP, gemKey, gemName, gemValue, SCROLLS, SCROLL_IDS, SCROLL_TOP, ROMAN, PLUS_TOP, PLUS_METAL, plusLook } from '../data/bling.js';
import * as Q from './quests.js';
import * as S from './social.js';
import { levelFx } from './combat.js';
import { Bot } from './brain.js';
import { questWhere, questGuide } from './director.js';
import { grantSkills } from './actor.js';
import { bump, top, wearTitle } from './deeds.js';
import { tip } from './tips.js';

const stock = new Map();
// storage: the bag starts at 40 and takes 8 more a purchase, the chest starts at 60 and takes 20 more
const STORE = { bagStep: 8, bagMax: 10, bagBase: 400, bagRate: 1.6, chest: 60, chestStep: 20, chestMax: 12, chestBase: 500, chestRate: 1.5 };
const HALL_UP = {
  hearth: { name: 'The Hearth', desc: '+3% experience per rank', base: 2500 }, armory: { name: 'The Armory', desc: '+2% damage per rank', base: 3000 },
  vault: { name: 'The Vault', desc: '+8 bag slots per rank', base: 2000 }, banner: { name: 'War Banners', desc: '+3% gold find per rank; rivals take notice', base: 1500 },
  chapel: { name: 'Chapel of the Flame', desc: '+4% life per rank', base: 3500 },
};
export const actions = {
  HALL_UP,
  // ---------------------------------------------------------------- talking
  interact() {
    const P = G.player; if (P.dead || G.loading) return;
    const po = this.portalNear(); 
    let best = null, bd = 150;
    for (const a of G.actors) { if (a === P || a.dead) continue; if (a.kind !== 'npc' && !(a.kind === 'hero' && a.fake)) continue; const d = Math.abs(a.x - P.x) + Math.abs(a.y - P.y) * 1.5 + (a.kind === 'hero' ? 40 : 0) - (a.kind === 'npc' && (a.mark === 'bulb' || a.mark === 'done') ? 110 : 0); if (d < bd) { bd = d; best = a; } }
    if (best && best.kind === 'npc') return this.talk(best);
    const ch = this.chestNear(); if (ch) return this.openChest(ch);
    if (po) return this.usePortal(po);
    if (best) return emit('playerMenu', { hero: best, info: this.inspect(best) });
  },
  talk(npc) {
    const id = npc.npcId, N = npc.N, advanced = Q.onTalk(id);
    const L = pick(N.greet || ['...']), [text, pose] = Array.isArray(L) ? L : [L];   // a line may carry its pose: [text, pose]
    npc.body.face = G.player.x >= npc.x ? 1 : -1; npc.emote = pose || 'happy'; npc.emoteT = pose ? 6 : 3;
    audio.sfx('ui_open');
    emit('dialog', { npc, id, name: N.name, title: N.title, role: N.role || 'flavor', text, offers: Q.offersOf(id), turnins: Q.turninsOf(id), active: Q.activeList().filter(q => q.giver === id && !Q.complete(q)), advanced });
  },
  acceptQuest(id) { const q = Q.QUEST_BY_ID.get(id); if (q && Q.canOffer(q)) Q.accept(q); },
  turnInQuest(id) { const q = Q.QUEST_BY_ID.get(id); if (q && Q.complete(q)) { Q.turnIn(q); if (Object.keys(G.char.quests.done).length === 1) this.later(5, () => tip('auto')); } },
  quests() { return Q.activeList().map(q => ({ q, text: Q.stepText(q), done: Q.complete(q), where: questWhere(q) })); },
  questGuide() { const act = Q.activeList().sort((a, b) => (Q.complete(b) ? 1 : 0) - (Q.complete(a) ? 1 : 0) || (b.main ? 1 : 0) - (a.main ? 1 : 0)); for (const q of act) { const g = questGuide(q); if (g) return g; } return null; },
  questsDone() { return Object.keys(G.char.quests.done).map(id => Q.QUEST_BY_ID.get(id)).filter(Boolean); },
  abandonQuest(id) { delete G.char.quests.active[id]; Q.refreshMarks(); emit('quest', {}); },

  // ---------------------------------------------------------------- trade
  shopStock(role, npcId) {
    const key = npcId + '|' + G.char.lvl; let s = stock.get(key); if (s && G.time - s.t < 300) return s.items;
    const c = G.char, L = c.lvl, items = [], g = (slot, rarity) => { const it = makeGear({ slot, cls: c.cls, ilvl: Math.max(1, L + ri(-1, 2)), rarity }); it.price = Math.round(it.value * 3.2); return it; };
    if (role === 'shop:weapons') { for (let i = 0; i < 5; i++) items.push(g('weapon', i < 2 ? 0 : i < 4 ? 1 : 2)); for (let i = 0; i < 3; i++) items.push(g('offhand', i)); }
    else if (role === 'shop:armor') { for (let i = 0; i < 4; i++) items.push(g('body', Math.min(2, i))); for (let i = 0; i < 4; i++) items.push(g('head', Math.min(2, i))); for (let i = 0; i < 3; i++) items.push(g('hands', i)); for (let i = 0; i < 3; i++) items.push(g('feet', i)); }
    else if (role === 'shop:gems') { const top = Math.min(2, Math.floor(L / 18)), ids = GEM_IDS.slice().sort(() => Math.random() - 0.5); for (let i = 0; i < 6; i++) { const t = Math.max(0, top - (i > 2 ? 1 : 0)); items.push({ type: 'gem', id: 'gem' + i, gem: ids[i], tier: t, name: gemName(ids[i], t), rarity: t + 1, price: Math.round((70 + L * 6) * Math.pow(3.4, t)) }); } for (const k of ['ring', 'ring', 'amulet', 'amulet', 'earring', 'earring', 'bracelet', 'bracelet']) items.push(g(k, 1 + (items.length % 2))); }
    else if (role === 'enchant') { const ids = SCROLL_IDS.slice().sort(() => Math.random() - 0.5).slice(0, 4); for (const id of ids) items.push({ type: 'scroll', id: 'sc' + id, scroll: id, name: SCROLLS[id].name, rarity: 3, price: Math.round((500 + L * 40) * (SCROLLS[id].weight < 3 ? 1.8 : 1)) }); }
    else if (role === 'smith') items.push({ type: 'metal', id: 'metal', name: 'Starmetal', rarity: 4, price: 600 + L * 30 });
    else if (role === 'gamble') { for (let i = 0; i < 8; i++) { const it = makeGear({ cls: c.cls, ilvl: L + 1, luck: 3 }); it.price = Math.round((40 + L * 26) * 1.0); it.mystery = true; items.push(it); } if (c.cls === 'lancer') { const k = bannerKit(); k.price = BANNER_KIT_PRICE; items.unshift(k); } }
    if (role === 'shop:potions' || role === 'innkeeper') { items.push({ type: 'potion', pot: 'hp', name: POTIONS.hp.name, price: POTIONS.hp.price + L * 2, id: 'hp' }); items.push({ type: 'potion', pot: 'mp', name: POTIONS.mp.name, price: POTIONS.mp.price + L * 2, id: 'mp' }); }
    stock.set(key, { t: G.time, items }); return items;
  },
  buy(entry, n = 1) {
    const c = G.char, cost = entry.price * n; if (c.gold < cost) { emit('toast', { text: 'Not enough gold.' }); audio.sfx('ui_error'); return false; }
    if (entry.type === 'potion') { c.potions[entry.pot] = (c.potions[entry.pot] || 0) + n; }
    else if (entry.type === 'gem') this.addGem(entry.gem, entry.tier, n);
    else if (entry.type === 'scroll') this.addScroll(entry.scroll, n);
    else if (entry.type === 'metal') c.metal = (c.metal || 0) + n;
    else if (entry.type === 'banner_kit') { if (c.bag.length >= c.bagMax) { emit('toast', { text: 'Your bag is full.' }); return false; } c.bag.push(bannerKit()); emit('toast', { text: "Lancer's Banner Kit bought. Open it from your bag." }); }
    else { if (c.bag.length >= c.bagMax) { emit('toast', { text: 'Your bag is full.' }); return false; } entry.mystery = false; delete entry.price; c.bag.push(entry); for (const s of stock.values()) { const i = s.items.indexOf(entry); if (i >= 0) s.items.splice(i, 1); } this.autoEquip(entry); }
    c.gold -= cost; audio.sfx('coin'); emit('bag'); return true;
  },
  /** The Hero sheet's banner picker: a painted banner's id, 'order' (the V) or 'own' (the Studio design). Free. */
  pickBanner(id) {
    const c = G.char; if (c.cls !== 'lancer' || (id === 'own' ? !c.bannerOwn : !(id in BANNER_IX))) return false;
    if (c.banner && !c.banner.skin) c.bannerOwn = { ...c.banner };      // (a Studio design is kept to go back to)
    c.banner = id === 'own' ? { ...c.bannerOwn } : id === 'order' ? null : { skin: id };
    if (G.player._banner) G.player._banner.cloth = null;
    audio.sfx('quest_done'); emit('bag'); this.save(); return true;
  },
  /** The Banner Studio's Apply: fly this design (uses up the kit). */
  setBanner(cfg, kitId) {
    const c = G.char, i = c.bag.findIndex(it => it.id === kitId && it.type === 'banner_kit'); if (c.cls !== 'lancer' || i < 0) return false;
    c.bag.splice(i, 1); c.banner = cfg ? { ...cfg } : null; if (cfg) c.bannerOwn = { ...cfg }; if (G.player._banner) G.player._banner.cloth = null;
    audio.sfx('quest_done'); emit('toast', { text: 'The Order rides under your colours!', kind: 'quest' }); emit('bag'); this.save(); return true;
  },
  sell(id) { const c = G.char, i = c.bag.findIndex(it => it.id === id); if (i < 0) return; const it = c.bag[i]; c.bag.splice(i, 1); this.pryAll(it); c.gold += it.value; audio.sfx('coin'); emit('bag'); },
  sellJunk(quiet) {
    const c = G.char; let n = 0, g = 0;
    for (let i = c.bag.length - 1; i >= 0; i--) { const it = c.bag[i]; if (it.lock || it.type === 'banner_kit' || it.ench || it.plus > 4) continue; const cur = rivalOf(c.equip, it); if (it.rarity >= 4) continue; if (!canEquip(it, c.cls) || itemScore(it) <= itemScore(cur)) { c.bag.splice(i, 1); this.pryAll(it); g += it.value; n++; } }
    c.gold += g; if (n) { audio.sfx('coin'); if (!quiet || n) emit('toast', { text: `Sold ${n} item${n > 1 ? 's' : ''} for ${g} gold.` }); emit('bag'); } return n;
  },
  rest() { const c = G.char, cost = 10 + c.lvl * 3; if (c.gold < cost) return emit('toast', { text: 'Not enough gold.' }); c.gold -= cost; const P = G.player; P.hp = P.maxHp; P.mp = P.cls === 'barbarian' ? P.mp : P.maxMp; levelFx(P); c.kindled = G.time + 600; emit('toast', { text: 'Rested. Kindled: +10% experience for a while.' }); emit('bag'); },
  upgradeCost(it) { return Math.round((60 + it.ilvl * 22) * Math.pow(1.6, Math.min(10, it.plus || 0)) * Math.pow(1.22, Math.max(0, (it.plus || 0) - 10)) * (1 + it.rarity * 0.5)); },
  upgradeMetal(it) { return Math.max(0, (it.plus || 0) + 2 - PLUS_METAL); },
  upgrade(id) {
    const c = G.char, it = [...c.bag, ...Object.values(c.equip)].find(x => x && x.id === id); if (!it || (it.plus || 0) >= PLUS_TOP) return false; const cost = this.upgradeCost(it), metal = this.upgradeMetal(it); if (c.gold < cost) { emit('toast', { text: 'Not enough gold.' }); return false; } if (metal > (c.metal || 0)) { emit('toast', { text: `That takes ${metal} starmetal.` }); return false; }
    c.metal = (c.metal || 0) - metal; const was = plusLook(it.plus || 0);
    c.gold -= cost; it.plus = (it.plus || 0) + 1; top('plus', it.plus); for (const k of ['dmg', 'armor']) if (it.stats[k]) it.stats[k] = Math.round(it.stats[k] * 1.09 + 1); it.value = Math.round(it.value * 1.2);
    audio.sfx('equip'); G.player.recompute(); emit('bag'); const now = plusLook(it.plus); emit('toast', { text: `${it.name} +${it.plus}` + (now !== was ? ': ' + now : ''), kind: now !== was ? 'quest' : undefined }); if (now !== was && wornIn(c.equip, it)) levelFx(G.player); this.reglow(); return true;
  },
  enchantCost(it) { return Math.round((90 + it.ilvl * 30) * (1 + it.rarity)); },
  enchant(id) {
    const c = G.char, all = [...c.bag, ...Object.values(c.equip)], it = all.find(x => x && x.id === id); if (!it) return false; const cost = this.enchantCost(it); if (c.gold < cost) { emit('toast', { text: 'Not enough gold.' }); return false; }
    c.gold -= cost; const n = makeGear({ slot: it.slot, cls: it.cls || c.cls, ilvl: it.ilvl, rarity: it.rarity }); const keep = {}; for (const k of ['dmg', 'armor', 'block']) if (it.stats[k]) keep[k] = it.stats[k];
    for (const k of ['dmg', 'armor', 'block']) delete n.stats[k]; it.stats = { ...keep, ...n.stats }; audio.sfx('cast_arcane'); G.player.recompute(); emit('bag'); return true;
  },
  // ---------------------------------------------------------------- storage: one chest, opened in every town (and by the keepers); the bag and the chest grow for gold
  STORE,
  stashMax() { return STORE.chest + STORE.chestStep * (G.char.stashUp || 0); },
  bagCost() { const n = G.char.bagUp || 0; return n >= STORE.bagMax ? 0 : Math.round(STORE.bagBase * Math.pow(STORE.bagRate, n)); },          // 0: no more to buy
  stashCost() { const n = G.char.stashUp || 0; return n >= STORE.chestMax ? 0 : Math.round(STORE.chestBase * Math.pow(STORE.chestRate, n)); },
  buyBag(quiet) { const c = G.char, cost = this.bagCost(); if (!cost) return false; if (c.gold < cost) { if (!quiet) emit('toast', { text: 'Not enough gold.' }); return false; } c.gold -= cost; c.bagUp = (c.bagUp || 0) + 1; c.bagMax += STORE.bagStep; audio.sfx('equip'); emit('bag'); emit('toast', { text: `Bag enlarged: ${c.bagMax} slots.` }); return true; },
  buyStash(quiet) { const c = G.char, cost = this.stashCost(); if (!cost) return false; if (c.gold < cost) { if (!quiet) emit('toast', { text: 'Not enough gold.' }); return false; } c.gold -= cost; c.stashUp = (c.stashUp || 0) + 1; audio.sfx('equip'); emit('bag'); emit('toast', { text: `Storage chest enlarged: ${this.stashMax()} slots.` }); return true; },
  /** What is worth keeping but not worth carrying: the bag's pieces that Sell junk leaves alone and that are no better than what is worn. */
  spare() { const c = G.char; return c.bag.filter(it => it.type !== 'banner_kit' && (it.lock || it.ench || it.plus > 4 || it.rarity >= 4) && !(canEquip(it, c.cls) && itemScore(it) > itemScore(rivalOf(c.equip, it)))); },
  stashSpare(quiet) { const c = G.char; c.stash = c.stash || []; let n = 0; for (const it of this.spare()) { if (c.stash.length >= this.stashMax()) break; c.stash.push(c.bag.splice(c.bag.indexOf(it), 1)[0]); n++; } if (n) { emit('bag'); emit('toast', { text: `Stored ${n} item${n > 1 ? 's' : ''} in your chest.` }); } else if (!quiet) emit('toast', { text: c.stash.length >= this.stashMax() ? 'Your chest is full.' : 'Nothing to store: only spare keepsakes go in at a stroke.' }); return n; },
  /** The storage chest within reach (towns, the Charterhouse), or null. */
  chestNear() { const P = G.player; for (const ch of G.map.chests || []) if (Math.abs(ch.x - P.x) < 78 && Math.abs(ch.y - P.y) < 40) return ch; return null; },
  openChest(ch) { if (!ch) return; ch.open = true; ch.t = 0; audio.sfx('chest'); G.player.body.face = ch.x >= G.player.x ? 1 : -1; emit('dialog', { chest: ch, id: 'chest', name: 'Storage Chest', title: 'Yours, in every town', role: 'storage', text: '', offers: [], turnins: [], active: [] }); },
  closeChest() { for (const ch of G.map.chests || []) if (ch.open) { ch.open = false; if (ch.k > 0.3) audio.sfx('door', { vol: 0.6 }); } },
  /** Auto-play at the chest: the lid goes up, the spares go in, it shuts again. */
  useChest(ch) { ch.open = true; ch.t = 1.6; audio.sfx('chest'); return this.stashSpare(true); },
  stash(id) { const c = G.char; c.stash = c.stash || []; const i = c.bag.findIndex(x => x.id === id); if (i < 0) return; if (c.stash.length >= this.stashMax()) return emit('toast', { text: 'Your chest is full.' }); c.stash.push(c.bag.splice(i, 1)[0]); emit('bag'); },
  unstash(id) { const c = G.char; const i = (c.stash || []).findIndex(x => x.id === id); if (i < 0) return; if (c.bag.length >= c.bagMax) return emit('toast', { text: 'Your bag is full.' }); c.bag.push(c.stash.splice(i, 1)[0]); emit('bag'); },

  // ---------------------------------------------------------------- gear
  equip(id, into) {
    const c = G.char, i = c.bag.findIndex(it => it.id === id); if (i < 0) return false; const it = c.bag[i];
    if (!canEquip(it, c.cls)) { emit('toast', { text: 'Your class cannot use that.' }); audio.sfx('ui_error'); return false; }
    const slot = into && slotsFor(it).includes(into) ? into : bestSlot(c.equip, it), old = c.equip[slot]; c.bag.splice(i, 1); if (old) c.bag.push(old); c.equip[slot] = it;
    this.reglow(); G.player.recompute(); audio.sfx('equip'); emit('bag'); return true;
  },
  unequip(slot) { const c = G.char, it = c.equip[slot]; if (!it || c.bag.length >= c.bagMax || slot === 'weapon' && false) return; delete c.equip[slot]; c.bag.push(it); this.reglow(); G.player.recompute(); emit('bag'); },
  autoEquip(it) { const c = G.char; if (!c.autoGear || !canEquip(it, c.cls)) return; const slot = bestSlot(c.equip, it), old = c.equip[slot], was = itemScore(old), now = itemScore(it); if (now > was * 1.02) { if (old && this.equip(it.id, slot)) this.moveGems(old, it); else if (!old) this.equip(it.id, slot); emit('toast', { text: `Equipped ${it.name}  (+${Math.max(1, Math.round(now - was))} Power)`, kind: 'item', rarity: it.rarity }); audio.sfx('equip', { vol: 0.6 }); } },
  dropItem(id) { const c = G.char, i = c.bag.findIndex(it => it.id === id); if (i >= 0) { this.pryAll(c.bag[i]); c.bag.splice(i, 1); emit('bag'); } },

  // ---------------------------------------------------------------- gems, scrolls, locked looks (data/bling.js)
  /** The shine is worked out from the gear now and then (gfx/bling.js): do it at once. */
  reglow() { if (G.player) G.player._bl = null; },
  findItem(id) { const c = G.char; return [...c.bag, ...Object.values(c.equip), ...(c.stash || [])].find(x => x && x.id === id) || null; },
  addGem(g, t, n = 1) { const c = G.char, k = gemKey(g, t); c.gems = c.gems || {}; c.gems[k] = (c.gems[k] || 0) + n; },
  takeGem(g, t, n = 1) { const c = G.char, k = gemKey(g, t); if (!c.gems || !(c.gems[k] >= n)) return false; c.gems[k] -= n; if (!c.gems[k]) delete c.gems[k]; return true; },
  addScroll(id, n = 1) { const c = G.char; c.scrolls = c.scrolls || {}; c.scrolls[id] = (c.scrolls[id] || 0) + n; },
  /** A gem into an item's socket (the first empty one unless told which). What was in it goes back to the pouch. */
  socket(id, g, t, at, auto) {
    const it = this.findItem(id); if (!it || !it.sock || !it.sock.length) return false; let i = at ?? it.sock.indexOf(null); if (i < 0) { emit('toast', { text: 'Every socket is filled. Take a gem out first.' }); return false; }
    if (!this.takeGem(g, t)) return false; const old = it.sock[i]; if (old) this.addGem(old.g, old.t); it.sock[i] = { g, t };
    if (!auto) bump('sock'); audio.sfx('equip'); this.reglow(); G.player.recompute(); emit('bag'); emit('toast', { text: `${gemName(g, t)} set: ${GEMS[g].says}.` }); return true;
  },
  unsocket(id, i) { const it = this.findItem(id), s = it && it.sock && it.sock[i]; if (!s) return false; it.sock[i] = null; this.addGem(s.g, s.t); audio.sfx('ui_click'); this.reglow(); G.player.recompute(); emit('bag'); return true; },
  pryAll(it) { if (it && it.sock) for (let i = 0; i < it.sock.length; i++) if (it.sock[i]) { this.addGem(it.sock[i].g, it.sock[i].t); it.sock[i] = null; } },
  /** Auto-equip keeps the gems: they move over, best first, and the rest go to the pouch. */
  moveGems(from, to) { const all = [...(from.sock || []).filter(Boolean)].sort((a, b) => b.t - a.t); if (!all.length) return; from.sock = from.sock.map(() => null); for (const s of all) { const i = to.sock ? to.sock.indexOf(null) : -1; if (i >= 0) to.sock[i] = s; else this.addGem(s.g, s.t); } this.reglow(); G.player.recompute(); },
  /** Auto-equip on: a found gem goes straight into an empty socket of what is worn. */
  autoGem(g, t) { const c = G.char; if (!c.autoGear) return; for (const s of SLOTS) { const it = c.equip[s]; if (it && it.sock && it.sock.includes(null)) { this.socket(it.id, g, t, undefined, true); return; } } },
  combineGems(g, t) { if (t >= GEM_TOP || !this.takeGem(g, t, 3)) return false; this.addGem(g, t + 1); bump('comb'); audio.sfx('cast_arcane'); emit('bag'); emit('toast', { text: `Three into one: ${gemName(g, t + 1)}.` }); return true; },
  sellGem(g, t) { if (!this.takeGem(g, t)) return; G.char.gold += gemValue(t); audio.sfx('coin'); emit('bag'); },
  readScroll(id, sc) {
    const c = G.char, it = this.findItem(id); if (!it || it.type !== 'gear' || !SCROLLS[sc] || !(c.scrolls && c.scrolls[sc] > 0)) return false;
    if (it.ench && it.ench.id === sc && it.ench.lv >= SCROLL_TOP) { emit('toast', { text: 'That enchantment is already at its deepest.' }); return false; }
    c.scrolls[sc]--; bump('ench'); if (!c.scrolls[sc]) delete c.scrolls[sc]; it.ench = it.ench && it.ench.id === sc ? { id: sc, lv: it.ench.lv + 1 } : { id: sc, lv: 1 };
    audio.sfx('cast_arcane'); if (wornIn(c.equip, it)) levelFx(G.player); this.reglow(); G.player.recompute(); emit('bag'); emit('toast', { text: `${it.name}: ${SCROLLS[sc].name.replace('Scroll of ', '')} ${ROMAN[it.ench.lv]}. ${SCROLLS[sc].says}`, kind: 'quest' }); return true;
  },
  /** Lock what a slot shows. it: the piece whose look to keep (worn or in the bag); null unlocks; 'hide' shows nothing there. */
  lockLook(slot, it) {
    const c = G.char; c.skins = c.skins || {};
    if (it === 'hide') c.skins[slot] = { hide: true }; else if (it) { if (!slotsFor(it).includes(slot) || !canEquip(it, c.cls)) return false; c.skins[slot] = skinOf(it); } else delete c.skins[slot];
    this.reglow(); audio.sfx(it ? 'equip' : 'ui_click'); emit('bag'); emit('toast', { text: it === 'hide' ? `${SLOT_NAME[slot]} hidden.` : it ? `${SLOT_NAME[slot]} now always looks like ${it.name}.` : `${SLOT_NAME[slot]}: appearance unlocked.` }); return true;
  },
  lockLive(slot, v) { const k = G.char.skins && G.char.skins[slot]; if (!k || k.hide) return; k.live = !!v; this.reglow(); emit('bag'); },
  lockAll(on) { const c = G.char; c.skins = c.skins || {}; for (const s of SLOTS) { if (!on) delete c.skins[s]; else if (c.equip[s] && !c.skins[s]) c.skins[s] = skinOf(c.equip[s]); } this.reglow(); audio.sfx('equip'); emit('bag'); emit('toast', { text: on ? 'Your whole appearance is locked.' : 'Your appearance is unlocked.' }); },

  // ---------------------------------------------------------------- skills
  canLearn(sk) { const c = G.char; return (c.sp || 0) > 0 && c.lvl >= sk.reqLevel && (c.ranks[sk.id] || 0) < MAX_SKILL_LEVEL && (!sk.prereq || c.ranks[sk.prereq] > 0); },
  learn(id) { const c = G.char, sk = SKILLS[id]; if (!sk || !this.canLearn(sk)) return false; c.ranks[id] = (c.ranks[id] || 0) + 1; c.sp--; if (c.ranks[id] === 1 && c.bar.length < 8 && id !== c.basic && !c.bar.includes(id)) c.bar.push(id); audio.sfx('buff'); emit('skills'); return true; },
  setBar(i, id) { const c = G.char; if (id && !(c.ranks[id] > 0)) return; const j = c.bar.indexOf(id); if (j >= 0) c.bar[j] = c.bar[i]; c.bar[i] = id; for (let k = 0; k < 8; k++) if (c.bar[k] === undefined) c.bar[k] = null; emit('skills'); },
  setBasic(id) { const c = G.char; if (c.ranks[id] > 0) { c.basic = id; emit('skills'); } },
  skillTree() { return CLASS_SKILLS[G.char.cls]; },
  /** Unlearn everything: every point spent comes back (the skills each calling is simply given stay at rank 1). The first time is free. */
  respecCost() { const c = G.char; return c.respecs ? Math.round(40 * c.lvl * (1 + c.lvl / 25)) : 0; },
  respecPoints() { const c = G.char, free = { cls: c.cls, lvl: c.lvl, ranks: {}, bar: [] }; grantSkills(free); let n = 0; for (const id in c.ranks) n += Math.max(0, (c.ranks[id] || 0) - (free.ranks[id] ? 1 : 0)); return n; },
  respec() {
    const c = G.char, cost = this.respecCost(), back = this.respecPoints(); if (!back) { emit('toast', { text: 'You have spent no points to take back.' }); return false; }
    if (c.gold < cost) { emit('toast', { text: 'Not enough gold.' }); audio.sfx('ui_error'); return false; }
    c.gold -= cost; c.respecs = (c.respecs || 0) + 1; c.ranks = {}; c.sp = (c.sp || 0) + back; c.autoSkills = false;
    grantSkills(c);                                                    // (what the calling gives is known again at once; the bar keeps what is still known)
    c.bar = (c.bar || []).map((id) => (id && c.ranks[id] > 0 ? id : null)); if (!(c.ranks[c.basic] > 0)) c.basic = `${c.cls}.0.0`;
    const P = G.player; for (const s of P.summons || []) s.dead = true; P.buffs.length = 0; P.recompute();
    audio.sfx('cast_arcane'); levelFx(P); emit('skills'); emit('bag'); emit('toast', { text: `Unlearned. ${back} skill point${back > 1 ? 's' : ''} to spend again.`, kind: 'quest' }); this.save(); return true;
  },
  /** The loot rule: finds below this rarity (0 = keep everything) that are no better than what you wear are sold as they are picked up. */
  setLootRule(r) { G.char.lootRule = clamp(r | 0, 0, 3); emit('bag'); },
  wearTitle: (id) => wearTitle(id),

  // ---------------------------------------------------------------- party
  inspect(h) { const f = h.fake || {}; return { name: h.name, cls: h.cls, lvl: h.lvl, fame: f.lvl || h.lvl, guild: h.guild, bad: !!f.bad, friend: f.friend || 0, inParty: !!h.inParty, companion: !!f.companion, equip: h.equip, canRecruit: !!G.char.guild && !f.companion && G.roster.filter(x => x.companion).length < 4 }; },
  partyList() { return G.actors.filter(a => a.kind === 'hero' && a.inParty); },
  invite(h) {
    const f = h.fake; if (!f || h.inParty) return;
    if (this.partyList().length >= 4) return emit('toast', { text: 'Your party is full (5).' });
    const ok = !f.bad || f.friend > 2 || chance(0.3);
    if (!ok) { S.say(h, pick(['no thx', 'busy', 'lol no', 'solo only', 'ur gear is bad', 'maybe when ur higher lvl']), 'say'); return; }
    S.say(h, pick(['sure', 'inv', 'ok lets go', 'finally a party', 'where to?', 'ty for inv']), 'party', 'party');
    bump('party'); h.inParty = true; f.inParty = true; h.brain.goal = { type: 'follow', leader: G.player, slot: this.partyList().length }; f.friend++; if (h.lvl > G.player.lvl + S.SYNC_OVER && S.syncTo(h, G.player.lvl + S.SYNC_OVER)) emit('toast', { text: `${h.name} is level-synced to ${h.lvl} while you travel together.` }); emit('party'); audio.sfx('quest_accept');
  },
  /** Bring a roster member into the party (dungeon fill, companions). */
  joinParty(f, silent, lvl, temp) {
    const P = G.player, h = S.spawnFake(f, P.x - 50, P.y - 10, lvl || Math.min(P.lvl + S.SYNC_OVER, f.companion ? Math.max(f.lvl, P.lvl - 1) : f.lvl));
    h.inParty = true; f.inParty = true; h.tempParty = !!temp; h.companion = !!f.companion; h.brain.goal = { type: 'follow', leader: P, slot: this.partyList().length };
    G.actors.push(h); bump('party'); emit('party'); return h;
  },
  leaveParty(h, silent) { const f = h.fake; h.inParty = false; if (f) { f.inParty = false; f.data = null; } const i = G.actors.indexOf(h); if (h.tempParty || G.map.instance || true) { if (i >= 0) G.actors.splice(i, 1); for (const s of h.summons) s.dead = true; } emit('party'); },
  kick(h) { if (h.fake && h.fake.companion) { h.fake.companion = false; } this.leaveParty(h); },
  recruit(h) {
    const f = h.fake, c = G.char; if (!f) return; if (!c.guild) return emit('toast', { text: 'Found a guild first: speak with the registrar on Chapel Row.' });
    if (G.roster.filter(x => x.companion).length >= 4) return emit('toast', { text: 'You already travel with four companions.' });
    const ok = f.friend >= 2 || (!f.bad && chance(0.55)) || (f.bad && chance(0.15));
    if (!ok) { S.say(h, S.fill(pick(['i already have a guild... kind of', 'whats the pay', 'ask me again after a dungeon', 'party with me first', 'hmm. no.']), h)); f.friend += 0.5; return; }
    S.say(h, S.fill(pick(S.GUILD.companion_join), h), 'guild', 'guild');
    f.companion = true; f.guild = c.guild.name; h.guild = c.guild.name; h.guildColor = '#7ae0a0'; h.companion = true; if (f.data) f.data.guild = c.guild.name;
    if (h.lvl > G.player.lvl + S.SYNC_OVER) S.syncTo(h, G.player.lvl + S.SYNC_OVER);
    if (!h.inParty) { h.inParty = true; f.inParty = true; h.brain.goal = { type: 'follow', leader: G.player, slot: this.partyList().length }; }
    c.guild.members = (c.guild.members || 0) + 1; emit('party'); audio.sfx('quest_done'); this.save();
  },

  // ---------------------------------------------------------------- guild
  foundGuild(name) {
    const c = G.char; name = (name || '').trim().slice(0, 22);
    if (c.guild) return emit('toast', { text: 'You already lead a guild.' }); if (c.lvl < 10) return emit('toast', { text: 'The registrar wants level 10 and 5,000 gold.' }); if (c.gold < 5000) return emit('toast', { text: 'A charter costs 5,000 gold.' }); if (name.length < 3) return emit('toast', { text: 'Name your guild (3+ letters).' });
    c.gold -= 5000; c.guild = { name, level: 1, renown: 0, up: {}, members: 0 }; G.player.guild = name; G.player.recompute(); audio.sfx('quest_done'); levelFx(G.player);
    emit('toast', { text: `The guild <${name}> is chartered. The Charterhouse is yours.`, kind: 'quest' }); emit('chat', { chan: 'shout', from: 'Town Crier', text: `Hear ye: a new guild, <${name}>, hangs its banner on Chapel Row.` }); emit('bag'); this.save();
  },
  hallCost(k) { const u = G.char.guild?.up[k] || 0; return Math.round(HALL_UP[k].base * Math.pow(1.7, u)); },
  hallUpgrade(k) { const c = G.char, g = c.guild; if (!g || !HALL_UP[k]) return; const u = g.up[k] || 0; if (u >= 5) return; const cost = this.hallCost(k); if (c.gold < cost) return emit('toast', { text: 'Not enough gold.' }); c.gold -= cost; g.up[k] = u + 1; g.level = 1 + Object.values(g.up).reduce((a, b) => a + b, 0); if (k === 'vault') c.bagMax += 8; G.player.recompute(); audio.sfx('quest_done'); emit('bag'); emit('toast', { text: HALL_UP[k].name + ' rank ' + (u + 1) }); },

  // ---------------------------------------------------------------- the pit
  startDuel(n = 1) {
    const M = G.map; if (M.def.kind !== 'arena' || this.duel) return;
    const P = G.player, pool = G.roster.filter(f => !f.inParty && !f.companion).sort((a, b) => Math.abs(a.lvl - P.lvl) - Math.abs(b.lvl - P.lvl)).slice(0, 12);
    G.actors = G.actors.filter(a => !(a.kind === 'hero' && a.fake && !a.inParty));
    this.duel = { foes: [], n };
    for (let i = 0; i < n; i++) { const f = pool.splice(ri(0, pool.length - 1), 1)[0], h = S.spawnFake(f, M.geo.w * 0.7 + i * 60, null, Math.max(1, P.lvl + ri(-1, 0))); h.team = 2; h.brain.goal = { type: 'duel', range: 3000 }; h.duelFoe = true; G.actors.push(h); this.duel.foes.push(h); S.say(h, S.fill(pick(S.SOLO_RIVAL), h), 'evil'); }
    emit('toast', { text: n > 1 ? 'The Pit: guild skirmish!' : 'The Pit: a duel!', kind: 'boss' }); audio.sfx('bell');
  },
  duelCheck() {
    const d = this.duel; if (!d || d.foes.some(h => !h.dead)) return;
    const c = G.char, prize = (120 + c.lvl * 40) * d.n; c.gold += prize; if (c.guild) c.guild.renown = (c.guild.renown || 0) + d.n * 5; c.duelWins = (c.duelWins || 0) + 1;
    emit('toast', { text: `Victory in the Pit: +${prize} gold${c.guild ? ', +' + d.n * 5 + ' renown' : ''}.`, kind: 'quest' }); audio.sfx('quest_done'); levelFx(G.player);
    this.later(4, () => { for (const h of d.foes) { const i = G.actors.indexOf(h); if (i >= 0) G.actors.splice(i, 1); h.fake.data = null; } this.duel = null; S.populate(G.map); emit('bag'); });
  },

  // ---------------------------------------------------------------- chat
  chatSend(text) {
    text = String(text || '').trim().slice(0, 120); if (!text) return; const P = G.player; S.say(P, text, 'say');
    const near = G.actors.filter(a => a.kind === 'hero' && a.fake && !a.dead && Math.abs(a.x - P.x) < 500);
    if (near.length && chance(0.8)) { const h = pick(near); this.later(rnd(1.2, 2.6), () => { if (!h.dead) S.say(h, S.fill(pick(h.inParty ? S.GUILD.companion_idle : S.SOLO_GREET), h), h.inParty ? 'party' : 'say'); }); }
  },
  worldMap() { return { maps: [...G.char.visited || []] }; },
};
