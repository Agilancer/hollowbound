// Spell effects: arcane, void and shadow (after Velscour's src/gfx/spellfx_arcane.js, rebuilt for the side view).
// See spellfx.js for the registry and the slots. Three languages, never mixed: arcane is magenta and cyan glass,
// shadow is ink (normal blend) under a cold teal rim, void is black under a white rim.
//   chromawave  a wave of glass racing both ways along the floor under its arc      dissolve   a slain body eaten in pixel cells
//   glyph       an inscribed circle drawn on by a sweep, the curse's sigil above    souls      wisps drawn out of the fallen
//   inkwave     a rolling front of black ink under a broken teal rim                hexshield  a hex-celled shell round the hero
//   lens        a black hole in its banded disc, collapsing and popping              orbitrunes each empowerment's runes in orbit
//   rift        a ragged slit standing on the floor, stars inside                    tendrils   ink tentacles out of glowing cracks
import { G, rnd, clamp, S, TAU, pal, PAL, spr, sprM, seg, glow, disc, flare, mix, mul, hex, WHITE, INK, fx, after, Ribbon, sparks, puffs, smoke, shards,
  motes, flakes, groundAt, onPlat, mark, seeded, light, flashLight, hitStop, shake, shockwave, N, beat, easeOut, easeOut3, easeIn, sstep, lerp, seen } from './kit.js';
import { defShape } from './shapes.js';
import { explode, pop } from './elem.js';
import { slimeFrame } from '../sprites.js';

const PI = Math.PI;
const MAG = [1, 0.27, 0.82], CYAN = [0.24, 0.89, 1], AHOT = [1, 0.9, 0.98];
const TEAL = [0.31, 0.91, 0.84], TDEEP = [0.04, 0.29, 0.28], BLACK = [0, 0, 0], VRIM = [0.95, 0.94, 1], INKP = [0.075, 0.045, 0.115], INKT = [0.04, 0.024, 0.065];
const RED = [1, 0.2, 0.26], DOOM = hex('#5cffb0'), VIOLET = [0.5, 0.25, 1];
const SPEC = [hex('#ff5ad8'), hex('#5ae8ff'), hex('#fff0a0'), hex('#9affc8'), hex('#b48cff')];      // the glass's spectral faces
const back = (k) => { k = clamp(k, 0, 1) - 1; return 1 + 2.4 * k * k * k + 1.4 * k * k; };      // ease out with a little overshoot
const frac = (v) => v - Math.floor(v), h2 = (x, y) => frac(Math.sin(x * 127.1 + y * 311.7) * 43758.5453);

// ------------------------------------------------------------------ textures
const rng = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647);
const DK = 'rgba(8,6,20,0.7)';
// a glass shard: a lit face and a shaded one either side of a ridge, a white edge, a dark hairline
defShape('ar_glass', 32, 64, (g) => {
  const P = [[14, 1], [29, 22], [22, 62], [6, 50], [2, 19]], poly = (pts) => { g.beginPath(); pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.closePath(); };
  poly(P); g.fillStyle = 'rgb(140,140,140)'; g.fill(); poly([[14, 1], [17, 54], [6, 50], [2, 19]]); g.fillStyle = '#fff'; g.fill(); poly([[14, 1], [29, 22], [20, 26]]); g.fillStyle = 'rgb(205,205,205)'; g.fill();
  poly(P); g.strokeStyle = 'rgba(10,8,14,0.9)'; g.lineWidth = 1.2; g.lineJoin = 'round'; g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(14, 2); g.lineTo(17, 53); g.stroke();
});
// a ragged lens-shaped slit (a tear standing upright)
defShape('ar_slit', 64, 160, (g) => {
  const R = rng(41), L = [], Rt = [], n = 13;
  for (let i = 1; i < n; i++) { const t = i / n, w = 26 * Math.pow(Math.sin(t * PI), 0.75); L.push([32 - w * (0.72 + R() * 0.4), 2 + t * 156 + (R() - 0.5) * 6]); Rt.push([32 + w * (0.72 + R() * 0.4), 2 + t * 156 + (R() - 0.5) * 6]); }
  g.fillStyle = '#fff'; g.beginPath(); g.moveTo(32 + 3, 1); for (const p of Rt) g.lineTo(p[0], p[1]); g.lineTo(32 - 2, 159); for (let i = L.length - 1; i >= 0; i--) g.lineTo(L[i][0], L[i][1]); g.closePath(); g.fill();
});
// the accretion disc face on: broken bands, streaky, thinning outward (turned and foreshortened when drawn)
defShape('ar_disc', 128, 128, (g) => {
  const R = rng(97); g.translate(64, 64); g.lineCap = 'round';
  for (let b = 0; b < 15; b++) { const r = 15 + b * 3.2, k = 1 - b / 15; for (let j = 0; j < 9; j++) { const a0 = R() * TAU, len = 0.25 + R() * 1.1; g.strokeStyle = `rgba(255,255,255,${(0.2 + 0.8 * R()) * (0.3 + 0.7 * k)})`; g.lineWidth = 0.8 + R() * 2.2; g.beginPath(); g.arc(0, 0, r + R() * 2, a0, a0 + len); g.stroke(); } }
});
// the disc's light: brightest near the hole, stronger on the left (what comes at us); and its near half alone (over the hole)
const discLight = (name, fn) => defShape(name, 128, 128, (g) => {
  const im = g.createImageData(128, 128);
  for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) { const dx = x - 63.5, dy = y - 63.5, d = Math.hypot(dx, dy) / 63, rad = d < 0.2 ? 0 : d < 0.3 ? (d - 0.2) / 0.1 : Math.max(0, 1 - (d - 0.3) / 0.7), i = (y * 128 + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = 255; im.data[i + 3] = Math.round(255 * clamp(rad * rad * fn(dx / 63, dy / 63, Math.atan2(dy, dx)), 0, 1)); }
  g.putImageData(im, 0, 0);
});
discLight('ar_dop', (x, y) => clamp(0.15 - x * 1.5, 0, 1) * (0.75 + 0.25 * Math.sin(Math.hypot(x, y) * 60)));
discLight('ar_near', (x, y, a) => (y > 0 ? Math.pow(Math.sin(a), 0.7) * (0.7 + 0.3 * Math.sin(Math.hypot(x, y) * 70)) : 0));
// a limb segment (a capsule: stretched along a spine, the caps overlap into one silhouette)
defShape('ar_limb', 32, 16, (g) => { g.fillStyle = '#fff'; g.beginPath(); g.roundRect(0, 0.5, 32, 15, 7.5); g.fill(); });
// an eighth of a glyph circle's band (drawn on wedge by wedge), and the polygram inside it
const twice = (g, fn) => { g.lineCap = 'round'; g.lineJoin = 'round'; for (const [c, w] of [[DK, 3.5], ['#fff', 0]]) { g.strokeStyle = c; g.fillStyle = c; fn(w); } };
defShape('ar_wedge', 256, 256, (g) => {
  g.translate(128, 128); const A = TAU / 16;
  twice(g, (w) => { g.lineWidth = 3.4 + w; g.beginPath(); g.arc(0, 0, 121, -A, A); g.stroke(); g.lineWidth = 1.8 + w; g.beginPath(); g.arc(0, 0, 103, -A, A); g.stroke();
    for (let i = -2; i <= 2; i++) { const a = i * A / 2.5; g.lineWidth = (i ? 1.5 : 3.2) + w; g.beginPath(); g.moveTo(Math.cos(a) * 106, Math.sin(a) * 106); g.lineTo(Math.cos(a) * (i ? 113 : 118), Math.sin(a) * (i ? 113 : 118)); g.stroke(); }
    g.lineWidth = 2 + w; g.beginPath(); g.moveTo(96, 0); g.lineTo(88, -7); g.lineTo(80, 0); g.lineTo(88, 7); g.closePath(); g.stroke(); });
});
defShape('ar_star', 256, 256, (g) => {
  g.translate(128, 128);
  twice(g, (w) => { g.lineWidth = 2.6 + w; g.beginPath(); for (let i = 0; i <= 7; i++) { const a = i * (TAU * 3 / 7) - PI / 2; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * 118, Math.sin(a) * 118); } g.stroke();
    g.lineWidth = 1.8 + w; g.beginPath(); g.arc(0, 0, 52, 0, TAU); g.stroke(); for (let i = 0; i < 7; i++) { const a = i * TAU / 7 - PI / 2; g.beginPath(); g.arc(Math.cos(a) * 118, Math.sin(a) * 118, 6, 0, TAU); g.stroke(); } });
});
// more of the curses' own sigils (Velscour's SIGILS), stroked like shapes.js's sg*
const sigil = (name, fn) => defShape(name, 64, 64, (g) => { g.translate(32, 32); twice(g, (w) => { g.lineWidth = 3.4 + w; g.beginPath(); fn(g, 25); g.stroke(); }); });
sigil('ar_sgHex', (c, s) => { c.moveTo(0, 0); for (let i = 1; i <= 30; i++) { const u = i / 30, q = u * TAU * 2.2; c.lineTo(Math.cos(q) * s * u, Math.sin(q) * s * u); } });
sigil('ar_sgWither', (c, s) => { c.moveTo(-0.6 * s, -s); c.lineTo(0.6 * s, -s); c.lineTo(-0.6 * s, s); c.lineTo(0.6 * s, s); c.lineTo(-0.6 * s, -s); c.moveTo(0, 0.1 * s); c.lineTo(0, 0.55 * s); });
sigil('ar_sgBhex', (c, s) => { c.moveTo(s * 0.55, 0); c.arc(0, 0, s * 0.55, 0, TAU); for (let i = 0; i < 7; i++) { const q = i * TAU / 7; c.moveTo(Math.cos(q - 0.2) * s * 0.55, Math.sin(q - 0.2) * s * 0.55); c.lineTo(Math.cos(q) * s, Math.sin(q) * s); c.lineTo(Math.cos(q + 0.2) * s * 0.55, Math.sin(q + 0.2) * s * 0.55); } });
sigil('ar_sgHyst', (c, s) => { for (let i = 0; i < 3; i++) { const q = i * TAU / 3, cx = Math.cos(q) * s * 0.42, cy = Math.sin(q) * s * 0.42; c.moveTo(cx + Math.cos(q + PI) * s * 0.42, cy + Math.sin(q + PI) * s * 0.42); c.arc(cx, cy, s * 0.42, q + PI, q + PI + 4.2); } });
sigil('ar_sgPup', (c, s) => { c.moveTo(-0.85 * s, -0.75 * s); c.lineTo(0.85 * s, -0.75 * s); c.moveTo(0, -s); c.lineTo(0, -0.5 * s); for (const x of [-0.65, 0, 0.65]) { c.moveTo(x * s, -0.75 * s); c.lineTo(x * 0.7 * s, x ? 0.55 * s : 0.1 * s); } c.moveTo(0.2 * s, 0.32 * s); c.arc(0, 0.32 * s, 0.2 * s, 0, TAU); c.moveTo(0, 0.52 * s); c.lineTo(0, 0.95 * s); });
sigil('ar_sgMark', (c, s) => { c.moveTo(0, -s); c.lineTo(0.2 * s, 0.25 * s); c.lineTo(0, 0.5 * s); c.lineTo(-0.2 * s, 0.25 * s); c.closePath(); c.moveTo(-0.5 * s, 0.5 * s); c.lineTo(0.5 * s, 0.5 * s); c.moveTo(0, 0.5 * s); c.lineTo(0, s); c.moveTo(-0.75 * s, -0.5 * s); c.quadraticCurveTo(-0.9 * s, 0.1 * s, -0.55 * s, 0.2 * s); c.moveTo(0.75 * s, -0.5 * s); c.quadraticCurveTo(0.9 * s, 0.1 * s, 0.55 * s, 0.2 * s); });

// ------------------------------------------------------------------ chromawave: a wave of glass
function chromaWave(x, y, r, ry, W) {
  if (!seen(x, r + 100)) return;
  const gp = groundAt(x, y, 220), gy = gp ? gp.y : y + 50, xl = gp ? gp.x1 : -1e9, xr = gp ? gp.x2 : 1e9, life = 0.62, R0 = seeded((Math.random() * 1e5) | 0), NF = 9, A = gy - y + ry;
  const F = [], AF = [];
  for (let i = 0; i < NF * 2; i++) F.push({ d: (i % NF + R0() * 0.8) / NF, h: 0.6 + R0() * 0.7, tl: (R0() - 0.5) * 0.4, c: SPEC[(i * 3) % 5], w: 0.75 + R0() * 0.6 });      // each front's band of facets
  for (let i = 0; i < 11; i++) AF.push({ a: PI * (0.07 + 0.86 * (i + R0() * 0.7) / 11), s: 0.6 + R0() * 0.8, c: SPEC[(i * 2) % 5] });      // and the arc's
  pop(x, y, r * 0.3, AHOT, 0.45, 0.05);
  fx({ life, paint(rd, e, u) {
    const q = 0.18 + 0.82 * easeOut3(Math.min(1, u * 1.3)), a = u < 0.55 ? 1 : 1 - (u - 0.55) / 0.45, hk = 92 * W.k * sstep(u * 6) * (1 - 0.45 * easeIn(u)), tw = Math.floor(e.t * 22);
    for (const s of [-1, 1]) {
      const fx0 = x + s * q * r; if (fx0 < xl - 20 || fx0 > xr + 20) continue;
      spr(rd, S.glow, x + s * q * r * 0.86, gy - 12, r * 0.42 * q, 60, 0, PAL.arcane.dark, 0.4 * a, 0);
      spr(rd, S.soft, x + s * q * r * 0.7, gy - hk * 0.36, hk * 0.8, 9, PI / 2, CYAN, 0.5 * a, 1);      // cyan inside
      for (let i = 0; i < NF; i++) { const f = F[i + (s > 0 ? NF : 0)], px = x + s * q * r * (1 - 0.3 * f.d), h = hk * f.h * (0.4 + 0.6 * (1 - f.d)), w = 21 * W.k * f.w;
        spr(rd, S.ar_glass, px, gy - h * 0.45, w * s, h, s * (0.14 + f.tl), f.c, 0.92 * a, 0.3);
        if ((i * 7 + tw) % 5 === 0) flare(rd, px, gy - h * 0.86, 15, WHITE, a, 0.6, 0.6); }
      spr(rd, S.soft, fx0 + s * 7, gy - hk * 0.42, hk * 1.05, 11, PI / 2, MAG, 0.75 * a, 1);      // magenta outside
      spr(rd, S.streak, x + s * q * r * 0.82, gy - 2, q * r * 0.5, 9, 0, AHOT, 0.55 * a, 1);
    }
    // the arc over it: two thin fringes and glass riding the crest
    spr(rd, S.dome, x, gy - q * A * 0.51, q * r * 2.05, q * A * 1.02, 0, MAG, 0.5 * a, 1); spr(rd, S.dome, x, gy - q * A * 0.48, q * r * 1.93, q * A * 0.96, 0, CYAN, 0.42 * a, 1);
    for (const f of AF) { const dx = Math.cos(f.a) * q * r, dy = -Math.sin(f.a) * q * A, s = 15 * W.k * f.s; spr(rd, S.ar_glass, x + dx, gy + dy, s, s * 2.5, Math.atan2(dy, dx) + PI / 2, f.c, 0.85 * a, 0.3); }
  } });
  for (let i = N(11 * W.n); i > 0; i--) { const s = i % 2 ? 1 : -1, sz = rnd(10, 19) * W.k; G.parts.add({ shape: 'ar_glass', x: x + s * r * rnd(0.1, 0.4), y: gy - rnd(14, 70), vx: s * r * rnd(1.5, 3.1), vy: -rnd(140, 520), g: 1150, life: rnd(0.6, 1), size: sz, asp: 2, rot: rnd(TAU), spin: rnd(-11, 11), col: SPEC[i % 5], add: 0.3, floor: gy, bounce: 0.3 }); }
  after(0.28, () => { for (const s of [-1, 1]) { const px = clamp(x + s * r * 0.9, xl, xr); shards(px, gy - 20, 4 * W.n, { col: AHOT, speed: 190, size: 6, life: 0.5, add: 0.6, floor: gy, dir: -PI / 2, arc: 2 }); } });      // chips where the wave breaks
  motes(x, gy - 50, 8 * W.n, { r: r * 0.6, flat: 0.25, col: CYAN, rise: 60, life: 0.9 });
  if (W.big) { mark('glyph', x, gy, r * 1.1, { el: 'arcane', dur: 2.6 }); shake(4 + W.tier); }
  flashLight(x, y, r * 2.2, MAG, 0.8, 0.36);
}

// ------------------------------------------------------------------ dissolve: eaten from the head down in pixel cells
const RG = { layer: 0, u0: 0, u1: 0, v0: 0, v1: 0 }, M6 = [1, 0, 0, 1, 0, 0], TT = [1, 1, 1, 1], FF = [0, 0, 0, 0];
const DRAMP = [WHITE, MAG, VIOLET, CYAN], ARAMP = [[1, 0.6, 0.15], [0.3, 0.1, 0.05], [0.05, 0.05, 0.05]];
function dissolve(a, ash) {
  const sp = a.sprite; if (!sp) return false;
  const r = sp.slime ? slimeFrame(sp, 'idle', 0) : sp.r; if (!r || r.layer < 0 || r.u0 == null) return false;
  let live = 0; for (const e of G.effects) if (e.dissolve) live++; if (live >= 6) return false;
  const b = a.body, k = sp.k * (a.scale || 1), w = sp.w, h = sp.h, x = b.x, y = b.y, aw = a.w, B = 5, life = ash ? 1.05 : 0.9;
  let dir = b.face < 0 ? -1 : 1; if (sp.faceL) dir = -dir;
  const cell = Math.max(5, a.h / 20) / k, top = Math.max(0, sp.ay - a.h * 1.1 / k), bot = Math.min(h, sp.ay + 1), c0 = Math.max(0, Math.floor((sp.ax - aw * 0.8 / k) / cell)), c1 = Math.min(Math.ceil(w / cell), Math.ceil((sp.ax + aw * 0.8 / k) / cell));
  const edge = ash ? [1, 0.55, 0.12] : MAG;
  a.alpha = 0;      // the corpse itself is hidden: this is its body now
  const quad = (rd, lx, ly, lw, lh, tint, fl) => { RG.layer = r.layer; RG.u0 = r.u0 + (r.u1 - r.u0) * lx / w; RG.u1 = r.u0 + (r.u1 - r.u0) * (lx + lw) / w; RG.v0 = r.v0 + (r.v1 - r.v0) * ly / h; RG.v1 = r.v0 + (r.v1 - r.v0) * (ly + lh) / h; rd.affine(RG, M6, lx - sp.ax, ly - sp.ay, lw, lh, tint, fl, 0); };
  const front = (t) => lerp(top, bot + B * cell, clamp((t - 0.1) / (life - 0.16), 0, 1));
  flashLight(x, y - a.h * 0.5, 170, edge, 0.6, 0.25);
  fx({ life, dissolve: true,
    tick(e, dt) { const wy = y + (front(e.t) - sp.ay) * k; e.acc = (e.acc || 0) + dt * N(70); if (e.t < 0.1 || wy > y + 6) { e.acc = 0; return; }
      while (e.acc > 1) { e.acc--; const px = x + rnd(-aw, aw) * 0.42, s = cell * k * rnd(0.7, 1.1);
        if (ash) G.parts.add({ shape: 'px', x: px, y: wy - rnd(0, B * cell * k), vx: rnd(-26, 26), vy: -rnd(0, 50), g: 320, life: rnd(0.5, 0.9), size: s, size2: 2, spin: rnd(-6, 6), rot: rnd(TAU), ramp: Math.random() < 0.3 ? ARAMP : null, col: [0.05, 0.045, 0.045], add: 0, floor: y, bounce: 0 });
        else G.parts.add({ shape: 'px', x: px, y: wy - rnd(0, B * cell * k), vx: rnd(-34, 34) + (px - x) * 0.5, vy: -rnd(70, 230), drag: 0.6, life: rnd(0.4, 0.95), size: s, size2: 2, ramp: DRAMP, curl: 40, flick: 0.2 }); } },
    paint(rd, e) {
      const yf = front(e.t), rf = Math.floor(yf / cell), f0 = e.t < 0.075 ? 0.75 : 0;
      M6[0] = dir * k; M6[3] = k; M6[4] = x; M6[5] = y;
      const dk = ash ? Math.max(0.2, 0.85 - e.t * 1.2) : 0.85; TT[0] = TT[1] = dk; TT[2] = dk * (ash ? 1 : 1.05);
      const y0 = Math.max(top, rf * cell);
      if (y0 < bot) { FF[0] = ash ? 1 : 1; FF[1] = ash ? 0.8 : 1; FF[2] = ash ? 0.5 : 1; FF[3] = f0 || (ash ? 0 : 0.1); if (!f0 && !ash) { FF[0] = MAG[0]; FF[1] = MAG[1]; FF[2] = MAG[2]; } quad(rd, 0, y0, w, bot - y0, TT, FF); }
      for (let j = 0; j < B; j++) {      // the eroding band: fewer cells the longer the row has been in it, the last ones white-hot
        const row = rf - 1 - j, ly = row * cell; if (ly < top || ly + cell > bot) continue; const keep = 1 - (j + 1) / (B + 1), hk = (j + 1) / B;
        FF[0] = lerp(edge[0], 1, hk * hk); FF[1] = lerp(edge[1], 1, hk * hk); FF[2] = lerp(edge[2], 1, hk * hk); FF[3] = 0.35 + 0.6 * hk;
        for (let c = c0; c < c1; c++) if (h2(c, row) < keep) quad(rd, c * cell, ly, cell, cell, TT, FF);
      }
      const wy = y + (yf - sp.ay) * k; if (e.t > 0.1 && wy < y + 4) { spr(rd, S.streak, x, wy, aw * 1.7, 6, 0, edge, 0.9, 1); spr(rd, S.streak, x, wy, aw * 1.2, 2.5, 0, WHITE, 0.9, 1); light(x, wy, 120, edge, 0.35); }
    } });
  if (ash) smoke(x, y - a.h * 0.4, 3, { r: aw * 0.4, size: 40, life: 1.3, a: 0.4, rise: 60 });
  return true;
}

// ------------------------------------------------------------------ souls: wisps drawn out of the slain into the hero
let soulT = -9;
function souls(a, h) {
  if (G.time - soulT < 0.1 || h.dead) return; let live = 0; for (const e of G.effects) if (e.soul) live++; if (live >= 9) return; soulT = G.time;
  const dk = h.cls === 'death_knight', rim = dk ? [0.55, 0.86, 1] : TEAL, deep = dk ? [0.06, 0.2, 0.5] : TDEEP, n = a.boss ? 5 : a.elite ? 3 : 2;
  for (let i = 0; i < n; i++) {
    const rb = new Ribbon(14, 1 / 60), ph = rnd(TAU), rise = rnd(0.4, 0.62), sx = rnd(-1, 1); let x = a.x + rnd(-a.w, a.w) * 0.3, y = a.cy + rnd(-10, 20), vx = 0, vy = 0;
    fx({ t: -i * 0.08, life: 3, soul: true,
      tick(e, dt) {
        if (e.t < rise) { vx = sx * 46 + Math.sin(e.t * 9 + ph) * 80; vy = -170 * (1 - e.t / rise * 0.6); }
        else { const dx = h.x - x, dy = h.cy - 8 - y, d = Math.hypot(dx, dy) || 1, v = 320 + (e.t - rise) * 2200, q = Math.min(1, dt * 10); vx = lerp(vx, dx / d * v, q); vy = lerp(vy, dy / d * v, q);
          if (d < 30 || e.t > 2.4 || h.dead) { if (d < 60) { const hx = h.x, hy = h.cy - 8; fx({ life: 0.24, paint(rd, e2, u) { const s = 30 + 70 * easeOut3(u); spr(rd, S.shock, hx, hy, s, s, 0, rim, 0.8 * (1 - u), 1); } }); motes(hx, hy, 3, { r: 12, col: rim, rise: 60, life: 0.5, size: 8 }); } return false; } }
        x += vx * dt; y += vy * dt; rb.push(dt, x, y); },
      paint(rd, e) { rb.draw(rd, x, y, 17, deep, 0.75, 1, S.ribbon, 5, e.t); rb.draw(rd, x, y, 6, rim, 0.9, 1, S.ribbon, 5, e.t); glow(rd, x, y, 10, INK, 0.7, 0); glow(rd, x, y, 14, rim, 0.85); glow(rd, x, y, 4, WHITE, 0.9); light(x, y, 90, rim, 0.3); } });
  }
}
function onDeath(a, el, src) {
  if (a.boss) return false;
  const root = src ? src.owner || src : null;
  if (root && root.kind === 'hero' && (el === 'shadow' || root.cls === 'necromancer' || root.cls === 'death_knight')) souls(a, root);
  if (el === 'cold' || a.status.freeze > 0) return false;      // frozen deaths shatter (the frost family's)
  if (el === 'arcane' || el === 'astral') return dissolve(a, false);
  if (el === 'fire' && Math.random() < 0.3) return dissolve(a, true);
  return false;
}

// ------------------------------------------------------------------ glyph: an inscribed circle, the curse's sigil above it
const SIG = { 'Amplify Damage': ['sgAmp', '#ff3d6e'], Decrepify: ['sgWeak', '#c8c24a'], 'Life Tap': ['sgDrop', '#ff2a3a'], Conviction: ['sgAmp', '#ffd860'], Inquisition: ['sgEye', '#ffae3a'], Hex: ['ar_sgHex', '#4fe8d6'],
  'Withering Hex': ['ar_sgWither', '#9ad040'], 'Blood Hex': ['ar_sgBhex', '#e8203e'], 'Mass Hysteria': ['ar_sgHyst', '#b47aff'], Puppeteer: ['ar_sgPup', '#ff46d2'], 'Marked for Death': ['ar_sgMark', '#ff3a52'],
  'Blood Moon Hex': ['moon', '#ff4a66'], 'Voodoo Doll': ['ar_sgPup', '#ff5a3a'], Doom: ['sgDoom', '#5cffb0'] };
function glyphCircle(x, y, R, col, sig, W, o = {}) {
  if (!seen(x, R + 100)) return;
  const gp = groundAt(x, y, 280), gy = gp ? gp.y : y, fit = gp ? onPlat(gp, x, R) : [x, R]; if (!fit) return;
  const cx = fit[0], hw = fit[1], dur = o.dur ?? 1.5, sq = 0.13, rot0 = rnd(TAU), deep = mul(col, 0.45), hotc = mix(col, WHITE, 0.55), n = 7, sy = gy - 172 - 10 * W.tier, ss = 62 * W.k;
  const fade = (t) => (t > dur - 0.4 ? Math.max(0, (dur - t) / 0.4) : 1);
  fx({ life: dur, layer: 'mid', paint(rd, e) {
    const t = e.t, on = clamp(t / 0.3, 0, 1), fd = fade(t), hk = beat((t - 0.28) / 0.4, 0.2), rot = rot0 + t * 0.22, k8 = on * 8;
    spr(rd, S.glow, cx, gy, hw * 2.1, hw * 0.46, 0, INK, 0.38 * fd * on, 0);
    for (let i = 0; i < 8; i++) { const wa = clamp(k8 - i, 0, 1); if (wa <= 0) break; disc(rd, S.ar_wedge, cx, gy, hw, sq, rot + i * TAU / 8, INK, 0.55 * wa * fd, 0); disc(rd, S.ar_wedge, cx, gy - 1, hw, sq, rot + i * TAU / 8, hk > 0.05 ? mix(col, hotc, hk) : col, (0.72 + 0.28 * hk) * wa * fd, 1); }
    if (on < 1) { const an = rot + (k8 - 0.5) * TAU / 8; glow(rd, cx + Math.cos(an) * hw * 0.94, gy + Math.sin(an) * hw * 0.94 * sq, 13, hotc, 1); }      // the stylus
    const sa = clamp((t - 0.14) / 0.3, 0, 1); if (sa > 0) { const sr = hw * 0.8 * (0.72 + 0.28 * easeOut(sa)); disc(rd, S.ar_star, cx, gy, sr, sq, -rot * 1.4, INK, 0.5 * sa * fd, 0); disc(rd, S.ar_star, cx, gy - 1, sr, sq, -rot * 1.4, col, (0.55 + 0.3 * hk) * sa * fd, 1); }
    spr(rd, S.glow, cx, gy - 8, hw * 2, 56, 0, deep, (0.25 + 0.3 * hk) * fd * on, 1);
    light(cx, gy - 30, hw * 1.5, col, (0.3 + 0.3 * hk) * fd * on);
  } });
  fx({ life: dur, tick(e) { if (!e.m && e.t > 0.3) { e.m = true; motes(cx, gy - 8, 9 * W.n, { r: hw * 0.85, flat: 0.08, col: hotc, rise: 80, life: 0.9 }); flashLight(cx, sy, 200, col, 0.6, 0.3); } },
    paint(rd, e) {
      const t = e.t, fd = fade(t), rot = rot0 + t * 0.22;
      for (let i = 0; i < n; i++) {      // the runes pop in round the band and hover low over it
        const pa = clamp((t - 0.2 - i * 0.045) / 0.12, 0, 1); if (pa <= 0) continue; const an = rot + i * TAU / n, z = Math.sin(an), s = 19 * W.k * (pa < 1 ? 1.6 - 0.6 * pa : 1) * (0.9 + 0.12 * z), px = cx + Math.cos(an) * hw * 0.9, py = gy + z * hw * 0.9 * sq - 17 - 4 * Math.sin(t * 3 + i), a = fd * pa * (z < 0 ? 0.6 : 1);
        glow(rd, px, py, s * 0.9, deep, 0.6 * a); spr(rd, S['rune' + ((i * 3) % 8)], px, py, s, s, 0, hotc, a, 0.3); }
      const pa = clamp((t - 0.3) / 0.14, 0, 1); if (pa > 0) {      // the sigil
        const hk = beat((t - 0.3) / 0.45, 0.18), s = ss * (o.sig ?? 1) * (pa < 1 ? 1.7 - 0.7 * pa : 1), y2 = sy - 5 * Math.sin(t * 2.6), a = fd * pa;
        spr(rd, S.glow, cx, y2, s * 1.5, s * 1.5, 0, INK, 0.45 * a, 0); glow(rd, cx, y2, s * 0.95, deep, 0.6 * a); spr(rd, S[sig], cx, y2, s, s, 0, mix(col, hotc, 0.25 + 0.5 * hk), a, 0.3);
        if (hk > 0.02) flare(rd, cx, y2, s * (0.9 + hk), hotc, hk * 0.8, 0, 0.5);
        spr(rd, S.soft, cx, (y2 + gy) / 2 + s * 0.3, gy - y2 - s * 0.6, 5, PI / 2, col, 0.22 * a, 1);      // a thread of light down to the circle
      }
    } });
}
const foeAhead = (a, reach = 640) => { let best = null, bd = reach; for (const t of G.actors) { if (t.dead || !a.enemyOf(t)) continue; const dx = (t.x - a.x) * a.face; if (dx < -30 || Math.abs(t.y - a.y) > 260 || dx >= bd) continue; bd = dx; best = t; } return best; };
function cursePt(a, sk, info) {
  const m = sk.m || {}, tg = m.at === 'self' ? null : (info.target && a.enemyOf(info.target) ? info.target : foeAhead(a)), o = tg || a;
  return { x: o.x, y: o.y, R: 3.4 * 62 * (m.r ?? 1), tg };
}

// ------------------------------------------------------------------ inkwave: a nova of darkness
function inkWave(x, y, R, W, o = {}) {
  if (!seen(x, R + 100)) return;
  const gp = groundAt(x, y, 280), gy = gp ? gp.y : y, xl = gp ? gp.x1 : -1e9, xr = gp ? gp.x2 : 1e9, rim = o.rim || TEAL, life = o.dur ?? 0.8, R0 = seeded((Math.random() * 1e5) | 0), hm = (o.h ?? 78) * W.k, NP = 7, P = [], AP = [];
  for (let i = 0; i < NP * 2; i++) P.push({ d: R0() * 0.3, h: R0(), s: 52 + R0() * 44, rot: R0() * TAU, sp: (R0() - 0.3) * 3 });
  for (let i = 0; i < 9; i++) AP.push({ a: PI * (0.1 + 0.8 * (i + R0() * 0.6) / 9), s: 40 + R0() * 34, rot: R0() * TAU });
  const ah = Math.min(R * 0.5, 170 * W.k);
  fx({ life,
    tick(e, dt) { const u = e.t / life; if (u > 0.85) return; e.acc = (e.acc || 0) + dt * N(16); const q = easeOut3(Math.min(1, u * 1.25));
      while (e.acc > 1) { e.acc--; const s = Math.random() < 0.5 ? -1 : 1, px = clamp(x + s * q * R * rnd(0.5, 1), xl, xr); if (Math.random() < 0.6) puffs(px, gy - rnd(20, hm), 1, { size: 38, grow: 1.7, speed: 20, life: 0.8, ramp: [INKP, INKT], a: 0.6, add: 0, g: -50, fin: 0.2 }); else G.parts.add({ shape: 'wisp', x: px, y: gy - rnd(10, hm), vy: -rnd(40, 110), life: rnd(0.6, 1), size: rnd(18, 30), col: PAL.shadow.body, add: 0.45, a: 0.6, fin: 0.2, curl: 40 }); } },
    paint(rd, e, u) {
      const q = easeOut3(Math.min(1, u * 1.25)), a = u < 0.55 ? 1 : 1 - (u - 0.55) / 0.45, lift = u > 0.5 ? (u - 0.5) * 70 : 0, th = 1 - 0.35 * Math.max(0, (u - 0.6) / 0.4), L = Math.max(xl, x - q * R), Rr = Math.min(xr, x + q * R);
      spr(rd, S.splat, (L + Rr) / 2, gy + 2, (Rr - L) * 1.05, 22, 0, INKT, 0.75 * a, 0);
      for (const f of AP) { const px = x + Math.cos(f.a) * q * R, py = gy - Math.sin(f.a) * q * ah - lift * 0.5, s = f.s * W.k * (0.5 + 0.6 * q) * th; spr(rd, S['puff' + (AP.indexOf(f) & 3)], px, py, s, s, f.rot + e.t, INKP, 0.5 * a * (1 - u * 0.5), 0); if (AP.indexOf(f) % 2 === 0) spr(rd, S.streak, px, py - s * 0.3, 34, 3.5, -Math.atan2(Math.cos(f.a) * ah, -Math.sin(f.a) * R), rim, 0.5 * a * (0.4 + 0.6 * (Math.sin(f.a * 9 + e.t * 20) > 0)), 1); }
      for (const s of [-1, 1]) {
        const fx0 = clamp(x + s * q * R, xl, xr);
        for (let i = 0; i < NP; i++) { const p = P[i + (s > 0 ? NP : 0)], sz = p.s * W.k * (0.6 + 0.6 * q) * th, px = fx0 - s * p.d * R * q, py = gy - p.h * hm * (0.3 + 0.7 * q) - lift - sz * 0.22; spr(rd, S['puff' + (i & 3)], px, py, sz, sz, p.rot + e.t * p.sp * s, INKP, 0.94 * a, 0); }
        for (let j = 0; j < 4; j++) { const on = Math.sin(j * 3.3 + e.t * 26 + s) > -0.3 ? 1 : 0.25; spr(rd, S.streak, fx0 + s * (16 - j * 7), gy - 12 - j * hm * 0.33 * (0.3 + 0.7 * q) - lift, 30 + 8 * j, 4, s * -1.15, rim, 0.85 * a * on, 1); }      // the broken rim on the leading edge
        spr(rd, S.streak, fx0 - s * R * q * 0.12, gy - 2, R * q * 0.36, 4, 0, rim, 0.55 * a, 1);
      }
      light(x, gy - 40, R * 1.2 * q, rim, 0.22 * a);
    } });
  if (o.feathers) flakes(x, gy - 110, 12 * W.n, { shape: 'feather', col: [0.06, 0.05, 0.09], add: 0, r: R * 0.7, flat: 0.5, fall: 110, size: 9, life: 1.5, floor: gy, curl: 90 });
  if (o.smoke) after(0.15, () => smoke(x, gy - 40, 7 * W.n, { r: R * 0.5, size: 70, life: 2.2, rise: 24, col: [0.1, 0.09, 0.13], a: 0.5, front: true }));
  if (o.moon) { const my = gy - 250 * W.k, mr = 34 * W.k; fx({ life: 1.4, layer: 'back', paint(rd, e, u) { const a = Math.min(1, e.t * 5, (1 - u) * 3), yy = my - 20 * easeOut(u); glow(rd, x, yy, mr * 2.6, [0.75, 0.6, 1], 0.5 * a); flare(rd, x, yy, mr * 3.4, [0.9, 0.85, 1], 0.6 * a, 0.3 + e.t * 0.2, 0.7); spr(rd, S.dot, x, yy, mr * 2.7, mr * 2.7, 0, BLACK, a, 0); spr(rd, S.moon, x + 2, yy - 1, mr * 2.4, mr * 2.4, 2.4, VRIM, 0.5 * a, 1); } }); }
  flashLight(x, gy - 40, R * 1.3, rim, 0.4, 0.3);
}

// ------------------------------------------------------------------ hexshield and orbitrunes: what a buff wears while it lasts
/** One look per hero and slot that lives as long as the buff: restarts if it is cast again. */
function worn(f, sk, slot, layers) {
  const old = f[slot]; if (old && old.live && old.id === sk.id) { old.t0 = G.time; return null; }
  const st = { id: sk.id, live: true, t0: G.time, out: -1 }; f[slot] = st;
  layers.forEach((L, i) => fx({ life: 3600, layer: L.layer,
    tick(e) { if (i === 0) { const has = !f.dead && !f.remove && f.buffs.some(b => b.id === sk.id) && f[slot] === st; if (!has && st.out < 0) st.out = G.time; if (st.out >= 0 && G.time - st.out > 0.3) st.live = false; if (L.tick && st.live) L.tick(st, G.time - st.t0); } return st.live; },
    paint(rd) { if (seen(f.x, 200)) L.paint(rd, st, G.time - st.t0, st.out >= 0 ? Math.max(0, 1 - (G.time - st.out) / 0.3) : 1); } }));
  return st;
}
const SHELL = { 'Prismatic Ward': { col: MAG, inn: CYAN }, 'Anti-Magic Shell': { col: TEAL, inn: [0.7, 1, 0.95], ink: 1 }, 'Runic Shield': { col: [0.45, 0.8, 1], inn: TEAL, runes: 1, ink: 1 },
  'Cloak of Shadows': { col: [0.6, 0.42, 0.95], inn: TEAL, ink: 1 }, 'Eclipse Veil': { col: [0.8, 0.72, 1], inn: TEAL, ink: 1 } };
function hexShield(f, sk, T) {
  const D = SHELL[sk.name] || (sk.el === 'shadow' ? { col: TEAL, inn: PAL.shadow.core, ink: 1 } : { col: pal(sk.el).body, inn: pal(sk.el).cyan || CYAN }), R = Math.max(66, f.h * 0.74);
  const st = worn(f, sk, '_hexFx', [{ paint(rd, st2, t, out) {
    const cx = f.x, cy = f.cy - 2, fk = Math.max(0, 1 - t / 0.5), hitk = Math.max(0, 1 - (G.time - (st2.hitT || -9)) / 0.3), r = R * (0.5 + 0.5 * back(t / 0.2)) * (1 + 0.06 * hitk), A = (0.3 + 0.05 * Math.sin(t * 2.3) + 0.7 * fk + 0.4 * hitk) * out;
    if (D.ink) spr(rd, S.glow, cx, cy, r * 2.3, r * 2.3, 0, INK, 0.2 * out, 0);
    spr(rd, S.shell, cx, cy, r * 2, r * 2.1, t * 0.14, D.col, A, 1); spr(rd, S.shell, cx, cy, r * 1.9, r * 2, 2 - t * 0.2, D.inn, A * 0.5, 1);
    if (fk > 0) { const q = 1 + 0.6 * easeOut3(1 - fk); spr(rd, S.shock, cx, cy, r * 2 * q, r * 2.1 * q, 0, D.col, 0.8 * fk * fk, 1); }
    if (D.runes) for (let i = 0; i < 4; i++) { const an = t * 0.9 + i * TAU / 4, z = Math.sin(an); if (z < -0.2) continue; const px = cx + Math.cos(an) * r * 0.86, py = cy + Math.sin(an * 0.5 + i) * r * 0.5; spr(rd, S['rune' + (i * 2 + 1)], px, py, 17, 17, 0, D.inn, (0.5 + 0.4 * z) * out, 0.5); }
    spr(rd, S.streak, cx, f.y - 2, r * 2.2, 6, 0, D.col, (0.35 + 0.5 * fk) * out, 1);
    light(cx, cy, r * 2.4, D.col, (0.2 + 0.5 * fk) * out);
  } }]);
  if (!st) return true;
  motes(f.x, f.cy, 7 * T.W.n, { r: R * 0.8, col: D.inn, rise: 50, life: 0.7 }); flashLight(f.x, f.cy, R * 3, D.col, 0.7, 0.3);
  return true;
}
// per skill: colour, trail, glyphs, orbits [tilt, radius, radians a second, runes], height over the middle, rune size
const ORB = {
  'Archon Form': { col: MAG, tr: CYAN, set: [2, 6, 3], rings: [[-0.95, 62, 4.4, 1], [0, 72, -3.6, 1], [0.95, 62, 4, 1]], z: 0, s: 23 },      // an atom: three crossing orbits
  'Soul Drum': { col: [1, 0.7, 0.24], tr: [0.21, 0.86, 0.75], set: [1, 4, 6, 0], rings: [[0.06, 78, 1.7, 4]], z: -8, s: 21, drum: 1 },      // kicked out on the beat
  'Witching Hour': { col: [0.8, 0.72, 1], tr: [0.42, 0.28, 0.78], set: ['moon'], rings: [[0, 46, 1, 3]], z: 82, s: 23, bob: 1, flat: 0.26, pool: 1 },      // slow moons over her head
  'Dark Pact': { col: [1, 0.18, 0.3], tr: [0.52, 0.06, 0.12], set: [0, 3, 5, 7], rings: [[-0.22, 76, 1.7, 2], [0.26, 56, -2.7, 2]], z: -4, s: 21, pool: 1 },      // two counter-turning bands at the waist
  'Unholy Command': { col: [0.54, 1, 0.31], tr: [0.18, 0.54, 0.07], set: [4, 1, 6, 2, 7], rings: [[0, 42, 1.25, 5]], z: 78, s: 17, flat: 0.3 },      // a crown of grave runes
};
const orbOf = (sk) => ORB[sk.name] || (sk.el === 'shadow'
  ? { col: [0.72, 0.5, 0.98], tr: TEAL, set: [5, 0, 7], rings: sk.m && sk.m.transform ? [[-0.5, 68, -2.6, 2], [0.5, 54, 3.2, 2]] : [[-0.3, 64, -2.3, 3]], z: 0, s: 20, ink: 1 }
  : { col: sk.el === 'astral' ? PAL.astral.core : MAG, tr: CYAN, set: [2, 4, 6], rings: sk.m && sk.m.transform ? [[0.6, 70, 3, 2], [-0.6, 58, -3.6, 2]] : [[0.35, 66, 2.7, 3]], z: 0, s: 21 });
function orbitRunes(f, sk, T) {
  const D = orbOf(sk), deep = mul(D.col, 0.4), hotc = mix(D.col, WHITE, 0.6), k = f.h / 100, flat = D.flat ?? 0.32, ph0 = rnd(TAU);
  const half = (near) => (rd, st, t, out) => {
    const grow = back(t / 0.4), fk = Math.max(0, 1 - t / 0.6), kick = D.drum ? 1 + 0.2 * beat(frac(t * 1.6), 0.12) : 1; let gi = 0;
    if (!near) { if (fk > 0) { const q = easeOut3(1 - fk); spr(rd, S.shock, f.x, f.y - 2, 260 * q * k, 44 * q, 0, D.col, 0.8 * fk * out, 1); } if (D.pool) spr(rd, S.glow, f.x, f.y - 2, 190 * k, 30, 0, D.tr, 0.3 * out, 1); }
    for (const [tilt, rad, spd, n] of D.rings) for (let i = 0; i < n; i++, gi++) {
      const an = ph0 + gi * 1.7 + t * spd + i * TAU / n, z = Math.sin(an); if ((z >= 0) !== near) continue;
      const R = rad * k * grow * kick, cyy = f.cy - D.z * k, at = (q) => [f.x + Math.cos(q) * R, cyy + Math.sin(q) * R * flat + tilt * Math.cos(q) * R * 0.6 + (D.bob ? Math.sin(t * 2 + gi * 2.1) * 6 : 0)];
      const [px, py] = at(an), sc = (0.86 + 0.2 * z) * (1 + 0.5 * fk), s = D.s * k * sc, a = out * (z < 0 ? 0.6 : 1) * Math.min(1, t * 6), id = D.set[gi % D.set.length], d = Math.sign(spd);
      let qx = px, qy = py; for (let j = 1; j <= 3; j++) { const [rx, ry] = at(an - d * j * 0.16); seg(rd, S.ribbon, qx, qy, rx, ry, s * 0.5 * (1 - j * 0.25), D.tr, 0.55 * a * (1 - j * 0.28), 1, 1); qx = rx; qy = ry; }      // a short trail
      glow(rd, px, py, s * 0.75, INK, (D.ink ? 0.8 : 0.5) * a, 0); glow(rd, px, py, s * 1.05, deep, 0.7 * a);
      spr(rd, typeof id === 'string' ? S[id] : S['rune' + id], px, py, s, s, typeof id === 'string' ? 0.5 : 0, hotc, a, 0.3);
      if (near && gi < 3) light(px, py, 80, D.col, 0.3 * out);
    }
  };
  const st = worn(f, sk, '_orbFx', [{ layer: 'mid', paint: half(false), tick(st2, t) { if (G.frame % 9 === 0 && seen(f.x)) motes(f.x + rnd(-40, 40) * k, f.cy - D.z * k + rnd(-20, 20), 1, { r: 4, col: D.tr, rise: 40, life: 0.6, size: 7 }); } }, { paint: half(true) }]);
  if (!st) return true;
  motes(f.x, f.cy, 8 * T.W.n, { r: 50, col: hotc, rise: 90, life: 0.7 }); flashLight(f.x, f.cy, 260, D.col, 0.7, 0.3);
  return true;
}
const DARKISH = { arcane: 1, astral: 1, shadow: 1 };
function buffFx(a, sk, info, T) {
  const f = info.f || a; if (!f || !f.buffs) return false;
  if (ORB[sk.name]) return orbitRunes(f, sk, T);
  if (!DARKISH[sk.el]) return false;
  if (sk.fx === 'shield') return hexShield(f, sk, T);
  if (sk.fx === 'aura' || sk.fx === 'transform') return orbitRunes(f, sk, T);
  return false;
}

// ------------------------------------------------------------------ lens: a black hole, its disc, its collapse
const DOP_NEAR = [0.4, 0.88, 1], DOP_FAR = [0.91, 0.23, 0.77], DISC = [0.5, 0.3, 0.95];
const horizon = (r) => clamp(r * 0.12, 13, 28);
function lensTele(o, e, T) {
  if (T.hostile) return null; if (o.aftershock) return { draw() {} };
  const x = o.x, y = o.y, r = o.r, ry = o.ry || r * 0.7, hm = horizon(r), dr = Math.min(r * 0.82, hm * 6), ST = [], gp = groundAt(x, y, ry + 80), fit = gp ? onPlat(gp, x, r) : null;
  for (let i = 0; i < 14; i++) ST.push({ a0: rnd(TAU), ph: Math.random(), sp: rnd(0.9, 1.5) });
  const streaks = (rd, tt, g, near) => { for (const s of ST) { const ph = frac(tt * s.sp + s.ph), an = s.a0 + 5 * ph * ph, z = Math.sin(an); if ((z >= 0) !== near) continue; const rs = lerp(r, hm, ph * (2 - ph)), px = x + Math.cos(an) * rs, py = y + z * rs * 0.34, rot = Math.atan2(Math.cos(an) * 0.34 * (1 + ph) - z * 0.5, -z * (1 + ph) - Math.cos(an) * 0.5); spr(rd, S.taper, px, py, 30 + 34 * ph, 5, rot, Math.cos(an) < 0 ? DOP_NEAR : DOP_FAR, Math.sin(ph * PI) * 0.8 * g, 1); } };
  return {
    tick(e2, dt, u) { e2.acc = (e2.acc || 0) + dt * N(22); while (e2.acc > 1) { e2.acc--; const an = rnd(TAU), d = r * rnd(0.6, 1.05), c = Math.cos(an), s = Math.sin(an) * ry / r; G.parts.add({ shape: 'mote', x: x + c * d, y: y + s * d, vx: -c * d * 2.4, vy: -s * d * 2.4, life: 0.38, size: rnd(6, 11), size2: 2, col: Math.random() < 0.5 ? DOP_NEAR : MAG, a: 0.8, fin: 0.25 }); } },
    draw(rd, e2, u) {
      const tt = u * o.delay, g = easeOut3(Math.min(1, tt / 0.18)), h = hm * g * (0.8 + 0.2 * u), D = dr * g * (0.75 + 0.25 * u), sh = 1 + 0.03 * Math.sin(tt * 40);
      spr(rd, S.glow, x, y, D * 2.8, D * 1.7, 0, INK, 0.55 * g, 0);
      if (fit) spr(rd, S.streak, fit[0], gp.y - 2, fit[1] * 2, 4, 0, DISC, 0.3 * g, 1);      // the reach of its pull, thin on the floor
      streaks(rd, tt, g, false);
      disc(rd, S.ar_disc, x, y, D, 0.3, tt * 5, DISC, 0.55 * g, 1);
      sprM(rd, S.ar_dop, x, y, D * 2 * sh, 0, 0, D * 0.6, DOP_NEAR, 0.9 * g, 1); sprM(rd, S.ar_dop, x, y, -D * 2 * sh, 0, 0, D * 0.6, DOP_FAR, 0.75 * g, 1);
      spr(rd, S.dome, x, y - h * 1.0, h * 4.1, h * 2.0, 0, [0.82, 0.8, 1], 0.6 * g, 1);      // the far half of the disc, bent up over the hole
      spr(rd, S.glow, x, y, h * 3.6, h * 3.6, 0, BLACK, 0.95 * g, 0); spr(rd, S.dot, x, y, h * 2.6, h * 2.6, 0, BLACK, 1, 0);
      spr(rd, S.ringT, x, y, h * 2.3, h * 2.3, tt * 3, VRIM, (0.7 + 0.3 * Math.sin(tt * 31)) * g, 1);
      sprM(rd, S.ar_near, x, y, D * 2, 0, 0, D * 0.6, [0.8, 0.92, 1], 0.75 * g, 1);
      streaks(rd, tt, g, true);
      light(x, y, r * 1.3, DISC, 0.35 * g);
    } };
}
function lensPop(o, e, T) {
  if (T.hostile) return false;
  const W = T.W, x = o.x, y = o.y, r = o.r, ry = o.ry || r * 0.7;
  if (!seen(x, r + 100)) return true;
  if (o.aftershock) { fx({ life: 0.24, paint(rd, e2, u) { const q = 0.3 + 0.7 * easeOut3(u); spr(rd, S.shock, x, y, r * 2 * q, ry * 2 * q, 0, MAG, 0.5 * (1 - u), 1); spr(rd, S.shock, x, y, r * 1.9 * q, ry * 1.9 * q, 0, CYAN, 0.4 * (1 - u), 1); } }); return true; }
  const gp = groundAt(x, y, Math.max(120, ry + 60)), gy = gp ? gp.y : null, hm = horizon(r), big = T.fx === 'bigbang';
  if (T.mine && W.big) hitStop(0.045);
  fx({ life: 0.13, paint(rd, e2, u) { const h = hm * (1 - u); spr(rd, S.glow, x, y, h * 3.4, h * 3.4, 0, BLACK, 0.9, 0); spr(rd, S.dot, x, y, h * 2.4, h * 2.4, 0, BLACK, 1, 0); spr(rd, S.streak, x, y, r * 1.7 * (1 - u * 0.6), 6, 0, VRIM, 1 - u, 1); spr(rd, S.streak, x, y, r * 0.8 * (1 - u * 0.6), 4, PI / 2, VRIM, 0.8 * (1 - u), 1); } });      // it falls into itself
  fx({ t: -0.07, life: 0.36, paint(rd, e2, u) { const q = 0.22 + 0.78 * easeOut3(u), a = (1 - u) * (1 - u);      // then lets go: a ring at the pull radius, black under a white rim, fringed
    spr(rd, S.shock, x, y, r * 1.93 * q, ry * 1.93 * q, 0, BLACK, 0.8 * a, 0); spr(rd, S.shock, x, y, r * 2.07 * q, ry * 2.07 * q, 0, MAG, 0.7 * a, 1); spr(rd, S.shock, x, y, r * 1.86 * q, ry * 1.86 * q, 0, CYAN, 0.55 * a, 1); spr(rd, S.shock, x, y, r * 2 * q, ry * 2 * q, 0, VRIM, a, 1);
    if (u < 0.3) flare(rd, x, y, r * 0.5 * (1 + u), VRIM, 1 - u * 3.3, 0, 0.4); } });
  after(0.07, () => {
    puffs(x, y, 8 * W.n, { r: r * 0.12, size: r * 0.36, grow: 1.6, speed: r * 2.3, life: 0.5, ramp: [INKT, INKP], a: 0.8, add: 0, drag: 3, g: -10 });
    sparks(x, y, 10 * W.n, { col: [0.82, 0.74, 1], cool: mul(MAG, 0.6), speed: r * 4, life: 0.5, floor: gy, g: 500 });
    shards(x, y, 5 * W.n, { col: CYAN, speed: r * 3, size: 8, life: 0.6, add: 0.7, floor: gy });
    flashLight(x, y, r * 2.4, [0.7, 0.5, 1], 0.9, 0.32);
    if (W.big) shake(5 + W.tier * 2); if (W.ult || big) shockwave(x, y, VRIM, 0.9);
    if (gy != null) mark('burn', x, gy, r * 1.3, { el: 'arcane', dur: 3 });
    if (big) {      // the Big Bang: everything it swallowed comes back out as glass and light
      explode(x, y, r * 0.62, 'arcane', W, { quiet: true, air: true });
      for (let i = N(14 * W.n); i > 0; i--) { const an = rnd(TAU), v = r * rnd(1.4, 3.4); G.parts.add({ shape: 'ar_glass', x, y, vx: Math.cos(an) * v, vy: Math.sin(an) * v * 0.8 - 120, g: 700, life: rnd(0.6, 1.1), size: rnd(10, 18) * W.k, asp: 2, rot: rnd(TAU), spin: rnd(-10, 10), col: SPEC[i % 5], add: 0.35, floor: gy, bounce: 0.3 }); }
      fx({ t: -0.12, life: 0.5, paint(rd, e2, u) { const q = 0.3 + 0.9 * easeOut3(u), a = (1 - u) * (1 - u); spr(rd, S.shock, x, y, r * 2.2 * q, ry * 2.2 * q, 0, VIOLET, 0.6 * a, 1); } });
    }
  });
  return true;
}

// ------------------------------------------------------------------ rift: a tear in the world
const RIFT = { smoke: 1, wormhole: 1, feather: 1 };
function rift(x, gy, W, o = {}) {
  if (!seen(x, 200)) return;
  const life = o.life ?? 0.62, H = 158 * W.k, Wd = 52 * W.k, cy = gy - H * 0.5 - 2, ST = [], haze = o.haze || [0.1, 0.3, 0.45];
  for (let i = 0; i < 8; i++) ST.push([rnd(-0.2, 0.2), rnd(-0.36, 0.36), rnd(TAU)]);
  fx({ life,
    tick(e) { if (G.frame % 4 === 0 && e.t < life * 0.8) sparks(x + rnd(-1, 1) * Wd * 0.4, cy + rnd(-0.42, 0.42) * H, 1, { col: CYAN, cool: mul(RED, 0.5), speed: 150, life: 0.35, floor: gy });
      if (o.suck && G.frame % 2 === 0 && e.t < life * 0.7) { const an = rnd(TAU); G.parts.add({ shape: 'mote', x: x + Math.cos(an) * 100, y: cy + Math.sin(an) * 100, vx: -Math.cos(an) * 330, vy: -Math.sin(an) * 330, life: 0.28, size: 9, size2: 2, col: [0.72, 0.62, 1], fin: 0.2 }); } },
    paint(rd, e, u) {
      const op = u < 0.14 ? back(u / 0.14) : u > 0.84 ? 1 - easeIn((u - 0.84) / 0.16) : 1 + 0.04 * Math.sin(e.t * 34), w = Wd * op, hh = H * (0.85 + 0.15 * Math.min(1, u * 7));
      spr(rd, S.glow, x, cy, w * 3, hh * 1.25, 0, INK, 0.45 * Math.min(1, op), 0);
      spr(rd, S.ar_slit, x, cy, w * 1.26 + 4, hh * 1.05, 0, INK, 1, 0);
      spr(rd, S.ar_slit, x - w * 0.1 - 1.5, cy, w * 1.08, hh * 1.02, 0, RED, 0.95, 0.75); spr(rd, S.ar_slit, x + w * 0.1 + 1.5, cy, w * 1.08, hh * 1.02, 0, CYAN, 0.95, 0.75);
      spr(rd, S.ar_slit, x, cy, w, hh, 0, [0.86, 0.82, 1], 0.9, 0.4);      // the pale seam
      spr(rd, S.ar_slit, x, cy, Math.max(0, w * 0.86 - 3), hh * 0.97, 0, BLACK, 1, 0);
      spr(rd, S.glow, x, cy + hh * 0.12, w * 0.75, hh * 0.6, 0, haze, 0.5 * Math.min(1, op), 1);
      for (const s of ST) { const tw = 0.5 + 0.5 * Math.sin(e.t * 13 + s[2]), z = 3 + 7 * tw; spr(rd, S.mote, x + s[0] * w, cy + s[1] * hh, z, z, 0, WHITE, tw * Math.min(1, op), 1); }
      light(x, cy, 170, [0.5, 0.35, 0.85], 0.4 * Math.min(1, op));
    } });
  after(life - 0.03, () => { fx({ life: 0.1, paint(rd, e, u) { spr(rd, S.streak, x, cy, H * 1.3 * (1 - u * 0.4), 6, PI / 2, WHITE, 1 - u, 1); spr(rd, S.streak, x, cy, H * 1.4, 16, PI / 2, haze, 0.6 * (1 - u), 1); } }); sparks(x, cy, 6, { col: CYAN, cool: mul(RED, 0.5), speed: 240, life: 0.35, floor: gy }); });      // it snaps shut down the seam
  flashLight(x, cy, 220, [0.5, 0.35, 0.85], 0.6, 0.25);
}
function blinkFx(a, sk, info, T) {
  if (!RIFT[sk.fx]) return false;
  const W = T.W, g0 = groundAt(info.x0, info.y0, 200), y0 = g0 ? g0.y : info.y0, x0 = info.x0, x1 = a.x, y1 = a.y, haze = sk.fx === 'wormhole' ? [0.3, 0.15, 0.6] : undefined;
  rift(x0, y0, W, { suck: true, life: 0.5, haze }); after(0.05, () => rift(x1, y1, W, { life: 0.62, haze }));
  fx({ life: 0.26, layer: 'mid', paint(rd, e, u) { const a2 = (1 - u) * (1 - u); seg(rd, S.taper, x0, y0 - 70, x1, y1 - 70, 22 * (1 - u), INKT, 0.8 * a2, 0); seg(rd, S.taper, x0, y0 - 72, x1, y1 - 72, 4, TEAL, 0.6 * a2, 1); } });      // the way through, for a blink of an eye
  if (sk.fx === 'feather') for (const [fx1, fy1] of [[x0, y0], [x1, y1]]) flakes(fx1, fy1 - 90, 6, { shape: 'feather', col: [0.06, 0.05, 0.09], add: 0, r: 40, fall: 120, size: 9, life: 1.2, floor: fy1, curl: 90 });
  return true;
}

// ------------------------------------------------------------------ tendrils: ink tentacles out of glowing cracks
// the four manners: a grabber rises, arches over its foe and coils; a whip lashes; a stub writhes in a coil; a reacher leans in and curls down
const TKIND = [{ L: 165, w: 21, lean: 0.5, bend: 0.2, curl: 0.5, rip: 0.14, sp: 5 }, { L: 200, w: 13, lean: -0.2, bend: -0.04, curl: 0.25, rip: 0.34, sp: 9 }, { L: 92, w: 25, lean: 0.1, bend: 0.3, curl: 0.95, rip: 0.1, sp: 4 }, { L: 140, w: 17, lean: 0.9, bend: 0.22, curl: 0.3, rip: 0.2, sp: 6 }];
const TN = 8;
function drawTendril(rd, t, tm, grow, rim, a) {
  if (grow <= 0.02) return;
  const K = t.K, L = K.L * t.k * grow, sl = L / (TN - 1); let px = t.x, py = t.gy + 5, hd = -PI / 2 + t.d * K.lean * 0.45, ox = 0, oy = 0, has = false;
  for (let i = 1; i < TN; i++) {
    const v = i / (TN - 1); hd += t.d * (K.bend * (0.5 + v) + K.curl * v * v * (0.7 + 0.3 * Math.sin(tm * 2 + t.ph))) * grow + Math.sin(i * 0.9 - tm * K.sp + t.ph) * K.rip * (0.3 + v);
    const c = Math.cos(hd), s = Math.sin(hd), qx = px + c * sl, qy = py + s * sl, w = K.w * t.k * (1 - v * 0.8) * (i === 1 ? 1.3 : 1);
    seg(rd, S.ar_limb, px, py, qx, qy, w, INKT, a, 0, w * 0.42);
    let nx = s, ny = -c; if (nx * -0.5 + ny * -0.85 < 0) { nx = -nx; ny = -ny; }      // the lit side: up and to the left
    const rx = (px + qx) / 2 + nx * w * 0.34, ry = (py + qy) / 2 + ny * w * 0.34;
    if (has && i < TN - 1) seg(rd, S.line, ox, oy, rx, ry, 3.2 - v * 1.6, rim, 0.8 * a * (0.45 + 0.55 * (nx * -0.5 + ny * -0.85)), 1, 1);
    ox = rx; oy = ry; has = true; px = qx; py = qy;
  }
}
function mkTendrils(x, gy, R, n, xl, xr, W, foes) {
  const R0 = seeded((Math.random() * 1e5) | 0), list = [];
  for (let i = 0; i < n; i++) {
    const foe = foes && foes[i >> 1] && i % 2 === 0 ? foes[i >> 1] : null, K = TKIND[foe ? 0 : 1 + (i % 3)]; let tx = foe ? foe.x + (R0() < 0.5 ? -1 : 1) * (foe.w * 0.5 + 16) : x + ((i + 0.5) / n * 2 - 1 + (R0() - 0.5) * 0.25) * R;
    tx = clamp(tx, xl + 8, xr - 8); const d = foe ? Math.sign(foe.x - tx) || 1 : (Math.sign(x - tx) || 1);
    list.push({ x: tx, gy, K, d, k: W.k * (0.8 + R0() * 0.4) * (foe ? Math.max(1, foe.h / 120) : 1), ph: R0() * TAU, t0: R0() * 0.2, out: R0() * 0.4 });
  }
  return list.sort((p, q) => p.K.w - q.K.w);
}
const roots = (rd, list, rim, a, tm) => { for (const t of list) { spr(rd, S.scorch, t.x, t.gy + 2, 86 * t.k, 16, 0, INK, 0.85 * a, 0); spr(rd, S.crack, t.x, t.gy + 2, 74 * t.k, 14, 0, rim, (0.6 + 0.3 * Math.sin(tm * 5 + t.ph)) * a, 1); spr(rd, S.glow, t.x, t.gy - 2, 60 * t.k, 20, 0, rim, 0.3 * a, 1); } };
function tendrils(x, y, R, W, o = {}) {
  if (!seen(x, R + 100)) return;
  const gp = groundAt(x, y, 280), gy = gp ? gp.y : y, xl = gp ? gp.x1 : -1e9, xr = gp ? gp.x2 : 1e9, rim = o.rim || TEAL, hold = o.hold ?? 0.7, life = 0.3 + hold + 0.75;
  let foes = null; if (o.owner) { foes = []; for (const t of G.actors) if (!t.dead && o.owner.enemyOf(t) && Math.abs(t.x - x) < R && Math.abs(t.y - gy) < 90 && foes.length < 4) foes.push(t); }
  const list = mkTendrils(x, gy, R, o.n ?? 8, xl, xr, W, foes);
  const gr = (t, tm) => (tm < t.t0 ? 0 : Math.min(back((tm - t.t0) / 0.3), 1.08) * (tm > 0.3 + hold + t.out ? Math.max(0, 1 - easeIn((tm - 0.3 - hold - t.out) / 0.32)) : 1));
  fx({ life, layer: 'mid', paint(rd, e, u) { roots(rd, list, rim, Math.min(1, e.t * 8, (1 - u) * 4), e.t); light(x, gy - 40, R * 1.4, rim, 0.3 * Math.min(1, (1 - u) * 3)); } });
  fx({ life, tick(e) { if (G.frame % 6 === 0 && e.t < life - 0.4) { const t = list[(Math.random() * list.length) | 0]; G.parts.add({ shape: 'wisp', x: t.x + rnd(-12, 12), y: gy - rnd(10, 80), vy: -rnd(40, 100), life: rnd(0.5, 0.9), size: rnd(16, 28), col: PAL.shadow.body, add: 0.45, a: 0.6, fin: 0.2, curl: 40 }); } },
    paint(rd, e) { for (const t of list) drawTendril(rd, t, e.t, gr(t, e.t), rim, 1); } });
  for (const t of list) { puffs(t.x, gy - 8, 2, { size: 30, grow: 1.6, speed: 60, life: 0.45, ramp: [INKP, INKT], a: 0.7, add: 0, g: -30 }); if (Math.random() < 0.6) sparks(t.x, gy - 4, 2, { col: rim, cool: TDEEP, speed: 200, life: 0.35, floor: gy, dir: -PI / 2, arc: 1.4 }); }
  flashLight(x, gy - 40, R * 1.4, rim, 0.5, 0.3);
}
// a void zone: a pool of ink, cracks breathing under it, tendrils that never rest
function voidZone(o, e, T) {
  if (T.hostile || o.style !== 'field') return null;
  const W = T.W, rx = o.rx; let list = null;
  return {
    tick(e2) { if (!list) { const gp = groundAt(e2.x, e2.y - 10, 200); list = mkTendrils(e2.x, e2.y, rx * 0.85, 5, gp ? Math.max(gp.x1, e2.x - rx) : e2.x - rx, gp ? Math.min(gp.x2, e2.x + rx) : e2.x + rx, { k: W.k * 0.8 }, null); }
      if (G.frame % 8 === 0) G.parts.add({ shape: 'wisp', x: e2.x + rnd(-rx, rx) * 0.9, y: e2.y - 6, vy: -rnd(30, 80), life: rnd(0.7, 1.2), size: rnd(18, 30), col: PAL.shadow.body, add: 0.4, a: 0.6, fin: 0.2, curl: 40 }); },
    draw(rd, e2, fade) {
      spr(rd, S.splat, e2.x, e2.y + 2, rx * 2.2, 26, 0, INKT, 0.95 * fade, 0); spr(rd, S.seams, e2.x, e2.y + 3, rx * 1.8, 15, 0, TEAL, (0.35 + 0.25 * Math.sin(e2.t * 2.4)) * fade, 1);
      for (let j = 0; j < 5; j++) spr(rd, S.streak, e2.x + ((j + 0.5) / 5 * 2 - 1) * rx, e2.y - 2, rx * 0.34, 4, 0, TEAL, fade * (Math.sin(j * 2.7 + e2.t * 3) > -0.2 ? 0.7 : 0.15), 1);
      spr(rd, S.glow, e2.x, e2.y - 22, rx * 1.9, 76, 0, PAL.shadow.deep, 0.3 * fade, 0.5);
      if (list) { roots(rd, list, TEAL, fade * 0.7, e2.t); for (const t of list) drawTendril(rd, t, e2.t, Math.min(1, Math.max(0, (e2.t - t.t0) * 3)) * fade, TEAL, 1); }
      light(e2.x, e2.y - 30, rx * 1.6, TEAL, 0.25 * fade);
    } };
}

// ------------------------------------------------------------------ wiring
const isRing = (a, sk, info) => info.shape === 'ring';
const curseMine = (sk) => !!(DEFS.skill[sk.name] && DEFS.skill[sk.name].curse) || sk.fx === 'sigil' || sk.fx === 'smoke' || sk.fx === 'eclipse' || sk.fx === 'crow';
function curseFx(a, sk, info, T) {
  if (!curseMine(sk)) return false;
  const p = cursePt(a, sk, info), W = T.W;
  if (sk.fx === 'sigil') { const s = SIG[sk.name], col = s ? hex(s[1]) : sk.el === 'shadow' ? TEAL : pal(sk.el).body; glyphCircle(p.x, p.y, p.R, col, s ? s[0] : 'sgEye', W); return true; }
  inkWave(p.x, p.y, p.R, W, { smoke: sk.fx === 'smoke', moon: sk.fx === 'eclipse', feathers: sk.fx === 'crow', rim: sk.el === 'blood' ? [1, 0.25, 0.3] : TEAL });
  return true;
}
const lens = { tele: lensTele, blast: lensPop };
const lensLook = { tele: (o, e, T) => (T.role === 'aoe' || T.role === 'corpse' || o.pull ? lensTele(o, e, T) : null), blast: (o, e, T) => (T.role === 'aoe' || T.role === 'corpse' || o.pull ? lensPop(o, e, T) : false) };

export const DEFS = {
  fx: {
    chromawave: { name: 'Chromatic Nova', cat: 'arcane', desc: 'Two bands of two-faced glass facets race out along the floor under a magenta / cyan fringed arc of glass, glinting; big spectral shards are flung out on arcs and chip where the wave breaks.', uses: 'Chromatic Wave; novas with the prism fx.' },
    dissolve: { name: 'Dither Dissolve', cat: 'arcane', desc: 'The slain monster flashes once, then its own sprite is eaten from the head down in coarse cells under a scan line, the edge cells white-hot then magenta, lost cells streaming up white, magenta, violet, cyan; fire kills sometimes crumble to black ash with an ember edge.', uses: 'Monsters killed by arcane / astral damage; 30% of fire kills.' },
    souls: { name: 'Soul Wisps', cat: 'shadow', desc: 'Teal wisps with swaying ribbon tails rise out of the slain, then streak home to the hero ever faster and pop into him in a small ring (frost blue for the Death Knight).', uses: 'Kills with shadow damage; every Necromancer and Death Knight kill (rate-limited).' },
    glyph: { name: 'Inscribed Glyph Circle', cat: 'arcane', desc: 'A band drawn on wedge by wedge behind a bright stylus on the floor, a heptagram fading in, runes popping in round it, and the curse\'s own sigil in its own colour above on a thread of light; dark hairlines under bright strokes.', uses: 'The sigil curses (Amplify Damage, Decrepify, Life Tap, Withering / Blood / Blood Moon Hex, Mass Hysteria, Puppeteer, Marked for Death, Voodoo Doll, Conviction, Hex); Doom with its skull.' },
    inkwave: { name: 'Ink Wave', cat: 'shadow', desc: 'Two fronts of shaded black ink puffs (normal blend) roll out along the floor under a thin broken teal rim with a low arc of ink over them; the band lifts and thins, ink and wisps lifting off.', uses: 'Terror, Doom, curses with the smoke / eclipse / crow fx (Smoke Bomb, Eclipse with its black moon, Eye Gouge with feathers); under Gorefiend\'s Grasp.' },
    hexshield: { name: 'Hex Shield', cat: 'arcane', desc: 'A hex-celled shell round the hero, far brighter at the rim, two layers counter-turning; it snaps out with a ring on cast, then stays as a quiet shell for the buff\'s life and flares when he is struck.', uses: 'Shield buffs of arcane / astral / shadow: Prismatic Ward, Anti-Magic Shell, Runic Shield (with runes), Cloak of Shadows, Eclipse Veil.' },
    orbitrunes: { name: 'Orbiting Runes', cat: 'arcane', desc: 'Each empowerment\'s own runes, colour and orbits (the far half drawn behind the hero), each rune a dark-edged glyph on a glow with a short trail; kicked out of him on cast, then orbiting for the buff\'s life.', uses: 'Archon Form (three crossing orbits), Soul Drum, Witching Hour (moons overhead), Dark Pact (two bands), Unholy Command (a crown); aura / transform buffs of arcane / astral / shadow.' },
    lens: { name: 'Gravitational Lens', cat: 'void', desc: 'A black horizon under a thin white ring in a turning banded disc, blue-white on the side coming at us and magenta going away, its far half bent over the hole; streaks and motes spiral in; it falls into itself on a beat of hit-stop and pops in a black, white-rimmed ring at the pull radius.', uses: 'Singularity Lens; aoe with the blackhole / void / bigbang fx (Gravity Well, Black Hole, Singularity, Big Bang, Apocalyptic Runeblade, Thousand Shadows); any blast that pulls.' },
    rift: { name: 'Rift Tear', cat: 'shadow', desc: 'A ragged slit tears open standing on the floor: a dark outline, red and cyan lips round a pale seam, black inside with twinkling stars and a cold haze, sparks spilling off; it snaps shut with a flash down the seam.', uses: 'Blinks with the smoke / wormhole / feather fx (Backstab, Shadowstep, Shadow Step, Wormhole, Night Wings), both ends.' },
    tendrils: { name: 'Void Tendrils', cat: 'shadow', desc: 'Ink-black tentacles with a teal rim light rise out of glowing cracks, each with its own manner (grabbers arch over a foe, whips lash, stubs coil, reachers lean in), writhe, and retract at staggered times.', uses: 'Gorefiend\'s Grasp, Shadow Bind; zones with the void fx (Defile).' },
  },
  skill: {
    'Chromatic Wave': { blast: (o, e, T) => { chromaWave(o.x, o.y, o.r, o.ry || o.r * 0.62, T.W); return true; }, flash: isRing },
    'Singularity Lens': lens,
    "Gorefiend's Grasp": { blast: (o, e, T) => { const W = T.W; inkWave(o.x, o.y, o.r, W, { dur: 0.6, h: 54 }); tendrils(o.x, o.y, o.r * 0.92, W, { n: 8, hold: 0.8, owner: o.owner }); if (W.big) shake(5); return true; }, flash: isRing },
    'Shadow Bind': { curse: (a, sk, info, T) => { const p = cursePt(a, sk, info); tendrils(p.x, p.y, Math.max(90, p.R * 0.55), T.W, { n: 6, hold: 1.1, owner: a }); return true; } },
    Terror: { curse: (a, sk, info, T) => { const p = cursePt(a, sk, info); inkWave(p.x, p.y, p.R, T.W, { dur: 0.9 }); return true; } },
    Doom: { curse: (a, sk, info, T) => { const p = cursePt(a, sk, info); inkWave(p.x, p.y, Math.max(240, p.R), T.W, { rim: DOOM }); glyphCircle(p.x, p.y, p.R, DOOM, 'sgDoom', T.W, { dur: 1.7, sig: 1.25 }); return true; } },
  },
  looks: {
    blast: { prism: (o, e, T) => (T.role === 'nova' && !T.hostile ? (chromaWave(o.x, o.y, o.r, o.ry || o.r * 0.62, T.W), true) : false), blackhole: lensLook.blast, void: lensLook.blast, bigbang: lensLook.blast },
    tele: { blackhole: lensLook.tele, void: lensLook.tele, bigbang: lensLook.tele },
    zone: { void: voidZone },
  },
  hooks: {
    death: onDeath,
    curse: curseFx,
    buff: buffFx,
    blink: blinkFx,
    puff: (a, sk) => sk.kind === 'blink' && !!RIFT[sk.fx],
    flash: (a, sk, info) => (sk.kind === 'curse' && info.shape === 'rune' ? curseMine(sk) : sk.kind === 'blink' && info.shape === 'thrust' ? !!RIFT[sk.fx] : false),
    hit: (el, tgt) => { if (tgt._hexFx && tgt._hexFx.live) tgt._hexFx.hitT = G.time; return false; },
    tele: (o, e, T) => (o.pull ? lensTele(o, e, T) : null),
    blast: (o, e, T) => (o.pull ? lensPop(o, e, T) : false),
  },
};
