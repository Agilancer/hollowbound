// The Hulking Castle Knights lined up beside the hero, a sheet at a time: sizes, feet on the floor, every cell loads.
// Needs the dev server (python3 -m http.server 8200; PORT=... for another port) and Chromium with WebGPU (tools/pw.mjs).
//   node tools/check_knights.mjs OUT_DIR [filter]      filter: part of a sheet name (lower_ward, bosses_forge_castle ...)
// Writes OUT_DIR/<sheet>[_a|_b].png (knights ten to a shot, bosses five) with each one's name and height in world units
// under it, and checks: the atlas cell is uploaded, a knight stands as tall as its art (1 px = 1 unit, 122-144), a boss
// 0.87 of its art (219-251), both taller than the hero, feet on the foothold. Exit code 1 if any check fails.
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { launch } = await import('./pw.mjs');
const [out = 'shots_knights', filter = ''] = process.argv.slice(2);
const fs = require('fs'); fs.mkdirSync(out, { recursive: true });
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 2400, height: 900 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', e => { errors.push(e.message); console.log('PAGEERR', e.message); });
page.on('console', m => { if (m.type() === 'error') { errors.push(m.text()); console.log('CONSOLE', m.text().slice(0, 300)); } });
await page.goto(`http://localhost:${process.env.PORT || 8200}/?cls=paladin&lvl=30&map=pit&offscreen`);
await page.waitForFunction(() => window.HOLLOWBOUND && window.HOLLOWBOUND.G.mode === 'play' && !window.HOLLOWBOUND.G.loading && window.HOLLOWBOUND.G.map?.def.id === 'pit', null, { timeout: 120000 });
await page.waitForTimeout(3500);
const sheets = await page.evaluate(async () => {
  const { BEST } = await import('/src/game/bestiary.js'); const by = {};
  for (const d of BEST.groups.hulking_knights || []) (by[d.sheet] = by[d.sheet] || []).push(d.id);
  return by;
});
let fails = 0, total = 0;
for (const [sheet, ids] of Object.entries(sheets)) {
  if (filter && !sheet.includes(filter)) continue;
  const boss = sheet.startsWith('bosses'), per = boss ? 5 : 10;
  for (let part = 0; part * per < ids.length; part++) {
    const res = await page.evaluate(async ([ids, boss]) => {
      const { G, game } = window.HOLLOWBOUND; const { mobDef } = await import('/src/game/bestiary.js'); const { Mob } = await import('/src/game/actor.js'); const { mobSprite } = await import('/src/gfx/sprites.js');
      window.HB_SPEED = 1; G.godMode = true; const P = G.player, geo = G.map.geo, g = geo.plats.filter(p => p.ground).sort((a, b) => (b.x2 - b.x1) - (a.x2 - a.x1))[0];
      G.actors = G.actors.filter(a => a === P); G.effects.length = 0; G.map.spawns.length = 0;
      const gap = boss ? 350 : 172, x0 = g.x1 + 200; P.body.place(geo, x0, g.y - 10); P.body.face = 1; P.hp = P.maxHp;
      const made = [];
      ids.forEach((id, i) => { const def = mobDef(id), m = new Mob(def, x0 + gap * (i + (boss ? 0.8 : 1)), g.y, { lvl: 30, boss: !!def.boss }); m.sprite = mobSprite(def, 'map'); m.body.plat = g; m.body.y = g.y; m.body.face = -1; m.stagger = 1e9; m.inv = 1e9; m.lineup = true; G.actors.push(m); made.push(m); });
      window._lineup = made;
      G.cam.x = x0 - 110; G.cam.y = g.y - G.cam.viewH * 0.78; game.clampCam();
      return { heroH: P.h, floor: g.y };
    }, [ids.slice(part * per, part * per + per), boss]);
    await page.waitForTimeout(1500);
    // freeze, label, wait for fresh frames, shoot
    const rows = await page.evaluate(() => {
      const { G, game } = window.HOLLOWBOUND; window.HB_SPEED = 1e-6; const P = G.player;
      document.getElementById('ui').style.visibility = 'hidden';
      let L = document.getElementById('lineup'); if (L) L.remove(); L = document.createElement('div'); L.id = 'lineup'; L.style.cssText = 'position:fixed;inset:0;pointer-events:none;font:12px/1.25 monospace;color:#fff;text-shadow:0 0 3px #000,0 0 3px #000;z-index:99999'; document.body.append(L);
      const tag = (x, y, t, col) => { const [sx, sy] = game.toScreen(x, y); const d = document.createElement('div'); d.style.cssText = `position:absolute;left:${sx - 90}px;top:${sy + 8}px;width:180px;text-align:center;color:${col || '#fff'}`; d.textContent = t; L.append(d); };
      tag(P.x, P.y, `hero ${Math.round(P.h)}`, '#9cf');
      const line = (y, col) => { const [, sy] = game.toScreen(0, y); const d = document.createElement('div'); d.style.cssText = `position:absolute;left:0;right:0;top:${sy}px;height:1px;background:${col}`; L.append(d); };
      line(P.y, 'rgba(255,255,255,.35)'); line(P.y - P.h, 'rgba(120,200,255,.5)');
      return window._lineup.map(m => { tag(m.x, m.y, `${m.def.name} ${Math.round(m.h)}`); const r = m.sprite && m.sprite.r;
        return { id: m.def.id, name: m.def.name, h: m.h, w: m.w, art: m.def.h, boss: m.boss, loaded: !!(r && r.layer >= 0), onFloor: Math.abs(m.y - m.body.plat.y) < 0.5, arch: m.def.arch, kit: m.def.kit, hp: m.maxHp, dmg: Math.round(m.dmg) }; });
    });
    await page.evaluate(() => { const c = window.HOLLOWBOUND.G.rd.ctx2d; if (!c) return; if (!c._n) { const f = c.putImageData.bind(c); c._n = 1; c.putImageData = (...a) => { c._n++; return f(...a); }; } window._n0 = c._n; });
    await page.waitForFunction(() => { const c = window.HOLLOWBOUND.G.rd.ctx2d; return !c || c._n >= window._n0 + 3; }, null, { timeout: 60000 }).catch(() => console.log('readback timeout'));
    await page.waitForTimeout(300);
    const name = `${sheet}${boss ? '_' + 'ab'[part] : ''}`; await page.screenshot({ path: `${out}/${name}.png` });
    for (const r of rows) {
      total++; const want = r.boss ? r.art * 0.87 : r.art, bad = [];
      if (!r.loaded) bad.push('cell not uploaded'); if (!r.onFloor) bad.push('not on the floor');
      if (Math.abs(r.h - want) > 2) bad.push(`height ${r.h.toFixed(1)} (want ${want.toFixed(1)})`);
      if (r.h <= res.heroH * (r.boss ? 1.9 : 1.1)) bad.push(`not ${r.boss ? 'towering over' : 'bigger than'} the hero (${res.heroH})`);
      if (!r.kit || !(r.boss ? r.kit.mech : r.kit.moves)) bad.push('no kit');
      if (bad.length) { fails++; console.log('FAIL', r.id, bad.join('; ')); }
      console.log(`  ${r.boss ? 'BOSS  ' : 'knight'} ${r.name.padEnd(38)} h ${String(Math.round(r.h)).padStart(3)}  w ${String(Math.round(r.w)).padStart(3)}  ${r.arch.padEnd(11)} ${r.boss ? r.kit.mech.join('+') : r.kit.moves.join('+') + (r.kit.reach ? ' reach+' + r.kit.reach : '')}  (${r.kit.weapon})`);
    }
    console.log('shot', name);
  }
}
console.log(`${total} knights checked, ${fails} failed` + (errors.length ? `, ${errors.length} page errors` : ', no page errors'));
await browser.close();
process.exit(fails || errors.length ? 1 : 0);
