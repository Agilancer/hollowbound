// Screenshots of maps for art review (needs the dev server: python3 -m http.server 8200; PORT=... for another port).
//   node tools/shots/shoot.mjs out_dir map1,map2,... [xs=0.1,0.5,0.9] [w=1600] [h=900]
// Each map: the hero is placed at each fraction of the map's width (on the ground), UI hidden, one shot.
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node-tools/node_modules/playwright'); }
const [out = 'shots', maps = 'sewers_1', xsArg = '0.1,0.5,0.9', W = '1600', H = '900', extra = ''] = process.argv.slice(2);
const fs = require('fs'); fs.mkdirSync(out, { recursive: true });
const browser = await pw.chromium.launch({ args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-angle=swiftshader', '--use-vulkan=swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: +W, height: +H }, deviceScaleFactor: 1 });
page.on('pageerror', e => console.log('PAGEERR', e.message));
page.on('console', m => { if (m.type() === 'error') console.log('CONSOLE', m.text().slice(0, 300)); });
const ids = maps.split(',');
await page.goto(`http://localhost:${process.env.PORT || 8200}/?cls=paladin&lvl=20&map=${ids[0]}&offscreen${extra}`);
await page.waitForFunction((id) => window.HOLLOWBOUND && window.HOLLOWBOUND.G.mode === 'play' && !window.HOLLOWBOUND.G.loading && window.HOLLOWBOUND.G.map?.def.id === id, ids[0], { timeout: 120000 });
await page.waitForTimeout(3500);        // (main.js and the UI both start the dev hero: let the second travel land first)
for (const id of ids) {
  await page.evaluate(async (id) => { const { G, game } = window.HOLLOWBOUND; if (G.map.def.id !== id) await game.travel(id, null); G.godMode = true; }, id);
  await page.waitForTimeout(1200);
  for (const fx of xsArg.split(',').map(Number)) {
    await page.evaluate(([fx, hide]) => { const { G, game } = window.HOLLOWBOUND; const P = G.player; P.hp = P.maxHp; G.godMode = true;
      P.body.place(G.map.geo, G.map.geo.w * fx); G.cam.x = P.x - G.cam.viewW / 2; G.cam.y = P.y - G.cam.viewH * 0.76; game.clampCam();
      document.getElementById('ui').style.visibility = hide ? 'hidden' : 'visible'; }, [fx, !extra.includes('ui')]);
    await page.waitForTimeout(1600);
    // (the ?offscreen readback lags behind under load: wait for two fresh frames to land on the canvas)
    // (software WebGPU runs seconds behind the frames submitted to it: drain the queue first)
    await page.evaluate(() => { const rd = window.HOLLOWBOUND.G.rd, c = rd.ctx2d; if (!c._n) { const f = c.putImageData.bind(c); c._n = 1; c.putImageData = (...a) => { c._n++; return f(...a); }; } window._n0 = c._n; });
    await page.waitForFunction(() => window.HOLLOWBOUND.G.rd.ctx2d._n >= window._n0 + 3, null, { timeout: 60000 }).catch(() => console.log('readback timeout'));
    if (process.env.DEBUG) console.log(await page.evaluate(() => { const { G } = window.HOLLOWBOUND; return [G.map.def.id, G.player.x | 0, G.cam.x | 0, G.frame].join(' '); }));
    await page.screenshot({ path: `${out}/${id}_${String(Math.round(fx * 100)).padStart(2, '0')}.png` });
  }
  console.log('shot', id);
}
await browser.close();
