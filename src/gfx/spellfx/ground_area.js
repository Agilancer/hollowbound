// Area spells of the ground family (a telegraph while the blast waits, then the blast), fissures that open along
// their line, and strikes from above.
import { G, rnd, clamp, S, TAU, pal, PAL, spr, sprM, seg, glow, hot, dome, under, flare, path, mul, WHITE, INK, STEEL, STEEL_BODY, fx, after, sparks, puffs, smoke, debris, shards, motes, dust, tongues,
  groundAt, mark, light, flashLight, flash, hitStop, shake, shockwave, N, seeded, easeOut, easeOut3, lerp } from './kit.js';
import { explode, shockRing, pop, heroMark } from './elem.js';
import { ROCK, BONE, IRON, INK2, WIND, ctxOf, spikesUp, stick } from './ground_kit.js';

const small = (W, k = 0.5) => ({ ...W, n: W.n * k, big: false, ult: false });
const boom = (C, el = C.el) => explode(C.x, C.y, C.r, el, C.W, { ry: C.ry, mine: C.T.mine, quiet: C.o.quiet });
const INKS = [[0.02, 0.01, 0.04], [0.05, 0.02, 0.09], [0.08, 0.04, 0.13]];
/** where a drop of skillrun's (Sun Slam, Moonfall) is at u 0..1 of the wait, so a look can ride it */
const dropAt = (C, u) => { const q = u * u, dx = -C.f * (160 + 120 * (C.o.power || 0)); return [C.x + dx * (1 - q), C.gy - 30 - 560 * (1 - q)]; };
/** the spears of one fall: the same fan for the wait and the landing */
function fan(C, n = 5) { const R = seeded((C.x * 13) | 0), out = []; for (let j = 0; j < n; j++) { const u = n > 1 ? j / (n - 1) * 2 - 1 : 0, dx = C.f * 0.34 + u * 0.16, L = Math.hypot(dx, 1); out.push({ off: u * C.r * 0.7 + (R() - 0.5) * 14, dx: dx / L, dy: 1 / L, lead: R() * 0.07 }); } return out; }
/** a disc that rides a falling rock and hides it: spawned from the wait's first tick, so it draws after the rock */
function rider(C, paint) { let made = false; return { tick(e) { if (made) return; made = true; fx({ life: 9, tick: () => e.t < 0, paint(rd, e2) { const u = clamp(1 + e.t / (C.o.delay || 1), 0, 1), [px, py] = dropAt(C, u); paint(rd, px, py, u, e2.t); } }); }, draw() {} }; }

const AREA = {
  // ---- eruptions
  quake: { raw: true,      // the floor trembling open, then rock spikes thrusting up across the whole footprint
    tele: (C) => ({ tick() { if (G.frame % 5 === 0) dust(C.x + rnd(-C.r, C.r), C.gy, 1, 0, { speed: 40, size: 16, a: 0.3 }); if (G.frame % 8 === 0) debris(C.x + rnd(-C.r, C.r), C.gy - 2, 1, { speed: 170, size: 5, floor: C.gy, col: ROCK, arc: 0.8 }); },
      draw(rd, e, u) { spr(rd, S.crack, C.x, C.gy + 2, C.r * 2 * (0.3 + 0.7 * u), C.r * 0.3, 0, [0.03, 0.025, 0.025], 0.85 * u, 0); } }),
    boom(C) { const { x, gy, r, W } = C;
      spikesUp(x, gy, r, { n: Math.round(r / 18) + W.tier, h: 135 * W.k, w: 34, col: ROCK, life: 1.25, layer: 'mid' });
      debris(x, gy - 6, 10 * W.n, { floor: gy, speed: r * 4, size: 11, col: ROCK }); dust(x, gy, 10 * W.n, 0, { speed: r * 3, size: r * 0.3, front: true });
      shockRing(x, gy - 8, r, r * 0.22, [0.9, 0.85, 0.74], { a: 0.55, delay: 0.02 }); mark('crack', x, gy, r * 2.2, { dur: 6 }); },
    after(C) { spikesUp(C.x, C.gy, C.r, { n: 3, h: 70 * C.W.k, w: 26, col: ROCK, life: 0.9, layer: 'mid' }); debris(C.x, C.gy - 6, 3, { floor: C.gy, speed: 300, size: 8, col: ROCK }); dust(C.x, C.gy, 3, 0, { speed: 160, size: 24 }); } },
  crystal: { raw: true,      // a burst of faceted crystal in two hues
    tele: (C) => ({ draw(rd, e, u) { for (let i = 0; i < 5; i++) { const px = C.x + Math.sin(i * 2.4) * C.r * 0.8, a = Math.max(0, Math.sin(e.t * 14 + i * 1.7)) * u; flare(rd, px, C.gy - 4, 16, i % 2 ? C.pl.cyan || C.pl.core : C.pl.core, a, 0.5); } } }),
    boom(C) { const { x, y, gy, r, W, pl } = C, cy = pl.cyan || PAL.arcane.cyan;
      pop(x, gy - 50, r * 0.6, pl.core, 0.45);
      spikesUp(x, gy, r, { sh: S.crystal, n: Math.round(r / 20) + W.tier, h: 150 * W.k, w: 42, lean: 0.5, col: [pl.core[0] * 0.7 + 0.3, pl.core[1] * 0.7 + 0.3, 1], add: 0.3, rim: pl.deep, glint: WHITE, life: 1.1, layer: 'mid' });
      shards(x, gy - 30, 7 * W.n, { col: pl.body, speed: r * 3.2, floor: gy, size: 9, add: 0.7 }); shards(x, gy - 30, 5 * W.n, { col: cy, speed: r * 3.4, floor: gy, size: 8, add: 0.7 });
      shockRing(x, y, r, C.ry, pl.body); sparks(x, gy - 20, 6 * W.n, { col: pl.core, cool: pl.deep, speed: r * 3.4, floor: gy });
      if (W.big) mark('glyph', x, gy, r * 1.6, { el: C.el, dur: 2.4 }); flashLight(x, gy - 60, r * 2.6, pl.body, 0.9, 0.32); } },
  shspike: { raw: true,      // black spikes on a teal rim, a grave moon rising behind them
    tele: (C) => ({ draw(rd, e, u) { spr(rd, S.splat, C.x, C.gy + 2, C.r * 2 * u, 18, 0, PAL.shadow.dark, 0.9, 0); spr(rd, S.streak, C.x, C.gy - 2, C.r * 2 * u, 4, 0, PAL.shadow.rim, 0.6 * u, 1); } }),
    boom(C) { const { x, gy, r, W } = C, sh = PAL.shadow;
      fx({ life: 1.3, layer: 'back', paint(rd, e, u) { const a = Math.min(1, e.t * 6) * (1 - u * u), my = gy - 60 - 190 * W.k * easeOut(Math.min(1, e.t / 0.7)), R = 62 * W.k; glow(rd, x, my, R * 2, sh.deep, 0.6 * a); spr(rd, S.gr_moon, x, my, R * 2, R * 2, -0.3, [0.72, 0.66, 0.9], 0.85 * a, 0); spr(rd, S.ringT, x, my, R * 2 + 5, R * 2 + 5, 0, sh.rim, 0.5 * a, 1); } });
      spikesUp(x, gy, r, { n: Math.round(r / 17) + W.tier, h: 160 * W.k, w: 28, lean: 0.45, col: [0.1, 0.07, 0.15], rim: sh.rim, life: 1.1, layer: 'mid' });
      puffs(x, gy - 20, 7 * W.n, { r: r * 0.5, flat: 0.2, size: r * 0.5, grow: 1.7, speed: r * 1.6, life: 0.6, ramp: INKS, add: 0, a: 0.8, g: -20, drag: 3 });
      for (let i = N(5 * W.n); i > 0; i--) G.parts.add({ shape: 'wisp', x: x + rnd(-r, r) * 0.8, y: gy - rnd(10, 60), vy: -rnd(50, 130), life: rnd(0.6, 1), size: rnd(20, 34), col: sh.body, add: 0.5, a: 0.7, fin: 0.2, curl: 40 });
      shockRing(x, gy - 8, r, r * 0.22, sh.rim, { a: 0.6 }); flashLight(x, gy - 50, r * 2, sh.body, 0.5, 0.3); },
    after(C) { spikesUp(C.x, C.gy, C.r, { n: 3, h: 80 * C.W.k, w: 22, col: [0.1, 0.07, 0.15], rim: PAL.shadow.rim, life: 0.8, layer: 'mid' }); } },
  geyser: { raw: true,      // a pool swelling, then a column of the stuff standing up and falling back in drops
    tele: (C) => ({ tick() { if (G.frame % 6 === 0) G.parts.add({ shape: 'bubble', x: C.x + rnd(-C.r, C.r) * 0.7, y: C.gy - 3, vy: -rnd(10, 40), life: rnd(0.3, 0.6), size: 4, size2: rnd(12, 20), col: C.pl.core, a: 0.85 }); },
      draw(rd, e, u) { spr(rd, S.splat, C.x, C.gy + 2, C.r * 1.8 * u, 16, 0, mul(C.pl.deep, 0.5), 0.9, 0); spr(rd, S.streak, C.x, C.gy - 1, C.r * 1.2 * u, 4, 0, C.pl.core, 0.5 * u, 1); } }),
    boom(C) { const { x, gy, r, W, pl, el } = C, H = 300 * W.k;
      fx({ life: 0.8, paint(rd, e, u) {
        const h = H * (e.t < 0.1 ? easeOut(e.t / 0.1) : 1 - Math.pow(Math.max(0, (e.t - 0.3) / 0.5), 2)), a = Math.min(1, (1 - u) * 3), n = 8; if (h < 8) return;
        for (let i = 0; i < n; i++) { const v = (i + 0.5) / n, w = r * 0.5 * (1.15 - 0.6 * v) * (1 + 0.12 * Math.sin(e.t * 16 + i * 1.7)), yy = gy - h * v, sx = x + Math.sin(e.t * 12 + i) * 4; spr(rd, S['puff' + (i & 3)], sx, yy, w * 2.2, h / n * 2.7, 0, mul(pl.deep, 0.75), 0.95 * a, 0); spr(rd, S['puff' + ((i + 1) & 3)], sx - w * 0.15, yy, w * 1.5, h / n * 2.2, 0, pl.body, 0.55 * a, 0.6); }
        spr(rd, S.streak, x - r * 0.16, gy - h * 0.5, h * 0.8, 6, Math.PI / 2, pl.hot, 0.55 * a, 1); glow(rd, x, gy - h, r * 0.5, pl.body, 0.5 * a); light(x, gy - h * 0.5, r * 2.4, pl.body, 0.5 * a);
      } });
      for (let i = N(15 * W.n); i > 0; i--) G.parts.add({ shape: 'drop', x: x + rnd(-r, r) * 0.3, y: gy - rnd(20, 80), vx: rnd(-r, r) * 1.7, vy: -rnd(320, 760) * Math.sqrt(W.k), g: 1100, life: rnd(0.7, 1.2), size: rnd(7, 13), asp: 1.7, orient: true, col: i % 3 ? pl.body : pl.core, add: el === 'blood' ? 0.15 : 0.4, floor: gy, bounce: 0 });
      puffs(x, gy - 20, 5 * W.n, { r: r * 0.4, size: r * 0.6, grow: 1.7, speed: r * 0.9, life: 0.9, ramp: [mul(pl.body, 0.55), mul(pl.deep, 0.8), mul(pl.deep, 0.5)], a: 0.45, add: 0.25, g: -14, fin: 0.2 });
      shockRing(x, gy - 8, r, r * 0.22, pl.core, { a: 0.6 }); mark('splat', x, gy, r * 1.9, { el, dur: 4.5 }); flashLight(x, gy - 80, r * 2.2, pl.body, 0.6, 0.3); },
    after(C) { for (let i = N(4); i > 0; i--) G.parts.add({ shape: 'drop', x: C.x, y: C.gy - 10, vx: rnd(-90, 90), vy: -rnd(200, 420), g: 1100, life: 0.8, size: rnd(6, 10), asp: 1.7, orient: true, col: C.pl.body, add: 0.3, floor: C.gy, bounce: 0 }); mark('splat', C.x, C.gy, C.r * 1.4, { el: C.el, dur: 3 }); } },
  // ---- things from the sky
  spears: { raw: true,      // a fan of spears coming down together, left standing in the floor
    tele(C) { const F = fan(C); return { draw(rd, e) { for (const s of F) { const tl = -e.t - s.lead, k = 1 - tl / 0.2; if (k < 0) continue; const kk = Math.min(1, k), tx = C.x + s.off - s.dx * 620 * (1 - kk), ty = C.gy + 5 - s.dy * 620 * (1 - kk), th = Math.atan2(s.dy, s.dx);
      if (kk < 1) { seg(rd, S.taper, tx - s.dx * 50, ty - s.dy * 50, tx - s.dx * 330, ty - s.dy * 330, 16, STEEL_BODY, 0.4, 1); seg(rd, S.line, tx - s.dx * 50, ty - s.dy * 50, tx - s.dx * 240, ty - s.dy * 240, 2.5, STEEL, 0.7, 1); }
      spr(rd, S.lance, tx - s.dx * 68, ty - s.dy * 68, 150, 14, th, IRON, 1, 0); } } }; },
    boom(C) { const { x, gy, r, W } = C; for (const s of fan(C)) stick(S.lance, x + s.off, gy + 5, 150, 14, Math.atan2(s.dy, s.dx), IRON, { life: 1.2 });
      dust(x, gy, 7 * W.n, 0, { speed: r * 2.6, size: 26 }); debris(x, gy - 6, 5 * W.n, { floor: gy, speed: r * 3.2, size: 8, col: ROCK }); sparks(x, gy - 8, 8 * W.n, { col: [1, 0.88, 0.62], cool: [0.6, 0.3, 0.1], speed: r * 3.4, life: 0.3, floor: gy });
      shockRing(x, gy - 8, r, r * 0.22, STEEL, { a: 0.6, delay: 0.02 }); mark('crack', x, gy, r * 1.5, { dur: 3.5 }); flashLight(x, gy - 20, r * 1.6, STEEL, 0.4, 0.14); } },
  starfall: {      // a star with a long tail, slanting in
    tele: (C) => ({ draw(rd, e, u) { const pl = PAL.astral, q = u * u, hx = C.x - C.f * 250 * (1 - q), hy = C.y - 640 * (1 - q), L = Math.hypot(250, 640), dx = C.f * 250 / L, dy = 640 / L, k = C.W.k, tl = 260 * (0.4 + 0.6 * u);
      seg(rd, S.taper, hx, hy, hx - dx * tl, hy - dy * tl, 34 * k, pl.deep, 0.6, 1); seg(rd, S.taper, hx, hy, hx - dx * tl * 0.8, hy - dy * tl * 0.8, 12 * k, pl.body, 0.9, 1); seg(rd, S.line, hx, hy, hx - dx * tl * 0.5, hy - dy * tl * 0.5, 3, pl.hot, 1, 1);
      flare(rd, hx, hy, 40 * k, pl.core, 1, e.t * 5, 0.8); hot(rd, hx, hy, 20 * k, pl.body, 1); light(hx, hy, 260, pl.body, 0.7); } }),
    boom(C) { const { x, y, r, W } = C, pl = PAL.astral; boom(C, 'astral');
      fx({ life: 0.3, paint(rd, e, u) { const a = (1 - u) * (1 - u), q = 0.5 + 0.5 * easeOut(u); spr(rd, S.streak, x, y, r * 2.8 * q, 12, 0, pl.deep, a, 1); spr(rd, S.streak, x, y, r * 2.5 * q, 4, 0, pl.core, a, 1); spr(rd, S.streak, x, y, r * 2 * q, 10, Math.PI / 2, pl.deep, a, 1); spr(rd, S.streak, x, y, r * 1.8 * q, 3.5, Math.PI / 2, pl.core, a, 1); } });
      motes(x, y, 8 * W.n, { r: r * 0.4, col: pl.cyan, speed: r * 1.6, rise: 20, life: 0.9, shape: 'star', size: 13 }); } },
  sun: { nomark: false,      // a sun coming down: a solid disc, a turning corona of tongues
    tele: (C) => rider(C, (rd, px, py, u, t) => { const pf = PAL.fire, R = 60 * C.W.k * (0.75 + 0.25 * u);
      glow(rd, px, py, R * 2.3, pf.deep, 0.55); for (let j = 0; j < 11; j++) { const an = j / 11 * TAU + t * 1.3, fl = 1 + 0.25 * Math.sin(t * 17 + j * 2.1); spr(rd, S['tongue' + (j % 3)], px + Math.cos(an) * R * 1.16, py + Math.sin(an) * R * 1.16, R * 0.5, R * 0.85 * fl, an + Math.PI / 2, pf.body, 0.85, 1); }
      spr(rd, S.gr_disc, px, py, R * 2, R * 2, 0, [1, 0.66, 0.16], 1, 0); spr(rd, S.gr_disc, px, py, R * 1.9, R * 1.9, 0, pf.core, 0.45, 1); spr(rd, S.puff1, px, py, R * 1.5, R * 1.5, t * 0.7, pf.deep, 0.35, 0); glow(rd, px, py, R * 0.45, pf.hot, 0.6); light(px, py, 460, pf.body, 0.9); }),
    boom(C) { const { x, y, r, W } = C, pf = PAL.fire; boom(C, 'fire');
      fx({ life: 0.34, paint(rd, e, u) { const a = (1 - u) * (1 - u), q = 0.5 + 0.5 * easeOut(u); spr(rd, S.streak, x, y, r * 3.2 * q, 18, 0, pf.deep, a, 1); spr(rd, S.streak, x, y, r * 2.8 * q, 5, 0, pf.core, a, 1); } });
      for (let i = N(11 * W.n); i > 0; i--) { const an = rnd(TAU); G.parts.add({ shape: 'tongue' + (i % 3), x: x + Math.cos(an) * r * 0.4, y: y + Math.sin(an) * r * 0.3, vx: Math.cos(an) * r * 2.3, vy: Math.sin(an) * r * 1.7, drag: 3, life: rnd(0.35, 0.55), size: 26, size2: 12, asp: 2, rot: an + Math.PI / 2, ramp: pf.life, a: 0.9 }); }
      flash(0.12, pf.core); } },
  moon: {      // a cratered moon in a cold halo
    tele: (C) => rider(C, (rd, px, py, u, t) => { const pc = PAL.cold, R = 62 * C.W.k * (0.75 + 0.25 * u);
      glow(rd, px, py, R * 2.4, pc.deep, 0.5); spr(rd, S.gr_moon, px, py, R * 2, R * 2, -0.3, [0.86, 0.93, 1], 1, 0); spr(rd, S.ringT, px, py, R * 2 + 5, R * 2 + 5, 0, pc.core, 0.6, 1);
      spr(rd, S.taper, px + C.f * R * 0.9 * 0.37, py - R * 1.6, R * 2.6, R * 1.3, Math.atan2(-560, C.f * 200), pc.deep, 0.3, 1); light(px, py, 420, pc.body, 0.8);
      if (G.frame % 4 === 0) motes(px, py, 1, { r: R, shape: 'rime', col: pc.core, size: 12, rise: 0, life: 0.6 }); }),
    boom(C) { const { x, y, gy, r, W } = C, pc = PAL.cold; boom(C, 'cold');
      fx({ life: 0.55, paint(rd, e, u) { const a = (1 - u) * (1 - u); spr(rd, S.pillar, x, gy - 300, 100 * W.k * (1 - u * 0.4), 620, 0, pc.body, 0.45 * a, 1); spr(rd, S.moon, x, y - r * 0.3 - 70 * u, r * 0.9, r * 0.9, -0.5, pc.core, 0.7 * a, 1); } });
      for (let i = N(6 * W.n); i > 0; i--) G.parts.add({ shape: 'moon', x: x + rnd(-r, r) * 0.5, y: y + rnd(-r, r) * 0.3, vx: rnd(-r, r) * 1.6, vy: -rnd(60, 300), g: 500, life: rnd(0.5, 0.9), size: rnd(10, 18), size2: 4, rot: rnd(TAU), spin: rnd(-6, 6), col: pc.core, a: 0.9 }); } },
  bigbang: {      // matter spiralling in on a dark heart, then everything at once
    tele: (C) => ({ draw(rd, e, u) { const { x, y, r, pl } = C, cy = pl.cyan || PAL.arcane.cyan, n = 14, R = seeded(77);
      for (let i = 0; i < n; i++) { const k = R(), an = i / n * TAU + u * 3.4 + k, rad = r * 1.5 * Math.pow(1 - u, 1.2) * (0.6 + 0.4 * k) + 10, px = x + Math.cos(an) * rad, py = y + Math.sin(an) * rad * 0.8, tx = x + Math.cos(an - 0.5) * (rad + 34), ty = y + Math.sin(an - 0.5) * (rad + 34) * 0.8; seg(rd, S.taper, px, py, tx, ty, 8, i % 2 ? pl.body : cy, 0.3 + 0.7 * u, 1); glow(rd, px, py, 4, WHITE, 0.6 * u); }
      glow(rd, x, y, 50 * u + 16, pl.deep, 0.7); under(rd, x, y, 26 * u + 8, 26 * u + 8, 0.95, INK); spr(rd, S.arc, x, y, 66 * u + 22, 66 * u + 22, -e.t * 9, pl.core, 0.9, 1); spr(rd, S.streak, x, y, 130 * u + 30, 5, -0.3, cy, 0.8 * u, 1); light(x, y, 260, pl.body, 0.6 * u); } }),
    boom(C) { const { x, y, r, ry, W, pl } = C, cy = pl.cyan || PAL.arcane.cyan; boom(C, 'arcane'); pop(x, y, r * 1.05, pl.core, 0.5, 0.06);
      fx({ life: 0.4, paint(rd, e, u) { const a = (1 - u) * (1 - u), q = 0.4 + 0.6 * easeOut3(u), q2 = easeOut3(clamp((e.t - 0.1) / 0.26, 0, 1)); spr(rd, S.streak, x, y, r * 3.3 * q, 20, 0, pl.deep, a, 1); spr(rd, S.streak, x, y, r * 3 * q, 5, 0, pl.hot, a, 1); spr(rd, S.streak, x, y, r * 2.1 * q, 12, Math.PI / 2, pl.deep, a, 1); for (const d of [0.7, -0.7]) spr(rd, S.streak, x, y, r * 1.7 * q, 5, d, cy, a * 0.8, 1); if (q2 > 0) spr(rd, S.shock, x, y, r * 2 * q2, ry * 2 * q2, 0, cy, a, 1); } });
      motes(x, y, 9 * W.n, { r: r * 0.4, col: cy, speed: r * 1.8, rise: 10, life: 1, shape: 'star', size: 13 }); flash(0.14, pl.core); if (W.big && !W.ult) shockwave(x, y, pl.core, 0.7); } },
  arcboom: {      // a pinhole of nothing with a tilted arc of light round it, then the arcane blast
    tele: (C) => ({ draw(rd, e, u) { const { x, y, pl } = C; glow(rd, x, y, 40 * u + 14, pl.deep, 0.6); under(rd, x, y, 16 * u + 8, 16 * u + 8, 0.95, INK); spr(rd, S.arc, x, y, 44 * u + 22, 44 * u + 22, -e.t * 10, pl.body, 0.9, 1); spr(rd, S.streak, x, y, 100 * u + 30, 5, -0.35, pl.cyan || pl.core, 0.8, 1); } }),
    boom(C) { boom(C); puffs(C.x, C.y, 4 * C.W.n, { r: C.r * 0.2, size: C.r * 0.5, grow: 1.6, speed: C.r * 1.6, life: 0.45, ramp: INKS, add: 0, a: 0.7, drag: 3 }); } },
  spout: { raw: true,      // a spout of wind: a funnel standing up out of the mark for a breath, dust rolling out from its foot
    tele: (C) => ({ draw(rd, e, u) { for (let i = 0; i < 4; i++) { const ph = e.t * 12 + i * 1.6, c = Math.cos(ph), s = Math.sin(ph); spr(rd, S.streak, C.x + c * C.r * 0.7 * u, C.gy - 6 + s * 6, C.r * 0.8, 6, 0, WIND.lit, (s > 0 ? 0.6 : 0.25) * u, 1); } } }),
    boom(C) { const { x, gy, r, W } = C, H = 330 * W.k, n = 10;
      fx({ life: 0.8, paint(rd, e, u) {
        const g = easeOut(Math.min(1, e.t / 0.14)), a = u < 0.5 ? 1 : 1 - (u - 0.5) * 2;
        for (let pass = 0; pass < 2; pass++) for (let i = 0; i < n; i++) { const v = i / (n - 1), w = lerp(r * 0.22, r * 0.95, Math.pow(v, 0.8)), yy = gy - 6 - v * H * g, sx = x + Math.sin(e.t * 6 + v * 3) * 10 * v, ph = e.t * 22 + i * 0.9, c = Math.cos(ph), s = Math.sin(ph);
          if (!pass) spr(rd, S.puff0, sx, yy, w * 2, H / n * 2.6, 0, WIND.deep, 0.42 * a, 0); else spr(rd, S.streak, sx + c * w * 0.5, yy, w * (1.1 + 0.5 * Math.abs(s)), 7 + 6 * v, 0.14 * c, s > 0 ? WIND.lit : WIND.body, (s > 0 ? 0.85 : 0.3) * a, 1); }
        for (const s of [-1, 1]) { const d = r * easeOut3(Math.min(1, e.t / 0.2)), h = 80 * W.k, w = h * 0.8; sprM(rd, S.sweep, x + s * (d - w * 0.336), gy - h * 0.46, s * w, 0, 0, h, WIND.lit, 0.5 * Math.max(0, 1 - e.t / 0.35), 1); }
      } });
      dust(x, gy, 10 * W.n, 0, { speed: r * 3.2, size: 30, a: 0.4, front: true });
      for (let i = N(7 * W.n); i > 0; i--) G.parts.add({ shape: 'chunk' + (i & 1), x: x + rnd(-r, r) * 0.3, y: gy - rnd(4, 40), vx: rnd(-140, 140), vy: -rnd(300, 620), g: 700, life: rnd(0.6, 1), size: rnd(4, 8), rot: rnd(TAU), spin: rnd(-14, 14), col: [0.42, 0.4, 0.3], add: 0, floor: gy, bounce: 0.3 });
      shockRing(x, gy - 8, r, r * 0.22, WIND.lit, { a: 0.5 }); } },
  bomb: { raw: true,      // a concussion grenade: a small hot heart, a grey ball of smoke, two pressure rings, stars
    boom(C) { const { x, y, gy, r, ry, W } = C, pf = PAL.fire;
      pop(x, y, r * 0.7, [1, 0.92, 0.72], 0.5);
      puffs(x, y, 7 * W.n, { r: r * 0.3, size: r * 0.62, grow: 1.6, speed: r * 0.9, life: 0.42, ramp: [pf.hot, pf.core, [0.55, 0.45, 0.36], [0.2, 0.18, 0.17]], a: 0.5, g: -90 });
      shockRing(x, y, r, ry, STEEL); shockRing(x, y, r * 0.72, ry * 0.72, STEEL, { delay: 0.16, a: 0.5 });
      after(0.1, () => smoke(x, y - r * 0.2, 5 * W.n, { r: r * 0.45, size: r * 0.7, life: 1.6, rise: 60, col: [0.3, 0.28, 0.26], a: 0.5 }));
      sparks(x, y, 8 * W.n, { col: pf.core, cool: pf.deep, speed: r * 4.2, life: 0.4, floor: C.gp ? gy : null });
      if (C.gp) { dust(x, gy, 8 * W.n, 0, { speed: r * 3, size: 28 }); debris(x, gy - 6, 5 * W.n, { floor: gy, speed: r * 3.4, size: 9, col: [0.3, 0.27, 0.25] }); mark('scorch', x, gy, r * 1.7, { el: 'fire', dur: 3.5 }); }
      motes(x, y - 20, 5 * W.n, { r: r * 0.6, col: [1, 0.92, 0.55], rise: 40, life: 0.9, shape: 'star', size: 12, speed: 80 });
      flashLight(x, y, r * 2.4, pf.body, 0.8, 0.28); } },
  // ---- blades
  fangs: { raw: true,      // blades stabbing up out of the floor in a fan
    tele: (C) => ({ draw(rd, e, u) { spr(rd, S.streak, C.x, C.gy - 2, C.r * 2 * u, 5, 0, C.pl.body, (0.4 + 0.4 * Math.sin(e.t * 30)) * u, 1); } }),
    boom(C) { const { x, y, gy, r, W, pl, el } = C;
      spikesUp(x, gy, r * 0.8, { sh: S.blade, n: 3 + W.tier, w: 30 * W.k, h: 170 * W.k, lean: 0.4, col: [0.93, 0.9, 0.92], glint: pl.hot, rim: pl.deep, life: 0.75, spread: 0.06, bury: 0.32, layer: 'back', prof: (d) => 1 - 0.3 * d });
      for (let i = N(11 * W.n); i > 0; i--) { const a = -Math.PI / 2 + rnd(-1.3, 1.3), v = r * rnd(1.6, 4); G.parts.add({ shape: 'drop', x: x + rnd(-r, r) * 0.5, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 1000, life: rnd(0.4, 0.75), size: rnd(6, 11), asp: 1.7, orient: true, col: i % 3 ? pl.body : pl.core, add: 0.15, floor: gy, bounce: 0 }); }
      sparks(x, gy - 10, 5 * W.n, { col: [1, 0.88, 0.62], cool: [0.6, 0.3, 0.1], speed: r * 3, life: 0.25, floor: gy }); dust(x, gy, 4 * W.n, 0, { speed: r * 2, size: 22, a: 0.3 });
      shockRing(x, gy - 8, r, r * 0.22, pl.body, { a: 0.6 }); mark(el === 'blood' ? 'splat' : 'crack', x, gy, r * 1.5, { el, dur: 3.5 }); flashLight(x, y, r * 1.8, pl.body, 0.6, 0.2); } },
  crosscut: { raw: true, nomark: true,      // two great cuts crossing the whole footprint, a flurry of small ones, the lines hanging a moment
    tele: (C) => ({ draw(rd, e, u) { flare(rd, C.x, C.y, 26 * u, C.el === 'phys' ? STEEL : C.pl.core, u, 0.6, 0.5); } }),
    boom(C) { const { x, y, gy, r, W, pl, el } = C, phys = el === 'phys', body = phys ? STEEL_BODY : pl.body, deep = phys ? [0.4, 0.36, 0.3] : pl.deep, R = seeded((x * 3) | 0), cuts = [{ an: -0.5, t0: 0, L: r * 2.9, w: 16 }, { an: 0.5, t0: 0.07, L: r * 2.9, w: 16 }];
      for (let i = 0; i < 5 + W.tier * 2; i++) cuts.push({ an: (R() - 0.5) * 2.4, t0: 0.03 + R() * 0.24, L: r * (0.8 + R() * 0.9), w: 8, ox: (R() - 0.5) * r * 1.1, oy: (R() - 0.5) * r * 0.7 });
      fx({ life: 0.55, paint(rd, e) {
        for (const c of cuts) { const t = e.t - c.t0; if (t < 0) continue; const g = Math.min(1, t / 0.05), a = t < 0.08 ? 1 : Math.max(0, 1 - (t - 0.08) / 0.3), cx = x + (c.ox || 0), cy = y + (c.oy || 0), ca = Math.cos(c.an), sa = Math.sin(c.an), x0 = cx - ca * c.L / 2, y0 = cy - sa * c.L / 2, x1 = x0 + ca * c.L * g, y1 = y0 + sa * c.L * g;
          seg(rd, S.streak, x0, y0, x1, y1, c.w * 1.6, INK, 0.35 * a, 0); seg(rd, S.streak, x0, y0, x1, y1, c.w * 1.5, deep, 0.7 * a, 1); seg(rd, S.streak, x0, y0, x1, y1, c.w * 0.6, body, a, 1); if (t < 0.1) seg(rd, S.streak, x0, y0, x1, y1, c.w * 0.22, WHITE, 1, 1); }
      } });
      for (let i = 0; i < 2; i++) after(i * 0.07, () => sparks(x, y, 6 * W.n, { col: phys ? [1, 0.88, 0.62] : pl.core, cool: phys ? [0.6, 0.3, 0.1] : pl.deep, speed: r * 4, life: 0.3, floor: C.gp ? gy : null, dir: i ? 0.5 : -0.5, arc: 0.7 }));
      if (el === 'blood') for (let i = N(10 * W.n); i > 0; i--) { const a = rnd(TAU), v = r * rnd(1.5, 4); G.parts.add({ shape: 'drop', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, g: 900, life: rnd(0.4, 0.7), size: rnd(6, 11), asp: 1.7, orient: true, col: pl.body, add: 0.15, floor: C.gp ? gy : null, bounce: 0 }); }
      if (C.gp) mark(el === 'blood' ? 'splat' : 'crack', x, gy, r * 1.5, { el, dur: 3 }); flashLight(x, y, r * 2, body, 0.6, 0.2); } },
  // ---- corpses
  gore: {      // a body going off: blood and bone flung out round a small hot heart
    boom(C) { const { x, y, gy, r, W } = C; boom(C, 'blood');
      debris(x, y, 7 * W.n, { shape: 'bone', col: BONE, speed: r * 3.6, size: 17, floor: C.gp ? gy : null, arc: TAU, life: 1 });
      pop(x, y, r * 0.5, PAL.fire.core, 0.4); tongues(x, y + 6, 4 * W.n, { r: r * 0.3, h: 44 }); after(0.12, () => smoke(x, y - 10, 3 * W.n, { r: r * 0.4, size: r * 0.6, life: 1.3, a: 0.4 })); } },
  plague: {      // a body bursting into a rolling cloud of rot, flies off it
    boom(C) { const { x, y, r, W, pl } = C; boom(C, 'poison');
      puffs(x, y, 6 * W.n, { r: r * 0.5, size: r * 0.75, grow: 1.8, speed: r * 0.7, life: 1.7, ramp: [mul(pl.body, 0.5), mul(pl.deep, 0.8), mul(pl.deep, 0.4)], a: 0.5, add: 0.2, g: -10, fin: 0.25, drag: 2.4 });
      for (let i = N(9 * W.n); i > 0; i--) G.parts.add({ shape: 'dot', x: x + rnd(-r, r) * 0.5, y: y + rnd(-r, r) * 0.4, vx: rnd(-90, 90), vy: rnd(-90, 30), life: rnd(0.9, 1.6), size: 3.5, col: [0.05, 0.07, 0.03], add: 0, curl: 160, drag: 0.5, a: 0.9 }); } },
};
const AKEY = (k, el) => (k === 'eruption' ? { phys: 'quake', arcane: 'crystal', shadow: 'shspike', acid: 'geyser', blood: 'geyser' }[el] : k === 'explosion' ? (el === 'arcane' ? 'arcboom' : null)
  : { spear: 'spears', starfall: 'starfall', sun: 'sun', moon: 'moon', bigbang: 'bigbang', wind: 'spout', bomb: 'bomb', dagger3: 'fangs', slash: 'crosscut', gore: 'gore', plague: 'plague' }[k]) || null;
const QUIET = { draw() {} };
export function areaTele(o, e, T) {
  const k = AKEY(T.fx, o.el); if (!k) return null; if (o.aftershock) return QUIET;
  const C = ctxOf(o, T), A = AREA[k], t = A.tele ? A.tele(C) : null;
  return { tick: t && t.tick, draw(rd, e2, u) { if (C.fit && !A.nomark) heroMark(rd, C.fit[0], C.gy, C.fit[1], C.pl, u, e2.t); if (t) t.draw(rd, e2, u); } };
}
export function areaBlast(o, e, T) {
  const k = AKEY(T.fx, o.el); if (!k) return null;
  const C = ctxOf(o, T), A = AREA[k], W = T.W;
  if (o.aftershock) { if (A.after) A.after(C); else explode(o.x, o.y, o.r, o.el, small(W), { ry: C.ry, quiet: true }); return true; }
  A.boom(C);
  if (A.raw && !o.quiet) { if (W.big) shake(4 + W.tier * 2); if (W.ult) { shockwave(o.x, o.y, C.pl.core, 0.8); if (T.mine) hitStop(0.04); } }
  return true;
}

// ------------------------------------------------------------------ fissures
// One trail per cast joins its steps (a crack, a pressure line, a smear of goo, a line of light); each step adds its piece.
function fisTrail(o, T, gy, paint) {
  const a = T.owner || {}, st = a._gFis;
  if (st && st.sk === T.sk && G.time - st.last < 0.4 && o.step > st.step) { st.last = G.time; st.step = o.step; st.x1 = o.x; st.pts.push(o.x, gy + 2 + rnd(-3, 3)); st.idle = 0; return st; }
  const f = (T.owner && T.owner.face) || 1, n = a._gFis = { sk: T.sk, last: G.time, step: o.step, f, x0: o.x - f * 46, x1: o.x, gy, pts: [o.x - f * 46, gy + 2, o.x, gy + 2], idle: 0 };
  fx({ life: 30, layer: 'mid', tick(e, dt) { n.idle += dt; return n.idle < 1.7; }, paint(rd) { paint(rd, n, clamp((1.7 - n.idle) / 0.8, 0, 1)); } });
  return n;
}
const FIS = {
  earth(o, T, C) {      // a crack racing along the floor, rock spikes thrusting up out of it one after another, taller as it goes
    const { gy, W } = C, i = o.step || 1;
    fisTrail(o, T, gy, (rd, st, fade) => { path(rd, st.pts, 13, 7, [0.03, 0.025, 0.025], 0.9 * fade, 0, S.line, 1, 3); const n = st.pts.length / 2; for (let k = 1; k < n; k++) { const px = st.pts[k * 2], py = st.pts[k * 2 + 1], d = k % 2 ? 1 : -1; seg(rd, S.taper, px, py, px + st.f * 22, py + d * 5, 6, [0.03, 0.025, 0.025], 0.85 * fade, 0); seg(rd, S.line, px - st.f * 20, py - 4, px + 4, py - 4, 2, [0.62, 0.56, 0.5], 0.22 * fade, 0); } });
    spikesUp(o.x, gy, 20, { n: 2, h: (80 + i * 9) * W.k, w: 30, lean: 0.3, col: ROCK, life: 0.85, layer: 'mid', spread: 0.02, prof: () => 1 });
    debris(o.x, gy - 4, 2 * W.n, { floor: gy, speed: 320, col: ROCK, size: 8 + W.tier * 2 }); if (i % 2) dust(o.x, gy, 2, 0, { size: 24, speed: 130 });
    if (i % 3 === 0) sparks(o.x, gy - 6, 2, { col: [1, 0.86, 0.6], cool: [0.6, 0.3, 0.1], speed: 240, life: 0.25, floor: gy });
  },
  sonic(o, T, C) {      // arcs of pressure marching down the line, each taller than the last, the floor humming under them
    const { gy, W, pl, el } = C, i = o.step || 1, phys = el === 'phys', lit = phys ? [0.97, 0.95, 0.9] : pl.core, deep = phys ? [0.32, 0.3, 0.28] : pl.deep, st = fisTrail(o, T, gy, (rd, s, fade) => { spr(rd, S.streak, (s.x0 + s.x1) / 2, gy - 2, Math.abs(s.x1 - s.x0) * 1.1, 6, 0, phys ? [0.7, 0.68, 0.64] : pl.body, 0.5 * fade, 1); }), f = st.f, H = (90 + i * 10) * W.k;
    fx({ life: 0.3, paint(rd, e, u) { const cx = o.x + f * 260 * e.t, a = 1 - u, dp = H * 0.22; for (let j = 0; j < 2; j++) { const xx = cx - f * j * 16, hh = H * (1 - j * 0.2); spr(rd, S.dome, xx - f * dp * 0.5 - f * 4, gy - hh * 0.5, hh, dp, f * Math.PI / 2, INK, 0.3 * a, 0); spr(rd, S.dome, xx - f * dp * 0.5, gy - hh * 0.5, hh, dp, f * Math.PI / 2, deep, 0.5 * a, 1); spr(rd, S.dome, xx - f * dp * 0.5, gy - hh * 0.5, hh * 0.98, dp, f * Math.PI / 2, j ? (phys ? [0.66, 0.64, 0.6] : pl.body) : lit, a * (1 - j * 0.4), 1); } } });
    if (i % 2) dust(o.x, gy, 1, f, { size: 20, speed: 160, a: 0.3 }); if (!phys && i % 2 === 0) sparks(o.x, gy - 10, 2, { col: pl.core, cool: pl.deep, speed: 260, life: 0.3, floor: gy });
    if (!phys) flashLight(o.x, gy - 40, 160, pl.body, 0.4, 0.16);
  },
  slime(o, T, C) {      // a wave of ooze: columns of goo slopping up along a smear that stays
    const { gy, W, pl, el } = C, i = o.step || 1, H = (64 + i * 7) * W.k;
    fisTrail(o, T, gy, (rd, s, fade) => { const L = Math.abs(s.x1 - s.x0) + 50, cx = (s.x0 + s.x1) / 2; spr(rd, S.splat, cx, gy + 2, L, 20, 0, mul(pl.deep, 0.45), 0.92 * fade, 0); spr(rd, S.splat, cx, gy + 1, L * 0.9, 12, 0, pl.deep, 0.55 * fade, 0.5); spr(rd, S.streak, cx, gy - 1, L * 0.6, 4, 0, pl.core, 0.4 * fade, 1); });
    fx({ life: 0.5, paint(rd, e, u) { const h = H * (u < 0.25 ? easeOut(u / 0.25) : 1 - Math.pow((u - 0.25) / 0.75, 2)), w = H * 0.5 * (1 + 0.3 * u); if (h < 4) return; spr(rd, S.drop, o.x, gy + 3 - h * 0.5, w, h, 0, mul(pl.deep, 0.9), 0.95, 0); spr(rd, S.drop, o.x - w * 0.06, gy + 3 - h * 0.5, w * 0.72, h * 0.86, 0, pl.body, 0.6, 0.5); spr(rd, S.streak, o.x - w * 0.2, gy - h * 0.4, h * 0.45, 4, Math.PI / 2, pl.hot, 0.6 * (1 - u), 1); } });
    for (let k = N(2 * W.n); k > 0; k--) G.parts.add({ shape: 'drop', x: o.x, y: gy - H * 0.6, vx: rnd(-110, 110), vy: -rnd(120, 300), g: 1000, life: rnd(0.4, 0.7), size: rnd(6, 10), asp: 1.7, orient: true, col: k % 2 ? pl.body : pl.core, add: 0.4, floor: gy, bounce: 0 });
    if (i % 3 === 0) G.parts.add({ shape: 'bubble', x: o.x + rnd(-20, 20), y: gy - 4, vy: -rnd(10, 40), life: 0.7, size: 4, size2: rnd(12, 20), col: pl.core, a: 0.85 });
    if (i % 2 === 0) flashLight(o.x, gy - 30, 150, pl.body, 0.35, 0.2);
  },
  wave(o, T, C) {      // a wave of light rolling down the line: a gold crest with a white lip, motes lifting off the floor behind it
    const { gy, W, pl } = C, i = o.step || 1, st = fisTrail(o, T, gy, (rd, s, fade) => { const L = Math.abs(s.x1 - s.x0) * 1.1, cx = (s.x0 + s.x1) / 2; spr(rd, S.streak, cx, gy - 2, L, 12, 0, pl.deep, 0.7 * fade, 1); spr(rd, S.streak, cx, gy - 2, L, 4, 0, pl.core, 0.8 * fade, 1); light(s.x1, gy - 30, 200, pl.body, 0.4 * fade); }), f = st.f, H = (90 + i * 11) * W.k;
    fx({ life: 0.36, paint(rd, e, u) { const cx = o.x + f * 200 * e.t, a = u < 0.3 ? 1 : 1 - (u - 0.3) / 0.7, w = H * 0.8, sx = cx - f * w * 0.336; under(rd, cx - f * w * 0.3, gy - H * 0.4, w * 0.5, H * 0.5, 0.25 * a, pl.dark); sprM(rd, S.sweep, sx, gy - H * 0.46, f * w, 0, 0, H, pl.deep, 0.75 * a, 1); sprM(rd, S.sweep, sx + f * 3, gy - H * 0.46, f * w * 0.9, 0, 0, H * 0.92, pl.core, 0.5 * a, 1); spr(rd, S.streak, cx - f * 2, gy - H * 0.52, H * 0.7, 3.5, Math.PI / 2 - f * 0.28, pl.hot, 0.9 * a, 1); } });
    motes(o.x, gy - 10, 2 * W.n, { r: 22, col: pl.core, rise: 110, life: 0.8, size: 10 });
    if (i % 3 === 0) sparks(o.x, gy - 20, 2, { col: pl.core, cool: pl.deep, speed: 240, g: 300, life: 0.35 });
  },
};
export function fisBlast(o, e, T) { const F = FIS[T.fx]; if (!F) return null; F(o, T, ctxOf(o, T)); return true; }

// ------------------------------------------------------------------ strikes from above
const STRIKE = {
  blade: {      // Sky Cutter: the falling blade (skillrun's) gets a smear of steel behind it, shears through and stands in the floor
    tele(C) { const i = Math.round(((C.o.delay || 0.12) - 0.12) / 0.1), dx = (i % 2 ? 1 : -1) * 150, L = Math.hypot(dx, 420), ux = -dx / L, uy = 420 / L; C.th = Math.atan2(uy, ux);
      return { draw(rd, e) { const k = 1 - (-e.t) / 0.16; if (k < 0) return; const q = k * k, px = C.x + dx * (1 - q), py = C.y - 420 * (1 - q), tl = 240 * k; seg(rd, S.taper, px, py, px - ux * tl, py - uy * tl, 34 * C.W.k, STEEL_BODY, 0.4, 1); seg(rd, S.taper, px, py, px - ux * tl * 0.7, py - uy * tl * 0.7, 9, STEEL, 0.8, 1); flare(rd, px + ux * 60, py + uy * 60, 20, WHITE, 0.9, e.t * 9, 0.6); } }; },
    boom(C) { const { x, y, gy, r, W, o } = C, th = C.th ?? Math.PI / 2, ca = Math.cos(th), sa = Math.sin(th);
      fx({ life: 0.24, paint(rd, e, u) { const a = (1 - u) * (1 - u), L = 300 * W.k; seg(rd, S.streak, x - ca * L * 0.6, y - sa * L * 0.6, x + ca * L * 0.4, y + sa * L * 0.4, 30, [0.4, 0.36, 0.3], 0.7 * a, 1); seg(rd, S.streak, x - ca * L * 0.6, y - sa * L * 0.6, x + ca * L * 0.4, y + sa * L * 0.4, 12, STEEL, a, 1); if (u < 0.35) seg(rd, S.streak, x - ca * L * 0.5, y - sa * L * 0.5, x + ca * L * 0.35, y + sa * L * 0.35, 4, WHITE, 1, 1); } });
      sparks(x, y, 7 * W.n, { col: [1, 0.88, 0.62], cool: [0.6, 0.3, 0.1], speed: r * 4.4, life: 0.3, floor: C.gp ? gy : null, dir: th + Math.PI, arc: 2 });
      if (C.gp) { stick(S.blade, x + ca * (gy - y) * 0.3, gy + 10, 30 * W.k, 170 * W.k, th, [0.95, 0.93, 0.9], { up: true, life: 0.8, bury: 12 }); dust(x, gy, 3 * W.n, 0, { speed: 170, size: 22 }); debris(x, gy - 4, 2 * W.n, { floor: gy, speed: 300, size: 7 }); if (o.big) mark('crack', x, gy, r * 1.6, { dur: 3 }); }
      flashLight(x, y, r * 1.8, STEEL, 0.5, 0.14); } },
  spirit: {      // a shade swooping down out of the dark onto its mark, a cross of teal light where it passes through
    tele(C) { const s = (Math.round((C.o.delay || 0.12) / 0.1) % 2 ? 1 : -1) * C.f; C.s = s;
      return { draw(rd, e, u) { const sh = PAL.shadow, at = (v) => { const w = 1 - v; return [C.x - s * 250 * w * w - s * 40 * w, C.y - 300 * w * (0.4 + 0.6 * w)]; }, [hx, hy] = at(u), [bx, by] = at(Math.max(0, u - 0.08)), th = Math.atan2(hy - by, hx - bx), k = C.W.k, w = 62 * k, h = 96 * k;
        let px = hx, py = hy; for (let j = 1; j <= 5; j++) { const [qx, qy] = at(Math.max(0, u - j * 0.09)); seg(rd, S.soft, px, py, qx, qy, 30 * k * (1 - j / 6), INK2, 0.75 * (1 - j / 6), 0, 2); seg(rd, S.line, px, py, qx, qy, 3 * (1 - j / 7), sh.rim, 0.5 * (1 - j / 6), 1); px = qx; py = qy; }
        const cx = hx - Math.cos(th) * h * 0.3, cy = hy - Math.sin(th) * h * 0.3; spr(rd, S.gr_ghost, cx, cy, w + 9, h + 9, th + Math.PI / 2, sh.rim, 0.55, 1); spr(rd, S.gr_ghost, cx, cy, w, h, th + Math.PI / 2, [0.2, 0.14, 0.3], 1, 0); } }; },
    boom(C) { const { x, y, gy, r, W } = C, sh = PAL.shadow, s = C.s || 1;
      fx({ life: 0.3, paint(rd, e, u) { const a = (1 - u) * (1 - u), L = r * 2.4 * (0.6 + 0.4 * easeOut(u)); for (const d of [0.55 * s, Math.PI - 0.9 * s]) { spr(rd, S.streak, x, y, L, 20, d, INK, 0.7 * a, 0); spr(rd, S.streak, x, y, L, 9, d, sh.deep, a, 1); spr(rd, S.streak, x, y, L * 0.95, 3.5, d, sh.rim, a, 1); } if (u < 0.3) glow(rd, x, y, 12, sh.hot, 1 - u * 3.3); } });
      puffs(x, y, 4 * W.n, { r: r * 0.2, size: r * 0.5, grow: 1.7, speed: r * 1.6, life: 0.5, ramp: INKS, add: 0, a: 0.8, g: -20, drag: 3 });
      for (let i = N(3 * W.n); i > 0; i--) G.parts.add({ shape: 'wisp', x: x + rnd(-r, r) * 0.4, y: y + rnd(-20, 20), vy: -rnd(50, 120), life: rnd(0.5, 0.9), size: rnd(18, 30), col: sh.body, add: 0.5, a: 0.7, fin: 0.2, curl: 40 });
      if (C.gp && C.o.big) mark('burn', x, gy, r * 1.3, { el: 'shadow', dur: 2.5 }); flashLight(x, y, r * 1.8, sh.body, 0.5, 0.2); } },
};
export function strikeTele(o, e, T) { const K = STRIKE[T.fx]; if (!K) return null; const C = e._gC = ctxOf(o, T); return K.tele(C); }
export function strikeBlast(o, e, T) { const K = STRIKE[T.fx]; if (!K) return null; K.boom(e._gC || ctxOf(o, T)); if (T.W.big && o.big) shake(3 + T.W.tier * 1.5); return true; }
