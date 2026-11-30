// The Lancer's cloth banner (gfx/lancerbanner.js, after Velscour's tools/tests/lancer_banner.js): the art loads, the cloth
// hangs still when he stands, trails opposite his motion, lifts when he falls, stays finite through a blink, settles again,
// and a step + raster is cheap. Writes shots. Needs the dev server.
//   node tools/check_banner.mjs OUT [map=forest_2]
const { launch } = await import('./pw.mjs');
import fs from 'fs';
const [out = 'shots_banner', map = 'forest_2'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const browser = await launch(), page = await browser.newPage({ viewport: { width: 1280, height: 760 } });
let bad = 0; const fail = (m) => { console.log('FAIL ' + m); bad++; };
page.on('pageerror', (e) => fail('page error ' + e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) console.log('CONSOLE', m.text().slice(0, 200)); });
await page.goto(`http://localhost:${process.env.PORT || 8200}/?cls=lancer&lvl=20&map=${map}&offscreen`);
await page.waitForFunction((id) => window.HOLLOWBOUND?.G.mode === 'play' && !window.HOLLOWBOUND.G.loading && window.HOLLOWBOUND.G.map?.def.id === id, map, { timeout: 120000 });
await page.waitForTimeout(4000);
await page.waitForFunction(() => window.HOLLOWBOUND.G.player._banner?.cloth, null, { timeout: 15000 }).catch(() => fail('no cloth (banner art did not load?)'));
// the hero is held by the test: V = [vx, vh] world units a second, flown from wherever he stands; monsters sent away
await page.evaluate(() => { const { G } = window.HOLLOWBOUND, P = G.player; G.godMode = true; document.getElementById('ui').style.visibility = 'hidden';
  P.body.place(G.map.geo, G.map.geo.w * 0.4); window.home = [P.body.x, P.body.y]; window.V = [0, 0]; window.N = 0; window.keep = 0; P.h0 = P.body.y;
  const tick = () => { for (const a of G.actors) if (a.kind === 'mob') { a.hp = 0; a.dead = true; a.remove = true; a.alpha = 0; } P.sig = P.sig || { n: 0, gap: 0, busy: 0, poll: 0 }; P.sig.n = window.keep; P.sig.busy = 9; requestAnimationFrame(tick); }; tick(); });
const probe = () => page.evaluate(() => { const cl = window.HOLLOWBOUND.G.player._banner.cloth, P = cl.pos, top = 6, bot = (8 * 5 + 2) * 3; return { ok: [...P].every(Number.isFinite), da: P[bot] - P[top], dh: P[bot + 2] - P[top + 2], unf: cl.unf, th: cl.th }; });
const shot = async (name) => { const c = await page.evaluate(() => { const { G } = window.HOLLOWBOUND, r = document.querySelector('canvas').getBoundingClientRect(), z = r.width / G.cam.viewW; return [(G.player.x - G.cam.x) * z, (G.player.y - G.cam.y) * z, z]; });
  await page.screenshot({ path: `${out}/banner_${name}.png`, clip: { x: Math.max(0, Math.min(880, c[0] - 200)), y: Math.max(0, Math.min(360, c[1] - 330)), width: 400, height: 400 } }); };
for (const v of [0, 50, 100]) { await page.evaluate((v) => { window.keep = v; }, v); await page.waitForTimeout(2600); const p = await probe(); console.log('stand', v, JSON.stringify(p)); if (!p.ok || Math.abs(p.da) > 5 || p.dh > -4) fail(`Valor ${v}: should hang straight down`); await shot('idle_' + v); }
// the physics alone, deterministic: run left / right, fall, blink, settle
const t = await page.evaluate(async () => {
  const m = await import('/src/gfx/lancerbanner.js'), o = {}, rel = (cl) => ({ da: cl.pos[126] - cl.pos[6], dh: cl.pos[128] - cl.pos[8], ok: [...cl.pos].every(Number.isFinite) });
  const go = (st, p, va, vh, secs) => { for (let i = 0; i < secs * 60; i++) { p[0] += va / 60; p[2] += vh / 60; m.stepBanner(st, p, 1 / 60, 1, true); } return rel(st.cloth); };
  let st = { face: 1 }, p = [0, -4, 26]; go(st, p, 0, 0, 1); o.right = go(st, p, 130, 0, 1.2); o.left = go(st, p, -130, 0, 1.2); o.settle = go(st, p, 0, 0, 4); o.fall = go(st, p, 0, -520, 0.4); go(st, p, 0, 0, 2); p[0] += 900; o.blink = go(st, p, 0, 0, 0.05);
  const t0 = performance.now(); for (let i = 0; i < 300; i++) { p[0] += 2; m.stepBanner(st, p, 1 / 60, 1, true); } o.ms = (performance.now() - t0) / 300; return o; });
console.log(JSON.stringify(t));
if (t.right.da > -6) fail('running right: the cloth should trail left'); if (t.left.da < 6) fail('running left: it should trail right');
if (Math.abs(t.settle.da) > 5) fail('did not settle'); if (t.fall.dh < -38) fail('falling: it should lift'); if (!t.blink.ok || Math.hypot(t.blink.da, t.blink.dh) > 60) fail('a blink stretched the cloth'); if (t.ms > 1.5) fail('too slow');
for (const [name, key] of [['run_right', 'ArrowRight'], ['run_left', 'ArrowLeft']]) { await page.evaluate(() => { const { G } = window.HOLLOWBOUND; G.player.body.place(G.map.geo, window.home[0]); }); await page.waitForTimeout(500); await page.keyboard.down(key); await page.waitForTimeout(1100); await shot(name); const p = await probe(); console.log(name, JSON.stringify(p)); await page.keyboard.up(key); }
await page.keyboard.press('Space'); await page.waitForTimeout(420); await shot('jump');
console.log(bad ? bad + ' FAILED' : 'lancer banner OK'); await browser.close(); process.exit(bad ? 1 : 0);
