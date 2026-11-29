// Dynamic light. Spells, projectiles, blasts, crits and the map's own lamps throw coloured light onto the scene:
// every light is one soft quad drawn after the world in a pass blended as dst * (1 + light) (renderer.js
// `lit` batches), so lit walls, floors and faces brighten in the light's colour and darkness stays dark.
//   light(x, y, r, col, a)                 for this frame only (call it from an effect's draw)
//   flashLight(x, y, r, col, a, dur, follow) a light that blooms and fades by itself (impacts, blasts, level-ups)
//   pulse(x, y, col, strength)             the post pass's ring for a big spell (screen space, see renderer.js)
// The budget follows Settings > Quality; the dimmest/smallest lights are dropped first when it overflows.
import { G } from '../state.js';
import { SHAPES } from './fx.js';

const MAX = 72;
const frame = [], timed = [], pool = [];
let nf = 0;
const T4 = [0, 0, 0, 0];
const on = () => G.settings.lights !== false;
const cap = () => (G.settings.quality >= 1 ? 40 : 14);
const take = () => pool.pop() || {};
// white light doubles whatever it touches and blows it out; coloured light tints it. So the paler a light,
// the less strength it gets (physical and lightning flashes stay crisp instead of bleaching the screen).
const pale = (col) => 1 - 0.6 * Math.min(col[0], col[1], col[2]);

/** A light for this frame only. col = [r,g,b] (0..1), a = strength (1 doubles what it touches). */
export function light(x, y, r, col, a = 0.6) {
  a *= pale(col);
  if (!on() || nf >= MAX || a <= 0.01) return;
  const c = G.cam; if (x < c.x - r || x > c.x + c.viewW + r || y < c.y - r || y > c.y + c.viewH + r) return;
  let l = frame[nf]; if (!l) l = frame[nf] = {};
  nf++; l.x = x; l.y = y; l.r = r; l.c0 = col[0]; l.c1 = col[1]; l.c2 = col[2]; l.a = a;
}
/** A light that blooms and fades on its own over dur seconds. follow: an actor to ride on. */
export function flashLight(x, y, r, col, a = 0.9, dur = 0.25, follow = null) {
  a *= pale(col);
  if (!on() || a <= 0.01) return;
  if (timed.length >= MAX) { let k = 0; for (let i = 1; i < timed.length; i++) if (timed[i].a * timed[i].r < timed[k].a * timed[k].r) k = i; pool.push(timed[k]); timed[k] = timed[timed.length - 1]; timed.pop(); }
  const l = take(); l.x = x; l.y = y; l.r = r; l.c0 = col[0]; l.c1 = col[1]; l.c2 = col[2]; l.a = a; l.t = 0; l.dur = dur; l.follow = follow; l.oy = follow ? y - follow.cy : 0; l.ox = follow ? x - follow.x : 0;
  timed.push(l);
}
/** The post pass's shockwave for a big spell, at a world point. */
export function pulse(x, y, col, strength = 1) {
  if (G.settings.flashes === false) return;
  const c = G.cam, P = G.rd.post; P.pulseT = 0; P.pulseDur = 0.55; P.pulseS = Math.min(1.2, strength);
  P.pulse[0] = (x - c.x) / c.viewW; P.pulse[1] = 1 - (y - c.y) / c.viewH;       // (the post pass's uv has y up) P.pulseCol[0] = col[0]; P.pulseCol[1] = col[1]; P.pulseCol[2] = col[2];
}

export function tickLights(dt) {
  for (let i = timed.length - 1; i >= 0; i--) { const l = timed[i]; l.t += dt; if (l.t >= l.dur || (l.follow && l.follow.dead)) { pool.push(l); timed[i] = timed[timed.length - 1]; timed.pop(); } else if (l.follow) { l.x = l.follow.x + l.ox; l.y = l.follow.cy + l.oy; } }
  const P = G.rd && G.rd.post; if (P && P.pulseDur) { P.pulseT += dt; const u = P.pulseT / P.pulseDur; if (u >= 1) { P.pulse[3] = 0; P.pulseDur = 0; } else { P.pulse[2] = 0.04 + u * 0.75; P.pulse[3] = P.pulseS * (1 - u) * (1 - u); } }
}

// ---- pixel light. The map's own lamps, lit windows and the shadows under the figures are drawn the way the art is:
// flat steps of brightness with ordered-dither joins on a 2-unit grid, never an airbrushed gradient.
//   glow   a disc in four steps (a lamp's halo behind its lantern; the same disc, larger, in the light pass)
//   pool   the patch of floor a lamp lights (an ellipse in three steps)
//   shadow the contact shadow under a figure (a hard two-tone ellipse)
let PX = null;
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
function stepped(w, h, levels, edges, join = 0.09) {
  const c = new OffscreenCanvas(w, h), g = c.getContext('2d'), im = g.createImageData(w, h), cw = w >> 1, ch = h >> 1;
  for (let cy = 0; cy < ch; cy++) for (let cx = 0; cx < cw; cx++) {
    const d = Math.hypot((cx + 0.5) / cw * 2 - 1, (cy + 0.5) / ch * 2 - 1), t = (BAYER[(cx & 3) + (cy & 3) * 4] + 0.5) / 16;
    let i = 0; while (i < edges.length && d >= edges[i]) i++;
    if (i < edges.length && d > edges[i] - join && (d - (edges[i] - join)) / join > t) i++;          // the join between two steps is dithered
    const a = Math.round(255 * levels[i]);
    for (const [ox, oy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const k = ((cy * 2 + oy) * w + cx * 2 + ox) * 4; im.data[k] = im.data[k + 1] = im.data[k + 2] = 255; im.data[k + 3] = a; }
  }
  g.putImageData(im, 0, 0); return G.rd.atlas.addCanvas(c, 'keep');
}
export function pixelShapes() {
  if (PX) return PX;
  PX = { glow: stepped(192, 192, [1, 0.58, 0.32, 0.15, 0], [0.2, 0.44, 0.7, 0.97]), pool: stepped(192, 48, [1, 0.6, 0.3, 0], [0.34, 0.66, 0.97], 0.12) };
  { const c = new OffscreenCanvas(192, 56), g = c.getContext('2d'); g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.ellipse(96, 28, 95, 27, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(0,0,0,0.5)'; g.beginPath(); g.ellipse(96, 28, 70, 18, 0, 0, 7); g.fill();
    const im = g.getImageData(0, 0, 192, 56), d = im.data; for (let i = 3; i < d.length; i += 4) d[i] = d[i] > 110 ? 150 : d[i] > 38 ? 80 : 0; g.putImageData(im, 0, 0); PX.shadow = G.rd.atlas.addCanvas(c, 'keep'); }
  return PX;
}
/** A lamp's flicker: a few flat levels, a handful of changes a second (a flame in pixel art, not a sine wave). */
export const flicker = (l, t) => (l.soft ? 1 : 1 - 0.055 * (((Math.floor(t * 6 + l.seed * 5) * 7919) % 4) / 3));

const list = [];
/** Draw every light of the frame into the current (lit) batch, then forget the frame's lights. */
export function drawLights(rd, M) {
  if (!on()) { nf = 0; return; }
  const c = G.cam, x0 = c.x, x1 = c.x + c.viewW, y0 = c.y, y1 = c.y + c.viewH, t = G.time;
  list.length = 0;
  for (let i = 0; i < nf; i++) list.push(frame[i]);
  for (const l of timed) {
    const u = l.t / l.dur, k = u < 0.12 ? u / 0.12 : 1 - (u - 0.12) / 0.88;     // a fast bloom, a slower fall
    l.ka = l.a * k * k; if (l.ka > 0.01) list.push(l);
  }
  // the map's lamps, braziers and lit windows light what stands near them in flat steps (pixelShapes above): the
  // stepped disc around the flame on walls, props and faces, and a patch on the floor beneath it
  const S = M && M.scene;
  if (S && S.lights) { const P = pixelShapes(), soft = G.bossFight ? 0.5 : 1;
    for (const l of S.lights) {
      const R = l.R; if (l.x < x0 - R || l.x > x1 + R || l.y < y0 - R * 1.6 || l.y > y1 + R * 1.6) continue;
      const a = (l.soft ? 0.5 : 0.95) * flicker(l, t) * soft * pale(l.col); T4[0] = l.col[0]; T4[1] = l.col[1]; T4[2] = l.col[2]; T4[3] = a;
      rd.quad(P.glow, l.x - R, l.y - R, R * 2, R * 2, T4);
      if (l.gy != null) { const w = Math.max(70, R * 1.25 - (l.gy - l.y) * 0.25); T4[3] = a * 0.9; rd.quad(P.pool, l.x - w, l.gy - 5, w * 2, w * 0.5, T4); }
    } }
  // Lights multiply what they touch (dst * (1 + light)), so overlapping lights compound and a crowd of spells on one
  // spot bleaches it white. Lights that sit on top of a stronger one merge into it instead (max, plus a little), each
  // is capped, and a boss fight runs them softer still: the boss and its warnings must stay readable.
  for (const l of list) l._w = (l.ka ?? l.a) * l.r;
  list.sort((p, q) => q._w - p._w);
  const lim = cap(), soft = G.bossFight ? 0.5 : 1, kept = [];
  for (let i = 0; i < list.length && kept.length < lim; i++) {
    const l = list[i], r = Math.min(520, l.r); let a = Math.min(0.62, (l.ka ?? l.a)) * soft;
    if (l.x < x0 - r || l.x > x1 + r || l.y < y0 - r || l.y > y1 + r) continue;
    let merged = false;
    for (const k of kept) if (Math.hypot(k.x - l.x, k.y - l.y) < Math.min(k.r, r) * 0.7) { k.a = Math.min(0.72 * soft, k.a + a * 0.15); merged = true; break; }
    if (!merged) kept.push({ x: l.x, y: l.y, r, a, c0: l.c0, c1: l.c1, c2: l.c2 });
  }
  for (const l of kept) { T4[0] = l.c0; T4[1] = l.c1; T4[2] = l.c2; T4[3] = l.a; rd.quad(SHAPES.light, l.x - l.r, l.y - l.r, l.r * 2, l.r * 2, T4); }
  for (const l of timed) l.ka = undefined;
  nf = 0;
}
export function clearLights() { nf = 0; for (const l of timed) pool.push(l); timed.length = 0; const P = G.rd && G.rd.post; if (P) { P.pulse[3] = 0; P.pulseDur = 0; } }
