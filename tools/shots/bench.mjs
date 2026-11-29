// Frame-cost benchmark with auto-play fighting (needs the dev server).
//   PORT=8200 node tools/shots/bench.mjs [cls=wizard] [map=grave_2] [secs=10] [shot.png]
//   SPELLFX=0 measures with the spell effects off (Settings > Spell effects); PARTY=barrow enters that dungeon first.
// Prints JS ms per second spent in game.update / game.render, rendered frames, sprites per frame and particles.
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { launch } = await import('../pw.mjs');
const [cls = 'wizard', map = 'grave_2', secs = '10', shot = ''] = process.argv.slice(2);
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
page.on('pageerror', e => console.log('PAGEERR', e.message));
page.on('console', m => { if (m.type() === 'error') console.log('CONSOLE', m.text().slice(0, 300)); });
await page.goto(`http://localhost:${process.env.PORT || 8200}/?cls=${cls}&lvl=20&map=${map}&auto=1&offscreen`);
await page.waitForFunction(() => window.HOLLOWBOUND && window.HOLLOWBOUND.G.mode === 'play' && !window.HOLLOWBOUND.G.loading && window.HOLLOWBOUND.G.map, null, { timeout: 120000 });
if (process.env.SPELLFX === '0') await page.evaluate(() => { window.HOLLOWBOUND.G.settings.spellFx = false; });      // SPELLFX=0: the plain looks (before / after)
if (process.env.PARTY) await page.evaluate(async (n) => { const { G, game } = window.HOLLOWBOUND; if (game.enterDungeon) { try { await game.enterDungeon(n); } catch (e) { console.error('enterDungeon ' + e.message); } } }, process.env.PARTY);      // PARTY=<dungeon id>: a full party fighting (the busy case)
await page.waitForTimeout(4000);
const r = await page.evaluate(async (secs) => {
  const { G, game } = window.HOLLOWBOUND; const st = { u: 0, r: 0, nr: 0, nu: 0, spr: 0, parts: 0, fl: 0 };
  const U = game.update.bind(game), R = game.render.bind(game);
  game.update = (dt) => { const t = performance.now(); U(dt); st.u += performance.now() - t; st.nu++; };
  game.render = () => { const t = performance.now(); R(); st.r += performance.now() - t; st.nr++; st.spr += G.rd.stats.sprites; st.parts += G.parts.live ?? G.parts.p.filter(p => p.life > 0).length; st.fl += G.floaters.length; };
  await new Promise(res => setTimeout(res, secs * 1000));
  game.update = U; game.render = R;
  return { fxLive: G.effects.length, updMsPerSec: st.u / secs, renMsPerSec: st.r / secs, frames: st.nr, updates: st.nu, spritesPerFrame: st.spr / Math.max(1, st.nr), partsPerFrame: st.parts / Math.max(1, st.nr), floatersPerFrame: st.fl / Math.max(1, st.nr) };
}, +secs);
console.log(JSON.stringify({ cls, map, ...Object.fromEntries(Object.entries(r).map(([k, v]) => [k, +v.toFixed(2)])) }));
if (shot) { await page.evaluate(() => document.getElementById('ui').style.visibility = 'hidden'); await page.waitForTimeout(300); await page.screenshot({ path: shot }); }
await browser.close();
