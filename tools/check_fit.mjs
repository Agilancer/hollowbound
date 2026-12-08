// How the kit maps' raised walks are built (world/kitfit.js): per kit, how many stand on a real piece of the kit and why the rest float.
//   node tools/check_fit.mjs            the table
//   node tools/check_fit.mjs mapId      every raised foothold of one map: role, span, height over the main floor, its piece
import { MAPS } from '../src/data/world.js';
import { buildFor, kitsFor } from '../src/world/layout.js';
const want = process.argv[2], by = {}; let F = 0, T = 0, SF = 0, ST = 0;
for (const m of MAPS) { const k = kitsFor(m); if (!k.length || m.kind === 'town') continue; const key = k.join('+'), B = (by[key] ??= { maps: 0, big: 0, bigFit: 0, small: 0, smallFit: 0, treads: 0, why: {} });
  globalThis.FIT_WHY = B.why; const geo = buildFor(m); B.maps++;
  for (const p of geo.plats) { if (p.ground || p.art || p.roof) continue; if (p.role === 'stair') { B.treads++; continue; } const sm = p.small || p.x2 - p.x1 < 190; if (sm) { B.small++; if (p.fit) B.smallFit++; } else { B.big++; if (p.fit) B.bigFit++; } }
  if (want === m.id) { for (const p of geo.plats) if (!p.ground) console.log((p.art ? 'art ' + p.role : p.role).padEnd(12), String(p.x1).padStart(5), String(p.x2).padStart(5), 'up', String(geo.groundY - p.y).padStart(4), p.fit ? p.fit.id + (p.fit.L ? ' made ' + p.fit.L + ' long' : '') : p.art ? '' : 'floats');
    for (const a of geo.arts) console.log('art piece'.padEnd(12), String(a.x).padStart(5), ''.padStart(5), 'top', String(geo.groundY - a.y).padStart(4), a.id, a.flip ? 'flipped' : ''); } }
if (!want) { for (const [k, B] of Object.entries(by)) { F += B.bigFit; T += B.big; SF += B.smallFit; ST += B.small; console.log(k.padEnd(16), 'maps', String(B.maps).padStart(3), ' walks standing', (B.bigFit + '/' + B.big).padStart(8), ' small', (B.smallFit + '/' + B.small).padStart(8), ' plain treads', String(B.treads).padStart(3), ' floating:', Object.entries(B.why).map(([w, n]) => n + ' ' + w).join(', ') || '-'); }
  console.log(`walks standing on a piece of their kit: ${F}/${T} (${Math.round(F / T * 100)}%), small ledges ${SF}/${ST}`); }
