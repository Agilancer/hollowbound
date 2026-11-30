// Spell effects: frost, blood and poison (the ground half of the `beam` family; beam.js registers these).
// Side-view ports of Velscour's Wind-driven Blizzard, Frost Ferns, Freeze Shatter, Blood Orbs, Bubbling Toxic Pool,
// Contagion Tendrils and Curl-noise Miasma, plus ice walls and ice fissures.
import { G, rnd, clamp, S, TAU, pal, PAL, spr, glow, under, flare, path, mix, mul, INK, HOSTILE, HOSTILE_DARK, HOSTILE_HOT,
  fx, after, sparks, puffs, smoke, shards, motes, flakes, dust, groundAt, onPlat, mark, light, flashLight, hitStop, shake, shockwave,
  N, lerp, easeOut, easeOut3, noise1, seeded } from './kit.js';
import { shockRing, heroMark } from './elem.js';

const PI = Math.PI, ICE = [0.88, 0.97, 1], RIME = [0.8, 0.93, 1];
const seed = () => (Math.random() * 1e6) | 0;
/** a thing that erupts: overshoots in `a` seconds, settles */
const rise = (t, a = 0.06) => (t < a ? t / a * 1.15 : t < a * 2 ? 1.15 - 0.15 * (t - a) / a : 1);
const hostileEdge = (rd, x, gy, hw, fade, t) => { spr(rd, S.streak, x, gy - 2, hw * 2.2, 10, 0, HOSTILE_DARK, 0.8 * fade, 0); spr(rd, S.streak, x, gy - 3, hw * 2.2, 6, 0, HOSTILE, 0.9 * fade, 1); for (let i = 0; i < 2; i++) glow(rd, x + Math.sin(t * 1.7 + i * 3.1) * hw, gy - 3, 6, HOSTILE_HOT, fade); };
/** one faceted crystal standing on (x, gy), h tall, leaning by `lean` */
const crystal = (rd, x, gy, w, h, lean, col, a, add = 0.25) => spr(rd, S.crystal, x + Math.sin(lean) * h * 0.4, gy - h * 0.44, w, h, lean, col, a, add);

// ------------------------------------------------------------------ blizzard
/** A shard of ice shearing down the wind with a cyan trail; it bursts on the floor into chips, a ring, a puff and a glint. */
function iceFall(x, gy, delay, s, wind) {
  const pl = PAL.cold, T0 = 0.26, x0 = x - wind * 0.9, y0 = gy - 520, rot = Math.atan2(gy - y0, x - x0), c = Math.cos(rot), sn = Math.sin(rot);
  fx({ t: -delay, life: T0 + 0.18,
    tick(e) { if (e.t >= T0 && !e.hit) { e.hit = true; shards(x, gy - 4, 4, { col: pl.core, speed: 260, floor: gy, size: 8, dir: -PI / 2, arc: 2.6, life: 0.6 }); smoke(x, gy - 8, 1, { size: 30, life: 0.7, col: pl.smoke, a: 0.3, rise: 20, front: true }); } },
    paint(rd, e) {
      if (e.t < T0) { const q = e.t / T0, px = lerp(x0, x, q), py = lerp(y0, gy, q); spr(rd, S.taper, px - c * 80 * s, py - sn * 80 * s, -160 * s, 12 * s, rot, pl.body, 0.6, 1); spr(rd, S.spearI, px - c * 26 * s, py - sn * 26 * s, 64 * s, 13 * s, rot, ICE, 1, 0.25); return; }
      const u = (e.t - T0) / 0.18; spr(rd, S.shock, x, gy - 3, 96 * s * (0.4 + 0.6 * u), 24 * s * (0.4 + 0.6 * u), 0, pl.core, 0.8 * (1 - u), 1); flare(rd, x, gy - 8, 24 * s * (1 - u * 0.5), pl.hot, 1 - u, 0.5, 0.6);
    } });
}
const windOf = (o) => (o.owner && o.owner.face < 0 ? -1 : 1) * 190;
export function blizzardTele(o, e, T) {
  if (T.hostile) return null;
  const pl = PAL.cold, gp = groundAt(o.x, o.y, 300), gy = gp ? gp.y : o.y + (o.ry || o.r * 0.7) * 0.6, fit = gp ? onPlat(gp, o.x, o.r) : null, wind = windOf(o); let sent = false;
  return { tick(e2, dt, u) { if (!sent && gp) { sent = true; for (let i = N(3 * T.W.n); i > 0; i--) iceFall(o.x + rnd(-o.r, o.r) * 0.8, gy, Math.max(0, (o.delay || 0.2) - 0.26 + rnd(0, 0.1)), rnd(0.9, 1.3) * T.W.k, wind); } },
    draw(rd, e2, u) { if (fit) heroMark(rd, fit[0], gy, fit[1], pl, u, e2.t); spr(rd, S.glow, o.x, gy - 90, o.r * 2 * u, 220, 0, pl.deep, 0.16 * u, 1); } };
}
/** Wind-driven Blizzard: the blow, then a second and a half of storm inside the footprint. */
export function blizzardBlast(o, e, T) {
  const pl = PAL.cold, W = T.W, x = o.x, r = o.r, ry = o.ry || r * 0.7, gp = groundAt(x, o.y, 300), gy = gp ? gp.y : o.y + ry * 0.6, top = gy - Math.min(ry * 2, 340), LIFE = 1.5, wind = windOf(o), R = seeded(seed()), ST = [];
  for (let i = 0; i < 16; i++) ST.push([R(), R(), 0.6 + R() * 0.8, R()]);
  fx({ life: 0.14, paint(rd, e2, u) { flare(rd, x, o.y, r * 0.9 * (0.6 + u), pl.core, 1 - u, 0.4, 0.8); glow(rd, x, o.y, r * 0.35, pl.body, 0.6 * (1 - u)); } });
  shockRing(x, o.y, r, ry, pl.body, { a: 0.6, delay: 0.02 });
  shards(x, gy - 10, 8 * W.n, { col: pl.core, speed: r * 2, floor: gy, dir: -PI / 2, arc: 2.6, size: 9 });
  if (gp) for (let i = N(7 * W.n); i > 0; i--) iceFall(x + rnd(-r, r) * 0.9, gy, rnd(0, 0.95), rnd(0.85, 1.35) * W.k, wind);
  const ang = Math.atan2(300, wind);
  fx({ life: LIFE,
    tick(e2, dt) { e2.acc = (e2.acc || 0) + dt * 80 * (1 - e2.t / LIFE); while (e2.acc > 1) { e2.acc--; const b = Math.random(); flakes(x + rnd(-r, r) - wind * 0.35, gy - rnd(60, gy - top + 60), 1, { r: 4, col: b < 0.2 ? pl.hot : pl.core, size: b < 0.15 ? rnd(8, 12) : rnd(2.5, 5.5), fall: 300, wind, life: 0.8, floor: gy - 2, curl: 110, shape: b < 0.15 ? 'rime' : 'dot' }); } },
    paint(rd, e2, u) {
      const t = e2.t, fade = Math.min(1, t * 8) * (u < 0.6 ? 1 : 1 - (u - 0.6) / 0.4), g2 = Math.min(1, t * 1.6);
      spr(rd, S.glow, x, (top + gy) / 2, r * 2.3, gy - top, 0, pl.deep, 0.14 * fade, 1);      // a haze of blown snow inside the zone
      spr(rd, S.puff1, x + Math.sin(t * 1.3) * 20, gy - 34, r * 2.2, 110, 0, pl.smoke, 0.13 * fade, 0.3);
      for (const s of ST) { const p = (s[0] + t * s[2] * 1.7) % 1, sx = x + (s[3] * 2 - 1) * r + (p - 0.5) * wind * 1.3, sy = lerp(top, gy, p); spr(rd, S.streak, sx, sy, 50 + 70 * s[1], 3 + 3 * s[1], ang, pl.hot, 0.5 * Math.sin(p * PI) * fade, 1); }      // wind-driven streaks
      spr(rd, S.scorch, x, gy + 1, r * 2.1, 16, 0, RIME, 0.45 * fade * g2, 0.4);
      for (const s of [-1, 1]) spr(rd, S.fern, x + s * r * (1 - 0.28 * g2), gy - 9, -s * r * 0.56 * g2, 36, 0, ICE, 0.75 * fade, 0.6);      // rime creeping in from the edge
      light(x, gy - 60, r * 1.8, pl.body, 0.3 * fade);
    } });
  if (gp) mark('frost', x, gy, r * 1.8, { dur: 3.5 });
  flashLight(x, o.y, r * 2, pl.body, 0.7, 0.3); if (W.big && !o.quiet) shake(3 + W.tier);
  return true;
}
/** A field of winter round its owner (Remorseless Winter): small ferns crazing the floor by turns, the wind circling low. */
export function frostZone(o, e, T) {
  if (o.style && o.style !== 'field') return null;
  const pl = PAL.cold, rx = o.rx, H = T.hostile, R = seeded(seed()), F = [];
  for (let i = 0; i < 6; i++) F.push([(i + 0.2 + R() * 0.6) / 6 * 2 - 1, R(), 60 + R() * 50]);
  return {
    tick(e2, dt) { e2.acc = (e2.acc || 0) + dt * (14 + rx * 0.07); while (e2.acc > 1) { e2.acc--; const x = e2.x + rnd(-rx, rx); flakes(x, e2.y - rnd(60, 230), 1, { r: 4, col: pl.core, size: rnd(2.5, 6), fall: 240, wind: x < e2.x ? 130 : -130, life: 0.9, floor: e2.y - 2, curl: 100 }); if (Math.random() < 0.07) motes(e2.x + rnd(-rx, rx), e2.y - rnd(10, 100), 1, { r: 2, shape: 'rime', col: pl.core, size: 13, rise: 6, life: 1 }); } },
    draw(rd, e2, fade) {
      const t = e2.t;
      spr(rd, S.scorch, e2.x, e2.y + 1, rx * 2.1, 15, 0, RIME, 0.5 * fade, 0.4);
      for (const f of F) { const c = (t * 0.45 + f[1]) % 1, g = Math.min(1, c * 4), a = c < 0.25 ? 1 : 1 - (c - 0.25) / 0.75, d = f[0] < 0 ? -1 : 1; spr(rd, S.fern, e2.x + f[0] * rx + d * f[2] * g / 2, e2.y - 8, d * f[2] * g, f[2] * 0.42, 0, ICE, 0.75 * a * fade, 0.6); }
      for (let i = 0; i < 7; i++) { const ph = t * 2.6 + i * TAU / 7, c = Math.cos(ph), s = Math.sin(ph); spr(rd, S.streak, e2.x + c * rx * 0.85, e2.y - 22 - i * 15, rx * (0.45 + 0.3 * Math.abs(s)), 4, 0.06 * c, s > 0 ? pl.hot : pl.body, (s > 0 ? 0.4 : 0.14) * fade, 1); }
      spr(rd, S.glow, e2.x, e2.y - 40, rx * 2, 120, 0, pl.deep, 0.12 * fade, 1);
      if (H) hostileEdge(rd, e2.x, e2.y, rx, fade, t);
      light(e2.x, e2.y - 40, rx * 1.6, pl.body, 0.25 * fade);
    } };
}

// ------------------------------------------------------------------ frost novas, walls, fissures
/** Frost Ferns: two fronts of filled crystals racing left and right along the floor, ferns crazing it behind them, an arc overhead. */
export function frostNova(o, e, T) {
  const pl = PAL.cold, W = T.W, x = o.x, r = o.r, gp = groundAt(x, o.y, 260); if (!gp) return false;
  const gy = gp.y, ry = (o.ry || r * 0.62) + (gy - o.y), n = Math.max(5, Math.round(r / (30 - 2 * W.tier))), TF = 0.22 + 0.04 * W.tier, R = seeded(seed()), C = [];
  for (const s of [-1, 1]) for (let i = 0; i < n; i++) { const d = (i + 0.3 + R() * 0.5) / n * r, cx = x + s * d; if (cx < gp.x1 + 6 || cx > gp.x2 - 6) continue; const k = d / r; C.push({ x: cx, s, t0: TF * (1 - Math.cbrt(1 - Math.min(0.999, k))), h: (26 + 44 * R() + 34 * k) * W.k, w: 20 + 14 * R(), lean: s * (0.1 + 0.3 * R()), out: 0.5 + R() * 0.35, back: R() < 0.4 }); }
  const deep = mix(pl.body, pl.deep, 0.45);
  fx({ life: 1.2,
    paint(rd, e2, u) {
      const t = e2.t, q = easeOut3(Math.min(1, t / TF)), fr = r * q, fa = t < 0.3 ? 0.6 - 0.25 * t / 0.3 : Math.max(0, 0.35 * (1 - (t - 0.3) / 0.8));
      for (const s of [-1, 1]) { const L = Math.min(fr, s > 0 ? gp.x2 - x : x - gp.x1); if (L < 24) continue;      // ferns behind the fronts
        spr(rd, S.scorch, x + s * L / 2, gy + 1, L, 14, 0, RIME, fa * 0.8, 0.4); spr(rd, S.fern, x + s * L * 0.5, gy - L * 0.06 - 3, s * L, L * 0.2, 0, ICE, fa * 1.2, 0.6); spr(rd, S.fern, x + s * L * 0.3, gy - 5, s * L * 0.6, -L * 0.13, 0, ICE, fa, 0.6); }
      for (const c of C) { const a = t - c.t0; if (a < 0) continue; const f = a < c.out ? 1 : 1 - (a - c.out) / 0.3; if (f <= 0) continue; const h = c.h * rise(a) * (0.55 + 0.45 * f);
        if (c.back) crystal(rd, c.x - c.s * 9, gy, c.w * 1.2, h * 1.35, c.lean * 0.5, deep, f * 0.9, 0.12);
        crystal(rd, c.x, gy, c.w, h, c.lean, pl.core, f);
        if (a < 0.1) flare(rd, c.x + Math.sin(c.lean) * h * 0.8, gy - h * 0.88, 15, pl.hot, 1 - a / 0.1, 0.5, 0.6); }
      if (t < TF + 0.08) { const a = 1 - t / (TF + 0.08); for (const s of [-1, 1]) { const fxx = x + s * fr; if (fxx < gp.x1 || fxx > gp.x2) continue; spr(rd, S.glow, fxx, gy - 18, 80, 64, 0, pl.body, 0.6 * a, 1); spr(rd, S.streak, x + s * fr * 0.6, gy - 3, fr * 0.9, 8, 0, pl.core, 0.7 * a, 1); } }      // the fronts
      if (t < 0.3) { const a = (1 - t / 0.3) * (1 - t / 0.3); spr(rd, S.dome, x, gy - ry * q / 2, r * 2 * q, ry * q, 0, pl.body, 0.7 * a, 1); }      // the arc overhead
      if (t < 0.1) { const k = 1 - t / 0.1; flare(rd, x, o.y, r * 0.5 * (1.5 - k * 0.5), pl.core, k, 0.4, 0.8); glow(rd, x, o.y, 26, pl.hot, 0.6 * k); }
    } });
  shards(x, gy - 12, 8 * W.n, { col: pl.core, speed: r * 2.6, floor: gy, dir: -PI / 2, arc: 2.9, size: 9 });
  motes(x, gy - 30, 5 * W.n, { r: r * 0.7, flat: 0.25, col: pl.core, rise: 16, life: 1, shape: 'rime', size: 12 });
  after(0.12, () => smoke(x, gy - 16, 4 * W.n, { r: r * 0.7, flat: 0.1, size: 46, life: 1.4, rise: 24, col: pl.smoke, a: 0.2, front: true }));
  after(0.7, () => { for (const c of C) if (Math.random() < 0.4) shards(c.x, gy - c.h * 0.5, 1, { col: pl.core, speed: 130, floor: gy, size: 8, life: 0.5 }); });
  mark('frost', x, gy, r * 1.9, { dur: 3.2 }); flashLight(x, o.y, r * 2.2, pl.body, 0.7, 0.3);
  if (W.big && !o.quiet) shake(4 + W.tier * 2);
  if (W.ult && !o.quiet) { shockwave(x, o.y, pl.core, 0.8); if (T.mine) hitStop(0.04); }
  return true;
}
/** An ice wall: two rows of crystals erupting from the middle outwards, glints passing over them; it cracks apart at the end. */
export function iceWall(o, e, T) {
  if (o.style !== 'wall') return null;
  const pl = PAL.cold, W = T.W, rx = o.rx, n = Math.max(5, Math.round(rx / 17)), R = seeded(seed()), C = [], deep = mix(pl.body, pl.deep, 0.4), K = Math.min(1.3, W.k);
  for (let i = 0; i < n; i++) { const u = (i + 0.5) / n * 2 - 1; C.push({ u, h: (150 - 46 * Math.abs(u) + 34 * R()) * K, w: 30 + 16 * R(), lean: (R() - 0.5) * 0.3 + u * 0.14, d: Math.abs(u) * 0.22, back: i % 2 === 1 }); }
  let born = false, broke = false;
  return {
    tick(e2, dt) {
      if (!born) { born = true; shards(e2.x, e2.y - 10, 9, { col: pl.core, speed: 340, floor: e2.y, dir: -PI / 2, arc: 2.4, size: 10 }); dust(e2.x, e2.y, 4, 0, { col: RIME, a: 0.3 }); flashLight(e2.x, e2.y - 60, rx * 2.4, pl.body, 0.7, 0.3); mark('frost', e2.x, e2.y, rx * 2.6, { dur: Math.min(8, (o.dur || 4) + 1) }); }
      if (!broke && o.dur && e2.t > o.dur - 0.35) { broke = true; for (const c of C) shards(e2.x + c.u * rx, e2.y - c.h * rnd(0.2, 0.8), 2, { col: pl.core, speed: 220, floor: e2.y, size: 10 }); smoke(e2.x, e2.y - 40, 3, { r: rx * 0.6, size: 50, col: pl.smoke, a: 0.3, life: 1, rise: 20, front: true }); }
      if (G.frame % 10 === 0) motes(e2.x + rnd(-rx, rx), e2.y - rnd(10, 130), 1, { r: 2, shape: 'rime', col: pl.core, size: 11, rise: 8, life: 0.9 });
    },
    draw(rd, e2, fade) {
      const t = e2.t, sweep = (t * 0.45) % 1.3, sh = fade < 1 && t > 1 ? 0.6 + 0.4 * fade : 1;
      spr(rd, S.scorch, e2.x, e2.y + 1, rx * 2.5, 16, 0, RIME, 0.5 * fade, 0.4);
      for (let pass = 0; pass < 2; pass++) for (const c of C) { if (c.back !== (pass === 0)) continue; const a = t - c.d; if (a < 0) continue; const h = c.h * rise(a, 0.08) * (c.back ? 1.12 : 0.86) * sh, x = e2.x + c.u * rx;
        crystal(rd, x, e2.y, c.w * (c.back ? 1.25 : 1), h, c.lean, c.back ? deep : pl.core, fade, c.back ? 0.12 : 0.25);
        const gl = 1 - Math.abs((c.u + 1) / 2 - sweep) * 5; if (!c.back && gl > 0) flare(rd, x - 5, e2.y - h * 0.62, 6 + 12 * gl, pl.hot, gl * fade, 0.4, 0.6); }
      const g0 = Math.min(1, t * 6); for (let i = 0; i < n; i++) spr(rd, S.splinter, e2.x + ((i + 0.2) / n * 2 - 1) * rx * 1.12, e2.y - 9 * g0, 8, (22 + (i % 3) * 7) * g0, i % 2 ? 0.5 : -0.45, pl.core, fade, 0.3);
      spr(rd, S.streak, e2.x, e2.y - 3, rx * 2.3, 8, 0, pl.body, 0.5 * fade, 1);
      if (T.hostile) hostileEdge(rd, e2.x, e2.y, rx, fade, t);
      light(e2.x, e2.y - 60, rx * 2, pl.body, 0.3 * fade);
    } };
}
/** One step of an ice fissure: the floor cracks and a cluster of crystals stabs up, leaning the way it runs. */
export function iceStep(o, e, T) {
  const pl = PAL.cold, W = T.W, x = o.x, gp = groundAt(x, o.y, 200); if (!gp) return false;
  const gy = gp.y, f = o.owner && o.owner.face < 0 ? -1 : 1, st = o.step || 1, h0 = (58 + st * 5 + rnd(0, 24)) * W.k, lean = f * (0.2 + rnd(0, 0.15)), w = 30 + rnd(0, 12), deep = mix(pl.body, pl.deep, 0.4), flip = st % 2 ? 1 : -1;
  fx({ life: 0.78, paint(rd, e2) {
    const t = e2.t, f2 = t < 0.45 ? 1 : Math.max(0, 1 - (t - 0.45) / 0.33), h = h0 * rise(t, 0.05) * (0.65 + 0.35 * f2);
    spr(rd, S.crack, x, gy + 2, o.r * 2.3 * flip, 16, 0, [0.03, 0.05, 0.09], 0.8 * f2, 0); if (t < 0.3) spr(rd, S.crack, x, gy + 2, o.r * 2.3 * flip, 16, 0, pl.body, 1 - t / 0.3, 1);      // the crack, cold light in its seams for a moment
    crystal(rd, x - f * 14, gy, w * 1.2, h * 0.8, lean * 0.3 - f * 0.22, deep, f2, 0.12);
    crystal(rd, x, gy, w, h, lean, pl.core, f2);
    spr(rd, S.splinter, x + f * 20, gy - h * 0.2, 10, h * 0.5, lean * 2, pl.core, f2, 0.3);
    if (t < 0.09) { const k = 1 - t / 0.09; flare(rd, x + Math.sin(lean) * h * 0.8, gy - h * 0.88, 20, pl.hot, k, 0.4, 0.6); glow(rd, x, gy - 24, 42, pl.body, 0.55 * k); }
  } });
  shards(x, gy - 8, 3, { col: pl.core, speed: 280, floor: gy, dir: -PI / 2 + f * 0.4, arc: 1.8, size: 8 });
  if (st % 3 === 0) { motes(x, gy - 40, 2, { r: 20, shape: 'rime', col: pl.core, size: 12, rise: 10, life: 0.8 }); flashLight(x, gy - 40, 220, pl.body, 0.6, 0.2); }
  after(0.5, () => shards(x, gy - h0 * 0.5, 2, { col: pl.core, speed: 140, floor: gy, size: 8, life: 0.5 }));
  return true;
}

// ------------------------------------------------------------------ freeze shatter, frozen and poisoned bodies
/** A frozen foe killed (or one in four of a hero's cold kills) bursts into glassy splinters: no corpse. */
export function shatterDeath(a, el, src) {
  if (a.boss) return false;
  const root = src ? src.owner || src : null, frozen = a.status && a.status.freeze > 0;
  if (!frozen && !(el === 'cold' && root && root.kind !== 'mob' && Math.random() < 0.25)) return false;
  const pl = PAL.cold, x = a.x, y = a.y - a.h * 0.5, s = clamp(a.h / 100, 0.6, 2), gy = a.y, H = a.h, Wd = a.w;
  a.alpha = 0;
  fx({ life: 0.12, paint(rd, e, u) { flare(rd, x, y, H * 0.6 * (0.6 + u), pl.core, 1 - u, 0.4, 0.8); flare(rd, x, y, H * 0.4, pl.core, (1 - u) * 0.8, 1.2, 0.8); } });
  for (let i = N(13 * s); i > 0; i--) { const an = rnd(TAU), v = rnd(120, 420), ch = i % 3 === 0; G.parts.add({ shape: ch ? 'chunk' + (i & 1) : 'splinter', x: x + rnd(-0.4, 0.4) * Wd, y: gy - rnd(0.1, 0.95) * H, vx: Math.cos(an) * v, vy: Math.sin(an) * v - 160, g: 1300, life: rnd(0.8, 1.5), size: rnd(8, 16) * s, asp: ch ? 1 : 2.4, rot: rnd(TAU), spin: rnd(-12, 12), col: ch ? [0.7, 0.88, 1] : [0.85, 0.96, 1], add: 0.2, floor: gy, bounce: 0.35, flick: 0.3 }); }
  smoke(x, y, 4, { r: Wd * 0.3, size: 40 * s, life: 1, col: [0.85, 0.93, 1], a: 0.35, rise: 20, front: true });
  motes(x, y, 4, { r: Wd * 0.5, shape: 'rime', col: pl.core, size: 12, rise: 14, life: 0.9 });
  mark('frost', x, gy, Wd * 1.6 + 60, { dur: 3 }); flashLight(x, y, 220, pl.body, 0.7, 0.25);
  return true;
}
function iceCase(a) {
  const pl = PAL.cold, sd = rnd(10); a._ice = true;
  fx({ life: 30,
    tick() { if (a.dead || a.remove || !(a.status.freeze > 0)) { a._ice = false; if (!a.dead) shards(a.x, a.y - a.h * 0.4, 5, { col: pl.core, speed: 220, floor: a.y, size: 8 }); return false; } },
    paint(rd, e) {
      const g = Math.min(1, e.t * 8), w = a.w, h = a.h, x = a.x, y = a.y;
      spr(rd, S.glow, x, y - h * 0.5, w * 1.3, h * 1.1, 0, pl.deep, 0.22, 1);      // deep cold, never a white glow on the body
      for (let i = 0; i < 4; i++) { const u = i / 3 * 2 - 1, hh = h * (0.32 + 0.14 * ((i * 7 + 3) % 4) / 3) * g; crystal(rd, x + u * w * 0.5, y, 16 + w * 0.14, hh, u * 0.4, pl.core, 0.85); }
      const sw = (e.t * 0.7 + sd) % 1.5; if (sw < 1) spr(rd, S.streak, x, y - h * (0.15 + 0.75 * sw), w * 0.9, 5, -0.5, pl.hot, 0.6 * Math.sin(sw * PI), 1);
      spr(rd, S.rime, x - w * 0.22, y - h * 0.7, 14 * g, 14 * g, 0.3, pl.hot, 0.8, 1); spr(rd, S.rime, x + w * 0.25, y - h * 0.4, 11 * g, 11 * g, 1, pl.hot, 0.7, 1);
    } });
}
/** Every visible actor, every frame (cheap): frozen mobs stand in ice, poisoned bodies bubble and drip. */
export function statusHook(a, dt) {
  const st = a.status; if (!st) return;
  if (st.freeze > 0 && !a._ice && a.kind === 'mob') iceCase(a);
  if (a.dots && a.dots.length && G.time > (a._poiT || 0)) {
    a._poiT = G.time + rnd(0.25, 0.45); let el = null; for (const d of a.dots) if (d.el === 'poison' || d.el === 'acid') { el = d.el; break; }
    if (!el) return; const pl = pal(el);
    G.parts.add({ shape: 'bubble', x: a.x + rnd(-0.35, 0.35) * a.w, y: a.y - rnd(0.3, 0.95) * a.h, vy: -rnd(20, 60), life: rnd(0.5, 0.9), size: 4, size2: rnd(9, 15), col: pl.core, a: 0.8, fin: 0.2 });
    if (Math.random() < 0.4) G.parts.add({ shape: 'drop', x: a.x + rnd(-0.3, 0.3) * a.w, y: a.y - rnd(0.2, 0.6) * a.h, vy: 40, g: 700, life: 0.6, size: rnd(4, 7), asp: 1.7, col: pl.body, add: 0.3, floor: a.y, bounce: 0 });
  }
}

// ------------------------------------------------------------------ blood
const GORE = [0.62, 0.03, 0.04];
/** Blood Orbs: two rings of glossy drops gather round the caster turning against each other, then lash out to the edge and burst. */
export function bloodNova(o, e, T) {
  const pl = PAL.blood, W = T.W, x = o.x, y = o.y, r = o.r, ry = o.ry || r * 0.62, gp = groundAt(x, y, 260), gy = gp ? gp.y : null, GA = 0.13, OUT = 0.24, n = Math.min(14, Math.round(7 + 2 * W.tier + r / 90)), D = [];
  for (let ring = 0; ring < 2; ring++) for (let i = 0; i < n; i++) { const a = i / n * TAU + ring * PI / n + rnd(-0.1, 0.1), k = rnd(0.82, 1), d = { a, ring, sz: rnd(0.8, 1.25) * (0.9 + 0.12 * W.tier), sx: x + Math.cos(a) * 34 * (ring ? 1.25 : 1), sy: y + Math.sin(a) * 20 * (ring ? 1.25 : 1), ex: x + Math.cos(a) * r * k, ey: y + Math.sin(a) * ry * k }; if (gy != null && d.ey > gy - 4) d.ey = gy - 4; D.push(d); }
  fx({ life: GA + OUT + 0.12,
    tick(e2) { if (e2.t >= GA + OUT && !e2.burst) { e2.burst = true; for (const d of D) for (let k = N(2); k > 0; k--) G.parts.add({ shape: 'drop', x: d.ex, y: d.ey, vx: Math.cos(d.a) * rnd(60, 200) + rnd(-60, 60), vy: Math.sin(d.a) * rnd(40, 160) - rnd(40, 160), g: 1000, life: rnd(0.35, 0.6), size: rnd(4, 8), asp: 1.7, orient: true, col: k & 1 ? pl.body : GORE, add: 0.1, floor: gy, bounce: 0 }); } },
    paint(rd, e2, u) {
      const t = e2.t;
      under(rd, x, y, 64, 52, 0.4 * (1 - u), pl.dark);
      if (t > GA) { const q = easeOut3(Math.min(1, (t - GA) / OUT)); spr(rd, S.shock, x, y, r * 2 * q, ry * 2 * q, 0, pl.body, 0.6 * (1 - q) + 0.05, 0.6); }
      for (const d of D) {
        let px, py, rot, st = 1, al = 1; const s = 12 * d.sz, dir = d.ring ? -1 : 1;
        if (t < GA) { const q = t / GA, an = d.a + dir * (1 - q) * 2.4, rr = lerp(66, 34, q) * (d.ring ? 1.25 : 1); px = x + Math.cos(an) * rr; py = y + Math.sin(an) * rr * 0.6; rot = an - dir * PI / 2; al = Math.min(1, q * 2.5); st = 1.4; spr(rd, S.taper, px - Math.cos(rot) * s, py - Math.sin(rot) * s, -s * 2.6, s * 0.5, rot, pl.deep, 0.8 * al, 0.2); }
        else { const q = easeOut(Math.min(1, (t - GA) / OUT)); px = lerp(d.sx, d.ex, q); py = lerp(d.sy, d.ey, q); rot = Math.atan2(d.ey - d.sy, d.ex - d.sx); st = 1 + 2 * (1 - q); al = t > GA + OUT ? Math.max(0, 1 - (t - GA - OUT) / 0.12) : 1; const tl = s * (2 + 6 * (1 - q)); spr(rd, S.taper, px - Math.cos(rot) * tl / 2, py - Math.sin(rot) * tl / 2, -tl, s * 0.55, rot, pl.deep, 0.85 * al, 0.2); }
        spr(rd, S.drop, px, py, s, s * 1.5 * st, rot - PI / 2, pl.body, al, 0.12); glow(rd, px - 2, py - s * 0.2, 2.4, pl.hot, 0.9 * al);      // a glossy drop, one specular dot
      }
    } });
  after(GA + OUT, () => { if (gy != null) mark('splat', x, gy, r * 1.5, { el: 'blood', dur: 3.5 }); puffs(x, y, 3 * W.n, { r: r * 0.5, flat: 0.4, size: r * 0.3, speed: 40, life: 0.4, ramp: [pl.core, pl.body, pl.deep], a: 0.25, add: 0.5 }); });
  flashLight(x, y, r * 2, pl.body, 0.6, 0.32);
  if (W.big && !o.quiet) shake(4 + W.tier * 2);
  if (W.ult && !o.quiet) { shockwave(x, y, pl.core, 0.7); if (T.mine) hitStop(0.035); }
  return true;
}
/** Spikes of blood stabbing up from the floor, glossy, then melting back with drips (blood strikes and eruptions). */
export function bloodSpikes(o, e, T) {
  const pl = PAL.blood, W = T.W, gp = groundAt(o.x, o.y, 220); if (!gp) return false;
  const gy = gp.y, r = o.r, n = 3 + W.tier + (r > 90 ? 2 : 0), SP = [];
  for (let i = 0; i < n; i++) { const u = n > 1 ? i / (n - 1) * 2 - 1 : 0; SP.push({ x: o.x + u * r * 0.85, h: (70 + 60 * (1 - Math.abs(u)) + rnd(0, 30)) * W.k, w: 20 + rnd(0, 10), lean: u * 0.35 + rnd(-0.1, 0.1), d: Math.abs(u) * 0.07 }); }
  fx({ life: 0.66, paint(rd, e2, u) {
    const t = e2.t;
    spr(rd, S.splat, o.x, gy + 1, r * 1.9, 14, 0, pl.deep, 0.8 * (1 - u * 0.5), 0.2);
    for (const sp of SP) { const a = t - sp.d; if (a < 0) continue; const f = a < 0.3 ? 1 : Math.max(0, 1 - (a - 0.3) / 0.28); if (f <= 0) continue; const h = sp.h * rise(a) * (0.3 + 0.7 * f), cx = sp.x + Math.sin(sp.lean) * h * 0.4, cy = gy - h * 0.46;
      spr(rd, S.spike, cx, cy, sp.w * 1.2, h * 1.05, sp.lean, pl.dark, f, 0); spr(rd, S.spike, cx, cy, sp.w, h, sp.lean, GORE, f, 0);
      spr(rd, S.line, cx - Math.cos(sp.lean) * sp.w * 0.16, cy - Math.sin(sp.lean) * sp.w * 0.16, h * 0.55, 2.4, sp.lean - PI / 2, pl.hot, 0.6 * f, 1); }      // the gloss down its lit side
  } });
  for (let i = N(6 * W.n); i > 0; i--) G.parts.add({ shape: 'drop', x: o.x + rnd(-r, r) * 0.7, y: gy - rnd(20, 90), vx: rnd(-140, 140), vy: -rnd(160, 420), g: 1000, life: rnd(0.45, 0.8), size: rnd(5, 10), asp: 1.7, orient: true, col: i % 3 ? pl.body : GORE, add: 0.1, floor: gy, bounce: 0 });
  after(0.32, () => { for (const sp of SP) G.parts.add({ shape: 'drop', x: sp.x, y: gy - sp.h * 0.6, vy: 60, g: 900, life: 0.5, size: rnd(5, 8), asp: 1.7, col: GORE, add: 0.05, floor: gy, bounce: 0 }); });
  mark('splat', o.x, gy, r * 1.7, { el: 'blood', dur: 3.5 }); flashLight(o.x, o.y, r * 2, pl.body, 0.6, 0.25);
  if (W.big && !o.quiet) shake(3 + W.tier * 2);
  return true;
}

// ------------------------------------------------------------------ poison
const toxRamp = (pl) => [mul(pl.body, 0.5), mul(pl.deep, 0.8), mul(pl.deep, 0.4)];
/** Bubbling Toxic Pool: a dark pool with a slow sheen, bubbles swelling and popping into rings and droplets, low wisps.
 *  A hero's pool has a soft edge and a meniscus of light on the near side; a monster's wears the hostile rim. */
export function poolZone(o, e, T) {
  if (o.style && o.style !== 'field') return null;
  const pl = pal(o.el), rx = o.rx, H = T.hostile, B = [], sd = rnd(100), RP = toxRamp(pl), dark = mul(pl.deep, 0.3);
  let acc = 0, cx = e.x, hw = rx, gy = e.y;
  return {
    tick(e2, dt) {
      const gp = groundAt(e2.x, e2.y - 10, 120), fit = gp ? onPlat(gp, e2.x, rx) : null; if (fit) { cx = fit[0]; hw = fit[1]; gy = gp.y; } else { cx = e2.x; hw = rx; gy = e2.y; }
      acc += dt * (2.5 + hw * 0.022);
      while (acc > 1) { acc--; if (B.length < 10) B.push({ x: rnd(-0.85, 0.85), t: 0, life: rnd(0.5, 1.1), s: rnd(10, 22) }); if (Math.random() < 0.45) puffs(cx + rnd(-hw, hw), gy - 14, 1, { size: 36, grow: 1.8, life: 1.4, speed: 14, ramp: RP, a: 0.34, add: 0.25, g: -10, fin: 0.25 }); }
      for (let i = B.length - 1; i >= 0; i--) { const b = B[i]; b.t += dt; if (b.t < b.life) continue; const bx = cx + b.x * hw;      // it pops: a ring and droplets
        G.parts.add({ shape: 'ringT', x: bx, y: gy - 5, life: 0.25, size: b.s, size2: b.s * 2.4, asp: 0.4, col: pl.core, a: 0.8 }); for (let k = 0; k < 2; k++) G.parts.add({ shape: 'drop', x: bx, y: gy - 6, vx: rnd(-60, 60), vy: -rnd(90, 200), g: 800, life: 0.45, size: rnd(3, 6), asp: 1.7, orient: true, col: pl.body, add: 0.35, floor: gy, bounce: 0 });
        B[i] = B[B.length - 1]; B.pop(); }
      if (o.heal && G.frame % 6 === 0) motes(cx + rnd(-hw, hw), gy - rnd(0, 40), 1, { r: 2, col: pl.hot, rise: 50, life: 1, size: 8 });
    },
    draw(rd, e2, fade) {
      const t = e2.t, pu = 0.8 + 0.2 * Math.sin(t * 2.1), w = hw * 2;
      spr(rd, S.glow, cx, gy - 18, w * 1.05, 76, 0, pl.deep, 0.2 * fade, 1);      // a low haze
      spr(rd, S.splat, cx, gy - 1, w * 1.12, 28, 0, dark, 0.92 * fade, 0);      // the pool: a soft organic edge
      spr(rd, S.splat, cx + Math.sin(t * 0.7) * 5, gy - 2, -w * 0.98, 18, 0, pl.deep, 0.65 * fade, 0.5);
      spr(rd, S.streak, cx + Math.sin(t * 0.5 + sd) * hw * 0.35, gy - 5, hw * 0.9, 5, 0, pl.core, 0.45 * fade * pu, 1);      // a slow sheen
      if (H) hostileEdge(rd, cx, gy, hw, fade, t); else spr(rd, S.streak, cx - hw * 0.05, gy - 1, w * 0.84, 4, 0, pl.hot, 0.42 * fade * pu, 1);      // the meniscus on the near side
      for (const b of B) { const q = b.t / b.life, s = b.s * (0.3 + 0.7 * q); spr(rd, S.bubble, cx + b.x * hw, gy - 4 - s * 0.35, s, s * 0.8, 0, pl.core, 0.85 * fade, 0.6); }
      light(cx, gy - 20, hw * 1.5, pl.body, 0.25 * fade);
    } };
}
/** Contagion Tendrils (Infest): green tendrils wriggle out from the cursed point to every foe the curse took. */
export function contagion(a, sk, info, T) {
  const pl = PAL.poison, r = 3.4 * 62 * ((sk.m && sk.m.r) ?? 1); let tg = info.target && a.enemyOf(info.target) ? info.target : null;
  if (!tg) { let bd = 700; for (const t of G.actors) if (a.enemyOf(t)) { const d = (t.x - a.x) * a.face; if (d > -40 && d < bd && Math.abs(t.cy - a.cy) < 300) { bd = d; tg = t; } } }
  if (!tg) return false;
  const x = tg.x, y = tg.cy, hosts = [];
  for (const t of G.actors) if (t !== tg && a.enemyOf(t) && hosts.length < 10) { const dx = (t.x - x) / r, dy = (t.cy - y) / (r * 0.6); if (dx * dx + dy * dy <= 1) hosts.push(t); }
  const gp = groundAt(x, y, 260), gy = gp ? gp.y : y + 40, sd = rnd(100), T0 = 0.2, P = hosts.map(() => new Float32Array(22)), RP = toxRamp(pl), body = mul(pl.body, 0.6);
  const taken = (h) => { puffs(h.x, h.cy, 2, { size: 34, grow: 1.7, life: 0.8, speed: 30, ramp: RP, a: 0.4, add: 0.25 }); G.parts.add({ shape: 'ringT', x: h.x, y: h.cy, life: 0.3, size: 16, size2: h.w * 1.1 + 30, col: pl.core, a: 0.8 }); };
  taken(tg);
  fx({ life: 0.9,
    tick(e) { if (e.t >= T0 && !e.arr) { e.arr = true; for (const h of hosts) if (!h.dead) taken(h); } },
    paint(rd, e, u) {
      const t = e.t, gr = Math.min(1, t / T0), al = u < 0.5 ? 1 : 1 - (u - 0.5) / 0.5;
      for (const s of [-1, 1]) spr(rd, S.splat, x + s * r * 0.5, gy - 1, r * s, 12, 0, pl.deep, 0.5 * al * gr, 0.3);      // the curse's reach: a blotchy edge on the floor
      under(rd, x, y, 34, 34, 0.45 * al, pl.dark); glow(rd, x, y, 24, pl.deep, 0.7 * al); spr(rd, S.arc, x, y, 40, 40, t * 7, pl.core, 0.7 * al, 1);
      for (let i = 0; i < hosts.length; i++) { const h = hosts[i], p = P[i], dx = h.x - x, dy = h.cy - y, L = Math.hypot(dx, dy); if (L < 20) continue; const nx = -dy / L, ny = dx / L, amp = Math.min(36, L * 0.22);
        for (let k = 0; k <= 10; k++) { const v = k / 10, bow = Math.sin(v * PI), off = (noise1(v * 3 + t * 2.2 + i * 7.3, sd) - 0.5) * 2 * amp * bow; p[k * 2] = x + dx * v + nx * off; p[k * 2 + 1] = y + dy * v + ny * off - bow * L * 0.08; }
        path(rd, p, 12, 5, INK, 0.45 * al, 0, S.soft, gr); path(rd, p, 8, 2.4, body, al, 0.3, S.line, gr); path(rd, p, 2.8, 1, pl.hot, 0.8 * al, 1, S.line, gr);
        if (gr >= 1) glow(rd, h.x, h.cy, 14, pl.body, 0.6 * al); }
    } });
  flashLight(x, y, 220, pl.body, 0.5, 0.3);
  return true;
}
/** Curl-noise Miasma: big lit puffs of plague smoke racing out along the floor both ways over a dark underbelly, the
 *  middle filling in, toxic glints, a low haze that lingers. */
export function miasma(o, e, T) {
  const pl = pal(o.el), W = T.W, x = o.x, y = o.y, r = o.r, ry = o.ry || r * 0.62, gp = groundAt(x, y, 260), gy = gp ? gp.y : y + ry * 0.6;
  const lit = [mul(pl.core, 0.8), pl.body, pl.deep, mul(pl.deep, 0.4)], belly = [[0.03, 0.07, 0.02], [0.05, 0.1, 0.03], [0.04, 0.08, 0.03]];
  for (const s of [-1, 1]) {
    puffs(x + s * 20, gy - 36, 6 * W.n, { dir: s > 0 ? -0.2 : PI + 0.2, arc: 0.7, speed: r * 3.3, drag: 3.3, size: r * 0.3, grow: 1.9, life: 1.1, ramp: lit, a: 0.38, add: 0.35, g: -8, fin: 0.08 });
    puffs(x + s * 20, gy - 14, 4 * W.n, { dir: s > 0 ? 0 : PI, arc: 0.3, speed: r * 3, drag: 3.3, size: r * 0.26, grow: 1.7, life: 1.3, ramp: belly, a: 0.6, add: 0, g: 0, fin: 0.1 });
  }
  after(0.12, () => puffs(x, gy - 40, 4 * W.n, { r: r * 0.3, flat: 0.3, speed: 30, size: r * 0.34, grow: 1.6, life: 1.3, ramp: lit, a: 0.3, add: 0.3, g: -14, fin: 0.25 }));
  motes(x, gy - 40, 8 * W.n, { r: r * 0.8, flat: 0.25, col: pl.hot, rise: 14, life: 1.2, size: 7, curl: 40 });
  for (let i = N(4 * W.n); i > 0; i--) G.parts.add({ shape: 'bubble', x: x + rnd(-r, r) * 0.7, y: gy - rnd(6, 50), vy: -rnd(20, 70), life: rnd(0.5, 1), size: rnd(6, 13), size2: rnd(14, 20), col: pl.core, a: 0.8, fin: 0.2 });
  fx({ life: 1.7, paint(rd, e2, u) {
    const t = e2.t, q = easeOut3(Math.min(1, t / 0.3)), a = Math.min(1, t * 5) * (1 - u);
    if (t < 0.34) spr(rd, S.shock, x, y, r * 2 * q, ry * 2 * q, 0, pl.core, 0.55 * (1 - t / 0.34), 1);
    spr(rd, S.splat, x, gy - 1, r * 1.9 * q, 14, 0, mul(pl.deep, 0.3), 0.6 * a, 0); spr(rd, S.glow, x, gy - 28, r * 2.1 * q, 96, 0, pl.deep, 0.28 * a, 1);
    light(x, gy - 30, r * 1.6, pl.body, 0.25 * a);
  } });
  flashLight(x, y, r * 2, pl.body, 0.55, 0.3);
  if (W.big && !o.quiet) shake(3 + W.tier * 2);
  if (W.ult && !o.quiet) shockwave(x, y, pl.core, 0.6);
  return true;
}
