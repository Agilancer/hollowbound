// Boss encounters (src/game/raid.js) played out headless: every scripted boss with a party on auto-play,
// plus a check that each script's abilities and phases fire. Needs the dev server and Chromium with WebGPU:
//   python3 -m http.server 8200 &
//   node tools/check_raid.mjs [dungeons=barrow,cistern,ossuary,gatehouse,vault,crimson,hammerhall,bookvault,menagerie,whiteaisle] [shotsDir] [field]
// A dungeon id plays its end boss; `id:N` plays the captain (mid-boss) in room N of it (0-based; the room's other
// monsters are cleared first); `knights` stands for every scripted Hulking Castle Knight (five champions, twelve captains).
// field: any value plays the field bosses (the light scripts, a solo hero for 90 s); a list `map,map` plays just those.
// PORT=... for another server port. Prints per boss: kill time, deaths, phases reached and abilities seen.
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { launch } = await import('./pw.mjs');
const KNIGHTS = 'crimson:1,crimson:2,crimson,gatehouse:1,hammerhall:1,hammerhall:2,hammerhall,bookvault:1,bookvault:2,bookvault,menagerie:1,menagerie:2,menagerie,vault:1,whiteaisle:0,whiteaisle:1,whiteaisle';
const [list0 = 'barrow,cistern,ossuary,gatehouse,vault,crimson,hammerhall,bookvault,menagerie,whiteaisle', shots = '', field = ''] = process.argv.slice(2);
const list = list0.replace(/\bknights\b/, KNIGHTS);
const fs = require('fs'); if (shots) fs.mkdirSync(shots, { recursive: true });
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', e => { errors.push(e.message); console.log('PAGEERR', e.message); });
page.on('console', m => { if (m.type() === 'error') { errors.push(m.text()); console.log('CONSOLE', m.text().slice(0, 300)); } });
await page.goto(`http://localhost:${process.env.PORT || 8200}/?cls=paladin&lvl=10&offscreen`);
await page.waitForFunction(() => window.HOLLOWBOUND && window.HOLLOWBOUND.G.mode === 'play' && !window.HOLLOWBOUND.G.loading, null, { timeout: 120000 });
await page.waitForTimeout(1500);

const LV = { rootthrone: 46, drownlight: 50, bastion: 53, furnace: 56, eyebelow: 58, longtable: 60, oubliette: 61, throne: 62, barrow: 10, cistern: 15, ossuary: 19, gatehouse: 26, vault: 30, crimson: 34, hammerhall: 36, bookvault: 38, menagerie: 40, whiteaisle: 42 };
let fails = 0;
// software WebGPU (?offscreen) runs seconds behind: freeze the world, then wait for three fresh frames on the 2D canvas
const shot = async (name) => {
  if (!shots) return;
  await page.evaluate(() => { window.HB_SPEED = 1e-6; const { G, game } = window.HOLLOWBOUND; G.mode = 'play';
    for (const b of document.querySelectorAll('button')) if (/stay a while/i.test(b.textContent)) b.click();
    // (the shot is what the player sees: the game's own boss-fight camera, never moved for the picture)
    const c = window.HOLLOWBOUND.G.rd.ctx2d; if (c && !c._counted) { const f = c.putImageData.bind(c); c.putImageData = (...a) => { window._puts = (window._puts || 0) + 1; return f(...a); }; c._counted = true; } window._puts0 = window._puts || 0; });
  try { await page.waitForFunction(() => (window._puts || 0) - window._puts0 >= 3, null, { timeout: 60000 }); } catch { console.log('  (no fresh frame for', name + ')'); }
  await page.screenshot({ path: `${shots}/${name}.png` }); await page.evaluate(() => { window.HB_SPEED = 1; });
};

for (const item of list.split(',')) {
  const [id, roomArg] = item.split(':'), room = roomArg == null ? -1 : +roomArg;
  // a hero of the right level, into the dungeon, straight to the boss room (or to a captain's room, cleared of its rank and file)
  await page.evaluate(async ([id, lvl, room]) => {
    const { G, game } = window.HOLLOWBOUND; const { kitFor } = await import('/src/game/items.js'); const { grantSkills, autoSpend } = await import('/src/game/actor.js');
    const c = G.char; c.lvl = lvl; c.sp = lvl - 1; c.ranks = {}; c.bar = []; c.basic = null; c.equip = kitFor(c.cls, lvl, 1); grantSkills(c); autoSpend(c); c.potions.hp = 40; c.potions.mp = 30; G.player.recompute(true); G.player.dead = false;
    for (const b of document.querySelectorAll('button')) if (/stay a while/i.test(b.textContent)) b.click();
    if (G.map.instance) await game.leaveDungeon();
    for (const h of G.actors.filter(a => a.kind === 'hero' && a.inParty)) game.leaveParty(h, true);
    await game.travel('hh_square', null);
    await game.enterDungeon(id);
    const inst = G.map.instance, ri = room < 0 ? inst.rooms.length - 1 : room; inst.i = ri; await game.travel(inst.rooms[ri], ri > 0 ? inst.rooms[ri - 1] : null, inst);
    if (room >= 0) { for (const a of G.actors) if (a.kind === 'mob' && !a.boss) { a.remove = true; if (a.spawn) a.spawn.alive = false; } G.actors = G.actors.filter(a => !(a.kind === 'mob' && !a.boss)); G.map.spawns = G.map.spawns.filter(s => s.boss);
      const boss = G.actors.find(a => a.kind === 'mob' && a.boss), P = G.player; if (boss) { let i = 0; for (const h of G.actors) if (h.kind === 'hero' && (h === P || h.inParty)) h.body.place(G.map.geo, boss.x - 520 - 30 * i++, boss.y - 10); } }
    if (!G.auto) game.toggleAuto(true);
    window.HB_SPEED = 1; window._rs = { casts: {}, phases: new Set(), deaths: 0, pdeaths: 0, t: 0, kinds: {}, notices: [] };
  }, [id, LV[id] || 20, room]);
  await page.waitForTimeout(600);
  const shotKinds = new Set();
  let res = null;
  for (let chunk = 0; chunk < 120; chunk++) {
    res = await page.evaluate(() => {
      const { G, game } = window.HOLLOWBOUND, R = window._rs, P = G.player; G.mode = 'play';
      const boss = G.actors.find(a => a.kind === 'mob' && a.boss);
      for (let i = 0; i < 120 * 4; i++) {
        game.update(1 / 120); R.t += 1 / 120;
        const E = boss && boss.raid;
        if (E && E.cast && !R.casts[E.cast.name + '#' + E.cast.ab.kind]) R.casts[E.cast.name + '#' + E.cast.ab.kind] = Math.round(R.t);
        if (E && E.cast) R.kinds[E.cast.ab.kind] = (R.kinds[E.cast.ab.kind] || 0);
        if (E && E.phase >= 0) R.phases.add(E.phase);
        for (const h of G.actors) if (h.kind === 'hero' && (h === P || h.inParty)) { if (h.dead && !h._rdead) { h._rdead = true; if (h === P) R.pdeaths++; else R.deaths++; const why = h._whyT && G.time - h._whyT < 0.7 ? h._why : 'adds/rain/other'; R.why = R.why || {}; R.why[why] = (R.why[why] || 0) + 1; } if (!h.dead) h._rdead = false; }
        if (P.dead) { P.dead = false; P.deadT = 0; P.alpha = 1; P.hp = P.maxHp; P.inv = 2; }
        if (!boss || boss.dead) break;
      }
      for (const e of G.events) if (e.type === 'notice') R.notices.push(e.head);
      const E = boss && boss.raid;
      // (out of 'play' until the next call, so the frame loop drops the wall time this call took instead of replaying it)
      G.mode = 'hold';
      if (boss) R.bossName = boss.name;
      return { t: Math.round(R.t), bossName: R.bossName, hp: boss ? Math.round(boss.hp / boss.maxHp * 100) : -1, dead: !boss || boss.dead, phase: E ? E.phase : -1, cast: E && E.cast ? E.cast.ab.kind : null, castName: E && E.cast ? E.cast.name : null, zones: E ? E.zones.map(z => z.kind) : [], party: G.heroes.length, casts: R.casts, why: R.why || {}, stats: E ? E.stats : null, deaths: R.deaths, pdeaths: R.pdeaths, phases: [...R.phases], enraged: E && E.enraged, map: G.map.def.id };
    });
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    // a picture of each kind of mechanic while it is on the floor
    const k = res.cast || res.zones.find(z => z !== 'font' && z !== 'pool');
    if (shots && k && !shotKinds.has(k) && shotKinds.size < 8) { shotKinds.add(k); await shot(`${item.replace(':', '_')}_${String(shotKinds.size).padStart(2, '0')}_${k}`); }
    if (res.dead || res.t > 600) break;
  }
  await page.evaluate(() => { window.HOLLOWBOUND.G.mode = 'play'; });
  const abilities = Object.keys(res.casts).length;
  const ok = res.dead && res.phases.length >= 2;
  if (!ok) fails++;
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${item.padEnd(12)} ${(res.bossName || '').padEnd(34)} ${res.dead ? 'killed in ' + res.t + 's' : 'alive at ' + res.hp + '% after ' + res.t + 's'}  phases ${res.phases.map(p => p + 1).join(',')}  party deaths ${res.deaths}, player deaths ${res.pdeaths}${res.enraged ? '  (ENRAGED)' : ''}`);
  console.log('      deaths by: ' + JSON.stringify(res.why) + '  ' + JSON.stringify(res.stats));
  console.log('      abilities seen (' + abilities + '): ' + Object.entries(res.casts).map(([n, t]) => n.replace('#', ' [') + '] @' + t + 's').join(', '));
}

// field bosses: the light scripts (solo hero with whoever is about)
if (field) {
  const FIELD = [['wilds_4', 9], ['grave_4', 16], ['caves_4', 22], ['castle_2', 29], ['castle_6', 32], ['ward_1', 33], ['ward_2', 34], ['armoury_1', 35], ['armoury_2', 36], ['library_1', 37], ['library_2', 38],
    ['conservatory_1', 39], ['conservatory_2', 40], ['sanctuary_1', 41], ['sanctuary_2', 42]];
  for (const [map, lvl] of /_/.test(field) ? FIELD.filter(f => field.split(',').includes(f[0])) : FIELD) {
    const r = await page.evaluate(async ([map, lvl]) => {
      const { G, game } = window.HOLLOWBOUND; if (G.map.instance) await game.leaveDungeon(); for (const h of G.actors.filter(a => a.kind === 'hero' && a.inParty)) game.leaveParty(h, true);
      const { kitFor } = await import('/src/game/items.js'); const { grantSkills, autoSpend } = await import('/src/game/actor.js');
      const c = G.char; c.lvl = lvl; c.sp = lvl - 1; c.ranks = {}; c.bar = []; c.basic = null; c.equip = kitFor(c.cls, lvl, 1); grantSkills(c); autoSpend(c); c.potions.hp = 40; c.potions.mp = 30; G.player.recompute(true); G.player.dead = false; await game.travel(map, null);
      if (!G.auto) game.toggleAuto(true);
      const boss = G.actors.find(a => a.kind === 'mob' && a.boss); if (!boss) return { none: true };
      // (the boss alone: the map's rank and file are another check's business)
      for (const a of G.actors) if (a.kind === 'mob' && !a.boss) a.remove = true; G.actors = G.actors.filter(a => !(a.kind === 'mob' && !a.boss)); const keep = G.map.spawns.filter(s => s.boss); G.map.spawns.length = 0; G.map.spawns.push(...keep);
      const P = G.player; P.body.place(G.map.geo, boss.x - 300, boss.y - 10); boss.aggro = P; boss.aggroT = 60; G.mode = 'play';
      const seen = new Set(); let t = 0, deaths = 0;
      for (let i = 0; i < 120 * 150 && !boss.dead; i++) { game.update(1 / 120); t += 1 / 120; if (boss.raid && boss.raid.cast) seen.add(boss.raid.cast.name); if (P.dead) { deaths++; P.dead = false; P.deadT = 0; P.alpha = 1; P.hp = P.maxHp; P.inv = 2; } }
      G.mode = 'hold';
      return { boss: boss.name, lvl: boss.lvl, seen: [...seen], t: Math.round(t), deaths, hp: Math.round(boss.hp / boss.maxHp * 100) };
    }, [map, lvl]);
    await page.evaluate(() => { window.HOLLOWBOUND.G.mode = 'play'; });
    console.log(`field ${map.padEnd(15)} ${r.none ? 'no boss up' : `${r.boss} (lv ${r.lvl}) cast ${r.seen.join(', ')}: ${r.hp > 0 ? r.hp + '% left after ' + r.t + 's' : 'killed in ' + r.t + 's'}, ${r.deaths} deaths (solo hero lv ${lvl})`}`);
  }
}
console.log(errors.length ? `${errors.length} page errors` : 'no page errors');
await browser.close();
process.exit(fails || errors.length ? 1 : 0);
