// The Dragoon's Sky Lances (after Velscour's sigs/dragoon.js and gfx/lancefx.js, and then some): every strike forges a lance
// of light that hangs BEHIND his back, four to a side, fanned like a dragon's wings and joined by a web of light. At
// eight the wings flare, the lances leave for the sky one after another, and HEAVEN'S RAIN brings them down as great
// lances in every leap's colours: a line of light marks each one's path, it falls point first, stands shivering in the
// ground, flings two smaller spears that stick and burst in blue fire, and at the end all of them break up into light.
// The lance is a 3D mesh (`skylance`, gfx/meshes3d.js) in a cell like every other model; the painted `lance` is the fallback.
// The rules (what is hit, for how much, when) stay in game/sigs.js: this file only moves and draws.
import { G, rnd, clamp } from '../state.js';
import { SHAPES } from '../gfx/fx.js';
import { spr, loud } from './effects.js';
import { drawMesh } from '../gfx/fx3d.js';
import { light, flashLight } from '../gfx/light.js';

const TAU = Math.PI * 2, UP = -Math.PI / 2, MAX = 8, WHITE = [1, 1, 1];
const hex = (h) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
/** A lance's colours from its light: `tint` on the steel, `glow` from within, `g` the light it throws, `c` its hot core. */
const style = (glow, core) => { const g = hex(glow), c = hex(core); return { g, c, tint: [0.3 + g[0] * 0.8, 0.3 + g[1] * 0.8, 0.3 + g[2] * 0.8], glow: [g[0] * 0.4, g[1] * 0.4, g[2] * 0.4] }; };
export const SKY = style('#6aa8ff', '#e8f4ff');
/** The leaps' colours (Velscour's lancefx.js STYLES), one to a falling lance. */
export const LEAPS = [['#6cc8ff', '#f0fbff'], ['#8aa8ff', '#ffffff'], ['#ff8018', '#fff0a0'], ['#c8eaff', '#ffffff'], ['#ff5010', '#fff4c0'], ['#c060ff', '#ffe8ff'],
  ['#7ab0ff', '#ffffff'], ['#ff3818', '#ffe070'], ['#50f0b8', '#f0fff8'], ['#b0d8ff', '#ffffff'], ['#ff9a38', '#fff6b0'], ['#ff5830', '#fff2bc']].map(([g, c]) => style(g, c));
export const leapStyle = (i) => LEAPS[((i % LEAPS.length) + LEAPS.length) % LEAPS.length];
const seen = (x) => Math.abs(x - G.cam.cx) < G.cam.viewW;
const glowS = (rd, x, y, w, h, rot, c, a) => spr(rd, SHAPES.glow, x, y, w, h, rot, [c[0], c[1], c[2], a], 1);
const line = (rd, x0, y0, x1, y1, w, c, a) => { const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy); if (l > 1) spr(rd, SHAPES.ribbon, (x0 + x1) / 2, (y0 + y1) / 2, l + 1, w, Math.atan2(dy, dx), [c[0], c[1], c[2], a], 1); };

const LO = {}, ROT = [0, 0, 0], FL = [1, 1, 1, 0];
/**
 * One lance, pointing along `ang` (screen radians). (x, y) is its butt, or with at: 'tip' its point, 'mid' its middle.
 * o: { roll (about its own axis), alpha, flash 0..1 (white-hot), bloom, floor (a world y: nothing is drawn below it) }
 */
export function drawLance(rd, x, y, ang, len, st, o = LO) {
  const k = len / 2, f = o.at === 'tip' ? -1 : o.at === 'mid' ? 0 : 1, cx = x + Math.cos(ang) * k * f, cy = y + Math.sin(ang) * k * f, al = o.alpha ?? 1;
  if (al <= 0.02 || len < 6) return true;
  ROT[2] = o.roll || 0; FL[3] = o.flash || 0;
  if (drawMesh(rd, 'skylance', cx, cy, { scale: k, yaw: Math.PI / 2, tilt: 0, ang, rot: ROT, tint: st.tint, glow: st.glow, alpha: al, flash: FL[3] > 0.01 ? FL : null, bloom: o.bloom, floor: o.floor != null ? o.floor - cy : undefined })) return true;
  if (o.floor != null && cy + Math.sin(ang) * k > o.floor) { const cut = (o.floor - (cy - Math.sin(ang) * k)) / Math.max(1, Math.sin(ang) * len), l2 = len * clamp(cut, 0, 1); spr(rd, SHAPES.lance, cx - Math.cos(ang) * (len - l2) / 2, cy - Math.sin(ang) * (len - l2) / 2, l2, len * 0.11, ang, [st.tint[0], st.tint[1], st.tint[2], al], 0.3); return false; }
  spr(rd, SHAPES.lance, cx, cy, len, len * 0.125, ang, [Math.min(1, st.tint[0]), Math.min(1, st.tint[1]), Math.min(1, st.tint[2]), al], 0.3);
  return false;
}

// ------------------------------------------------------------------ the wings behind his back
/** Where lance i hangs: its angle and length. `sp` opens the fan, `lean` tips all of it. */
function slot(i, sp, lean, t) {
  const side = i & 1 ? 1 : -1, k = i >> 1;
  return { ang: UP + lean + side * (0.3 + 0.31 * k) * sp + Math.sin(t * 1.8 + i * 1.7) * 0.03, len: 124 - k * 12, side, k };
}
const root = (a, s) => [a.x - (s.fx ?? a.face) * 13, a.cy - 12 + (a.body.sy || 0)];
/** A lance was forged: it flashes into being in its place. */
export function forge(a, s, i) {
  (s.born || (s.born = []))[i] = G.time; s.flash = 1;
  if (loud(a) !== 1 || !seen(a.x)) return;
  const [bx, by] = root(a, s), q = slot(i, s.sp || 1, s.lean || 0, G.time), tx = bx + Math.cos(q.ang) * q.len, ty = by + Math.sin(q.ang) * q.len;
  G.parts.burst(tx, ty, 6, { shape: 'spark', speed: 190, life: 0.3, size: 13, col: SKY.c, orient: true, drag: 3, front: false });
  for (let j = 0; j < 5; j++) { const u = rnd(0.2, 1); G.parts.add({ shape: 'glow', x: bx + Math.cos(q.ang) * q.len * u, y: by + Math.sin(q.ang) * q.len * u, vx: rnd(-20, 20), vy: -rnd(20, 70), life: rnd(0.3, 0.55), size: rnd(8, 14), size2: 2, col: SKY.g, a: 0.8, front: false }); }
  flashLight(tx, ty, 120, SKY.g, 0.5, 0.2);
}
/** The wings' own motion: they sweep back as he runs, fold as he rises, flare as he falls, and swing across when he turns. */
export function wingTick(a, s, dt) {
  const b = a.body, air = !b.ground && !b.rope, q = Math.min(1, dt * 9), full = s.n >= MAX - 0.001;
  const sp = (air ? (b.vy < 0 ? 0.74 : 1.2) : 0.92) + 0.1 * Math.min(1, s.n / MAX) + (full ? 0.05 * Math.sin(G.time * 5) : 0), lean = -a.face * (0.1 + clamp(Math.abs(b.vx) / 900, 0, 0.22));
  s.sp = (s.sp ?? sp) + (sp - (s.sp ?? sp)) * q; s.lean = (s.lean ?? lean) + (lean - (s.lean ?? lean)) * q; s.fx = (s.fx ?? a.face) + (a.face - (s.fx ?? a.face)) * Math.min(1, dt * 12);
  s.flash = Math.max(0, (s.flash || 0) - dt * 2.4); if (s.launch > 0) s.launch -= dt;
  if (full && loud(a) === 1 && seen(a.x) && !(s.launch > 0) && Math.random() < dt * 14) {      // charged: light runs off the points
    const [bx, by] = root(a, s), z = slot((Math.random() * MAX) | 0, s.sp, s.lean, G.time);
    G.parts.add({ shape: 'spark', x: bx + Math.cos(z.ang) * z.len, y: by + Math.sin(z.ang) * z.len, vx: Math.cos(z.ang) * rnd(60, 160), vy: Math.sin(z.ang) * rnd(60, 160) - 30, life: rnd(0.25, 0.45), size: rnd(9, 15), col: Math.random() < 0.5 ? SKY.c : SKY.g, orient: true, drag: 2, front: false });
  }
}
/** The wings, drawn in the layer behind the actors (sigs.js `back`). */
export function drawWings(rd, a, s) {
  if (s.launch > 0) return;
  const t = G.time, n = Math.floor(s.n + 0.001), frac = n < MAX ? s.n - n : 0, [bx, by] = root(a, s), sp = s.sp ?? 1, lean = s.lean ?? 0, full = n >= MAX, L = loud(a), born = s.born || [];
  const pulse = full ? 0.5 + 0.5 * Math.sin(t * 7) : 0, tips = [];
  if (n) { const r = 150 + n * 20; glowS(rd, bx, by - 30, r, r * 0.95, 0, SKY.g, (0.1 + n * 0.028 + pulse * 0.08) * L); light(bx, by - 30, 170, SKY.g, (0.08 + n * 0.03) * L); }
  // the outer lances first, so each inner one lies over its neighbour like a pinion
  for (let k = 3; k >= 0; k--) for (let h = 0; h < 2; h++) {
    const i = k * 2 + h, q = slot(i, sp, lean, t), dx = Math.cos(q.ang), dy = Math.sin(q.ang);
    if (i >= n) {      // not forged yet: a ghost of where it will hang; the next one gathers as the measure fills
      const g = i === n ? frac : 0, len = q.len * (0.55 + 0.45 * g);
      line(rd, bx + dx * 30, by + dy * 30, bx + dx * len, by + dy * len, 2.5 + 3 * g, g ? SKY.g : [0.45, 0.52, 0.7], (0.1 + 0.45 * g) * L);
      if (g > 0.05) glowS(rd, bx + dx * len, by + dy * len, 14 + 12 * g, 14 + 12 * g, 0, SKY.c, 0.5 * g * L);
      continue;
    }
    const age = t - (born[i] ?? -9), gr = age < 0.3 ? age / 0.3 : 1, len = q.len * (0.35 + 0.65 * (1 - (1 - gr) * (1 - gr)) + (gr < 1 ? 0.12 * Math.sin(gr * Math.PI) : 0)), tx = bx + dx * len, ty = by + dy * len;
    tips[i] = [tx, ty, dx, dy, len];
    glowS(rd, bx + dx * len * 0.55, by + dy * len * 0.55, len * 1.15, 26 + pulse * 8, q.ang, SKY.g, (0.22 + 0.1 * pulse) * L);      // the halo along the shaft
    drawLance(rd, bx + dx * 8, by + dy * 8, q.ang, len - 8, SKY, { roll: Math.sin(t * 1.3 + i) * 0.5, flash: Math.max(gr < 1 ? 1 - gr : 0, (s.flash || 0) * 0.15, pulse * 0.12), bloom: 0.08 + 0.14 * pulse });
    const tg = 20 + 5 * Math.sin(t * 6 + i) + pulse * 10; glowS(rd, tx - dx * len * 0.18, ty - dy * len * 0.18, tg * 1.8, tg * 1.8, 0, SKY.g, 0.4 * L); glowS(rd, tx - dx * 4, ty - dy * 4, tg * 0.45, tg * 0.45, 0, WHITE, 0.55 * L);
    const f = (t * 0.9 + i * 0.37) % 1, m = 20 + (len - 44) * f; glowS(rd, bx + dx * m, by + dy * m, 11, 11, 0, SKY.c, Math.sin(f * Math.PI) * 0.85 * L);      // a mote of light climbing the shaft
    if (gr < 1) spr(rd, SHAPES.star, tx, ty, 60 * (1 - gr) + 14, 60 * (1 - gr) + 14, t * 3, [1, 1, 1, (1 - gr) * L], 1);
  }
  // the web between neighbours: three threads a gap, fainter toward the root, so the fan reads as a wing of light
  for (let i = 0; i + 2 < MAX; i++) { const p = tips[i], q = tips[i + 2]; if (!p || !q) continue; for (let j = 0; j < 3; j++) { const u = 0.96 - j * 0.24, v = u - 0.05; line(rd, bx + p[2] * p[4] * u, by + p[3] * p[4] * u, bx + q[2] * q[4] * v, by + q[3] * q[4] * v, 4 - j, SKY.g, (0.5 - j * 0.12 + pulse * 0.12) * L); } }
  if (tips[0] && tips[1]) line(rd, tips[0][0] - tips[0][2] * 26, tips[0][1] - tips[0][3] * 26, tips[1][0] - tips[1][2] * 26, tips[1][1] - tips[1][3] * 26, 3, SKY.g, 0.3 * L);
}

// ------------------------------------------------------------------ the launch
/** HEAVEN'S RAIN begins: the wings flare wide, then lance after lance turns its point to the sky and is gone, a streak behind it. */
export function launchWings(a, s) {
  s.launch = 0.8; if (!seen(a.x)) return;
  const L = loud(a), sp0 = s.sp ?? 1, lean0 = s.lean ?? 0, e = { t: 0, back: true }, DUR = 0.8, FLARE = 0.2, order = [0, 1, 2, 3, 4, 5, 6, 7];
  if (L === 1) { flashLight(a.x, a.cy - 20, 320, SKY.g, 0.9, 0.3, a); G.parts.burst(a.x, a.y - 6, 16, { shape: 'glow', speed: 260, life: 0.45, size: 16, size2: 3, col: SKY.g, dir: 0, arc: TAU, front: false }); }
  e.upd = (dt) => {
    e.t += dt;
    if (L === 1 && e.t > FLARE && e.t < 0.6) for (let j = 0; j < 2; j++) G.parts.add({ shape: 'spark', x: a.x + rnd(-50, 50), y: a.cy + rnd(-90, 40), vy: -rnd(700, 1200), life: 0.3, size: rnd(12, 20), col: j ? SKY.g : WHITE, orient: true, rot: UP, front: false });
    return e.t < DUR && !a.dead;
  };
  e.draw = (rd) => {
    const t = e.t, fl = Math.min(1, t / FLARE), ease = 1 - (1 - fl) * (1 - fl), [bx, by] = root(a, s), sp = sp0 + 0.42 * ease, top = G.cam.cy - G.cam.viewH;
    glowS(rd, bx, by - 30, 300 + 160 * ease, 280 + 140 * ease, 0, SKY.g, 0.4 * Math.max(0, 1 - t / 0.55) * L);
    if (t > FLARE) { const u = (t - FLARE) / (DUR - FLARE); spr(rd, SHAPES.pillar, a.x, a.y - 360, 150 * (1 - u * 0.6), 720, 0, [SKY.g[0], SKY.g[1], SKY.g[2], 0.55 * (1 - u) * L], 1); spr(rd, SHAPES.ring, a.x, a.y - 4, 120 + 360 * u, 22 + 30 * u, 0, [SKY.c[0], SKY.c[1], SKY.c[2], (1 - u) * 0.8 * L], 1); }
    for (const i of order) {
      const q = slot(i, sp, lean0, G.time), go = t - FLARE - (3 - q.k) * 0.045 - (i & 1) * 0.02;
      if (go <= 0) { const dx = Math.cos(q.ang), dy = Math.sin(q.ang), sh = Math.sin(t * 90 + i) * 1.5 * fl; glowS(rd, bx + dx * q.len * 0.55, by + dy * q.len * 0.55, q.len * 1.2, 34, q.ang, SKY.g, 0.45 * L); drawLance(rd, bx + dx * 8 + sh, by + dy * 8, q.ang, q.len - 8, SKY, { flash: 0.15 + 0.45 * fl, bloom: 0.3 }); continue; }
      // it swings its point to the sky and goes, faster and faster
      const turn = Math.min(1, go / 0.09), ang = q.ang + (UP + q.side * 0.05 - q.ang) * turn, d = 8 + 260 * go + 3800 * go * go, x = bx + Math.cos(q.ang) * 20 * (1 - turn) + Math.cos(ang) * d + q.side * q.k * 9 * turn, y = by + Math.sin(ang) * d;
      if (y - q.len > top - 200) { const tl = Math.min(d, 420 + 900 * go); line(rd, x, y, x - Math.cos(ang) * tl, y - Math.sin(ang) * tl, 12, SKY.g, 0.55 * L); line(rd, x, y, x - Math.cos(ang) * tl * 0.6, y - Math.sin(ang) * tl * 0.6, 4, WHITE, 0.8 * L); drawLance(rd, x, y, ang, q.len, SKY, { flash: 0.3, bloom: 0.4, roll: go * 14 }); glowS(rd, x + Math.cos(ang) * q.len, y + Math.sin(ang) * q.len, 46, 46, 0, WHITE, 0.8 * L); }
    }
  };
  G.effects.push(e);
}

// ------------------------------------------------------------------ the rain
const blueFire = (x, y, n, r, st) => { for (let i = 0; i < n; i++) { const a = rnd(0, TAU), d = rnd(0, r); G.parts.add({ shape: 'glow', x: x + Math.cos(a) * d, y: y + Math.sin(a) * d * 0.4, vx: Math.cos(a) * rnd(20, 90), vy: -rnd(90, 300), life: rnd(0.35, 0.7), size: rnd(12, 24), size2: 3, col: i % 3 ? st.g : i % 2 ? st.c : [0.23, 0.42, 1] }); } };
/**
 * One great sky lance. o: { owner, x, y (the ground it strikes), i (which of the eight), delay, face, until (seconds from
 * now when all of them break up), onLand() }. It falls on a slant from high on the Dragoon's side, point first.
 */
export function skyLance(o) {
  const st = leapStyle(o.i), L = loud(o.owner), FALL = 0.34, LEN = 236, H = 760, sx = o.x - o.face * rnd(250, 330), sy = o.y - H, ang = Math.atan2(o.y - sy, o.x - sx), dx = Math.cos(ang), dy = Math.sin(ang);
  const e = { t: -o.delay, landed: false, life: Math.max(FALL + 0.5, o.until - o.delay), gone: false }, roll0 = rnd(0, TAU), DIE = 0.3;
  const at = (k) => { const q = k * k * 0.45 + k * 0.55; return [sx + (o.x - sx) * q, sy + (o.y - sy) * q]; };
  e.upd = (dt) => {
    e.t += dt; if (e.t < 0) return true;
    if (!e.landed) {
      if (e.t < FALL) { if (L === 1 && seen(o.x)) { const [x, y] = at(Math.max(0, e.t / FALL - 0.08)); for (let j = 0; j < 2; j++) G.parts.add({ shape: j ? 'glow' : 'spark', x: x + rnd(-8, 8), y: y + rnd(-8, 8), vx: -dx * rnd(40, 160), vy: -dy * rnd(40, 160), life: rnd(0.2, 0.4), size: rnd(10, 18), size2: 2, col: j ? st.g : st.c, orient: !j, rot: ang }); } return true; }
      e.landed = true; o.onLand && o.onLand();
      if (seen(o.x)) {
        flashLight(o.x, o.y - 20, 300, st.g, 0.95 * L, 0.3);
        if (L === 1) {
          G.parts.burst(o.x, o.y - 4, 14, { shape: 'shard', speed: 420, life: 0.55, size: 11, col: st.c, g: 1100, dir: UP, arc: 2.4, orient: true });
          G.parts.burst(o.x, o.y - 4, 10, { shape: 'spark', speed: 520, life: 0.3, size: 18, col: st.g, dir: UP, arc: 2.9, orient: true, drag: 2 });
          for (let j = 0; j < 5; j++) G.parts.add({ shape: 'spark', x: o.x + rnd(-14, 14), y: o.y - 10, vy: -rnd(700, 1250), life: 0.32, size: rnd(14, 22), col: j % 2 ? WHITE : st.g, orient: true, rot: UP });
          blueFire(o.x, o.y - 4, 10, 46, st);
          for (let j = 0; j < 5; j++) G.parts.add({ shape: 'smoke', x: o.x + rnd(-40, 40), y: o.y - 6, vx: rnd(-90, 90), vy: -rnd(10, 50), life: rnd(0.5, 0.9), size: 26, size2: 60, col: [0.2, 0.22, 0.3], add: 0, a: 0.35, drag: 2 });
        }
      }
    }
    if (!e.gone && e.t >= e.life - DIE) {      // the end: it breaks up into light, from the butt down
      e.gone = true;
      if (L === 1 && seen(o.x)) for (let j = 0; j < 12; j++) { const u = rnd(0.12, 1) * LEN * 0.88; G.parts.add({ shape: j % 3 ? 'glow' : 'spark', x: o.x - dx * u + rnd(-6, 6), y: o.y - dy * u + rnd(-6, 6), vx: rnd(-50, 50), vy: -rnd(60, 260), life: rnd(0.35, 0.7), size: rnd(9, 17), size2: 2, col: j % 2 ? st.g : st.c, orient: j % 3 === 0, rot: UP }); }
    }
    return e.t < e.life;
  };
  e.draw = (rd) => {
    if (!seen(o.x)) return;
    if (e.t < 0) {      // the sky answers first: a thread of light down its path and a mark where it will strike
      const w = clamp(1 + e.t / 0.3, 0, 1); if (w <= 0) return;
      line(rd, sx, sy, o.x, o.y, 3 + 5 * w, st.g, 0.3 * w * w * L); spr(rd, SHAPES.ring, o.x, o.y - 3, 150 - 90 * w, 20 - 8 * w, 0, [st.g[0], st.g[1], st.g[2], 0.7 * w * L], 1);
      return;
    }
    if (!e.landed) {
      const k = Math.min(1, e.t / FALL), [x, y] = at(k);
      for (let j = 3; j >= 1; j--) { const [qx, qy] = at(Math.max(0, k - j * 0.09)); line(rd, x - dx * LEN * 0.7, y - dy * LEN * 0.7, qx - dx * LEN, qy - dy * LEN, 22 - j * 5, st.g, 0.5 / (j + 1) * L); }      // afterimages back along its path
      line(rd, x - dx * LEN, y - dy * LEN, x - dx * LEN * 2.2, y - dy * LEN * 2.2, 5, st.c, 0.5 * L);
      spr(rd, SHAPES.shadow, o.x, o.y - 2, 30 + 60 * k, 14, 0, [1, 1, 1, 0.45 * k], 0);
      glowS(rd, x - dx * LEN * 0.5, y - dy * LEN * 0.5, LEN * 1.25, 60, ang, st.g, 0.3 * L);
      drawLance(rd, x, y, ang, LEN, st, { at: 'tip', roll: roll0 + e.t * 9, bloom: 0.15 });
      glowS(rd, x - dx * 24, y - dy * 24, 80, 80, 0, st.g, 0.6 * L); glowS(rd, x - dx * 4, y - dy * 4, 22, 22, 0, WHITE, 0.7 * L);
      light(x, y, 220, st.g, 0.5 * L);
      return;
    }
    // standing in the ground, its point buried: a shiver, a light down the shaft, the crater's ring, then it comes apart
    const lt = e.t - FALL, out = clamp((e.life - e.t) / DIE, 0, 1), sh = Math.sin(lt * 75) * 0.05 * Math.max(0, 1 - lt * 3.2), a2 = ang + sh, ddx = Math.cos(a2), ddy = Math.sin(a2), bury = 30;
    const hit = Math.max(0, 1 - lt / 0.28);
    if (hit > 0) { spr(rd, SHAPES.pillar, o.x, o.y - 330, 70 * hit + 14, 660, 0, [st.g[0], st.g[1], st.g[2], 0.75 * hit * L], 1); spr(rd, SHAPES.ring, o.x, o.y - 4, 60 + 300 * (1 - hit), 16 + 34 * (1 - hit), 0, [st.c[0], st.c[1], st.c[2], hit * L], 1); spr(rd, SHAPES.star, o.x, o.y - 8, 110 * hit, 110 * hit, 0.4, [st.c[0], st.c[1], st.c[2], hit * 0.8 * L], 1); }
    glowS(rd, o.x, o.y - 6, 120, 30, 0, st.g, (0.45 + 0.15 * Math.sin(lt * 9)) * out * L);
    glowS(rd, o.x - ddx * LEN * 0.42, o.y - ddy * LEN * 0.42, LEN, 44, a2, st.g, 0.2 * out * L);
    drawLance(rd, o.x + ddx * bury, o.y + ddy * bury, a2, LEN, st, { at: 'tip', roll: roll0 + FALL * 9, alpha: out, floor: o.y + 1, flash: Math.max(hit * 0.5, (1 - out) * 0.8), bloom: 0.1 + 0.4 * (1 - out) });
    const f = (lt * 1.6 + o.i * 0.3) % 1; glowS(rd, o.x - ddx * LEN * 0.8 * (1 - f), o.y - ddy * LEN * 0.8 * (1 - f), 16, 16, 0, st.c, Math.sin(f * Math.PI) * 0.8 * out * L);
    light(o.x, o.y - 40, 160, st.g, 0.3 * out * L);
  };
  G.effects.push(e);
  return e;
}
/**
 * A smaller spear flung out of a crater: it arcs out point first, sticks fast, burns hotter, and bursts (onBurst).
 * o: { owner, x0, y0 (the crater), x, y (where it sticks), si (its colours), onBurst() }
 */
export function splinter(o) {
  const st = leapStyle(o.si), L = loud(o.owner), FLY = 0.36, STICK = 0.42, LEN = 92, Hh = rnd(110, 150), e = { t: 0, ang: 0, x: o.x0, y: o.y0, landed: false }, roll = rnd(0, TAU);
  const at = (k) => [o.x0 + (o.x - o.x0) * k, o.y0 - 10 * (1 - k) + (o.y - o.y0) * k - Hh * 4 * k * (1 - k)];
  const aim = (k) => { const [x, y] = at(k), [nx, ny] = at(Math.min(1, k + 0.03)); e.x = x; e.y = y; e.ang = Math.atan2(ny - y, nx - x); };
  aim(0);
  e.upd = (dt) => {
    e.t += dt;
    if (e.t < FLY) { aim(Math.min(0.97, e.t / FLY)); if (L === 1 && Math.random() < 0.7) G.parts.add({ shape: 'glow', x: e.x, y: e.y, life: 0.28, size: 12, size2: 2, col: st.g, a: 0.8 }); return true; }
    if (!e.landed) { e.landed = true; aim(0.97); e.x = o.x; e.y = o.y; if (L === 1 && seen(o.x)) G.parts.burst(o.x, o.y - 3, 5, { shape: 'shard', speed: 220, life: 0.35, size: 8, col: [0.6, 0.55, 0.5], g: 900, dir: UP, arc: 2, add: 0 }); }
    if (L === 1 && Math.random() < 0.4) G.parts.add({ shape: 'glow', x: o.x + rnd(-8, 8), y: o.y - rnd(8, 50), vy: -90, life: 0.3, size: 10, size2: 2, col: st.c });
    if (e.t < FLY + STICK) return true;
    o.onBurst && o.onBurst();
    if (seen(o.x)) { flashLight(o.x, o.y - 16, 190, [0.3, 0.5, 1], 0.8 * L, 0.25); if (L === 1) { blueFire(o.x, o.y - 4, 14, 40, SKY); G.parts.burst(o.x, o.y - 10, 7, { shape: 'spark', speed: 380, life: 0.3, size: 14, col: st.c, dir: UP, arc: 3, orient: true, drag: 2 }); } }
    return false;
  };
  e.draw = (rd) => {
    if (!seen(o.x)) return;
    const dx = Math.cos(e.ang), dy = Math.sin(e.ang);
    if (!e.landed) {
      spr(rd, SHAPES.shadow, e.x, o.y - 2, 30, 9, 0, [1, 1, 1, 0.3], 0);
      line(rd, e.x, e.y, e.x - dx * LEN * 1.3, e.y - dy * LEN * 1.3, 9, st.g, 0.4 * L);
      drawLance(rd, e.x, e.y, e.ang, LEN, st, { at: 'tip', roll: roll + e.t * 12, bloom: 0.12 });
      glowS(rd, e.x - dx * 10, e.y - dy * 10, 34, 34, 0, st.g, 0.7 * L);
      return;
    }
    const k = (e.t - FLY) / STICK, sh = Math.sin(e.t * 80) * 0.06 * Math.max(0, 1 - k * 3), a2 = e.ang + sh;      // stuck fast, glowing hotter until it blows
    glowS(rd, o.x, o.y - 14, 50 + 70 * k + Math.sin(e.t * 40) * 8 * k, 50 + 70 * k, 0, [0.23, 0.42, 1], (0.3 + 0.5 * k) * L);
    drawLance(rd, o.x + Math.cos(a2) * 14, o.y + Math.sin(a2) * 14, a2, LEN, st, { at: 'tip', roll, floor: o.y + 1, flash: k * k * 0.7, bloom: 0.1 + 0.5 * k });
    light(o.x, o.y - 20, 110, st.g, (0.2 + 0.4 * k) * L);
  };
  G.effects.push(e);
  return e;
}
