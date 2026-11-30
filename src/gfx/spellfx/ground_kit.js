// The ground family's shared pieces: its materials and textures, things thrusting up out of the floor, the pool of
// things left stuck in it, a cast's context on its foothold.
import { G, clamp, S, pal, spr, seeded, easeOut, fx, groundAt, onPlat } from './kit.js';
import { defShape } from './shapes.js';

export const ROCK = [0.5, 0.44, 0.38], BONE = [0.9, 0.86, 0.74], IRON = [0.86, 0.83, 0.77], INK2 = [0.06, 0.04, 0.09];
export const WIND = { lit: [0.95, 0.94, 0.88], body: [0.7, 0.68, 0.62], deep: [0.36, 0.33, 0.29] };
export const GHOST = { lit: [0.86, 1, 0.95], body: [0.42, 0.95, 0.82], deep: [0.08, 0.42, 0.4] };
const TAU = Math.PI * 2, g255 = (v, a = 1) => `rgba(${v},${v},${v},${a})`;

// a crisp disc with a darkened limb (suns, beads); a cratered moon lit from the upper left; a land mine; a ghost
defShape('gr_disc', 96, 96, (g) => { const r = g.createRadialGradient(48, 48, 8, 48, 48, 46); r.addColorStop(0, '#fff'); r.addColorStop(0.7, g255(240)); r.addColorStop(1, g255(170)); g.fillStyle = r; g.beginPath(); g.arc(48, 48, 46, 0, TAU); g.fill(); });
defShape('gr_moon', 96, 96, (g) => {
  g.beginPath(); g.arc(48, 48, 45, 0, TAU); g.fillStyle = g255(236); g.fill(); g.save(); g.clip();
  for (const [x, y, r] of [[30, 34, 11], [58, 26, 7], [62, 58, 14], [34, 66, 8], [76, 40, 5], [46, 48, 4]]) { g.fillStyle = g255(178); g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.fillStyle = g255(215); g.beginPath(); g.arc(x + r * 0.2, y + r * 0.22, r * 0.8, 0, TAU); g.fill(); }
  const sh = g.createRadialGradient(30, 28, 20, 48, 48, 62); sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(0.7, 'rgba(0,0,0,0.1)'); sh.addColorStop(1, 'rgba(0,0,10,0.6)'); g.fillStyle = sh; g.fillRect(0, 0, 96, 96); g.restore();
  g.strokeStyle = 'rgba(10,8,14,0.7)'; g.lineWidth = 1.5; g.beginPath(); g.arc(48, 48, 45, 0, TAU); g.stroke();
});
defShape('gr_mine', 64, 32, (g) => {
  g.fillStyle = g255(96); g.strokeStyle = 'rgba(10,8,14,0.95)'; g.lineWidth = 2; g.beginPath(); g.moveTo(3, 30); g.quadraticCurveTo(6, 12, 22, 10); g.lineTo(42, 10); g.quadraticCurveTo(58, 12, 61, 30); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = g255(150); g.beginPath(); g.moveTo(8, 22); g.quadraticCurveTo(12, 13, 24, 12); g.lineTo(34, 12); g.quadraticCurveTo(20, 15, 14, 24); g.closePath(); g.fill();
  g.fillStyle = g255(60); g.fillRect(4, 25, 56, 5); g.fillStyle = g255(190); for (const x of [12, 24, 40, 52]) { g.beginPath(); g.arc(x, 27.5, 1.6, 0, TAU); g.fill(); }
  g.fillStyle = g255(70); g.strokeStyle = 'rgba(10,8,14,0.95)'; g.beginPath(); g.rect(27, 3, 10, 8); g.fill(); g.stroke();
});
defShape('gr_ghost', 64, 96, (g) => {      // a shrouded head and shoulders trailing off into rags (drawn diving: head first)
  g.fillStyle = g255(235); g.beginPath(); g.moveTo(32, 3); g.bezierCurveTo(50, 3, 54, 22, 50, 36); g.bezierCurveTo(62, 46, 58, 66, 52, 92); g.lineTo(44, 74); g.lineTo(38, 94); g.lineTo(31, 76); g.lineTo(24, 93); g.lineTo(19, 72); g.lineTo(10, 88); g.bezierCurveTo(4, 64, 2, 46, 14, 36); g.bezierCurveTo(10, 22, 14, 3, 32, 3); g.fill();
  g.globalCompositeOperation = 'source-atop'; const sh = g.createLinearGradient(0, 30, 0, 96); sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,0.75)'); g.fillStyle = sh; g.fillRect(0, 0, 64, 96);
  g.globalCompositeOperation = 'source-over'; g.fillStyle = 'rgba(8,6,14,0.95)'; g.beginPath(); g.ellipse(25, 20, 4.5, 6, 0.2, 0, TAU); g.ellipse(40, 20, 4.5, 6, -0.2, 0, TAU); g.fill(); g.beginPath(); g.ellipse(32.5, 31, 3.5, 5, 0, 0, TAU); g.fill();
});

/** A cast's place on its foothold. o: the spawn's options (x, y, r, ry, el). */
export function ctxOf(o, T) {
  const gp = groundAt(o.x, o.y, 240), gy = gp ? gp.y : o.y + 46;
  return { x: o.x, y: o.y, r: o.r, ry: o.ry || o.r * 0.7, gp, gy, fit: gp ? onPlat(gp, o.x, o.r) : null, W: T.W, pl: pal(o.el), el: o.el, T, o, f: (T.owner && T.owner.face) || 1 };
}

/** Things thrusting up out of the floor across [x - hw, x + hw]: the middle first, leaning outward, a small overshoot,
 *  a hold, sinking back. o: { sh, n, h, w, lean, col, add, a, rim (a glow colour behind each), glint, life, layer,
 *  spread (seconds from the middle to the edge), prof(d 0..1) -> height share, bury (share of the piece under the floor) } */
export function spikesUp(x, gy, hw, o = {}) {
  const R = seeded(((x * 7 + gy) | 0) + 1), n = o.n || Math.max(3, Math.round(hw / 22)), sh = o.sh || S.spike, col = o.col || ROCK, H = o.h || 110, life = o.life || 1, sp = [], bury = o.bury || 0;
  for (let i = 0; i < n; i++) { const u = n > 1 ? i / (n - 1) * 2 - 1 : 0, d = Math.abs(u), k = o.prof ? o.prof(d) : 1 - 0.55 * d; if (k <= 0) continue; sp.push({ x: x + u * hw * 0.92 + (R() - 0.5) * 10, h: H * k * (0.75 + 0.5 * R()), w: (o.w || 30) * (0.8 + 0.4 * R()), lean: u * (o.lean ?? 0.3) + (R() - 0.5) * 0.12, t0: d * (o.spread ?? 0.1) + R() * 0.02 }); }
  return fx({ life, layer: o.layer, paint(rd, e) {
    for (const s of sp) {
      const t = e.t - s.t0; if (t < 0) continue;
      const up = t < 0.07 ? easeOut(t / 0.07) * 1.12 : t < 0.13 ? 1.12 - 0.12 * (t - 0.07) / 0.06 : 1, dn = clamp((life - e.t) / (life * 0.3), 0, 1), h = s.h * up * dn; if (h < 3) continue;
      const hh = h * (1 + bury), off = h * 0.5 - hh * bury * 0.5, cx = s.x + Math.sin(s.lean) * off, cy = gy + 3 - Math.cos(s.lean) * off;
      if (o.rim) spr(rd, sh, cx, cy, s.w + 8, hh + 9, s.lean, o.rim, 0.6 * dn, 1);
      spr(rd, sh, cx, cy, s.w, hh, s.lean, col, o.a ?? 1, o.add ?? 0);
      if (o.glint && t < 0.22) spr(rd, S.streak, cx, cy, h * 0.9, 4, s.lean - Math.PI / 2, o.glint, 1 - t * 4.5, 1);
    } } });
}

// Things left stuck in the floor (arrows, spears, blades, axes): one effect draws them all, so a volley costs one.
const ST = { list: [], frame: -9, fx: null };
/** Leave a piece stuck with its tip at (x, y), having flown along the angle th. Sprites that point right: (w = length,
 *  h); sprites with the tip up (blades): pass up: true and (w, h = length). o: { life, add, wob, bury, up, a } */
export function stick(sh, x, y, w, h, th, col, o = {}) {
  if (!sh) return;
  if (G.frame - ST.frame > 3) { ST.list.length = 0; ST.fx = null; }
  if (ST.list.length >= 46) ST.list.shift();
  ST.list.push({ sh, x, y, w, h, th, col, t: 0, life: o.life ?? 1.3, add: o.add || 0, wob: o.wob ?? 0.1, up: !!o.up, bury: o.bury ?? 7, a: o.a ?? 1 });
  if (ST.fx) return;
  ST.frame = G.frame;
  ST.fx = fx({ life: 1e9, layer: 'mid',
    tick(e, dt) { ST.frame = G.frame; for (let i = ST.list.length - 1; i >= 0; i--) { const s = ST.list[i]; s.t += dt; if (s.t >= s.life) ST.list.splice(i, 1); } if (!ST.list.length) { ST.fx = null; return false; } },
    paint(rd) { for (const s of ST.list) { const a = Math.min(1, (s.life - s.t) * 3.3) * s.a, th = s.th + Math.sin(s.t * 40) * s.wob * Math.max(0, 1 - s.t * 5), L = (s.up ? s.h : s.w) * 0.5 - s.bury; spr(rd, s.sh, s.x - Math.cos(th) * L, s.y - Math.sin(th) * L, s.w, s.h, s.up ? th + Math.PI / 2 : th, s.col, a, s.add); } } });
}
