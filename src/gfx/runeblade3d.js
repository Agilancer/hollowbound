// The Death Knight's Runeblade as a real 3D model, after Velscour's runeblade3d.js: each of the five skins is built at
// load time from its painted views (assets/fx/runeblade/runeblade3d_<skin>.png + .json, Velscour's unchanged): every
// painted row of the FRONT view is one slab, as wide as that row and as thick as the same row of the SIDE view, with a
// six-sided cross-section, so the pixel-stepped outline becomes stepped geometry; the front half takes its colours from
// FRONT, the back half from BACK; clear texels inside the outline are real holes. It goes through gfx/beasts3d.js as
// 'runeblade_<skin>' (origin at the crossguard, +y toward the point, 1 unit = 1 px of the art).
// His Rune Weapon summons (Dancing Rune Weapon: summon key 'runeweapon') wear it: the skin by his level (a new one every
// 10 levels, a new palette every 50, as in Velscour), hovering point down, turning, swinging on each attack.
//   drawRuneblade3D(rd, x, y, { skin, palette, len, ang, yaw, ... }) -> false until built (keep the painted piece)
//   drawRuneWeaponActor(rd, a, light)   the summon; false = its sprite
import { G, clamp } from '../state.js';
import { asset } from '../core/paths.js';
import { drawBeast, defineModel, outlineOf } from './beasts3d.js';
import { SHAPES } from './fx.js';

export const RUNEBLADE_SKINS = [{ id: 'reliquary_sliver', name: 'Reliquary Sliver' }, { id: 'funeral_sash', name: 'Funeral Sash' }, { id: 'frozen_sand', name: 'Frozen Sand Reliquary' },
  { id: 'verdigris_weeper', name: 'Verdigris Weeper' }, { id: 'blank_epitaph', name: 'Blank Epitaph' }];
// hue turned (degrees), saturation and brightness scaled; glow tints its halo
export const RUNEBLADE_PALETTES = [{ id: 'rime', name: 'Rime', hue: 0, sat: 1, lum: 1, glow: [0.48, 0.82, 1] }, { id: 'grave_jade', name: 'Grave Jade', hue: -50, sat: 1.05, lum: 1, glow: [0.43, 0.94, 0.69] },
  { id: 'wraith_violet', name: 'Wraith Violet', hue: 75, sat: 1.1, lum: 1, glow: [0.7, 0.55, 1] }, { id: 'blood_moon', name: 'Blood Moon', hue: 165, sat: 1.15, lum: 0.92, glow: [1, 0.35, 0.31] },
  { id: 'starless', name: 'Starless Silver', hue: 0, sat: 0.1, lum: 1.05, glow: [0.91, 0.93, 0.97] }, { id: 'gilded_oath', name: 'Gilded Oath', hue: -150, sat: 1.2, lum: 1.05, glow: [1, 0.82, 0.38] }];
/** The Runeblade a Death Knight of this level carries: a new skin every 10 levels, a new palette every 50. */
export function runebladeLook(level) {
  const band = clamp(Math.floor((level || 1) / 10), 0, RUNEBLADE_SKINS.length * RUNEBLADE_PALETTES.length - 1);
  return { band, skin: RUNEBLADE_SKINS[band % RUNEBLADE_SKINS.length].id, palette: Math.floor(band / RUNEBLADE_SKINS.length) };
}
const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((c) => c / l); };

/** Velscour's buildMesh: the triangle soup (x, y, z, nx, ny, nz, u, v) of a skin's info. */
function buildMesh(info) {
  const [TW, TH] = info.size, fc = info.cols.front, bc = info.cols.back, gy = info.guard, slabs = [], out = [];
  for (const [y, x0, x1, t] of info.rows) { const s = slabs[slabs.length - 1]; if (s && s.y1 === y && s.x0 === x0 && s.x1 === x1 && s.t === t) s.y1 = y + 1; else slabs.push({ y0: y, y1: y + 1, x0, x1, t }); }
  const hex = (s) => { const w = s.x1 - s.x0, b = Math.min(w * 0.3, s.t * 2.5); return [[s.x0, 0], [s.x0 + b, s.t], [s.x1 - b, s.t], [s.x1, 0], [s.x1 - b, -s.t], [s.x0 + b, -s.t]]; };
  const uv = (x, row, front) => [(front ? fc + x : bc - x) / TW, row / TH];
  const vert = (x, y, z, u, n) => out.push(x, y - gy, z, n[0], n[1], n[2], u[0], u[1]);
  const quad = (a, b, c, d, n) => { vert(...a, n); vert(...b, n); vert(...c, n); vert(...a, n); vert(...c, n); vert(...d, n); };
  const ledge = (A, B, y, row, ny) => {
    const cx = (B[0][0] + B[3][0]) / 2;
    for (let i = 0; i < 6; i++) {
      const j = (i + 1) % 6, front = B[i][1] + B[j][1] > 0, a = A ? A[i] : [cx, 0], b = A ? A[j] : [cx, 0];
      quad([a[0], y, a[1], uv(a[0], row, front)], [b[0], y, b[1], uv(b[0], row, front)], [B[j][0], y, B[j][1], uv(B[j][0], row, front)], [B[i][0], y, B[i][1], uv(B[i][0], row, front)], [0, ny, 0]);
    }
  };
  slabs.forEach((s, k) => {
    const P = hex(s), cx = (s.x0 + s.x1) / 2;
    for (let i = 0; i < 6; i++) {
      const p = P[i], q = P[(i + 1) % 6], dx = q[0] - p[0], dz = q[1] - p[1];
      let n = norm([dz, 0, -dx]); if (n[0] * ((p[0] + q[0]) / 2 - cx) + n[2] * (p[1] + q[1]) / 2 < 0) n = n.map((c) => -c);
      const front = p[1] + q[1] > 0;
      quad([p[0], s.y0, p[1], uv(p[0], s.y0, front)], [q[0], s.y0, q[1], uv(q[0], s.y0, front)], [q[0], s.y1, q[1], uv(q[0], s.y1, front)], [p[0], s.y1, p[1], uv(p[0], s.y1, front)], n);
    }
    const prev = slabs[k - 1], next = slabs[k + 1];
    if (!prev || prev.y1 !== s.y0) ledge(null, P, s.y0, s.y0 + 0.5, -1);
    if (!next || next.y0 !== s.y1) ledge(null, P, s.y1, s.y1 - 0.5, 1);
    else { const Q = hex(next), wider = next.x1 - next.x0 > s.x1 - s.x0 || next.t > s.t; ledge(wider ? P : Q, wider ? Q : P, s.y1, wider ? next.y0 + 0.5 : s.y1 - 0.5, wider ? -1 : 1); }
  });
  return { data: out, len: info.tip + 1 - gy };
}
function model(id, info, image) {
  const { data, len } = buildMesh(info), n = data.length / 8, vtx = new Float32Array(n * 12), jc = new ArrayBuffer(n * 12), c8 = new Uint8Array(jc), idx = n > 65535 ? new Uint32Array(n) : new Uint16Array(n);
  let rad = 0;
  for (let t = 0; t < n; t += 3) {
    // wound so its face normal agrees with the one it was given (the renderer lights a back face from the other side)
    const P = [0, 1, 2].map((k) => data.slice((t + k) * 8, (t + k) * 8 + 8)), u = [P[1][0] - P[0][0], P[1][1] - P[0][1], P[1][2] - P[0][2]], w = [P[2][0] - P[0][0], P[2][1] - P[0][1], P[2][2] - P[0][2]];
    const g = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    if (g[0] * P[0][3] + g[1] * P[0][4] + g[2] * P[0][5] < 0) { const q = P[1]; P[1] = P[2]; P[2] = q; }
    for (let k = 0; k < 3; k++) { const o = (t + k) * 12, p = P[k]; vtx.set(p, o); vtx[o + 8] = 1; c8[o + 8] = c8[o + 9] = c8[o + 10] = c8[o + 11] = 255; idx[t + k] = t + k; rad = Math.max(rad, Math.hypot(p[0], p[1], p[2])); }
  }
  return { nodes: [{ name: 'root', mesh: 0, skin: -1 }], byName: { root: 0 }, parent: new Int16Array([-1]), order: new Int16Array([0]), rest: new Float32Array([0, 0, 0, 0, 0, 0, 1, 1, 1, 1]), pal: new Uint16Array([0]),
    ibm: new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]), prims: [{ name: 'blade', mesh: 'blade', part: 0, vtx, jc, idx, count: n, material: 0 }],
    materials: [{ name: id, color: [1, 1, 1, 1], tex: 0, emissive: [0, 0, 0], etex: -1, mask: true, blend: false, cutoff: 0.5, doubleSided: true }], images: [image], clips: {}, extras: { len }, rad };
}
const state = new Map();      // skin -> { ready, failed, len }
function load(skin) {
  let M = state.get(skin); if (M) return M;
  state.set(skin, (M = { ready: false, failed: false, len: 1 }));
  const src = asset('fx/runeblade/runeblade3d_' + skin);
  Promise.all([fetch(src + '.json').then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }), fetch(src + '.png').then((r) => { if (!r.ok) throw new Error(r.status); return r.blob(); }).then((b) => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }))])
    .then(([info, img]) => { const m = model(skin, info, img); M.len = m.extras.len; defineModel('runeblade_' + skin, m); M.ready = true; })
    .catch((e) => { M.failed = true; console.warn('runeblade model unavailable:', skin, e.message || e); });
  return M;
}
export function preloadRuneblade(skin) { load(RUNEBLADE_SKINS.some((s) => s.id === skin) ? skin : RUNEBLADE_SKINS[0].id); }

const O = {}, ROT = [0, 0, 0];
/**
 * Draw a Runeblade with its crossguard at world (x, y). o: { skin (id), palette (0..5), len: world units from guard to
 * point (default 60), ang: where the point aims on screen (radians, like atan2(dy, dx); default up), yaw: its turn about
 * its own length, tilt, alpha, lit, glow, flash, add }. False until the skin's model is built.
 */
export function drawRuneblade3D(rd, x, y, o = {}) {
  const skin = RUNEBLADE_SKINS.some((s) => s.id === o.skin) ? o.skin : RUNEBLADE_SKINS[0].id, M = load(skin);
  if (!M.ready) return false;
  const P = RUNEBLADE_PALETTES[clamp(o.palette | 0, 0, RUNEBLADE_PALETTES.length - 1)];
  for (const k in O) O[k] = undefined;
  ROT[0] = 0; ROT[1] = o.yaw || 0; ROT[2] = 0;
  O.k = (o.len || 60) / M.len; O.yaw = 0; O.tilt = o.tilt ?? 0; O.rot = ROT; O.ang = (o.ang ?? -Math.PI / 2) + Math.PI / 2; O.hue = P.hue * Math.PI / 180; O.sat = P.sat; O.val = P.lum;
  O.alpha = o.alpha; O.lit = o.lit; O.glow = o.glow; O.flash = o.flash; O.add = o.add; O.ring = o.ring; O.rim = o.rim; O.rimA = o.rimA; O.light = 1.15;
  return drawBeast(rd, 'runeblade_' + skin, x, y, O);
}

const RINK = [0, 0, 0];
/** A Rune Weapon summon as its owner's Runeblade. False: draw its painted sprite. */
export function drawRuneWeaponActor(rd, a, light) {
  if (a.kind !== 'summon' || !a.sk || !a.sk.m || a.sk.m.sum !== 'runeweapon' || G.settings.machines3d === false) return false;
  const L = runebladeLook(a.owner ? a.owner.lvl : a.lvl), b = a.body, now = G.time, S = a._rb || (a._rb = { t: Math.random() * 6, last: now, lean: 0, n: 0, pl: 0, sw: 0, age: 0 });
  const dt = clamp(now - S.last, 0, 0.1); S.last = now; S.t += dt; S.age += dt;
  if ((a.lunge || 0) > S.pl + 0.3) { S.n++; S.sw = 0.36; } S.pl = a.lunge || 0; if (S.sw > 0) S.sw -= dt;
  S.lean += (clamp(b.vx / 500, -0.5, 0.5) - S.lean) * Math.min(1, dt * 6);
  const f = b.face < 0 ? -1 : 1, u = S.sw > 0 ? 1 - S.sw / 0.36 : 0, kind = S.n % 3, pal = RUNEBLADE_PALETTES[L.palette];
  // hovering point down; a slash sweeps it through a wide arc (alternating sides), a thrust levels it at the foe, a chop comes over the top
  let ang = Math.PI / 2 - S.lean, ox = 0, oy = Math.sin(S.t * 2.2) * 4;
  if (S.sw > 0) { const e = Math.sin(u * Math.PI); if (kind === 0) ang = Math.PI / 2 - f * (2.2 * u - 1.1) * (S.n & 2 ? -1 : 1) - f * 0.6 * e; else if (kind === 1) { ang = f > 0 ? 0 : Math.PI; ox = f * 46 * e; } else ang = -Math.PI / 2 + f * (0.4 + 2.2 * u * u); }
  const born = Math.min(1, S.age / 0.35), dead = a.dead ? Math.min(1, (a.deadT || 0) / 0.6) : 0, alpha = (a.alpha ?? 1) * born * (1 - dead), len = 74 * (a.scale || 1) * (0.5 + 0.5 * born);
  const x = b.x + ox - Math.cos(ang) * len * 0.45, y = b.y + (b.sy || 0) - 52 + oy - Math.sin(ang) * len * 0.45;      // (held by its middle: the guard sits back along the blade)
  let ring = null, rim = null, rimA = 0; if (G.settings.outlines && !a.dead) { const Q = outlineOf(a); RINK[0] = Q.ink[0]; RINK[1] = Q.ink[1]; RINK[2] = Q.ink[2]; ring = RINK; rim = Q.rim; rimA = Q.rimA; }
  if (!drawRuneblade3D(rd, x, y, { skin: L.skin, palette: L.palette, len, ang, yaw: S.sw > 0 ? 0.3 : S.t * 1.4, lit: light, alpha, ring, rim, rimA, flash: a.flash > 0 ? [1, 1, 1, Math.min(0.8, a.flash * 1.9)] : null })) return false;
  const g = pal.glow, r = len * 0.8, cx = x + Math.cos(ang) * len * 0.5, cy = y + Math.sin(ang) * len * 0.5;
  rd.quad(SHAPES.glow, cx - r, cy - r, r * 2, r * 2, [g[0], g[1], g[2], (0.22 + (S.sw > 0 ? 0.3 : 0)) * alpha], null, 1);
  a._top = b.y - 52 - len * 0.6 - 8;
  return true;
}
