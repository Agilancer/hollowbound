// Skill-effect showcase for VFX review (needs the dev server).
//   PORT=8200 node tools/shots/fxshow.mjs out_dir [classes=wizard,paladin] [map=grave_2] [lvl=24]
// Per class: foes are set out in front of the hero, then each skill on the bar is cast and a frame
// is captured mid-effect (out_dir/<cls>_<n>.png). The hero cannot die meanwhile.
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node-tools/node_modules/playwright'); }
const [out = 'fxshots', classes = 'wizard', map = 'grave_2', lvl = '24'] = process.argv.slice(2);
const fs = require('fs'); fs.mkdirSync(out, { recursive: true });
const browser = await pw.chromium.launch({ args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-angle=swiftshader', '--use-vulkan=swiftshader', '--ignore-gpu-blocklist'] });
for (const cls of classes.split(',')) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  page.on('pageerror', e => console.log('PAGEERR', cls, e.message));
  page.on('console', m => { if (m.type() === 'error') console.log('CONSOLE', cls, m.text().slice(0, 300)); });
  await page.goto(`http://localhost:${process.env.PORT || 8200}/?cls=${cls}&lvl=${lvl}&map=${map}&offscreen`);
  await page.waitForFunction(() => window.HOLLOWBOUND && window.HOLLOWBOUND.G.mode === 'play' && !window.HOLLOWBOUND.G.loading && window.HOLLOWBOUND.G.map && window.HOLLOWBOUND.G.char.bar.length > 2, null, { timeout: 120000 });
  await page.waitForTimeout(1500);
  const bar = await page.evaluate(async () => {
    const { G, game } = window.HOLLOWBOUND; const P = G.player, M = G.map, geo = M.geo;
    const { spawnAt } = await import('/src/world/map.js');
    // clear the stage: a long ground, nobody else
    const g0 = geo.plats.filter(p => p.ground).sort((a, b) => (b.x2 - b.x1) - (a.x2 - a.x1))[0];
    for (const a of G.actors) if (a !== P && a.kind !== 'npc') { a.dead = true; a.remove = true; }
    G.actors = G.actors.filter(a => !a.remove); for (const s of M.spawns) s.respawn = Infinity;
    P.body.place(geo, g0.x1 + 260); P.body.face = 1;
    const ids = (M.def.mobs || []).map(m => m[0]); const keep = [];
    for (let i = 0; i < 5; i++) { const m = spawnAt(M, { mob: ids[i % ids.length], x: P.x + 150 + i * 105, y: g0.y, plat: g0, respawn: 1e9 }); if (m) { m.maxHp = m.hp = 1e7; keep.push(m); } }
    window.__keep = keep; window.__hold = setInterval(() => { P.hp = P.maxHp; P.mp = P.maxMp; for (const k in P.cd) P.cd[k] = 0; for (const m of keep) { m.hp = m.maxHp; m.stagger = 1; m.windup = 0; m.body.face = -1; } }, 50);
    G.cam.x = P.x - 200; game.clampCam();
    document.getElementById('ui').style.visibility = 'hidden';
    return [G.char.basic, ...G.char.bar];
  });
  let n = 0;
  for (const id of bar) {
    const delays = await page.evaluate(async (id) => {
      const { G } = window.HOLLOWBOUND; const P = G.player; const { cast } = await import('/src/game/skillrun.js'); const { SKILLS } = await import('/src/data/game.js');
      const sk = SKILLS[id]; if (!sk) return null; P.useT = 0; P.body.face = 1; P.target = window.__keep[0];
      const ok = cast(P, sk, window.__keep[0]); return { kind: sk.kind, name: sk.name, el: sk.el, ok, keep: window.__keep.length, x: P.x, kx: window.__keep[0] && window.__keep[0].x };
    }, id);
    if (!delays) continue;
    // freeze the world mid-effect (the headless canvas is read back late), capture, then let it run on
    await page.waitForTimeout(delays.kind === 'aoe' || delays.kind === 'rain' || delays.kind === 'strike' ? 650 : delays.kind === 'proj' ? 240 : 160);
    await page.evaluate(() => { const G = window.HOLLOWBOUND.G; G.paused = true; window.__want = (G.rd.readSeq || 0) + 2; });
    await page.waitForFunction(() => (window.HOLLOWBOUND.G.rd.shownSeq || 0) >= window.__want, null, { timeout: 20000 }).catch(() => {});
    await page.screenshot({ path: `${out}/${cls}_${String(n).padStart(2, '0')}_${delays.kind}.png` });
    await page.evaluate(() => { window.HOLLOWBOUND.G.paused = false; });
    console.log(cls, n, JSON.stringify(delays));
    n++;
    await page.waitForTimeout(900);
  }
  await page.close();
}
await browser.close();
