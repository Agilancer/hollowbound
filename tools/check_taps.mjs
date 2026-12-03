// Taps on the phone HUD (needs the server): AUTO tapped plainly, with a rolling finger and with a thumb held on the stick
// (iOS makes no click of that last one by itself: src/ui/tap.js), each must press exactly once; the top row must not move
// while notices come and go; "Got it" and the hint card's words; the menu sheet, a window from it and its close button.
//   PORT=8200 node tools/check_taps.mjs [OUT]
const { launch } = await import('./pw.mjs');
const OUT = process.argv[2];
const browser = await launch();
const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
const page = await ctx.newPage();
page.on('pageerror', e => console.log('PAGEERR', e.message));
page.on('console', m => { if (m.type() === 'error') console.log('CONSOLE', m.text()); });
await page.goto(`http://localhost:${process.env.PORT || 8200}/?cls=wizard&lvl=24&map=forest_2&offscreen&touch`);
await page.waitForFunction(() => window.HOLLOWBOUND && window.HOLLOWBOUND.G.mode === 'play' && !window.HOLLOWBOUND.G.loading, null, { timeout: 120000 });
await page.waitForTimeout(3000);
const cdp = await ctx.newCDPSession(page);
const T = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
const rect = (sel) => page.evaluate((s) => { const b = document.querySelector(s); if (!b) return null; const r = b.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, Math.round(r.top)]; }, sel);
const auto = () => page.evaluate(() => window.HOLLOWBOUND.G.auto);
await page.evaluate(() => { window._clicks = 0; document.querySelector('.tq-auto').addEventListener('click', () => window._clicks++); });
const tops = new Set();
// (a) plain taps, (b) drift, (c) while a finger holds the stick
const stick = await rect('#stick');
let res = { plain: 0, drift: 0, stick: 0 };
for (let i = 0; i < 24; i++) {
  const kind = ['plain', 'drift', 'stick'][i % 3];
  const [x, y, top] = await rect('.tq-auto'); tops.add(top);
  const a = await auto(); const c0 = await page.evaluate(() => window._clicks);
  if (kind === 'stick') await T('touchStart', [{ x: stick[0], y: stick[1], id: 1 }]);
  const held = kind === 'stick' ? [{ x: stick[0], y: stick[1], id: 1 }] : [];
  await T(kind === 'stick' ? 'touchStart' : 'touchStart', [...held, { x, y, id: 2 }]);
  if (kind === 'drift') await T('touchMove', [...held, { x: x + 9, y: y + 8, id: 2 }]);
  await page.waitForTimeout(60);
  await T('touchEnd', held.length ? held : []);
  if (kind === 'stick') await T('touchEnd', []);
  await page.waitForTimeout(350);
  const b = await auto(), c1 = await page.evaluate(() => window._clicks);
  if (a !== b && c1 - c0 === 1) res[kind]++; else console.log('MISS', kind, a, b, 'clicks', c1 - c0, await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return [e && (e.id || e.className), window.HOLLOWBOUND.G.loading, document.getElementById('fade').className]; }, [x, y]));
}
console.log('auto ok', JSON.stringify(res), 'of 8 each; top row y seen', [...tops]);
// tkh during notices
const tk = new Set(); for (let i = 0; i < 20; i++) { tk.add(await page.evaluate(() => document.documentElement.style.getPropertyValue('--tkh') + '/' + document.getElementById('ticker').classList.contains('on'))); await page.waitForTimeout(500); }
console.log('tkh', [...tk]);
// coach Got it, with a finger on the stick
let gone = 0;
for (let i = 0; i < 4; i++) {
  await page.evaluate(async (i) => { const { tip } = await import('/src/game/tips.js'); const G = window.HOLLOWBOUND.G; G.char.tips = {}; tip(['critter', 'level', 'party', 'dodge'][i]); }, i);
  await page.waitForTimeout(2200);
  const shown = await page.evaluate(() => !document.getElementById('coach').classList.contains('hide'));
  const r = await rect(i % 2 ? '#coach .coach-t' : '.coach-x');
  if (i >= 2) await T('touchStart', [{ x: stick[0], y: stick[1], id: 1 }]);
  const held = i >= 2 ? [{ x: stick[0], y: stick[1], id: 1 }] : [];
  await T('touchStart', [...held, { x: r[0], y: r[1], id: 3 }]); await page.waitForTimeout(80); await T('touchEnd', held); if (held.length) await T('touchEnd', []);
  await page.waitForTimeout(300);
  const after = await page.evaluate(() => !document.getElementById('coach').classList.contains('hide'));
  console.log('coach', i, 'shown', shown, 'after tap', after); if (shown && !after) gone++;
}
console.log('coach dismissed', gone, '/4');
// menu button opens the sheet once and stays open
const m = await rect('.tq-menu'); await page.touchscreen.tap(m[0], m[1]); await page.waitForTimeout(400);
const open = await page.evaluate(() => document.body.classList.contains('menu-open'));
const tile = await rect('#menu .mbtn:not(.gone)'); if (tile) { await T('touchStart', [{ x: stick[0], y: stick[1], id: 1 }]); await T('touchStart', [{ x: stick[0], y: stick[1], id: 1 }, { x: tile[0], y: tile[1], id: 4 }]); await T('touchEnd', [{ x: stick[0], y: stick[1], id: 1 }]); await T('touchEnd', []); }
await page.waitForTimeout(500);
const win = await page.evaluate(async () => (await import('/src/ui/dom.js')).U.anyOpen());
const x = await rect('.win .x'); if (x) await page.touchscreen.tap(x[0], x[1]); await page.waitForTimeout(400);
const shut = !(await page.evaluate(async () => (await import('/src/ui/dom.js')).U.anyOpen()));
console.log('menu sheet opens', open, '| a tile opens its window', win, '| the window closes', shut);
if (OUT) await page.screenshot({ path: OUT + '/taps.png' });
const bad = res.plain + res.drift + res.stick < 24 || tops.size > 1 || gone < 4 || !open || !win || !shut;
console.log(bad ? 'FAIL ' + JSON.stringify({ res, tops: [...tops], gone, open, win, shut }) : 'ok');
await browser.close();
process.exit(bad ? 1 : 0);
