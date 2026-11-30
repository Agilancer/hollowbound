// Spell effects: lightning and holy (after Velscour's src/gfx/spellfx_storm.js, rebuilt for a side view).
// See spellfx.js for the registry and the slots. Lightning: Thunderroot's Lichtenberg figure, the Storm Lattice, the
// Thunderhead, step-leader sky strikes, plasma Ball Lightning, the Static Field dome (every lightning nova), the braided
// Storm Lance, the forked Lightning Bolt, the Lightning Warp, storm fields / fences / cyclones. Holy: falling feathers,
// god rays on holy ground, the one gold wavefront of a holy nova, columns of light.
import { G, rnd, clamp, S, TAU, pal, PAL, spr, sprM, seg, glow, hot, dome, disc, under, flare, path, mix, ramp, WHITE, INK, fx, after, Ribbon,
  sparks, smoke, motes, dust, groundAt, onPlat, mark, boltFx, drawBolt, jag, seeded, light, flashLight, flash, hitStop, shake, shockwave, N,
  easeOut, easeOut3, lerp, sstep } from './kit.js';
import { defShape } from './shapes.js';
import { shockRing, pop, heroMark, explode, KIND } from './elem.js';

const LT = PAL.light, HO = PAL.holy, HOLD = [0.034, 0.017, 0.05];
const SLATE = [0.44, 0.48, 0.6], SLATE_D = [0.2, 0.22, 0.31];
const seedNow = () => (Math.random() * 1e6) | 0;
const floorAt = (x, y, reach = 260) => { const gp = groundAt(x, y, reach); return [gp ? gp.y : y + 46, gp]; };

// ------------------------------------------------------------------ textures
// three painted feathers (a curved quill, soft vanes of fine barbs fading to their edges, a split in the vane, down at the base)
[0.12, -0.16, 0.22].forEach((bend, v) => defShape('st_feather' + v, 24, 80, (x) => {
  const W = 24, H = 80; let sd = 77 + v * 131; const R = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  const at = (f) => [W / 2 + Math.sin(f * Math.PI * 0.85) * bend * W, H - 3 - f * (H - 6)], split = [R() < 0.5 ? -1 : 1, 0.4 + R() * 0.25];
  x.lineCap = 'round';
  for (let i = 0; i < 64; i++) {
    const f = 0.1 + (i / 64) * 0.88, [bx, by] = at(f), prof = Math.pow(Math.sin(Math.PI * Math.min(1, (f - 0.06) / 0.94)), 0.6) * (f > 0.85 ? 1 - (f - 0.85) * 3 : 1);
    for (const side of [-1, 1]) {
      if (side === split[0] && Math.abs(f - split[1]) < 0.025) continue;
      const len = W * 0.44 * prof * (side > 0 ? 1 : 0.78) * (0.85 + 0.3 * R()), sw = side === split[0] && f > split[1] ? 0.15 : 0, ex = bx + side * len * (0.8 - sw), ey = by - len * (0.6 + sw);
      const g = x.createLinearGradient(bx, by, ex, ey); g.addColorStop(0, 'rgba(255,251,240,0.97)'); g.addColorStop(0.65, 'rgba(255,241,210,0.7)'); g.addColorStop(1, 'rgba(255,224,160,0)');
      x.strokeStyle = g; x.lineWidth = 1.5; x.beginPath(); x.moveTo(bx, by); x.quadraticCurveTo(bx + side * len * 0.55, by - len * 0.12, ex, ey); x.stroke();
    }
  }
  for (let i = 0; i < 10; i++) { const f = 0.04 + R() * 0.1, [bx, by] = at(f), side = R() < 0.5 ? -1 : 1; x.strokeStyle = 'rgba(255,246,228,0.5)'; x.lineWidth = 1; x.beginPath(); x.moveTo(bx, by); x.quadraticCurveTo(bx + side * 5, by - 2, bx + side * (5 + R() * 4), by - 6 - R() * 4); x.stroke(); }
  x.strokeStyle = 'rgba(190,140,60,0.95)'; x.lineWidth = 1.6; x.beginPath(); for (let i = 0; i <= 20; i++) { const [px, py] = at(i / 20); if (i) x.lineTo(px, py); else x.moveTo(px, py); } x.stroke();
}));
// a shaft of light: soft at the sides, nothing at the top, strongest a quarter down, thinning toward the floor
defShape('st_shaft', 32, 128, (g) => {
  const v = g.createLinearGradient(0, 0, 0, 128); v.addColorStop(0, 'rgba(255,255,255,0)'); v.addColorStop(0.25, 'rgba(255,255,255,0.9)'); v.addColorStop(1, 'rgba(255,255,255,0.3)'); g.fillStyle = v; g.fillRect(0, 0, 32, 128);
  g.globalCompositeOperation = 'destination-in'; const h = g.createLinearGradient(0, 0, 32, 0); h.addColorStop(0, 'rgba(0,0,0,0)'); h.addColorStop(0.5, '#000'); h.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = h; g.fillRect(0, 0, 32, 128);
});

// ------------------------------------------------------------------ shared pieces
/** a path given relative to (ox, oy) */
function pathAt(rd, p, ox, oy, w0, w1, col, a, sh = S.line) { const n = p.length / 2 - 1; for (let i = 0; i < n; i++) seg(rd, sh, ox + p[i * 2], oy + p[i * 2 + 1], ox + p[i * 2 + 2], oy + p[i * 2 + 3], lerp(w0, w1, i / n), col, a, 1, 1); }
const arc3 = (rd, p, pl, a, w = 1) => { path(rd, p, 9 * w, 4 * w, pl.deep, 0.45 * a, 1, S.soft); path(rd, p, 3 * w, 1.2 * w, pl.body, a, 1); path(rd, p, 1.1 * w, 0.5 * w, WHITE, a, 1); };
/** A forked bolt on coarse joints (a long sky bolt stays within the sprite budget). o: { forks, rough, min, spread, reach } */
function mkBolt(x0, y0, x1, y1, R, o = {}) {
  const trunk = jag(x0, y0, x1, y1, o.rough ?? 0.16, R, o.min ?? 34), br = [], m = trunk.length / 2, len = Math.hypot(x1 - x0, y1 - y0), base = Math.atan2(y1 - y0, x1 - x0);
  for (let k = o.forks ?? 3; k > 0 && m > 3; k--) { const i = clamp(Math.floor(m * (0.12 + 0.62 * R())), 1, m - 2), bx = trunk[i * 2], by = trunk[i * 2 + 1], a = base + (R() < 0.5 ? -1 : 1) * (0.3 + R() * (o.spread ?? 0.6)), L = len * (o.reach ?? 0.3) * (0.4 + R() * 0.6); br.push(jag(bx, by, bx + Math.cos(a) * L, by + Math.sin(a) * L, 0.3, R, 20)); }
  return { trunk, br };
}
/** The canonical bolt as one stroke a -> b: re-jagged on 2-1-3 frame holds, branches fading first, the trunk eroding into motes. */
function strikeBolt(x0, y0, x1, y1, o = {}) {
  const pl = o.pl || LT, life = o.life ?? 0.32, w = o.w ?? 4, seed0 = seedNow(); let b = null, hold = 0, hi = 0, gen = 0;
  return fx({ t: -(o.delay || 0), life, layer: o.layer,
    tick(e, dt) { hold -= dt; if (hold <= 0 || !b) { hold = HOLD[hi++ % 3]; b = mkBolt(x0, y0, x1, y1, seeded(seed0 + gen++ * 7919), o); }
      if (e.t > life * 0.6 && !e.er) { e.er = true; const t = b.trunk; for (let i = 2; i < t.length - 2; i += 2) if (Math.random() < 0.5) G.parts.add({ shape: 'mote', x: t[i], y: t[i + 1], vx: rnd(-20, 20), vy: rnd(-30, 20), life: rnd(0.2, 0.45), size: rnd(4, 8), size2: 1, col: pl.body }); } },
    paint(rd, e, u) { if (!b) return; const k = u < 0.5 ? 1 : 1 - (u - 0.5) * 2; drawBolt(rd, b, pl.body, { a: k * (o.a ?? 1), w: w * (u < 0.2 ? 1.3 : 1), br: Math.max(0, 1 - u * 2.4), deep: pl.deep, core: o.core }); } });
}
/** two frames of a small arc a -> b (plasma zaps) */
function zap(x0, y0, x1, y1, floor) {
  const p = jag(x0, y0, x1, y1, 0.25, Math.random, 16);
  fx({ life: 0.07, paint(rd) { arc3(rd, p, LT, 1); glow(rd, x1, y1, 10, LT.core, 0.9); } });
  sparks(x1, y1, 2, { col: LT.core, cool: LT.deep, speed: 200, life: 0.3, floor }); flashLight(x1, y1, 110, LT.body, 0.5, 0.1);
}
/** the flash disc a strike leaves on the floor: two frames of white, then the colour, thin and wide */
const floorFlash = (x, gy, r, pl) => fx({ life: 0.2, paint(rd, e, u) { const q = 0.5 + 0.5 * easeOut(u); spr(rd, S.glow, x, gy - 2, r * 2.1 * q, 34, 0, u < 0.2 ? pl.hot : pl.body, (1 - u) * 0.8, 1); spr(rd, S.streak, x, gy - 3, r * 2.3 * q, 10, 0, pl.core, 1 - u, 1); } });
/** a cruciform flare: a deep gold band with a bright line in it, level and (shorter) upright, diagonal spikes, a pinpoint */
function crossDraw(rd, x, y, r, a, pl = HO) {
  under(rd, x, y, r * 0.7, r * 0.5, 0.25 * a, pl.dark);
  spr(rd, S.streak, x, y, r * 2.5, r * 0.22, 0, pl.deep, a, 1); spr(rd, S.streak, x, y, r * 2.3, r * 0.07, 0, pl.core, a, 1);
  spr(rd, S.streak, x, y, r * 1.6, r * 0.18, Math.PI / 2, pl.deep, a, 1); spr(rd, S.streak, x, y, r * 1.5, r * 0.06, Math.PI / 2, pl.core, a, 1);
  for (const d of [0.785, -0.785]) spr(rd, S.streak, x, y, r * 1.1, r * 0.05, d, pl.body, a * 0.8, 1);
}
const crossFx = (x, y, r, life = 0.26, pl = HO) => fx({ life, paint(rd, e, u) { crossDraw(rd, x, y, r * (0.6 + 0.5 * easeOut(u)), (1 - u) * (1 - u), pl); if (u < 0.3) glow(rd, x, y, r * 0.2, pl.hot, 1 - u * 3.3); } });

// ------------------------------------------------------------------ the Lichtenberg figure (Thunderroot, the Thunderhead's spread)
const COOL = [[0.97, 0.99, 1], [0.55, 0.92, 1], [0.34, 0.6, 1], [0.52, 0.36, 0.96], [0.42, 0.44, 0.58]];      // near-white -> cyan -> blue -> violet -> a steel thread
/** A discharge tree crawling along the foothold from (x0, gy) toward dir: a trunk shedding side branches that rise ever
 *  further, and twigs. Pieces { p, t0, w } are born as the head passes (dur seconds to run len). */
function figure(x0, gy, dir, len, dur, R, k = 1) {
  const P = []; let px = x0, py = gy - 5, d = 0; P.end = x0;
  while (d < len) {
    d += 26; const x = x0 + dir * d, gp = groundAt(x, gy, 120); if (!gp || Math.abs(gp.y - gy) > 90 || x < 30 || x > G.map.geo.w - 30) break;
    const ny = gp.y - 4 - R() * 7, u = d / len, t0 = u * dur;
    P.push({ p: [px, py, (px + x) / 2 + (R() - 0.5) * 6, (py + ny) / 2 - R() * 7, x, ny], t0, w: 3.6 * k * (1 - 0.45 * u), trunk: true });
    if (R() < 0.4 + 0.25 * u) {
      const L = (36 + 130 * u) * (0.5 + R() * 0.7) * k, a = -(0.22 + 0.3 * R() + 0.7 * u * R()), b = jag(x, ny, x + Math.cos(a) * L * dir, ny + Math.sin(a) * L, 0.3, R, 20);
      P.push({ p: b, t0: t0 + 0.02, w: 2.3 * k });
      if (R() < 0.65 && b.length >= 6) { const j = ((b.length / 2) >> 1) * 2, a2 = a + (R() - 0.5) * 1.5, L2 = L * 0.45; P.push({ p: jag(b[j], b[j + 1], b[j] + Math.cos(a2) * L2 * dir, b[j + 1] + Math.sin(a2) * L2, 0.3, R, 14), t0: t0 + 0.05, w: 1.4 * k }); }
    }
    px = x; py = ny; P.end = x;
  }
  return P;
}
function drawFigure(rd, P, t, fade, life) {
  let hx = null, hy = 0;
  for (const q of P) {
    const age = t - q.t0; if (age <= 0) continue;
    const k = Math.min(1, age / life), fr = Math.min(1, age / 0.05), thin = 1 - 0.62 * k, a = fade * (1 - 0.55 * k * k) * (age < 0.25 ? 0.82 + 0.18 * Math.sin(t * 70 + q.t0 * 90) : 1);
    if (q.trunk) { path(rd, q.p, 6, 6, INK, 0.5 * fade, 0, S.soft, fr); if (age < 0.07) { hx = q.p[4]; hy = q.p[5]; } }
    if (age < 0.3) path(rd, q.p, q.w * 6, q.w * 2.6, LT.deep, 0.5 * a * (1 - age / 0.3), 1, S.soft, fr, 2);
    path(rd, q.p, q.w * 1.5 * thin, q.w * 0.6 * thin, ramp(COOL, Math.pow(k, 0.55)), a, 1, S.line, fr);
    if (age < 0.12) path(rd, q.p, q.w * 0.6, q.w * 0.3, WHITE, a, 1, S.line, fr);
  }
  if (hx != null) hot(rd, hx, hy, 15, LT.body, fade);
}
/** Thunderroot: asked by skillrun's KIND.beam (m.root). st: { f, len, y0, muzzle: [x, y] } -> { draw(rd, t) }, t 0..0.9 */
function rootLook(a, sk, st) {
  const f = st.f, x0 = a.x, [gy] = floorAt(x0, st.y0, 120), seed = seedNow(), P = figure(x0 + f * 10, gy, f, st.len, 0.45, seeded(seed), 1 + 0.12 * Math.min(2, sk.row || 0)), [mx, my] = st.muzzle, span = Math.abs(P.end - x0);
  after(0.22, () => mark('burn', (x0 + P.end) / 2, gy, span, { el: 'light', dur: 3 }));
  fx({ life: 0.5, tick(e) { if (G.frame % 3 === 0) { const x = x0 + f * Math.min(span, e.t / 0.45 * st.len); sparks(x, gy - 5, 1, { col: LT.core, cool: LT.deep, speed: 220, life: 0.3, floor: gy, dir: -Math.PI / 2, arc: 2.4 }); } } });
  return { draw(rd, t) {
    const fade = Math.min(1, (0.9 - t) * 4);
    if (t < 0.16) { const p = jag(mx, my, x0 + f * 10, gy - 5, 0.2, seeded(seed + Math.floor(t / 0.034) * 17), 14), k = 1 - t / 0.16; arc3(rd, p, LT, k, 0.8); hot(rd, x0 + f * 10, gy - 5, 16, LT.body, k); }      // the one vertical part: staff to floor
    drawFigure(rd, P, t, fade, 0.85);
    light(x0 + f * Math.min(span, t / 0.45 * st.len), gy - 30, 220, LT.body, 0.6 * fade);
  } };
}

// ------------------------------------------------------------------ Storm Lattice
const LAT = { t: -9, cast: -9, frame: -1, i: 0, nodes: [] };
function latLink(A, B, delay) {
  const fresh = (p) => { for (const q of LAT.nodes) if (Math.abs(q[0] - p[0]) + Math.abs(q[1] - p[1]) < 12) return false; LAT.nodes.push(p); return true; };
  const nA = fresh(A), nB = fresh(B), len = Math.hypot(B[0] - A[0], B[1] - A[1]), ang = Math.atan2(B[1] - A[1], B[0] - A[0]), ph = Math.random(), seed = seedNow(); let pts = null, hold = 0;
  if (nB) flashLight(B[0], B[1], 130, LT.body, 0.45, 0.22);
  fx({ t: -delay, life: 0.37,
    tick(e, dt) { hold -= dt; if (hold <= 0 || !pts) { hold = rnd(0.035, 0.06); pts = jag(A[0], A[1], B[0], B[1], 0.1, Math.random, Math.max(22, len / 9)); } },
    paint(rd, e, u) {
      if (!pts) return; const a = Math.min(1, e.t / 0.03) * (u < 0.72 ? 1 : (1 - u) / 0.28), n = pts.length / 2 - 1, m = Math.min(n, Math.ceil(n * Math.min(1, e.t / 0.05)));
      for (let i = 0; i < m; i++) {      // each link thins to nothing at its nodes; a pale core only mid-span
        const v = (i + 0.5) / n, pr = 0.16 + 0.84 * Math.sin(Math.PI * v), x0 = pts[i * 2], y0 = pts[i * 2 + 1], x1 = pts[i * 2 + 2], y1 = pts[i * 2 + 3];
        seg(rd, S.soft, x0, y0, x1, y1, 4 * pr + 1, INK, 0.3 * a, 0, 1); seg(rd, S.soft, x0, y0, x1, y1, 13 * pr, LT.deep, 0.42 * a, 1, 2);
        seg(rd, S.line, x0, y0, x1, y1, 3.8 * pr, LT.body, a, 1, 1); if (pr > 0.72) seg(rd, S.line, x0, y0, x1, y1, 1.5 * pr, LT.core, a * (pr - 0.72) * 3.5, 1, 1);
      }
      for (let k = 0; k < 2; k++) { const v = (e.t * 2.6 + k * 0.5 + ph) % 1; spr(rd, S.streak, lerp(A[0], B[0], v), lerp(A[1], B[1], v), 44, 7, ang, LT.cyan, 0.85 * a * Math.sin(Math.PI * v), 1); }      // pulses running along it
      const R = seeded(seed + Math.floor(e.t / 0.04) * 29);
      for (const [p, on] of [[A, nA], [B, nB]]) { if (!on) continue; glow(rd, p[0], p[1], 14, LT.deep, 0.55 * a); for (let k = 0; k < 2; k++) { const an = R() * TAU, d = 12 + R() * 12, q = jag(p[0], p[1], p[0] + Math.cos(an) * d, p[1] + Math.sin(an) * d, 0.4, R, 7); path(rd, q, 2, 0.8, LT.cyan, a, 1); } }
    } });
}
function latticeChain(pts) {
  if (G.time - LAT.t > 0.6) LAT.cast = G.time; LAT.t = G.time;
  if (LAT.frame !== G.frame) { LAT.frame = G.frame; LAT.i = 0; LAT.nodes.length = 0; }
  for (let i = 0; i < pts.length - 1; i++) latLink(pts[i], pts[i + 1], G.time - LAT.cast < 0.05 ? LAT.i++ * 0.04 : 0);      // it snaps in link by link
  return true;
}

// ------------------------------------------------------------------ Thunderhead
// the cumulus: [dx, dy, w, h, sky light 0..1, the side it drifts to when it breaks up]
const CLOUD = [[0, -36, 340, 172, 0.5, 0], [-150, -6, 240, 122, 0.72, -1], [152, -10, 250, 126, 0.66, 1], [-62, 18, 262, 112, 1, -1], [84, 22, 232, 104, 0.9, 1]];
function thSetup(o, e) { const [gy, gp] = floorAt(o.x, o.y); return (e._th = { gy, gp, cy: gy - 290, k: clamp(o.r / 250, 0.7, 1.15), fl: [0.3, 0.55, 0.78].map((u) => ({ u: u + rnd(-0.04, 0.04), x: rnd(-0.6, 0.6), seed: seedNow() })) }); }
function drawCloud(rd, x, st, g, a, t, spread) {
  for (let i = 0; i < CLOUD.length; i++) {
    const c = CLOUD[i], k = st.k, s = 0.85 + 0.15 * g, cx = x + (c[0] * (1 + (1 - g) * 0.9) + c[5] * spread) * k + Math.sin(t * 0.7 + i * 1.9) * 5, cy = st.cy + c[1] * k + Math.sin(t * 0.9 + i) * 3 - spread * 0.12 * (i % 2 ? 1 : -0.5);
    spr(rd, S.cloud, cx, cy, c[2] * k * s * (i % 2 ? -1 : 1), c[3] * k * s, 0, mix(SLATE_D, SLATE, c[4]), a * 0.94, 0);
  }
}
function thTele(o, e, T) {
  if (o.aftershock) return { draw() {} };
  const st = thSetup(o, e), x = o.x, gy = st.gy, fit = st.gp ? onPlat(st.gp, x, o.r) : null, D = o.delay || 1.1, lead = jag(x, st.cy + 40 * st.k, x + rnd(-30, 30), gy - 90, 0.2, Math.random, 26); let acc = 0;
  return {
    tick(e2, dt, u) { if (u < 0.15) return; acc += dt * 44; while (acc > 1) { acc--; G.parts.add({ shape: 'taper', x: x + rnd(-1, 1) * o.r * 0.8, y: st.cy + 34 * st.k, vx: -70, vy: 780, life: 0.37, size: 17, asp: 0.1, orient: true, rot: 1.66, col: [0.6, 0.7, 0.92], a: 0.42, add: 0.7, floor: gy, bounce: 0 }); } },      // drizzle
    draw(rd, e2, u) {
      const g = sstep(u / 0.32), t = u * D;
      if (fit) { under(rd, fit[0], gy + 3, fit[1] * (0.5 + 0.5 * g), 11, 0.42 * g); heroMark(rd, fit[0], gy, fit[1], LT, u, t); spr(rd, S.streak, fit[0], gy - 1, fit[1] * 2 * u, 4, 0, LT.deep, 0.6, 1); }      // its shadow, and the ring of the radius filling toward the strike
      drawCloud(rd, x, st, g, g, t, 0);
      for (const f of st.fl) {      // sheet lightning: a region of the cloud lit from inside, an intra-cloud bolt, the floor lit below
        const d = (u - f.u) * D; if (d < 0 || d > 0.11) continue; const k = (1 - d / 0.11) * (0.7 + 0.3 * Math.sin(d * 190)), fx0 = x + f.x * 150 * st.k, R = seeded(f.seed + Math.floor(d / 0.034) * 13);
        spr(rd, S.glow, fx0, st.cy + 4, 250 * st.k, 120 * st.k, 0, LT.deep, 0.75 * k, 1); spr(rd, S.glow, fx0, st.cy + 10, 110 * st.k, 54 * st.k, 0, LT.core, 0.5 * k, 1);
        const p = jag(fx0 - 70 * st.k, st.cy - 8 + R() * 20, fx0 + 80 * st.k, st.cy + 26 - R() * 20, 0.3, R, 18); path(rd, p, 2.6, 1, LT.core, k, 1); path(rd, p, 1, 0.4, WHITE, k, 1);
        light(fx0, st.cy, 300, LT.body, 0.6 * k); light(x, gy - 40, o.r * 1.6, LT.body, 0.5 * k);
      }
      if (u > 0.84) { const k = (u - 0.84) / 0.16; spr(rd, S.glow, x, st.cy + 40 * st.k, 210 * st.k, 64 * st.k, 0, LT.deep, 0.65 * k, 1); path(rd, lead, 5, 3, LT.deep, 0.4 * k, 1, S.soft, k); path(rd, lead, 1.6, 0.8, LT.body, 0.7, 1, S.line, Math.ceil(k * 5) / 5); }      // the belly charges, a leader feels down
    } };
}
function thBlast(o, e, T) {
  const x = o.x, W = T.W, r = o.r;
  if (o.aftershock) { const [gy] = floorAt(x, o.y); sparks(x, gy - 5, 5, { col: LT.core, cool: LT.deep, speed: 300, life: 0.4, floor: gy }); strikeBolt(x + rnd(-40, 40), gy - 300, x, gy, { w: 2.4, forks: 1, life: 0.18 }); return true; }
  const st = e._th || thSetup(o, e), gy = st.gy, by = st.cy + 44 * st.k;
  fx({ life: 1.3,      // the underside blazes, the cloud breaks up
    tick(e2) { if (!e2.sm && e2.t > 0.12) { e2.sm = true; smoke(x, st.cy, 6, { r: 150 * st.k, flat: 0.25, size: 90, grow: 1.6, life: 1.4, rise: 30, speed: 70, col: SLATE_D, a: 0.5, front: true }); } },
    paint(rd, e2, u) { drawCloud(rd, x, st, 1, 1 - sstep((u - 0.12) / 0.88), 1.1 + e2.t, easeOut(u) * 140); const bz = Math.max(0, 1 - e2.t / 0.32); if (bz > 0) { spr(rd, S.glow, x, by - 12, 430 * st.k, 130 * st.k, 0, LT.deep, 0.75 * bz, 1); spr(rd, S.glow, x, by, 190 * st.k, 56 * st.k, 0, LT.core, 0.7 * bz * bz, 1); light(x, by, 440, LT.body, 0.8 * bz); } } });
  strikeBolt(x + rnd(-14, 14), by, x, gy, { w: 7.5 * W.k, forks: 5, reach: 0.55, spread: 0.9, life: 0.46, rough: 0.2, min: 26 });      // ONE great forked strike from its belly
  strikeBolt(x + rnd(-50, 50), by, x + rnd(-80, 80), gy, { w: 2.8 * W.k, forks: 2, life: 0.2, delay: 0.08, min: 30 });
  pop(x, gy - 30, r * 0.36, LT.hot, 0.5, 0.05); floorFlash(x, gy, r, LT);
  shockRing(x, gy - 4, r, r * 0.15, LT.core, { delay: 0.1, life: 0.3 });
  fx({ t: -0.06, life: 0.34, paint(rd, e2, u) { const q = 0.3 + 0.7 * easeOut3(u); dome(rd, x, gy, r * q, (o.ry || r * 0.7) * 0.75 * q, LT.body, 0.5 * (1 - u) * (1 - u)); } });
  const R = seeded(seedNow()), FL = figure(x, gy, -1, r * 0.96, 0.2, R, 1.15), FR = figure(x, gy, 1, r * 0.96, 0.2, R, 1.15);      // the Lichtenberg spread along the floor
  fx({ life: 1.05, paint(rd, e2, u) { const fade = Math.min(1, (1 - u) * 3); drawFigure(rd, FL, e2.t, fade, 0.95); drawFigure(rd, FR, e2.t, fade, 0.95); } });
  sparks(x, gy - 8, 16 * W.n, { col: LT.core, cool: LT.deep, speed: 540, life: 0.6, floor: gy, g: 1100, arc: 2.7 });
  after(0.16, () => smoke(x, gy - 20, 5 * W.n, { r: 50, size: 60, life: 1.6, rise: 60, a: 0.4 }));
  dust(x, gy, 6, 0, { speed: 260, size: 30, a: 0.3 }); mark('burn', x, gy, r * 1.5, { el: 'light', dur: 4 });
  flashLight(x, gy - 60, r * 3, LT.body, 1, 0.4); flashLight(x, st.cy, 520, LT.body, 0.8, 0.3);
  shake(8); shockwave(x, gy - 30, LT.core, 0.8); if (T.mine) { hitStop(0.05); flash(0.12, LT.core); }
  return true;
}

// ------------------------------------------------------------------ step-leader sky strikes (every `strike` with fx 'lightning'; holy in gold)
const skyPal = (el) => (KIND(el) === 'holy' ? HO : KIND(el) === 'light' ? LT : pal(el));
function skySetup(o, e) { const [gy] = floorAt(o.x, o.y, 300); return (e._sky = { gy, top: gy - 640, sx: o.x + rnd(-90, 90) }); }
function skyTele(o, e, T) {
  if (T.role !== 'strike' || T.hostile) return null;
  const pl = skyPal(T.el), st = skySetup(o, e), R = seeded(seedNow()), L = [0, 1].map((i) => jag(st.sx + i * rnd(-60, 60), st.top, o.x + rnd(-36, 36), st.gy - rnd(70, 170), 0.22, R, 30));
  return { draw(rd, e2) {      // faint leaders feel their way down in steps
    const k = clamp(1 + e2.t / 0.3, 0, 1); if (k <= 0) return; const ks = Math.ceil(k * 6) / 6;
    for (const p of L) { const n = p.length / 2 - 1, i = Math.min(n, Math.ceil(n * ks)); path(rd, p, 5, 3, pl.deep, 0.35 * k, 1, S.soft, ks); path(rd, p, 1.7, 0.9, pl.body, 0.65, 1, S.line, ks); glow(rd, p[i * 2], p[i * 2 + 1], 7, pl.core, 0.8); }
    spr(rd, S.streak, o.x, st.gy - 2, o.r * 1.7 * k, 6, 0, pl.deep, 0.5 * k, 1);
  } };
}
function skyBlast(o, e, T) {
  if (T.role !== 'strike' || T.hostile) return null;
  const holy = KIND(T.el) === 'holy', pl = skyPal(T.el), st = e._sky || skySetup(o, e), x = o.x, gy = st.gy, W = T.W, big = !!o.big;
  strikeBolt(st.sx, st.top, x, gy, { pl, w: (big ? 5.2 : 4) * W.k, forks: big ? 4 : 3, life: 0.3, core: holy ? HO.hot : WHITE });      // the return stroke
  floorFlash(x, gy, o.r * 1.05, pl); shockRing(x, gy - 3, o.r * 1.15, o.r * 0.2, pl.core, { delay: 0.09, life: 0.24 });
  sparks(x, gy - 6, 7 * W.n, { col: pl.core, cool: pl.deep, speed: 380, life: 0.5, floor: gy, g: 1100, arc: 2.6 });
  after(0.14, () => smoke(x, gy - 16, 2, { r: 16, size: 40, life: 1.1, rise: 50, a: 0.35 }));
  mark('burn', x, gy, o.r * 1.5, { el: holy ? 'holy' : 'light', dur: 2.6 });
  flashLight(x, gy - 50, 360, pl.body, 1, 0.24); flashLight(x, gy - 330, 320, pl.body, 0.6, 0.16);
  if (holy) {      // Fist of the Heavens: a cross flare where it lands, and crosses thrown out across the floor
    crossFx(x, gy - 46, 62 * W.k, 0.3);
    for (const s of [-1, 1]) fx({ t: -0.04, life: 0.42, paint(rd, e2, u) { crossDraw(rd, x + s * (30 + 170 * easeOut(u)), gy - 18, 24 * (1 - 0.4 * u), (1 - u) * (1 - u)); } });
    motes(x, gy - 30, 4 * W.n, { r: 30, col: HO.core, rise: 110, life: 0.8, size: 10 });
  }
  if (big) { shake(4 + W.tier); if (W.ult && T.mine) flash(0.08, pl.core); }
  return true;
}

// ------------------------------------------------------------------ plasma (Ball Lightning)
function plasmaProj(o, e, T) {
  const rb = new Ribbon(10), W = T.W, ow = T.owner; let arcs = null, hold = 0, zt = 0.08;
  return {
    tick(e2, dt) {
      rb.push(dt, e2.x, e2.y); hold -= dt; const r = 26 * e2.size * W.k;
      if (hold <= 0 || !arcs) { hold = rnd(0.03, 0.06); arcs = []; for (let i = 0; i < 5; i++) { const a = rnd(TAU), d = r * rnd(0.65, 1.1); arcs.push(jag(0, 0, Math.cos(a) * d, Math.sin(a) * d, 0.42, Math.random, 9)); } }
      if ((zt -= dt) <= 0) {      // every 0.2 s it zaps up to three foes near it for two frames, or the floor
        zt = 0.2; let n = 0;
        if (ow && ow.enemyOf) for (const t of G.actors) { if (n >= 3) break; if (!ow.enemyOf(t)) continue; const d = Math.hypot(t.x - e2.x, t.cy - e2.y); if (d < 130 * W.k && d > 24) { zap(e2.x, e2.y, t.x + rnd(-8, 8), t.cy - t.h * rnd(-0.2, 0.3), t.y); n++; } }
        if (!n) { const gp = groundAt(e2.x, e2.y, 230); if (gp) zap(e2.x, e2.y, e2.x + rnd(-44, 44), gp.y, gp.y); }
      } },
    draw(rd, e2) {
      const s = e2.size * W.k, r = 26 * s, br = 1 + 0.1 * Math.sin(e2.t * 9), x = e2.x, y = e2.y;
      rb.draw(rd, x, y, 26 * s, LT.deep, 0.5); rb.draw(rd, x, y, 8 * s, LT.body, 0.6);
      under(rd, x, y, r * 1.25, r * 1.25, 0.55, LT.dark); glow(rd, x, y, r * 1.55 * br, LT.deep, 0.8); glow(rd, x, y, r * 0.85 * br, [0.22, 0.38, 1], 0.6);
      spr(rd, S.arc, x, y, r * 2, r * 2, e2.rot * 0.6, LT.body, 0.55, 1); spr(rd, S.arc, x, y, r * 1.5, r * 1.5, -e2.rot, LT.violet, 0.5, 1);
      if (arcs) arcs.forEach((p, i) => { pathAt(rd, p, x, y, 3 * s, 0.8, i % 2 ? LT.cyan : LT.body, 1); pathAt(rd, p, x, y, 1.1 * s, 0.4, WHITE, 0.9); });
      glow(rd, x, y, 5 * s, WHITE, 1); light(x, y, 230 * s, LT.body, 0.75);
    },
    hit(e2, t) { sparks(e2.x, e2.y, 4, { col: LT.core, cool: LT.deep, speed: 300, life: 0.35, floor: t.y }); },
    end(e2) { explode(e2.x, e2.y, 44 * e2.size * W.k, 'light', { ...W, n: W.n * 0.6, big: false, ult: false }, { air: true, quiet: true }); } };
}

// ------------------------------------------------------------------ novas: the static dome (lightning), one gold wavefront (holy)
function stormNova(o, e, T) {
  const pl = LT, x = o.x, [gy, gp] = floorAt(x, o.y, 200), W = T.W, r = o.r, H = Math.min((o.ry || r * 0.62) * 0.85, 175 * W.k), n = 6 + 2 * W.tier, seed = seedNow(), fit = (gp && onPlat(gp, x, r)) || [x, r];
  let arcs = null, hold = 0, gen = 0, q = 0.35;
  fx({ life: 0.55,
    tick(e2, dt) {
      q = 0.35 + 0.65 * easeOut3(Math.min(1, e2.t / 0.16)); hold -= dt; if (hold > 0 && arcs) return;
      hold = HOLD[gen % 3]; const R = seeded(seed + gen++ * 131); arcs = [];      // arcs climb from the floor rim to the crown, re-struck on holds
      for (let i = 0; i < n; i++) { const s = i % 2 ? 1 : -1, c0 = 0.86 + 0.14 * R(), th1 = Math.PI / 2 * (i < 2 ? 1 : 0.35 + 0.65 * R()), m = 6, p = []; for (let j = 0; j <= m; j++) { const th = th1 * j / m, jt = j && j < m ? 1 : 0; p.push(x + s * r * q * c0 * Math.cos(th) + (R() - 0.5) * 18 * jt, gy - 3 - H * q * Math.sin(th) + (R() - 0.5) * 16 * jt); } arcs.push(p); }
      for (let i = 0; i < 3; i++) { const fx0 = fit[0] + (R() * 2 - 1) * fit[1] * q, d = (R() - 0.5) * 90; arcs.push(jag(fx0, gy - 3, clamp(fx0 + d, fit[0] - fit[1], fit[0] + fit[1]), gy - 4 - R() * 26, 0.4, R, 12)); }      // and crackle along the floor rim
    },
    paint(rd, e2, u) {
      const a = u < 0.55 ? 1 : 1 - (u - 0.55) / 0.45;
      spr(rd, S.streak, fit[0], gy - 2, fit[1] * 2.1 * q, 8, 0, pl.deep, 0.8 * a, 1); spr(rd, S.streak, fit[0], gy - 2, fit[1] * 2 * q, 3, 0, pl.core, 0.7 * a, 1);
      if (arcs) for (const p of arcs) arc3(rd, p, pl, a);
      flare(rd, x, gy - 3 - H * q, 24 * W.k, pl.core, a * (0.6 + 0.4 * Math.sin(e2.t * 80)), e2.t * 3);
      for (const s of [-1, 1]) hot(rd, x + s * r * q, gy - 4, 12, pl.body, a);
      light(x, gy - H * 0.5, r * 2, pl.body, 0.5 * a);
    } });
  after(0.14, () => { for (const s of [-1, 1]) sparks(x + s * r, gy - 5, 4 * W.n, { col: pl.core, cool: pl.deep, speed: 300, life: 0.45, floor: gy, dir: -Math.PI / 2 + s * 0.6, arc: 1.8 }); });
  mark('burn', x, gy, r * 1.6, { el: 'light', dur: 2.6 }); flashLight(x, gy - 40, r * 2.2, pl.body, 0.8, 0.25);
  if (W.ult && !o.quiet) { strikeBolt(x + rnd(-60, 60), gy - 640, x, gy - H, { w: 4.5 * W.k, forks: 3, life: 0.26 }); shockwave(x, gy - 40, pl.core, 0.7); }
  if (W.big && !o.quiet) shake(3 + W.tier);
  return true;
}
function holyNova(o, e, T) {
  const pl = HO, x = o.x, [gy] = floorAt(x, o.y, 200), W = T.W, r = o.r, H = Math.min((o.ry || r * 0.62) * 0.8, 155 * W.k);
  fx({ life: 0.5, paint(rd, e2, u) {      // two fronts racing along the floor under one gold arc
    const q = 0.25 + 0.75 * easeOut3(Math.min(1, u / 0.6)), a = (1 - u) * (1 - u * 0.5);
    spr(rd, S.dome, x, gy - H * q * 0.48, r * 1.94 * q, H * q * 0.96, 0, INK, 0.3 * a, 0);
    dome(rd, x, gy, r * q, H * q, pl.body, 0.85 * a); dome(rd, x, gy, r * q * 0.88, H * q * 0.88, pl.deep, 0.3 * a);
    spr(rd, S.streak, x, gy - 2, r * 2.2 * q, 9, 0, pl.deep, 0.9 * a, 1); spr(rd, S.streak, x, gy - 2, r * 2.1 * q, 3.5, 0, pl.core, a, 1);
    for (const s of [-1, 1]) { const fx0 = x + s * r * q; spr(rd, S.streak, fx0, gy - H * 0.2, H * 0.7, 9, Math.PI / 2, pl.body, 0.8 * a, 1); hot(rd, fx0, gy - 6, 14, pl.body, a, pl.hot); }
    light(x, gy - 40, r * 2.2 * q, pl.body, 0.6 * a);
  } });
  motes(x, gy - 8, 10 * W.n, { r: r * 0.8, flat: 0.06, col: pl.core, rise: 90, life: 1, size: 9 });
  if (W.big) mark('glyph', x, gy, r * 1.5, { el: 'holy', dur: 2.4 });
  flashLight(x, gy - 40, r * 2.2, pl.body, 0.8, 0.3); if (W.big && !o.quiet) shake(3 + W.tier);
  return true;
}
const noteFx = (f) => /^n_|note/.test(f || '');

// ------------------------------------------------------------------ holy pillars (aoe fx 'pillar'): a real column of light with a base burst
function pillarTele(o, e, T) {
  if (T.hostile) return null; if (o.aftershock) return { draw() {} };
  const pl = pal(T.el), [gy, gp] = floorAt(o.x, o.y), fit = gp ? onPlat(gp, o.x, o.r) : null, D = Math.min(0.45, o.delay || 0.22); e._pil = gy;
  return {
    tick(e2) { if (e2.t > -D && G.frame % 3 === 0) motes(o.x + rnd(-o.r, o.r) * 0.5, gy - 6, 1, { r: 3, col: pl.core, rise: 230, life: 0.4, size: 8 }); },
    draw(rd, e2) { const k = clamp(1 + e2.t / D, 0, 1); if (k <= 0) return; if (fit) heroMark(rd, fit[0], gy, fit[1], pl, k, e2.t); spr(rd, S.pillar, o.x, gy - 310, (8 + 14 * k) * T.W.k, 620, 0, pl.deep, 0.45 * k, 1); spr(rd, S.pillar, o.x, gy - 310, 3 + 3 * k, 620, 0, pl.core, 0.7 * k * k, 1); light(o.x, gy - 60, 160, pl.body, 0.35 * k); } };
}
function pillarBlast(o, e, T) {
  if (T.hostile) return null;
  const pl = pal(T.el), x = o.x, gy = e._pil ?? floorAt(x, o.y)[0], W = T.W, sm = o.aftershock ? 0.45 : 1, r = o.r, cw = clamp(r * 0.5, 54, 120) * (0.85 + 0.15 * W.k) * sm, h = 660 * (o.aftershock ? 0.6 : 1), ry = Math.min(o.ry || r * 0.7, 90);
  fx({ life: 0.62 * (o.aftershock ? 0.7 : 1), paint(rd, e2, u) {
    const w = cw * Math.min(1, e2.t / 0.045) * (1 - 0.72 * easeOut(u)), a = u < 0.12 ? 1 : (1 - u) / 0.88, y = gy - h / 2;
    spr(rd, S.pillar, x, y, w * 1.5, h, 0, INK, 0.22 * a, 0); spr(rd, S.pillar, x, y, w * 2.4, h, 0, pl.deep, 0.42 * a, 1);
    spr(rd, S.pillar, x, y, w * 1.15, h, 0, pl.body, 0.6 * a, 1); spr(rd, S.pillar, x, y, w * 0.3, h, 0, pl.hot, 0.95 * a * a, 1);
    for (let i = 0; i < 3; i++) { const v = (e2.t * 2.4 + i / 3) % 1; spr(rd, S.glow, x, gy - v * h * 0.65, w * 1.6, 90, 0, pl.core, 0.3 * a * Math.sin(Math.PI * v), 1); }      // light rolling up the column
    const q = 0.3 + 0.7 * easeOut3(Math.min(1, u * 2.2));      // the base burst, out to the hitbox along the floor
    spr(rd, S.glow, x, gy - 6, r * 2.1 * q, 44, 0, pl.deep, 0.6 * a, 1); spr(rd, S.streak, x, gy - 3, r * 2.3 * q, 10, 0, pl.body, 0.9 * a, 1); spr(rd, S.streak, x, gy - 3, r * 2.1 * q, 3.5, 0, pl.hot, a, 1);
    dome(rd, x, gy, r * q, ry * q, pl.body, 0.5 * a * (1 - u)); light(x, gy - 120, r * 2.4, pl.body, 0.8 * a);
  } });
  sparks(x, gy - 6, 6 * W.n * sm, { col: pl.core, cool: pl.deep, speed: 300, life: 0.45, g: 500, floor: gy, arc: 2.4 });
  motes(x, gy - 110, 10 * W.n * sm, { r: cw * 0.45, flat: 4, col: pl.core, rise: 240, life: 0.7, size: 10 });
  if (o.aftershock) return true;
  fx({ t: -0.1, life: 0.95, layer: 'back', paint(rd, e2, u) { const a = 0.3 * Math.min(1, u * 5) * (1 - u); for (let i = -1; i <= 1; i++) { const hh = 420, sw = 90 + i * 30; sprM(rd, S.st_shaft, x + i * r * 0.5 + sw / 2, gy - hh / 2, 40, 0, -sw, hh, pl.body, a, 1); } } });      // quiet shafts left standing
  crossFx(x, gy - 30, Math.min(70, r * 0.4) * W.k, 0.24, pl);
  shockRing(x, gy - 3, r, r * 0.14, pl.core, { delay: 0.07 });
  mark('glyph', x, gy, r * 1.4, { el: T.el, dur: 2.6 });
  flashLight(x, gy - 80, r * 2.6, pl.body, 1, 0.35); if (W.big) shake(4 + W.tier * 1.5);
  if (o.ult) { shockwave(x, gy - 40, pl.core, 0.8); if (T.mine) hitStop(0.04); }
  return true;
}

// ------------------------------------------------------------------ zones: god rays (holy ground), storm fields, a pulsar, a spotlight, arc fences
function godRays(o, e, T) {
  const pl = HO, rx = o.rx, W = T.W, n = clamp(Math.round(rx / 55), 3, 6), sh = []; for (let i = 0; i < n; i++) sh.push([((i + 0.5) / n * 2 - 1) * 0.82 + rnd(-0.06, 0.06), rnd(24, 42), rnd(0.8, 1.1), rnd(TAU)]);
  return {
    tick(e2) { if (G.frame % 4 === 0) { const s = sh[(Math.random() * n) | 0], hh = rnd(0, 210) * W.k; motes(e2.x + s[0] * rx + hh * 0.26, e2.y - hh, 1, { r: 3, col: pl.core, rise: 8, speed: 12, life: 1.5, size: 6, a: 0.7 }); } },      // dust drifting in the shafts
    draw(rd, e2, fade) {
      const x = e2.x, gy = e2.y, t = e2.t;
      spr(rd, S.glow, x, gy - 8, rx * 2, 36, 0, pl.deep, 0.14 * fade, 1);      // the floor inside only faintly warmed
      disc(rd, S.glyph, x, gy, rx * 0.82, 0.13, t * 0.22, INK, 0.3 * fade, 0); disc(rd, S.glyph, x, gy - 1, rx * 0.82, 0.13, t * 0.22, pl.body, 0.42 * fade, 1);      // a fine engraved ring turning
      spr(rd, S.streak, x, gy + 1, rx * 2.2, 9, 0, INK, 0.55 * fade, 0); spr(rd, S.streak, x, gy - 1, rx * 2.15, 3.6, 0, pl.core, 0.85 * fade, 1);      // the rim: a gold line on a dark groove
      for (const s of [-1, 1]) spr(rd, S.taper, x + s * rx, gy - 9, 20, 6, -Math.PI / 2, pl.body, 0.8 * fade, 1);
      for (const s of sh) { const h = 255 * W.k * s[2], sw = h * 0.26, a = 0.3 * fade * (0.55 + 0.45 * Math.sin(t * 0.8 + s[3])); sprM(rd, S.st_shaft, x + s[0] * rx + sw / 2, gy - h / 2, s[1], 0, -sw, h, pl.body, a, 1); }      // narrow quiet shafts, slanted
      light(x, gy - 50, rx * 1.8, pl.body, 0.28 * fade);
    } };
}
function stormField(o, e, T) {
  const pl = LT, rx = o.rx, W = T.W; let arcs = [], hold = 0, next = 0.3;
  return {
    tick(e2, dt) {
      if ((hold -= dt) <= 0) { hold = rnd(0.05, 0.12); arcs = []; for (let i = 0; i < 2 + W.tier; i++) { const x0 = rnd(-rx, rx), x1 = clamp(x0 + rnd(-rx, rx) * 0.5, -rx, rx); arcs.push(jag(x0, -3, x1, -rnd(4, 60) * W.k, 0.4, Math.random, 12)); } }
      if ((next -= dt) <= 0) { next = rnd(0.45, 0.9); const x = e2.x + rnd(-rx, rx) * 0.9; strikeBolt(x + rnd(-50, 50), e2.y - 300 * W.k, x, e2.y, { w: 2.3, forks: 1, life: 0.16, min: 30 }); sparks(x, e2.y - 5, 3, { col: pl.core, cool: pl.deep, speed: 220, life: 0.35, floor: e2.y }); flashLight(x, e2.y - 30, 200, pl.body, 0.7, 0.16); }      // a thin strike out of the air now and then
    },
    draw(rd, e2, fade) {
      const x = e2.x, gy = e2.y, t = e2.t;
      spr(rd, S.streak, x, gy + 1, rx * 2.2, 8, 0, INK, 0.45 * fade, 0); spr(rd, S.streak, x, gy - 2, rx * 2.2, 5, 0, pl.deep, 0.8 * fade, 1);
      for (let i = 0; i < 5; i++) { const ph = t * 2.3 + i * 1.257, c = Math.cos(ph), s = Math.sin(ph), w = rx * (0.5 + 0.2 * Math.abs(s)); spr(rd, S.gust, x + c * rx * 0.72, gy - 26 - i * 24 * W.k, w * (s > 0 ? 1 : -1), 30, 0, s > 0 ? [0.72, 0.82, 1] : SLATE, (s > 0 ? 0.34 : 0.16) * fade, 1); }      // bands of wind circling the eye
      for (const p of arcs) { pathAt(rd, p, x, gy, 9, 4, pl.deep, 0.45 * fade, S.soft); pathAt(rd, p, x, gy, 2.6, 1, pl.body, fade); pathAt(rd, p, x, gy, 1.1, 0.5, WHITE, fade); }
      light(x, gy - 30, rx * 1.7, pl.body, 0.32 * fade);
    } };
}
function pulsar(o, e, T) {      // Neutron Star: a pinpoint star hovering over the floor, its two beams sweeping round like a lighthouse seen from the side
  const pl = LT, rx = o.rx;
  return { draw(rd, e2, fade) {
    const x = e2.x, gy = e2.y, y = gy - 110, t = e2.t, c = Math.cos(t * 5.2), fl = 1 - Math.abs(c);      // (brightest when a beam swings through the viewer)
    spr(rd, S.streak, x, gy + 1, rx * 2.1, 8, 0, INK, 0.4 * fade, 0); spr(rd, S.streak, x, gy - 2, rx * 2.1, 4, 0, pl.deep, 0.75 * fade, 1);
    for (const s of [-1, 1]) { const L = rx * c * s, x1 = x + L, y1 = y + 14 * s * c; seg(rd, S.taper, x, y, x1, y1, 26, pl.deep, 0.5 * fade, 1); seg(rd, S.taper, x, y, x1, y1, 7, pl.core, 0.85 * fade, 1); }
    spr(rd, S.streak, x, gy - 3, rx * 2 * Math.abs(c), 10, 0, pl.body, 0.5 * fade, 1);
    under(rd, x, y, 20, 20, 0.4 * fade, pl.dark); glow(rd, x, y, 26 + 30 * fl, pl.deep, 0.8 * fade); flare(rd, x, y, 24 + 46 * fl * fl, pl.core, fade, t * 0.6); glow(rd, x, y, 5, WHITE, fade);
    light(x, y, rx * 1.6, pl.body, (0.35 + 0.4 * fl) * fade);
  }, tick(e2) { if (G.frame % 6 === 0) motes(e2.x + rnd(-rx, rx), e2.y - rnd(4, 120), 1, { r: 2, col: pl.core, rise: 0, speed: 20, life: 0.5, size: 6 }); } };
}
function spotlight(o, e, T) {
  const rx = o.rx, pale = [0.86, 0.93, 1], h = 430;
  return { tick(e2) { if (G.frame % 5 === 0) motes(e2.x + rnd(-rx, rx) * 0.7, e2.y - rnd(10, 240), 1, { r: 3, col: pale, rise: 6, speed: 10, life: 1.4, size: 6, a: 0.6 }); },
    draw(rd, e2, fade) { const x = e2.x, gy = e2.y, sw = 130, br = 0.9 + 0.1 * Math.sin(e2.t * 3);
      sprM(rd, S.st_shaft, x + sw / 2, gy - h / 2, rx * 1.5, 0, -sw, h, pale, 0.26 * fade * br, 1); sprM(rd, S.st_shaft, x + sw / 2, gy - h / 2, rx * 0.6, 0, -sw, h, WHITE, 0.14 * fade, 1);
      spr(rd, S.glow, x, gy - 3, rx * 2.1, 30, 0, pale, 0.3 * fade, 1); spr(rd, S.streak, x, gy + 1, rx * 2.1, 8, 0, INK, 0.4 * fade, 0); spr(rd, S.streak, x, gy - 2, rx * 2.1, 3.6, 0, pale, 0.8 * fade, 1);
      light(x, gy - 60, rx * 2, pale, 0.45 * fade); } };
}
function arcFence(o, e, T) {      // a fence of arcs: thin posts of light, lightning jumping between neighbours
  const pl = LT, rx = o.rx, W = T.W, n = clamp(Math.round(rx / 34) + 1, 3, 5), H = 150 * W.k, px = (i) => (i / (n - 1) * 2 - 1) * rx; let arcs = [], hold = 0;
  return {
    tick(e2, dt) { if ((hold -= dt) > 0) return; hold = rnd(0.04, 0.08); arcs = []; for (let i = 0; i < n - 1; i++) for (let k = 0; k < 2; k++) arcs.push(jag(px(i), -H * rnd(0.12, 0.95), px(i + 1), -H * rnd(0.12, 0.95), 0.3, Math.random, 12)); if (Math.random() < 0.3) sparks(e2.x + px((Math.random() * n) | 0), e2.y - 4, 1, { col: pl.core, cool: pl.deep, speed: 180, life: 0.3, floor: e2.y }); },
    draw(rd, e2, fade) {
      const x = e2.x, gy = e2.y, g = Math.min(1, e2.t * 5);
      spr(rd, S.streak, x, gy - 2, rx * 2.3, 7, 0, pl.deep, 0.8 * fade, 1);
      for (let i = 0; i < n; i++) { const X = x + px(i), h = H * g; spr(rd, S.soft, X, gy - h / 2, h, 5, Math.PI / 2, INK, 0.35 * fade, 0); spr(rd, S.taper, X, gy - h / 2, h, 16, -Math.PI / 2, pl.deep, 0.6 * fade, 1); spr(rd, S.taper, X, gy - h / 2, h, 5, -Math.PI / 2, pl.core, 0.9 * fade, 1); glow(rd, X, gy - h, 9, pl.core, fade); }
      if (g >= 1) for (const p of arcs) { pathAt(rd, p, x, gy, 8, 5, pl.deep, 0.4 * fade, S.soft); pathAt(rd, p, x, gy, 2.6, 1.6, pl.body, fade); pathAt(rd, p, x, gy, 1, 0.7, WHITE, fade); }
      light(x, gy - H * 0.5, rx * 2.2, pl.body, 0.4 * fade * (0.8 + 0.2 * Math.random()));
    } };
}
function zoneHook(o, e, T) {
  if (T.hostile) return null; const k = KIND(o.el);
  if (o.style === 'wall') return k === 'light' ? arcFence(o, e, T) : null;
  if (o.style !== 'field') return null;
  if (k === 'holy') return noteFx(T.fx) ? null : godRays(o, e, T);
  if (k === 'light') return T.fx === 'flash' ? spotlight(o, e, T) : T.fx === 'neutron' ? pulsar(o, e, T) : stormField(o, e, T);
  return null;
}
function stormCyclone(o, e, T) {      // a slate funnel under a scrap of cloud, lightning striking down inside it
  if (T.hostile || KIND(o.el) !== 'light') return null;
  const W = T.W, H = 215 * W.k, r = o.r, pl = LT; let bolt = null, bt = 0, next = 0.1;
  return {
    tick(e2, dt) { if (G.frame % 3 === 0) dust(e2.x, e2.y, 1, 0, { speed: 200, size: 24, a: 0.3, front: true }); bt -= dt;
      if ((next -= dt) <= 0) { next = rnd(0.14, 0.34); bt = 0.07; bolt = jag(rnd(-r, r) * 0.5, -H * rnd(0.8, 1), rnd(-r, r) * 0.2, -4, 0.3, Math.random, 18); sparks(e2.x, e2.y - 5, 2, { col: pl.core, cool: pl.deep, speed: 240, life: 0.35, floor: e2.y }); } },
    draw(rd, e2, fade) {
      const sway = Math.sin(e2.t * 3.1) * 12, n = 9, x0 = e2.x, gy = e2.y;
      for (let i = 0; i < n; i++) { const u = i / (n - 1), w = lerp(r * 0.26, r * 1.25, Math.pow(u, 0.75)), y = gy - 6 - u * H, x = x0 + sway * u + Math.sin(e2.t * 9 + i * 1.3) * 5 * u; spr(rd, S['puff' + (i & 3)], x, y, w * 2.1, H / n * 2.8, Math.sin(e2.t * 2 + i) * 0.2, mix(SLATE_D, SLATE, u * 0.7), 0.6 * fade, 0); }
      spr(rd, S.cloud, x0 + sway, gy - H - 14, r * 3.3, r * 1.5, 0, SLATE, 0.85 * fade, 0);
      if (bt > 0 && bolt) { const bx = x0 + sway * 0.5; spr(rd, S.glow, x0 + sway, gy - H - 6, r * 2.6, r, 0, pl.deep, 0.7 * fade, 1); pathAt(rd, bolt, bx, gy, 10, 5, pl.deep, 0.5 * fade, S.soft); pathAt(rd, bolt, bx, gy, 3.2, 1.6, pl.body, fade); pathAt(rd, bolt, bx, gy, 1.2, 0.7, WHITE, fade); glow(rd, bx + bolt[bolt.length - 2], gy - 6, 14, pl.core, fade); light(x0, gy - H * 0.5, r * 3.2, pl.body, 0.75 * fade); }
      for (let i = 0; i < n; i++) { const u = i / (n - 1), w = lerp(r * 0.26, r * 1.2, Math.pow(u, 0.75)), ph = e2.t * 13 + i * 0.9, c = Math.cos(ph), s = Math.sin(ph); spr(rd, S.streak, x0 + sway * u + c * w * 0.55, gy - 6 - u * H, w * (1.1 + 0.5 * Math.abs(s)), 6 + 5 * u, 0.12 * c, s > 0 ? pl.core : pl.deep, (s > 0 ? 0.6 : 0.25) * fade, 1); }
      light(x0, gy - H * 0.4, r * 2.4, pl.body, 0.3 * fade);
    } };
}

// ------------------------------------------------------------------ beams: the braided Storm Lance, the forked Lightning Bolt
function braidBeam(o, e, T) {
  const cols = [LT.cyan, LT.body, LT.violet], W = T.W, n = 14, ph = [0, 2.1, 4.2], jit = [0, 1, 2].map(() => new Float32Array(n + 1)), A = [0, 0], B = [0, 0]; let hold = 0;
  const pt = (g, s, i, t, out) => { const u = i / n, off = (Math.sin(u * 9 + ph[s] + t * 14) * (g.th * 0.5 + 7) + jit[s][i]) * Math.pow(Math.sin(Math.PI * u), 0.7); out[0] = lerp(g.x0, g.x1, u) - g.dy * off; out[1] = lerp(g.y0, g.y1, u) + g.dx * off; };
  return {
    tick(e2, dt, g) {
      if ((hold -= dt) <= 0) { hold = rnd(0.03, 0.055); for (const j of jit) for (let i = 0; i <= n; i++) j[i] = rnd(-7, 7);
        if (Math.random() < 0.45) { const u = rnd(0.2, 0.9), x = lerp(g.x0, g.x1, u), y = lerp(g.y0, g.y1, u), gp = groundAt(x, y, 300); if (gp) boltFx(x, y, x + rnd(-30, 30), gp.y, { el: 'light', w: 1.6, life: 0.12, forks: 1, sparks: 2, scorch: null, lit: false }); } }      // arcs leap off it to the floor
      if (G.frame % 2 === 0) sparks(g.x1, g.y1, 1, { col: LT.core, cool: LT.deep, speed: 300, life: 0.3 });
    },
    draw(rd, e2, g, fade) {
      const t = e2.t, ang = Math.atan2(g.dy, g.dx);
      seg(rd, S.soft, g.x0, g.y0, g.x1, g.y1, g.th * 3, LT.deep, 0.25 * fade, 1);
      for (let s = 0; s < 3; s++) {      // three strands braiding round the line, tapering to both ends over dark hairlines
        pt(g, s, 0, t, A);
        for (let i = 1; i <= n; i++) { pt(g, s, i, t, B); const pr = 0.22 + 0.78 * Math.sin(Math.PI * (i - 0.5) / n); seg(rd, S.soft, A[0], A[1], B[0], B[1], 5 * pr + 2, INK, 0.32 * fade, 0, 1); seg(rd, S.line, A[0], A[1], B[0], B[1], (4.4 * pr + 0.8) * W.k, cols[s], fade, 1, 1); seg(rd, S.line, A[0], A[1], B[0], B[1], 1.5 * pr, WHITE, fade * pr, 1, 1); A[0] = B[0]; A[1] = B[1]; }
        const v = (t * 2.4 + s / 3) % 1; spr(rd, S.streak, lerp(g.x0, g.x1, v), lerp(g.y0, g.y1, v), 64, 10, ang, cols[s], 0.85 * fade * Math.sin(Math.PI * v), 1);      // a coloured pulse riding each strand
      }
      flare(rd, g.x1, g.y1, 26 * W.k, LT.core, fade, t * 4, 0.7); glow(rd, g.x1, g.y1, 20 * W.k, LT.deep, 0.7 * fade);      // a small star caps the far end, nothing at the hand
      for (let i = 1; i <= 3; i++) light(lerp(g.x0, g.x1, i / 3.3), lerp(g.y0, g.y1, i / 3.3), 190, LT.body, 0.5 * fade);
    },
    touch(e2, t) { sparks(t.x, t.cy, 2, { col: LT.core, cool: LT.deep, speed: 260, life: 0.3, floor: t.y }); } };
}
function boltBeam(o, e, T) {
  if (T.hostile || KIND(T.el) !== 'light' || o.breath) return null;
  const W = T.W, seed0 = seedNow(); let b = null, hold = 0, hi = 0, gen = 0;
  return {
    tick(e2, dt, g) { if ((hold -= dt) <= 0 || !b) { hold = HOLD[hi++ % 3]; b = mkBolt(g.x0, g.y0, g.x1, g.y1, seeded(seed0 + gen++ * 7919), { forks: 3, reach: 0.22, min: 26, rough: 0.14 }); } if (G.frame % 2 === 0) sparks(g.x1, g.y1, 1, { col: LT.core, cool: LT.deep, speed: 320, life: 0.3 }); },
    draw(rd, e2, g, fade) { if (!b) return; drawBolt(rd, b, LT.body, { a: fade, w: 3.6 * W.k * (1 + 0.15 * Math.sin(e2.t * 40)), deep: LT.deep, br: 0.9 }); hot(rd, g.x1, g.y1, 20, LT.body, fade); for (let i = 1; i <= 3; i++) light(lerp(g.x0, g.x1, i / 3.3), lerp(g.y0, g.y1, i / 3.3), 190, LT.body, 0.5 * fade); },
    touch(e2, t) { sparks(t.x, t.cy, 2, { col: LT.core, cool: LT.deep, speed: 260, life: 0.3, floor: t.y }); } };
}

// ------------------------------------------------------------------ the Lightning Warp (blinks in lightning)
const warps = (sk) => sk.kind === 'blink' && KIND(sk.el) === 'light';
function warp(a, sk, info, T) {
  if (!warps(sk)) return false;
  const x0 = info.x0, y0 = info.y0, x1 = a.x, y1 = a.cy, W = T.W, pl = LT;
  fx({ life: 0.2, paint(rd, e, u) { const w = 50 * (1 - u) * (1 - u), h = 130 + 170 * easeOut(u), a2 = 1 - u; spr(rd, S.pillar, x0, y0 - h / 2, w * 2.2, h, 0, pl.deep, 0.5 * a2, 1); spr(rd, S.pillar, x0, y0 - h / 2, w, h, 0, pl.body, 0.8 * a2, 1); spr(rd, S.pillar, x0, y0 - h / 2, w * 0.3, h, 0, WHITE, a2, 1); spr(rd, S.streak, x0, y0 - 2, 90 * (1 - u), 6, 0, pl.core, a2, 1); } });      // he squashes into a column of light
  strikeBolt(x0, y0 - 55, x1, y1, { w: 3.4 * W.k, forks: 2, reach: 0.2, life: 0.1, min: 26, rough: 0.12 });      // a bolt joins both spots for a few frames
  motes(x0, y0 - 50, 5, { r: 16, col: pl.core, rise: 120, life: 0.5, size: 8 });
  fx({ t: -0.03, life: 0.14, paint(rd, e, u) { flare(rd, x1, y1, 46 * W.k * (0.6 + u), pl.core, 1 - u, 0.4, 0.6); glow(rd, x1, y1, 30, pl.deep, 0.7 * (1 - u)); } });
  shockRing(x1, y1, 70 * W.k, 62 * W.k, pl.core, { delay: 0.04, life: 0.2 });
  sparks(x1, y1, 9 * W.n, { col: pl.core, cool: pl.deep, speed: 360, life: 0.45, floor: a.y, g: 1100 });
  flashLight(x0, y0 - 50, 200, pl.body, 0.8, 0.2); flashLight(x1, y1, 240, pl.body, 0.9, 0.25);
  return true;
}

// ------------------------------------------------------------------ holy: feathers and wings
/** Feathers fall like feathers: rocking side to side with the tilt following the swing, rolling round the shaft (the
 *  underside dimmer), a soft gold glow and a small floor shadow each; they settle and fade. */
function featherFall(x, gy, n, spread = 80, z0 = 120, k = 1) {
  const F = []; for (let i = N(n); i > 0; i--) F.push({ x: x + rnd(-spread, spread), z: z0 + rnd(0, 70), vz: rnd(55, 85), ph: rnd(TAU), om: rnd(2.4, 3.6), sw: rnd(14, 26), r0: rnd(-0.4, 0.4), tb: rnd(TAU), spin: rnd(-1.6, 1.6), L: rnd(30, 42) * k, v: i % 3, age: -rnd(0, 0.3), life: rnd(1.7, 2.5) });
  return fx({ life: 3.3,
    tick(e, dt) { let live = 0; for (const q of F) { if (q.age >= q.life) continue; live++; q.age += dt; if (q.age < 0 || q.z <= 0) continue; q.ph += q.om * dt; q.tb += q.spin * dt; q.z = Math.max(0, q.z - q.vz * (0.75 + 0.45 * Math.abs(Math.cos(q.ph))) * dt); } return live > 0; },      // (fastest through the bottom of each swing)
    paint(rd) { for (const q of F) {
      if (q.age < 0 || q.age >= q.life) continue;
      const kk = q.age / q.life, a = Math.min(1, q.age / 0.2) * (kk > 0.75 ? (1 - kk) / 0.25 : 1), air = q.z > 0, sx = Math.sin(q.ph) * q.sw * Math.min(1, q.z / 30), X = q.x + sx, y = gy - q.z - (air ? 0 : 3);
      const rot = air ? q.r0 + 0.75 * Math.cos(q.ph) : q.r0 + 1.5, roll = Math.cos(q.tb), w = q.L * 0.3 * (air ? 0.4 + 0.6 * Math.abs(roll) : 0.55), c = Math.cos(rot), s = Math.sin(rot);
      under(rd, q.x + sx * 0.5, gy + 1, q.L * 0.32, 3.5, 0.24 * a * Math.max(0, 1 - q.z / 160));
      glow(rd, X, y, q.L * 0.7, HO.deep, 0.22 * a);
      sprM(rd, S['st_feather' + q.v], X, y, c * w, s * w, -s * q.L, c * q.L, roll < 0 && air ? [0.8, 0.76, 0.7] : WHITE, a * 0.97, 0);
    } } });
}
/** A pair of wings of light opening behind a hero for a moment (drawn behind the fighters). */
function wingsFx(a, k = 1, life = 0.75) {
  return fx({ life, layer: 'mid', paint(rd, e, u) {
    const open = easeOut3(Math.min(1, e.t / 0.16)), al = u < 0.6 ? 1 : (1 - u) / 0.4, flap = 1 + 0.07 * Math.sin(e.t * 13), w = 150 * k * (0.3 + 0.7 * open), h = 150 * k * flap, sx = a.x, sy = a.cy - a.h * 0.12;
    for (const s of [-1, 1]) { const cx = sx + s * 0.42 * w, cy = sy - 0.31 * h; sprM(rd, S.glow, cx + s * w * 0.1, cy, w * 1.5, 0, 0, h * 1.3, HO.deep, 0.3 * al, 1); sprM(rd, S.wing, cx, cy, s * w, 0, 0, h, [1, 0.95, 0.8], 0.9 * al, 0.25); sprM(rd, S.wing, cx, cy, s * w, 0, 0, h, HO.deep, 0.3 * al, 1); }
    light(sx, sy, 260 * k, HO.body, 0.5 * al);
  } });
}
function wojTele(o, e, T) {      // Wings of Judgment: great feathers fall quill-first with streaks of light
  if (T.role !== 'rain') return null;
  const gy = o.y + 30, v = (Math.random() * 3) | 0, dx = 110 * rnd(0.3, 0.75), H = 540, L = 78 * T.W.k, vl = Math.hypot(dx, H), ux = -dx / vl, uy = H / vl;
  return { draw(rd, e2) {
    const k = clamp(1 + e2.t / 0.32, 0, 1); if (k <= 0) return; const q = k * k, x = o.x + (1 - q) * dx, y = gy - 34 - (1 - q) * H;
    seg(rd, S.streak, x - ux * 190, y - uy * 190, x, y, 16, HO.deep, 0.55, 1); seg(rd, S.streak, x - ux * 130, y - uy * 130, x, y, 5, HO.core, 0.6, 1); glow(rd, x, y, 34, HO.deep, 0.45);
    sprM(rd, S['st_feather' + v], x, y, uy * L * 0.3, -ux * L * 0.3, ux * L, uy * L, WHITE, 1, 0); hot(rd, x + ux * L * 0.5, y + uy * L * 0.5, 9, HO.body, 0.9, HO.hot); light(x, y, 150, HO.body, 0.4);
  } };
}
function wojBlast(o, e, T) {
  if (T.role !== 'rain') return null;
  const gy = o.y + 30, x = o.x, W = T.W, v = (Math.random() * 3) | 0, L = 70 * W.k, tilt = rnd(-0.22, 0.22);
  crossFx(x, gy - 16, 30 * W.k, 0.22);
  fx({ life: 0.26, paint(rd, e2, u) { spr(rd, S.streak, x, gy - 2, o.r * 2.2 * (0.4 + 0.6 * easeOut(u)), 7, 0, HO.body, 1 - u, 1); } });
  fx({ life: 0.7, paint(rd, e2, u) { const a = u < 0.5 ? 1 : (1 - u) * 2, c = Math.cos(tilt), s = Math.sin(tilt); sprM(rd, S['st_feather' + v], x - s * L * 0.42, gy - c * L * 0.42, c * L * 0.3, s * L * 0.3, -s * L, c * L, WHITE, a, 0); glow(rd, x, gy - L * 0.4, 30, HO.deep, 0.3 * a); } });      // it stands in the floor a moment
  motes(x, gy - 10, 3 * W.n, { r: 14, col: HO.core, rise: 100, life: 0.7, size: 9 });
  if (!o.quiet) featherFall(x, gy, 2, 34, 46, 0.85);
  flashLight(x, gy - 20, 190, HO.body, 0.7, 0.2); if (o.big) shake(2);
  return true;
}

// ------------------------------------------------------------------ the registry
export const DEFS = {
  fx: {
    lichtenberg: { name: 'Thunderroot (Lichtenberg figure)', cat: 'lightning', desc: 'One thin arc drops from the staff to the floor, then a discharge tree crawls along the foothold: a trunk shedding side branches that rise ever further and twigs, a near-white head in a blue halo cooling cyan, violet, a steel thread, over a dark burn.', uses: 'Thunderroot (Totem Master); the floor spread of Thunderhead.' },
    lattice: { name: 'Storm Lattice', cat: 'lightning', desc: 'Links snap in one by one between the foes in reach, each thinning to nothing at its nodes with a pale core mid-span, pulses running along it, a small cold glow and tight crackle at each node, for 1.5 s.', uses: 'Storm Lattice (Totem Master).' },
    thunderhead: { name: 'Thunderhead', cat: 'lightning', desc: 'A slate cumulus masses above the target with its shadow on the floor, sheet lightning inside it and drizzle; then one great forked strike from its belly, the underside blazing, the cloud breaking up, a Lichtenberg spread, sparks, smoke, hit-stop.', uses: 'Thunderhead (Totem Master).' },
    stepleader: { name: 'Step-leader sky strike', cat: 'lightning', desc: 'Faint leaders feel their way down in steps, the return stroke answers with a forked trunk, a flash disc on the floor, a shock ring a beat later, sparks, smoke and a burn; in gold with cross flares thrown across the floor for holy.', uses: 'Wrath of the Sky (Wizard), Fist of the Heavens (Paladin), every strike with fx lightning.' },
    plasma: { name: 'Plasma ball lightning', cat: 'lightning', desc: 'Tapered arcs re-struck inside a deep blue breathing body over a dark underlay, white only in a pinpoint heart; every 0.2 s it zaps nearby foes or the floor for two frames.', uses: 'Ball Lightning (Wizard).' },
    staticdome: { name: 'Static dome', cat: 'lightning', desc: 'A low dome of crackle with no shell: jagged arcs climb from a crackling floor rim to a crown star, re-struck on frame holds, sparks at both rim ends.', uses: 'Static Field (Wizard), every lightning nova (Storm of Barbs, Supernova Vortex).' },
    braidbeam: { name: 'Braided arc beam', cat: 'lightning', desc: 'Three strands (cyan, blue, violet) braid round the line over dark hairlines, tapering to both ends, a coloured pulse riding each, a small star at the far end, arcs leaping to the floor.', uses: 'Storm Lance (Lancer).' },
    forkbeam: { name: 'Forked lightning bolt', cat: 'lightning', desc: 'The canonical forked bolt held from the staff to its reach, re-jagged on 2-1-3 frame holds.', uses: 'Lightning Bolt (Wizard), every lightning beam with fx lightning.' },
    warpstreak: { name: 'Lightning Warp', cat: 'lightning', desc: 'The caster squashes into a column of light, a bolt joins both spots for a few frames, the arrival bursts in a star, a ring and sparks.', uses: 'Teleport (Wizard), Tempest Dash (Boomerang Knight), every lightning blink.' },
    stormfield: { name: 'Storm fields, fences and cyclones', cat: 'lightning', desc: 'Fields: bands of wind circling, arcs on the floor, thin strikes out of the air (a sweeping pulsar for Neutron Star, a pale shaft and pool for Spotlight). Walls: posts of light with arcs jumping between them. Cyclones: a slate funnel under a scrap of cloud with lightning striking down inside.', uses: 'Eye of the Hurricane, Neutron Star, Spotlight, Laser Fence, Tempest Cyclone.' },
    feathers: { name: 'Falling feathers', cat: 'holy', desc: 'Painted feathers (quill, barbs, a split vane, down) rock down side to side, rolling round the shaft, with a gold glow and a floor shadow, and settle; great ones fall quill-first on streaks of light and stand in the floor; wings of light open behind the caster.', uses: 'Guardian Angel, Seraph Wings, Wings of Judgment (Paladin).' },
    godrays: { name: 'God rays', cat: 'holy', desc: 'Narrow slanted shafts of quiet light with dust drifting in them over holy ground carried by its rim: a gold line on a dark groove, a fine engraved ring turning, the floor faintly warmed.', uses: 'Consecration, Sanctuary, Lightwell (Paladin), Inner Peace (Monk), every holy field.' },
    holywave: { name: 'Holy wavefront', cat: 'holy', desc: 'One gold arc over a dark hairline opening to the radius, two fronts racing along the floor under it, motes rising behind.', uses: 'Purifying Nova, Condemn, Nirvana Flash, Spirit Chains, Resonating Bellstrike, Shout of Valor.' },
    lightcolumn: { name: 'Column of light', cat: 'holy', desc: 'A thin shaft gathers on a rim mark, then a layered column slams down (dark bed, deep sheath, body, thin white core, light rolling up it) with a base burst out to the hitbox, a cross flare, quiet shafts left standing and a glyph on the floor.', uses: 'Heaven\'s Fury, Solar Hammer (Paladin), Ancestral Wrath (Totem Master), Radiant Bell, Heavenly Palm (Monk).' },
  },
  skill: {
    'Thunderroot': { root: rootLook },
    'Storm Lattice': { chain: latticeChain },
    'Thunderhead': { tele: thTele, blast: thBlast },
    'Ball Lightning': { proj: plasmaProj },
    'Storm Lance': { beam: braidBeam },
    'Wings of Judgment': { tele: wojTele, blast: wojBlast, cast(a) { wingsFx(a, 1.25, 0.9); return false; } },
    'Seraph Wings': { dash(a) { wingsFx(a, 1, 0.6); const [gy] = floorAt(a.x, a.y, 200); let acc = 0; fx({ life: 0.4, tick(e, dt) { acc += dt * 22; while (acc > 1) { acc--; featherFall(a.x - a.face * 20, gy, 1, 16, 50, 0.9); } } }); return false; } },      // feathers shed along the dash
    'Guardian Angel': { summon(a) { const [gy] = floorAt(a.x, a.y, 200); featherFall(a.x, gy, 12, 130, 170); fx({ life: 0.7, layer: 'back', paint(rd, e, u) { const al = 0.3 * Math.min(1, u * 6) * (1 - u); for (let i = -1; i <= 1; i++) sprM(rd, S.st_shaft, a.x + i * 70 + 50, gy - 220, 46, 0, -100, 440, HO.body, al, 1); } }); return false; } },
  },
  looks: {
    tele: { lightning: skyTele, pillar: pillarTele },
    blast: { lightning: skyBlast, pillar: pillarBlast },
    beam: { lightning: boltBeam },
  },
  hooks: {
    blast: (o, e, T) => { if (T.hostile || T.role !== 'nova' || noteFx(T.fx)) return null; const k = KIND(T.el); return k === 'light' ? stormNova(o, e, T) : k === 'holy' ? holyNova(o, e, T) : null; },
    // (the plain pictures these looks replace: a nova's ring, a blink's streak and puffs)
    flash: (a, sk, info) => (info.shape === 'ring' && sk.kind === 'nova' && !noteFx(sk.fx) && (KIND(sk.el) === 'light' || KIND(sk.el) === 'holy')) || (info.shape === 'thrust' && warps(sk)),
    puff: (a, sk) => warps(sk),
    blink: warp,
    zone: zoneHook,
    cyclone: stormCyclone,
  },
};
