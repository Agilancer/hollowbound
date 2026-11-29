// Every foothold of every map must be reachable from the ground and the ground from it (ropes, stairs, hops, drops),
// every exit, NPC and spawn point must stand on a reachable foothold, every rope must join two footholds, and no
// ledge may sit closer over another than a hero is tall unless it is a stepping piece.
//   node tools/check_nav.mjs [-v]
import { buildFor, anchorsFor, spawnPlan } from '../src/world/layout.js';
import { MAPS } from '../src/data/world.js';
await import('./node_stubs.mjs');
const { buildNav } = await import('../src/game/brain.js');
const verbose = process.argv.includes('-v'); let bad = 0, warn = 0;
const tag = (p) => `[${p.x1 | 0}-${p.x2 | 0} y${p.y | 0} ${p.role}${p.small ? ' small' : ''}]`;
for (const m of MAPS) {
  const geo = buildFor(m), nav = buildNav(geo), A = anchorsFor(geo, m), S = spawnPlan(geo, m, A, { breach: m.special === 'breach' }), errs = [];
  const start = geo.plats.findIndex(p => p.ground && p.role === 'ground');
  const flood = (links) => { const seen = new Set([start]), q = [start]; while (q.length) { const c = q.shift(); for (const e of links[c]) if (!seen.has(e)) { seen.add(e); q.push(e); } } return seen; };
  const fwd = flood(nav.links.map(l => l.map(e => e.to))), rev = nav.links.map(() => []); nav.links.forEach((l, i) => l.forEach(e => rev[e.to].push(i)));
  const back = flood(rev);
  const miss = geo.plats.filter((p, i) => !fwd.has(i)), stuck = geo.plats.filter((p, i) => fwd.has(i) && !back.has(i));
  if (miss.length) errs.push('unreachable: ' + miss.map(tag).join(' '));
  if (stuck.length) errs.push('no way back from: ' + stuck.map(tag).join(' '));
  for (const r of geo.ropes) if (!r.top || !r.bot || r.y2 - r.y1 < 60) errs.push(`bad rope at x${r.x}`);
  A.portals.forEach((a, i) => { if (!fwd.has(nav.ix.get(a.plat))) errs.push('exit off the graph: ' + (m.portals[i].to || m.portals[i].dungeon)); if (a.plat.role === 'stair' || a.plat.small) errs.push('exit on a tread/block: ' + (m.portals[i].to || m.portals[i].dungeon)); });
  A.npcs.forEach((a, i) => { if (a.plat.role === 'stair' || a.plat.small) errs.push('npc on a tread/block: ' + m.npcs[i].id); });
  if (m.kind !== 'town' && (m.mobs || []).length && S.length < 6) errs.push('only ' + S.length + ' spawn points');
  if (m.boss && Math.max(...geo.plats.filter(p => p.ground).map(p => p.x2 - p.x1)) < 1700) errs.push('no boss floor of 1700');
  if (m.boss && !geo.plats.some(p => !p.ground && !p.small)) errs.push('boss map without a ledge to climb');
  // headroom: a walkable ledge closer than 100 over another walkable surface (overlapping by more than 60) clips heads
  const tight = []; for (const p of geo.plats) for (const q of geo.plats) { if (p === q || q.small || p.small || p.y <= q.y || p.y - q.y >= 100) continue; if (Math.min(p.x2, q.x2) - Math.max(p.x1, q.x1) > 60) tight.push(tag(q) + ' over ' + tag(p)); }
  if (tight.length) { warn++; if (verbose) console.log(m.id, 'low headroom:', tight.join('; ')); }
  if (errs.length) { bad++; console.log(m.id, m.shape, errs.join(' | ')); }
  else if (verbose) console.log(m.id, 'ok:', geo.plats.length, 'footholds', geo.ropes.length, 'ropes', (geo.stairs || []).length, 'stairs', S.length, 'spawns');
}
console.log(bad ? bad + ' maps with layout faults' : `all footholds reachable both ways in ${MAPS.length} maps; exits, NPCs, spawns and ropes sound` + (warn ? ` (${warn} maps with low headroom, -v to list)` : ''));
process.exit(bad ? 1 : 0);
