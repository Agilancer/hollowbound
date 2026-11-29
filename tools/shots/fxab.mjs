// Real casts of named skills, stepped frame by frame (needs the dev server). The spell-effects review tool.
//   node tools/shots/fxab.mjs OUT "wizard:Meteor,paladin:Smite,barbarian:*" [frames=4,14,36] [map=grave_2] [lvl=60]
// "class:Skill Name" casts that skill; "class:*" every skill on that class's bar; "class:kind=nova" every skill of a
// kind; "class:all" every skill of the class. Each cast is shot at the given frames (60 fps frames after the cast;
// the world is stepped by hand, so a frame number always shows the same moment): OUT/<class>_<Skill>_<frame>.png.
// Env: SPELLFX=0 shoots the old plain looks (before/after sheets), FOES=n foes set out in front (default 5),
//      MOBS=id,id which monsters, GAP=first foe's distance (default 110), W/H the viewport, LIVE=1 lets the foes act
//      (their own attacks and telegraphs), PORT.
// Then: py -3.12 tools/shots/fxsheet.py OUT OUT/sheet 3 0.5   (one row per cast).
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { launch } = await import('../pw.mjs');
const [out = 'fxab', list = 'wizard:*', frames = '4,14,36', map = 'grave_2', lvl = '60'] = process.argv.slice(2);
const fs = require('fs'); fs.mkdirSync(out, { recursive: true });
const FR = frames.split(',').map(Number), byCls = {};
for (const it of list.split(',')) { const i = it.indexOf(':'), c = it.slice(0, i), s = it.slice(i + 1); (byCls[c] = byCls[c] || []).push(s); }
const browser = await launch();
let errors = 0;
for (const cls of Object.keys(byCls)) {
  const page = await browser.newPage({ viewport: { width: +(process.env.W || 1280), height: +(process.env.H || 720) }, deviceScaleFactor: 1 });
  page.on('pageerror', e => { errors++; console.log('PAGEERR', cls, e.message); });
  page.on('console', m => { if (m.type() === 'error') { errors++; console.log('CONSOLE', cls, m.text().slice(0, 400)); } });
  await page.goto(`http://localhost:${process.env.PORT || 8200}/?cls=${cls}&lvl=${lvl}&map=${map}&offscreen`);
  await page.waitForFunction(() => window.HOLLOWBOUND && window.HOLLOWBOUND.G.mode === 'play' && !window.HOLLOWBOUND.G.loading && window.HOLLOWBOUND.G.map && window.HOLLOWBOUND.G.char.bar.length > 2, null, { timeout: 120000 });
  await page.waitForTimeout(1500);
  const ids = await page.evaluate(async ({ want, spellfx, nfoes, mobs, gap, live }) => {
    const { G, game } = window.HOLLOWBOUND; const P = G.player, M = G.map, geo = M.geo;
    const { spawnAt } = await import('/src/world/map.js'); const { SKILLS } = await import('/src/data/game.js');
    if (spellfx === '0') G.settings.spellFx = false;
    const g0 = geo.plats.filter(p => p.ground).sort((a, b) => (b.x2 - b.x1) - (a.x2 - a.x1))[0];
    for (const s of M.spawns) s.respawn = Infinity;
    const mobIds = mobs ? mobs.split(',') : (M.def.mobs || []).map(m => m[0]);
    window.__stage = () => {      // a clean stage: the hero on the long ground, foes set out in front, nothing left over
      for (const a of G.actors) if (a !== P && a.kind !== 'npc') { a.dead = true; a.remove = true; }
      G.actors = G.actors.filter(a => !a.remove); P.summons.length = 0; G.effects.length = 0; G.parts.clear(); G.floaters.length = 0; G.hitStop = 0; G.cam.shake = 0;
      P.buffs.length = 0; P.body.place(geo, g0.x1 + 420); P.body.face = 1; P.body.vx = P.body.vy = 0; P.useT = 0; P.busy = false; P.whirl = 0; P.leaping = false; P.hp = P.maxHp; P.mp = P.maxMp; for (const k in P.cd) P.cd[k] = 0; if (P.recompute) P.recompute();
      const keep = []; for (let i = 0; i < nfoes; i++) { const m = spawnAt(M, { mob: mobIds[i % mobIds.length], x: P.x + gap + i * 100, y: g0.y, plat: g0, respawn: 1e9 }); if (m) { m.maxHp = m.hp = 1e7; m.body.face = -1; keep.push(m); } }
      window.__keep = keep; G.cam.x = g0.x1 + 90; game.clampCam(); G.cam.cx = G.cam.x + G.cam.viewW / 2; G.paused = true;
    };
    window.__step = (n) => { G.paused = false; for (let i = 0; i < n; i++) { P.hp = P.maxHp; P.inv = Math.max(P.inv, 0.2); if (!live) for (const m of window.__keep) { m.hp = m.maxHp; m.stagger = 1; m.windup = 0; m.atkT = 9; m.body.face = -1; } else for (const m of window.__keep) m.hp = m.maxHp; game.update(1 / 120); G.cam.x = g0.x1 + 90; game.clampCam(); G.cam.cx = G.cam.x + G.cam.viewW / 2; } G.paused = true; };
    document.getElementById('ui').style.visibility = 'hidden';
    const mine = Object.values(SKILLS).filter(s => s.classId === P.cls), out = [];
    for (const w of want) {
      if (w === '*') out.push(G.char.basic, ...G.char.bar);
      else if (w === 'all') out.push(...mine.map(s => s.id));
      else if (w.startsWith('kind=')) out.push(...mine.filter(s => s.kind === w.slice(5)).map(s => s.id));
      else if (w.startsWith('row=')) out.push(...mine.filter(s => s.row === +w.slice(4)).map(s => s.id));
      else { const s = mine.find(q => q.name.toLowerCase() === w.toLowerCase()); if (s) out.push(s.id); else console.error('no such skill: ' + P.cls + ':' + w); }
    }
    return [...new Set(out)].filter(id => SKILLS[id]);
  }, { want: byCls[cls], spellfx: process.env.SPELLFX || '1', nfoes: +(process.env.FOES || 5), mobs: process.env.MOBS || '', gap: +(process.env.GAP || 110), live: !!process.env.LIVE });
  const fresh = async () => { await page.evaluate(() => { window.__want = (window.HOLLOWBOUND.G.rd.readSeq || 0) + 2; }); await page.waitForFunction(() => (window.HOLLOWBOUND.G.rd.shownSeq || 0) >= window.__want, null, { timeout: 20000 }).catch(() => {}); };
  for (const id of ids) {
    const info = await page.evaluate(async (id) => {
      const { G } = window.HOLLOWBOUND; const P = G.player; const { cast } = await import('/src/game/skillrun.js'); const { SKILLS } = await import('/src/data/game.js');
      window.__stage(); window.__step(24);
      const sk = SKILLS[id]; P.useT = 0; P.busy = false; P.mp = P.maxMp; for (const k in P.cd) P.cd[k] = 0; P.target = window.__keep[0];
      let ok = false; try { ok = cast(P, sk, window.__keep[0]); } catch (e) { console.error('cast failed: ' + sk.name + ' ' + e.message); }
      return { name: sk.name, kind: sk.kind, el: sk.el, fx: sk.fx, row: sk.row, ok };
    }, id);
    let at = 0;
    for (const f of FR) {
      await page.evaluate((n) => window.__step(n), (f - at) * 2); at = f;
      await fresh();
      await page.screenshot({ path: `${out}/${cls}_${info.name.replace(/[^A-Za-z0-9]+/g, '-')}_${String(f).padStart(3, '0')}.png` });
    }
    console.log(cls, JSON.stringify(info));
  }
  await page.close();
}
await browser.close();
console.log(errors ? `${errors} page/console errors` : 'no errors');
