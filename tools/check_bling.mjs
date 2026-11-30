// Gear effects (gfx/bling.js): contact sheets of every scroll, every gem, the tempering steps, the radiance ranks and a street
// of veterans, plus checks of the rules (slots, sockets, appearance locks, level cap). Needs the dev server.
//   PORT=8240 node tools/check_bling.mjs OUT [sheet=scrolls,gems,plus,rank,classes,street,ui] [map=hh_square]
import fs from 'fs';
const { launch } = await import('./pw.mjs');
const [out = 'shots_bling', sheets = 'scrolls,gems,plus,rank,classes,street,ui', map = 'hh_square'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const browser = await launch(), page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
let bad = 0; const fail = (m) => { console.log('FAIL ' + m); bad++; };
page.on('pageerror', (e) => fail('page error ' + e.message + '\n' + (e.stack || '').slice(0, 400)));
page.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) fail('console ' + m.text().slice(0, 500)); });
await page.goto(`http://localhost:${process.env.PORT || 8200}/?cls=paladin&lvl=30&map=${map}&offscreen&bl=${process.env.BLING ?? 2}`);
await page.waitForFunction((id) => window.HOLLOWBOUND?.G.mode === 'play' && !window.HOLLOWBOUND.G.loading && window.HOLLOWBOUND.G.map?.def.id === id, map, { timeout: 120000 });
await page.waitForTimeout(3500);
// ---- the rules
const rules = await page.evaluate(async () => {
  const { G, game } = window.HOLLOWBOUND, I = await import('/src/game/items.js'), B = await import('/src/data/bling.js'), D = await import('/src/data/game.js'), c = G.char, o = [], ok = (v, m) => { if (!v) o.push(m); };
  ok(I.SLOTS.length === 15, 'slots'); ok(I.SLOTS.filter(s => s.startsWith('ring')).length === 4, 'rings'); ok(D.MAX_LEVEL === 500 && D.NPC_MAX_LEVEL === 500, 'cap');
  ok(Math.max(...G.roster.map(f => f.lvl)) === 500, 'no level 500 stranger'); c.equip = {}; c.bag = []; c.autoGear = false;
  for (let i = 0; i < 5; i++) { const it = I.makeGear({ slot: 'ring', ilvl: 10 + i * 5, rarity: 2, cls: c.cls }); c.bag.push(it); game.equip(it.id); }
  ok(['ring', 'ring2', 'ring3', 'ring4'].every(s => c.equip[s]) && c.bag.length === 1, 'four rings, the fifth swaps');
  for (const k of ['earring', 'earring', 'bracelet', 'bracelet', 'amulet', 'hands', 'feet', 'weapon', 'body', 'head', 'offhand']) { const it = I.makeGear({ slot: k, ilvl: 30, rarity: 4, cls: c.cls }); c.bag.push(it); game.equip(it.id); }
  ok(I.SLOTS.every(s => c.equip[s]), 'every slot fills');
  const w = c.equip.weapon; w.sock = w.sock.map(() => null); c.gems = { 'ruby:0': 3, 'topaz:4': 1 }; game.combineGems('ruby', 0); ok(c.gems['ruby:1'] === 1 && !c.gems['ruby:0'], 'combine');
  const d0 = G.player.gear.dmgPct; ok(game.socket(w.id, 'ruby', 1), 'socket'); ok(G.player.gear.dmgPct - d0 === B.GEMS.ruby.v[1], 'gem stat'); game.unsocket(w.id, 0); ok(c.gems['ruby:1'] === 1, 'unsocket');
  c.scrolls = { storm: 4 }; for (let i = 0; i < 4; i++) game.readScroll(w.id, 'storm'); ok(w.ench.lv === 3 && c.scrolls.storm === 1, 'scroll to III');
  c.gold = 1e9; c.metal = 0; for (let i = 0; i < 12; i++) game.upgrade(w.id); ok(w.plus === 9, 'tempering past +9 needs starmetal: ' + w.plus); c.metal = 99; for (let i = 0; i < 12; i++) game.upgrade(w.id); ok(w.plus === 15, '+15: ' + w.plus);
  game.lockLook('weapon', w); const n = I.makeGear({ slot: 'weapon', ilvl: 2, rarity: 0, cls: c.cls }); c.bag.push(n); game.equip(n.id); const s = I.shownEquip(c); ok(c.equip.weapon === n && s.weapon.name === w.name && s.weapon.ench.id === 'storm', 'locked look'); game.lockLive('weapon', true); ok(!I.shownEquip(c).weapon.ench, 'live effects'); game.lockLook('weapon', null); ok(I.shownEquip(c).weapon === n, 'unlock'); game.lockLook('head', 'hide'); ok(!I.shownEquip(c).head, 'hide'); game.lockLook('head', null);
  game.sell(w.id); const v = JSON.parse(JSON.stringify(c)); ok(v.gems && v.equip.ring4, 'saves');
  const L = G.player.lvl; G.char.lvl = 499; G.char.xp = 0; const C = await import('/src/game/combat.js'); C.gainXp(G.player, 1e12); ok(G.player.lvl === 500, 'level 500 reached, not passed: ' + G.player.lvl); G.char.lvl = 30; G.char.xp = 0; G.player.recompute(true);
  return o; });
for (const r of rules) fail('rule: ' + r);
console.log('rules', rules.length ? 'BAD' : 'ok');
// ---- the sheets: a row of still heroes on the ground, each with its own gear
await page.evaluate(() => { const { G, game } = window.HOLLOWBOUND; G.godMode = true; document.getElementById('ui').style.visibility = 'hidden'; G.settings.names = false; G.settings.outlines = true; G.settings.bling = +(new URLSearchParams(location.search).get('bl') ?? 2);
  window.line = async (specs, opt = {}) => {
    const A = await import('/src/game/actor.js'), I = await import('/src/game/items.js'), P = G.player, gap = opt.gap || 130, geo = G.map.geo;
    window.keep && cancelAnimationFrame(window.keep);
    const g = geo.plats.filter(p => p.ground).sort((a, b) => (b.x2 - b.x1) - (a.x2 - a.x1))[0], x0 = Math.max(g.x1 + 120, Math.min((g.x1 + g.x2) / 2 - gap * (specs.length - 1) / 2, g.x2 - 120));
    const hs = specs.map((s, i) => { const eq = I.kitFor(s.cls || 'paladin', s.lvl || 40, 0, s.fame || 1); for (const k in eq) { eq[k].rarity = s.rarity ?? 4; eq[k].sock = []; eq[k].ench = null; eq[k].plus = 0; if (eq[k].look) { eq[k].look = [s.seed ?? 3, s.finish ?? 0, -1, 2]; } } if (s.fn) new Function('eq', 'I', s.fn)(eq, I);
      if (s.kit) { const q = I.kitFor(s.cls, 40, 0, s.kit); for (const k in q) eq[k] = q[k]; }
      const h = new A.Hero({ name: s.name || '', cls: s.cls || 'paladin', lvl: 40, equip: eq, ranks: {}, bar: [] }, x0 + i * gap, g.y); h.uid = 9000 + i; h.body.place(geo, x0 + i * gap, g.y - 10); h.body.face = 1; h.inParty = true; h.isPlayer = false; h._blOwn = true; return h; });
    const tick = () => { G.actors = [P, ...hs]; P.alpha = 0; P.body.place(geo, x0 + gap * (specs.length - 1) / 2, g.y - 10); P._bl = null; const c = G.cam; G.settings.zoom = opt.zoom || 1; c.x = x0 + gap * (specs.length - 1) / 2 - c.viewW / 2; c.y = g.y - c.viewH * 0.72; for (const h of hs) { h.body.vx = opt.run || 0; } P.hp = P.maxHp; window.keep = requestAnimationFrame(tick); }; tick(); return hs.length; }; });
const shot = async (name, w, h) => { await page.waitForTimeout(3200); await page.evaluate(() => { const rd = window.HOLLOWBOUND.G.rd; window._s = rd.readSeq; }); await page.waitForFunction(() => (window.HOLLOWBOUND.G.rd.shownSeq || 0) > window._s + 2, null, { timeout: 60000 }).catch(() => console.log('readback timeout'));
  await page.screenshot({ path: `${out}/${name}.png`, clip: { x: 0, y: 900 - h, width: w, height: h } }); console.log('shot', name); };
const B = await import('../src/data/bling.js');
const all = "for (const k of ['weapon','offhand','head','body','hands','feet']) if (eq[k]) ";
const run = (specs, o) => page.evaluate(([s, o]) => window.line(s, o), [specs, o]);
const S = new Set(sheets.split(','));
if (S.has('scrolls')) for (const part of [0, 6]) { await run(B.SCROLL_IDS.slice(part, part + 6).map(id => ({ name: id, fn: all + `eq[k].ench={id:'${id}',lv:3};` })), { gap: 118, zoom: 1.7 }); await shot('scrolls_' + part, 1600, 620); }
if (S.has('gems')) for (const part of [0, 6]) { await run(B.GEM_IDS.slice(part, part + 6).map(id => ({ name: id, fn: all + `eq[k].sock=new Array(I.socketsOf(eq[k])).fill(0).map(()=>({g:'${id}',t:3}));` })), { gap: 118, zoom: 1.7 }); await shot('gems_' + part, 1600, 620); }
if (S.has('plus')) { await run([0, 3, 5, 7, 9, 11, 13, 15].map(p => ({ name: '+' + p, fn: all + `eq[k].plus=${p};` })), { gap: 92, zoom: 1.7 }); await shot('plus', 1600, 620); }
if (S.has('rank')) { await run([0, 20, 60, 110, 180, 300, 500].map(f => ({ name: 'Lv ' + f, kit: Math.max(1, f), cls: 'lancer' })), { gap: 110, zoom: 1.6 }); await shot('rank', 1600, 700); }
if (S.has('classes')) { const cl = ['wizard', 'barbarian', 'ranger', 'death_knight', 'ninja', 'bard', 'dragon_knight', 'necromancer']; for (const f of [300, 500]) { await run(cl.map(c => ({ name: c, cls: c, kit: f })), { gap: 98, zoom: 1.6 }); await shot('classes_' + f, 1600, 700); } }
if (S.has('street')) { await page.evaluate(() => { cancelAnimationFrame(window.keep); const { G } = window.HOLLOWBOUND; G.player.alpha = 1; G.settings.zoom = 1; G.settings.names = true; }); await page.evaluate(async (m) => { const { G, game } = window.HOLLOWBOUND; for (const f of G.roster) f.map = null; G.roster.filter(f => f.lvl > 150).slice(0, 11).forEach(f => { f.map = m; }); await game.travel(m, null); }, map); await page.waitForTimeout(5000); await page.evaluate(() => { document.getElementById('ui').style.visibility = 'visible'; }); await shot('street', 1600, 900); console.log('sprites', await page.evaluate(() => window.HOLLOWBOUND.G.rd.stats.sprites)); }
if (S.has('ui')) {
  await page.evaluate(async () => { const { G, game } = window.HOLLOWBOUND, I = await import('/src/game/items.js'), B = await import('/src/data/bling.js'), c = G.char; window.keep && cancelAnimationFrame(window.keep); document.getElementById('ui').style.visibility = 'visible'; c.equip = I.kitFor(c.cls, 40, 0, 300); for (let i = 0; i < 9; i++) c.bag.push(I.makeGear({ ilvl: 30, cls: c.cls, rarity: i % 6 })); c.gems = {}; B.GEM_IDS.forEach((g, i) => { c.gems[g + ':' + i % 5] = 1 + i; }); c.scrolls = { storm: 2, aurora: 1, abyss: 3 }; c.metal = 5; game.lockLook('head', c.equip.head); game.lockLook('feet', 'hide'); G.emit ? 0 : 0; const { U } = await import('/src/ui/dom.js'); window.U = U; G.player.recompute(); U.openWin('inv'); U.refreshWin('inv'); });
  await page.waitForTimeout(1500); await page.screenshot({ path: out + '/ui_inv.png' });
  for (const t of ['gems', 'scrolls', 'temper', 'look']) { await page.evaluate((t) => { window.U.closeAll ? window.U.closeAll() : 0; window.U.openForge(window.HOLLOWBOUND.G.char.equip.weapon.id, t); }, t); await page.waitForTimeout(700); await page.screenshot({ path: `${out}/ui_forge_${t}.png` }); console.log('shot ui', t); }
  for (const role of ['smith', 'enchant', 'shop:gems', 'shop:armor']) { const ok = await page.evaluate(async (role) => { const { G } = window.HOLLOWBOUND, { emit } = await import('/src/state.js'); const n = { x: G.player.x, y: G.player.y, kind: 'npc' }; (await import('/src/ui/dialog.js')).dialogEvent({ type: 'dialog', npc: n, id: 'test', name: role, title: '', role, text: 'x' }); const o = [...document.querySelectorAll('.opt.svc')][0]; o && o.click(); return document.querySelectorAll('.shop-row').length; }, role); if (!ok) fail('no wares at ' + role); await page.screenshot({ path: `${out}/ui_${role.replace(':', '_')}.png` }); }
  await page.setViewportSize({ width: 390, height: 780 }); await page.evaluate(() => { window.U.closeDialog(); window.U.openWin('inv'); }); await page.waitForTimeout(900); await page.screenshot({ path: out + '/ui_phone_inv.png' }); await page.evaluate(() => window.U.openForge(null, 'gems')); await page.waitForTimeout(900); await page.screenshot({ path: out + '/ui_phone.png' });
}
console.log(bad ? bad + ' FAILED' : 'bling OK'); await browser.close(); process.exit(bad ? 1 : 0);
