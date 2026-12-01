// The Totem Master's GREAT TOTEM as a real 3D model, after Velscour's totem3d.js (the same mesh, built in code, no art
// file): a stepped stone plinth with glowing runes and roots gripping it, a carved log of one segment per spirit face
// (bear: round ears and a muzzle; wolf: pointed ears, a long snout and fangs; thunderbird: a teal brow, side feathers
// and a hooked beak; serpent: a flared hood, slit eyes, fangs and a forked tongue), and a thunderbird crown with a
// crest and two hinged plank wings. Seams between the faces glow spirit teal.
// One model per face order (built on first use), drawn through gfx/beasts3d.js: the wings are two nodes that turn
// about their hinges (folded up while it rises, snapped open when it stands), the eyes, runes and seams are meshes of
// their own that glow (`ember`), and it grows out of the ground by being drawn sunk with everything under the floor cut.
//   drawTotem3D(rd, x, y, faces, o) -> false when 3D cannot draw (the caller draws the flat pole)
//   totemFaceY(i, n, k)  world units from the foot up to face i's eyes (face 0 is the top one)
//   totemHeight(n, k)    the whole totem, crown included
import { drawBeast, defineModel } from './beasts3d.js';

const TAU = Math.PI * 2;
const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
const dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];

// Velscour's model frame: x forward (the carved faces), y left, z up; units ~ its world px. Ours: (y, z, x).
const R = 15, SEG = 32, BASE = 12, FOLD = 1.25;
export const totemTop = (n) => BASE + n * SEG;
export const totemFaceY = (i, n, k = 1.4) => (BASE + (n - 1 - i) * SEG + SEG * 0.62) * k;
export const totemHeight = (n, k = 1.4) => (totemTop(n) + 30) * k;

const hex = (h) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const C = {
  wood: hex('#6a4426'), dark: hex('#3a2412'), groove: hex('#1e1008'), stone: hex('#77726a'), stone2: hex('#5a5650'),
  teal: hex('#2a8a9a'), cream: hex('#e0b080'), white: hex('#ecebf2'), black: hex('#1a1008'), red: hex('#c8402a'),
  yellow: hex('#ffc040'), tongue: hex('#ff3050'), glow: hex('#5ae8c0'),
};
const PAINT = { bear: hex('#a0582a'), wolf: hex('#8a92a0'), eagle: hex('#c8402a'), serpent: hex('#4a9a40') };
const SPIRIT = { bear: hex('#ffb060'), wolf: hex('#c0d8ff'), eagle: hex('#a8ccff'), serpent: hex('#b0ff70') };

// ------------------------------------------------------------------ mesh building (Velscour's, into buckets by part)
// a vertex goes to the bucket of the current material: hinge (0 body, +1 left wing, -1 right) and glow group (0 none, 1-4 a face's eyes, 5 runes)
let B = null;
const M = { e: 0, g: 0, h: 0, w: 0 };
const mat = (o) => { M.e = 0; M.g = 0; M.h = 0; M.w = 0; Object.assign(M, o); };
function vtx(p, nr, c) {
  const key = M.h + '|' + (M.e > 0 ? M.g : 0), b = B[key] || (B[key] = []);
  let col = c;
  if (M.w) { const gr = Math.sin(Math.atan2(p[1], p[0]) * 23 + Math.sin(p[2] * 0.21) * 2.2 + p[2] * 0.03), k = 1 - M.w * 0.2 * Math.max(0, Math.min(1, (gr - 0.2) / 0.8)); col = [c[0] * k, c[1] * k, c[2] * k]; }      // wood grain
  b.push(p[0], p[1], p[2], nr[0], nr[1], nr[2], col[0], col[1], col[2]);
}
function triS(a, b, c, na, nb, nc, ca, cb = ca, cc = cb) {
  if (dot(cross(sub(b, a), sub(c, a)), [na[0] + nb[0] + nc[0], na[1] + nb[1] + nc[1], na[2] + nb[2] + nc[2]]) < 0) { [b, c] = [c, b]; [nb, nc] = [nc, nb]; [cb, cc] = [cc, cb]; }
  vtx(a, na, ca); vtx(b, nb, cb); vtx(c, nc, cc);
}
function triF(a, b, c, col, ctr) {
  let nr = norm(cross(sub(b, a), sub(c, a)));
  const m = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3];
  if (dot(nr, sub(m, ctr)) < 0) { [b, c] = [c, b]; nr = [-nr[0], -nr[1], -nr[2]]; }
  vtx(a, nr, col); vtx(b, nr, col); vtx(c, nr, col);
}
/** A convex six-sided solid: corners 0-3 one end, 4-7 the other (same order). col: one colour or [end0, end1, sides]. */
function hexa(P, col) {
  const ctr = [0, 1, 2].map((k) => P.reduce((s, p) => s + p[k], 0) / 8);
  const [c0, c1, cs] = Array.isArray(col[0]) ? col : [col, col, col];
  const q = (a, b, c, d, k) => { triF(P[a], P[b], P[c], k, ctr); triF(P[a], P[c], P[d], k, ctr); };
  q(0, 1, 2, 3, c0); q(4, 5, 6, 7, c1);
  q(0, 1, 5, 4, cs); q(1, 2, 6, 5, cs); q(2, 3, 7, 6, cs); q(3, 0, 4, 7, cs);
}
const blk = (x0, x1, y0, y1, z0, z1, col) => hexa([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], col);
function fx(x0, x1, [y0, z0, hy0, hz0], [y1, z1, hy1, hz1], col) {
  hexa([[x0, y0 - hy0, z0 - hz0], [x0, y0 + hy0, z0 - hz0], [x0, y0 + hy0, z0 + hz0], [x0, y0 - hy0, z0 + hz0],
    [x1, y1 - hy1, z1 - hz1], [x1, y1 + hy1, z1 - hz1], [x1, y1 + hy1, z1 + hz1], [x1, y1 - hy1, z1 + hz1]], col);
}
function plank(p0, p1, w0, w1, th, col) {
  const ax = norm(sub(p1, p0)), s = norm(cross(ax, [1, 0, 0])), t = [th / 2, 0, 0];
  const c = (p, w, k, f) => [p[0] + s[0] * w * k + t[0] * f, p[1] + s[1] * w * k, p[2] + s[2] * w * k];
  hexa([c(p0, w0, -0.5, -1), c(p0, w0, 0.5, -1), c(p0, w0, 0.5, 1), c(p0, w0, -0.5, 1), c(p1, w1, -0.5, -1), c(p1, w1, 0.5, -1), c(p1, w1, 0.5, 1), c(p1, w1, -0.5, 1)], col);
}
function limb(p0, p1, r0, r1, col, up = [0, 0, 1]) {
  const ax = norm(sub(p1, p0));
  let s = cross(ax, up); if (Math.hypot(...s) < 1e-3) s = cross(ax, [1, 0, 0]);
  s = norm(s); const u = norm(cross(s, ax));
  const c = (p, r, a, b) => [p[0] + (s[0] * a + u[0] * b) * r, p[1] + (s[1] * a + u[1] * b) * r, p[2] + (s[2] * a + u[2] * b) * r];
  hexa([c(p0, r0, -1, -1), c(p0, r0, 1, -1), c(p0, r0, 1, 1), c(p0, r0, -1, 1), c(p1, r1 || 0.05, -1, -1), c(p1, r1 || 0.05, 1, -1), c(p1, r1 || 0.05, 1, 1), c(p1, r1 || 0.05, -1, 1)], col);
}
/** A surface of revolution round the vertical through (cx, cy). rings: [z, rx, ry]; col(angle, z, ring) -> colour. */
function lathe(cx, cy, rings, seg, col, { flat = false, cap = false, phase = 0 } = {}) {
  const P = [], N = [], K = [];
  rings.forEach((r, i) => {
    const p = rings[Math.max(0, i - 1)], q = rings[Math.min(rings.length - 1, i + 1)];
    const dz = q[0] - p[0], slope = dz ? (q[1] - p[1]) / dz : (q[1] > p[1] ? -1e3 : 1e3);
    P.push([]); N.push([]); K.push([]);
    for (let j = 0; j <= seg; j++) {
      const a = phase + j / seg * TAU, ca = Math.cos(a), sa = Math.sin(a), rx = r[1], ry = r[2] ?? r[1];
      P[i].push([cx + ca * rx, cy + sa * ry, r[0]]);
      const nx = ca / Math.max(rx, 0.3), ny = sa / Math.max(ry, 0.3), m = Math.hypot(nx, ny) || 1;
      N[i].push(norm(dz ? [nx / m, ny / m, -slope] : [0, 0, r[1] < p[1] || r[1] < q[1] ? 1 : -1]));
      K[i].push(col(a, r[0], i));
    }
  });
  const ctr = [cx, cy, (rings[0][0] + rings[rings.length - 1][0]) / 2];
  for (let i = 0; i + 1 < rings.length; i++) for (let j = 0; j < seg; j++) {
    const a = P[i][j], b = P[i + 1][j], c = P[i + 1][j + 1], d = P[i][j + 1];
    if (flat) { const k = K[i][j], ledge = Math.abs(a[2] - b[2]) < 1e-6, lc = [ctr[0], ctr[1], (a[2] + b[2]) / 2 + (ledge ? (rings[i + 1][1] < rings[i][1] ? -10 : 10) : 0)]; triF(a, b, c, k, lc); triF(a, c, d, k, lc); }
    else { triS(a, b, c, N[i][j], N[i + 1][j], N[i + 1][j + 1], K[i][j], K[i + 1][j], K[i + 1][j + 1]); triS(a, c, d, N[i][j], N[i + 1][j + 1], N[i][j + 1], K[i][j], K[i + 1][j + 1], K[i][j + 1]); }
  }
  if (cap) for (const i of [0, rings.length - 1]) {
    const z = rings[i][0], up = i ? 1 : -1, cc = [cx, cy, z];
    for (let j = 0; j < seg; j++) triS(cc, P[i][j], P[i][j + 1], [0, 0, up], [0, 0, up], [0, 0, up], K[i][j]);
  }
}

// --- the pieces
function plinth() {
  mat({});
  lathe(0, 0, [[-30, 27], [5, 27], [5, 22.5], [9, 22.5], [9, 18.5], [12, 17.5]], 8, (a, z) => (z > 6 ? C.stone : C.stone2), { flat: true, cap: true, phase: TAU / 16 });
  mat({ e: 1, g: 5 });                                                       // runes on the plinth's faces
  for (let k = 0; k < 8; k++) {
    const a = k / 8 * TAU, r = 27 * Math.cos(TAU / 16) + 0.3, cx = Math.cos(a) * r, cy = Math.sin(a) * r, tx = -Math.sin(a), ty = Math.cos(a);
    const z = 1.5, h = 2.4, w = 1.5, d = 0.7;
    const mark = (u0, u1, z0, z1) => hexa([[cx + tx * u0, cy + ty * u0, z0], [cx + tx * u1, cy + ty * u1, z0], [cx + tx * u1 + Math.cos(a) * d, cy + ty * u1 + Math.sin(a) * d, z0], [cx + tx * u0 + Math.cos(a) * d, cy + ty * u0 + Math.sin(a) * d, z0],
      [cx + tx * u0, cy + ty * u0, z1], [cx + tx * u1, cy + ty * u1, z1], [cx + tx * u1 + Math.cos(a) * d, cy + ty * u1 + Math.sin(a) * d, z1], [cx + tx * u0 + Math.cos(a) * d, cy + ty * u0 + Math.sin(a) * d, z1]], C.glow);
    mark(-0.4, 0.4, z - h * 0.2, z + h); mark(-w, w, z + h * 0.35, z + h * 0.6);           // a little cross rune
  }
  mat({ w: 1 });                                                              // roots gripping the plinth
  for (let k = 0; k < 6; k++) {
    const a = k / 6 * TAU + 0.4, ca = Math.cos(a), sa = Math.sin(a);
    limb([ca * 12, sa * 12, 20], [ca * 19, sa * 19, 11], 3.2, 2.6, C.dark);
    limb([ca * 19, sa * 19, 11], [ca * 25, sa * 25, 7], 2.6, 1.8, C.dark);
    limb([ca * 25, sa * 25, 7], [ca * 30, sa * 30, -2], 1.8, 0.6, C.dark);
  }
}
function segment(kind, i, z0) {
  const z1 = z0 + SEG, P = PAINT[kind], ez = z0 + SEG * 0.62, g = i + 1;
  mat({ w: 1 });
  lathe(0, 0, [[z0, R - 2.2], [z0 + 2.4, R], [z1 - 2.4, R], [z1, R - 2.2]], 18, (a) => mix(P, C.wood, Math.max(0, -Math.cos(a)) * 0.55));
  mat({ e: 0.9, g: 5 });                                                       // the glowing seam
  lathe(0, 0, [[z0 - 0.6, R - 1.6], [z0 + 0.6, R - 1.6]], 18, () => C.glow);
  mat({ w: 0.6 });
  const brow = mix(P, C.black, 0.25);
  const eyes = (wide, h, gap, slit) => {
    mat({ e: 1, g });
    for (const s of [1, -1]) blk(R - 1.5, R + 1.3, s * gap, s * (gap + wide), ez - h, ez + h, SPIRIT[kind]);
    mat({});
    if (slit) for (const s of [1, -1]) blk(R + 1.3, R + 1.7, s * (gap + wide / 2 - 0.4), s * (gap + wide / 2 + 0.4), ez - h, ez + h, C.black);
  };
  if (kind === 'bear') {
    for (const s of [1, -1]) { mat({ w: 0.6 }); lathe(R - 5, s * 12, [[z1 - 10, 0], [z1 - 9, 3.4], [z1 - 6.5, 5.6], [z1 - 2.5, 5.4], [z1, 3.4], [z1 + 0.8, 0]], 10, () => P); mat({}); blk(R + 0.2, R + 1.2, s * 10, s * 14, z1 - 7, z1 - 2.5, C.cream); }
    blk(R - 2, R + 2.2, -10, 10, ez + 2.6, ez + 5.2, brow);
    eyes(4, 1.6, 2.5);
    mat({ w: 0.4 }); fx(R - 3, R + 8, [0, z0 + SEG * 0.33, 7, 5.2], [0, z0 + SEG * 0.31, 5, 3.8], C.cream);
    mat({}); blk(R + 6.4, R + 9, -2.6, 2.6, z0 + SEG * 0.33, z0 + SEG * 0.33 + 3.6, C.black);    // the nose
    blk(R + 4, R + 7.6, -4.5, 4.5, z0 + SEG * 0.16 - 1, z0 + SEG * 0.16 + 0.3, C.black);         // the mouth
    for (const s of [1, -1]) limb([R + 6.6, s * 3, z0 + SEG * 0.18], [R + 6.8, s * 3, z0 + SEG * 0.06], 1, 0.2, C.white);
  } else if (kind === 'wolf') {
    for (const s of [1, -1]) { mat({ w: 0.5 }); limb([R - 6, s * 9.5, z1 - 7], [R - 3, s * 17, z1 + 5], 4.4, 0.3, P); mat({}); limb([R - 1.8, s * 10.4, z1 - 6], [R - 0.4, s * 15.4, z1 + 2], 2.2, 0.2, C.black); }
    blk(R - 2, R + 1.8, -9, 9, ez + 2.2, ez + 4.4, brow);
    eyes(4.5, 1.1, 2);
    mat({ w: 0.3 }); fx(R - 3, R + 13, [0, z0 + SEG * 0.36, 6.2, 5], [0, z0 + SEG * 0.3, 3, 2.8], [C.white, C.white, mix(C.white, P, 0.25)]);
    mat({}); blk(R + 11, R + 13.8, -2, 2, z0 + SEG * 0.36, z0 + SEG * 0.36 + 2.6, C.black);
    blk(R + 2, R + 12.4, -3.4, 3.4, z0 + SEG * 0.16, z0 + SEG * 0.2, C.tongue);                    // the open jaw
    for (const s of [1, -1]) limb([R + 9, s * 2.2, z0 + SEG * 0.22], [R + 9.6, s * 2.2, z0 + SEG * 0.06], 1, 0.15, C.white);
  } else if (kind === 'eagle') {
    mat({}); blk(R - 1.6, R + 2.2, -12, 12, ez + 2.4, ez + 6.4, C.teal);                        // the painted brow
    eyes(4, 1.8, 2.8);
    for (const s of [1, -1]) { mat({ w: 0.4 }); plank([0, s * (R - 2), z0 + SEG * 0.55], [-2, s * (R + 9), z0 + SEG * 0.75], 9, 3, 3, C.red); mat({}); plank([-2, s * (R + 8), z0 + SEG * 0.73], [-3, s * (R + 12), z0 + SEG * 0.8], 3, 0.4, 3.2, C.teal); }
    mat({}); const bz = z0 + SEG * 0.4;
    fx(R - 3, R + 8, [0, bz, 5.2, 5.4], [0, bz - 1, 3.6, 4], C.yellow);
    fx(R + 8, R + 12.5, [0, bz - 1, 3.6, 4], [0, bz - 3.4, 2, 2.6], C.yellow);
    limb([R + 12, 0, bz - 3.5], [R + 10.6, 0, bz - 10], 2.2, 0.3, mix(C.yellow, C.red, 0.3));     // the hook
    fx(R - 2, R + 6, [0, bz - 6, 4, 1.6], [0, bz - 6.4, 2.4, 1], mix(C.yellow, C.black, 0.4));     // the lower beak
  } else {
    for (const s of [1, -1]) {                                                 // the flared hood
      mat({ w: 0.4 }); hexa([[1, s * (R - 4), z0 + 3], [-3, s * (R - 4), z0 + 3], [-3, s * (R + 9), z0 + SEG * 0.42], [1, s * (R + 9), z0 + SEG * 0.42],
        [1, s * (R - 4), z1 + 3], [-3, s * (R - 4), z1 + 3], [-3, s * (R + 9), z1 - 4], [1, s * (R + 9), z1 - 4]], P);
      mat({}); blk(1, 1.8, s * (R + 2), s * (R + 6), z0 + SEG * 0.5, z1 - 6, C.cream);
    }
    eyes(4.4, 1.8, 2.2, true);
    mat({}); blk(R - 1.6, R + 1.6, -6, 6, z0 + SEG * 0.3, z0 + SEG * 0.36, C.black);              // the mouth
    for (const s of [1, -1]) limb([R + 0.6, s * 3.6, z0 + SEG * 0.32], [R + 1.6, s * 3.4, z0 + SEG * 0.08], 1.1, 0.15, C.white);
    blk(R, R + 9, -0.8, 0.8, z0 + SEG * 0.24, z0 + SEG * 0.29, C.tongue);                         // the forked tongue
    for (const s of [1, -1]) limb([R + 8.5, s * 0.3, z0 + SEG * 0.265], [R + 12.5, s * 2.4, z0 + SEG * 0.2], 0.7, 0.15, C.tongue);
    blk(R - 0.6, R + 0.9, -2.5, 2.5, z0 + 2, z0 + SEG * 0.2, C.cream);                           // belly scales
  }
}
function crown(top) {
  mat({ w: 0.5 });
  lathe(0, 0, [[top - 0.5, 12.5], [top + 5, 12], [top + 11, 9.5], [top + 16, 4.5], [top + 17.5, 0]], 16, () => C.red, { cap: true });
  mat({ e: 1, g: 5 });
  for (const s of [1, -1]) blk(8.6, 10.8, s * 2.6, s * 6.2, top + 8, top + 10.6, C.glow);
  mat({}); limb([8, 0, top + 7], [21, 0, top + 4.5], 3.6, 1.6, C.yellow); limb([20.6, 0, top + 4.6], [21.6, 0, top - 1.5], 1.7, 0.2, C.yellow);
  [[-1, C.teal], [0, C.white], [1, C.teal]].forEach(([j, c]) => { limb([-2, j * 2.4, top + 14], [-9, j * 6, top + 28 - Math.abs(j) * 4], 2.4, 0.3, c); });
  for (const s of [1, -1]) {                                                    // the hinged wings
    mat({ h: s, w: 0.5 });
    const hy = s * (R - 3), hz = top - 5;
    const arm = (u) => [-1, hy + s * 34 * u, hz + 2 + 15 * u];
    plank([-1, hy, hz + 2], arm(1), 11, 6, 3.2, C.red);
    mat({ h: s }); plank(arm(0.05), arm(0.95), 3.2, 2, 3.6, C.teal);           // the covert line
    for (let f = 0; f < 5; f++) {                                               // feathers hanging out and down
      const u = 0.25 + f * 0.19, r = arm(u), ang = -1.15 + f * 0.24, L = 15 + f * 2.2;
      const d = [0, s * Math.cos(ang), Math.sin(ang)], mid = [r[0] - 0.4 - f * 0.25, r[1] + d[1] * L * 0.6, r[2] + d[2] * L * 0.6], tip = [r[0] - 0.4 - f * 0.25, r[1] + d[1] * L, r[2] + d[2] * L];
      const root = [r[0] - 0.4 - f * 0.25, r[1], r[2]];
      plank(root, mid, 6.4, 5.6, 2.4, C.red); plank(mid, tip, 5.6, 1.2, 2.4, f % 2 ? C.white : C.black);
    }
    mat({ h: s, e: 1, g: 5 }); plank(arm(0.55), arm(0.7), 2.4, 2.4, 4, C.glow);   // a painted spirit eye on each wing
  }
  mat({});
}

/** The model for a face order, in gfx/glb.js's shape: nodes root, wing_L, wing_R; the glowing parts are meshes with a light of their own. */
function build(faces) {
  B = {};
  plinth();
  const nf = faces.length, top = totemTop(nf);
  faces.forEach((k, i) => segment(k, i, BASE + (nf - 1 - i) * SEG));
  crown(top);
  const hz = top - 5, materials = [], prims = [];
  const material = (name, e) => { materials.push({ name, color: [1, 1, 1, 1], tex: -1, emissive: e ? [e[0] * 0.85, e[1] * 0.85, e[2] * 0.85] : [0, 0, 0], etex: -1, mask: false, blend: false, cutoff: 0, doubleSided: true }); return materials.length - 1; };
  const plain = material('paint');
  let rad = 0;
  for (const key in B) {
    const [h, g] = key.split('|').map(Number), d = B[key], n = d.length / 9, node = h > 0 ? 1 : h < 0 ? 2 : 0;
    const vtxA = new Float32Array(n * 12), jc = new ArrayBuffer(n * 12), j16 = new Uint16Array(jc), c8 = new Uint8Array(jc), idx = n > 65535 ? new Uint32Array(n) : new Uint16Array(n);
    const hy = h * (R - 3);
    for (let v = 0; v < n; v++) {
      const s = v * 9, o = v * 12;                            // Velscour (x, y, z) -> ours (y, z, x); a wing's vertices are kept from its hinge
      vtxA[o] = d[s + 1] - (h ? hy : 0); vtxA[o + 1] = d[s + 2] - (h ? hz : 0); vtxA[o + 2] = d[s];
      vtxA[o + 3] = d[s + 4]; vtxA[o + 4] = d[s + 5]; vtxA[o + 5] = d[s + 3]; vtxA[o + 8] = 1;
      j16[v * 6] = node;
      for (let e = 0; e < 3; e++) c8[o + 8 + e] = Math.max(0, Math.min(255, Math.round(d[s + 6 + e] * 255))); c8[o + 11] = 255;
      idx[v] = v; rad = Math.max(rad, Math.hypot(d[s], d[s + 1], d[s + 2]));
    }
    const name = (h > 0 ? 'wing_L' : h < 0 ? 'wing_R' : g === 0 ? 'body' : g === 5 ? 'runes' : 'eyes' + (g - 1)) + (h && g ? ':eye' : '');
    prims.push({ name, mesh: name, part: 0, vtx: vtxA, jc, idx, count: n, material: g === 0 ? plain : material(name, g === 5 ? C.glow : SPIRIT[faces[g - 1]]) });
  }
  B = null;
  const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  return { nodes: [{ name: 'root', mesh: 0, skin: -1 }, { name: 'wing_L', mesh: -1, skin: -1 }, { name: 'wing_R', mesh: -1, skin: -1 }], byName: { root: 0, wing_L: 1, wing_R: 2 },
    parent: new Int16Array([-1, 0, 0]), order: new Int16Array([0, 1, 2]),
    rest: new Float32Array([0, 0, 0, 0, 0, 0, 1, 1, 1, 1, R - 3, hz, 0, 0, 0, 0, 1, 1, 1, 1, -(R - 3), hz, 0, 0, 0, 0, 1, 1, 1, 1]),
    pal: new Uint16Array([0, 1, 2]), ibm: new Float32Array([...I, ...I, ...I]), prims, materials, images: [], clips: {}, extras: {}, rad };
}
const built = new Set();
function modelId(faces) { const id = 'totem:' + faces.join(','); if (!built.has(id)) { built.add(id); defineModel(id, build(faces)); } return id; }

const O = {}, WL = { rz: 0 }, WR = { rz: 0 }, BONES = { wing_L: WL, wing_R: WR };
/**
 * Draw the great totem with the middle of its foot at world (x, y). faces: spirit kinds, top first ('bear', 'wolf',
 * 'eagle', 'serpent'). o: { k (world units per model unit, default 1.4: four faces stand ~240), rise (0 buried .. 1
 * standing), fold (0 wings open .. 1 folded up), rune (how hard the eyes, seams and runes glow, 0..1), face (-1 | 1: which
 * way the carved faces look), flash [r, g, b, a], alpha, lit }. Returns false when 3D cannot draw.
 */
export function drawTotem3D(rd, x, y, faces, o = {}) {
  if (!faces.length) return false;
  const id = modelId(faces), k = o.k || 1.4, rise = Math.max(0, Math.min(1, o.rise ?? 1)), sink = (1 - rise) * (totemTop(faces.length) + 31) * k;
  for (const q in O) O[q] = undefined;
  WL.rz = (o.fold || 0) * FOLD; WR.rz = -(o.fold || 0) * FOLD;
  O.k = k; O.yaw = (o.face < 0 ? -1 : 1) * 0.62; O.tilt = 0.16; O.bones = BONES; O.floor = -sink; O.ember = 0.5 + 1.3 * (o.rune ?? 0.5); O.alpha = o.alpha; O.lit = o.lit; O.flash = o.flash;
  return drawBeast(rd, id, x, y + sink, O);
}
