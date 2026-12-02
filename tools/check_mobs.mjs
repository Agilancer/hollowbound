// The creatures and the other players at work: a hero on auto-play hunts each field map at the map's own level, the world
// stepped headless (no drawing), and the tally of what went on. Needs the dev server.
//   PORT=8200 node tools/check_mobs.mjs [maps=wilds_4,forest_4,grave_3,sewers_3,cata_3,caves_4,march_3,castle_2] [minutes=3] [classes=paladin,wizard]
// Prints per map and class: kills a minute, deaths, the share of life lost a minute (and its worst 10 s), how the life was
// lost (plain blows, signature moves, shots, touch), the moves the creatures used (G.tally, brain.js), and what the other
// players on the map did (kills, deaths, help given). Every map also gets a line of what the creatures were doing.
// node tools/check_mobs.mjs census   the gaits, pack parts and throws of every creature kind the maps use (data/gaits.js), no browser
if (process.argv[2] === 'census') {
  const fs = await import('fs'), { gaitFor, roleFor, tossOf, stoneOf } = await import('../src/data/gaits.js'), { MAPS } = await import('../src/data/world.js');
  const B = JSON.parse(fs.readFileSync(new URL('../assets/bestiary.json', import.meta.url))), R = new Map(B.rows.map(r => [r[0], r])), used = new Set();
  for (const m of MAPS) if (m.kind === 'field') for (const [id] of m.mobs || []) used.add(id);
  const hashS = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const g = {}, role = {}, toss = {}, ex = {}; let stone = 0;
  for (const id of used) { const r = R.get(id); if (!r) continue; const def = { id, name: r[1], arch: r[9], A: B.archs[r[9]] || null, fly: !!(r[10] & 4), undead: !!(r[10] & 8), el: r[11], knight: !!r[15] };
    const gt = gaitFor(def); g[gt] = (g[gt] || 0) + 1; (ex[gt] = ex[gt] || []).length < 4 && ex[gt].push(r[1]); const ro = roleFor(def, gt, hashS(id + ':role')); if (ro === 'mender') role.mender = (role.mender || 0) + 1;
    const t = tossOf(def, gt); if (t && hashS(id + ':toss') % 2 === 0) toss[t] = (toss[t] || 0) + 1; if (gt === 'perch' && stoneOf(def)) stone++; }
  console.log(`field kinds ${used.size}`); for (const [k, v] of Object.entries(g).sort((a, b) => b[1] - a[1])) console.log(`  ${k.padEnd(8)} ${String(v).padStart(4)}  e.g. ${ex[k].join(', ')}`);
  console.log(`  menders ${role.mender || 0}, stone sitters ${stone}, throwers ${Object.entries(toss).map(([k, v]) => k + ' ' + v).join(', ')}`); process.exit(0);
}
const { launch } = await import('./pw.mjs');
const [maps = 'wilds_4,forest_4,grave_3,sewers_3,cata_3,caves_4,march_3,castle_2', mins = '3', classes = 'paladin,wizard'] = process.argv.slice(2);
const browser = await launch(); let bad = 0;
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
page.on('pageerror', (e) => { bad++; console.log('PAGEERR', e.message); });
page.on('console', (m) => { if (m.type() === 'error') { bad++; console.log('CONSOLE', m.text().slice(0, 300)); } });
const first = maps.split(',')[0];
await page.goto(`http://localhost:${process.env.PORT || 8200}/?cls=paladin&lvl=10&map=${first}&offscreen${process.env.FLAGS || ''}`);
await page.waitForFunction(() => window.HOLLOWBOUND?.G.mode === 'play' && !window.HOLLOWBOUND.G.loading, null, { timeout: 120000 });
await page.waitForTimeout(3500);
const sum = { kills: 0, deaths: 0, min: 0 };
for (const cls of classes.split(',')) for (const id of maps.split(',')) {
  const r = await page.evaluate(async ([id, cls, mins]) => {
    const { G, game } = window.HOLLOWBOUND; window.HB_SPEED = 1e-9;      // (0 would read as 1: loop.js HB_SPEED || 1)
    if (!G.clock._pinned) { G.clock._pinned = 1; Object.defineProperty(G.clock, 'away', { get: () => 0, set: () => {} }); }      // (no catch-up replay: only these steps move the world)
    const I = await import('/src/game/items.js'), W = await import('/src/data/world.js'), A = await import('/src/game/actor.js');
    const def = W.MAPS.find(m => m.id === id), L = def.level || 10, c = G.char;
    c.cls = cls; c.lvl = L; c.xp = 0; c.ranks = {}; c.bar = []; c.basic = null; c.sp = L - 1; A.grantSkills(c); A.autoSpend(c);
    c.equip = I.kitFor(cls, L, 0, L); c.potions = { hp: 20, mp: 20 }; c.deaths = 0; c.kills = 0;
    const go = async () => { await game.travel(id, null); const P = G.player; P.recompute(true); P.bot.goal = { type: 'grind', range: 1500 }; P.director.tick = () => {}; };
    game.toggleAuto(true); await go();
    G.tally = {}; G.tallyHurt = {};
    const P0 = G.player, STEP = 1 / 120, N = Math.round(mins * 60 / STEP), T0 = G.time;
    let lost = 0, worst = 0, win = [], wins = [], near = 0, low = false, deaths = 0, k0 = c.kills || 0, deadT = 0, fakeK = 0, fakeD = 0, seen = new Map();
    const fk = () => { let k = 0; for (const f of G.roster) k += f.kills || 0; return k; };
    const fk0 = fk(); let fakeDead = new Set(), lastHp = G.player.hp, acts = {};
    for (let i = 0; i < N; i++) {
      game.update(STEP);
      const P = G.player;
      if (P.dead) { deadT += STEP; if (deadT > 2) { deadT = 0; deaths++; await game.respawn(); await go(); lastHp = G.player.hp; } continue; }
      const d = lastHp - P.hp; if (d > 0) { lost += d / P.maxHp; win.push([G.time, d / P.maxHp]); } lastHp = P.hp;
      if (P.hp < P.maxHp * 0.15) { if (!low) { low = true; near++; } } else if (P.hp > P.maxHp * 0.5) low = false;      // (a near-death: under 15 %, counted once until back over half)
      while (win.length && win[0][0] < G.time - 10) win.shift();
      if (i % 60 === 0) { let s = 0; for (const w of win) s += w[1]; worst = Math.max(worst, s); if (i % 600 === 0) wins.push(s);
        for (const a of G.actors) { if (a.kind === 'hero' && a.fake && a.dead && !fakeDead.has(a)) { fakeDead.add(a); fakeD++; } if (a.kind === 'hero' && a.fake && !a.dead) fakeDead.delete(a);
          if (a.kind === 'mob' && !a.dead) { const s2 = a.mode || (a.aggro ? 'fight' : 'idle'); acts[s2] = (acts[s2] || 0) + 1; } } }
      if (i % 2400 === 0) await new Promise(r => setTimeout(r, 0));
    }
    const m = (G.time - T0) / 60;
    wins.sort((a, b) => a - b); const p95 = wins.length ? wins[Math.floor(wins.length * 0.95)] : 0;
    return { L, min: m, near, p95, kills: ((c.kills || 0) - k0), deaths, lostPerMin: lost / m, worst, fakeK: fk() - fk0, fakeD, tally: G.tally, hurt: G.tallyHurt, acts };
  }, [id, cls, +mins]);
  sum.kills += r.kills; sum.deaths += r.deaths; sum.min += r.min; sum.near = (sum.near || 0) + r.near; (sum.p95 = sum.p95 || []).push(r.p95);
  const top = (o, n = 14) => Object.entries(o || {}).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${k} ${typeof v === 'number' && v % 1 ? v.toFixed(2) : v}`).join(', ');
  console.log(`${cls.padEnd(9)} ${id.padEnd(10)} L${String(r.L).padEnd(3)} ${(r.kills / r.min).toFixed(1).padStart(5)} kills/min  ${r.deaths} deaths  ${(r.lostPerMin * 100).toFixed(0).padStart(4)}% life/min (worst 10 s ${(r.worst * 100).toFixed(0)}%, p95 ${(r.p95 * 100).toFixed(0)}%, ${r.near} near-deaths)  others: ${r.fakeK} kills, ${r.fakeD} deaths`);
  if (Object.keys(r.tally || {}).length) console.log('    moves:', top(r.tally, 30));
  if (Object.keys(r.hurt || {}).length) { const AV = /slam|quake|spikes|cleave|rain|snare|bombs|boulder|wave|erupt|brute_toss|toss|caster|thrust|hook|sweep|bolt|ram|beam|charger|feint|flip|volley|orbs|spit|dive|whirl|pounce|explode/;
    let av = 0, all = 0; for (const [k, v] of Object.entries(r.hurt)) { all += v; if (AV.test(k)) av += v; } sum.av = (sum.av || 0) + av; sum.all = (sum.all || 0) + all;
    console.log('    hurt by:', top(r.hurt), `  (telegraphed ${all ? (av / all * 100).toFixed(0) : 0}%)`); }
  console.log('    creatures:', top(r.acts));
}
if (sum.all) console.log(`telegraphed (could be stepped out of / jumped): ${(sum.av / sum.all * 100).toFixed(0)}% of the life lost`);
console.log(`near-deaths (under 15 % life) ${sum.near}; p95 of 10 s life lost, median over runs ${((sum.p95 || [0]).sort((a, b) => a - b)[Math.floor((sum.p95 || [0]).length / 2)] * 100).toFixed(0)}%`);
console.log(`TOTAL ${sum.kills} kills, ${sum.deaths} deaths in ${sum.min.toFixed(1)} min (${(sum.kills / sum.min).toFixed(1)} kills/min, a death every ${sum.deaths ? (sum.min / sum.deaths).toFixed(1) : '-'} min)`);
await browser.close(); process.exit(bad ? 1 : 0);
