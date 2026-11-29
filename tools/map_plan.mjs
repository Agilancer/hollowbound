// A schematic plan of a map's layout: ground masses, footholds coloured by role, what holds each one up, ropes and
// ladders, open stairs, exits, NPCs and spawn points. For judging a layout at a glance.
//   node tools/map_plan.mjs OUT [ids|all|area:<name>] [--sheet N] [--svg]
// One PNG per map (needs playwright: see tools/pw.mjs), or contact sheets of N maps with --sheet; --svg writes SVG only.
import { createRequire } from 'module';
import { buildFor, anchorsFor, spawnPlan, TIER } from '../src/world/layout.js';
import { MAPS, AREAS } from '../src/data/world.js';
const require = createRequire(import.meta.url), fs = require('fs');
const args = process.argv.slice(2), flags = args.filter(a => a.startsWith('--')), pos = args.filter(a => !a.startsWith('--'));
const out = pos[0] || 'plans', sel = pos[1] || 'all', sheetN = flags.includes('--sheet') ? +(args[args.indexOf('--sheet') + 1]) || 6 : 0, svgOnly = flags.includes('--svg');
const ids = sel === 'all' ? MAPS.map(m => m.id) : sel.startsWith('area:') ? MAPS.filter(m => m.area === sel.slice(5)).map(m => m.id) : sel.split(',');
fs.mkdirSync(out, { recursive: true });

const ROLE = { ground: '#6b5a48', stair: '#b9a27a', lane: '#8fbf6a', floor: '#d0c090', gallery: '#e0b060', catwalk: '#9fb4c8', wallwalk: '#c8c8d8', balcony: '#e6a3c0', roof: '#d07050', slab: '#c0c0c0', bridge: '#d8a040',
  outcrop: '#a0a888', landing: '#b0d0d0', step: '#b0d0d0', block: '#8d8d99', perch: '#ff6a5a', alcove: '#ff6a5a' };
const esc = (s) => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

export function planSvg(m, k = 0.25) {
  const geo = buildFor(m), A = anchorsFor(geo, m), S = spawnPlan(geo, m, A, { breach: m.special === 'breach' });
  const W = geo.w, H = geo.h, o = [];
  o.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="${geo.inside ? '#1d1a22' : '#141b2b'}"/>`);
  for (let y = geo.groundY; y > 0; y -= TIER) o.push(`<line x1="0" x2="${W}" y1="${y}" y2="${y}" stroke="#ffffff" stroke-opacity="0.05" stroke-width="2"/>`);
  for (let x = 0; x < W; x += 1000) o.push(`<line x1="${x}" x2="${x}" y1="0" y2="${H}" stroke="#ffffff" stroke-opacity="0.06" stroke-width="2"/><text x="${x + 8}" y="40" font-size="34" fill="#667">${x}</text>`);
  // ground masses
  for (const p of geo.plats) if (p.ground) o.push(`<rect x="${p.x1}" y="${p.y}" width="${p.x2 - p.x1}" height="${H - p.y}" fill="${p.role === 'stair' ? '#57493a' : '#4a3f33'}"/><rect x="${p.x1}" y="${p.y}" width="${p.x2 - p.x1}" height="10" fill="${ROLE[p.role] || '#6b5a48'}"/>`);
  // supports (what the scene draws under a ledge)
  const below = (x, y) => { let b = null; for (const q of geo.plats) if (x > q.x1 + 10 && x < q.x2 - 10 && q.y > y + 30 && (!b || q.y < b.y)) b = q; return b; };
  const above = (x, y) => { let b = null; for (const q of geo.plats) if (!q.ground && x > q.x1 + 10 && x < q.x2 - 10 && q.y < y - 40 && (!b || q.y > b.y)) b = q; return b; };
  for (const p of geo.plats) {
    if (p.ground) continue; const len = p.x2 - p.x1, s = p.support;
    if (s === 'columns' || s === 'arches') { const n = Math.max(1, Math.round(len / 420)); for (let i = 0; i <= n; i++) { const x = len < 300 ? (p.x1 + p.x2) / 2 : p.x1 + 44 + (len - 88) * i / n, b = below(x, p.y); if (b) o.push(`<line x1="${x}" x2="${x}" y1="${p.y + 12}" y2="${b.y}" stroke="#77736a" stroke-width="${s === 'arches' ? 22 : 16}"/>`); if (len < 300) break; } }
    else if (s === 'solid' || s === 'building') { const b = below((p.x1 + p.x2) / 2, p.y); if (b) o.push(`<rect x="${p.x1 + (s === 'building' ? 16 : 0)}" y="${p.y}" width="${len - (s === 'building' ? 32 : 0)}" height="${b.y - p.y}" fill="${s === 'building' ? '#3a3040' : '#55555f'}"/>`); }
    else if (s === 'brackets') { for (const x of p.attach === 'left' ? [p.x1 + 20] : p.attach === 'right' ? [p.x2 - 20] : [p.x1 + 40, p.x2 - 40]) o.push(`<path d="M${x - 26} ${p.y + 12} L${x + 26} ${p.y + 12} L${x} ${p.y + 60} Z" fill="#77736a"/>`); }
    else if (s === 'chains') { for (const x of [p.x1 + 30, p.x2 - 30]) { const a = above(x, p.y); o.push(`<line x1="${x}" x2="${x}" y1="${a ? a.y + 12 : p.y - 160}" y2="${p.y}" stroke="#99a" stroke-width="6" stroke-dasharray="14 10"/>`); } }
    else if (s === 'span') o.push(`<path d="M${p.x1} ${p.y + 14} Q${(p.x1 + p.x2) / 2} ${p.y + 70} ${p.x2} ${p.y + 14}" fill="none" stroke="#8a6a30" stroke-width="8"/>`);
  }
  for (const p of geo.plats) if (!p.ground) { o.push(`<rect x="${p.x1}" y="${p.y}" width="${p.x2 - p.x1}" height="${p.role === 'stair' ? 12 : 22}" fill="${ROLE[p.role] || '#fff'}"/>`);
    if (!p.small && p.x2 - p.x1 > 200) o.push(`<text x="${(p.x1 + p.x2) / 2}" y="${p.y - 10}" font-size="30" text-anchor="middle" fill="#9aa">${p.role}${p.support && p.support !== 'none' ? '/' + p.support[0] : ''}</text>`); }
  for (const q of geo.ropes) o.push(q.ladder ? `<line x1="${q.x - 9}" x2="${q.x - 9}" y1="${q.y1}" y2="${q.y2 + 6}" stroke="#e8d8a0" stroke-width="5"/><line x1="${q.x + 9}" x2="${q.x + 9}" y1="${q.y1}" y2="${q.y2 + 6}" stroke="#e8d8a0" stroke-width="5"/>` : `<line x1="${q.x}" x2="${q.x}" y1="${q.y1}" y2="${q.y2}" stroke="#f0e060" stroke-width="7"/>`);
  for (const s of S) o.push(`<rect x="${s.x - 14}" y="${s.y - (s.elite ? 80 : 48)}" width="28" height="${s.elite ? 80 : 48}" fill="${s.elite ? '#ffb020' : '#d04040'}" fill-opacity="0.8"/>`);
  if (m.boss) { const g0 = geo.plats.filter(p => p.ground).sort((a, b) => (b.x2 - b.x1) - (a.x2 - a.x1))[0]; o.push(`<rect x="${(g0.x1 + g0.x2) / 2 - 60}" y="${g0.y - 170}" width="120" height="170" fill="#ff2020" fill-opacity="0.7"/>`); }
  A.npcs.forEach((n, i) => o.push(`<rect x="${n.x - 16}" y="${n.y - 100}" width="32" height="100" fill="#40d0e0"/><text x="${n.x}" y="${n.y - 108}" font-size="26" text-anchor="middle" fill="#40d0e0">${esc(m.npcs[i].id)}</text>`));
  A.portals.forEach((n, i) => { const po = m.portals[i]; o.push(`<ellipse cx="${n.x}" cy="${n.y - 100}" rx="60" ry="100" fill="#b070ff" fill-opacity="0.55" stroke="#e0c0ff" stroke-width="5"/><text x="${n.x}" y="${n.y - 212}" font-size="30" text-anchor="middle" fill="#e0c0ff">${esc((po.hidden ? '(hidden) ' : '') + (po.to || po.dungeon))}</text>`); });
  o.push(`<text x="20" y="${H - 30}" font-size="54" fill="#fff">${esc(m.id)} · ${esc(m.name)} · ${m.shape}/${(AREAS[m.area] || {}).theme} · ${W}x${H} · ${geo.plats.length} footholds, ${geo.ropes.length} ropes, ${S.length} spawns</text>`);
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(W * k)}" height="${Math.round(H * k)}" viewBox="0 0 ${W} ${H}" font-family="Arial, sans-serif">${o.join('')}</svg>`, w: Math.round(W * k), h: Math.round(H * k) };
}

if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('tools/map_plan.mjs')) {
  const defs = ids.map(id => MAPS.find(m => m.id === id)).filter(Boolean), plans = defs.map(m => ({ m, ...planSvg(m, sheetN ? 0.22 : 0.3) }));
  if (svgOnly) { for (const p of plans) fs.writeFileSync(`${out}/${p.m.id}.svg`, p.svg); console.log('wrote', plans.length, 'svg'); }
  else {
    const { launch } = await import('./pw.mjs'), browser = await launch(), page = await browser.newPage({ deviceScaleFactor: 1 });
    const shoot = async (name, list) => {
      // towers stand side by side, wide maps stack
      const html = `<body style="margin:0;background:#0b0b10;display:flex;flex-wrap:wrap;gap:6px;align-items:flex-start;width:${Math.max(...list.map(p => p.w), 1560)}px">${list.map(p => `<div>${p.svg}</div>`).join('')}</body>`;
      await page.setContent(html); const box = await page.evaluate(() => [document.body.scrollWidth, document.body.scrollHeight]);
      await page.setViewportSize({ width: box[0], height: Math.max(100, box[1]) }); await page.screenshot({ path: `${out}/${name}.png`, fullPage: true });
    };
    if (sheetN) { let i = 0, n = 0; while (i < plans.length) { const list = []; let hsum = 0; while (i < plans.length && list.length < sheetN && (hsum < 1700 || !list.length)) { list.push(plans[i]); hsum += plans[i].w > 900 ? plans[i].h : plans[i].h / 2; i++; } await shoot('sheet_' + String(n++).padStart(2, '0'), list); } console.log('wrote', n, 'sheets'); }
    else { for (const p of plans) await shoot(p.m.id, [p]); console.log('wrote', plans.length, 'plans'); }
    await browser.close();
  }
}
