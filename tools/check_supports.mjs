// Nothing hangs in the air, and a map has one kind of climb. Every map is built in the game (needs the dev server) and its
// scene asked: each ledge must be held by its own piers, posts, chains, a wall brace, or be a span between two banks
// (scene.js supports), and the climbables must be all ladders, all ropes or all nets (layout.js th.climb).
//   node tools/check_supports.mjs [mapId,...]
const { launch } = await import('./pw.mjs');
const { MAPS } = await import('../src/data/world.js');
const ids = process.argv[2] ? process.argv[2].split(',') : MAPS.map(m => m.id); let bad = 0, n = 0;
for (let i = 0; i < ids.length; i += 30) {
  const browser = await launch(), page = await browser.newPage({ viewport: { width: 640, height: 360 } }); page.on('pageerror', e => { bad++; console.log('PAGEERR', e.message); });
  await page.goto(`http://localhost:${process.env.PORT || 8200}/?cls=paladin&lvl=20&map=hh_square&offscreen`);
  await page.waitForFunction(() => window.HOLLOWBOUND && window.HOLLOWBOUND.G.mode === 'play' && !window.HOLLOWBOUND.G.loading, null, { timeout: 120000 }); await page.waitForTimeout(3000);
  for (const id of ids.slice(i, i + 30)) {
    const r = await page.evaluate(async (id) => { const { G, game } = window.HOLLOWBOUND; G.godMode = true; await game.travel(id, null); const M = G.map, S = M.scene, geo = M.geo;
      const kinds = new Set(geo.ropes.map(rp => { const L = S.ladders.get(rp); return !L ? 'rope' : geo.climb; }));
      return { id: M.def.id, unheld: S.sup ? S.sup.unheld || 0 : 0, ledges: geo.plats.filter(p => !p.ground && !p.art && !p.block && !p.roof).length, cols: S.sup ? S.sup.cols.length : 0, chains: S.chains.length, climb: geo.climb, kinds: [...kinds] }; }, id).catch(e => ({ id, err: String(e).slice(0, 120) }));
    n++; if (r.err || r.id !== id || r.unheld || r.kinds.length > 1) { bad++; console.log('FAIL', JSON.stringify(r)); } else if (process.env.V) console.log(JSON.stringify(r));
  }
  await browser.close();
}
console.log(bad ? `${bad} fault(s) in ${n} maps` : `every ledge of ${n} maps is held; one kind of climb a map`);
