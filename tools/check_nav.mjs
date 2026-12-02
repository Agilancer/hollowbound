// Every foothold of every map must be reachable from the ground and the ground from it (ropes, stairs, hops, drops),
// every exit, NPC and spawn point must stand on a reachable foothold, every rope must join two footholds, and no
// ledge may sit closer over another than a hero is tall unless it is a stepping piece.
//   node tools/check_nav.mjs [-v]
import { buildFor, anchorsFor, spawnPlan } from '../src/world/layout.js';
import { MAPS } from '../src/data/world.js';
await import('./node_stubs.mjs');
const { buildNav } = await import('../src/game/brain.js');
const { navCheck } = await import('../src/world/navcheck.js');
const verbose = process.argv.includes('-v'); let bad = 0, warn = 0;
for (const m of MAPS) {
  const geo = buildFor(m), nav = buildNav(geo), A = anchorsFor(geo, m), S = spawnPlan(geo, m, A, { breach: m.special === 'breach' });
  const { errs: E, tight: T } = navCheck(geo, m, nav, A, S), errs = E.map(e => e.msg), tight = T.map(t => t.msg);
  if (tight.length) { warn++; if (verbose) console.log(m.id, 'low headroom:', tight.join('; ')); }
  if (errs.length) { bad++; console.log(m.id, m.shape, errs.join(' | ')); }
  else if (verbose) console.log(m.id, 'ok:', geo.plats.length, 'footholds', geo.ropes.length, 'ropes', (geo.stairs || []).length, 'stairs', S.length, 'spawns');
}
console.log(bad ? bad + ' maps with layout faults' : `all footholds reachable both ways in ${MAPS.length} maps; exits, NPCs, spawns and ropes sound` + (warn ? ` (${warn} maps with low headroom, -v to list)` : ''));
process.exit(bad ? 1 : 0);
