// Contact sheets of the 3D beasts and spell meshes for art review (needs the dev server: python3 -m http.server 8200).
//   node tools/shots/beasts.mjs out_dir [looks=all] [zoom=2] [w=2400] [h=1350] [extra='&b3aa=1']
//   HB_OPTS='{"poster":8}' adds drawBeast options to every beast on the sheets (to compare a variant).
// looks: names from LOOKS in src/gfx/beasts3d.js (whelp,wyvern,frostwyrm,elderwyrm,phoenix,raven,grub_white,...,poppet,
// lantern,imp), `wings`, `meshes`, or `all`. Per look: out_dir/<look>[_n].png, every clip of its model in both facings
// (top: right, bottom: left) at game size beside a hero; out_dir/lineup.png: every look idling beside a hero;
// out_dir/meshes.png: the procedural spell meshes turned through a few angles, plain and glowing.
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { launch } = await import('../pw.mjs');
const [out = 'beastshots', looks = 'all', zoom = '2', W = '2400', H = '1350', extra = ''] = process.argv.slice(2);
const fs = require('fs'); fs.mkdirSync(out, { recursive: true });
const browser = await launch();
const page = await browser.newPage({ viewport: { width: +W, height: +H }, deviceScaleFactor: 1 });
page.on('pageerror', e => console.log('PAGEERR', e.message));
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log('CONSOLE', m.text().slice(0, 400)); });
await page.goto(`http://localhost:${process.env.PORT || 8200}/?cls=dragon_knight&lvl=30&map=grave_2&offscreen${extra}`);
await page.waitForFunction(() => window.HOLLOWBOUND && window.HOLLOWBOUND.G.mode === 'play' && !window.HOLLOWBOUND.G.loading && window.HOLLOWBOUND.G.map, null, { timeout: 120000 });
await page.waitForTimeout(3000);

const names = await page.evaluate(async ([zoom, X]) => {
  const { G, game } = window.HOLLOWBOUND;
  const B = await import('/src/gfx/beasts3d.js'), { heroSprite } = await import('/src/gfx/sprites.js'), { MESHES } = await import('/src/gfx/meshes3d.js');
  document.getElementById('ui').style.visibility = 'hidden';
  for (const a of G.actors) if (a !== G.player) a.remove = true; G.actors = [G.player]; for (const s of G.map.spawns) s.respawn = Infinity;
  G.godMode = true; G.settings.outlines = false;
  { const cx = G.cam.x, cy = G.cam.y; G.player.body.x += 4000; G.player.alpha = 0; G.cam.x = cx; G.cam.y = cy; }      // the hero steps out of the picture (the sheet draws its own)
  // the sheet is an effect drawn over everything, in a camera of its own: `zoom` screen px per world unit
  const cam = G.cam, fit = () => { cam.zoom = zoom; cam.viewW = G.rd.w / zoom; cam.viewH = G.rd.h / zoom; }; fit(); game.resize = fit; game.camera = () => {}; game.clampCam = () => {};
  const S = window.__sheet = { look: null, page: 0, per: 0, pages: 1, ready: false, t: 0 };
  const label = (rd, text, x, y, col = '#e8e0d0') => { const e = G.text.tag(text, col); if (e) G.text.draw(rd, e, x, y); };
  const hero = (rd, x, y) => { const sp = heroSprite(G.player); if (sp && sp.r && sp.r.layer >= 0) rd.affine(sp.r, [1, 0, 0, 1, x, y], -sp.ax, -sp.ay, sp.w, sp.h); rd.rect(x - 60, y, 120, 1, [1, 1, 1, 0.25]); rd.rect(x + 50, y - 100, 2, 100, [1, 1, 1, 0.3]); };      // (the bar: 100 world units)
  const BG = [[0.16, 0.17, 0.22, 1], [0.34, 0.33, 0.36, 1], [0.2, 0.26, 0.22, 1]];
  G.effects.push({ over: true, upd: () => true, draw(rd) {
    const x0 = cam.x, y0 = cam.y, vw = cam.viewW, vh = cam.viewH; S.ready = true;
    if (S.look === 'lineup') { rd.rect(x0, y0, vw, vh * 0.46, BG[0]); rd.rect(x0, y0 + vh * 0.46, vw, vh * 0.24, BG[1]); rd.rect(x0, y0 + vh * 0.7, vw, vh * 0.3, BG[2]); }
    else { rd.rect(x0, y0, vw, vh / 2, BG[0]); rd.rect(x0, y0 + vh / 2, vw, vh / 2, BG[1]); }
    if (S.look === 'lineup') {
      const ids = Object.keys(B.LOOKS), width = (L) => Math.max(110, L.k * (L.model.startsWith('dragon') ? 1.5 : L.model === 'phoenix' ? 4.2 : L.model === 'raven' ? 3.6 : L.model === 'grub' ? 3.2 : 1.5));
      const rows = [[], [], []]; let acc = 150, r = 0;
      for (const id of ids) { const w = width(B.LOOKS[id]); if (acc + w > vw - 20 && r < 2) { r++; acc = 150; } rows[r].push(id); acc += w + 14; }
      rows.forEach((row, ri) => {
        const gy = y0 + vh * [0.46, 0.7, 1][ri] - 34; let x = x0 + 150; hero(rd, x0 + 70, gy);
        for (const id of row) {
          const L = B.LOOKS[id], w = width(L), y = gy + (L.fly ? -Math.min(80, L.k * 0.3) : 0) + (L.dy || 0);
          if (!B.drawBeast(rd, L.model, x + w / 2, y, { k: L.k, face: 1, quarter: L.quarter, tilt: L.tilt, clip: L.idle[0], t: S.t, skin: L.skin, eskin: L.eskin, bones: L.bones, hide: L.hide, ember: L.ember, light: L.light, ...X })) S.ready = false;
          label(rd, id, x + w / 2, gy + 6); x += w + 14;
        }
      });
      return;
    }
    if (S.look === 'meshes') {
      const ids = Object.keys(MESHES), cw = vw / ids.length;
      ids.forEach((id, i) => {
        const cx = x0 + cw * (i + 0.5);
        for (let r = 0; r < 4; r++) {
          const y = y0 + vh * (r + 0.5) / 4 + 10, glow = r % 2 ? (id === 'meteor' ? [1, 0.45, 0.08] : id === 'boulder' ? null : [0.25, 0.5, 0.7]) : null;
          const tint = r >= 2 ? (id === 'ring' ? [1, 0.8, 0.3] : id === 'meteor' ? [1, 0.9, 0.85] : null) : null;
          for (let c = 0; c < 3; c++) if (!B.drawBeast(rd, id, cx + [-0.34, -0.12, 0.2][c] * cw, y, { k: [14, 24, 40][c], yaw: 0, tilt: 0.2, rot: [0.5 + r * 0.7 + c, S.t * 0 + c * 1.3 + r, c * 0.8], glow, tint })) S.ready = false;
        }
        label(rd, id, cx, y0 + 8);
      });
      hero(rd, x0 + 70, y0 + vh / 2 - 10);
      return;
    }
    if (S.look === 'wings') {
      const clips = ['rest', 'idle', 'spread', 'flap', 'dash', 'unfurl'], cw = (vw - 100) / clips.length;
      clips.forEach((c, i) => { for (let r = 0; r < 2; r++) { const x = x0 + 100 + cw * (i + 0.5), y = y0 + vh * (r ? 0.95 : 0.45);
        if (!B.drawBeast(rd, 'dkwings', x - (r ? -5 : 5), y - 58, { k: 70, face: r ? -1 : 1, quarter: 1.0, tilt: 0.12, clip: c, t: 0.45 * (B.beast('dkwings').clips[c] || 1) })) S.ready = false;
        hero(rd, x, y); if (!r) label(rd, c, x, y0 + 8); } });
      return;
    }
    const L = B.LOOKS[S.look]; if (!L) return;
    const M = B.beast(L.model); if (!M.ready) { S.ready = false; return; }
    const clips = Object.keys(M.clips), dragon = L.model.startsWith('dragon'), cw = Math.max(120, L.k * (dragon ? 1.25 : L.model === 'phoenix' ? 4.4 : L.model === 'raven' ? 3.6 : L.model === 'grub' ? 3.4 : 1.7)), rh = vh / 2;
    S.per = Math.max(1, Math.floor((vw - 130) / cw)); S.pages = Math.ceil(clips.length / S.per);
    const show = clips.slice(S.page * S.per, (S.page + 1) * S.per);
    for (let r = 0; r < 2; r++) {
      const gy = y0 + rh * (r + 1) - 34; hero(rd, x0 + 64, gy);
      show.forEach((c, i) => {
        const x = x0 + 130 + cw * (i + 0.5), y = gy + (L.fly ? -Math.min(90, L.k * 0.35) : 0) + (L.dy || 0);
        if (!B.drawBeast(rd, L.model, x, y, { k: L.k, face: r ? -1 : 1, quarter: L.quarter, tilt: L.tilt, clip: c, t: S.frac * M.clips[c], loop: false, skin: L.skin, eskin: L.eskin, bones: L.bones, hide: L.hide, ember: L.ember, light: L.light, ...X })) S.ready = false;
        rd.rect(x - 3, gy, 6, 1, [1, 1, 1, 0.5]);
        if (!r) label(rd, c, x, y0 + 8);
      });
    }
    label(rd, S.look + ' (' + L.model + (L.skin ? ':' + L.skin : '') + ', k ' + L.k + ')', x0 + 120, y0 + vh - 26, '#ffd98a');
  } });
  return Object.keys(B.LOOKS);
}, [+zoom, JSON.parse(process.env.HB_OPTS || '{}')]);

const want = looks === 'all' ? ['lineup', ...names, 'wings', 'meshes'] : looks.split(',');
const settle = async () => {
  await page.waitForFunction(() => window.__sheet.ready, null, { timeout: 30000 }).catch(() => console.log('  (not ready: a model or a cell is missing)'));
  await page.waitForTimeout(500);
  await page.evaluate(() => { const rd = window.HOLLOWBOUND.G.rd, c = rd.ctx2d; if (!c._n) { const f = c.putImageData.bind(c); c._n = 1; c.putImageData = (...a) => { c._n++; return f(...a); }; } window._n0 = c._n; });
  await page.waitForFunction(() => window.HOLLOWBOUND.G.rd.ctx2d._n >= window._n0 + 3, null, { timeout: 60000 }).catch(() => console.log('readback timeout'));
};
for (const look of want) {
  await page.evaluate((look) => { const S = window.__sheet; S.look = look; S.page = 0; S.frac = 0.45; S.ready = false; S.pages = 1; }, look);
  await settle();
  const pages = await page.evaluate(() => window.__sheet.pages);
  for (let p = 0; p < pages; p++) {
    if (p) { await page.evaluate((p) => { window.__sheet.page = p; window.__sheet.ready = false; }, p); await settle(); }
    await page.screenshot({ path: `${out}/${look}${pages > 1 ? '_' + (p + 1) : ''}.png` });
  }
  console.log('sheet', look, pages > 1 ? `(${pages} pages)` : '', JSON.stringify(await page.evaluate(() => { const s = window.HOLLOWBOUND.G.rd.mesh3d.stats; return { cells: s.cells, tris: s.tris, px: s.px, skipped: s.skipped }; })));
}
await browser.close();
