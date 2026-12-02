// Screenshots of the interface for style review (needs the dev server: python3 -m http.server 8200; PORT=... for another port).
//   node tools/shots/ui.mjs OUT [names=all] [w=1600] [h=900]
// names: title, hud, inv, char, skills, quests, map, party, guild, bestiary, deeds, forge, menu, talk, shop, confirm, phone
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { launch } = await import('../pw.mjs');
const [out = 'shots', names = 'all', W = '1600', H = '900'] = process.argv.slice(2);
const fs = require('fs'); fs.mkdirSync(out, { recursive: true });
const WINS = ['inv', 'char', 'skills', 'quests', 'map', 'party', 'guild', 'bestiary', 'deeds', 'forge', 'menu'];
const want = names === 'all' ? ['title', 'hud', ...WINS, 'talk', 'shop', 'confirm', 'phone'] : names.split(',');
const base = `http://localhost:${process.env.PORT || 8200}/`;
const browser = await launch();
const open = async (vp, q, touch) => {
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1, hasTouch: !!touch, isMobile: !!touch });
  const page = await ctx.newPage();
  page.on('pageerror', e => console.log('PAGEERR', e.message));
  await page.goto(base + q);
  return page;
};
const play = async (page) => {
  await page.waitForFunction(() => window.HOLLOWBOUND && window.HOLLOWBOUND.G.mode === 'play' && !window.HOLLOWBOUND.G.loading, null, { timeout: 120000 });
  await page.waitForTimeout(4000);
  await page.evaluate(() => { window.HOLLOWBOUND.G.godMode = true; });
};
const shot = async (page, n) => { await page.waitForTimeout(700); await page.screenshot({ path: `${out}/${n}.png` }); console.log('shot', n); };

if (want.includes('title')) {
  const page = await open({ width: +W, height: +H }, '?offscreen');
  await page.waitForTimeout(6000); await shot(page, 'title');
  await page.close();
}
const desk = want.filter((n) => !['title', 'phone'].includes(n));
if (desk.length) {
  const page = await open({ width: +W, height: +H }, '?cls=paladin&lvl=24&map=hh_square&offscreen');
  await play(page);
  const U = () => page.evaluateHandle(async () => (await import('/src/ui/dom.js')).U);
  const u = await U();
  for (const n of desk) {
    await page.evaluate((u) => u.closeAll(), u);
    if (n === 'hud') { await page.evaluate(async () => { const { game } = window.HOLLOWBOUND; await game.travel('forest_2', null); game.toggleAuto(true); }); await page.waitForTimeout(6000); await shot(page, n);
      await page.evaluate(async () => { const { game } = window.HOLLOWBOUND; game.toggleAuto(false); await game.travel('hh_square', null); }); await page.waitForTimeout(1500); continue; }
    if (WINS.includes(n)) await page.evaluate(([u, n]) => u.openWin(n), [u, n]);
    else if (n === 'confirm') await page.evaluate((u) => u.confirm({ title: 'Leave the party?', text: 'The others will go on without you, and the spoils of this road with them.', danger: true }), u);
    else if (n === 'talk' || n === 'shop') {
      const ok = await page.evaluate(async (shop) => { const { G, game } = window.HOLLOWBOUND; const ns = G.map.npcs || []; const npc = ns.find((x) => x.npcId === (shop ? 'garrick' : 'tobin')) || ns.find((x) => x.npcId === 'greta') || ns[0];
        if (!npc) return false; G.player.body.place(G.map.geo, npc.x - 90); const { actions } = await import('/src/game/actions.js'); (actions || game).talk(npc); return npc.npcId; }, n === 'shop');
      if (n === 'shop') { await page.waitForTimeout(400); await page.evaluate(() => { const b = [...document.querySelectorAll('#dialog button')].find((x) => /Browse|Buy/i.test(x.textContent)); b && b.click(); }); }
      console.log(n, ok);
    }
    await shot(page, n);
  }
  await page.close();
}
if (want.includes('phone')) {
  const page = await open({ width: 844, height: 390 }, '?cls=wizard&lvl=24&map=forest_2&offscreen', true);
  await play(page); await shot(page, 'phone');
  await page.evaluate(async () => (await import('/src/ui/dom.js')).U.openWin('inv')); await shot(page, 'phone_inv');
  await page.close();
}
await browser.close();
