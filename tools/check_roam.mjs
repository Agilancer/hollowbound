// How much of a map a hero on auto-play uses: time off the ground, climbs, footholds stood on, quests held. Needs the dev server.
//   PORT=8200 node tools/check_roam.mjs [runs=wizard:12:forest_2,paladin:1:] [seconds=60] [quests=keep|done]
//   a run is class:level:map (no map = wherever the hero starts); `done` marks every quest done, so the hero only hunts
const { launch } = await import('./pw.mjs');
const [runs = 'wizard:12:forest_2,paladin:1:', secs = 60, quests = 'keep'] = process.argv.slice(2);
const browser = await launch(); let bad = 0;
for (const r of runs.split(',')) {
  const [cls, L, map] = r.split(':');
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } }); page.on('pageerror', (e) => { bad++; console.log('FAIL', e.message); });
  await page.goto(`http://localhost:${process.env.PORT || 8200}/?cls=${cls}&lvl=${L}${map ? '&map=' + map : ''}&auto=1&speed=4&offscreen`);
  await page.waitForFunction(() => window.HOLLOWBOUND?.G.mode === 'play' && !window.HOLLOWBOUND.G.loading, null, { timeout: 120000 });
  await page.evaluate(async ([L, quests]) => {
    const I = await import('/src/game/items.js'), { G } = window.HOLLOWBOUND, c = G.char; c.equip = I.kitFor(c.cls, +L, 0, +L); G.player.recompute(true);
    if (quests === 'done') { const { QUESTS } = await import('/src/data/quests.js'); for (const q of QUESTS) c.quests.done[q.id] = 1; c.quests.active = {}; }
    const S = window.ROAM = { n: 0, up: 0, rope: 0, grabs: 0, plats: new Set(), maps: new Set(), was: false, t0: G.time, k0: c.kills || 0, d0: c.deaths || 0, most: 0 };
    setInterval(() => { const P = G.player, b = P && P.body; if (!b || G.loading || P.dead || !G.map) return; S.n++; S.maps.add(G.map.def.id);
      if (b.rope) { S.rope++; S.up++; if (!S.was) S.grabs++; } else if (b.plat) { if (!b.plat.ground) S.up++; S.plats.add(G.map.def.id + ':' + G.map.geo.plats.indexOf(b.plat)); } else S.up++;
      S.was = !!b.rope; S.most = Math.max(S.most, Object.keys(c.quests.active).length); }, 50);
  }, [L, quests]);
  await page.waitForTimeout(+secs * 1000);
  const o = await page.evaluate(() => { const { G } = window.HOLLOWBOUND, c = G.char, S = window.ROAM; return { min: (G.time - S.t0) / 60, up: S.up / S.n, rope: S.rope / S.n, grabs: S.grabs, plats: S.plats.size, maps: [...S.maps], kills: (c.kills || 0) - S.k0, deaths: (c.deaths || 0) - S.d0, lvl: c.lvl, act: Object.keys(c.quests.active).length, most: S.most, done: Object.keys(c.quests.done).length }; });
  console.log(`${cls} ${L}: ${o.min.toFixed(1)} min, off the ground ${(o.up * 100).toFixed(0)}% (climbing ${(o.rope * 100).toFixed(0)}%), ${(o.grabs / o.min).toFixed(1)} climbs/min, ${o.plats} footholds on ${o.maps.length} maps, ${(o.kills / o.min).toFixed(1)} kills/min, ${o.deaths} deaths, level ${o.lvl}, quests held ${o.act} (most ${o.most}), done ${o.done}`);
  console.log('   ' + o.maps.join(' '));
  await page.close();
}
await browser.close(); process.exit(bad ? 1 : 0);
