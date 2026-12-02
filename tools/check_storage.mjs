// The storage chest and the bag you can enlarge (needs the dev server: python3 -m http.server 8200; PORT=... for another).
//   node tools/check_storage.mjs OUT
// Every town (and the Charterhouse) has a chest that stands clear of doors and people; the rules (stash, take, enlarge
// bag and chest for gold, their caps and prices); auto-play walks to the chest and stores its spares, buys bag room when
// the bag is tight. Shots: the chest shut, opening and open (with the storage window) in OUT.
import fs from 'fs';
const { launch } = await import('./pw.mjs');
const out = process.argv[2] || 'shots'; fs.mkdirSync(out, { recursive: true });
const browser = await launch(), page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
page.on('pageerror', e => { console.log('PAGEERR', e.message); bad++; });
let bad = 0; const ok = (c, msg) => { console.log((c ? 'ok   ' : 'FAIL ') + msg); if (!c) bad++; };
await page.goto(`http://localhost:${process.env.PORT || 8200}/?cls=paladin&lvl=30&map=hh_square&offscreen`);
await page.waitForFunction(() => window.HOLLOWBOUND && window.HOLLOWBOUND.G.mode === 'play' && !window.HOLLOWBOUND.G.loading, null, { timeout: 120000 });
await page.waitForTimeout(3500);
const fresh = async () => { await page.evaluate(() => { const c = window.HOLLOWBOUND.G.rd.ctx2d; if (!c._n) { const f = c.putImageData.bind(c); c._n = 1; c.putImageData = (...a) => { c._n++; return f(...a); }; } window._n0 = c._n; });
  await page.waitForFunction(() => window.HOLLOWBOUND.G.rd.ctx2d._n >= window._n0 + 3, null, { timeout: 60000 }).catch(() => console.log('readback timeout')); };

// ---- a chest in every town
const towns = await page.evaluate(async () => {
  const { G, game } = window.HOLLOWBOUND, { MAPS } = await import('/src/data/world.js'), res = [];
  for (const m of MAPS.filter(m => m.kind === 'town' || m.chest)) {
    await game.travel(m.id, null); const M = G.map, ch = M.chests[0];
    res.push({ id: m.id, ch: ch && { x: ch.x | 0, y: ch.y | 0 }, npc: ch ? Math.min(...M.npcs.map(n => Math.abs(n.x - ch.x)), 9999) | 0 : 0, door: ch ? Math.min(...M.portals.map(p => Math.abs(p.x - ch.x)), 9999) | 0 : 0 });
  }
  return res;
});
for (const t of towns) ok(t.ch && t.npc >= 90 && t.door >= 140, `${t.id}: chest at ${t.ch && t.ch.x} (nearest person ${t.npc}, door ${t.door})`);

// ---- rules
const r = await page.evaluate(async () => {
  const { G, game } = window.HOLLOWBOUND, { makeGear } = await import('/src/game/items.js'), c = G.char, o = {};
  await game.travel('hh_square', null); G.godMode = true;
  const ch = G.map.chests[0]; G.player.body.place(G.map.geo, ch.x - 40); G.cam.x = G.player.x - G.cam.viewW / 2; game.clampCam();
  c.bag.length = 0; c.stash = []; c.gold = 0; c.bagUp = 0; c.stashUp = 0; c.bagMax = 40;
  o.near = game.chestNear() === ch; o.cost0 = game.bagCost(); o.poor = game.buyBag(true);
  c.gold = 1e7; let n = 0, spent = 0; while (game.bagCost()) { spent += game.bagCost(); if (!game.buyBag(true)) break; n++; } o.bagBuys = n; o.bagMax = c.bagMax; o.bagSpent = spent;
  n = 0; while (game.stashCost()) { if (!game.buyStash(true)) break; n++; } o.chestBuys = n; o.stashMax = game.stashMax();
  c.bagUp = 0; c.stashUp = 0; c.bagMax = 40;
  const junk = () => makeGear({ slot: 'body', cls: c.cls, ilvl: 1, rarity: 0 }), prize = () => { const it = makeGear({ slot: 'body', cls: 'wizard', ilvl: 5, rarity: 4 }); return it; };
  for (let i = 0; i < 5; i++) c.bag.push(prize()); for (let i = 0; i < 3; i++) c.bag.push(junk());
  o.spare = game.spare().length; const id = c.bag[0].id; game.stash(id); o.stashed = c.stash.length === 1 && c.bag.length === 7; game.unstash(id); o.taken = c.stash.length === 0 && c.bag.length === 8;
  for (let i = 0; i < 70; i++) c.stash.push(prize()); c.stash.length = 60; game.stash(c.bag[0].id); o.fullHeld = c.stash.length === 60; c.stash = [];
  o.stored = game.stashSpare(true); o.left = c.bag.length;
  return o;
});
ok(r.near, 'the chest is within reach where the hero stands'); ok(r.cost0 === 400 && !r.poor, 'a bag row costs 400 at first; no gold, no row');
ok(r.bagBuys === 10 && r.bagMax === 120, `bag: ${r.bagBuys} purchases to ${r.bagMax} slots (${r.bagSpent} gold in all)`); ok(r.chestBuys === 12 && r.stashMax === 300, `chest: ${r.chestBuys} purchases to ${r.stashMax} slots`);
ok(r.spare === 5 && r.stashed && r.taken, 'spares are told from junk; stash and take move one piece'); ok(r.fullHeld, 'a full chest takes no more'); ok(r.stored === 5 && r.left === 3, 'Store spares puts every spare in and leaves the junk');

// ---- shots: shut, open with its window
await page.evaluate(() => { document.getElementById('ui').style.visibility = 'hidden'; const { G } = window.HOLLOWBOUND; G.cam.y = G.player.y - G.cam.viewH * 0.76; });
await page.waitForTimeout(800); await fresh(); await page.screenshot({ path: `${out}/chest_shut.png` });
await page.evaluate(() => { const { G, game } = window.HOLLOWBOUND; G.char.stash = []; game.interact(); });
await page.waitForTimeout(450); await fresh(); await page.screenshot({ path: `${out}/chest_opening.png` });
await page.waitForTimeout(1200); await fresh(); await page.screenshot({ path: `${out}/chest_open.png` });
await page.evaluate(() => { document.getElementById('ui').style.visibility = 'visible'; window.HOLLOWBOUND.G.game.toggleAuto(false); });
await page.waitForTimeout(400); await page.screenshot({ path: `${out}/chest_window.png` });
ok(await page.evaluate(() => !document.getElementById('dialog').classList.contains('hide') && window.HOLLOWBOUND.G.map.chests[0].k > 0.9), 'F at the chest opens the lid and the storage window');
await page.keyboard.press('Escape'); await page.waitForTimeout(1200);
ok(await page.evaluate(() => window.HOLLOWBOUND.G.map.chests[0].k < 0.1), 'closing the window shuts the lid');

// ---- auto-play: a tight bag buys room; in town the spares go into the chest
const a = await page.evaluate(async () => {
  const { G, game } = window.HOLLOWBOUND, { makeGear } = await import('/src/game/items.js'), c = G.char;
  c.bag.length = 0; c.stash = []; c.bagUp = 0; c.stashUp = 0; c.bagMax = 40; c.gold = 50000; c.potions.hp = 20; c.potions.mp = 20;
  for (let i = 0; i < 37; i++) c.bag.push(makeGear({ slot: 'body', cls: 'wizard', ilvl: 5, rarity: 4 }));
  G.player.body.place(G.map.geo, G.map.chests[0].x + 900); window.HB_SPEED = 4; game.toggleAuto(true);
  const t0 = performance.now(); while (performance.now() - t0 < 60000 && c.bag.length > 0) await new Promise(r => setTimeout(r, 250));
  return { bag: c.bag.length, stash: c.stash.length, bagMax: c.bagMax, bagUp: c.bagUp, stashUp: c.stashUp || 0, gold: c.gold };
});
ok(a.bagUp >= 1 && a.bagMax > 40, `auto-play bought bag room: ${a.bagMax} slots`); ok(a.stash === 37 && a.bag === 0, `auto-play stored its spares: ${a.stash} in the chest, ${a.bag} left in the bag`);
await browser.close(); console.log(bad ? `${bad} FAILED` : 'storage OK'); process.exit(bad ? 1 : 0);
