// A/B of the light pass on one frozen frame (needs the dev server).
//   PORT=8200 node tools/shots/fxab.mjs out_dir [cls=wizard] [map=grave_2] [skillIndex=0] [delayMs=250]
// Casts one bar skill at foes set out in front of the hero, freezes the world, captures with lights on and off.
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node-tools/node_modules/playwright'); }
const [out = 'fxab', cls = 'wizard', map = 'grave_2', idx = '0', delay = '250'] = process.argv.slice(2);
const fs = require('fs'); fs.mkdirSync(out, { recursive: true });
const browser = await pw.chromium.launch({ args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-angle=swiftshader', '--use-vulkan=swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
page.on('pageerror', e => console.log('PAGEERR', e.message));
await page.goto(`http://localhost:${process.env.PORT || 8200}/?cls=${cls}&lvl=24&map=${map}&offscreen`);
await page.waitForFunction(() => window.HOLLOWBOUND && window.HOLLOWBOUND.G.mode === 'play' && !window.HOLLOWBOUND.G.loading && window.HOLLOWBOUND.G.map && window.HOLLOWBOUND.G.char.bar.length > 2, null, { timeout: 120000 });
await page.waitForTimeout(1500);
const fresh = async () => { await page.evaluate(() => { window.__want = (window.HOLLOWBOUND.G.rd.readSeq || 0) + 2; }); await page.waitForFunction(() => (window.HOLLOWBOUND.G.rd.shownSeq || 0) >= window.__want, null, { timeout: 20000 }).catch(() => {}); };
const name = await page.evaluate(async (idx) => {
  const { G, game } = window.HOLLOWBOUND; const P = G.player, M = G.map, geo = M.geo;
  const { spawnAt } = await import('/src/world/map.js'); const { cast } = await import('/src/game/skillrun.js'); const { SKILLS } = await import('/src/data/game.js');
  const g0 = geo.plats.filter(p => p.ground).sort((a, b) => (b.x2 - b.x1) - (a.x2 - a.x1))[0];
  for (const a of G.actors) if (a !== P && a.kind !== 'npc') { a.dead = true; a.remove = true; }
  G.actors = G.actors.filter(a => !a.remove); for (const s of M.spawns) s.respawn = Infinity;
  P.body.place(geo, g0.x1 + 420); P.body.face = 1;
  const ids = (M.def.mobs || []).map(m => m[0]), keep = [];
  for (let i = 0; i < 4; i++) { const m = spawnAt(M, { mob: ids[i % ids.length], x: P.x + 150 + i * 105, y: g0.y, plat: g0, respawn: 1e9 }); if (m) { m.maxHp = m.hp = 1e7; keep.push(m); } }
  setInterval(() => { P.hp = P.maxHp; P.mp = P.maxMp; for (const k in P.cd) P.cd[k] = 0; for (const m of keep) { m.hp = m.maxHp; m.stagger = 1; m.body.face = -1; } }, 50);
  document.getElementById('ui').style.visibility = 'hidden';
  await new Promise(r => setTimeout(r, 1200));
  const id = [G.char.basic, ...G.char.bar][idx], sk = SKILLS[id]; P.useT = 0; cast(P, sk, keep[0]); return sk.name;
}, +idx);
await page.waitForTimeout(+delay);
await page.evaluate(() => { window.HOLLOWBOUND.G.paused = true; });
await fresh(); await page.screenshot({ path: `${out}/${cls}_${idx}_lights_on.png` });
await page.evaluate(() => { window.HOLLOWBOUND.G.settings.lights = false; });
await fresh(); await page.screenshot({ path: `${out}/${cls}_${idx}_lights_off.png` });
console.log(cls, idx, name);
await browser.close();
