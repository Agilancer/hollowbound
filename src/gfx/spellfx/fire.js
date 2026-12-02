// Spell effects: explosions and fire (after Velscour's spellfx_fire.js / ultimates_fx.js, rebuilt for a side view).
// Meteors with a cooling crust, the mushroom cloud, peony fireworks, ground slams, implode-to-nova, the rolling dragon
// breath, burning bodies, the fire tornado, the ring-of-fire nova, napalm ground and fire walls, molten splashes and
// the Wyrmflame Serpent. See spellfx.js for the registry and the slots; elem.js for the canonical fire explosion these
// build on. Looks only: nothing here deals damage.
import { G, rnd, clamp, S, TAU, pal, PAL, spr, sprM, seg, glow, hot, under, flare, disc, mix, mul, ramp, WHITE, INK, SOOT, STEEL,
  fx, after, Ribbon, sparks, embers, tongues, puffs, smoke, debris, motes, dust, groundAt, onPlat, mark, seeded, light, flashLight,
  flash, hitStop, shake, shockwave, N, easeOut, easeOut3, easeIn, lerp, sstep, noise1, crowded , shade, fireball, FK } from './kit.js';
import { defShape } from './shapes.js';
import { tagOf } from './spellfx.js';
import { explode, shockRing, pop, heroMark, KIND } from './elem.js';
import { drawMesh } from '../fx3d.js';

const F = PAL.fire, FR = F.life;      // hot -> core -> body -> deep
const MOLT = [F.hot, F.core, F.body, F.deep, [0.25, 0.04, 0.01]];
const BLOODFIRE = [PAL.blood.hot, PAL.blood.core, PAL.blood.body, PAL.blood.deep];
const SUN = { hot: [1, 1, 0.9], core: [1, 0.93, 0.55], body: [1, 0.72, 0.2], deep: [0.9, 0.38, 0.04] }, SUNR = [SUN.hot, SUN.core, SUN.body, SUN.deep];
const ROCK = [0.47, 0.42, 0.36], BASALT = [0.13, 0.1, 0.09];
const QUIET = { draw() {} };
const PUFF = (i) => S['puff' + (i & 3)];

// ------------------------------------------------------------------ textures
// a floor slab tipped up out of the ground: a lit top face, a dark broken edge
defShape('fi_slab', 64, 40, (g) => {
  g.lineJoin = 'round';
  g.fillStyle = 'rgb(84,84,84)'; g.beginPath(); g.moveTo(2, 20); g.lineTo(30, 25); g.lineTo(57, 20); g.lineTo(62, 11); g.lineTo(62, 24); g.lineTo(54, 36); g.lineTo(28, 38); g.lineTo(4, 31); g.closePath(); g.fill();
  g.fillStyle = 'rgb(206,206,206)'; g.beginPath(); g.moveTo(2, 20); g.lineTo(14, 7); g.lineTo(40, 3); g.lineTo(62, 11); g.lineTo(57, 20); g.lineTo(30, 25); g.closePath(); g.fill();
  g.fillStyle = 'rgb(150,150,150)'; g.beginPath(); g.moveTo(40, 3); g.lineTo(62, 11); g.lineTo(57, 20); g.lineTo(36, 14); g.closePath(); g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(20, 9); g.lineTo(27, 15); g.lineTo(24, 23); g.moveTo(27, 15); g.lineTo(38, 14); g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.95)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(3, 19); g.lineTo(14, 7); g.lineTo(40, 3); g.stroke();
  g.strokeStyle = 'rgba(10,8,14,0.95)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(2, 20); g.lineTo(14, 7); g.lineTo(40, 3); g.lineTo(62, 11); g.lineTo(62, 24); g.lineTo(54, 36); g.lineTo(28, 38); g.lineTo(4, 31); g.closePath(); g.stroke();
});
// angular cracks: straight zig-zag legs running out from the middle, branches forking off the joints, tapering seams
defShape('fi_crack', 256, 48, (g) => {
  let s = 91; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  g.strokeStyle = '#fff'; g.lineCap = 'round'; g.lineJoin = 'miter';
  for (const d of [-1, 1]) { let x = 128, y = 24, w = 5.5;
    for (let i = 0; i < 9; i++) { const nx = x + d * (9 + R() * 12), ny = clamp(24 + (i % 2 ? 1 : -1) * (4 + R() * 9), 6, 42); g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke();
      if (R() < 0.75) { const bl = 8 + R() * 16 * (1 - i / 11), ba = (ny < 24 ? -1 : 1) * (0.7 + R() * 0.7); g.lineWidth = w * 0.55; g.beginPath(); g.moveTo(nx, ny); const bx = nx + d * Math.cos(ba) * bl, by = clamp(ny + Math.sin(ba) * bl, 2, 46); g.lineTo(bx, by); g.stroke(); if (R() < 0.5) { g.lineWidth = w * 0.3; g.beginPath(); g.moveTo(bx, by); g.lineTo(bx + d * 7, by + (R() - 0.5) * 9); g.stroke(); } }
      x = nx; y = ny; w = Math.max(0.8, w * 0.8); } }
});

// ------------------------------------------------------------------ pieces
/** A flame tongue standing on (x, y): height h, leaning by rot (+ = tip to the right). */
function tng(rd, i, x, y, h, rot, col, a, add = 1, wk = 0.5) { const s = Math.sin(rot), c = Math.cos(rot); spr(rd, S['tongue' + (((i % 3) + 3) % 3)], x + s * h * 0.5, y - c * h * 0.5, h * wk, h, rot, col, a, add); }
/** A standing flame: three tongues out of phase (a deep red body, an orange one, a small yellow heart). R: a 4-stop ramp. */
function flame(rd, i, x, y, h, rot, R, a, t) {
  const n0 = noise1(t * 7 + i * 3.71, i), n1 = noise1(t * 9 + i * 1.3, i + 5), n2 = noise1(t * 11 + i * 5.9, i + 9), r = rot + (noise1(t * 4 + i * 1.9, i + 7) - 0.5) * 0.45;
  tng(rd, i, x, y + 2, h * (0.72 + 0.5 * n0), r, R[3], 0.5 * a); tng(rd, i + 1, x + (n1 - 0.5) * h * 0.12, y + 2, h * (0.5 + 0.4 * n1), r * 0.7, R[2], 0.6 * a); tng(rd, i + 2, x, y + 1, h * (0.26 + 0.28 * n2), r * 0.5, R[1], 0.7 * a);
}
/** Molten droplets on gravity that land and stay as glowing spots, cooling to black. */
function droplets(x, y, n, o = {}) {
  for (let i = N(n); i > 0; i--) { const a = (o.dir ?? -Math.PI / 2) + (Math.random() - 0.5) * (o.arc ?? 2.4), v = (o.speed || 420) * rnd(0.35, 1.1), s = (o.size || 7) * rnd(0.6, 1.5); G.parts.add({ shape: 'dot', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 1300, life: rnd(1.1, 2) * (o.life || 1), size: s, size2: s * 0.7, ramp: o.ramp || MOLT, floor: o.floor ?? null, bounce: 0, flick: 0.12 }); }
}
/** Fire racing left and right along the floor out to r: a tall front row of fat tongues, a low red row trailing it,
 *  char and embers behind. Clipped to the foothold. o: { life, run (seconds to reach r), h } */
function fronts(x, gy, r, W, R, o = {}) {
  const gp = groundAt(x, gy - 4, 60), x1 = gp ? gp.x1 : x - r, x2 = gp ? gp.x2 : x + r, life = o.life ?? 0.6, run = o.run ?? 0.3, H = (o.h ?? 84) * W.k, seed = rnd(0, 100); let acc = 0;
  fx({ life,
    tick(e, dt) { const q = easeOut(Math.min(1, e.t / run)), d = r * q; if (e.t > run + 0.12) return; acc += dt * 34; while (acc > 1) { acc--; const s = Math.random() < 0.5 ? -1 : 1, px = x + s * (d - rnd(0, 40)); if (px < x1 || px > x2) continue; if (Math.random() < 0.6) tongues(px, gy - 3, 1, { r: 6, h: H * 0.6, rise: 130, life: 0.34, ramp: R, lean: -s * 60 }); else embers(px, gy - 10, 1, { r: 10, rise: 150, ramp: R.slice(1) }); } },
    paint(rd, e, u) {
      const q = easeOut(Math.min(1, e.t / run)), d = r * q, out = Math.max(0, (e.t - run) / (life - run)), a = 1 - out * out, cl = Math.max(x1, x - d), cr = Math.min(x2, x + d);
      if (cr - cl > 20) spr(rd, S.scorch, (cl + cr) / 2, gy + 2, cr - cl, 14, 0, SOOT, 0.7 * a, 0);
      for (const s of [-1, 1]) {
        const fxp = x + s * d;
        for (let i = 5; i >= 0; i--) { const back = i * (15 + r * 0.03), px = fxp - s * back; if (px < x1 || px > x2 || back > d) continue; const lean = -s * (0.3 + 0.09 * i) * (1 - out * 0.7);
          if (i < 3) flame(rd, i + (s > 0 ? 3 : 0), px, gy, H * (1 - i * 0.2) * (1 - 0.55 * out), lean, R, a, e.t + seed);
          else tng(rd, i, px, gy + 2, H * 0.42 * (1 - (i - 3) * 0.18) * (0.8 + 0.4 * noise1(e.t * 9 + i * 2.3, seed)), lean, R[3], 0.55 * a); }
        if (fxp > x1 && fxp < x2) { spr(rd, S.glow, fxp - s * 20, gy - 6, 120, 30, 0, R[3], 0.4 * a, 1); light(fxp, gy - 30, 170, R[2], 0.5 * a); }
      }
    } });
}
const floorOf = (x, y, reach = 220) => { const p = groundAt(x, y, reach); return p ? p.y : null; };

// ------------------------------------------------------------------ meteor and cooling crust
function meteorTele(o, e, T) {
  if (o.aftershock) return QUIET; if (T.hostile) return null;
  const pl = pal(o.el), fire = KIND(o.el) === 'fire', W = T.W, small = T.role === 'rain' || T.role === 'strike' || T.role === 'fissure';
  const gp = groundAt(o.x, o.y, 240), gy = gp ? gp.y : o.y + 30, fit = gp ? onPlat(gp, o.x, o.r) : null;
  const fallT = Math.min(o.delay, small ? 0.4 : 0.8), showT = small ? Math.min(o.delay, 0.65) : o.delay, face = T.owner && T.owner.face < 0 ? -1 : 1, H = 680, dx = -face * (small ? 190 : 310), R = (small ? 15 : 25) * W.k;
  const L = Math.hypot(dx, H), ux = dx / L, uy = -H / L, rb = new Ribbon(12, 1 / 80), rim = { body: fire ? [1, 0.8, 0.42] : pl.body, core: fire ? [1, 0.96, 0.8] : pl.core }, deep = fire ? F.deep : pl.deep, body = fire ? F.body : pl.body, core = fire ? F.core : pl.core;
  let x = 0, y = 0, k = 0, acc = 0;
  const at = (e2) => { k = clamp(1 + e2.t / fallT, 0, 1); const q = 1 - k * k; x = o.x + dx * q; y = gy - R * 0.7 - H * q; };
  return {
    tick(e2, dt) { at(e2); if (k <= 0) return; rb.push(dt, x, y); acc += dt * (small ? 20 : 44);
      while (acc > 1) { acc--; smoke(x + ux * R * 2.4, y + uy * R * 2.4, 1, { r: R * 0.5, size: R * 1.7, grow: 2.2, life: small ? 0.7 : 1.1, a: 0.36, rise: 14, speed: 16, front: true }); if (Math.random() < 0.6) embers(x + ux * R, y + uy * R, 1, { r: R, rise: 40, ramp: fire ? undefined : [pl.core, pl.body, pl.deep] }); } },
    draw(rd, e2, u) {
      at(e2); const sh = clamp(1 + e2.t / showT, 0, 1);
      if (fit && sh > 0) { spr(rd, S.shadow, fit[0], gy + 1, fit[1] * 2 * (0.2 + 0.8 * k), 18, 0, WHITE, 0.6 * (0.3 + 0.7 * k), 0); heroMark(rd, fit[0], gy, fit[1], rim, sh, e2.t); }
      if (k <= 0) return;
      const t = e2.t, fl = 0.9 + 0.1 * Math.sin(t * 50);
      seg(rd, S.taper, x, y, x + ux * R * 12, y + uy * R * 12, R * 3 * fl, deep, 0.42, 1);      // the ionised streak
      seg(rd, S.taper, x, y, x + ux * R * 8, y + uy * R * 8, R * 1.7, body, 0.6, 1);
      seg(rd, S.taper, x - ux * R * 0.4, y - uy * R * 0.4, x + ux * R * 4.5, y + uy * R * 4.5, R * 0.7, core, 0.85, 1);
      rb.draw(rd, x, y, R * 1.2, body, 0.5);
      under(rd, x, y, R * 1.5, R * 1.5, 0.5);
      if (!drawMesh(rd, 'meteor', x, y, { scale: R, rot: [t * 5, t * 3.2, t * 1.7], ember: 1, glow: 0.6 })) spr(rd, S.rock || S.chunk0, x, y, R * 2.3, R * 2.3, t * 5, [0.42, 0.24, 0.16], 1, 0);
      spr(rd, S.glow, x - ux * R * 0.7, y - uy * R * 0.7, R * 2.6, R * 2.6, 0, body, 0.55 * fl, 1);      // the glowing bow of the rock
      spr(rd, S.glow, x - ux * R * 0.85, y - uy * R * 0.85, R * 1.1, R * 1.1, 0, fire ? F.hot : pl.hot, 0.8, 1);
      light(x, y, R * 10, body, 0.8); if (fit) light(o.x, gy - 20, o.r * 1.4 * k, body, 0.35 * k);
    } };
}
function meteorBlast(o, e, T) {
  if (T.hostile) return null;
  const el = o.el, fire = KIND(el) === 'fire', pl = pal(el), W = T.W, r = o.r, x = o.x, gy = floorOf(x, o.y, Math.max(140, (o.ry || r) + 80));
  if (T.role === 'leap') { cometLand(o, T, gy); return true; }
  if (o.aftershock) {      // the ground answering on either side: a burst of rock and flame out of the floor
    if (gy == null) return true;
    debris(x, gy - 6, 4 * W.n, { col: BASALT, floor: gy, speed: r * 5, size: 11, arc: 1.4 }); dust(x, gy, 4 * W.n, 0, { speed: r * 2.4, size: r * 0.4, a: 0.35 });
    if (fire) { tongues(x, gy - 3, 5 * W.n, { r: r * 0.5, h: r * 1.1, rise: 260, life: 0.45 }); droplets(x, gy - 8, 5 * W.n, { speed: r * 5, floor: gy, size: 6, arc: 1.6 }); }
    else sparks(x, gy - 6, 6 * W.n, { col: pl.core, cool: pl.deep, speed: r * 5, floor: gy, arc: 1.8 });
    mark('crack', x, gy, r * 1.8, { dur: 4 }); flashLight(x, gy - 20, r * 2.4, fire ? F.body : pl.body, 0.6, 0.25);
    return true;
  }
  const small = (T.role === 'rain' || T.role === 'strike' || T.role === 'fissure') && !o.big;
  if (small) {
    explode(x, o.y, r, el, { ...W, n: W.n * 0.55, big: false, ult: false }, { ry: o.ry, quiet: true });
    if (gy != null) { if (fire) droplets(x, gy - 8, 4, { speed: r * 5.5, floor: gy, size: 5 }); debris(x, gy - 6, 2, { col: BASALT, floor: gy, speed: r * 5, size: 9 }); }
    return true;
  }
  const by = gy != null ? Math.min(o.y, gy - r * 0.34) : o.y;
  explode(x, by, r, el, { ...W, ult: false }, { ry: o.ry, quiet: o.quiet, mine: T.mine });      // the canonical layered fireball; the set-piece weight is ours below
  if (gy == null) return true;
  const deep = fire ? F.deep : pl.deep, body = fire ? F.body : pl.body;
  if (fire) { tongues(x, gy - 4, 8 * W.n, { r: r * 0.5, h: r * 0.8, rise: 330, life: 0.55 }); puffs(x, gy - r * 0.55, 4 * W.n, { r: r * 0.2, size: r * 0.46, speed: r * 1.7, dir: -Math.PI / 2, arc: 0.8, life: 0.6, a: 0.42, g: -220 }); droplets(x, gy - 10, 13 * W.n, { speed: r * 4.2, floor: gy, size: 7 }); fronts(x, gy, r * 0.96, W, FR, { life: 0.55, run: 0.22, h: 54 }); }
  else sparks(x, gy - 10, 12 * W.n, { col: pl.core, cool: pl.deep, speed: r * 5, floor: gy, life: 0.7 });
  debris(x, gy - 8, 7 * W.n, { col: BASALT, floor: gy, speed: r * 4.4, size: 12 + 3 * W.tier, life: 1.2 });
  dust(x, gy, 8 * W.n, 0, { speed: r * 3.2, size: r * 0.3 + 12, a: 0.36, col: [0.3, 0.24, 0.2] });
  after(0.22, () => smoke(x, gy - r * 0.8, 5 * W.n, { r: r * 0.45, size: r * 0.7, grow: 2, life: 2.6, rise: 85, a: 0.4, front: true }));      // the column that outlives it
  fx({ life: 1.8, layer: 'mid', paint(rd, e2, u) { const a = (1 - u) * (1 - u); spr(rd, S.glow, x, gy - 3, r * 1.7, 44, 0, deep, 0.55 * a, 1); light(x, gy - 30, r * 2.3, body, 0.6 * a); } });      // the crater glowing as it cools
  if (!W.big) mark('crust', x, gy, r * 1.9, { el, dur: 6 });
  if (T.role !== 'rain') { shockwave(x, gy - 24, fire ? F.core : pl.core, W.ult ? 1 : 0.7); if (W.ult) { flash(0.12, fire ? F.core : pl.core); if (T.mine) hitStop(0.05); } }
  shake(6 + W.tier * 3);
  return true;
}
/** A hero landing as the meteor (Comet Dive, Sunfall Lance): fire thrown out along the floor, never over him. */
function cometLand(o, T, gy) {
  const W = T.W, r = o.r, x = o.x, fire = KIND(o.el) === 'fire', R = fire ? FR : [pal(o.el).hot, pal(o.el).core, pal(o.el).body, pal(o.el).deep];
  if (gy == null) { explode(x, o.y, r, o.el, W, { air: true }); return; }
  if (o.aftershock) { fronts(x, gy, r, W, R, { life: 0.5, run: 0.26, h: 40 }); dust(x, gy, 6 * W.n, 0, { speed: r * 2.6, size: r * 0.2 + 12, a: 0.3 }); return; }
  pop(x, gy - 16, r * 0.4, R[1], 0.45);
  fronts(x, gy, r, W, R, { life: 0.62, run: 0.24, h: 78 });
  puffs(x, gy - 14, 6 * W.n, { r: r * 0.5, flat: 0.15, size: r * 0.3, grow: 1.5, speed: r * 1.2, life: 0.4, ramp: R, a: 0.42, g: -50 });
  droplets(x, gy - 8, 10 * W.n, { speed: r * 4.4, floor: gy, size: 6, ramp: fire ? MOLT : [R[0], R[1], R[2], R[3]] });
  debris(x, gy - 8, 6 * W.n, { col: BASALT, floor: gy, speed: r * 4.6, size: 11 + 2 * W.tier });
  sparks(x, gy - 8, 8 * W.n, { col: R[1], cool: R[3], speed: r * 5, floor: gy, life: 0.5, arc: 2.6 });
  dust(x, gy, 7 * W.n, 0, { speed: r * 3, size: r * 0.22 + 12, a: 0.34, col: [0.3, 0.24, 0.2] });
  after(0.2, () => smoke(x, gy - 40, 4 * W.n, { r: r * 0.6, flat: 0.2, size: r * 0.5, life: 1.8, rise: 70, a: 0.36 }));
  mark('crust', x, gy, r * 1.9, { el: o.el, dur: 6 }); flashLight(x, gy - 30, r * 2.6, R[2], 0.9, 0.4);
  if (W.big) { shockwave(x, gy - 20, R[1], W.ult ? 1 : 0.7); shake(7 + W.tier * 3); if (W.ult && T.mine) hitStop(0.05); }
}
/** The dive itself: a comet's tail off the falling hero. */
function cometLeap(a, sk, info, T) {
  if (sk.fx !== 'meteor' || KIND(sk.el) !== 'fire') return false;
  const rb = new Ribbon(14, 1 / 80), k = T.W.k; let acc = 0;
  fx({ life: 2.2, tick(e, dt) { if (a.dead || (e.t > 0.14 && !a.leaping)) return false; rb.push(dt, a.x, a.cy); if (a.body.vy > 0) { acc += dt * 40; while (acc > 1) { acc--; Math.random() < 0.5 ? embers(a.x, a.cy, 1, { r: 16, rise: 60 }) : tongues(a.x + rnd(-10, 10), a.cy - 20, 1, { r: 8, h: 44, rise: 40, life: 0.3 }); } } },
    paint(rd, e) { const dive = a.body.vy > 0; rb.draw(rd, a.x, a.cy, 46 * k, F.deep, 0.45); rb.draw(rd, a.x, a.cy, 20 * k, F.body, 0.6); if (dive) { rb.draw(rd, a.x, a.cy, 7 * k, F.core, 0.8); hot(rd, a.x, a.y - 4, 13 * k, F.body, 0.8, F.hot); light(a.x, a.cy, 240, F.body, 0.7); } } });
  return true;
}

// ------------------------------------------------------------------ mushroom cloud
const nukePal = (el) => (KIND(el) === 'tox' ? { hot: [0.92, 1, 0.7], core: [0.7, 1, 0.3], body: [0.45, 0.9, 0.12], deep: [0.14, 0.45, 0.05], burn: [0.55, 1, 0.19], smoke: [0.06, 0.09, 0.04], grey: [0.2, 0.26, 0.18] }
  : { hot: F.hot, core: F.core, body: F.body, deep: F.deep, burn: [1, 0.54, 0.19], smoke: [0.1, 0.072, 0.062], grey: [0.27, 0.25, 0.24] });
function nukeTele(o, e, T) {
  if (o.aftershock) return QUIET; if (T.hostile) return null;
  const P = nukePal(o.el), W = T.W, gp = groundAt(o.x, o.y, 240), gy = gp ? gp.y : o.y + 30, fit = gp ? onPlat(gp, o.x, o.r) : null, bomb = KIND(o.el) === 'fire' && o.delay >= 0.5;
  const fallT = Math.min(o.delay, 0.95), face = T.owner && T.owner.face < 0 ? -1 : 1, H = 660, dx = -face * 130, L = Math.hypot(dx, H), ux = dx / L, uy = -H / L, rot = Math.atan2(H, -dx) + Math.PI / 2, s = 46 * W.k; let acc = 0;
  return {
    tick(e2, dt, u) { acc += dt * (bomb ? 26 : 34); while (acc > 1) { acc--;
      if (bomb) { const k = clamp(1 + e2.t / fallT, 0, 1), q = 1 - k * k; if (k > 0) smoke(o.x + dx * q + ux * s, gy - 30 - H * q + uy * s, 1, { r: 3, size: 16, grow: 2.4, life: 0.6, a: 0.3, rise: 6, speed: 8, col: [0.5, 0.48, 0.46], front: true }); }
      else { const an = rnd(Math.PI, TAU), d = o.r * rnd(0.45, 1); G.parts.add({ shape: 'mote', x: o.x + Math.cos(an) * d, y: gy - 20 + Math.sin(an) * d * 0.7, vx: -Math.cos(an) * d * 3.2, vy: -Math.sin(an) * d * 2.2, drag: 1, life: 0.28, size: rnd(8, 13), size2: 2, col: P.core }); } } },
    draw(rd, e2, u) {
      if (fit) heroMark(rd, fit[0], gy, fit[1], { body: P.body, core: P.hot }, u, e2.t);
      if (!bomb) { under(rd, o.x, gy - 24, 30 + 50 * u, 30 + 50 * u, 0.3 * u); glow(rd, o.x, gy - 24, 18 + 46 * u, P.deep, 0.6 * u); glow(rd, o.x, gy - 24, 8 + 14 * u, P.core, 0.8 * u); light(o.x, gy - 24, 260, P.body, 0.5 * u); return; }
      const k = clamp(1 + e2.t / fallT, 0, 1); if (k <= 0) return; const q = 1 - k * k, x = o.x + dx * q, y = gy - 30 - H * q;
      if (fit) spr(rd, S.shadow, fit[0], gy + 1, 60 + 120 * k, 14, 0, WHITE, 0.55 * k, 0);
      seg(rd, S.taper, x + ux * s * 0.5, y + uy * s * 0.5, x + ux * s * 5, y + uy * s * 5, 10, [0.8, 0.82, 0.9], 0.3, 1);      // the whistle of its fall
      spr(rd, S.bomb, x, y, s * 0.9, s * 1.1, rot, WHITE, 1, 0);
      if (Math.sin(e2.t * 30) > 0) glow(rd, x + ux * s * 0.5, y + uy * s * 0.5, 6, [1, 0.2, 0.1], 0.9);
    } };
}
function nukeBlast(o, e, T) {
  if (T.hostile) return null;
  const P = nukePal(o.el), W = T.W, r = o.r, x = o.x, fire = KIND(o.el) === 'fire', R = [P.hot, P.core, P.body, P.deep], gy0 = floorOf(x, o.y, 260), gy = gy0 ?? o.y + 40;
  if (o.aftershock) { if (gy0 != null) { debris(x, gy - 6, 3 * W.n, { col: BASALT, floor: gy, speed: r * 4, size: 10 }); dust(x, gy, 4 * W.n, 0, { speed: r * 2.2, size: r * 0.3 }); tongues(x, gy - 3, 4 * W.n, { r: r * 0.5, h: r * 0.8, rise: 220, life: 0.45, ramp: R }); } return true; }
  const Hc = Math.min(r * 1.0, 390), cw = Math.min(r * 0.56, 250), sw = cw * 0.2;
  pop(x, gy - 30, r * 0.5, P.core, 0.6, 0.06); flash(0.16, P.core); if (T.mine) hitStop(0.06); shake(13); shockwave(x, gy - 30, P.core, 1);
  fireball(x, gy - r * 0.2, r * 0.62, { life: 1.3, col: P.body, rise: r * 0.5 });
  puffs(x, gy - r * 0.1, 9 * W.n, { r: r * 0.3, flat: 0.3, size: r * 0.3, grow: 1.5, speed: r * 0.8, life: 0.55, ramp: R, a: 0.48, g: -60 });      // the fireball at the foot
  fronts(x, gy, r * 0.94, W, R, { life: 0.8, run: 0.36, h: 62 });
  dust(x, gy, 14 * W.n, 0, { speed: r * 2.6, size: r * 0.14 + 16, life: 1.1, a: 0.42 }); after(0.3, () => dust(x, gy, 8 * W.n, 0, { speed: r * 1.3, size: r * 0.18 + 16, life: 1.5, a: 0.32 }));      // the dust skirt
  sparks(x, gy - 20, 14 * W.n, { col: P.core, cool: P.deep, speed: r * 3.4, life: 0.8, floor: gy, arc: 2.8 }); debris(x, gy - 8, 8 * W.n, { col: BASALT, floor: gy, speed: r * 2.6, size: 14, life: 1.3 });
  if (fire) droplets(x, gy - 10, 10 * W.n, { speed: r * 2.6, floor: gy, size: 7 }); embers(x, gy - 60, 14 * W.n, { r: r * 0.5, rise: 220, life: 1.8, ramp: R.slice(1) });
  mark('crust', x, gy, Math.min(r * 1.6, 520), { el: fire ? 'fire' : o.el, dur: 8 }); flashLight(x, gy - 80, r * 3, P.body, 1, 0.8);
  const life = 3.1;
  fx({ life, paint(rd, e2, u) {
    const t = e2.t, rise = easeOut3(Math.min(1, t / 0.75)), h = Hc * rise + t * 12, cy = gy - h, grow = 0.42 + 0.58 * easeOut(Math.min(1, t / 0.95)) + t * 0.03, cw_ = cw * grow, ch = cw_ * 0.42;
    const burn = Math.max(0, 1 - t / 1.5), fo = 1 - sstep((u - 0.7) / 0.3), grey = sstep((t - 0.8) / 1.4), dark = mix(P.smoke, P.grey, grey), ns = 8, nc = 7, om = 1.7 * (1 - 0.5 * grey);
    for (let i = 0; i < ns; i++) { const v = (i + (t * 0.9) % 1) / ns, w = sw * (1 + 1.7 * Math.pow(1 - v, 3)) * (0.9 + 0.3 * noise1(i * 2.7 + t, 3)); spr(rd, PUFF(i), x + Math.sin(i * 1.7 + t * 1.3) * sw * 0.2, gy - v * h, w * 2.4, h / ns * 2.6 + 20, i * 1.3 + t * 0.4, dark, 0.88 * fo, 0); }      // the narrow stem, flaring at its foot
    if (burn > 0) { spr(rd, S.glow, x, gy - h * 0.24, sw * 3.4, h * 0.52, 0, P.body, 0.5 * burn, 1); spr(rd, S.glow, x, gy - h * 0.1, sw * 2.2, h * 0.24, 0, P.core, 0.45 * burn, 1); }
    spr(rd, S.glow, x, cy + ch * 1.15, cw_ * 1.2, ch * 1.5, 0, INK, 0.5 * fo, 0);      // the overhang shadowing the stem
    for (let pass = 0; pass < 2; pass++) for (let s = -1; s <= 1; s += 2) for (let i = 0; i < nc; i++) {      // the cap: puffs circulating round the vortex ring
      const ph = i / nc * TAU - t * om, c = Math.cos(ph), sn = Math.sin(ph), px = x + s * (cw_ * 0.5 + c * cw_ * 0.42), py = cy - sn * ch, sz = cw_ * 0.68 * (0.85 + 0.25 * noise1(i * 5.1, s + 2));
      if (pass === 0) spr(rd, PUFF(i + (s > 0 ? 2 : 0)), px, py, sz * 1.15, sz, s * ph, mix(dark, mul(dark, 0.5), clamp(-sn, 0, 1)), 0.95 * fo, 0);
      else if (burn > 0 && sn < 0.35) spr(rd, PUFF(i + (s > 0 ? 2 : 0)), px, py + sz * 0.08, sz, sz * 0.8, s * ph, P.burn, 0.62 * burn * clamp((0.35 - sn) * 1.4, 0, 1), 1);      // its underside and rim burn, one additive pass
    }
    for (let i = 0; i < 4; i++) spr(rd, PUFF(i), x + (i - 1.5) * cw_ * 0.36, cy - ch * (0.8 + 0.2 * Math.sin(i * 2 + t)), cw_ * 0.84, cw_ * 0.62, i + t * 0.2, mix(dark, P.grey, 0.35), 0.95 * fo, 0);      // the crown, dark on top
    light(x, cy, cw_ * 3.2, P.burn, 0.9 * burn); light(x, gy - 40, r * 1.6, P.body, 0.6 * burn);
  } });
  after(0.55, () => smoke(x, gy - 30, 6 * W.n, { r: r * 0.5, flat: 0.15, size: r * 0.22 + 30, life: 2.6, rise: 40, a: 0.36, col: P.smoke }));
  return true;
}

// ------------------------------------------------------------------ peony fireworks
const SHELLS = [[1, 0.78, 0.3], [1, 0.3, 0.2], [1, 0.42, 0.66], [1, 0.55, 0.12], [0.45, 1, 0.8]];
const burstY = (o) => o.y - o.r * 0.3;
function fireworkTele(o, e, T) {
  if (T.hostile) return null;
  const gy = floorOf(o.x, o.y, 300) ?? o.y + 60, by = burstY(o), liftT = Math.min(o.delay, 0.42), rb = new Ribbon(10, 1 / 70), sway = rnd(-1, 1) * 16; let x = 0, y = 0, k = 0;
  const at = (e2) => { k = clamp(1 + e2.t / liftT, 0, 1); const q = easeOut(k); x = o.x + Math.sin(q * 5) * sway * (1 - q); y = lerp(gy - 6, by, q); };
  return {
    tick(e2, dt) { at(e2); if (k <= 0) return; rb.push(dt, x, y); if (Math.random() < dt * 44) G.parts.add({ shape: 'dot', x, y, vx: rnd(-30, 30), vy: rnd(20, 90), g: 300, life: rnd(0.2, 0.42), size: rnd(2, 4), ramp: [WHITE, [1, 0.8, 0.4], [0.8, 0.3, 0.05]], flick: 0.4 }); },
    draw(rd, e2) { at(e2); if (k <= 0) return; rb.draw(rd, x, y, 8, [1, 0.6, 0.2], 0.7, 1, S.ribbon, 3, e2.t); rb.draw(rd, x, y, 3, [1, 0.95, 0.8], 0.9); glow(rd, x, y, 10, [1, 0.85, 0.5], 0.9); light(x, y, 120, [1, 0.8, 0.4], 0.5); } };
}
function shell(x, y, r, W, small) {
  const col = SHELLS[(Math.random() * SHELLS.length) | 0], n = N((small ? 13 : 26) * W.n), gy = floorOf(x, y, 320), sp = r * 3.9, rot0 = rnd(TAU);
  pop(x, y, r * 0.28, WHITE, 0.6, 0.035);
  fx({ life: 0.24, paint(rd, e, u) { const q = easeOut3(u), m = small ? 10 : 16; for (let i = 0; i < m; i++) { const an = i / m * TAU + rot0, d1 = r * (0.22 + 0.62 * q) * (0.82 + 0.18 * Math.sin(i * 7)), c = Math.cos(an), s = Math.sin(an); seg(rd, S.taper, x + c * d1, y + s * d1, x + c * r * 0.06, y + s * r * 0.06, 6, i % 2 ? col : WHITE, (1 - u) * 0.9, 1); } glow(rd, x, y, r * 0.3, col, 0.5 * (1 - u)); } });      // radial streaks from the heart
  for (let i = 0; i < n; i++) { const an = i / n * TAU + rot0 + rnd(-0.1, 0.1), v = sp * rnd(0.72, 1.05); G.parts.add({ shape: 'taper', x, y, vx: Math.cos(an) * v, vy: Math.sin(an) * v, g: 400, drag: 3.6, life: rnd(0.85, 1.3), size: rnd(13, 19), asp: 0.2, orient: true, str: 0.012, ramp: [WHITE, col, col, mul(col, 0.35)], flick: 0.15, floor: gy, bounce: 0 }); }      // star heads with drooping tails
  after(0.2, () => { for (let i = N((small ? 5 : 14) * W.n); i > 0; i--) { const an = rnd(TAU), d = r * rnd(0.3, 0.98); G.parts.add({ shape: 'star', x: x + Math.cos(an) * d, y: y + Math.sin(an) * d * 0.9, vx: rnd(-12, 12), vy: rnd(10, 50), g: 60, life: rnd(0.7, 1.4), size: rnd(4, 8), size2: 2, col: i % 3 ? mix(col, WHITE, 0.5) : WHITE, flick: 0.8, spin: rnd(-4, 4), fin: 0.1 }); } });      // glitter drifting down
  if (!small) after(0.45, () => { for (let i = N(6 * W.n); i > 0; i--) after(rnd(0, 0.3), () => { const an = rnd(TAU), d = r * rnd(0.5, 1); G.parts.add({ shape: 'star', x: x + Math.cos(an) * d, y: y + Math.sin(an) * d + 22, life: 0.07, size: rnd(10, 18), col: WHITE, rot: rnd(TAU) }); }); });      // crackling out
  smoke(x, y, 2, { r: r * 0.15, size: r * 0.34, life: 1.4, a: 0.2, rise: 14, col: [0.3, 0.28, 0.3], front: true });
  flashLight(x, y, r * 2.6, col, 0.9, 0.35);
}

// ------------------------------------------------------------------ ground slam
function slam(x, gy, r, W, lite) {
  const gp = groundAt(x, gy - 4, 60), x1 = gp ? gp.x1 : x - r, x2 = gp ? gp.x2 : x + r, Rn = seeded((Math.random() * 1e5) | 0), ns = lite ? 2 : 3 + W.tier, slabs = [];
  for (const s of [-1, 1]) for (let i = 0; i < ns; i++) { const d = r * (lite ? 0.55 : 0.13) + r * (lite ? 0.4 : 0.78) * (i + Rn() * 0.6) / ns, px = x + s * d; if (px < x1 + 8 || px > x2 - 8) continue; slabs.push([px, s, (50 - 24 * i / ns) * (0.8 + 0.4 * Rn()) * W.k, 0.3 + 0.5 * Rn(), d / r, Rn() < 0.5 ? 1 : -1]); }
  const cl = Math.max(x1, x - r), cr = Math.min(x2, x + r), cw = cr - cl, ccx = (cl + cr) / 2;
  fx({ life: 1.5, paint(rd, e, u) {
    const t = e.t, a = 1 - sstep((u - 0.7) / 0.3), q = easeOut3(Math.min(1, t / 0.14));
    if (cw > 30 && !lite) { spr(rd, S.fi_crack, ccx, gy + 3, cw * q, 30 * W.k, 0, [0.03, 0.025, 0.02], 0.92 * a, 0); spr(rd, S.fi_crack, ccx - 1, gy + 1.5, cw * q, 30 * W.k, 0, [0.74, 0.68, 0.6], 0.2 * a, 0); }      // tapered dark seams, a lit near lip
    for (const sl of slabs) { const up = easeOut3(clamp((t - sl[4] * 0.1) / 0.09, 0, 1)), k = up * (1 - sstep((t - 0.7) / 0.8) * 0.85); if (k <= 0.02) continue; const w = sl[2]; spr(rd, S.shadow, sl[0], gy + 2, w * 1.1, 9, 0, WHITE, 0.5 * a * k, 0); spr(rd, S.fi_slab, sl[0], gy + 5 - w * 0.2 * k, w * sl[5], w * 0.62, -sl[1] * sl[3] * k, ROCK, a, 0); }
    if (t < 0.2) { const k = 1 - t / 0.2; for (const s of [-1, 1]) { const fxp = x + s * r * easeOut(t / 0.2); if (fxp > x1 && fxp < x2) spr(rd, S.taper, fxp - s * 36, gy - 9, -s * 80, 16, 0, STEEL, 0.4 * k, 1); } }      // the shock racing out both ways
  } });
  fx({ life: 0.07, paint(rd, e, u) { spr(rd, S.streak, x, gy - 4, r * (lite ? 2 : 1.3), 12, 0, STEEL, (1 - u) * 0.7, 1); } });
  debris(x, gy - 6, (lite ? 4 : 6 + 2 * W.tier) * W.n, { floor: gy, speed: r * (lite ? 2.2 : 3.2), size: 10 + 3 * W.tier, col: ROCK, arc: 2.6, life: 1.1 });
  dust(x, gy, (lite ? 6 : 10) * W.n, 0, { speed: r * 3, size: r * 0.2 + 14, a: 0.42, col: [0.5, 0.44, 0.37] });
  if (lite) return;
  after(0.08, () => dust(x, gy, 6 * W.n, 0, { speed: r * 1.6, size: r * 0.26 + 14, a: 0.3, life: 0.9, col: [0.5, 0.44, 0.37] }));
  sparks(x, gy - 6, 5 * W.n, { col: [1, 0.86, 0.6], cool: [0.6, 0.3, 0.1], speed: r * 2.6, life: 0.3, floor: gy, arc: 2.4 });
  mark('crack', x, gy, r * 1.8, { dur: W.big ? 6 : 4 }); flashLight(x, gy - 20, r * 1.4, STEEL, 0.4, 0.14); shake(3 + W.tier * 2.5);
}

// ------------------------------------------------------------------ implode to nova (the sun palette)
function implodeTele(o, e, T) {
  if (T.hostile || o.aftershock) return null;
  const n = 14, sd = []; for (let i = 0; i < n; i++) sd.push([rnd(TAU), rnd(0.6, 1.1), rnd(0, 0.4), Math.random() < 0.5 ? 1 : -1]);
  return { draw(rd, e2, u) {
    const cx = o.x, cy = o.y, r = o.r, q = easeIn(u);
    for (const s of sd) { const v = clamp((u - s[2]) / (1 - s[2]), 0, 1); if (v <= 0 || v >= 1) continue; const pos = (w) => { const rad = r * s[1] * (1 - w * w), an = s[0] + s[3] * w * 2.6; return [cx + Math.cos(an) * rad, cy + Math.sin(an) * rad * 0.8]; }, p = pos(v), b = pos(Math.max(0, v - 0.14)), a = Math.sin(v * Math.PI); seg(rd, S.taper, p[0], p[1], b[0], b[1], 8 * (1 - v * 0.5), mix(SUN.body, SUN.core, v), a, 1); glow(rd, p[0], p[1], 6, SUN.hot, a); }      // motes spiralling in on tapered comet paths
    under(rd, cx, cy, r * 0.24 * q + 10, r * 0.24 * q + 10, 0.4 * q); glow(rd, cx, cy, r * (0.06 + 0.22 * q), SUN.deep, 0.7 * q); glow(rd, cx, cy, r * (0.03 + 0.09 * q), SUN.core, 0.9 * q);      // the swelling ember
    disc(rd, S.arc, cx, cy, r * 0.3 * (1.25 - 0.5 * q), 0.34, e2.t * 15, SUN.core, 0.75 * q, 1);      // a tilted accretion arc
    light(cx, cy, r * 2 * q + 80, SUN.body, 0.7 * q);
  } };
}
function implodeBlast(o, e, T) {
  if (T.hostile || o.aftershock) return null;
  const W = T.W, x = o.x, y = o.y, r = o.r, ry = o.ry || r * 0.7, gy = floorOf(x, y, ry + 80);
  fx({ life: 0.3, paint(rd, e2, u) { const q = 0.25 + 0.95 * easeOut3(u), a = (1 - u) * (1 - u); flare(rd, x, y, r * 1.15 * q, SUN.core, a, 0.25, 0.7); flare(rd, x, y, r * 0.7 * q, SUN.body, a * 0.8, 1.03, 0.9); if (u < 0.3) glow(rd, x, y, r * 0.22, SUN.hot, 1 - u * 3.3); } });      // the pop grown from nothing: a star
  explode(x, y, r, 'fire', { ...W, ult: false }, { ry, mine: T.mine });
  shockRing(x, y, r * 1.04, ry * 1.04, SUN.core, { delay: 0.14, life: 0.34 });
  sparks(x, y, 16 * W.n, { col: SUN.core, cool: SUN.deep, speed: r * 4.6, life: 0.7, floor: gy });
  motes(x, y, 10 * W.n, { r: r * 0.7, col: SUN.core, rise: 40, life: 1.4, size: 8 });
  shockwave(x, y, SUN.core, 0.9); flash(0.1, SUN.core); if (T.mine) hitStop(0.05);
  return true;
}

// ------------------------------------------------------------------ rolling dragon breath
const MOUTH = ['mouth'];
function breathLook(o, e, T) {
  if (!o.breath || KIND(o.el) !== 'fire' || T.hostile) return null;
  const W = T.W, R = FR, seed = rnd(0, 50), own = T.owner, NP = 14, COOL = [R[1], R[2], R[3], mul(R[3], 0.55)], ref = { g: null };
  if (own && (own.cls === 'dragoon' || own.cls === 'dragon_knight') && W.tier >= 1) dragonHead(o, own, T, ref);
  return {
    tick(e2, dt, g) {
      e2.acc = (e2.acc || 0) + dt * (crowded() ? 22 : 40);
      while (e2.acc > 1) { e2.acc--; const u = rnd(0.2, 1.05), hw = g.th * (0.5 + u), px = g.x0 + g.dx * g.len * u, py = g.y0 + g.dy * g.len * u, q = Math.random();
        if (q < 0.4) embers(px, py + rnd(-hw, hw) * 0.7, 1, { r: 8, rise: 150 });
        else if (q < 0.66 && u > 0.5) smoke(px, py - hw * 0.6, 1, { size: 42 * W.k, grow: 2, life: 1.3, a: 0.4, rise: 90, speed: 40, front: true });      // smoke rolling off the back half and past the end
        else { const sd = Math.random() < 0.5 ? -1 : 1, s = rnd(26, 44) * W.k; G.parts.add({ shape: 'tongue' + ((Math.random() * 3) | 0), x: px, y: py + sd * hw * 0.55, vx: g.dx * 300, vy: g.dy * 300 + sd * 40, life: rnd(0.22, 0.34), size: s * 0.5, size2: s * 0.25, asp: 2, rot: Math.atan2(g.dy, g.dx) + Math.PI / 2 + sd * 0.5 * g.face, ramp: [R[1], R[2], R[3]], a: 0.7, fin: 0.15 }); } }
    },
    draw(rd, e2, g, fade) {
      ref.g = g; ref.t = e2.t;
      const t = e2.t, reach = Math.min(1, t / 0.16), ang = Math.atan2(g.dy, g.dx), nx = -g.dy, ny = g.dx, L = g.len * reach;
      spr(rd, S.glow, g.x0 + g.dx * L * 0.55, g.y0 + g.dy * L * 0.55, L * 1.15, g.th * 3.6, ang, INK, 0.3 * fade, 0);      // a dark underlay: the cone reads on a bright wall
      for (let i = 0; i < NP; i++) {      // the cone: lumps rolling out of a small mouth, light yellow only in the first fifth, cooling orange -> red
        const u0 = (i / NP + t * 1.5) % 1, u = u0 * reach, hw = g.th * (0.42 + 1.05 * u), wob = (noise1(t * 3 + i * 5.3, i) - 0.5) * hw * 0.9, px = g.x0 + g.dx * g.len * u + nx * wob, py = g.y0 + g.dy * g.len * u + ny * wob, s = hw * 2.5 * (0.8 + 0.4 * noise1(i * 7.7, 2));
        const col = u < 0.2 ? mix(R[0], R[1], u / 0.2) : ramp(COOL, (u - 0.2) / 0.8), a = (u < 0.2 ? 0.52 : 0.44) * fade * Math.min(1, u0 * 8) * (1 - sstep((u0 - 0.78) / 0.22));
        spr(rd, PUFF(i), px, py, s, s, seed + i * 2.1 + t * (i % 2 ? 2.6 : -2.1), col, a, 1);
      }
      seg(rd, S.taper, g.x0, g.y0, g.x0 + g.dx * L * 0.46, g.y0 + g.dy * L * 0.46, g.th * 0.9, R[1], 0.55 * fade, 1);      // the jet's heart: thin, hot, short
      seg(rd, S.taper, g.x0, g.y0, g.x0 + g.dx * L * 0.2, g.y0 + g.dy * L * 0.2, g.th * 0.4, R[0], 0.8 * fade, 1);
      for (let i = 0; i < 8; i++) {      // licks peeling off both edges
        const u0 = (i / 8 + t * 1.15) % 1, u = (0.14 + 0.86 * u0) * reach, sd = i % 2 ? 1 : -1, hw = g.th * (0.42 + 1.05 * u), ex = g.x0 + g.dx * g.len * u + nx * sd * hw * 0.7, ey = g.y0 + g.dy * g.len * u + ny * sd * hw * 0.7;
        const da = ang + sd * 0.55, c = Math.cos(da), s = Math.sin(da), h = hw * 1.5 * (0.7 + 0.6 * noise1(t * 6 + i * 3.1, 4));
        spr(rd, S['tongue' + (i % 3)], ex + c * h * 0.5, ey + s * h * 0.5, h * 0.5, h, da + Math.PI / 2, u < 0.45 ? R[2] : R[3], 0.5 * fade * Math.sin(u0 * Math.PI), 1);
      }
      hot(rd, g.x0, g.y0, 13, R[2], fade, R[0]);
      for (let i = 0; i < 3; i++) light(g.x0 + g.dx * L * (0.2 + 0.32 * i), g.y0 + g.dy * L * (0.2 + 0.32 * i), 210 + g.th, R[2], 0.55 * fade);
    },
    touch(e2, t) { tongues(t.x, t.cy + 10, 2, { r: 12, h: 40 }); },
  };
}
/** The Dragoon's and the Dragon Knight's breath: a dragon's head rises behind them to breathe it (a 3D model, drawn
 *  behind the fighters; nothing is drawn where 3D is unavailable). */
function dragonHead(o, a, T, ref) {
  const at = {}, O = { quarter: 0.7, pitch: 0.2, clip: 'hover_breath_hold', loop: false, ember: 2.2, points: MOUTH, at }; let ox = null, oy = 0;
  fx({ life: o.dur + 0.45, layer: 'mid', tick() { return !a.dead; },
    paint(rd, e) {
      const g = ref.g; if (!g) return; const rise = sstep(e.t / 0.2), al = rise * (1 - sstep((e.t - o.dur) / 0.4)), m = at.mouth, tx = g.x0 - g.face * 30, ty = g.y0 - 10;
      if (m) { ox = tx - m[0]; oy = ty - m[1]; } else if (ox === null) { ox = a.x - g.face * 90; oy = a.y + 70; }
      const yy = oy + (1 - rise) * 70;
      O.k = 170 * T.W.k; O.face = g.face; O.t = 0.2 + e.t * 0.45; O.alpha = 0.92 * al; O.floor = a.y - yy;
      drawMesh(rd, 'dragon', ox, yy, O);
    } });
}

// ------------------------------------------------------------------ burning bodies
function burning(a, dt) {
  const d = a.dots; if (a.dead || !d || !d.length) return; let on = false; for (let i = 0; i < d.length; i++) if (d[i].el === 'fire') { on = true; break; } if (!on) return;
  a._burnT = (a._burnT || 0) - dt; if (a._burnT > 0) return; a._burnT = crowded() ? 0.17 : 0.085;
  const s = clamp(a.h * 0.36, 22, 66), u = Math.random();
  G.parts.add({ shape: 'tongue' + ((Math.random() * 3) | 0), x: a.x + rnd(-0.38, 0.38) * a.w, y: a.y - u * a.h * 0.78 - s * 0.3, vx: rnd(-10, 10), vy: -rnd(40, 110), life: rnd(0.28, 0.46), size: s * 0.5, size2: s * 0.26, asp: 2, rot: rnd(-0.2, 0.2), ramp: FR, a: 0.8, fin: 0.15 });
  if (Math.random() < 0.12) smoke(a.x + rnd(-0.2, 0.2) * a.w, a.y - a.h - 6, 1, { size: 26, life: 1, a: 0.3, rise: 60, front: true });
  if (Math.random() < 0.2) embers(a.x, a.y - a.h * 0.6, 1, { r: a.w * 0.3, rise: 130 });
}

// ------------------------------------------------------------------ fire tornado
function firenado(o, e, T) {
  if (KIND(o.el) !== 'fire' || T.hostile) return null;
  const W = T.W, H = 215 * W.k, R = FR, seed = rnd(0, 20), NS = 11;
  const axis = (e2, u) => e2.x + e2.dir * u * u * 30 + Math.sin(e2.t * 2.6 + u * 2.2 + seed) * 9 * u, wid = (u) => lerp(7, o.r * 0.95, Math.pow(u, 0.75));
  return {
    tick(e2, dt) {
      e2.acc = (e2.acc || 0) + dt * (crowded() ? 14 : 24);
      while (e2.acc > 1) { e2.acc--; const u = rnd(0.08, 0.85), q = Math.random();
        if (q < 0.5) { const s = rnd(24, 42) * W.k; G.parts.add({ shape: 'tongue' + ((Math.random() * 3) | 0), x: axis(e2, u) + rnd(-1, 1) * wid(u) * 0.85, y: e2.y - u * H, vx: rnd(-120, 120), vy: -rnd(180, 300), life: rnd(0.24, 0.38), size: s * 0.5, size2: s * 0.25, asp: 2, rot: rnd(-0.5, 0.5), ramp: R, a: 0.8, fin: 0.15 }); }
        else if (q < 0.7) embers(axis(e2, u), e2.y - u * H, 1, { r: wid(u), rise: 260 });
        else if (q < 0.85) dust(e2.x, e2.y, 1, 0, { speed: 190, size: 24, a: 0.34, front: true });
        else smoke(axis(e2, 1) + rnd(-1, 1) * o.r * 0.7, e2.y - H * 1.02, 1, { size: 46 * W.k, life: 1.4, a: 0.45, rise: 70, front: true }); }
    },
    draw(rd, e2, fade) {
      const t = e2.t, gy = e2.y, Hh = H * (0.3 + 0.7 * Math.min(1, t * 3.5));
      const rib = (near) => { for (let j = 0; j < 3; j++) { let qx = 0, qy = 0, qz = 0; for (let i = 0; i <= NS; i++) { const u = i / NS, an = j * TAU / 3 + t * 10 - u * 6.5, z = Math.sin(an), x = axis(e2, u) + Math.cos(an) * wid(u), y = gy - 4 - u * Hh;
        if (i && (z + qz > 0) === near) { const zz = Math.abs(z + qz) / 2, um = u - 0.5 / NS;
          if (near) { const w = (4 + 11 * zz) * (0.6 + um) * W.k; seg(rd, S.soft, qx, qy, x, y, w * 2.4, R[3], 0.4 * fade, 1, 2); seg(rd, S.soft, qx, qy, x, y, w, um < 0.3 ? R[1] : um < 0.65 ? R[2] : mix(R[2], R[3], 0.6), 0.85 * fade, 1, 2); }
          else seg(rd, S.soft, qx, qy, x, y, 5 * (0.6 + um), R[3], 0.3 * fade, 1, 2); }
        qx = x; qy = y; qz = z; } } };
      rib(false);      // the far side of the three flame ribbons, dim behind the column
      for (let i = 0; i < 9; i++) { const u = (i + 0.5) / 9, w = wid(u) * 1.5 + 8; spr(rd, PUFF(i), axis(e2, u), gy - 4 - u * Hh, w * 2, Hh / 9 * 2.7, seed + i + t * (i % 2 ? 1.6 : -1.3), [0.085, 0.05, 0.04], 0.62 * fade, 0); }      // the funnel: a dark silhouette
      for (let i = 0; i < 4; i++) { const u = (i + 0.3) / 7; spr(rd, S.glow, axis(e2, u), gy - 4 - u * Hh, wid(u) * 3 + 20, Hh * 0.3, 0, i ? R[3] : R[2], (0.55 - i * 0.1) * fade, 1); }      // fire glowing through its lower half
      rib(true);      // the near side, bright over it, thick where it faces us
      for (let i = 0; i < 5; i++) { const an = t * 2.2 + i * TAU / 5; spr(rd, PUFF(i), axis(e2, 1) + Math.cos(an) * o.r * 0.9, gy - Hh - 6 + Math.sin(an) * 9, o.r * 1.25, o.r, an, [0.12, 0.09, 0.08], 0.6 * fade, 0); }      // the smoke crown rolling over the rim
      for (let i = 0; i < 4; i++) { const an = t * 8 + i * TAU / 4, z = Math.sin(an), s = 11 + (i % 2) * 5; spr(rd, S['chunk' + (i & 1)], e2.x + Math.cos(an) * o.r * 0.8, gy - 12 - i * 9 + z * 5, s, s, an * 2, [0.42, 0.36, 0.3], (z > 0 ? 1 : 0.5) * fade, 0); }      // stones whirling at its foot
      hot(rd, e2.x, gy - 6, 16, R[2], fade, R[0]); spr(rd, S.glow, e2.x, gy - 2, o.r * 2.2, 22, 0, R[3], 0.5 * fade, 1);
      light(e2.x, gy - Hh * 0.4, o.r * 3, R[2], 0.6 * fade);
    },
  };
}

// ------------------------------------------------------------------ ring of fire nova
function fireNova(o, T) {
  const W = T.W, r = o.r, x = o.x, gy = floorOf(x, o.y, 220), R = o.el === 'blood' ? BLOODFIRE : FR;
  if (gy == null) return false;
  fronts(x, gy, r, W, R, { life: 0.72, run: 0.3, h: 92 });
  { const sd = rnd(0, 20); fx({ life: 0.7, paint(rd, e, u) { const q = easeOut3(Math.min(1, u / 0.45)), a = Math.min(1, (1 - u) * 2.2), H = (110 - 50 * u) * W.k;      // a ring of fire racing out along the floor
    for (const s of [-1, 1]) shade(rd, FK.wall, x + s * r * q * 0.62, gy - H * 0.5 + 2, r * (0.5 + 0.5 * q), H, 0, R[2], a, 0.75, 0, sd + s); } }); }
  sparks(x, gy - 10, 8 * W.n, { col: R[1], cool: R[3], speed: r * 3.2, arc: 2.6, floor: gy, life: 0.5 });
  embers(x, gy - 20, 8 * W.n, { r: r * 0.7, flat: 0.15, rise: 170, ramp: R.slice(1) });
  after(0.3, () => smoke(x, gy - 30, 4 * W.n, { r: r * 0.8, flat: 0.1, size: 44, life: 1.5, a: 0.3, rise: 60 }));
  mark('scorch', x, gy, r * 2, { el: o.el === 'blood' ? 'blood' : 'fire', dur: W.big ? 5 : 3.5 });
  if (W.big) shake(3 + W.tier * 2);
  return true;
}

// ------------------------------------------------------------------ napalm ground, fire walls, the serpent's wake
const CORONA = [SUN.hot, SUN.core, [1, 0.62, 0.12], [0.85, 0.25, 0.03]];
function fireField(o, e, T) {
  const rx = o.rx, W = T.W, R = T.fx === 'corona' ? CORONA : FR, follow = !!o.follow, np = clamp(Math.round(rx / 34), 3, 9), spots = [];
  for (let i = 0; i < np; i++) { let u = (i + 0.5) / np * 2 - 1 + rnd(-0.07, 0.07); if (follow && Math.abs(u) < 0.34) u = (u < 0 ? -1 : 1) * rnd(0.34, 0.5); spots.push([u, rnd(0.7, 1.2), rnd(0, 10)]); }      // (a field that follows its caster burns round him, not over him)
  return {
    tick(e2, dt) { e2.acc = (e2.acc || 0) + dt * (6 + rx * 0.05); while (e2.acc > 1) { e2.acc--; const s = Math.random() < 0.5 ? -1 : 1, x = e2.x + s * rx * rnd(0.72, 1), q = Math.random(); if (q < 0.55) tongues(x, e2.y - 3, 1, { r: 5, h: 32 * W.k, rise: 90, life: 0.4, ramp: R }); else if (q < 0.85) embers(e2.x + rnd(-rx, rx), e2.y - 10, 1, { r: 10, rise: 130, ramp: R.slice(1) }); else smoke(e2.x + rnd(-rx, rx) * 0.7, e2.y - 54, 1, { size: 38, life: 1.4, a: 0.3, rise: 70 }); } },
    draw(rd, e2, fade) {
      const gy = e2.y, t = e2.t, grow = Math.min(1, t * 2.5);
      spr(rd, S.scorch, e2.x, gy + 2, rx * 2.2, 22, 0, SOOT, 0.85 * fade, 0); spr(rd, S.seams, e2.x, gy + 3, rx * 1.9, 16, 0, R[2], (0.3 + 0.25 * Math.sin(t * 2.3)) * fade, 1);      // charred blotches, embers breathing in them
      { const H = (follow ? 54 : 84) * W.k * grow; shade(rd, FK.wall, e2.x, gy - H * 0.5 + 2, rx * 2.15, H, 0, R[2], 0.9 * fade, 0.75, 0, spots[0][2]); }      // the ground itself alight, edge to edge
      for (const sp of spots) flame(rd, sp[2] | 0, e2.x + sp[0] * rx * 0.92, gy, (follow ? 36 : 60) * W.k * sp[1] * grow * (1 - 0.35 * Math.abs(sp[0])), 0, R, 0.85 * fade, t + sp[2]);      // standing flame patches
      spr(rd, S.glow, e2.x, gy - 10, rx * 2.1, 46, 0, R[3], 0.25 * fade, 1); light(e2.x, gy - 30, rx * 1.8, R[2], 0.42 * fade);
    } };
}
function fireWall(o, e, T) {
  const rx = o.rx, W = T.W, R = FR, ns = clamp(Math.round(rx / 19), 4, 12), sd = rnd(0, 30);
  return {
    tick(e2, dt) { const g = Math.min(1, e2.t * 2.2); e2.acc = (e2.acc || 0) + dt * 22; while (e2.acc > 1) { e2.acc--; const x = e2.x + rnd(-rx, rx) * g, q = Math.random(), h = (1 - Math.abs(x - e2.x) / rx * 0.45) * 130 * W.k; if (q < 0.5) tongues(x, e2.y - h * 0.5, 1, { r: 6, h: h * 0.5, rise: 190, life: 0.4 }); else if (q < 0.8) embers(x, e2.y - h * 0.6, 1, { r: 10, rise: 220 }); else smoke(e2.x + rnd(-rx, rx) * 0.4 * g, e2.y - 150 * W.k, 1, { size: 44, life: 1.5, a: 0.36, rise: 100 }); } },
    draw(rd, e2, fade) {
      const gy = e2.y, t = e2.t, g = Math.min(1, t * 2.2);      // it grows from its middle out, tallest in the middle
      spr(rd, S.scorch, e2.x, gy + 2, rx * 2.25 * g, 20, 0, SOOT, 0.85 * fade, 0); spr(rd, S.glow, e2.x, gy - 24, rx * 2.2 * g, 80, 0, R[3], 0.18 * fade, 1);
      { const H = 210 * W.k, w = rx * 2.3 * g; under(rd, e2.x, gy - H * 0.3, w * 0.5, H * 0.42, 0.4 * fade);      // one body of fire the whole width (fxshader.js), dark behind it so it reads on any wall
        shade(rd, FK.wall, e2.x, gy - H * 0.5 + 3, w, H, 0, R[2], fade, 0.7, 0, sd); }
      for (let i = 0; i < ns; i += 2) { const u = (i + 0.5) / ns * 2 - 1, au = Math.abs(u), k = clamp((g - au) * 4 + 0.15, 0, 1); if (k <= 0.16 && au > g) continue; flame(rd, i, e2.x + u * rx, gy, (150 - 64 * au) * W.k * k, u * 0.12, R, 0.45 * fade, t + sd + i * 2.3); }
      light(e2.x, gy - 60, rx * 2.3, R[2], 0.5 * fade);
    } };
}
function fireZone(o, e, T) {
  if (T.hostile || KIND(o.el) !== 'fire') return null;
  if (o.style === 'wall') return T.fx === 'fire' ? fireWall(o, e, T) : null;
  if (o.style === 'field' && (T.fx === 'fire' || T.fx === 'corona')) return fireField(o, e, T);
  return null;
}
function wakeZone(o, e, T) {
  if (T.hostile) return null;
  const rx = o.rx, R = FR, sd = rnd(0, 40), k = T.W.k;
  return { tick(e2, dt) { if (Math.random() < dt * 5) embers(e2.x + rnd(-rx, rx), e2.y - 8, 1, { r: 6, rise: 110 }); },
    draw(rd, e2, fade) { const gy = e2.y; spr(rd, S.scorch, e2.x, gy + 2, rx * 2.4, 12, 0, SOOT, 0.75 * fade, 0); for (let i = 0; i < 3; i++) flame(rd, i, e2.x + (i - 1) * rx * 0.62, gy, (28 + 10 * ((i + 1) % 2)) * k, 0, R, 0.8 * fade, e2.t + sd + i * 3); light(e2.x, gy - 16, rx * 2.4, R[2], 0.3 * fade); } };
}

// ------------------------------------------------------------------ molten splash
function magma(x, gy, r, W, o = {}) {
  const sm = !!o.small, Hj = r * (sm ? 1.5 : 1.55) * (W.big && !sm ? 1.15 : 1), w0 = r * 0.3, life = sm ? 0.6 : 0.95, seed = rnd(0, 30), n = sm ? 6 : 10;
  pop(x, gy - 10, r * 0.4, F.core, 0.4);
  droplets(x, gy - Hj * 0.7, (sm ? 4 : 11) * W.n, { speed: r * 3.6, floor: gy, size: sm ? 5 : 8, arc: 1.9 });
  for (let i = N((sm ? 2 : 5) * W.n); i > 0; i--) G.parts.add({ shape: 'chunk' + (i & 1), x: x + rnd(-1, 1) * w0, y: gy - Hj * 0.8, vx: rnd(-1, 1) * r * 1.6, vy: -rnd(0.6, 1.4) * r * 2.4, g: 1400, life: rnd(0.7, 1.1), size: rnd(9, 16), rot: rnd(TAU), spin: rnd(-9, 9), col: [0.2, 0.1, 0.07], add: 0, floor: gy, bounce: 0.2 });      // lumps of crust thrown off the crown
  sparks(x, gy - Hj * 0.5, (sm ? 3 : 7) * W.n, { col: F.core, cool: F.deep, speed: r * 3.6, life: 0.5, floor: gy, arc: 2.2 }); embers(x, gy - Hj * 0.5, (sm ? 2 : 6) * W.n, { r: r * 0.4, rise: 170 });
  if (!sm) after(0.3, () => smoke(x, gy - Hj * 0.6, 3 * W.n, { r: r * 0.3, size: r * 0.5, life: 1.8, a: 0.36, rise: 70, front: true }));
  mark('crust', x, gy, r * (sm ? 1.7 : 2), { el: 'fire', dur: sm ? 3.5 : 6 });
  flashLight(x, gy - Hj * 0.4, r * 2.6, F.body, 0.9, sm ? 0.3 : 0.5);
  fx({ life, paint(rd, e, u) {
    const t = e.t, up = easeOut3(Math.min(1, t / 0.12)), fall = sstep((u - 0.45) / 0.55), h = Hj * up * (1 - fall * 0.85), a = 1 - sstep((u - 0.6) / 0.4);
    for (let i = 0; i < n; i++) { const v = (i + 0.5) / n, w = lerp(w0 * 1.5, w0 * 0.9, v) * (1 + 0.25 * noise1(i * 3.3 + t * 3, seed)); spr(rd, PUFF(i), x + (noise1(t * 4 + i, seed) - 0.5) * w0 * 0.5, gy - v * h, w * 2.3, h / n * 2.8 + 14, seed + i, [0.1, 0.05, 0.035], 0.9 * a, 0); }      // the crust shells first: a lumpy dark silhouette
    for (let i = 0; i < n; i++) { const v = (i + 0.5) / n, w = lerp(w0, w0 * 0.5, v); spr(rd, S.glow, x + Math.sin(t * 9 + i * 0.8 + seed) * w0 * 0.12, gy - v * h * 0.96, w * 2.2, h / n * 2.6 + 10, 0, ramp(MOLT, Math.min(1, v * 0.7 + fall * 0.35)), (0.85 - 0.3 * v) * a, 1); }      // one molten tube, yellow at the root cooling up the jet
    for (let i = 0; i < 4; i++) { const v = (i / 4 + t * 1.4) % 1, s = 9 + (i % 2) * 5; spr(rd, S['chunk' + (i & 1)], x + Math.sin(i * 2.4 + seed) * w0 * 0.5, gy - v * h, s, s, t * 3 + i, [0.14, 0.07, 0.05], a * Math.sin(v * Math.PI), 0); }      // crust floes riding it
    for (let i = 0; i < 5; i++) { const an = -Math.PI / 2 + (i - 2) * 0.5, d = w0 * (1.1 + 0.5 * up); spr(rd, PUFF(i), x + Math.cos(an) * d * 1.3, gy - h + Math.sin(an) * d * 0.7, w0 * 1.5, w0 * 1.5, seed + i, i % 2 ? F.body : F.core, 0.55 * a, 1); }      // a ragged crown
    spr(rd, S.glow, x, gy - 4, r * 1.3 * (0.5 + up * 0.5), 30, 0, F.body, 0.6 * a, 1); light(x, gy - h * 0.5, r * 2.4, F.body, 0.7 * a);
  } });
}
function magmaTele(o, e, T) {
  if (T.hostile || KIND(o.el) !== 'fire') return null; if (o.aftershock) return QUIET;
  const gp = groundAt(o.x, o.y, 240), gy = gp ? gp.y : o.y, fit = gp ? onPlat(gp, o.x, o.r) : null;
  return { tick(e2, dt, u) { if (fit && Math.random() < dt * (3 + 14 * u)) droplets(o.x + rnd(-1, 1) * fit[1] * 0.4, gy - 4, 1, { speed: 150 + 220 * u, floor: gy, size: 4, arc: 1, life: 0.6 }); },
    draw(rd, e2, u) { if (!fit) return; const pu = 0.7 + 0.3 * Math.sin(e2.t * 18), w = fit[1] * (0.4 + 0.6 * u);
      spr(rd, S.scorch, fit[0], gy + 2, w * 1.7, 14, 0, SOOT, 0.6 * u, 0); spr(rd, S.seams, fit[0], gy + 2, w * 1.5, 16, 0, mix(F.deep, F.core, u), u * pu, 1); spr(rd, S.glow, fit[0], gy - 4, fit[1] * 1.2 * u, 30 * u + 8, 0, F.body, 0.45 * u, 1);      // the floor splitting and glowing before it goes
      heroMark(rd, fit[0], gy, fit[1], F, u, e2.t); light(o.x, gy - 20, o.r * 1.5 * u, F.body, 0.4 * u); } };
}
function magmaBlast(o, e, T) {
  if (T.hostile || KIND(o.el) !== 'fire') return null;
  const gy = floorOf(o.x, o.y, 240); if (gy == null) return null;
  magma(o.x, gy, o.aftershock ? o.r * 1.3 : o.r, T.W, { small: !!o.aftershock });
  if (!o.aftershock && T.W.big && !o.quiet) shake(4 + T.W.tier * 2);
  return true;
}

// ------------------------------------------------------------------ the families' blasts (asked after a skill's own and the fx key's)
function blastHook(o, e, T) {
  if (T.hostile) return null;
  const k = KIND(o.el), role = T.role, f = T.fx;
  if (role === 'nova' && f === 'fire' && (k === 'fire' || o.el === 'blood')) return fireNova(o, T);
  if (k === 'phys' && ((role === 'nova' && f === 'shock') || (role === 'leap' && /smash|eruption|charge/.test(f || '')))) { const gy = floorOf(o.x, o.y, 240); if (gy == null) return null; slam(o.x, gy, o.r, T.W, !!o.aftershock); return true; }
  if (k === 'fire' && role === 'fissure' && (f === 'fire' || f === 'explosion')) {
    const gy = floorOf(o.x, o.y, 200); if (gy == null) return null;
    if (f === 'fire') magma(o.x, gy, o.r, T.W, { small: true });      // Molten Fissure: the floor splits and lava jets up, step by step
    else { explode(o.x, o.y, o.r, 'fire', { ...T.W, n: T.W.n * 0.6, big: false, ult: false }, { ry: o.ry, quiet: true }); droplets(o.x, gy - 8, 3, { speed: o.r * 5, floor: gy, size: 5 }); debris(o.x, gy - 6, 2, { col: BASALT, floor: gy, speed: o.r * 5, size: 9 }); }
    return true;
  }
  return null;
}

// ------------------------------------------------------------------ Wyrmflame Serpent (drawn from skillrun's KIND.proj)
const SBODY = [F.core, F.body, F.deep, [0.35, 0.05, 0.02], [0.12, 0.05, 0.04]], PLATE = [0.1, 0.04, 0.02];
/** The serpent's look for its flyer: { tick(e, dt), draw(rd, e) }, or null when the spell effects are off / quiet. */
export function serpentLook(a, tag) {
  const T = tagOf({ owner: a, ...tag }, 'proj'); if (!T || T.hostile) return null;
  const R = FR, K = 0.92 + 0.1 * T.W.tier, NP = 30, px = new Float32Array(NP), py = new Float32Array(NP); let n = 0, h = 0, lx = null, ly = 0, acc = 0;
  const pt = (i) => (h - 1 - i + NP * 2) % NP;      // i = 0: the newest point of the path
  return {
    tick(e, dt) {
      if (lx === null || Math.hypot(e.x - lx, e.y - ly) >= 8) { px[h] = e.x; py[h] = e.y; h = (h + 1) % NP; if (n < NP) n++; lx = e.x; ly = e.y; }
      acc += dt * 30; while (acc > 1 && n > 2) { acc--; if (Math.random() < 0.55) { const j = pt((Math.random() * n) | 0); embers(px[j], py[j], 1, { r: 10, rise: 120 }); } else if (n > 8) { const j = pt(n - 1 - ((Math.random() * 4) | 0)); smoke(px[j], py[j], 1, { size: 30, life: 0.9, a: 0.36, rise: 50, front: true }); } }
    },
    draw(rd, e) {
      const t = e.t, f = e.vx < 0 ? -1 : 1, ang = Math.atan2(e.vy, e.vx);
      for (let pass = 0; pass < 3 && n > 1; pass++) {      // the body on the head's own path: a dark tube, the heat ramp over it, then the ridge
        let qx = e.x, qy = e.y;
        for (let i = 0; i < n; i++) {
          const j = pt(i), x = px[j], y = py[j], u = (i + 0.5) / NP, w = 34 * K * Math.pow(1 - u, 0.65) * (1 + 0.08 * Math.sin(i * 0.9 - t * 14));
          if (pass === 0) seg(rd, S.soft, qx, qy, x, y, w * 1.5, [0.16, 0.03, 0.01], 0.8 * (1 - u), 0, 3);
          else if (pass === 1) { seg(rd, S.soft, qx, qy, x, y, w * 1.9, R[3], 0.4 * (1 - u * 0.7), 1, 3); seg(rd, S.soft, qx, qy, x, y, w, ramp(SBODY, u), 0.85 * (1 - u * 0.6), 1, 3); }
          else {
            if (u < 0.4) seg(rd, S.soft, qx, qy, x, y, w * 0.38, R[0], 0.7 * (1 - u / 0.4), 1, 2);
            if (i % 2 === 1 && u < 0.85) {      // a dorsal plate, a tongue of flame streaming back off it
              let tx = qx - x, ty = qy - y; const L = Math.hypot(tx, ty) || 1; tx /= L; ty /= L; let nx = ty, ny = -tx; if (ny > 0) { nx = -nx; ny = -ny; }
              const bx = x + nx * w * 0.4, by = y + ny * w * 0.4, d1x = nx * 0.8 - tx * 0.6, d1y = ny * 0.8 - ty * 0.6, hh = w * 0.6, ph = (t / 0.25 + i * 0.37) % 1, len = (12 + 14 * ph) * K * (1 - u * 0.5), d2x = nx * 0.42 - tx * 0.9, d2y = ny * 0.42 - ty * 0.9;
              spr(rd, S.spike, bx + d1x * hh * 0.5, by + d1y * hh * 0.5, hh * 0.42, hh, Math.atan2(d1y, d1x) + Math.PI / 2, PLATE, 0.95 * (1 - u), 0);
              spr(rd, S['tongue' + (i % 3)], bx + d1x * hh * 0.6 + d2x * len * 0.5, by + d1y * hh * 0.6 + d2y * len * 0.5, len * 0.5, len, Math.atan2(d2y, d2x) + Math.PI / 2, u < 0.35 ? R[1] : R[2], 0.85 * (1 - ph * 0.7) * (1 - u), 1);
            }
          }
          qx = x; qy = y;
        }
      }
      const hw = 96 * K, hh = 72 * K, c = Math.cos(ang), s = Math.sin(ang), hx = e.x + c * hw * 0.24, hy = e.y + s * hw * 0.24;      // the horned head, larger than the body, jaws open
      under(rd, hx, hy, hw * 0.55, hh * 0.55, 0.45); glow(rd, hx, hy, hw * 0.75, R[3], 0.45);
      sprM(rd, S.wyrm, hx, hy, c * hw, s * hw, -s * hh * f, c * hh * f, [1, 0.5, 0.16], 1, 0);
      sprM(rd, S.wyrm, hx, hy, c * hw, s * hw, -s * hh * f, c * hh * f, R[3], 0.4, 1);
      const jx = hx + c * hw * 0.14 - s * f * hh * 0.07, jy = hy + s * hw * 0.14 + c * f * hh * 0.07; hot(rd, jx, jy, 14 * K, R[2], 1, R[0]);      // fire in its throat
      spr(rd, S.taper, jx + c * hw * 0.3, jy + s * hw * 0.3, hw * 0.6, 12 * K * (0.8 + 0.4 * noise1(t * 12, 3)), ang, R[1], 0.7, 1);
      light(e.x, e.y, 270, R[2], 0.8);
    },
  };
}

// ------------------------------------------------------------------ the registry
export const DEFS = {
  fx: {
    meteor: { name: 'Meteor and Cooling Crust', cat: 'explosion', desc: 'A tumbling 3D rock with an ionised streak and a smoke contrail falls steeply onto a growing shadow in a thin gold rim; the layered fireball, molten droplets that land as glowing spots, basalt chunks, fire racing along the floor, the post shockwave, a crust whose seams cool.', uses: 'Meteor, Meteor Impact, Cataclysmic Dragon Slam; Armageddon, Meteor Shower, Cataclysm of Flame, Judgment of the Dragon King, Falling Stars, Prismatic Cataclysm, Moonfall Cataclysm (rain, in their element); Comet Dive, Sunfall Lance, Sunfall Dragon Dive (the hero is the comet).' },
    mushroom: { name: 'Mushroom Cloud', cat: 'explosion', desc: 'A falling bomb, then a fireball at the foot, fire and a dust skirt racing out along the floor, a narrow dark stem and a cap of puffs circulating round a vortex ring whose underside burns for 1.5 s and greys into smoke; hit-stop, shockwave.', uses: 'Tactical Nuke, The Grand Finale; Primordial Singularity (acid green).' },
    firework: { name: 'Peony Fireworks', cat: 'explosion', desc: 'A wobbling lift trail, a shell bursting above the foes: radial streaks, star heads with drooping tails on drag and gravity, glitter drifting down, crackle.', uses: 'Pyrotechnics, Firework Finale.' },
    groundslam: { name: 'Ground Slam', cat: 'explosion', desc: 'Floor slabs tipped up out of a dent, angular zig-zag cracks racing out with a lit lip, shaded rock chunks, low dust both ways; warm greys, clipped to the foothold.', uses: 'Ground Stomp, Primal Stomp, War Cry, Tiger Roar, Bulwark Nova (phys shock novas); phys leap landings (Leap Attack, Jump, Stage Dive, Heaven\'s Drop, Hook Swing).' },
    implode: { name: 'Implode to Nova', cat: 'explosion', desc: 'Motes spiral in on tapered comet paths onto a swelling ember circled by a tilted accretion arc, then a star-shaped pop grown from nothing over the layered explosion, a gold ring and sparks.', uses: 'Supernova Barrage.' },
    breath: { name: 'Rolling Dragon Breath', cat: 'fire', desc: 'A long cone of lumps rolling out of a small hot mouth: light yellow in the first fifth, cooling orange to red at low additive alpha over a dark underlay, licks peeling off both edges, smoke off the back half, embers; a 3D dragon head rises behind the Dragoon and the Dragon Knight.', uses: 'Fire Breath, Dragon Breath, Breath of the Wyrm, Flame Wave (every fire breath beam).' },
    burning: { name: 'Burning Bodies', cat: 'fire', desc: 'Flame tongues lick up a burning body from foot to shoulder, sized to its height, a thin smoke above.', uses: 'Every actor with a fire dot.' },
    firenado: { name: 'Fire Tornado', cat: 'fire', desc: 'A dark funnel from a white-hot foot widening to the top with fire glowing through its lower half, three flame ribbons spiralling round it (dim behind, bright and thick in front), a smoke crown, stones whirling at its foot; it leans into its travel.', uses: 'Dragon Tempest (Monk, Dragon Knight), every fire cyclone.' },
    flamering: { name: 'Ring of Fire Nova', cat: 'fire', desc: 'Fat flame tongues riding the two fronts left and right along the floor (a tall front row, a low red row trailing), char and embers behind; no plate, no flash.', uses: 'Flame Nova, Solar Flare (novas with fx fire; blood-red for blood).' },
    inferno: { name: 'Napalm Firestorm', cat: 'fire', desc: 'Charred blotches with breathing ember seams, standing flame patches of three out-of-phase tongues, a burning edge of small tongues taking turns, smoke; no fill, no rim.', uses: 'Napalm Zone, Corona (gold, round its caster), fire fields with fx fire.' },
    tongues: { name: 'Fire Wall of Tongues', cat: 'fire', desc: 'A wall growing from its middle out, tallest in the middle; each segment three out-of-phase tongues over char, sparks and a smoke column.', uses: 'Fire Wall.' },
    magma: { name: 'Molten Splash', cat: 'fire', desc: 'The floor splits and glows, then one mass of lava: a lumpy dark crust silhouette, a molten tube yellow at the root cooling up the jet, crust floes riding it, a ragged crown, droplets landing as glowing spots, a basalt crust.', uses: 'Volcano, Magma Geyser (fire eruptions); Molten Fissure (a small jet per step); Carpet Bomb (layered explosions per step).' },
    serpent: { name: 'Wyrmflame Serpent', cat: 'fire', desc: 'A thick tapered body on the head\'s own S path (yellow neck, red, smoke at the tail) over a dark tube, dorsal plates each streaming a flame tongue back, a horned head in profile with fire in its open jaws; low flame patches in its wake.', uses: 'Wyrmflame Serpent (Dragon Knight).' },
  },
  skill: {
    'Supernova Barrage': { tele: implodeTele, blast: implodeBlast },
    'Firework Finale': { tele: (o, e, T) => fireworkTele(o, e, T), blast: (o, e, T) => { if (T.hostile) return null; shell(o.x, burstY(o), o.r * 1.5, T.W, true); return true; } },
  },
  looks: {
    tele: { meteor: meteorTele, nuke: nukeTele, firework: fireworkTele, eruption: magmaTele },
    blast: { meteor: meteorBlast, nuke: nukeBlast, eruption: magmaBlast, firework: (o, e, T) => { if (T.hostile) return null; shell(o.x, burstY(o), o.r, T.W, false); return true; } },
    zone: { serpentwake: wakeZone },
  },
  hooks: {
    blast: blastHook, beam: breathLook, cyclone: firenado, zone: fireZone, status: burning, leap: cometLeap,
    // these novas are carried by their fronts: the plain ring that skillrun adds is swallowed
    flash: (a, sk, info) => sk.kind === 'nova' && info.shape === 'ring' && ((sk.fx === 'fire' && (sk.el === 'fire' || sk.el === 'blood')) || (sk.fx === 'shock' && sk.el === 'phys')),
  },
};
