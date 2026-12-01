// Items: rolled gear (Velscour's rarities, bases and looks), potions, and bag handling.
// A gear item's `look` is [design seed, finish, fx, generation (3: rolled since the Magitek armors, 2: before)]: the hero compositor turns it into
// one of the class's armor/helmet designs or one of the 50 held designs of its rarity.
import { RARITY } from '../data/items.js';
import { PALETTES, GEAR_FX, FX_CHANCE } from '../data/gear.js';
import { HELD_PER, heldSetOf } from '../data/held.js';
import { weaponAvg, classWeapon, classOffhand, CLASSES } from '../data/game.js';
import { GEMS, GEM_IDS, GEM_TOP, SCROLLS, SCROLL_IDS, SCROLL_TOP, PLUS_TOP } from '../data/bling.js';

// Fifteen worn slots. An item's own `slot` is its kind; kinds worn more than once (rings, earrings, bracelets) have
// several slots, the first of them named like the kind (so older saves still fit).
export const SLOTS = ['weapon', 'offhand', 'head', 'body', 'hands', 'feet', 'amulet', 'earring', 'earring2', 'bracelet', 'bracelet2', 'ring', 'ring2', 'ring3', 'ring4'];
export const KIND_SLOTS = { ring: ['ring', 'ring2', 'ring3', 'ring4'], earring: ['earring', 'earring2'], bracelet: ['bracelet', 'bracelet2'] };
export const JEWELLERY = new Set(['amulet', 'earring', 'bracelet', 'ring']);
export const slotsFor = (it) => KIND_SLOTS[it.slot] || [it.slot];
export const kindOf = (slot) => slot.replace(/\d$/, '');
export const SLOT_NAME = { weapon: 'Weapon', offhand: 'Off-hand', head: 'Helm', body: 'Armor', hands: 'Gloves', feet: 'Boots', amulet: 'Necklace', earring: 'Earring', earring2: 'Earring', bracelet: 'Bracelet', bracelet2: 'Bracelet', ring: 'Ring', ring2: 'Ring', ring3: 'Ring', ring4: 'Ring' };
const BASE_NAME = {
  mace: ['Mace', 'Cudgel', 'Morningstar', 'Flanged Mace'], sword: ['Sword', 'Longsword', 'Falchion', 'Brand'], axe: ['Axe', 'Cleaver', 'Bearded Axe', 'Hatchet'],
  dagger: ['Dagger', 'Stiletto', 'Kris', 'Shiv'], staff: ['Staff', 'Crook', 'Rod', 'Stave'], wand: ['Wand', 'Sceptre', 'Bone Wand'], bow: ['Bow', 'Longbow', 'Warbow'],
  spear: ['Spear', 'Pike', 'Glaive', 'Lance'], pistol: ['Pistol', 'Handcannon', 'Flintlock'], boomerang: ['Boomerang', 'War Rang', 'Glaive-Rang'], lute: ['Lute', 'Mandola', 'Hurdy'],
  shield: ['Shield', 'Bulwark', 'Aegis', 'Targe'], quiver: ['Quiver'], tome: ['Tome', 'Grimoire', 'Codex'], orb: ['Orb', 'Sphere', 'Eye'], idol: ['Idol', 'Fetish'], skull: ['Skull', 'Reliquary Skull'],
  lantern: ['Lantern', 'Corpse-Lamp'], drum: ['Drum', 'War Drum'], jar: ['Jar', 'Ooze Jar'], rang: ['Off-Rang'], bomb: ['Bomb Satchel', 'Grenado'], nunchaku: ['Nunchaku'],
  head: ['Helm', 'Casque', 'Hood', 'Crown', 'Visor'], body: ['Armor', 'Plate', 'Hauberk', 'Vestments', 'Harness'], ring: ['Ring', 'Band', 'Signet', 'Loop'], amulet: ['Necklace', 'Amulet', 'Talisman', 'Pendant'],
  hands: ['Gloves', 'Gauntlets', 'Grips', 'Mitts'], feet: ['Boots', 'Greaves', 'Sabatons', 'Treads'], earring: ['Earring', 'Stud', 'Ear-Drop', 'Ear-Cuff'], bracelet: ['Bracelet', 'Bangle', 'Armlet', 'Wristband'],
};
const PREFIX = ['Ashen', 'Grave', 'Hollow', 'Blighted', 'Vigil', 'Ember', 'Mourning', 'Rusted', 'Sworn', 'Pallid', 'Thornwall', 'Gallows', 'Bell-Warden\'s', 'Carrion', 'Cinder', 'Drowned', 'Ossuary', 'Moonlit', 'Veilscar', 'Penitent', 'Wyrm-Etched', 'Reliquary', 'Black Tide', 'Lampwarden\'s', 'Seventh Seal', 'Fiend-Marked', 'Tessariel\'s', 'Herrington\'s'];
const SUFFIX = ['of the Hollow', 'of Ash', 'of the Ninth Bell', 'of Mourning', 'of the Vigil', 'of Cold Embers', 'of the Barrow', 'of Saint Ivo', 'of the Fiend', 'of the Sacred Flame', 'of Thorns', 'of the Drowned', 'of Six Seals', 'of the Last Watch', 'of Marrow', 'of Dusk', 'of the Rookery', 'of Ruin', 'of Quiet Graves', 'of the Deep'];
const AFFIX = [   // stat, weight, value per ilvl factor, flat
  ['str', 3, 0.5, 2], ['dex', 3, 0.5, 2], ['vit', 3, 0.5, 2], ['int', 3, 0.5, 2], ['life', 3, 4, 12], ['mana', 2, 2, 8],
  ['dmgPct', 2, 0.35, 4], ['crit', 2, 0.08, 2], ['armor', 2, 0.9, 3], ['speed', 1, 0.05, 3], ['leech', 1, 0.03, 1], ['regen', 1, 0.08, 1], ['gf', 1, 0.6, 5], ['xp', 1, 0.1, 2],
];
export const STAT_LABEL = { dmg: 'Damage', armor: 'Armor', str: 'Strength', dex: 'Dexterity', vit: 'Vitality', int: 'Intellect', life: 'Life', mana: 'Mana', dmgPct: '% Damage', crit: '% Critical', speed: '% Move Speed', leech: '% Life Steal', regen: 'Life / sec', gf: '% Gold Find', xp: '% Experience', block: '% Block' };

// the small pieces carry smaller affixes: there are many of them
const AFF_K = { hands: 0.5, feet: 0.5, ring: 0.42, earring: 0.36, bracelet: 0.36 };

const rnd = (a, b) => a + Math.random() * (b - a), ri = (a, b) => Math.floor(rnd(a, b + 1)), pick = (a) => a[Math.floor(Math.random() * a.length)];
let nextId = 1;
export const setNextItemId = (n) => { nextId = Math.max(nextId, n); };

export function rollRarity(ilvl, luck = 0) {
  let total = 0; const w = RARITY.map((r) => { const v = r.id > 5 || ilvl < r.minIlvl ? 0 : r.weight * (r.id >= 2 ? 1 + luck : 1); total += v; return v; });
  let x = Math.random() * total;
  for (let i = 0; i < w.length; i++) { x -= w[i]; if (x <= 0) return i; }
  return 0;
}
function finishFor(rarity, force) {
  if (!force && Math.random() < 0.12) return 0;
  const ok = []; PALETTES.forEach((p, i) => { if (i && p.tier <= rarity && p.tier >= rarity - 2) ok.push(i); });
  return ok.length ? pick(ok) : 0;
}
/** Roll a piece of gear. opts: { slot, cls (whose weapon bases), ilvl, rarity } */
export function makeGear(opts) {
  const ilvl = Math.max(1, opts.ilvl | 0), cls = opts.cls || 'paladin';
  const slot = opts.slot || pick(['weapon', 'weapon', 'offhand', 'head', 'body', 'body', 'hands', 'feet', 'ring', 'ring', 'amulet', 'earring', 'bracelet']);
  const rarity = opts.rarity ?? rollRarity(ilvl, opts.luck || 0);
  let base = slot;
  if (slot === 'weapon') base = classWeapon(cls); else if (slot === 'offhand') base = classOffhand(cls) || 'shield';
  const R = RARITY[rarity], stats = {};
  const power = (1 + R.bonus * 0.09);
  if (slot === 'weapon') stats.dmg = Math.round(weaponAvg(ilvl) * power);
  else if (slot === 'offhand') { if (base === 'shield') { stats.armor = Math.round((4 + ilvl * 1.5) * power); stats.block = 6 + rarity * 2; } else stats.dmg = Math.round(weaponAvg(ilvl) * 0.28 * power); }
  else if (slot === 'head') stats.armor = Math.round((3 + ilvl * 1.2) * power);
  else if (slot === 'body') stats.armor = Math.round((6 + ilvl * 2.2) * power);
  else if (slot === 'hands' || slot === 'feet') stats.armor = Math.round((2 + ilvl * 0.7) * power);
  if (slot === 'feet') stats.speed = 2 + (rarity >> 1);
  const affK = AFF_K[slot] || 1;
  const nAff = [0, 1, 2, 3, 4, 5, 6][rarity] + (JEWELLERY.has(slot) ? 1 : 0);
  const pool = AFFIX.slice();
  for (let i = 0; i < nAff && pool.length; i++) {
    let tot = 0; for (const a of pool) tot += a[1]; let x = Math.random() * tot, k = 0;
    for (; k < pool.length; k++) { x -= pool[k][1]; if (x <= 0) break; }
    const a = pool.splice(Math.min(k, pool.length - 1), 1)[0];
    stats[a[0]] = (stats[a[0]] || 0) + Math.max(1, Math.round((a[3] + a[2] * ilvl) * rnd(0.7, 1.15) * (1 + R.bonus * 0.12) * affK));
  }
  const bn = pick(BASE_NAME[base] || BASE_NAME[slot] || ['Relic']);
  const name = rarity === 0 ? bn : rarity === 1 ? `${pick(PREFIX)} ${bn}` : `${pick(PREFIX)} ${bn} ${pick(SUFFIX)}`;
  const visual = slot === 'weapon' || slot === 'offhand' || slot === 'head' || slot === 'body';
  const it = { id: nextId++, type: 'gear', slot, base, cls: slot === 'weapon' || slot === 'offhand' ? cls : null, name, rarity, ilvl, stats,
    look: visual ? [ri(0, 999), finishFor(rarity, slot === 'head'), slot === 'body' ? bodyFx(rarity) : -1, 3] : null, value: Math.round((8 + ilvl * 4) * (1 + rarity * 1.4)) };
  it.sock = new Array(socketsOf(it)).fill(null);
  if (rarity >= 2 && Math.random() < 0.2) it.sock[0] = { g: pick(GEM_IDS), t: Math.min(2, Math.floor(ilvl / 18)) };
  return it;
}
/** How many gems a piece can hold: by rarity (Velscour's counts) on the big pieces, one or two on jewellery. */
export function socketsOf(it) { const n = RARITY[Math.min(6, it.rarity | 0)].sockets; return JEWELLERY.has(it.slot) ? (it.rarity >= 3 ? 2 : 1) : it.slot === 'hands' || it.slot === 'feet' ? Math.min(2, Math.ceil(n / 2)) : it.slot === 'weapon' || it.slot === 'body' ? n : Math.min(3, n); }
/** Which of Velscour's worn effects (data/gear.js GEAR_FX) a body armour shows: -1 none. */
function bodyFx(rarity) { if (Math.random() >= FX_CHANCE[rarity]) return -1; const tier = Math.max(2, rarity - (Math.random() < 0.25 ? 1 : 0)), ok = []; GEAR_FX.forEach((f, i) => { if (f.tier === tier) ok.push(i); }); return ok.length ? pick(ok) : -1; }
/** Bring an item from an older save up to date. */
export function normItem(it) { if (it && it.slot && it.type === 'gear') { const n = socketsOf(it); it.sock = it.sock || []; while (it.sock.length < n) it.sock.push(null); } return it; }
/** What a piece is worth to its wearer: its own stats, its tempering (jewellery has no damage or armour to temper), gems and scroll. */
export function itemStats(it) {
  const o = { ...it.stats };
  if (it.plus && !o.dmg && !o.armor) for (const k in o) o[k] = Math.round(o[k] * (1 + 0.05 * it.plus) * 10) / 10;
  for (const s of it.sock || []) if (s && GEMS[s.g]) { const d = GEMS[s.g]; o[d.stat] = (o[d.stat] || 0) + d.v[s.t]; }
  if (it.ench && SCROLLS[it.ench.id]) { const d = SCROLLS[it.ench.id].stats, k = (0.6 + 0.4 * it.ench.lv) * (JEWELLERY.has(it.slot) ? 0.5 : 1); for (const n in d) o[n] = Math.round(((o[n] || 0) + d[n] * k) * 10) / 10; }
  return o;
}
/** The slot a piece would go into: an empty one of its kind, else the one worn by the weakest piece. */
export function bestSlot(equip, it) { let best = null, bs = Infinity; for (const s of slotsFor(it)) { if (!equip[s]) return s; const v = itemScore(equip[s]); if (v < bs) { bs = v; best = s; } } return best; }
export const rivalOf = (equip, it) => equip[bestSlot(equip, it)] || null;
export const wornIn = (equip, it) => SLOTS.find(s => equip[s] && (equip[s] === it || equip[s].id === it.id)) || null;
export const itemScore = (it) => { if (!it) return 0; let s = 0; const st = it.stats; if (it.ench) s += it.ench.lv * 6; s += (st.dmg || 0) * 3 + (st.armor || 0) * 1.2 + (st.str || 0) + (st.dex || 0) + (st.vit || 0) + (st.int || 0) + (st.life || 0) * 0.15 + (st.mana || 0) * 0.08 + (st.dmgPct || 0) * 2 + (st.crit || 0) * 2.5 + (st.block || 0) + (st.leech || 0) * 3 + (st.speed || 0) + (st.regen || 0) * 2; return s; };
export const rarityColor = (r) => RARITY[Math.min(6, r | 0)].color;
export const rarityName = (r) => RARITY[Math.min(6, r | 0)].name;
/** Can `cls` use this weapon/off-hand? (class weapon bases; armor and jewellery fit everyone) */
export function canEquip(it, cls) {
  if (!it.slot) return false;            // (kits, gems)
  if (it.slot === 'weapon') return it.base === classWeapon(cls);
  if (it.slot === 'offhand') return it.base === (classOffhand(cls) || '?');
  return true;
}
/** What others see: worn gear, with every locked appearance (data.skins: slot -> a kept copy of the piece, or { hide }) over it.
 *  A lock with `live` keeps the piece's shape and finish but shows the gems, scroll and tempering of what is really worn. */
export function shownEquip(data) {
  const eq = data.equip, sk = data.skins; if (!sk) return eq;
  let any = false; for (const k in sk) if (sk[k]) { any = true; break; } if (!any) return eq;
  const o = { ...eq };
  for (const s in sk) { const k = sk[s], w = eq[s]; if (!k) continue; if (k.hide || !w) delete o[s]; else o[s] = k.live ? { ...k, sock: w.sock, ench: w.ench, plus: w.plus } : k; }
  return o;
}
/** The look of a piece, kept after the piece itself is sold. */
export const skinOf = (it) => JSON.parse(JSON.stringify({ name: it.name, slot: it.slot, base: it.base, cls: it.cls, rarity: it.rarity, look: it.look, sock: it.sock, ench: it.ench, plus: it.plus || 0, id: it.id, type: 'gear', stats: {}, ilvl: it.ilvl, value: 0 }));
/** The compositor look for an equip set: resolves seeds against the class's art. */
export function lookOf(cls, equip, designs) {
  const body = equip.body, head = equip.head, RN = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic'];
  const look = { armor: [1, 0], helm: null, weapon: null, offhand: null };
  if (designs) {
    let band = body ? (designs.armor[RN[Math.min(5, body.rarity)]] || designs.armor.common || [1]) : (designs.armor.common || [1]);
    // armor rolled before Magitek (27-34) keeps the look it has always had
    if (body && !((body.look[3] | 0) >= 3) && designs.n === 34) band = band.filter(i => i < 27);
    look.armor = body ? [band[body.look[0] % band.length], body.look[1]] : [band[0], 0];
    if (head && designs.helms.length) {
      const top = Math.max(...designs.helms.map(d => d.rarity)), r = Math.min(head.rarity, top);
      const ok = designs.helms.filter(d => d.rarity === r); const pool = ok.length ? ok : designs.helms;
      look.helm = [pool[head.look[0] % pool.length].id, body ? body.look[1] : head.look[1]];      // the helm takes the armour's finish so the set matches
    }
  }
  look.gems = { body: gemCode(body), helm: gemCode(head) };
  for (const slot of ['weapon', 'offhand']) {
    const it = equip[slot]; if (!it || !heldSetOf(it.base, slot, cls)) continue;
    const R = Math.min(5, it.rarity);
    look[slot] = { base: it.base, rarity: R, idx: it.look ? it.look[0] % HELD_PER[R] : 0, finish: it.look ? it.look[1] : 0, element: it.el || null, gems: gemCode(it) };
  }
  return look;
}
export const lookKey = (cls, l) => cls + '|' + l.armor.join(',') + '|' + (l.helm ? l.helm.join(',') : '-') + '|' + ['weapon', 'offhand'].map(s => l[s] ? l[s].base + l[s].rarity + '.' + l[s].idx + '.' + l[s].finish + '.' + l[s].gems : '-').join('|') + '|' + (l.gems ? l.gems.body + '/' + l.gems.helm : '');

const gemCode = (it) => (it && it.sock ? it.sock.filter(Boolean).map(s => s.g + s.t).join(',') : '');
/** Dress a veteran's gear: one or two gems and one scroll as a theme (now and then a riot of everything), tempered by level. */
function adorn(eq, L) {
  if (L < 12) return eq;
  const riot = Math.random() < 0.08, a = pick(GEM_IDS), b = Math.random() < 0.55 ? a : pick(GEM_IDS), sc = pick(SCROLL_IDS), u = Math.min(1, L / 420);
  const top = Math.min(GEM_TOP, Math.floor(L / 26)), want = L < 45 ? 0.1 + L / 110 : Math.min(1, 0.45 + u * 0.7);
  for (const s in eq) {
    const it = eq[s]; if (!it) continue;
    for (let i = 0; i < it.sock.length; i++) it.sock[i] = Math.random() < want ? { g: riot ? pick(GEM_IDS) : Math.random() < 0.65 ? a : b, t: Math.max(0, Math.min(GEM_TOP, top - ri(0, 1))) } : null;
    const main = s === 'weapon' || s === 'body' || s === 'offhand' || s === 'head';
    if (L >= 30 && Math.random() < (main ? 0.25 : 0.1) + u * (main ? 0.75 : 0.5)) it.ench = { id: riot ? pick(SCROLL_IDS) : sc, lv: Math.max(1, Math.min(SCROLL_TOP, Math.round(u * 3 + rnd(-0.6, 0.6)))) };
    if (L >= 20) it.plus = Math.max(0, Math.min(PLUS_TOP, Math.round(L < 100 ? L / 22 : 4 + u * 11) + ri(-2, 1)));
  }
  return eq;
}
/** Starter kit for a class at a level (heroes, fake players). `fame`: the level whose finery it shows, when the wearer is
 *  level-synced below it (a veteran in your party). */
export function kitFor(cls, lvl, quality = 0, fame = lvl) {
  const eq = {};
  const r = (b) => Math.max(0, Math.min(5, b + (Math.random() < 0.3 ? 1 : 0)));
  const base = fame < 4 ? 0 : fame < 10 ? 1 : fame < 32 ? 2 : fame < 110 ? 3 : fame < 260 ? 4 : 5;
  eq.weapon = makeGear({ slot: 'weapon', cls, ilvl: lvl, rarity: r(base + quality) });
  if (classOffhand(cls)) eq.offhand = makeGear({ slot: 'offhand', cls, ilvl: lvl, rarity: r(base + quality) });
  eq.body = makeGear({ slot: 'body', cls, ilvl: lvl, rarity: r(base + quality) });
  eq.head = makeGear({ slot: 'head', cls, ilvl: lvl, rarity: r(base + quality) });
  if (lvl >= 8) eq.ring = makeGear({ slot: 'ring', cls, ilvl: lvl, rarity: r(base) });
  if (lvl >= 14) eq.amulet = makeGear({ slot: 'amulet', cls, ilvl: lvl, rarity: r(base) });
  const more = [['hands', 5], ['feet', 6], ['earring', 11], ['bracelet', 13], ['ring2', 16], ['earring2', 20], ['bracelet2', 22], ['ring3', 26], ['ring4', 32]];
  for (const [s, at] of more) if (lvl >= at) eq[s] = makeGear({ slot: kindOf(s), cls, ilvl: lvl, rarity: r(base) });
  return adorn(eq, fame);
}
export const POTIONS = { hp: { name: 'Blood Draught', price: 20, pct: 0.45 }, mp: { name: 'Wit Tincture', price: 24, pct: 0.5 } };
/** The Lancer's Banner Kit (Fortunato sells them to Lancers): opens the Banner Studio (ui/win_banner.js), used up by Apply. */
export const BANNER_KIT_PRICE = 75;
export const bannerKit = () => ({ id: nextId++, type: 'banner_kit', name: "Lancer's Banner Kit", rarity: 2, stats: {}, ilvl: 1, value: 18 });
