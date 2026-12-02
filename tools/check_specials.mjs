// The specials (Madness, Smite, Hearthstone) and the vermin, driven for real (needs the dev server; PORT=...).
//   node tools/check_specials.mjs [OUT]     OUT: a folder for shots (the buttons ready, madness burning, a critter on a ladder)
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { launch } = await import('./pw.mjs');
const out = process.argv[2]; if (out) require('fs').mkdirSync(out, { recursive: true });
const browser = await launch(); const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const errs = []; page.on('pageerror', (e) => { errs.push(e.message); console.log('PAGEERR', e.message); });
await page.goto(`http://localhost:${process.env.PORT || 8200}/?cls=paladin&lvl=20&map=forest_2&offscreen`);
await page.waitForFunction(() => window.HOLLOWBOUND && window.HOLLOWBOUND.G.mode === 'play' && !window.HOLLOWBOUND.G.loading && window.HOLLOWBOUND.G.map?.def.id === 'forest_2', null, { timeout: 120000 });
await page.waitForTimeout(4000);
let bad = 0; const ok = (name, v, note = '') => { console.log((v ? 'ok   ' : 'FAIL ') + name + (note ? '  ' + note : '')); if (!v) bad++; };
const shot = async (n) => { if (out) { await page.waitForTimeout(900); await page.screenshot({ path: `${out}/${n}.png` }); } };
const r = await page.evaluate(async () => {
  const { G } = window.HOLLOWBOUND, S = await import('/src/game/specials.js'), C = await import('/src/game/critters.js');
  window.S = S; window.C = C; G.godMode = true; const c = G.char, P = G.player, o = {};
  c.madness = 0.4; o.notReady = S.use('madness') === false;
  c.madness = 1; c.smite = 1; c.hearth = 1;
  return o;
});
ok('madness refuses before it is full', r.notReady);
await shot('ready');
const m = await page.evaluate(() => { const { G } = window.HOLLOWBOUND, P = G.player, d0 = P.stats.dmgMul, s0 = P.stats.speed; const used = S.use('madness'); return { used, d0, d1: P.stats.dmgMul, s0, s1: P.stats.speed, madT: G.char.madT, buff: P.buffs.some((b) => b.id === '_madness') }; });
ok('madness unleashes', m.used && m.buff && m.madT > 29, `damage x${(m.d1 / m.d0).toFixed(2)} speed x${(m.s1 / m.s0).toFixed(2)}`);
ok('madness doubles damage', m.d1 / m.d0 > 1.5); ok('madness quickens', m.s1 / m.s0 > 1.3);
await shot('madness');
const sm = await page.evaluate(async () => {
  const { G } = window.HOLLOWBOUND, P = G.player; const mobs = G.actors.filter((a) => a.kind === 'mob' && !a.dead); if (!mobs.length) return { none: true };
  const t = mobs.sort((a, b) => Math.abs(a.x - P.x) - Math.abs(b.x - P.x))[0]; P.body.place(G.map.geo, t.x - 120); const hp0 = t.hp / t.maxHp;
  const armed = S.use('smite') && S.smiteArmed(); const k = innerWidth / G.cam.viewW; G.cam.x = P.x - G.cam.viewW / 2;
  const fell = S.aimAt((t.x - G.cam.x) * k, (t.cy - G.cam.y) * k);
  await new Promise((r) => setTimeout(r, 1500));
  return { armed, fell, hp0, hp1: t.dead ? 0 : t.hp / t.maxHp, spent: G.char.smite };
});
if (sm.none) ok('smite (no creature near to test on)', true); else { ok('smite arms and falls where pointed', sm.armed && sm.fell && sm.spent === 0); ok('smite takes most of a creature', sm.hp0 - sm.hp1 > 0.5, `${(sm.hp0 * 100) | 0}% -> ${(sm.hp1 * 100) | 0}%`); }
// vermin: let three loose and watch them for a while
const cr = await page.evaluate(async () => {
  const { G } = window.HOLLOWBOUND; const seen = { walk: 0, climb: 0, fly: 0 }, ys = new Set();
  const a = C.loose('mite'), b = C.loose('tick'), c = C.loose('moth'); a.K = { ...a.K, life: 90 }; b.K = { ...b.K, life: 90 };
  const t0 = performance.now(); while (performance.now() - t0 < 40000) { for (const x of [a, b, c]) { seen[x.st]++; if (x.st === 'walk') ys.add(Math.round(x.plat.y)); } await new Promise((r) => setTimeout(r, 100)); }
  window._a = a; return { seen, ledges: ys.size, n: G.map.critters.length, ropes: G.map.geo.ropes.length };
});
ok('vermin walk the ledges', cr.seen.walk > 20); ok('vermin climb', cr.seen.climb > 0 || cr.ropes === 0, `${cr.seen.climb} ticks on a climb, ${cr.ledges} ledges visited, ${cr.ropes} climbs on the map`); ok('the moth flies', cr.seen.fly > 20);
await page.evaluate(() => { const { G } = window.HOLLOWBOUND, a = window._a; if (a && !a.gone) { const r = G.map.geo.ropes[0]; if (r) { a.st = 'climb'; a.rope = r; a.cd = -1; a.x = r.x; a.y = (r.y1 + r.y2) / 2; G.player.body.place(G.map.geo, r.x - 240); } G.cam.x = a.x - G.cam.viewW / 2; } });
await shot('critter');
const ca = await page.evaluate(() => { const { G } = window.HOLLOWBOUND, L = G.map.critters.filter((c) => !c.gone && !c.caught); if (!L.length) return { none: true }; const c = L[0], g0 = G.char.gold, x0 = G.char.xp + G.char.lvl * 1e9; const k = innerWidth / G.cam.viewW;
  G.cam.x = c.x - G.cam.viewW / 2; const got = C.catchAt((c.x - G.cam.x) * k, (c.y - c.K.size * 0.3 - G.cam.y) * k); return { got, paid: G.char.gold > g0 || G.char.xp + G.char.lvl * 1e9 > x0, key: c.key }; });
if (!ca.none) ok('a click catches one and it pays', ca.got && ca.paid, ca.key);
const he = await page.evaluate(async () => { const { G } = window.HOLLOWBOUND; G.char.hearth = 1; const from = G.map.def.id; for (const a of G.actors) if (a.kind === 'mob') { a.dead = true; a.deadT = 9; } await new Promise((r) => setTimeout(r, 1500)); const started = S.use('hearth'); for (let i = 0; i < 120 && G.map.def.id === from; i++) await new Promise((r) => setTimeout(r, 250)); await new Promise((r) => setTimeout(r, 2500)); return { started, from, at: G.map.def.id, kind: G.map.def.kind, back: !!G.char.hearthBack, meter: G.char.hearth }; });
ok('the hearthstone carries you to town', he.started && he.kind === 'town' && he.back && he.meter < 0.1, `${he.from} -> ${he.at}`);
await shot('town');
const hb = await page.evaluate(async () => { const { G } = window.HOLLOWBOUND; const st = S.state().hearth; const here = G.map.def.id; const started = S.use('hearth'); for (let i = 0; i < 120 && G.map.def.id === here; i++) await new Promise((r) => setTimeout(r, 250)); await new Promise((r) => setTimeout(r, 2500)); return { ready: st.ready && st.back, started, at: G.map.def.id }; });
ok('and back again', hb.ready && hb.started && hb.at === he.from, hb.at);
ok('no page errors', !errs.length);
await browser.close(); process.exit(bad ? 1 : 0);
