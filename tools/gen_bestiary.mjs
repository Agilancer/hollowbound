// Builds assets/bestiary.json from Velscour's data modules: every creature Velscour knows,
// resolved to its atlas file + cell, with its archetype's combat temperament.
//   node tools/gen_bestiary.mjs /path/to/velscour [out=assets/bestiary.json]
// The Hulking Castle Knights (Velscour's src/data/knightsroster.js: 50 knights in five wings, 50 boss knights in five
// castles) get this game's own sizes, temperaments and kits here (KNIGHT_* below): Velscour gives them all one
// archetype, and this game reads each one's weapon brief instead.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const V = path.resolve(process.argv[2] || '/home/user/agilancer/velscour'), OUT = process.argv[3] || 'assets/bestiary.json';
const imp = (p) => import(pathToFileURL(path.join(V, p)).href);
const b = await imp('src/data/bestiary.js');
const { ARCH } = await imp('src/data/enemies.js');
const { KNIGHTS_ROSTER } = await imp('src/data/knightsroster.js').catch(() => ({ KNIGHTS_ROSTER: [] }));
const man = JSON.parse(fs.readFileSync(V + '/assets/sprites/enemies/enemies.json'));
const rep = JSON.parse(fs.readFileSync(V + '/assets/sprites/replacements/atlas.json'));
const sos = JSON.parse(fs.readFileSync(V + '/assets/tiles/sea_of_sand/pack.json'));
const sosFrames = [...sos.atlases.monster.map(f => ({ ...f, file: 'tiles/sea_of_sand/monster.webp' })), ...sos.atlases.boss.map(f => ({ ...f, file: 'tiles/sea_of_sand/boss.webp' }))];
const files = [], fileIx = new Map();
const fi = (f) => { if (!fileIx.has(f)) { fileIx.set(f, files.length); files.push(f); } return fileIx.get(f); };
const out = [], skipped = {};
const archs = {};
for (const [k, a] of Object.entries(ARCH)) archs[k] = { ai: a.ai, hp: a.hp, dmg: a.dmg, spd: a.spd, gore: a.gore, undead: !!a.undead, fly: !!a.fly, ranged: a.ranged || a.proj || undefined };

// ------------------------------------------------------------------ the Hulking Castle Knights
// Temperaments (the bestiary shows the name as a tag). ai 'brute' is a melee fighter that attacks on sight.
const KNIGHT_ARCHS = {
  man_at_arms: { ai: 'brute', hp: 1.9, dmg: 1.25, spd: 2.3 },      // sword, axe and mace: the line
  halberdier: { ai: 'brute', hp: 1.8, dmg: 1.3, spd: 2.1 },        // polearms: reach
  lancer: { ai: 'charger', hp: 1.8, dmg: 1.3, spd: 2.6 },          // lances and rams: the charge
  maulman: { ai: 'brute', hp: 2.2, dmg: 1.5, spd: 1.7 },           // mauls, hammers, clubs: slow and heavy
  bulwark: { ai: 'brute', hp: 2.2, dmg: 1.15, spd: 1.5 },          // pavises and tower shields: the wall
  arbalester: { ai: 'ranged', hp: 1.3, dmg: 1.15, spd: 1.9, ranged: { fx: 'arrow', speed: 11 } },
  duelist: { ai: 'brute', hp: 1.5, dmg: 1.2, spd: 3.0 },           // rapier, sabre, falchion: quick
  flailman: { ai: 'brute', hp: 1.9, dmg: 1.3, spd: 2.0 },          // flails and morningstars: the sweep
  knight_lord: { ai: 'boss', hp: 2.2, dmg: 1.4, spd: 2.0 },        // the fifty bosses
};
for (const [k, a] of Object.entries(KNIGHT_ARCHS)) archs[k] = { ai: a.ai, hp: a.hp, dmg: a.dmg, spd: a.spd, gore: 'flesh', undead: false, fly: false, ranged: a.ranged };
// What each knight fights with: [temperament, signature move, signature move, extra reach of its plain blow].
// The moves are src/game/brain.js `special` cases: a polehook pulls (hook), a flail or glaive sweeps both sides (sweep),
// a crossbow looses one heavy bolt down a marked line (bolt), a pavise blocks from the front (guard), a ram or lance
// charges the length of its foothold (ram), a pike or estoc thrusts down a lane (thrust), a maul slams (slam, quake).
const KNIGHT_KIT = {
  hk_01_01: ['bulwark', 'hook', 'guard', 40], hk_01_02: ['man_at_arms', 'slam', 'roar'], hk_01_03: ['halberdier', 'cleave', 'sweep', 30], hk_01_04: ['lancer', 'ram', 'slam'], hk_01_05: ['halberdier', 'sweep', 'thrust', 40],
  hk_01_06: ['man_at_arms', 'cleave', 'whirl', 10], hk_01_07: ['halberdier', 'thrust', 'guard', 50], hk_01_08: ['flailman', 'sweep', 'whirl', 20], hk_01_09: ['arbalester', 'bolt', 'volley'], hk_01_10: ['bulwark', 'guard', 'slam'],
  hk_02_01: ['maulman', 'slam', 'frenzy'], hk_02_02: ['man_at_arms', 'cleave', 'roar'], hk_02_03: ['maulman', 'slam', 'quake'], hk_02_04: ['halberdier', 'thrust', 'sweep', 40], hk_02_05: ['halberdier', 'cleave', 'spikes', 30],
  hk_02_06: ['duelist', 'cleave', 'frenzy'], hk_02_07: ['bulwark', 'guard', 'thrust', 20], hk_02_08: ['maulman', 'quake', 'slam'], hk_02_09: ['lancer', 'ram', 'thrust', 50], hk_02_10: ['halberdier', 'hook', 'sweep', 40],
  hk_03_01: ['duelist', 'thrust', 'ward'], hk_03_02: ['halberdier', 'thrust', 'snare', 50], hk_03_03: ['lancer', 'ram', 'thrust', 50], hk_03_04: ['bulwark', 'guard', 'slam'], hk_03_05: ['man_at_arms', 'cleave', 'whirl', 10],
  hk_03_06: ['man_at_arms', 'cleave', 'slam', 10], hk_03_07: ['maulman', 'slam', 'quake'], hk_03_08: ['halberdier', 'sweep', 'hook', 40], hk_03_09: ['bulwark', 'guard', 'cleave'], hk_03_10: ['arbalester', 'volley', 'rain'],
  hk_04_01: ['halberdier', 'hook', 'sweep', 40], hk_04_02: ['duelist', 'guard', 'thrust'], hk_04_03: ['halberdier', 'thrust', 'roar', 50], hk_04_04: ['maulman', 'slam', 'spikes', 20], hk_04_05: ['halberdier', 'sweep', 'cleave', 40],
  hk_04_06: ['man_at_arms', 'cleave', 'quake', 10], hk_04_07: ['bulwark', 'guard', 'cleave'], hk_04_08: ['flailman', 'sweep', 'slam', 20], hk_04_09: ['man_at_arms', 'snare', 'cleave'], hk_04_10: ['man_at_arms', 'cleave', 'frenzy', 10],
  hk_05_01: ['halberdier', 'thrust', 'roar', 50], hk_05_02: ['bulwark', 'guard', 'hook', 20], hk_05_03: ['maulman', 'hook', 'slam', 30], hk_05_04: ['man_at_arms', 'cleave', 'whirl', 10], hk_05_05: ['flailman', 'sweep', 'whirl', 20],
  hk_05_06: ['bulwark', 'ram', 'guard'], hk_05_07: ['man_at_arms', 'slam', 'roar'], hk_05_08: ['duelist', 'thrust', 'cleave', 10], hk_05_09: ['arbalester', 'bolt', 'volley'], hk_05_10: ['halberdier', 'thrust', 'hook', 60],
};
// a knight this table does not know yet (a later roster): read the weapon brief
const KIT_RULES = [[/crossbow|arbalest|longbow|\bbow\b/, ['arbalester', 'bolt', 'volley']], [/pavise|tower shield|shields?\b/, ['bulwark', 'guard', 'slam']], [/lance|\bram\b|battering/, ['lancer', 'ram', 'thrust', 40]],
  [/hook|guisarme/, ['halberdier', 'hook', 'sweep', 40]], [/flail|morningstar|chain/, ['flailman', 'sweep', 'whirl', 20]], [/maul|hammer|club|gauntlet/, ['maulman', 'slam', 'quake']],
  [/pike|spear|fork|ranseur|halberd|glaive|fauchard|poleaxe/, ['halberdier', 'thrust', 'sweep', 40]], [/rapier|sabre|falchion/, ['duelist', 'thrust', 'frenzy']], [/./, ['man_at_arms', 'cleave', 'roar']]];
// What a boss knight's weapon does in a boss fight: the two raid mechanics (src/game/raid.js MECH) its light fight is
// built from wherever it has no script of its own (field bosses, the Eternal Breach).
const LORD_RULES = [[/arbalest|crossbow|\bbow\b/, ['spread', 'rain']], [/jaws|hook|chain|prod|manacle/, ['pull', 'frontal']], [/pavise|shield/, ['frontal', 'collapse']], [/flail|censer/, ['nova', 'rain']],
  [/torch|ember|kiln/, ['drop', 'frontal']], [/\bram|maul|hammer|club|mace/, ['wave', 'nova']], [/lance|trident|spear|pike|fork|key\b/, ['frontal', 'spread']], [/glaive|halberd|fauchard|poleaxe|scythe/, ['frontal', 'wave']], [/./, ['frontal', 'rain']]];
const KNIGHT_EL = { 'Lower Ward': '', 'Armoury and Forge': 'fire', 'Ancient Library': 'arcane', 'Conservatory and Menagerie': 'poison', 'Sanctuaries and Ossuary': 'shadow' };
const WING_KEY = { 'Lower Ward': 'ward', 'Armoury and Forge': 'armoury', 'Ancient Library': 'library', 'Conservatory and Menagerie': 'conservatory', 'Sanctuaries and Ossuary': 'sanctuary' };
const KNIGHTS = new Map(KNIGHTS_ROSTER.map(r => ['phx_' + r.id, r]));
// Sizes. The art is native pixel art and the heroes are drawn one pixel to the world unit, so a knight stands as tall
// as its art (130-144 units against a hero's 108): `ht` is in Velscour's units (x1.8 in src/game/bestiary.js).
// A boss is drawn 1.15x its `hw` (Mob in actor.js): 0.87 of its art's height (219-251 units) keeps the 252-288 px
// bosses' differences and still stands them under a first ledge (270 units up).
const knightHt = (r) => Math.round((r.kind === 'boss' ? r.ap * 0.87 / 1.15 : r.ap) / 1.8 * 100) / 100;
function knightKit(r) {
  const key = r.id.slice(0, 8), brief = r.weapon.toLowerCase();
  if (r.kind === 'boss') return { arch: 'knight_lord', kit: { wing: WING_KEY[r.wing] || '', weapon: r.weapon, mech: LORD_RULES.find(([re]) => re.test(brief))[1] } };
  const [arch, a, b2, reach] = KNIGHT_KIT[key] || KIT_RULES.find(([re]) => re.test(brief))[1];
  const kit = { wing: WING_KEY[r.wing] || '', weapon: r.weapon, moves: [a, b2] }; if (reach) kit.reach = reach;
  return { arch, kit };
}

for (const [id, e] of Object.entries(b.ART_BY_ID)) {
  let file, x, y, w, h, fx;
  const sheet = e.sheet || '';
  if (id.startsWith('va_')) {
    const c = rep[id.slice(3)]; if (!c) { skipped.va = (skipped.va || 0) + 1; continue; }
    file = 'sprites/replacements/atlas.webp'; ({ x, y, w, h } = c); fx = w / 2;
  } else if (sheet === 'sea_of_sand') {
    const f = sosFrames[e.i]; if (!f) { skipped.sos = (skipped.sos || 0) + 1; continue; }
    file = f.file; ({ x, y, w, h } = f); fx = f.pivot ? f.pivot[0] : w / 2;
  } else if (sheet.startsWith('heavenly')) {
    file = 'tiles/heavenly/grid.webp'; x = (e.i % 8) * 64; y = Math.floor(e.i / 8) * 64; w = 64; h = 64; fx = 32;
  } else {
    const m = man[sheet], c = m && m.cells[e.i]; if (!c) { skipped[sheet] = (skipped[sheet] || 0) + 1; continue; }
    file = 'sprites/enemies/' + m.file; ({ x, y, w, h, fx } = c);
  }
  const grp = id.startsWith('va_') ? 'va' : sheet.split('/')[0];
  const fl = (e.boss ? 1 : 0) | (e.lone ? 2 : 0) | (e.fly ? 4 : 0) | (e.undead ? 8 : 0) | (e.demon ? 16 : 0);
  const row = [id, e.name || id, fi(file), x, y, w, h, Math.round(fx * 10) / 10, e.h || 50, e.arch || '', fl, e.el || '', grp,
    sheet.split('/')[1] || e.family || e.cat || '', e.title || e.family || e.theme || e.cat || e.tier || ''];
  const kr = KNIGHTS.get(id);
  if (kr) { const k = knightKit(kr); row[8] = knightHt(kr); row[9] = k.arch; row[11] = KNIGHT_EL[kr.wing] ?? row[11]; row[14] = kr.wing; row.push(k.kit); }
  out.push(row);
}
fs.writeFileSync(OUT, JSON.stringify({ cols: ['id', 'name', 'file', 'x', 'y', 'w', 'h', 'fx', 'ht', 'arch', 'flags', 'el', 'grp', 'sheet', 'tag', 'kit'], files, archs, rows: out }));
console.log(out.length, 'creatures;', files.length, 'files; skipped', skipped);
const g = {}; for (const r of out) g[r[12]] = (g[r[12]] || 0) + 1; console.log(g);
console.log([...new Set(Object.values(archs).map(a => a.ai))].join(','));
const kn = out.filter(r => r[15]); console.log(kn.length, 'knights with kits:', Object.entries(kn.reduce((s, r) => (s[r[9]] = (s[r[9]] || 0) + 1, s), {})).map(([k, n]) => k + ' ' + n).join(', '));
