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
  // the map's lamps, braziers and lit windows: a gentle flickering pool on what stands near them
  const S = M && M.scene;
  if (S && S.lights) for (const l of S.lights) {
    if (l.x < x0 - l.r || l.x > x1 + l.r || l.y < y0 - l.r * 1.6 || l.y > y1 + l.r * 1.6) continue;
    const fl = l.soft ? 1 : 0.86 + 0.14 * Math.sin(t * 8.7 + l.seed) * Math.sin(t * 5.1 + l.seed * 2.3);
    if (!l._lt) l._lt = {}; const q = l._lt; q.x = l.x; q.y = l.y + 10; q.r = l.r * 1.7; q.c0 = l.col[0]; q.c1 = l.col[1]; q.c2 = l.col[2]; q.a = 0.32 * fl; list.push(q);
  }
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
