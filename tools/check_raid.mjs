// Boss encounters (src/game/raid.js) played out headless: every scripted boss with a party on auto-play,
// plus a check that each script's abilities and phases fire. Needs the dev server and Chromium with WebGPU:
//   python3 -m http.server 8200 &
//   node tools/check_raid.mjs [dungeons=barrow,cistern,ossuary,gatehouse,vault] [shotsDir] [field]
// PORT=... for another server port. Prints per boss: kill time, deaths, phases reached and abilities seen.
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node-tools/node_modules/playwright'); }
const [list = 'barrow,cistern,ossuary,gatehouse,vault', shots = '', field = ''] = process.argv.slice(2);
const fs = require('fs'); if (shots) fs.mkdirSync(shots, { recursive: true });
const browser = await pw.chromium.launch({ args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-angle=swiftshader', '--use-vulkan=swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', e => { errors.push(e.message); console.log('PAGEERR', e.message); });
page.on('console', m => { if (m.type() === 'error') { errors.push(m.text()); console.log('CONSOLE', m.text().slice(0, 300)); } });
await page.goto(`http://localhost:${process.env.PORT || 8200}/?cls=paladin&lvl=10&offscreen`);
await page.waitForFunction(() => window.HOLLOWBOUND && window.HOLLOWBOUND.G.mode === 'play' && !window.HOLLOWBOUND.G.loading, null, { timeout: 120000 });
await page.waitForTimeout(1500);

const LV = { barrow: 10, cistern: 15, ossuary: 19, gatehouse: 26, vault: 30 };
let fails = 0;
// software WebGPU (?offscreen) runs seconds behind: freeze the world, then wait for three fresh frames on the 2D canvas
const shot = async (name) => {
  if (!shots) return;
  await page.evaluate(() => { window.HB_SPEED = 1e-6; const { G, game } = window.HOLLOWBOUND; G.mode = 'play';
    for (const b of document.querySelectorAll('button')) if (/stay a while/i.test(b.textContent)) b.click();
    // look at the fight: between the boss and its newest telegraph
    const b = G.actors.find(a => a.kind === 'mob' && a.boss && !a.dead), E = b && b.raid; if (b) { const z = E && E.zones.filter(z => z.kind !== 'font').at(-1), zx = z ? (z.x ?? ((z.x1 + z.x2) / 2 || b.x)) : b.x, fx = Math.abs(zx - b.x) < G.cam.viewW * 0.8 ? (zx + b.x) / 2 : b.x; G.cam.x = fx - G.cam.viewW / 2; G.cam.y = b.y - G.cam.viewH * 0.76; game.clampCam(); }
    const c = window.HOLLOWBOUND.G.rd.ctx2d; if (c && !c._counted) { const f = c.putImageData.bind(c); c.putImageData = (...a) => { window._puts = (window._puts || 0) + 1; return f(...a); }; c._counted = true; } window._puts0 = window._puts || 0; });
  try { await page.waitForFunction(() => (window._puts || 0) - window._puts0 >= 3, null, { timeout: 60000 }); } catch { console.log('  (no fresh frame for', name + ')'); }
  await page.screenshot({ path: `${shots}/${name}.png` }); await page.evaluate(() => { window.HB_SPEED = 1; });
};

for (const id of list.split(',')) {
  // a hero of the right level, into the dungeon, straight to the boss room
  await page.evaluate(async ([id, lvl]) => {
    const { G, game } = window.HOLLOWBOUND; const { kitFor } = await import('/src/game/items.js'); const { grantSkills, autoSpend } = await import('/src/game/actor.js');
    const c = G.char; c.lvl = lvl; c.sp = lvl - 1; c.ranks = {}; c.bar = []; c.basic = null; c.equip = kitFor(c.cls, lvl, 1); grantSkills(c); autoSpend(c); c.potions.hp = 40; c.potions.mp = 30; G.player.recompute(true); G.player.dead = false;
    for (const b of document.querySelectorAll('button')) if (/stay a while/i.test(b.textContent)) b.click();
    if (G.map.instance) await game.leaveDungeon();
    for (const h of G.actors.filter(a => a.kind === 'hero' && a.inParty)) game.leaveParty(h, true);
    await game.travel('hh_square', null);
    await game.enterDungeon(id);
    const inst = G.map.instance; inst.i = inst.rooms.length - 1; await game.travel(inst.rooms.at(-1), inst.rooms.at(-2), inst);
    if (!G.auto) game.toggleAuto(true);
    window.HB_SPEED = 1; window._rs = { casts: {}, phases: new Set(), deaths: 0, pdeaths: 0, t: 0, kinds: {}, notices: [] };
  }, [id, LV[id] || 20]);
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
      return { t: Math.round(R.t), hp: boss ? Math.round(boss.hp / boss.maxHp * 100) : -1, dead: !boss || boss.dead, phase: E ? E.phase : -1, cast: E && E.cast ? E.cast.ab.kind : null, castName: E && E.cast ? E.cast.name : null, zones: E ? E.zones.map(z => z.kind) : [], party: G.heroes.length, casts: R.casts, why: R.why || {}, stats: E ? E.stats : null, deaths: R.deaths, pdeaths: R.pdeaths, phases: [...R.phases], enraged: E && E.enraged, map: G.map.def.id };
    });
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    // a picture of each kind of mechanic while it is on the floor
    const k = res.cast || res.zones.find(z => z !== 'font' && z !== 'pool');
    if (shots && k && !shotKinds.has(k) && shotKinds.size < 8) { shotKinds.add(k); await shot(`${id}_${String(shotKinds.size).padStart(2, '0')}_${k}`); }
    if (res.dead || res.t > 600) break;
  }
  await page.evaluate(() => { window.HOLLOWBOUND.G.mode = 'play'; });
  const abilities = Object.keys(res.casts).length;
  const ok = res.dead && res.phases.length >= 2;
  if (!ok) fails++;
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${id.padEnd(10)} ${res.dead ? 'killed in ' + res.t + 's' : 'alive at ' + res.hp + '% after ' + res.t + 's'}  phases ${res.phases.map(p => p + 1).join(',')}  party deaths ${res.deaths}, player deaths ${res.pdeaths}${res.enraged ? '  (ENRAGED)' : ''}`);
  console.log('      deaths by: ' + JSON.stringify(res.why) + '  ' + JSON.stringify(res.stats));
  console.log('      abilities seen (' + abilities + '): ' + Object.entries(res.casts).map(([n, t]) => n.replace('#', ' [') + '] @' + t + 's').join(', '));
}

// field bosses: the light scripts (solo hero with whoever is about)
if (field) {
  for (const [map, lvl] of [['wilds_4', 9], ['grave_4', 16], ['caves_4', 22]]) {
    const r = await page.evaluate(async ([map, lvl]) => {
      const { G, game } = window.HOLLOWBOUND; if (G.map.instance) await game.leaveDungeon(); for (const h of G.actors.filter(a => a.kind === 'hero' && a.inParty)) game.leaveParty(h, true);
      const c = G.char; c.lvl = lvl; G.player.recompute(true); await game.travel(map, null);
      const boss = G.actors.find(a => a.kind === 'mob' && a.boss); if (!boss) return { none: true };
      const P = G.player; P.body.place(G.map.geo, boss.x - 300); boss.aggro = P;
      const seen = new Set(); let t = 0;
      for (let i = 0; i < 120 * 90 && !boss.dead; i++) { game.update(1 / 120); t += 1 / 120; if (boss.raid && boss.raid.cast) seen.add(boss.raid.cast.name); if (P.dead) { P.dead = false; P.hp = P.maxHp; } }
      return { boss: boss.name, seen: [...seen], t: Math.round(t), hp: Math.round(boss.hp / boss.maxHp * 100) };
    }, [map, lvl]);
    console.log(`field ${map}: ${r.none ? 'no boss up' : r.boss + ' cast ' + r.seen.join(', ') + ' (' + r.hp + '% left after ' + r.t + 's)'}`);
  }
}
console.log(errors.length ? `${errors.length} page errors` : 'no page errors');
await browser.close();
process.exit(fails || errors.length ? 1 : 0);
