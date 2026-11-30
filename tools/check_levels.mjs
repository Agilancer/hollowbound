// Past the last road: heroes of any level on auto-play, where they go, how fast they kill and level. Needs the dev server.
//   PORT=8240 node tools/check_levels.mjs [levels=70,150,300,495] [seconds=60] [class=paladin]
const { launch } = await import('./pw.mjs');
const [levels = '70,150,300,495', secs = 60, cls = 'paladin'] = process.argv.slice(2);
const browser = await launch(); let bad = 0;
for (const L of levels.split(',')) {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } }); page.on('pageerror', (e) => { bad++; console.log('FAIL', e.message); });
  await page.goto(`http://localhost:${process.env.PORT || 8200}/?cls=${cls}&lvl=${L}&map=hh_square&auto=1&speed=4&offscreen`);
  await page.waitForFunction(() => window.HOLLOWBOUND?.G.mode === 'play' && !window.HOLLOWBOUND.G.loading, null, { timeout: 120000 });
  await page.evaluate(async (L) => { const I = await import('/src/game/items.js'), { G } = window.HOLLOWBOUND, c = G.char; c.equip = I.kitFor(c.cls, +L, 0, +L); G.player.recompute(true); const { QUESTS } = await import('/src/data/quests.js'); for (const q of QUESTS) c.quests.done[q.id] = 1; c.quests.active = Array.isArray(c.quests.active) ? [] : {}; }, L);
  const read = () => page.evaluate(() => { const { G } = window.HOLLOWBOUND, c = G.char; return { map: G.map.def.id, lvl: c.lvl, xp: Math.round(c.xp), kills: c.kills || 0, deaths: c.deaths || 0, t: G.time, gems: Object.keys(c.gems || {}).length, hp: G.player.maxHp, dmg: Math.round(G.player.weaponDmg * G.player.stats.dmgMul) }; });
  await page.waitForFunction(() => window.HOLLOWBOUND.G.map.def.id === 'breach', null, { timeout: 90000 }).catch(() => {});
  const a = await read(); await page.waitForTimeout(+secs * 1000); const b = await read(), need = await page.evaluate(async () => (await import('/src/data/game.js')).xpToNext(window.HOLLOWBOUND.G.char.lvl));
  const min = (b.t - a.t) / 60; console.log(`Lv ${L}: ${a.map} -> ${b.map}, ${((b.kills - a.kills) / min).toFixed(1)} kills/min, ${b.deaths - a.deaths} deaths in ${min.toFixed(1)} min, level ${b.lvl} (${(b.xp / need * 100).toFixed(1)}%), life ${b.hp}, blow ${b.dmg}`);
  await page.close();
}
await browser.close(); process.exit(bad ? 1 : 0);
