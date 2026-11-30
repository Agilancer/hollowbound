// Settings > Platform and wall lines (off by default): the map's collision geometry drawn over the art, straight from
// the data body.js walks on. Orange: whatever you stand on or bump into (ledges, ground, the sides of solid ground,
// the ends of the map). Blue: ropes and ladders. Purple: portals (the area in which Up takes you through).
import { G } from '../state.js';

const ORANGE = [1, 0.48, 0, 1], BLUE = [0.1, 0.65, 1, 1], PURPLE = [0.82, 0.2, 1, 1];
const PORTAL_RX = 62;                               // (game.js portalNear)
const EDGE = 30;                                    // (body.js keeps every body this far from the map's ends)

export function drawGeoLines(rd, M) {
  const geo = M.geo, cam = G.cam, x0 = cam.x - 60, x1 = cam.x + cam.viewW + 60, y0 = cam.y - 60, y1 = cam.y + cam.viewH + 60;
  const T = Math.max(3, 2 / cam.zoom), H = T / 2;   // 3 units thick, never under two screen pixels
  const hline = (a, b, y, c) => { if (b < x0 || a > x1 || y < y0 || y > y1) return; a = Math.max(a, x0); b = Math.min(b, x1); rd.rect(a - H, y - H, b - a + T, T, c); };
  const vline = (x, a, b, c) => { if (x < x0 || x > x1 || b < y0 || a > y1) return; a = Math.max(a, y0); b = Math.min(b, y1); rd.rect(x - H, a - H, T, b - a + T, c); };
  for (const p of M.portals) {
    if (p.hidden && !p.found) continue;
    const a = p.x - PORTAL_RX, b = p.x + PORTAL_RX, t = p.y - 110;
    hline(a, b, t, PURPLE); hline(a, b, p.y - T, PURPLE); vline(a, t, p.y - T, PURPLE); vline(b, t, p.y - T, PURPLE);
  }
  for (const r of geo.ropes) vline(r.x, r.y1, r.y2, BLUE);
  // the side of solid ground is a wall down to the solid ground that meets it there (wallClamp)
  const foot = (p, x) => { let y = geo.h; for (const q of geo.plats) if (q !== p && q.ground && x >= q.x1 && x <= q.x2 && q.y < y) y = q.y; return y; };
  for (const p of geo.plats) {
    hline(p.x1, p.x2, p.y, ORANGE);
    if (!p.ground) continue;
    for (const [x, d] of [[p.x1, -2], [p.x2, 2]]) { if (x < x0 || x > x1 || x + d < EDGE || x + d > geo.w - EDGE) continue; const y = foot(p, x + d); if (y > p.y) vline(x, p.y, y, ORANGE); }
  }
  vline(EDGE, Math.min(0, y0), geo.h, ORANGE); vline(geo.w - EDGE, Math.min(0, y0), geo.h, ORANGE);
}
