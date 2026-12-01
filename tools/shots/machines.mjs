// A contact sheet of Velscour's class models that are not beasts (needs the dev server: python3 -m http.server 8200):
// the Gunner's four turrets (idle, aimed left and up, firing) and his biplane, the Totem Master's great totem (rising,
// standing, wings folded), the Rogue's and the Ninja's steel, the boomerang and chakram, the Death Knight's Runeblades.
//   node tools/shots/machines.mjs out_dir [zoom=2] [w=2400] [h=1350]   -> out_dir/machines.png
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { launch } = await import('../pw.mjs');
const [out = 'machineshots', zoom = '2', W = '2400', H = '1350'] = process.argv.slice(2);
const fs = require('fs'); fs.mkdirSync(out, { recursive: true });
const browser = await launch();
const page = await browser.newPage({ viewport: { width: +W, height: +H }, deviceScaleFactor: 1 });
page.on('pageerror', e => console.log('PAGEERR', e.message));
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log('CONSOLE', m.text().slice(0, 400)); });
await page.goto(`http://localhost:${process.env.PORT || 8200}/?cls=gunner&lvl=30&map=grave_2&offscreen`);
await page.waitForFunction(() => window.HOLLOWBOUND && window.HOLLOWBOUND.G.mode === 'play' && !window.HOLLOWBOUND.G.loading && window.HOLLOWBOUND.G.map, null, { timeout: 120000 });
await page.waitForTimeout(3000);
await page.evaluate(async (zoom) => {
  const { G, game } = window.HOLLOWBOUND;
  const M = await import('/src/gfx/machines3d.js'), T = await import('/src/gfx/totem3d.js'), { heroSprite } = await import('/src/gfx/sprites.js'), F = await import('/src/gfx/fx3d.js');
  let RB = null; try { RB = await import('/src/gfx/runeblade3d.js'); } catch (e) { /* not there */ }
  document.getElementById('ui').style.visibility = 'hidden';
  for (const a of G.actors) if (a !== G.player) a.remove = true; G.actors = [G.player]; for (const s of G.map.spawns) s.respawn = Infinity;
  G.godMode = true; G.settings.outlines = false;
  { const cx = G.cam.x, cy = G.cam.y; G.player.body.x += 4000; G.player.alpha = 0; G.cam.x = cx; G.cam.y = cy; }
  const cam = G.cam, fit = () => { cam.zoom = zoom; cam.viewW = G.rd.w / zoom; cam.viewH = G.rd.h / zoom; }; fit(); game.resize = fit; game.camera = () => {}; game.clampCam = () => {};
  const S = window.__sheet = { ready: false, n: 0 };
  const label = (rd, text, x, y, col = '#e8e0d0') => { const e = G.text.tag(text, col); if (e) G.text.draw(rd, e, x, y); };
  const hero = (rd, x, y) => { const sp = heroSprite(G.player); if (sp && sp.r && sp.r.layer >= 0) rd.affine(sp.r, [1, 0, 0, 1, x, y], -sp.ax, -sp.ay, sp.w, sp.h); rd.rect(x - 60, y, 120, 1, [1, 1, 1, 0.25]); rd.rect(x + 50, y - 100, 2, 100, [1, 1, 1, 0.3]); };
  const fake = new Map(), turret = (key, i, x, y, tg, lunge) => {
    let a = fake.get(key + i); if (!a) fake.set(key + i, (a = { kind: 'summon', sk: { m: { sum: key } }, body: { x, y, face: 1 }, status: {}, alpha: 1, animT: 0, x, y, _t3: null }));
    a.target = tg ? { x: x + tg[0], cy: y + tg[1], dead: false } : null; a.lunge = lunge; a.animT = G.time; if (a._t3) a._t3.age = Math.max(a._t3.age, 2);
    return a;
  };
  G.effects.push({ over: true, upd: () => true, draw(rd) {
    const x0 = cam.x, y0 = cam.y, vw = cam.viewW, vh = cam.viewH, t = G.time; let ok = true;
    rd.rect(x0, y0, vw, vh * 0.36, [0.16, 0.17, 0.22, 1]); rd.rect(x0, y0 + vh * 0.36, vw, vh * 0.34, [0.34, 0.33, 0.36, 1]); rd.rect(x0, y0 + vh * 0.7, vw, vh * 0.3, [0.2, 0.26, 0.22, 1]);
    // row 1: the turrets, each idle (sweeping), aimed up to the left, firing to the right
    let gy = y0 + vh * 0.36 - 30; hero(rd, x0 + 70, gy);
    Object.keys(M.TURRETS).forEach((key, k) => {
      const bx = x0 + 190 + k * 250;
      [[null, 0], [[-300, -260], 0], [[300, -40], 1]].forEach(([tg, lunge], i) => { const x = bx + i * 80; if (!M.drawTurretActor(rd, turret(key, i, x, gy, tg, lunge), null)) ok = false; });
      label(rd, key, bx + 80, gy + 6);
    });
    // row 2: the biplane (level right, climbing left, banking), the great totem (rising, standing, another order)
    gy = y0 + vh * 0.7 - 30; hero(rd, x0 + 70, gy);
    if (!M.drawBiplane(rd, x0 + 260, gy - 90, { face: 1, t, k: 1.15 })) ok = false;
    if (!M.drawBiplane(rd, x0 + 500, gy - 90, { face: -1, pitch: 0.35, t, k: 1.15 })) ok = false;
    if (!M.drawBiplane(rd, x0 + 720, gy - 90, { face: 1, pitch: -0.3, roll: 0.5, t, k: 1.15 })) ok = false;
    label(rd, 'biplane', x0 + 500, gy + 6);
    if (!T.drawTotem3D(rd, x0 + 900, gy, ['eagle', 'serpent', 'wolf', 'bear'], { rise: 0.45, fold: 1, rune: 1 })) ok = false;
    if (!T.drawTotem3D(rd, x0 + 1030, gy, ['eagle', 'serpent', 'wolf', 'bear'], { rise: 1, fold: 0, rune: 0.6 })) ok = false;
    if (!T.drawTotem3D(rd, x0 + 1150, gy, ['bear', 'wolf'], { rise: 1, fold: 0.5, rune: 0.2, face: -1 })) ok = false;
    label(rd, 'great totem', x0 + 1030, gy + 6);
    // row 3: thrown steel at game size and larger; boomerang, chakram; the Runeblades
    gy = y0 + vh - 40; hero(rd, x0 + 70, gy);
    M.STEEL.forEach((kind, i) => {
      const x = x0 + 190 + i * 130;
      if (!M.drawSteel(rd, kind, x, gy - 110, { len: 56, ang: -0.3, roll: 0.5, spin: 0.6 })) ok = false;
      if (!M.drawSteel(rd, kind, x, gy - 40, { len: 110, ang: Math.PI - 0.5, roll: 2.2, spin: 1.9 })) ok = false;
      label(rd, kind, x, gy + 6);
    });
    ['boomerang', 'chakram'].forEach((m, i) => { const x = x0 + 860 + i * 110; for (let r = 0; r < 2; r++) F.drawMesh(rd, m, x, gy - 40 - r * 70, { scale: 30, rot: [0, 0, 0.6 + r * 1.3], tilt: r ? 0.3 : 0.95, tint: r ? [0.3, 0.8, 0.7] : null }); label(rd, m, x, gy + 6); });
    if (RB) RB.RUNEBLADE_SKINS.forEach((sk, i) => { const x = x0 + 1090 + i * 22; if (!RB.drawRuneblade3D(rd, x, gy - 70, { skin: sk.id, len: 110, ang: -Math.PI / 2, yaw: 0.5 + i * 0.5, palette: i })) ok = false; }), label(rd, 'runeblades', x0 + 1134, gy + 6);
    S.ready = ok; if (ok) S.n++;
  } });
}, +zoom);
await page.waitForFunction(() => window.__sheet.n > 30, null, { timeout: 60000 }).catch(() => console.log('not everything drew (see the sheet)'));
await page.evaluate(() => { const rd = window.HOLLOWBOUND.G.rd, c = rd.ctx2d; if (c && !c._n) { const f = c.putImageData.bind(c); c._n = 1; c.putImageData = (...a) => { c._n++; return f(...a); }; } window._n0 = c ? c._n : 0; });
await page.waitForFunction(() => { const c = window.HOLLOWBOUND.G.rd.ctx2d; return !c || c._n >= window._n0 + 3; }, null, { timeout: 90000 }).catch(() => console.log('readback timeout'));      // (?offscreen: the frame is read back onto a 2D canvas)
await page.screenshot({ path: `${out}/machines.png` });
console.log('wrote', `${out}/machines.png`);
await browser.close();
