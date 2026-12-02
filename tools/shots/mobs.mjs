// Contact sheets of the creatures' and strangers' lives (game/mobplay.js, game/folk.js). Needs the dev server.
//   PORT=8200 node tools/shots/mobs.mjs OUT [scenes=all] [w=1280] [h=720]
// Each scene clears a stretch of a map, sets a few creatures down beside the hero (who cannot be hurt), sets them going
// (or makes one do its move at once: mobplay.js force) and photographs it at a few moments of game time.
//   idle pack brute burrow kite wave mend bones dominoes toss swoop town rescue train
const { launch } = await import('../pw.mjs');
import { createRequire } from 'module';
const fs = createRequire(import.meta.url)('fs');
const [out = 'mobshots', want = 'all', W = '1280', H = '720'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const SCENES = {
  idle: { map: 'grave_2', spawn: [['bone_hound', -430, 'doze'], ['grinning_ghoul', 330], ['grinning_ghoul', 470, 'meet:1'], ['gargoyle', -620, 'perch'], ['grave_crow', 640, 'feed']], at: [1.2, 3.5] },
  pack: { map: 'forest_2', spawn: [['black_mange_wolf', 260, 'aggro'], ['black_mange_wolf', 330, 'aggro'], ['black_mange_wolf', -280, 'aggro'], ['black_mange_wolf', -360, 'aggro'], ['black_mange_wolf', 420, 'aggro']], at: [1.5, 2.6, 3.8] },
  brute: { map: 'castle_2', spawn: [['ck_shackled_ogre', 380, 'aggro'], ['bone_hound', 440, 'aggro']], go: 'lift:0:1', at: [0.25, 0.75, 1.35, 1.75, 2.3] },
  burrow: { map: 'sewers_3', spawn: [['wellmaw', 420, 'aggro']], go: 'burrow:0', at: [0.25, 1.0, 1.9, 2.25, 2.6] },
  kite: { map: 'grave_2', spawn: [['skeleton_bowman', 110, 'aggro']], go: 'flip:0', at: [0.12, 0.3, 0.6] },
  wave: { map: 'wilds_2', spawn: [['boneflute_hexer', 420, 'aggro']], go: 'wave:0', at: [0.5, 0.95, 1.3] },
  mend: { map: 'cata_3', spawn: [['censer_friar', 380, 'aggro'], ['ossuary_pike_guard', 150, 'aggro:hurt']], go: 'mend:0:1', at: [0.5, 1.3] },
  bones: { map: 'grave_2', spawn: [['bone_spearman', 140, 'aggro']], go: 'kill:0', at: [0.4, 1.6, 3.1, 3.5] },
  dominoes: { map: 'wilds_mill', spawn: [['powder_keg_runner', 240, 'aggro'], ['powder_keg_runner', 330], ['powder_keg_runner', 420], ['scrapknife_sneak', 380], ['scrapknife_sneak', 470]], go: 'kill:0', at: [0.15, 0.3, 0.45, 0.7] },
  toss: { map: 'castle_2', spawn: [['ck_cinder_squire', 420, 'aggro']], go: 'toss:0', at: [0.35, 0.75, 1.1] },
  swoop: { map: 'caves_2', spawn: [['de_rafter_griever', 300, 'aggro'], ['de_rafter_griever', -300, 'aggro']], at: [1, 1.8, 2.6] },
  town: { map: 'hh_square', town: true, at: [4, 9, 14] },
  rescue: { map: 'forest_2', rescue: true, at: [1.5, 3, 5, 7] },
  train: { map: 'forest_2', train: true, at: [2, 3.5, 5] },
};
const browser = await launch();
const page = await browser.newPage({ viewport: { width: +W, height: +H }, deviceScaleFactor: 1 });
page.on('pageerror', e => console.log('PAGEERR', e.message));
page.on('console', m => { if (m.type() === 'error') console.log('CONSOLE', m.text().slice(0, 300)); });
await page.goto(`http://localhost:${process.env.PORT || 8200}/?cls=paladin&lvl=20&map=grave_2&offscreen`);
await page.waitForFunction(() => window.HOLLOWBOUND && window.HOLLOWBOUND.G.mode === 'play' && !window.HOLLOWBOUND.G.loading, null, { timeout: 400000 });
await page.waitForTimeout(3500);
const frames = async () => {
  await page.evaluate(() => { const rd = window.HOLLOWBOUND.G.rd, c = rd.ctx2d; if (!c._n) { const f = c.putImageData.bind(c); c._n = 1; c.putImageData = (...a) => { c._n++; return f(...a); }; } window._n0 = c._n; });
  await page.waitForFunction(() => window.HOLLOWBOUND.G.rd.ctx2d._n >= window._n0 + 2, null, { timeout: 60000 }).catch(() => console.log('readback timeout'));
};
for (const [name, S] of Object.entries(SCENES)) {
  if (want !== 'all' && !want.split(',').includes(name)) continue;
  await page.evaluate(async ([name, S]) => {
    const { G, game } = window.HOLLOWBOUND, MP = await import('/src/game/mobplay.js'), MAP = await import('/src/world/map.js'), C = await import('/src/game/combat.js'), SO = await import('/src/game/social.js'), FK = await import('/src/game/folk.js');
    window.HB_SPEED = 1e-9;      // (0 would read as 1: loop.js HB_SPEED || 1) G.auto = false;
    if (!G.clock._pinned) { G.clock._pinned = 1; Object.defineProperty(G.clock, 'away', { get: () => 0, set: () => {} }); }      // (only our own steps move the world)
    if (G.map.def.id !== S.map) await game.travel(S.map, null);
    const M = G.map, geo = M.geo, P = G.player;
    document.getElementById('ui').style.visibility = 'hidden';
    if (!S.town) { G.actors = G.actors.filter(a => a.kind !== 'mob' && !(a.kind === 'hero' && a.fake)); M.spawns.length = 0; G.effects.length = 0; }
    const g0 = geo.plats.filter(p => p.ground).sort((a, b) => (b.x2 - b.x1) - (a.x2 - a.x1))[0], cx = (g0.x1 + g0.x2) / 2;
    P.body.place(geo, S.town ? geo.w * 0.5 : cx, g0.y - 10); P.inv = 1e9; P.hurtInv = false; P.pet = null; P.hp = P.maxHp; P.body.face = 1; P.target = null;
    const ms = window._ms = [];
    for (const [id, dx, how = ''] of S.spawn || []) {
      const x = cx + dx, p = M.geo.plats.find(q => q.ground && x >= q.x1 && x <= q.x2) || g0;
      const m = MAP.spawnAt(M, { mob: id, x, y: p.y, plat: p, alive: false, t: 0, respawn: Infinity }); if (!m) { console.error('no mob', id); continue; }
      m.spawnT = 0; ms.push(m); MP.initMob(m); if (m.act) MP.endAct(m, 'stage');
      for (const w of how.split(',')) { if (w === 'aggro') { m.aggro = P; m.aggroT = 99; m._agg = P; } if (w === 'hurt') m.hp = Math.round(m.maxHp * 0.3); if (w === 'doze') MP.force(m, 'doze'); if (w === 'perch') MP.force(m, 'perch', { stone: true }); if (w === 'feed') MP.force(m, 'feed', { x: m.x - 40 }); if (w.startsWith('meet')) MP.force(m, 'meet', { o: ms[+w.split(':')[1]] || ms[0] }); }
    }
    if (S.go) { const [what, i, j] = S.go.split(':'), m = ms[+i];
      if (what === 'kill') { if (name === 'bones') { m.boned = false; m.uid = 2; } C.die(m, P, {}); } else MP.force(m, what, { ally: ms[+j] }); }
    if (S.rescue || S.train) {
      const pool = G.roster.filter(f => !f.inParty && !f.companion && f.lvl < 60);
      const heal = pool.find(f => ['paladin', 'monk', 'totem_master'].includes(f.cls)), vic = pool.find(f => f !== heal && !f.bad), rude = pool.slice().sort((a, b) => a.lvl - b.lvl).find(f => f.bad && f !== heal && f !== vic && f.lvl >= 6);
      if (S.rescue) { const a = SO.spawnFake(vic, cx + 220, g0.y - 10), b = SO.spawnFake(heal, cx - 380, g0.y - 10); G.actors.push(a, b); a.brain.goal = { type: 'grind', range: 1500 }; b.brain.goal = { type: 'grind', range: 1500 }; window._ms = [a, b]; C.die(a, null, {}); }
      if (S.train) { rude.hab = null; const h = SO.spawnFake(rude, cx - 700, g0.y - 10); G.actors.push(h); FK.habits(h).pull = true; h.brain.goal = { type: 'grind', range: 1500 };
        for (let i = 0; i < 5; i++) { const m = MAP.spawnAt(M, { mob: 'black_mange_wolf', x: cx - 850 + i * 60, y: g0.y, plat: g0, alive: false, t: 0, respawn: Infinity }); MP.initMob(m); if (m.act) MP.endAct(m, 'stage'); }
        FK.startTrain(h); window._ms = [h, ...G.actors.filter(o => o.kind === 'mob' && o.trainOf === h)]; }
    }
    if (S.town) { const fk = G.actors.filter(a => a.kind === 'hero' && a.fake); G.map._sparT = 0; window._ms = fk; }
    G.cam.x = P.x - G.cam.viewW / 2; G.cam.y = P.y - G.cam.viewH * 0.7; game.clampCam(); window._t0 = G.time;
  }, [name, S]);
  for (const t of S.at) {
    await page.evaluate((t) => { const { G, game } = window.HOLLOWBOUND; let n = 0; while (G.time - window._t0 < t && n++ < 12000) { game.update(1 / 120); const P = G.player; P.hp = P.maxHp; }
      // (in town the camera goes where the strangers are doing something: a spar first)
      if (G.map.def.kind === 'town') { const P = G.player, sp = G.actors.find(a => a.kind === 'hero' && a.fake && a.brain?.folk?.k === 'spar') || G.actors.find(a => a.kind === 'hero' && a.fake && a.brain?.folk); if (sp) { P.body.place(G.map.geo, sp.x + 300, sp.y - 10); G.cam.x = sp.x - G.cam.viewW / 2; G.cam.y = sp.y - G.cam.viewH * 0.7; game.clampCam(); } } }, t);
    await frames();
    await page.screenshot({ path: `${out}/${name}_${String(t).replace('.', '_')}.png` });
    const info = await page.evaluate(() => window._ms.map(m => `${m.name}@${Math.round(m.x - window.HOLLOWBOUND.G.player.x)},${Math.round(m.y - window.HOLLOWBOUND.G.player.y)}:${m.gait || m.cls}:${m.act ? m.act.k + (m.act.ph ? '/' + m.act.ph : '') : m.brain?.folk?.k || (m.aggro ? 'fight' : '-')}${m.dead ? ':dead' : ''}`).join(' | '));
    console.log(name, t, info);
  }
}
await browser.close();
