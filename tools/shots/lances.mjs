// The Dragoon's Sky Lances for review (needs the dev server; PORT=...; EXTRA='&no3d' for the painted fallback).
//   node tools/shots/lances.mjs OUT [wings,rain]    wings: a lance forged, 3, 5.6 and 8 behind his back, facing left; rain: HEAVEN'S RAIN in 20 frames
// The game is stepped in slow motion and held still for each shot (the ?offscreen readback runs behind the frames).
import { mkdirSync } from 'fs';
const { launch } = await import('../pw.mjs');
const out = process.argv[2] || 'shots', only = process.argv[3] || 'wings,rain'; mkdirSync(out, { recursive: true });
const browser = await launch(); const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
page.on('pageerror', (e) => console.log('PAGEERR', e.message)); page.on('console', (m) => { if (m.type() === 'error') console.log('CON', m.text().slice(0, 300)); });
await page.goto(`http://localhost:${process.env.PORT || 8200}/?cls=dragoon&lvl=30&map=forest_2&offscreen${process.env.EXTRA || ''}`);
await page.waitForFunction(() => window.HOLLOWBOUND && window.HOLLOWBOUND.G.mode === 'play' && !window.HOLLOWBOUND.G.loading && window.HOLLOWBOUND.G.map?.def.id === 'forest_2', null, { timeout: 120000 });
await page.waitForTimeout(5000);
const drain = async () => { await page.evaluate(() => { const rd = window.HOLLOWBOUND.G.rd, c = rd.ctx2d; if (!c._n) { const f = c.putImageData.bind(c); c._n = 1; c.putImageData = (...a) => { c._n++; return f(...a); }; } window._n0 = c._n; }); await page.waitForFunction(() => window.HOLLOWBOUND.G.rd.ctx2d._n >= window._n0 + 3, null, { timeout: 60000 }).catch(() => console.log('readback timeout')); };
const step = async (s, sp = 0.25) => { await page.evaluate((sp) => { window.HB_SPEED = sp; }, sp); await page.waitForTimeout(s / sp * 1000); await page.evaluate(() => { window.HB_SPEED = 0.0004; const { G, game } = window.HOLLOWBOUND, P = G.player; G.cam.x = P.x - G.cam.viewW / 2; G.cam.y = P.y - G.cam.viewH * 0.76; game.clampCam(); }); await drain(); };
const shot = async (n, w, h, dy = 0) => { const c = await page.evaluate(() => { const { G } = window.HOLLOWBOUND, k = innerWidth / G.cam.viewW; return [(G.player.x - G.cam.x) * k, (G.player.y - G.cam.y) * k, G.cam.x, G.cam.y, G.cam.viewW, G.cam.viewH, k]; }); const x = Math.min(1600 - w, Math.max(0, c[0] - w / 2)), y = Math.min(900 - h, Math.max(0, c[1] - h + dy)); await page.screenshot({ path: `${out}/${n}.png`, clip: { x, y, width: w, height: h } }); };
await page.evaluate(async () => { const { G } = window.HOLLOWBOUND; G.godMode = true; document.getElementById('ui').style.visibility = 'hidden'; const S = await import('/src/game/sigs.js'); window.SG = S; S.sigWake(G.player); G.player.body.place(G.map.geo, G.map.geo.w * 0.5); });
const clear = () => page.evaluate(() => { const { G } = window.HOLLOWBOUND, P = G.player; for (const a of G.actors) if (a.kind === 'mob') { a.body.place(G.map.geo, P.x + 2600); a.status.stun = 30; } P.sig.busy = 0; P.sig.n = 0; P.sig.poll = 1e9; });
if (only.includes('wings')) {
  for (const n of [3, 5.6, 8]) {
    await clear(); await page.evaluate((n) => { const { G } = window.HOLLOWBOUND, P = G.player; P.face = 1; for (let k = 0; k < Math.floor(n); k++) SG.sigCast(P, { kind: 'melee', m: {} }); P.sig.n = n; }, n);
    if (n === 3) { await step(0.1, 0.1); await shot('forge', 520, 380, 60); }
    await step(1); await shot('wings_' + n, 520, 380, 60);
  }
  await page.evaluate(() => { window.HOLLOWBOUND.G.player.face = -1; }); await step(0.6); await shot('wings_left', 520, 380, 60);
}
if (only.includes('rain')) {
  await clear(); await page.evaluate(() => { const { G } = window.HOLLOWBOUND, P = G.player; P.face = 1; for (let k = 0; k < 8; k++) SG.sigCast(P, { kind: 'melee', m: {} }); let i = 0; for (const a of G.actors) if (a.kind === 'mob' && !a.dead && i < 5) { a.body.place(G.map.geo, P.x + [-330, -190, 210, 340, 470][i++]); a.hp = a.maxHp = 1e9; a.status.stun = 30; a.status.freeze = 30; } });
  await step(0.5); await page.evaluate(() => { window.HOLLOWBOUND.G.player.sig.poll = 0; });
  for (let i = 0; i < 20; i += 1) { await step(i ? 0.11 : 0.12, 0.1); await shot('rain_' + String(i).padStart(2, '0'), 1300, 760, 110); }
}
console.log(await page.evaluate(() => JSON.stringify(window.HOLLOWBOUND.G.rd.mesh3d.stats)));
await browser.close();
