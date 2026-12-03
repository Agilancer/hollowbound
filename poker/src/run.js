// VELSCOUR : GRAVE HAND — a run down the road: the hero, the map, the foes, spoils, shops. Pure (no DOM).
import { rng } from './cards.js';
import { CLASSES, ITEMS, ITEM, CHAPTERS, ROWS, TRAITS, price, pickCreature, artOf } from './data.js';
export { price };

export const stage = run => run.chapter * ROWS.length + run.row + 1;
const EL = { fire: 1, cold: 2, shadow: 3, blood: 3, poison: 3, holy: 0, light: 0, arcane: 2 };

export function newRun(cls, name, seed = (Math.random() * 2 ** 31) | 0, asc = 0) {
  const c = CLASSES[cls];
  const run = { v: 1, cls, name: name || c.name, seed, n: 0, asc, lvl: 1, xp: 0, hp: c.hp, gold: 30, potions: 1, weapon: null, armour: null, charms: [], whet: 0,
    chapter: 0, row: -1, map: null, stats: { kills: 0, lines: 0, best: 0, bestName: '', dmg: 0 }, done: false, dead: false };
  run.hp = totals(run).max;
  genChapter(run);
  return run;
}
const R = run => rng((run.seed + 7919 * ++run.n) | 0);

/** Everything the hero's class, level and kit add up to. */
export function totals(run) {
  const c = CLASSES[run.cls], P = { hand: {}, rune: {} };
  const add = src => { for (const [k, v] of Object.entries(src || {})) { if (k === 'hand' || k === 'rune') for (const [a, b] of Object.entries(v)) P[k][a] = (P[k][a] || 0) + b; else P[k] = (P[k] || 0) + v; } };
  add(c.perks);
  for (const id of [run.weapon, run.armour, ...run.charms]) if (id && ITEM[id]) add(ITEM[id].perks);
  const lvl = run.lvl - 1;
  return { max: c.hp + lvl * 6 + (P.hp || 0), atk: c.atk + Math.floor(lvl / 2) + (P.atk || 0) + run.whet, armor: P.armor || 0, handSize: 4 + (P.handSize || 0), perks: P };
}
export function heroSide(run) {
  const t = totals(run);
  return { name: run.name, hp: run.hp, max: t.max, atk: t.atk, armor: t.armor, handSize: t.handSize, plays: 2, res: t.perks.res || 0, perks: t.perks, skill: CLASSES[run.cls].skill, potions: run.potions, cunning: 1 };
}

function mkFoe(run, kind, r, row, avoid) {
  const ch = CHAPTERS[run.chapter], L = run.chapter * ROWS.length + row, hard = 1 + run.asc * 0.2;
  const pools = kind === 'boss' ? ch.boss : kind === 'elite' ? ch.elite : ch.mobs;
  const idx = pickCreature(pools.filter(p => typeof p !== 'string'), r, avoid), art = artOf(idx);
  let hp = (5 + 0.3 * L) * 6.8, atk = 5 + L * 0.25, cunning = Math.min(0.9, 0.5 + run.chapter * 0.1);
  const traits = [], perks = { rune: {} }; let armor = 0, handSize = 4;
  const pool = ['armoured', 'cunning', 'regen', 'furious', 'thorned', 'quick'];
  if (EL[art.el] != null) pool.push('att' + EL[art.el], 'att' + EL[art.el]);
  r.shuffle(pool);
  let n = kind === 'boss' ? 2 : kind === 'elite' ? 2 : (r() < 0.25 + run.chapter * 0.15 ? 1 : 0);
  if (kind === 'boss') { hp *= 2.3; atk *= 1.1; cunning = 1; traits.push('seals'); perks.seals = 2; }
  if (kind === 'elite') { hp *= 1.5; atk *= 1.1; cunning = 0.85; }
  for (const t of pool) {
    if (n <= 0) break; if (traits.includes(t)) continue;
    traits.push(t); n--;
    if (t === 'armoured') armor = 1 + Math.floor(L / 12);
    else if (t === 'cunning') { handSize = 5; cunning = 1; }
    else if (t === 'regen') perks.regen = 1 + Math.floor(L / 8);
    else if (t === 'furious') perks.furious = 1;
    else if (t === 'thorned') perks.thorns = 1 + Math.floor(L / 10);
    else if (t === 'quick') perks.quick = 1;
    else if (t.startsWith('att')) perks.rune[+t[3]] = 1;
  }
  hp = Math.round(hp * hard); atk = Math.max(2, Math.round(atk * hard));
  return { idx, kind, name: art.name, hp, max: hp, atk, armor, handSize, plays: 2, cunning, traits, perks, L };
}

export function genChapter(run) {
  const r = R(run), used = [];
  run.map = ROWS.map((types, row) => r.shuffle(types.slice()).map(type => {
    const node = { type };
    if (type === 'fight' || type === 'elite' || type === 'boss') { node.foe = mkFoe(run, type, r, row, used); used.push(node.foe.idx); }
    return node;
  }));
  run.row = -1;
}
export const nextNodes = run => run.map[run.row + 1] || [];
export const chapterOf = run => CHAPTERS[run.chapter];

/** Spoils of a won fight; the hero's life is what the battle left. Returns what to show. */
export function winFight(run, node, hp, potions) {
  const f = node.foe, r = R(run), t = totals(run);
  run.hp = Math.max(1, hp); run.potions = potions; run.stats.kills++;
  const k = f.kind === 'boss' ? 3 : f.kind === 'elite' ? 2 : 1;
  const gold = Math.round((12 + 2 * f.L + r.int(6)) * k * (1 + (t.perks.goldPct || 0)));
  run.gold += gold; run.xp += [0, 2, 4, 6][k];
  const ups = [];
  while (run.xp >= need(run)) { run.xp -= need(run); run.lvl++; run.hp = Math.min(totals(run).max, run.hp + 5 + Math.round(totals(run).max * 0.15)); ups.push(run.lvl); }
  const out = { gold, ups, picks: k > 1 ? offers(run, r, 3, k === 3 ? 1 : 0) : null, potion: k > 1 };
  if (out.potion) run.potions++;
  return out;
}
export const need = run => 4 + run.lvl;
const owned = run => [run.weapon, run.armour, ...run.charms];
export function offers(run, r, n, up = 0, slots = null) {
  const lo = Math.max(1, run.chapter), hi = Math.min(5, run.chapter + 1 + up), have = owned(run);
  const cur = s => (run[s] && ITEM[run[s]] ? ITEM[run[s]].tier : 0);
  let pool = ITEMS.filter(i => !have.includes(i.id) && i.tier <= hi && (i.slot === 'charm' ? true : i.tier >= lo && i.tier >= cur(i.slot)) && (!slots || slots.includes(i.slot)));
  r.shuffle(pool);
  return pool.slice(0, n).map(i => i.id);
}
export function shopStock(run) {
  const r = R(run);
  const gear = offers(run, r, 2, 0, ['weapon', 'armour']), ch = offers(run, r, 3, 0, ['charm']);
  return { items: [...gear, ...ch], potion: 25 + run.chapter * 5, mend: 20 + stage(run) * 2 };
}
/** Take an item (bought or given). A full charm row needs `replace` (index). Returns false if it cannot be done. */
export function take(run, id, replace = -1) {
  const it = ITEM[id]; if (!it) return false;
  const before = totals(run).max;
  if (it.slot === 'charm') {
    if (run.charms.length < 3) run.charms.push(id); else if (replace >= 0 && replace < 3) run.charms[replace] = id; else return false;
  } else run[it.slot] = id;
  const after = totals(run).max; run.hp = Math.max(1, Math.min(after, run.hp + Math.max(0, after - before)));
  return true;
}
export function rest(run) { const t = totals(run); const n = Math.min(t.max - run.hp, Math.round(t.max * 0.4)); run.hp += n; return n; }
export function hone(run) { run.whet++; }
/** The stop in hand is finished: move on. 'next' | 'chapter' | 'won'. */
export function advance(run) {
  run.row++; run.pending = null;
  if (run.row >= ROWS.length - 1) {
    if (run.chapter >= CHAPTERS.length - 1) { run.done = true; return 'won'; }
    run.chapter++; genChapter(run); const t = totals(run); run.hp = Math.min(t.max, run.hp + Math.round(t.max * 0.25)); return 'chapter';
  }
  return 'next';
}
export { CLASSES, ITEM, CHAPTERS, TRAITS, artOf };
