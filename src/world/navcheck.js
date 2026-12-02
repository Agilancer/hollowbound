// The layout checks of one map (tools/check_nav.mjs runs them over every map; the level editor's Check runs them on
// the map open in it). Every foothold reachable from the ground and the ground from it (ropes, stairs, hops, drops),
// every exit, NPC and spawn point on a reachable foothold, every rope joining two footholds, a boss floor, and
// (as a warning) no walkable ledge so close over another that heads clip.
// Returns { errs: [{ msg, x, y }], tight: [{ msg, x, y }] }; x, y is where to look.
const tag = (p) => `[${p.x1 | 0}-${p.x2 | 0} y${p.y | 0} ${p.role}${p.small ? ' small' : ''}]`;
const at = (p) => ({ x: (p.x1 + p.x2) / 2, y: p.y });
export function navCheck(geo, m, nav, A, S) {
  const errs = [], tight = [], err = (msg, w) => errs.push({ msg, ...w });
  const start = geo.plats.findIndex(p => p.ground && p.role === 'ground');
  const flood = (links) => { const seen = new Set([start]), q = [start]; while (q.length) { const c = q.shift(); for (const e of links[c]) if (!seen.has(e)) { seen.add(e); q.push(e); } } return seen; };
  const fwd = flood(nav.links.map(l => l.map(e => e.to))), rev = nav.links.map(() => []); nav.links.forEach((l, i) => l.forEach(e => rev[e.to].push(i)));
  const back = flood(rev);
  const miss = geo.plats.filter((p, i) => !fwd.has(i)), stuck = geo.plats.filter((p, i) => fwd.has(i) && !back.has(i));
  if (miss.length) err('unreachable: ' + miss.map(tag).join(' '), at(miss[0]));
  if (stuck.length) err('no way back from: ' + stuck.map(tag).join(' '), at(stuck[0]));
  for (const r of geo.ropes) if (!r.top || !r.bot || r.y2 - r.y1 < 60) err(`bad rope at x${r.x}`, { x: r.x, y: r.y1 });
  A.portals.forEach((a, i) => { const n = m.portals[i].to || m.portals[i].dungeon; if (!fwd.has(nav.ix.get(a.plat))) err('exit off the graph: ' + n, a); if (a.plat.role === 'stair' || a.plat.small) err('exit on a tread/block: ' + n, a); });
  A.npcs.forEach((a, i) => { if (a.plat.role === 'stair' || a.plat.small) err('npc on a tread/block: ' + m.npcs[i].id, a); });
  if (m.kind !== 'town' && (m.mobs || []).length && S.length < 6) err('only ' + S.length + ' spawn points', { x: geo.w / 2, y: geo.groundY });
  if (m.boss && Math.max(...geo.plats.filter(p => p.ground).map(p => p.x2 - p.x1)) < 1700) err('no boss floor of 1700', { x: geo.w / 2, y: geo.groundY });
  if (m.boss && !geo.plats.some(p => !p.ground && !p.small)) err('boss map without a ledge to climb', { x: geo.w / 2, y: geo.groundY });
  // headroom: a walkable ledge closer than 100 over another walkable surface (overlapping by more than 60) clips heads
  for (const p of geo.plats) for (const q of geo.plats) { if (p === q || q.small || p.small || p.y <= q.y || p.y - q.y >= 100) continue; if (Math.min(p.x2, q.x2) - Math.max(p.x1, q.x1) > 60) tight.push({ msg: tag(q) + ' over ' + tag(p), ...at(q) }); }
  return { errs, tight };
}
