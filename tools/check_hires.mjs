// High-resolution heroes (Settings, G.settings.hiResHero): every class's every armor and helmet in both arts must line up
// (silhouettes at one pixel per unit), and every held piece (assets/sprites/held/hd), finishes must not eat pixels; then shots of line-ups in both. Needs the dev server.
//   PORT=8200 node tools/check_hires.mjs OUT [classes|all] [noshots]
import fs from 'fs';
const { launch } = await import('./pw.mjs');
const [out = 'shots_hires', cls = 'all', no] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const browser = await launch(), page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
let bad = 0; const fail = (m) => { console.log('FAIL ' + m); bad++; };
page.on('pageerror', (e) => fail('page error ' + e.message));
page.on('console', (m) => { if (m.type() === 'error' || /hero look|high-res/.test(m.text())) fail('console ' + m.text().slice(0, 300)); });
await page.goto(`http://localhost:${process.env.PORT || 8200}/?cls=paladin&lvl=30&map=hh_square&offscreen`);
await page.waitForFunction(() => window.HOLLOWBOUND?.G.mode === 'play' && !window.HOLLOWBOUND.G.loading, null, { timeout: 120000 });
await page.waitForTimeout(3500);
if (!await page.evaluate(() => window.HOLLOWBOUND.G.settings.hiResHero)) fail('the setting is not on by default');
if (!await page.evaluate(() => window.HOLLOWBOUND.G.player.sprite?.r?.smooth)) fail('the hero is not drawn from the high-res art');
const all = await page.evaluate(async () => (await import('/src/data/game.js')).CLASS_IDS);
const list = cls === 'all' ? all : cls.split(','), MARTIAL = ['monk', 'rogue', 'ninja'];
if (no !== 'shots') for (const c of list) {
  const r = await page.evaluate(async (cls) => {
    const L = await import('/src/gfx/herolook.js'), W = 128, H = 192, g = new OffscreenCanvas(W, H).getContext('2d', { willReadFrequently: true }), bad = []; g.imageSmoothingQuality = 'high';
    const sil = (c) => { g.clearRect(0, 0, W, H); g.drawImage(c, 0, 0, W, c.height * W / c.width); const d = g.getImageData(0, 0, W, H).data; return Array.from({ length: W * H }, (_, i) => d[i * 4 + 3] > 127); };
    const iou = (a, b) => { let i = 0, u = 0; for (let k = 0; k < a.length; k++) { if (a[k] && b[k]) i++; if (a[k] || b[k]) u++; } return i / u; };
    await L.loadLook(cls, { helm: [1, 0] }); const D = L.designsFor(cls); let wa = 1, wh = 1, ms = 0, n = 0;
    const one = async (look, hd) => { const art = hd ? await L.loadHiRes(cls, look) : null; if (hd && !art) bad.push('no art ' + JSON.stringify(look)); const t = performance.now(), c = L.composeHero(cls, look, 4, art).canvas; if (hd) { ms += performance.now() - t; n++; } return sil(c); };
    for (let i = 1; i <= D.n; i++) {
      const hi = await one({ armor: [i, 0] }, true), v = iou(await one({ armor: [i, 0] }, false), hi); wa = Math.min(wa, v); if (v < 0.93) bad.push(`armor ${i}: ${v.toFixed(3)}`);
      if (iou(hi, await one({ armor: [i, 1 + i % 60] }, true)) < 0.999) bad.push(`armor ${i}: a finish changes the silhouette`);
    }
    const band = Object.values(D.armor), martial = D.n === 48;
    for (const h of D.helms) { const k = { armor: [martial ? Math.min(h.id, D.n) : band[h.rarity][0], 0], helm: [h.id, 0] }, v = iou(await one(k, false), await one(k, true)); wh = Math.min(wh, v); if (v < 0.92) bad.push(`helm ${h.id}: ${v.toFixed(3)}`); }
    return { n: D.n, h: D.helms.length, wa, wh, ms: ms / n, bad };
  }, c);
  console.log(c.padEnd(18), r.n, 'armors', r.h, 'helms', 'worst overlap', r.wa.toFixed(3), r.wh.toFixed(3), r.ms.toFixed(1) + ' ms', r.bad.length ? '' : 'ok');
  for (const b of r.bad.slice(0, 6)) fail(c + ': ' + b);
}
if (no !== 'shots') {
  const r = await page.evaluate(async () => {
    const B = '/assets/sprites/held/', idx = await (await fetch(B + 'hd/index.json')).json(), names = Object.keys((await (await fetch(B + 'index.json')).json()).sets || {}), bad = [], out = [], bmp = async (u) => createImageBitmap(await (await fetch(u)).blob());
    for (const n of names) if (!idx.sets[n]) bad.push(n + ': no high-res sheets');
    for (const [set, at] of Object.entries(idx.sets)) {
      const meta = await (await fetch(B + set + '.json')).json(), lo = await bmp(B + set + '.webp'), sheets = [], masks = []; let sum = 0, worst = 1, wi = 0;
      for (let k = 0; k < 6; k++) { sheets.push(await bmp(`${B}hd/${set}_${k}.webp`)); masks.push(await bmp(`${B}hd/${set}_${k}.png`)); if (masks[k].width !== sheets[k].width || masks[k].height !== sheets[k].height) bad.push(`${set}_${k}: mask size`); }
      for (let i = 0; i < meta.designs.length; i++) {
        const d = meta.designs[i], [x, y, w, h, ox, oy] = at[i], W = d.size[0] + 2, H = d.size[1] + 2, g = new OffscreenCanvas(W, H).getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high';
        const al = (f, min) => { g.clearRect(0, 0, W, H); f(); const p = g.getImageData(0, 0, W, H).data; return Array.from({ length: W * H }, (_, k) => p[k * 4 + 3] > min); };
        const a = al(() => g.drawImage(lo, ...d.held, 1, 1, d.size[0], d.size[1]), 127), b = al(() => g.drawImage(sheets[d.rarity], x, y, w, h, 1 + ox, 1 + oy, w / 4, h / 4), 60);
        let n = 0, u = 0; for (let k = 0; k < a.length; k++) { if (a[k] && b[k]) n++; if (a[k] || b[k]) u++; } const v = n / u; sum += v; if (v < worst) { worst = v; wi = i; } if (v < 0.6 && set + i !== 'holyshields27') bad.push(       // (that buckler's quarters fly off it in the pixel art: tools/heldhd cuts them to the rim)
          `${set} ${i} ${d.name}: ${v.toFixed(2)}`);
      }
      out.push(`${set} ${(sum / meta.designs.length).toFixed(2)} (${worst.toFixed(2)} #${wi})`);
    }
    return { out, bad };
  });
  console.log('held pieces, overlap with the pixel art: mean (worst)\n  ' + r.out.join(', ')); for (const b of r.bad) fail('held ' + b);
}
if (no !== 'noshots') {
  await page.evaluate(() => { const { G } = window.HOLLOWBOUND; G.godMode = true; document.getElementById('ui').style.visibility = 'hidden'; G.settings.names = false; G.settings.bling = 0;
    window.line = async (specs, zoom, gap) => {
      const A = await import('/src/game/actor.js'), I = await import('/src/game/items.js'), P = G.player, geo = G.map.geo; window.keep && cancelAnimationFrame(window.keep);
      const g = geo.plats.filter(p => p.ground).sort((a, b) => (b.x2 - b.x1) - (a.x2 - a.x1))[0], x0 = (g.x1 + g.x2) / 2 - gap * (specs.length - 1) / 2;
      const hs = specs.map((s, i) => { const eq = I.kitFor(s.cls, 40, 0, 1); for (const k in eq) { eq[k].rarity = s.rarity; eq[k].sock = []; eq[k].ench = null; eq[k].plus = 0; if (eq[k].look) eq[k].look = [s.seed, s.finish || 0, -1, 3]; } if (s.bare) delete eq.head;
        const h = new A.Hero({ name: '', cls: s.cls, lvl: 40, equip: eq, ranks: {}, bar: [] }, x0 + i * gap, g.y); h.uid = 9000 + i; h.body.place(geo, x0 + i * gap, g.y - 10); h.body.face = 1; h.inParty = true; h.isPlayer = !!s.mine; return h; });
      const tick = () => { G.actors = [P, ...hs]; P.alpha = 0; P.body.place(geo, x0 + gap * (specs.length - 1) / 2, g.y - 10); const c = G.cam; G.settings.zoom = zoom; c.x = x0 + gap * (specs.length - 1) / 2 - c.viewW / 2; c.y = g.y - c.viewH * 0.72; P.hp = P.maxHp; window.keep = requestAnimationFrame(tick); }; tick(); }; });
  const rows = {
    classes1: list.slice(0, 10).map((c, i) => ({ cls: c, rarity: 2 + i % 4, seed: i * 3, finish: i % 2 ? i : 0, bare: i % 3 === 0 })),
    classes2: list.slice(10).map((c, i) => ({ cls: c, rarity: 2 + i % 4, seed: i * 5 + 1, finish: i % 2 ? i + 9 : 0, bare: i % 3 === 1 })),
    magitek: list.filter(c => !MARTIAL.includes(c)).slice(0, 10).map(c => ({ cls: c, rarity: 5, seed: 5, bare: true })),
    close: ['paladin', 'wizard', 'ninja', 'dragon_knight'].map((c, i) => ({ cls: c, rarity: 4, seed: i + 1, bare: i === 1, mine: true })),
  };
  for (const [name, specs] of Object.entries(rows)) for (const on of [false, true]) {
    if (!specs.length) continue;
    const close = name === 'close';
    await page.evaluate(async ([s, z, on, gap]) => { window.HOLLOWBOUND.G.settings.hiResHero = on; await window.line(s, z, gap); }, [specs, close ? 2.6 : 1.25, on, close ? 105 : 118]);
    await page.waitForTimeout(3500);
    await page.evaluate(() => { window._s = window.HOLLOWBOUND.G.rd.readSeq; });
    await page.waitForFunction(() => (window.HOLLOWBOUND.G.rd.shownSeq || 0) > window._s + 2, null, { timeout: 60000 }).catch(() => console.log('readback timeout'));
    await page.screenshot({ path: `${out}/${name}_${on ? 'hd' : 'px'}.png` }); console.log('shot', name, on ? 'hd' : 'px');
  }
  console.log('atlas', await page.evaluate(() => window.HOLLOWBOUND.G.rd.atlas.usage()));
}
await browser.close();
console.log(bad ? bad + ' problems' : 'all good'); process.exitCode = bad ? 1 : 0;
