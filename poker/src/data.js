// VELSCOUR : GRAVE HAND — who you are, what you carry, where the road goes and what waits on it.
export const CLASSES = {
  paladin: { icon: [1, 3], name: 'Paladin', hp: 80, atk: 5, skill: 'heal', perks: { armor: 1 }, passive: 'Aegis', ptext: 'Every blow against you lands 1 lighter.' },
  barbarian: { icon: [8, 0], name: 'Barbarian', hp: 90, atk: 5, skill: 'bloodlust', perks: { rage: 1 }, passive: 'Rage', ptext: 'Each tenth of your life lost adds a tenth to your blows (to +60%).' },
  rogue: { icon: [0, 1], name: 'Rogue', hp: 76, atk: 5, skill: 'palm', perks: { handSize: 1 }, passive: 'Deep Sleeves', ptext: 'You hold five cards instead of four.' },
  wizard: { icon: [1, 0], name: 'Wizard', hp: 66, atk: 5, skill: 'immolate', perks: { runeAll: 1 }, passive: 'Runecraft', ptext: 'Suit runes wake with two cards of a suit and bite one step harder.' },
  necromancer: { icon: [3, 1], name: 'Necromancer', hp: 66, atk: 5, skill: 'exhume', perks: { tithe: 2 }, passive: 'Soul Tithe', ptext: 'Whenever a line burns, whoever struck it, you mend 2.' },
  ranger: { icon: [6, 0], name: 'Ranger', hp: 70, atk: 5, skill: 'mark', perks: { diag: 0.5, seer: 1 }, passive: 'Keen Eye', ptext: 'You see the foe\'s hand, and your diagonals hit half again as hard.' },
};

// a weapon's picture is a held-gear icon of Hollowbound's (assets/sprites/held/<set>: sheet size, the 48px icon's corner); a charm's one of the goods
const HELD = { falchion: ['swords', 1024, 422, 782, 122], dirk: ['daggers', 1024, 320, 392, 49], barrow: ['swords', 1024, 422, 98, 227], cinder: ['swords', 1024, 422, 882, 227],
  hook: ['scythes', 1024, 515, 0, 369], great: ['greatswords', 1024, 1235, 490, 1089], spade: ['handaxes', 1024, 299, 588, 98], rapier: ['stilettos', 1024, 509, 588, 304],
  axe: ['greataxes', 1024, 606, 882, 460], rune: ['katanas', 1024, 784, 852, 594], edge: ['greatswords', 1024, 1235, 686, 1187], kings: ['swords', 1024, 422, 0, 374] };
const GOODS = { die: 'glimmerstone', skulls: 'bone', knot: 'silk', road: 'roll', opal: 'gem_ruby_4', fullb: 'loaf', whet: 'iron', heart: 'ember', bell: 'wingbell', dust: 'gem_amethyst_4',
  sleeve: 'dressing', coin: 'gem_diamond_4', tooth: 'goatfoot', seal: 'wax', troll: 'oil', lens: 'gem_sapphire_4', first: 'gem_topaz_4', purse: 'ale', beads: 'candle', knife: 'gem_emerald_4', censer: 'grave_candle' };
const W = (id, name, tier, atk, perks, text) => ({ id, name, slot: 'weapon', tier, perks: { atk, ...perks }, text, held: HELD[id] });
const A = (id, name, tier, hp, perks, text) => ({ id, name, slot: 'armour', tier, perks: { hp, ...perks }, text });
const C = (id, name, tier, perks, text) => ({ id, name, slot: 'charm', tier, perks, text, good: GOODS[id] });
export const ITEMS = [
  W('falchion', 'Notched Falchion', 1, 1, {}, ''),
  W('dirk', "Gambler's Dirk", 1, 1, { hand: { pair: 1 } }, 'A Pair strikes as Two Pair.'),
  W('barrow', 'Barrow Blade', 2, 2, {}, ''),
  W('cinder', 'Cinder Brand', 2, 2, { rune: { 1: 1 } }, 'Embers burn a step hotter.'),
  W('hook', "Tidecaller's Hook", 2, 2, { rune: { 2: 1 } }, 'Tides chill a step deeper.'),
  W('great', 'Thornwall Greatsword', 3, 3, {}, ''),
  W('spade', "Graverobber's Spade", 3, 3, { rune: { 3: 1 } }, 'Graves leech a step more.'),
  W('rapier', "Duellist's Rapier", 3, 2, { diag: 0.5 }, 'Diagonals hit half again as hard.'),
  W('axe', "Headsman's Axe", 4, 5, {}, ''),
  W('rune', 'Runeblade', 4, 4, { runeAll: 1 }, 'Every rune bites a step harder.'),
  W('edge', "Velscour's Edge", 5, 6, {}, ''),
  W('kings', 'Kingsbane', 5, 5, { hand: { straight: 2, flush: 2 } }, 'Straights and Flushes strike +2.'),
  A('jack', 'Padded Jack', 1, 10, {}, ''),
  A('ring', 'Ring Mail', 2, 12, { armor: 1 }, 'Blows land 1 lighter.'),
  A('thornmail', 'Thornmail', 3, 12, { thorns: 3 }, 'Whoever strikes you takes 3.'),
  A('plate', 'Thornwall Plate', 3, 20, { armor: 1 }, 'Blows land 1 lighter.'),
  A('ossuary', 'Ossuary Plate', 4, 26, { armor: 2 }, 'Blows land 2 lighter.'),
  A('harness', "Castellan's Harness", 5, 40, { armor: 2 }, 'Blows land 2 lighter.'),
  C('die', 'Loaded Die', 1, { hand: { pair: 1 } }, 'Pairs strike +1.'),
  C('skulls', 'Twin Skulls', 1, { hand: { twopair: 1 } }, 'Two Pair strikes +1.'),
  C('knot', "Hangman's Knot", 2, { hand: { three: 2 } }, 'Three of a Kind strikes +2.'),
  C('road', "Pilgrim's Road", 2, { hand: { straight: 3 } }, 'Straights strike +3.'),
  C('opal', 'Blood Opal', 2, { hand: { flush: 3 } }, 'Flushes strike +3.'),
  C('fullb', 'Full Barrow', 3, { hand: { full: 4 } }, 'Full Houses strike +4.'),
  C('whet', 'Whetstone', 1, { rune: { 0: 1 } }, 'Blades rend a step harder.'),
  C('heart', 'Ember Heart', 1, { rune: { 1: 1 } }, 'Embers burn a step hotter.'),
  C('bell', 'Drowned Bell', 2, { rune: { 2: 1 } }, 'Tides chill a step deeper.'),
  C('dust', 'Grave Dust', 1, { rune: { 3: 1 } }, 'Graves leech a step more.'),
  C('sleeve', "Gambler's Sleeve", 3, { handSize: 1 }, 'Hold one more card.'),
  C('coin', 'Hollow Coin', 2, { startWild: 1 }, 'Begin each fight holding a Hollow card.'),
  C('tooth', 'Vampire Tooth', 3, { steal: 0.1 }, 'Mend a tenth of every blow you land.'),
  C('seal', 'Hedge Seal', 1, { thorns: 2 }, 'Whoever strikes you takes 2.'),
  C('troll', 'Trollblood Phial', 2, { regen: 2 }, 'Mend 2 at the start of your turn.'),
  C('lens', "Seer's Lens", 1, { seer: 1 }, "See the foe's hand."),
  C('first', 'First Blood', 2, { firstBlood: 1 }, 'Your first struck line of a fight hits double.'),
  C('purse', "Miser's Purse", 1, { goldPct: 0.3 }, 'Find 30% more gold.'),
  C('beads', 'Prayer Beads', 1, { res: 3 }, 'Begin each fight with 3 Resolve.'),
  C('knife', 'Crooked Knife', 2, { diag: 0.5 }, 'Diagonals hit half again as hard.'),
  C('censer', 'Vigil Censer', 2, { resLine: 1 }, 'A struck line gives 1 more Resolve.'),
];
export const ITEM = Object.fromEntries(ITEMS.map(i => [i.id, i]));
export const price = it => [0, 40, 70, 105, 145, 190][it.tier] + (it.slot === 'charm' ? 0 : 10);

export const TRAITS = {
  armoured: { name: 'Armoured', text: 'Blows against it land lighter.' },
  cunning: { name: 'Cardsharp', text: 'Holds five cards and plays them well.' },
  regen: { name: 'Mending', text: 'Mends at the start of its turn.' },
  furious: { name: 'Furious', text: 'Below half life it hits a third harder.' },
  thorned: { name: 'Barbed', text: 'Striking it hurts.' },
  quick: { name: 'Quick', text: 'Takes the first turn.' },
  att0: { name: 'Bladed', text: 'Its Blades rend a step harder.' },
  att1: { name: 'Fireborn', text: 'Its Embers burn a step hotter.' },
  att2: { name: 'Rimebound', text: 'Its Tides chill a step deeper.' },
  att3: { name: 'Gravebound', text: 'Its Graves leech a step more.' },
  seals: { name: 'Sealer', text: 'Every third turn it seals stones of the Slab for a while.' },
};

// The road: five lands of Velscour, each a column of eight stops ending in its lord.
export const CHAPTERS = [
  { id: 'road', name: 'The Herrington Road', sub: 'Goblins in the hedgerows', tex: 'castle_mossy', hue: '#3c4a2a',
    mobs: [['set2', 'goblins'], ['set2', 'kobolds'], ['set2', 'slimes']], elite: [['set2', 'warriors']], boss: [['set2', 'warriors']] },
  { id: 'barrow', name: 'Gallowmere Barrow', sub: 'The dead keep the old tables', tex: 'castle_basalt', hue: '#3a3550',
    mobs: [['set1', 'skeletons'], ['set1', 'bone_horrors'], ['set2', 'undead']], elite: [['set1', 'liches']], boss: [['set2', 'titans']] },
  { id: 'keep', name: 'Thornwall Keep', sub: 'A garrison that never stood down', tex: 'castle_ashlar', hue: '#4a3b30',
    mobs: [['castle', 'creatures_1'], ['castle', 'creatures_2']], elite: [['set1', 'flesh_brutes'], ['set1', 'demons']], boss: [['castle', 'bosses']] },
  { id: 'depths', name: "The Depths' Edge", sub: 'Where the wells go down', tex: 'castle_iron', hue: '#23404a',
    mobs: [['depths_edge', 'monsters_1'], ['depths_edge', 'monsters_2']], elite: [['set1', 'tentacles'], ['set1', 'eyes']], boss: [['depths_edge', 'bosses']] },
  { id: 'castle', name: 'Castle Velscour', sub: 'The last table', tex: 'castle_brick', hue: '#4a2326',
    mobs: [['dungeon_horrors', 'gaols_and_oubliettes'], ['dungeon_horrors', 'sacristies'], ['dungeon_horrors', 'sealed_sanctuaries'], ['dungeon_horrors', 'glass_and_mirror_halls']],
    elite: [['set2', 'fiends'], ['set2', 'dragons']], boss: [['dungeon_horrors', 'bosses_gaol_and_barracks'], ['dungeon_horrors', 'bosses_fungal_and_occult']] },
];
export const ROWS = [['fight'], ['fight', 'fight'], ['fight', 'shrine'], ['camp', 'shop'], ['fight', 'elite'], ['fight', 'fight'], ['camp', 'shop'], ['boss']];

let BEST = null;
export function setBestiary(json) {
  const by = {};
  json.rows.forEach((r, i) => { (by[r[12] + '/' + r[13]] ||= []).push(i); });
  BEST = { rows: json.rows, files: json.files, by };
}
/** A creature's picture: { file, x, y, w, h } in the sheet under assets/. */
export function artOf(i) { const r = BEST.rows[i]; return { file: BEST.files[r[2]], x: r[3], y: r[4], w: r[5], h: r[6], name: r[1], el: r[11] }; }
export function pickCreature(pools, R, avoid = []) {
  let list = [];
  for (const p of pools) list = list.concat(typeof p === 'string' ? [] : (BEST.by[p[0] + '/' + p[1]] || []));
  if (!list.length) list = BEST.by['set2/warriors'];
  const ok = list.filter(i => !avoid.includes(i));
  return R.pick(ok.length ? ok : list);
}
