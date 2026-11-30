// Spell effects: beams, frost, blood and poison. See spellfx.js for the registry and the slots.
// Side-view ports of Velscour's spellfx_beam.js: Layered Laser, Freezing Breath, Orbital Strike, Rail Shot, Prismatic
// Refractor, Life Siphon, Judgment Ray; the frost / blood / poison looks live in beam_frost.js.
import { G, rnd, clamp, S, TAU, pal, PAL, spr, sprM, seg, glow, hot, under, flare, path, mul, ramp, WHITE, INK, HOSTILE,
  fx, after, Ribbon, sparks, embers, tongues, smoke, debris, shards, motes, dust, groundAt, mark, light, flashLight, hitStop, shake,
  N, lerp, easeOut3, noise1 } from './kit.js';
import { laser, shockRing, pop } from './elem.js';
import { blizzardTele, blizzardBlast, frostZone, frostNova, iceWall, iceStep, shatterDeath, statusHook, bloodNova, bloodSpikes, poolZone, contagion, miasma } from './beam_frost.js';

const PI = Math.PI;
const GEMS = [[1, 0.25, 0.25], [1, 0.6, 0.2], [1, 0.95, 0.3], [0.4, 1, 0.4], [0.3, 0.8, 1], [0.4, 0.45, 1], [0.8, 0.4, 1]], GEM_LOOP = [...GEMS, GEMS[0]];
/** Two strands wound round a beam: the near half of each turn bright, the far half dim. wob: phase and reach wander on noise. */
function helix(rd, g, amp, col, a, t, o = {}) {
  const n = Math.max(6, Math.round(g.len / 24)), nx = -(g.y1 - g.y0) / (g.len || 1), ny = (g.x1 - g.x0) / (g.len || 1), turn = o.turn || 0.05, sp = o.sp ?? 14, sd = o.seed || 0;
  for (let s = 0; s < 2; s++) { let px = g.x0, py = g.y0;
    for (let i = 1; i <= n; i++) { const u = i / n, wb = o.wob ? noise1(u * 4 + t * 2, sd + s) : 0.5, ph = u * g.len * turn - t * sp + s * PI + (o.wob ? (wb - 0.5) * 2.4 : 0), env = Math.min(1, u * 6) * (o.wob ? 0.6 + 0.8 * wb : 1), off = Math.sin(ph) * amp * env, x = lerp(g.x0, g.x1, u) + nx * off, y = lerp(g.y0, g.y1, u) + ny * off, near = Math.cos(ph) > 0;
      seg(rd, S.line, px, py, x, y, near ? 3.2 : 2, col, a * (near ? 1 : 0.3), 1, 1); px = x; py = y; } }
}

// ------------------------------------------------------------------ the layered laser
/** elem's laser() plus: a flare and standing rings at the tip, a churning impact as the brightest point, sparks sprayed
 *  back from it, motes peeling off the sides; thickness and layers by weight. v: { pl, k, rainbow, dark, pulse, helix } */
function laserLook(o, e, T, v = {}) {
  const W = T.W, base = v.pl || pal(o.el), k = (0.6 + 0.17 * W.tier) * (v.k || 1), gg = { x0: 0, y0: 0, x1: 0, y1: 0, len: 0 }, fire = o.el === 'fire', hue = { hot: WHITE, core: WHITE, body: WHITE, deep: WHITE, dark: base.dark };
  let acc = 0;
  const palAt = (t) => { if (!v.rainbow) return base; const c = ramp(GEM_LOOP, (t * 0.9) % 1); hue.body = c; hue.core = [0.5 + c[0] * 0.5, 0.5 + c[1] * 0.5, 0.5 + c[2] * 0.5]; hue.deep = mul(c, 0.6); return hue; };
  return {
    tick(e2, dt, g) {
      acc += dt * (24 + 10 * W.tier); const back = Math.atan2(-g.dy, -g.dx), nx = -g.dy, ny = g.dx, pl = v.rainbow ? null : base;
      while (acc > 1) { acc--; const c = pl ? pl.core : GEMS[(Math.random() * 7) | 0];
        if (v.dark) { G.parts.add({ shape: 'wisp', x: g.x1 + rnd(-30, 30), y: g.y1 + rnd(-30, 30), vx: -g.dx * rnd(200, 420), vy: -g.dy * 300 + rnd(-40, 40), life: rnd(0.3, 0.5), size: rnd(16, 26), col: PAL.shadow.body, add: 0.5, a: 0.7, fin: 0.2 }); continue; }
        sparks(g.x1, g.y1, 1, { col: c, cool: pl ? pl.deep : mul(c, 0.5), speed: 400, life: 0.36, dir: back, arc: 2.8 });
        const u = Math.random(), s = Math.random() < 0.5 ? -1 : 1, px = g.x0 + g.dx * g.len * u, py = g.y0 + g.dy * g.len * u;      // a mote peels off the side
        G.parts.add({ shape: 'mote', x: px, y: py, vx: g.dx * 120 + nx * s * rnd(40, 120), vy: g.dy * 120 + ny * s * rnd(40, 120), life: rnd(0.3, 0.55), size: rnd(5, 10), size2: 1, col: c, drag: 2 });
        if (fire && Math.random() < 0.6) { tongues(px, py - 2, 1, { r: 4, h: 30 * W.k, rise: 130, life: 0.34 }); if (Math.random() < 0.3) embers(px, py, 1, { r: 8, rise: 150 }); }
        if (fire && Math.random() < 0.12) smoke(g.x1, g.y1 - 20, 1, { size: 40, life: 1.1, a: 0.35, rise: 90 });
      }
    },
    draw(rd, e2, g, fade) {
      const t = e2.t, w = g.th * k, pl = palAt(t), gr = Math.min(1, t / 0.07), ang = Math.atan2(g.dy, g.dx), nx = -g.dy, ny = g.dx;
      gg.x0 = g.x0; gg.y0 = g.y0; gg.x1 = g.x0 + g.dx * g.len * gr; gg.y1 = g.y0 + g.dy * g.len * gr; gg.len = g.len * gr;
      const ix = gg.x1, iy = gg.y1, pu = 1 + 0.18 * Math.sin(t * 31);
      if (v.dark) {      // graviton: a line of nothing with a white rim, matter dragged in along it
        const sh = PAL.shadow;
        seg(rd, S.soft, g.x0, g.y0, ix, iy, w * 5.4, sh.deep, 0.4 * fade, 1); seg(rd, S.soft, g.x0, g.y0, ix, iy, w * 2.7, INK, 0.96 * fade, 0);
        for (const s of [-1, 1]) spr(rd, S.taper, (g.x0 + ix) / 2 + nx * s * w * 0.95, (g.y0 + iy) / 2 + ny * s * w * 0.95, -gg.len, w * 0.4, ang, WHITE, 0.85 * fade, 1);
        const n = Math.max(3, Math.round(g.len / 110)); for (let i = 0; i < n; i++) { const u = 1 - ((t * 1.9 + i / n) % 1); spr(rd, S.streak, g.x0 + g.dx * gg.len * u, g.y0 + g.dy * gg.len * u, 64, w * 0.8, ang, sh.body, 0.6 * fade * Math.sin(u * PI), 1); }
        glow(rd, ix, iy, w * 2.6, INK, 0.96 * fade, 0); spr(rd, S.arc, ix, iy, w * 5, w * 5, t * 9, WHITE, 0.9 * fade, 1); spr(rd, S.arc, ix, iy, w * 6.6, w * 6.6, -t * 6, sh.body, 0.7 * fade, 1);
        glow(rd, g.x0, g.y0, w * 1.2, INK, 0.9 * fade, 0); spr(rd, S.arc, g.x0, g.y0, w * 2.6, w * 2.6, -t * 8, WHITE, 0.8 * fade, 1);
        for (let i = 1; i <= 3; i++) light(lerp(g.x0, ix, i / 3.3), lerp(g.y0, iy, i / 3.3), 150, sh.body, 0.35 * fade);
        return;
      }
      laser(rd, gg, w, pl, fade, t);
      if (v.rainbow) for (let i = 0; i < 7; i++) { const off = (i - 3) * w * 0.36 * (1 + 0.15 * Math.sin(t * 9 + i)); seg(rd, S.soft, g.x0 + nx * off * 0.25, g.y0 + ny * off * 0.25, ix + nx * off, iy + ny * off, w * 0.5, GEMS[i], 0.5 * fade, 1); }      // the spectrum, fanning a little
      if (v.pulse) for (let i = 0; i < 3; i++) { const u = (t * 2.2 + i / 3) % 1, s = Math.sin(u * PI); glow(rd, g.x0 + g.dx * gg.len * u, g.y0 + g.dy * gg.len * u, w * (1.6 + s), pl.core, 0.7 * fade * s); spr(rd, S.ringT, g.x0 + g.dx * gg.len * u, g.y0 + g.dy * gg.len * u, w * 1.1, w * 4.4, ang, pl.core, 0.6 * fade * s, 1); }      // pulses racing down it
      if (W.big || v.helix) helix(rd, gg, w * 1.3, pl.core, 0.7 * fade, t);
      // the tip: a flare, rings standing across the barrel
      flare(rd, g.x0, g.y0, w * 2.3, pl.core, fade, -t * 2, 0.8);
      for (let i = 0; i < (W.big ? 3 : 2); i++) { const u = (t * 1.8 + i / 3) % 1, d = 14 + u * 64; spr(rd, S.ringT, g.x0 + g.dx * d, g.y0 + g.dy * d, w * (0.5 + u), w * (2.2 + 2.4 * u), ang, pl.core, 0.7 * fade * (1 - u), 1); }
      // the impact: churning, the brightest point
      under(rd, ix, iy, w * 2.4, w * 2.4, 0.3 * fade, pl.dark);
      for (let i = 0; i < 3; i++) spr(rd, S['puff' + i], ix + Math.cos(t * 7 + i * 2.1) * w * 0.5, iy + Math.sin(t * 9 + i * 2.1) * w * 0.5, w * 3.4 * pu, w * 3.4 * pu, t * (i % 2 ? 5 : -4) + i, pl.deep, 0.5 * fade, 1);
      spr(rd, S.arc, ix, iy, w * 3.8, w * 3.8, t * 11, pl.body, 0.8 * fade, 1); spr(rd, S.arc, ix, iy, w * 2.5, w * 2.5, -t * 15, pl.core, 0.8 * fade, 1);
      light(g.x0, g.y0, 150, pl.body, 0.6 * fade); for (let i = 1; i <= 3; i++) light(lerp(g.x0, ix, i / 3), lerp(g.y0, iy, i / 3), 180 + w * 3, pl.body, 0.5 * fade);
    },
    touch(e2, t) { const c = v.rainbow ? GEMS[(Math.random() * 7) | 0] : base.core; sparks(t.x, t.cy, 2, { col: c, cool: mul(c, 0.5), speed: 260, life: 0.3 }); if (fire) tongues(t.x, t.cy + 10, 1, { r: 10, h: 34 }); },
  };
}

// ------------------------------------------------------------------ judgment ray (holy beams)
/** A wide soft god-ray widening from the weapon, its strands shimmering on noise, bands of light running down it, motes and
 *  feathers adrift in it, a radiant cruciform burst where it lands. */
function sunLook(o, e, T) {
  const pl = PAL.holy, W = T.W, k = 0.9 + 0.2 * W.tier, sd = rnd(50), n = 5 + W.tier; let acc = 0;
  return {
    tick(e2, dt, g) {
      acc += dt * (14 + 6 * W.tier); const nx = -g.dy, ny = g.dx;
      while (acc > 1) { acc--; const u = rnd(0.1, 1), off = rnd(-1, 1) * g.th * k * (0.3 + 0.9 * u), x = g.x0 + g.dx * g.len * u + nx * off, y = g.y0 + g.dy * g.len * u + ny * off;
        if (Math.random() < 0.22) G.parts.add({ shape: 'feather', x, y, vx: g.dx * 40 + rnd(-20, 20), vy: rnd(10, 50), life: rnd(0.9, 1.5), size: rnd(8, 12), asp: 2.6, rot: rnd(TAU), spin: rnd(-2, 2), col: [1, 0.97, 0.86], a: 0.9, add: 0.2, curl: 50, fin: 0.15 });
        else motes(x, y, 1, { r: 2, col: pl.core, rise: 24, life: 1, size: 7, a: 0.85 }); }
      if (G.frame % 3 === 0) sparks(g.x1, g.y1, 1, { col: pl.core, cool: pl.deep, speed: 260, life: 0.4, g: 300 });
    },
    draw(rd, e2, g, fade) {
      const t = e2.t, gr = Math.min(1, t / 0.09), L = g.len * gr, x1 = g.x0 + g.dx * L, y1 = g.y0 + g.dy * L, w = g.th * k, nx = -g.dy, ny = g.dx, ang = Math.atan2(g.dy, g.dx);
      seg(rd, S.soft, g.x0, g.y0, x1, y1, w * 1.7, pl.dark, 0.24 * fade, 0);
      for (let i = 0; i < n; i++) { const s = i / (n - 1) * 2 - 1, sh = 0.5 + 0.5 * noise1(t * 2.2 + i * 3.1, sd), off = s * w * 1.15; seg(rd, S.soft, g.x0 + nx * off * 0.12, g.y0 + ny * off * 0.12, x1 + nx * off, y1 + ny * off, w * (0.9 - 0.3 * Math.abs(s)), pl.deep, 0.22 * fade * sh, 1); }
      seg(rd, S.soft, g.x0, g.y0, x1, y1, w * 0.8, pl.body, 0.45 * fade, 1);
      for (let i = 0; i < 5; i++) { const u = (t * 1.5 + i / 5) % 1, off = (((i * 37) % 11) / 10 - 0.5) * w * 1.3 * u; spr(rd, S.streak, g.x0 + g.dx * L * u + nx * off, g.y0 + g.dy * L * u + ny * off, 120 + 60 * W.tier, w * 0.45, ang, pl.core, 0.5 * fade * Math.sin(u * PI), 1); }      // bands of light running down it
      seg(rd, S.line, g.x0, g.y0, x1, y1, Math.max(2.5, w * 0.12), pl.hot, 0.9 * fade, 1);
      flare(rd, g.x0, g.y0, w * 1.6, pl.core, fade, 0, 0.5); glow(rd, g.x0, g.y0, w * 0.5, pl.body, 0.7 * fade);
      const R = w * 2.5 * (1 + 0.12 * Math.sin(t * 20));      // the radiant burst
      under(rd, x1, y1, R * 0.6, R * 0.6, 0.25 * fade, pl.dark);
      spr(rd, S.streak, x1, y1, R * 2.4, R * 0.17, 0, pl.deep, fade, 1); spr(rd, S.streak, x1, y1, R * 2.2, R * 0.06, 0, pl.core, fade, 1);
      spr(rd, S.streak, x1, y1, R * 1.7, R * 0.14, PI / 2, pl.deep, fade, 1); spr(rd, S.streak, x1, y1, R * 1.5, R * 0.05, PI / 2, pl.core, fade, 1);
      for (const d of [0.785, -0.785]) spr(rd, S.streak, x1, y1, R * 1.15, R * 0.045, d + t * 0.6, pl.body, 0.8 * fade, 1);
      glow(rd, x1, y1, R * 0.5, pl.body, 0.6 * fade); glow(rd, x1, y1, R * 0.13, pl.hot, fade);
      light(g.x0, g.y0, 150, pl.body, 0.5 * fade); for (let i = 1; i <= 3; i++) light(lerp(g.x0, x1, i / 3), lerp(g.y0, y1, i / 3), 200 + w * 2, pl.body, 0.5 * fade);
    },
    touch(e2, t) { motes(t.x, t.cy, 2, { r: 14, col: pl.core, rise: 90, life: 0.6 }); },
  };
}

// ------------------------------------------------------------------ freezing breath
/** A cone of cold air (pale body, deep cyan heart, billowing edge), wind lines racing out, mist settling low, rime crystals
 *  forming in the air, frost spreading on the floor; white only at the mouth. */
function frostBreath(o, e, T) {
  const pl = PAL.cold, body = [pl.core, pl.body, pl.deep, mul(pl.deep, 0.5)]; let acc = 0, mk = 0;
  return {
    tick(e2, dt, g) {
      acc += dt * 72; mk -= dt; const ang = Math.atan2(g.dy, g.dx), sp0 = Math.atan2(g.th * 1.15, g.len);
      while (acc > 1) { acc--; const r = Math.random(), da = rnd(-sp0, sp0), c = Math.cos(ang + da), s = Math.sin(ang + da), u = rnd(0.3, 1), ux = g.x0 + g.dx * g.len * u, uy = g.y0 + g.dy * g.len * u + rnd(-0.6, 0.6) * g.th * u;
        if (r < 0.45) { const v = rnd(560, 800); G.parts.add({ shape: 'puff' + ((Math.random() * 4) | 0), x: g.x0, y: g.y0, vx: c * v, vy: s * v, drag: 0.5, life: g.len / v * rnd(0.85, 1.05), size: rnd(14, 22), size2: (g.th * 1.5 + 30) * rnd(0.8, 1.2), rot: rnd(TAU), spin: rnd(-2, 2), ramp: body, a: 0.3, add: 1, fin: 0.06 }); }
        else if (r < 0.74) { const v = rnd(1000, 1500); G.parts.add({ shape: 'taper', x: g.x0 + c * 20, y: g.y0 + s * 20, vx: c * v, vy: s * v, life: g.len / v * rnd(0.6, 1), size: rnd(50, 110), asp: 0.05, orient: true, rot: ang + da, col: pl.hot, a: 0.55, fin: 0.1 }); }      // wind lines
        else if (r < 0.9) { const gp = groundAt(ux, uy, 300); G.parts.add({ shape: 'puff' + ((Math.random() * 4) | 0), x: ux, y: uy, vx: g.dx * rnd(60, 160), vy: rnd(30, 90), drag: 1.5, life: rnd(1, 1.7), size: rnd(30, 44), size2: rnd(70, 110), rot: rnd(TAU), spin: rnd(-0.5, 0.5), col: pl.smoke, a: 0.2, add: 0.3, fin: 0.25, floor: gp ? gp.y - 8 : null, bounce: 0, front: Math.random() < 0.5 }); }      // mist settling low
        else G.parts.add({ shape: 'rime', x: ux, y: uy, vx: g.dx * rnd(80, 200), vy: rnd(-20, 30), drag: 1.5, life: rnd(0.7, 1.2), size: 3, size2: rnd(12, 20), rot: rnd(TAU), spin: rnd(-3, 3), col: pl.hot, a: 0.95, flick: 0.4, fin: 0.2 });      // rime forming in the air
      }
      if (mk <= 0) { mk = 0.3; const x = g.x0 + g.dx * g.len * rnd(0.3, 1), gp = groundAt(x, g.y0, 260); if (gp) mark('frost', x, gp.y, rnd(90, 150), { dur: 3 }); }
    },
    draw(rd, e2, g, fade) {
      const t = e2.t, nx = -g.dy, ny = g.dx, n = 7, gr = Math.min(1, t / 0.12), x1 = g.x0 + g.dx * g.len * gr, y1 = g.y0 + g.dy * g.len * gr;
      for (let i = 0; i < n; i++) { const s = i / (n - 1) * 2 - 1, as = Math.abs(s), off = s * g.th * 1.15 * gr; seg(rd, S.soft, g.x0, g.y0, x1 + nx * off, y1 + ny * off, g.th * (0.9 - 0.35 * as), as < 0.4 ? pl.deep : pl.body, (as < 0.4 ? 0.22 : 0.1) * fade * (0.7 + 0.3 * noise1(t * 3 + i * 5)), 1); }
      for (const s of [-1, 1]) for (let j = 0; j < 5; j++) { const u = ((j + t * 1.4) % 5) / 5, hw = g.th * (0.25 + 0.95 * u), sz = 40 + 90 * u; spr(rd, S['puff' + (j & 3)], g.x0 + g.dx * g.len * u + nx * s * hw, g.y0 + g.dy * g.len * u + ny * s * hw, sz, sz, t * s * 1.2 + j, pl.core, 0.16 * fade * Math.sin(u * PI), 0.7); }      // the billowing edge
      hot(rd, g.x0, g.y0, 13, pl.body, fade, pl.hot);
      if (T.hostile) seg(rd, S.streak, g.x0, g.y0 + g.th, g.x1, g.y1 + g.th * 2, 6, HOSTILE, 0.5 * fade, 1);
      light(g.x0 + g.dx * g.len * 0.3, g.y0 + g.dy * g.len * 0.3, 200, pl.body, 0.55 * fade); light(g.x0 + g.dx * g.len * 0.75, g.y0 + g.dy * g.len * 0.75, 240, pl.body, 0.45 * fade);
    },
    touch(e2, t) { shards(t.x, t.cy, 1, { col: pl.core, speed: 160, size: 7, life: 0.4, floor: t.y }); if (Math.random() < 0.5) motes(t.x, t.cy, 1, { r: t.w * 0.4, shape: 'rime', col: pl.core, size: 12, rise: 8, life: 0.6 }); },
  };
}

// ------------------------------------------------------------------ orbital strike
/** The gun's beam is a thin targeting laser; a column of light falls from the top of the screen onto its end, follows the
 *  aim, scorches a trail, and kicks up debris, flame and smoke. */
function orbitalLook(o, e, T) {
  const pl = PAL.fire, W = T.W, D = 0.26, col = { x0: 0, y0: 0, x1: 0, y1: 0, len: 0 }; let acc = 0, lastX = null, landed = false;
  const foot = (g) => { const gp = groundAt(g.x1, g.y1, 420); return gp ? gp.y : g.y1 + 40; };
  return {
    tick(e2, dt, g) {
      if (e2.t < D) return; const gy = foot(g), x = g.x1;
      if (!landed) { landed = true; pop(x, gy - 20, 120, pl.core, 0.5); shockRing(x, gy - 6, 160, 36, pl.core, { delay: 0.03 }); shake(7); debris(x, gy - 6, 6, { col: [0.16, 0.12, 0.1], floor: gy, speed: 460, size: 10 }); dust(x, gy, 6, 0, { speed: 300 }); flashLight(x, gy - 40, 520, pl.body, 1, 0.4); if (T.mine) hitStop(0.03); }
      if (lastX == null || Math.abs(x - lastX) > 70) { lastX = x; mark('scorch', x, gy, 150, { el: 'fire', dur: 4 }); }
      acc += dt * 40;
      while (acc > 1) { acc--; const r = Math.random();
        if (r < 0.3) sparks(x + rnd(-20, 20), gy - 4, 1, { col: pl.core, cool: pl.deep, speed: 480, life: 0.5, floor: gy, arc: 2.2 });
        else if (r < 0.5) embers(x, gy - 10, 1, { r: 40, rise: 220 });
        else if (r < 0.6) debris(x, gy - 6, 1, { col: [0.16, 0.12, 0.1], floor: gy, speed: 420, size: 8 });
        else if (r < 0.72) smoke(x + rnd(-30, 30), gy - 30, 1, { size: 50, life: 1.3, a: 0.4, rise: 110 });
        else if (r < 0.9) tongues(x + rnd(-40, 40), gy - 2, 1, { h: 54, rise: 140, life: 0.4 });
        else motes(x + rnd(-14, 14), gy - rnd(60, 420), 1, { r: 2, col: pl.core, rise: 200, life: 0.5, size: 8 }); }
    },
    draw(rd, e2, g, fade) {
      const t = e2.t, gy = foot(g), x = g.x1, top = G.cam.y - 60, ang = Math.atan2(g.dy, g.dx);
      // the targeting laser: thin, dashed with energy
      seg(rd, S.soft, g.x0, g.y0, g.x1, g.y1, 9, INK, 0.3 * fade, 0); seg(rd, S.soft, g.x0, g.y0, g.x1, g.y1, 13, pl.deep, 0.5 * fade, 1); seg(rd, S.line, g.x0, g.y0, g.x1, g.y1, 2.6, pl.core, 0.9 * fade, 1);
      for (let i = 0; i < 4; i++) { const u = (t * 2.4 + i / 4) % 1; spr(rd, S.streak, g.x0 + g.dx * g.len * u, g.y0 + g.dy * g.len * u, 50, 6, ang, pl.core, 0.7 * fade * Math.sin(u * PI), 1); }
      glow(rd, g.x0, g.y0, 10, pl.body, 0.8 * fade); glow(rd, g.x1, g.y1, 9, pl.core, 0.9 * fade);
      if (t < D) { const u = t / D;      // the sky answers: a hairline brightening, ticks closing on the spot
        spr(rd, S.soft, x, (top + gy) / 2, gy - top, 6, PI / 2, pl.body, 0.5 * u * fade, 1); glow(rd, x, gy - 6, 20 + 30 * u, pl.core, 0.7 * u * fade);
        for (const s of [-1, 1]) spr(rd, S.taper, x + s * (150 - 110 * u), gy - 3, -s * 30, 8, 0, pl.core, 0.8 * fade, 1); return; }
      const k = Math.min(1, (t - D) / 0.08), w = (34 + 10 * W.tier) * (1.3 - 0.3 * k) * (1 + 0.06 * Math.sin(t * 38));
      col.x0 = x; col.y0 = top; col.x1 = x; col.y1 = gy - 4; col.len = gy - 4 - top;
      spr(rd, S.soft, x, (top + gy) / 2, gy - top, w * 5, PI / 2, pl.deep, 0.16 * fade, 1);      // a wide soft shaft round the column
      laser(rd, col, w * 0.5, pl, fade, t);
      for (let i = 0; i < 3; i++) { const u = (t * 1.4 + i / 3) % 1; spr(rd, S.ringT, x, gy - 30 - u * 280, w * (2.8 - u), w * 0.5 * (1 - u * 0.5), 0, pl.core, 0.6 * fade * (1 - u), 1); }      // rings climbing it
      spr(rd, S.glow, x, gy - 10, w * 5, w * 2.2, 0, pl.deep, 0.5 * fade, 1); spr(rd, S.streak, x, gy - 4, w * 9, w * 0.7, 0, pl.body, 0.8 * fade, 1); spr(rd, S.streak, x, gy - 4, w * 5, w * 0.26, 0, pl.hot, fade, 1);      // the bloom on the floor
      light(x, gy - 80, 440, pl.body, 0.9 * fade); light(x, gy - 330, 300, pl.body, 0.6 * fade);
    },
    touch(e2, t) { tongues(t.x, t.cy + 10, 1, { r: 10, h: 36 }); },
  };
}

// ------------------------------------------------------------------ rail shot
/** A white-hot line tapering from the muzzle, wound with a double helix that wanders on noise, a flash cone and rings
 *  standing across the barrel, a punch-through flare; it leaves an ionised trail that breaks into motes. */
function railLook(o, e, T) {
  const pl = PAL.light, W = T.W, SHOT = 0.2, sd = rnd(100); let broke = false, fired = false;
  return {
    tick(e2, dt, g) {
      if (!fired) { fired = true; flashLight(g.x0, g.y0, 300, pl.body, 1, 0.15); flashLight(g.x1, g.y1, 280, pl.body, 0.9, 0.2); sparks(g.x1, g.y1, 8, { col: pl.core, cool: pl.deep, speed: 600, life: 0.4, dir: Math.atan2(g.dy, g.dx), arc: 1.3 }); shake(4); }
      if (!broke && e2.t > 0.42) { broke = true; const n = N(g.len / 24); for (let i = 0; i < n; i++) { const u = (i + Math.random()) / n; G.parts.add({ shape: 'mote', x: lerp(g.x0, g.x1, u) + rnd(-6, 6), y: lerp(g.y0, g.y1, u) + rnd(-6, 6), vx: rnd(-25, 25), vy: rnd(-40, 10), life: rnd(0.35, 0.8), size: rnd(5, 9), size2: 1, col: i % 3 ? pl.body : pl.cyan, drag: 1 }); } }
    },
    draw(rd, e2, g, fade) {
      const t = e2.t, ang = Math.atan2(g.dy, g.dx), w = g.th * (0.5 + 0.12 * W.tier), k = clamp(1 - t / SHOT, 0, 1), tr = clamp(1 - (t - 0.05) / 0.6, 0, 1), mx = (g.x0 + g.x1) / 2, my = (g.y0 + g.y1) / 2;
      seg(rd, S.soft, g.x0, g.y0, g.x1, g.y1, w * 1.4, pl.deep, (0.12 + 0.3 * tr) * fade, 1);      // the ionised thread it leaves
      seg(rd, S.line, g.x0, g.y0, g.x1, g.y1, 2, pl.cyan, (0.25 * (0.6 + 0.4 * noise1(t * 9, sd)) + 0.5 * tr) * fade, 1);
      if (k > 0) {      // the shot
        seg(rd, S.soft, g.x0, g.y0, g.x1, g.y1, w * 2.4, INK, 0.4 * k, 0);
        spr(rd, S.taper, mx, my, g.len + 12, w * 3.4, ang, pl.deep, 0.6 * k, 1); spr(rd, S.taper, mx, my, g.len + 8, w * 1.8, ang, pl.body, k, 1); spr(rd, S.taper, mx, my, g.len, w * 0.8, ang, WHITE, k, 1);
        spr(rd, S.cone, g.x0 + g.dx * 52, g.y0 + g.dy * 52, 110, 70, ang, pl.core, 0.8 * k, 1);
        for (let i = 0; i < 3; i++) { const d = 26 + i * 34 + (1 - k) * 30; spr(rd, S.ringT, g.x0 + g.dx * d, g.y0 + g.dy * d, w * (0.5 + i * 0.2), w * (2.6 + i * 1.2) * (1.3 - k * 0.3), ang, pl.core, 0.8 * k, 1); }
        flare(rd, g.x1, g.y1, w * 4 * (1.3 - k * 0.3), pl.core, k, 0.4, 0.6); glow(rd, g.x1, g.y1, w * 1.1, WHITE, k * k);
      }
      if (tr > 0) helix(rd, g, w * (0.9 + 1.5 * (1 - tr)), k > 0 ? pl.core : pl.body, tr * fade, t, { wob: true, seed: sd, sp: 9 });
      for (let i = 0; i <= 3; i++) light(lerp(g.x0, g.x1, i / 3), lerp(g.y0, g.y1, i / 3), 190, pl.body, (0.25 + 0.6 * tr) * fade);
    },
    touch(e2, t) { sparks(t.x, t.cy, 2, { col: pl.core, cool: pl.deep, speed: 300, life: 0.3, g: 1100 }); },
  };
}

// ------------------------------------------------------------------ prismatic refractor
/** The crystal in flight: a faceted bipyramid turning about its long axis, gem glints orbiting it. */
function prismProj(o, e, T) {
  const rb = new Ribbon(10), W = T.W, ar = PAL.arcane, body = [0.92, 0.88, 1];
  return {
    tick(e2, dt) { rb.push(dt, e2.x, e2.y); if (G.frame % 3 === 0) G.parts.add({ shape: 'mote', x: e2.x + rnd(-8, 8), y: e2.y + rnd(-8, 8), vx: -e2.vx * 0.1, vy: rnd(-20, 20), life: 0.4, size: rnd(5, 9), size2: 1, col: GEMS[(Math.random() * 7) | 0] }); },
    draw(rd, e2) {
      const s = e2.size * W.k, t = e2.t, tw = Math.cos(t * 7), h = 54 * s, ww = 32 * s * (0.35 + 0.65 * Math.abs(tw)), tilt = 0.3 * Math.sign(e2.vx || 1), c = Math.cos(tilt), sn = Math.sin(tilt);
      rb.draw(rd, e2.x, e2.y, 18 * s, GEMS[((t * 10) | 0) % 7], 0.5); rb.draw(rd, e2.x, e2.y, 5 * s, WHITE, 0.6);
      under(rd, e2.x, e2.y, 26 * s, 30 * s, 0.35, ar.dark); glow(rd, e2.x, e2.y, 32 * s, ar.deep, 0.5);
      sprM(rd, S.crystal, e2.x, e2.y, c * ww, sn * ww, -sn * h, c * h, body, 1, 0.2, tw < 0);
      for (let i = 0; i < 3; i++) { const a = t * 6 + i * TAU / 3, z = Math.sin(a); flare(rd, e2.x + Math.cos(a) * 26 * s, e2.y + z * 9 * s, (8 + 4 * z) * s, GEMS[(i * 2 + ((t * 4) | 0)) % 7], 0.9, a, 0.7); }
      flare(rd, e2.x - 5 * s, e2.y - 13 * s, 13 * s * (0.6 + 0.4 * Math.abs(Math.sin(t * 9))), WHITE, 0.8, 0.4, 0.6);
      light(e2.x, e2.y, 190 * s, ar.body, 0.6);
    },
    hit() {},
    end(e2) { shards(e2.x, e2.y, 6, { col: body, speed: 260, size: 8, add: 0.5 }); },
  };
}
/** One dispersing ray: narrow at the split, widening to its end, in its gem's colour. */
function prismRay(o) {
  const L = o.w, c = Math.cos(o.rot), s = Math.sin(o.rot), x0 = o.x - c * L / 2, y0 = o.y - s * L / 2, x1 = o.x + c * L / 2, y1 = o.y + s * L / 2, col = o.col, deep = mul(col, 0.6);
  fx({ life: 0.42, paint(rd, e, u) {
    const gr = Math.min(1, e.t / 0.06), a = u < 0.3 ? 1 : 1 - (u - 0.3) / 0.7, ex = lerp(x0, x1, gr), ey = lerp(y0, y1, gr), mx = (x0 + ex) / 2, my = (y0 + ey) / 2, LL = L * gr;
    spr(rd, S.taper, mx, my, -LL, 22, o.rot, INK, 0.3 * a, 0); spr(rd, S.taper, mx, my, -LL, 48 * (0.8 + 0.4 * u), o.rot, deep, 0.45 * a, 1); spr(rd, S.taper, mx, my, -LL, 20, o.rot, col, 0.9 * a, 1);
    seg(rd, S.line, x0, y0, lerp(x0, ex, 0.8), lerp(y0, ey, 0.8), 2.4, WHITE, a * (1 - u), 1);
    flare(rd, ex, ey, 17, col, a, u * 3, 0.7);
  } });
  after(0.06, () => { shards(x1, y1, 2, { col, speed: 180, size: 6, add: 0.8, life: 0.4 }); motes(lerp(x0, x1, rnd(0.3, 0.9)), lerp(y0, y1, rnd(0.3, 0.9)), 2, { r: 10, col, rise: 20, life: 0.5, size: 7 }); });
  flashLight(x1, y1, 150, col, 0.5, 0.2);
}
function prismSplit(x, y) {
  fx({ life: 0.3, paint(rd, e, u) { const a = (1 - u) * (1 - u), q = 0.4 + 0.6 * easeOut3(u); for (let i = 0; i < 7; i++) spr(rd, S.streak, x, y, 170 * (0.5 + u), 9, i / 7 * PI + u * 0.8, GEMS[i], a, 1); spr(rd, S.shock, x, y, 160 * q, 160 * q, 0, PAL.arcane.cyan, 0.7 * a, 1); spr(rd, S.shock, x, y, 150 * q, 150 * q, 0, PAL.arcane.body, 0.6 * a, 1); if (u < 0.25) glow(rd, x, y, 22, WHITE, 1 - u * 4); } });
  for (let i = 0; i < 7; i++) shards(x, y, 1, { col: GEMS[i], speed: 300, size: 8, add: 0.8, life: 0.5 });
  flashLight(x, y, 300, PAL.arcane.body, 0.9, 0.25);
}
function prismFlash(a, sk, info) {
  const o = info.o; if (!o) return false;
  if (o.fx === 'refract') { prismRay(o); return true; }
  if (o.shape === 'thrust') return true;      // (the plain white core of each ray)
  if (o.shape === 'star') { prismSplit(o.x, o.y); return true; }
  return false;
}

// ------------------------------------------------------------------ life siphon
/** Two dark-red strands wandering on noise from the victim to the caster, thick at the victim and thinning to the hand,
 *  glossy drops running along them, a pulse at the hand as each arrives. */
function siphonLook(o, e, T) {
  const pl = PAL.blood, P = [new Float32Array(26), new Float32Array(26)], ph = [rnd(10), rnd(10)], gore = [0.5, 0.02, 0.03]; let vic = null, vt = -9;
  const live = () => vic && !vic.dead && G.time - vt < 0.6;
  return {
    touch(e2, t, g) { if (!live() || Math.abs(t.x - g.x0) < Math.abs(vic.x - g.x0)) vic = t; if (vic === t) vt = G.time; },
    tick(e2, dt, g) { if (G.frame % 6 === 0) { const ex = live() ? vic.x : g.x0 + g.dx * g.len * 0.7, ey = live() ? vic.cy : g.y0 + g.dy * g.len * 0.7; G.parts.add({ shape: 'drop', x: ex + rnd(-12, 12), y: ey + rnd(-16, 16), vx: -g.dx * rnd(40, 120), vy: rnd(-60, 20), g: 500, life: 0.5, size: rnd(4, 8), asp: 1.7, orient: true, col: pl.body, add: 0.1 }); } },
    draw(rd, e2, g, fade) {
      const t = e2.t, ex = live() ? vic.x : g.x0 + g.dx * g.len * 0.7, ey = live() ? vic.cy : g.y0 + g.dy * g.len * 0.7, dx = g.x0 - ex, dy = g.y0 - ey, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L, gr = Math.min(1, t / 0.12), amp = Math.min(30, L * 0.16);
      under(rd, ex, ey, 30, 30, 0.4 * fade, pl.dark); glow(rd, ex, ey, 22, pl.deep, 0.7 * fade);
      for (let s = 0; s < 2; s++) { const p = P[s];
        for (let i = 0; i <= 12; i++) { const v = i / 12, bow = Math.sin(v * PI), off = ((noise1(v * 2.4 + t * 0.9 + ph[s], s) - 0.5) * 2 * amp + (s ? 9 : -9)) * bow; p[i * 2] = ex + dx * v + nx * off; p[i * 2 + 1] = ey + dy * v + ny * off; }
        path(rd, p, 15, 7, INK, 0.45 * fade, 0, S.soft, gr); path(rd, p, 9, 3.4, gore, 0.95 * fade, 0.1, S.line, gr); path(rd, p, 3, 1.2, pl.core, 0.5 * fade, 1, S.line, gr);
        if (gr >= 1) for (let i = 0; i < 4; i++) { const v = (t * 0.85 + i / 4 + s * 0.13) % 1, f = v * 12, j = Math.min(11, f | 0), q = f - j, x = lerp(p[j * 2], p[j * 2 + 2], q), y = lerp(p[j * 2 + 1], p[j * 2 + 3], q), sz = lerp(14, 8, v), rot = Math.atan2(p[j * 2 + 3] - p[j * 2 + 1], p[j * 2 + 2] - p[j * 2]);
          spr(rd, S.drop, x, y, sz, sz * 1.7, rot - PI / 2, pl.body, fade, 0.15); glow(rd, x - 1.5, y - 2, 2.4, pl.hot, 0.9 * fade); } }
      const pu = 0.5 + 0.5 * Math.sin(t * 0.85 * 4 * TAU);      // each drop arriving
      glow(rd, g.x0, g.y0, 13 + 7 * pu, pl.body, 0.7 * fade); glow(rd, g.x0, g.y0, 5, pl.core, fade * (0.5 + 0.5 * pu));
      light(g.x0, g.y0, 130, pl.body, 0.4 * fade); light(ex, ey, 150, pl.body, 0.4 * fade);
    },
  };
}

// ------------------------------------------------------------------ the Bard's beam
/** Thin and coloured under the staff of notes (skillrun draws the staff): a soft deep sheath, one fine line, no white, and
 *  nothing that glows on the bodies it passes through. */
function trebleLook(o, e, T) {
  const pl = pal(o.el);
  return {
    draw(rd, e2, g, fade) { const pu = 0.8 + 0.2 * Math.sin(e2.t * 12); seg(rd, S.soft, g.x0, g.y0, g.x1, g.y1, g.th * 1.2, pl.deep, 0.2 * fade, 1); seg(rd, S.line, g.x0, g.y0, g.x1, g.y1, 2.2, pl.body, 0.6 * fade * pu, 1); flare(rd, g.x1, g.y1, 20, pl.body, 0.8 * fade, e2.t * 2, 0.7); glow(rd, g.x0, g.y0, 10, pl.body, 0.6 * fade); light(lerp(g.x0, g.x1, 0.3), g.y0, 150, pl.body, 0.25 * fade); light(lerp(g.x0, g.x1, 0.8), g.y1, 150, pl.body, 0.25 * fade); },
    touch(e2, t) { motes(t.x, t.y - t.h - 6, 1, { r: 10, col: pl.core, rise: 70, life: 0.5, size: 8 }); },
  };
}

// ------------------------------------------------------------------ the registry
const NOVA_FX = { frost: 1, blood: 1, poison: 1, plague: 1 };
const sun = { beam: sunLook }, las = (v) => ({ beam: (o, e, T) => laserLook(o, e, T, v) });
export const DEFS = {
  fx: {
    disintegrate: { name: 'Layered Laser', cat: 'beam', desc: "elem's laser plus a tip flare with rings standing across the barrel, a churning impact as the brightest point spraying sparks back, motes peeling off its sides; thicker and helix-wound at higher tiers; Prismatic Lance carries a seven-colour spectrum, Graviton Lance is a dark line with a white rim.", uses: 'Disintegrate Beam, Inferno Beam, Prismatic Lance, Lunar Flare, Annihilator Beam, Disintegrate (quasar), Pulsar, Graviton Lance.' },
    frostray: { name: 'Freezing Breath', cat: 'beam', desc: 'A fan of soft strands for the cone (deep cyan heart, pale body), puffs billowing along its edges, wind lines racing out, mist settling to the floor, rime crystals forming in the air, frost marks under it.', uses: "Sindragosa's Fury; every cold breath (heroes and monsters)." },
    orbital: { name: 'Orbital Strike', cat: 'beam', desc: 'The gun beam is a thin targeting laser; after a beat a layered column falls from the top of the screen onto its end with rings climbing it, a bloom on the floor, a scorched trail, debris, flame and smoke.', uses: 'Orbital Death Laser (Gunner).' },
    railgun: { name: 'Rail Shot', cat: 'beam', desc: 'A white-hot tapered line for a fifth of a second with a flash cone and rings across the barrel and a punch-through flare, wound with a noise-wandering double helix that unwinds into an ionised thread and breaks into motes.', uses: 'Rail Shot (Gunner).' },
    refractor: { name: 'Prismatic Refractor', cat: 'beam', desc: 'A faceted crystal turning about its long axis with gem glints orbiting; at the split a seven-colour flare and seven rays that widen as they disperse.', uses: 'Prismatic Refractor (Wizard).' },
    siphon: { name: 'Life Siphon', cat: 'beam', desc: 'Two dark-red strands on noise from the nearest victim to the hand (thick at the victim) over a dark underline, glossy drops running along them, a pulse at the hand.', uses: 'Blood Drain (beam fx drain).' },
    sunray: { name: 'Judgment Ray', cat: 'beam', desc: 'A fan of soft gold strands widening from the weapon and shimmering on noise, bands of light running down it, motes and feathers, a cruciform radiant burst where it lands.', uses: 'Judgment Beam, Pillar of Nirvana, Lance of Light, Final Lance; every holy laser beam.' },
    treble: { name: 'Resonance line', cat: 'beam', desc: 'A thin coloured line in a soft deep sheath under the staff of notes; nothing glows on the bodies it crosses.', uses: 'Resonance Beam (Bard, beam fx n_treble).' },
    blizzard: { name: 'Wind-driven Blizzard', cat: 'frost', desc: 'A star flash and ring, then a storm inside the footprint: wind streaks, flakes of every size on curl noise, ice shards shearing down and bursting on the floor, a snow haze, rime creeping in from the edges.', uses: 'Blizzard (aoe fx blizzard); zones fx frost (Remorseless Winter: ferns crazing the floor, the wind circling).' },
    frostfern: { name: 'Frost Ferns', cat: 'frost', desc: 'Two fronts of filled crystals racing left and right along the floor (bigger toward the edge, a darker back row), ferns crazing the floor behind them, an arc overhead, splinters and vapour.', uses: 'Frost Nova, Absolute Zero, Howling Blast (nova fx frost).' },
    icewall: { name: 'Ice Wall and Fissure', cat: 'frost', desc: 'Walls: two rows of crystals erupting from the middle outwards with glints passing over them, cracking apart at the end. Fissures: each step cracks the floor and stabs up a leaning crystal cluster.', uses: 'Ice Wall (wall fx ice), Glacial Advance (fissure fx ice).' },
    shatter: { name: 'Freeze Shatter', cat: 'frost', desc: 'The corpse is hidden; glassy splinters and chunks tumble and bounce, a star flash, a snow puff, frost on the floor. Frozen mobs stand in crystals with a passing glint; poisoned bodies bubble and drip.', uses: "Every kill of a frozen mob; 25% of heroes' cold kills; status looks for freeze and poison." },
    bloodorbit: { name: 'Blood Orbs', cat: 'blood', desc: 'Two rings of glossy drops (tapered tails, a specular dot) gather turning against each other, lash out to the edge of the hitbox and burst into spatter. Other blood blasts: glossy spikes of blood from the floor that melt back.', uses: 'Blood Nova, Exsanguinate, Blood Boil, Crimson Tempest (nova fx blood); strikes fx blood and eruptions of el blood.' },
    bubbles: { name: 'Bubbling Toxic Pool', cat: 'poison', desc: 'A dark pool with a soft edge and a slow sheen, bubbles swelling and popping into rings and droplets, low wisps; a meniscus of light for heroes, the hostile rim for monsters.', uses: 'Zones fx poison / slime / acid (Plague Cloud, Pestilence Aura, Witchlight Zone, Slime Pool, Primordial Soup, Primordial Flood).' },
    contagion: { name: 'Contagion Tendrils', cat: 'poison', desc: 'Green tendrils wriggle on noise from the cursed foe to every foe the curse took (tapering, dark underline, pale core), a puff and a ring on each host, a blotchy edge on the floor.', uses: 'Infest (Carrion Witch).' },
    miasma: { name: 'Curl-noise Miasma', cat: 'poison', desc: 'Big lit puffs racing out along the floor both ways over a dark underbelly, the middle filling in, toxic glints and bubbles, a faint ring to the hitbox, a low haze that lingers.', uses: 'Poison Nova, Pestilence, Pandemic (nova fx poison / plague), Corpse Burst.' },
  },
  skill: {
    'Disintegrate Beam': las(), 'Inferno Beam': las(), 'Prismatic Lance': las({ rainbow: true }), 'Lunar Flare': las({ pl: PAL.astral }), 'Annihilator Beam': las({ k: 1.2, helix: true }),
    "Sindragosa's Fury": { beam: frostBreath }, 'Orbital Death Laser': { beam: orbitalLook }, 'Rail Shot': { beam: railLook },
    'Prismatic Refractor': { proj: prismProj, flash: prismFlash },
    'Judgment Beam': sun, 'Pillar of Nirvana': sun, 'Lance of Light': sun, 'Final Lance': sun,
    Infest: { curse: contagion, flash: (a, sk, info) => !!info.o && info.o.shape === 'rune' },
  },
  looks: {
    beam: { quasar: (o, e, T) => laserLook(o, e, T), pulsar: (o, e, T) => laserLook(o, e, T, { pulse: true }), graviton: (o, e, T) => laserLook(o, e, T, { dark: true }), drain: siphonLook, n_treble: trebleLook },
    tele: { blizzard: blizzardTele },
    blast: {
      blizzard: blizzardBlast,
      frost: (o, e, T) => T.role === 'nova' && frostNova(o, e, T),
      ice: (o, e, T) => T.role === 'fissure' && iceStep(o, e, T),
      blood: (o, e, T) => (T.role === 'nova' ? bloodNova(o, e, T) : bloodSpikes(o, e, T)),
      poison: (o, e, T) => T.role === 'nova' && miasma(o, e, T),
      plague: (o, e, T) => (T.role === 'nova' || T.role === 'corpse') && miasma(o, e, T),
    },
    zone: { frost: frostZone, ice: iceWall, poison: poolZone, slime: poolZone, acid: poolZone },
  },
  hooks: {
    beam: (o, e, T) => (o.breath ? (o.el === 'cold' ? frostBreath(o, e, T) : null) : o.el === 'holy' && !T.hostile ? sunLook(o, e, T) : null),
    blast: (o, e, T) => o.el === 'blood' && T.fx === 'eruption' && bloodSpikes(o, e, T),
    flash: (a, sk, info) => sk.kind === 'nova' && !!NOVA_FX[sk.fx] && !!info.o && info.o.shape === 'ring',      // (the plain ring of a nova that has its own look)
    death: shatterDeath, status: statusHook,
  },
};
