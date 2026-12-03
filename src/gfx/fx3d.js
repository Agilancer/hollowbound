// 3D meshes as spell effects: rocks, shards, blades, rings and bones built in code (gfx/meshes3d.js), and any loaded
// GLB (a dragon's head rising to breathe, a phoenix stooping), drawn in the effect layers like every other effect.
//
//   drawMesh(rd, mesh, x, y, o)   draw one now (from an effect's own draw(rd)). o is drawBeast's (gfx/beasts3d.js) plus
//                                 the per-mesh defaults below; returns false when 3D is unavailable (draw a sprite).
//   spawnMesh(o) -> effect        a mesh that flies by itself: pushed into G.effects, returned so the caller can steer
//                                 it (e.x, e.y, e.vx, e.vy, e.scale, e.dead = true ...). o: {
//       mesh: 'meteor' | 'boulder' | 'shard' | 'crystal' | 'blade' | 'boomerang' | 'chakram' | 'ring' | 'bone' | 'skylance', or a model id
//             ('dragon', 'dragon_frost', 'dragon_wyvern', 'phoenix', 'raven', 'voodoodoll', 'skulllantern', ...),
//       x, y, vx, vy (world units / s), g (gravity), drag, life (seconds, default 1),
//       scale (world units per model unit: the radius of a procedural mesh), scale2 (its size at the end of its life),
//       rot: [rx, ry, rz] its turn at birth, spin: [sx, sy, sz] radians / s (a number spins about z),
//       aim: true = the nose (+z) follows the flight, yaw / tilt / face / pitch / roll as drawBeast,
//       tint: [r, g, b], glow: [r, g, b] (emissive is the same), hue, sat, val, ember, alpha, add,
//       fadeIn, fade (seconds at each end; default 0 and 0.15), light: [r, g, b] + lightR (a dynamic light it carries),
//       layer: 'back' | 'mid' | 'front' (default) | 'over'   which effect layer draws it,
//       clip, clipT (start seconds), clipSpeed, loop, skin, eskin, bones, hide, show (models), floor (drawBeast),
//       ground: a world y: when it gets there onLand(e) is called and it ends (bounce: 0..1 makes it bounce instead),
//       trail(e, dt): called every tick (leave particles), onEnd(e), follow: an actor it rides (x, y are offsets),
//       points: [bone names] -> e.at[name] = [dx, dy] from (e.x, e.y) once drawn (a dragon's 'mouth'),
//       fallback: SHAPES name drawn when 3D cannot be (default per mesh) }
//   demo3d(on)                    a showcase round the player (HOLLOWBOUND.game.demo3d()): proves every mesh and both
//                                 flying models; demo3d(true) repeats it, demo3d(false) stops.
import { G } from '../state.js';
import { SHAPES } from './fx.js';
import { light } from './light.js';
import { drawBeast, beast, preloadBeasts } from './beasts3d.js';
import { MESHES } from './meshes3d.js';

/** How each mesh is best looked at when the caller does not say: facing, camera tilt, what it spins about, its 2D stand-in. */
export const MESH_DEF = {
  meteor: { yaw: 0, tilt: 0.25, spin: [1.1, 0.7, 2.6], fallback: 'dot' },
  boulder: { yaw: 0, tilt: 0.25, spin: [0.6, 0.4, 2.0], fallback: 'dot' },
  shard: { aim: true, tilt: 0, spin: [0, 0, 5], fallback: 'shard' },
  crystal: { yaw: 0.5, tilt: 0.2, fallback: 'shard' },
  blade: { yaw: 0.3, tilt: 0.95, spin: [0, 0, 16], fallback: 'ring' },
  boomerang: { yaw: 0.3, tilt: 0.95, spin: [0, 0, 14], fallback: 'ring' },
  chakram: { yaw: 0.3, tilt: 0.95, spin: [0, 0, 18], fallback: 'ring' },
  ring: { yaw: 0, tilt: 0.32, fallback: 'ring' },
  bone: { yaw: 0, tilt: 0.2, spin: [0, 5, 9], fallback: 'dot' },
  hammer: { yaw: 0, tilt: 0.2, spin: [0, 0, 12], fallback: 'dot' },
  hammer_light: { yaw: 0, tilt: 0.2, spin: [0, 0, 8], fallback: 'dot' },
  skylance: { aim: true, tilt: 0, fallback: 'lance' },
};
const O = {}, ROT = [0, 0, 0], NONE = {};
/** Draw a mesh or a model now, with its origin at world (x, y). See the header; returns false if it could not be drawn in 3D. */
export function drawMesh(rd, mesh, x, y, o = NONE) {
  const D = MESH_DEF[mesh];
  if (!D) return drawBeast(rd, mesh, x, y, o);
  for (const k in O) O[k] = undefined;
  Object.assign(O, o);
  if (O.yaw == null && O.face == null) O.yaw = D.aim ? Math.PI / 2 : D.yaw; if (O.tilt == null) O.tilt = D.tilt;
  if (O.k == null) O.k = o.scale || 20;
  return drawBeast(rd, mesh, x, y, O);
}

export function spawnMesh(o) {
  const D = MESH_DEF[o.mesh] || NONE, proc = !!MESHES[o.mesh];
  const sp = o.spin == null ? D.spin || null : typeof o.spin === 'number' ? [0, 0, o.spin] : o.spin;
  const e = { mesh: o.mesh, x: o.x || 0, y: o.y || 0, vx: o.vx || 0, vy: o.vy || 0, g: o.g || 0, drag: o.drag || 0, t: 0, life: o.life ?? 1, scale: o.scale ?? (proc ? 20 : 100), scale2: o.scale2,
    rot: o.rot ? o.rot.slice() : sp && !(o.aim ?? D.aim) ? sp.map((v) => (v ? Math.random() * 6 : 0)) : [0, 0, 0], spin: sp, aim: o.aim ?? !!D.aim, o, dead: false, ct: o.clipT || 0, alpha: o.alpha ?? 1, at: {},
    back: o.layer === 'back', mid: o.layer === 'mid', over: o.layer === 'over', drawn3d: false };
  if (!proc) beast(o.mesh);
  e.upd = (dt) => {
    if (e.dead) { o.onEnd && o.onEnd(e); return false; }
    e.t += dt; e.ct += dt * (o.clipSpeed ?? 1);
    e.vy += e.g * dt; if (e.drag) { const k = Math.max(0, 1 - e.drag * dt); e.vx *= k; e.vy *= k; }
    e.x += e.vx * dt; e.y += e.vy * dt;
    if (e.spin) { e.rot[0] += e.spin[0] * dt; e.rot[1] += e.spin[1] * dt; e.rot[2] += e.spin[2] * dt; }
    if (o.ground != null && e.y >= o.ground && e.vy >= 0) {
      if (o.bounce && Math.abs(e.vy) > 120) { e.y = o.ground; e.vy *= -o.bounce; e.vx *= 0.7; if (e.spin) e.spin = e.spin.map((s) => s * 0.6); }
      else { e.y = o.ground; o.onLand && o.onLand(e); if (!o.rest) { o.onEnd && o.onEnd(e); return false; } e.vx = e.vy = e.g = 0; e.spin = null; }
    }
    if (o.trail) o.trail(e, dt);
    if (e.t >= e.life) { o.onEnd && o.onEnd(e); return false; }
    return true;
  };
  e.draw = (rd) => {
    const u = Math.min(1, e.t / e.life), f = o.follow, x = e.x + (f ? f.x : 0), y = e.y + (f ? f.cy : 0);
    const a = e.alpha * Math.min(1, o.fadeIn ? e.t / o.fadeIn : 1, (e.life - e.t) / (o.fade ?? 0.15)), k = e.scale2 != null ? e.scale + (e.scale2 - e.scale) * u : e.scale;
    if (a <= 0.01 || k <= 0.5) return;
    for (const q in O) O[q] = undefined;
    O.k = k; O.rot = e.rot; O.tint = o.tint; O.glow = o.glow || o.emissive; O.hue = o.hue; O.sat = o.sat; O.val = o.val; O.ember = o.ember; O.alpha = a; O.add = o.add; O.light = o.shade; O.unlit = o.unlit;
    O.lit = o.lit; O.outline = o.outline; O.poster = o.poster; O.floor = o.floor; O.cut = o.cut; O.res = o.res; O.flash = o.flash;
    O.clip = o.clip; O.t = e.ct; O.loop = o.loop; O.skin = o.skin; O.eskin = o.eskin; O.bones = o.bones; O.hide = o.hide; O.show = o.show; O.pitch = o.pitch; O.roll = o.roll; O.quarter = o.quarter; O.points = o.points; O.at = e.at; O.bloom = o.bloom; O.ring = o.ring;
    if (e.aim) { O.yaw = Math.PI / 2; O.tilt = o.tilt ?? 0; O.ang = Math.atan2(e.vy, e.vx); }
    else { O.yaw = o.yaw ?? (o.face != null ? undefined : D.yaw); O.face = o.face; O.tilt = o.tilt ?? D.tilt; O.ang = o.ang; }
    e.drawn3d = drawBeast(rd, e.mesh, x, y, O);
    if (!e.drawn3d && (proc || beast(e.mesh).failed || !rd.mesh3d.ok)) {      // no 3D: a plain shape of the same size and colour
      const s = SHAPES[o.fallback || D.fallback || 'dot'], c = o.glow || o.emissive || o.tint || WHITE, w = k * 1.8, h = w * (s ? s.h / s.w : 1), r = e.aim ? Math.atan2(e.vy, e.vx) + Math.PI / 2 : e.rot[2], cs = Math.cos(r), sn = Math.sin(r);
      if (s) rd.affine(s, [cs, sn, -sn, cs, x, y], -w / 2, -h / 2, w, h, [c[0], c[1], c[2], a], null, o.add ? 1 : 0);
    }
    if (o.light) light(x, y, o.lightR || k * 6, o.light, 0.5 * a);
  };
  G.effects.push(e);
  return e;
}
const WHITE = [1, 1, 1];

// ------------------------------------------------------------------ the showcase
let demoT = null;
const rnd = (a, b) => a + Math.random() * (b - a);
/** HOLLOWBOUND.game.demo3d(): one round of every mesh effect round the player. true: repeat every 5 s; false: stop. */
export function demo3d(repeat) {
  if (demoT) { clearInterval(demoT); demoT = null; }
  if (repeat === false) return;
  if (repeat === true) demoT = setInterval(() => { if (G.mode === 'play' && G.player && !G.loading) round(); }, 5000);
  preloadBeasts('dragon', 'phoenix');
  round();
}
function groundAt(x, y) { let gy = null; for (const p of G.map.geo.plats) if (x >= p.x1 && x <= p.x2 && p.y >= y - 6 && (gy == null || p.y < gy)) gy = p.y; return gy ?? y; }
function round() {
  const P = G.player, f = P.face < 0 ? -1 : 1, gx = P.x, gy = groundAt(P.x, P.y), parts = G.parts;
  const later = (t, fn) => G.effects.push({ t, upd(dt) { this.t -= dt; if (this.t > 0) return true; fn(); return false; }, draw() {} });
  // 1. meteors: molten rocks falling in from the upper left, tumbling, leaving fire, bursting on the ground
  for (let i = 0; i < 5; i++) later(i * 0.22, () => {
    const tx = gx + f * rnd(160, 520), ty = groundAt(tx, gy - 40), s = rnd(24, 44);
    spawnMesh({ mesh: 'meteor', x: tx - 520, y: ty - 640, vx: 760, vy: 940, life: 3, scale: s, glow: [1, 0.42, 0.06], tint: [1, 0.82, 0.74], ground: ty, light: [1, 0.5, 0.15], lightR: s * 7,
      trail: (e) => { const bx = e.x - e.vx * 0.045, by = e.y - e.vy * 0.045; parts.add({ shape: 'flame', x: bx + rnd(-6, 6), y: by + rnd(-6, 6), vx: -e.vx * 0.12, vy: -e.vy * 0.12, life: rnd(0.2, 0.4), size: s * rnd(0.6, 1), size2: 3, col: [1, rnd(0.35, 0.7), 0.08], front: false }); if (Math.random() < 0.4) parts.add({ shape: 'smoke', x: bx, y: by, life: 0.8, size: s * 0.8, size2: s * 2.4, col: [0.3, 0.26, 0.24], add: 0, a: 0.4, front: false }); },
      onLand: (e) => {
        parts.burst(e.x, e.y, 14, { shape: 'flame', speed: 300, life: 0.5, size: 40, size2: 6, col: [1, 0.5, 0.1], dir: -Math.PI / 2, arc: Math.PI });
        for (let k = 0; k < 6; k++) spawnMesh({ mesh: 'boulder', x: e.x, y: e.y - 6, vx: rnd(-300, 300), vy: rnd(-620, -260), g: 1900, life: 1.3, scale: rnd(5, 11), tint: [0.9, 0.7, 0.62], glow: [0.5, 0.16, 0.02], ground: ty, bounce: 0.4 });
        G.cam.shake = Math.max(G.cam.shake, 7);
      } });
  });
  // 2. ice: shards fly out level and fast, crystals erupt from the floor behind them
  later(1.5, () => {
    for (let i = 0; i < 6; i++) spawnMesh({ mesh: 'shard', x: gx + f * 30, y: gy - 60 + rnd(-26, 26), vx: f * rnd(700, 980), vy: rnd(-80, 80), life: 0.9, scale: rnd(16, 26), tint: [0.75, 0.92, 1], glow: [0.1, 0.3, 0.5], light: [0.4, 0.8, 1], lightR: 110,
      trail: (e) => { if (Math.random() < 0.5) parts.add({ shape: 'glow', x: e.x, y: e.y, life: 0.3, size: 18, size2: 3, col: [0.5, 0.85, 1], a: 0.6 }); } });
    for (let i = 0; i < 7; i++) later(0.15 + i * 0.07, () => { const x = gx + f * (140 + i * 62), y = groundAt(x, gy - 40);
      { const big = rnd(70, 120), e = spawnMesh({ mesh: 'crystal', x, y: y + 3, life: 1.6, scale: 8, fade: 0.4, rot: [0, rnd(0, 6), rnd(-0.12, 0.12)], spin: null, tint: [0.72, 0.9, 1], glow: [0.08, 0.25, 0.45], floor: 3, trail: (q) => { const u = Math.min(1, q.t / 0.16); q.scale = 8 + (big - 8) * (1 - (1 - u) * (1 - u)); } }); e.scale = 8; }
      parts.burst(x, y, 5, { shape: 'shard', speed: 220, life: 0.5, size: 9, col: [0.8, 0.95, 1], g: 600, dir: -Math.PI / 2, arc: 2 }); });
  });
  // 3. blades: a glaive and a boomerang thrown out and called back, tilted discs that really turn
  later(2.5, () => {
    for (const [mesh, dy, tint] of [['blade', -70, [0.85, 0.9, 1]], ['boomerang', -40, [1, 0.85, 0.6]]]) {
      spawnMesh({ mesh, x: gx + f * 30, y: gy + dy, vx: f * 900, vy: -60, life: 1.5, scale: 34, tint, glow: mesh === 'blade' ? [0.2, 0.3, 0.5] : [0.4, 0.25, 0.05],
        trail: (q, dt) => { q.vx -= f * 1300 * dt; q.vy += 80 * dt; } });
    }
  });
  // 4. rings and bones: shockwave rings widening along the ground, a spray of bones
  later(3.3, () => {
    for (let i = 0; i < 3; i++) later(i * 0.16, () => spawnMesh({ mesh: 'ring', x: gx, y: gy - 6, life: 0.8, scale: 30, scale2: 190 + i * 30, fade: 0.5, tint: [1, 0.85, 0.4], glow: [0.6, 0.35, 0.05], layer: 'mid', outline: false, add: 0.6 }));
    for (let i = 0; i < 9; i++) spawnMesh({ mesh: 'bone', x: gx + f * 40, y: gy - 50, vx: f * rnd(120, 560), vy: rnd(-760, -360), g: 1800, life: 2.2, scale: rnd(13, 21), ground: groundAt(gx + f * 200, gy - 40), bounce: 0.45, fade: 0.4 });
  });
  // 5. the dragon's head rises out of a rune and breathes; a phoenix stoops across
  later(0.2, () => {
    const x = gx - f * 170, y = gy;
    G.effects.push({ t: 0, mid: true, upd(dt) { this.t += dt; return this.t < 3.4; }, draw(rd) { const a = Math.min(1, this.t * 3, (3.4 - this.t) * 2), w = 230; rd.quad(SHAPES.rune, x - w / 2, y - 26, w, 52, [1, 0.45, 0.12, 0.8 * a], null, 1); rd.quad(SHAPES.glow, x - w * 0.6, y - 60, w * 1.2, 110, [1, 0.35, 0.08, 0.5 * a], null, 1); } });
    spawnMesh({ mesh: 'dragon', x, y: y + 300, life: 3.4, scale: 330, face: f, quarter: 0.7, pitch: 0.3, clip: 'hover_breath_hold', clipT: 0.2, clipSpeed: 0.45, loop: false, ember: 2.2, fadeIn: 0.2, fade: 0.5, floor: 0, points: ['mouth'],
      trail: (q) => { const rise = Math.min(1, q.t / 0.7), sink = Math.max(0, (q.t - 2.8) / 0.6); q.y = y + 300 - 150 * rise * rise * (3 - 2 * rise) + 200 * sink * sink; q.o.floor = y - q.y;      // only what is above the rune is drawn
        const m = q.at.mouth; if (m && q.t > 0.9 && q.t < 2.6) parts.add({ shape: 'flame', x: q.x + m[0] + rnd(-6, 6), y: q.y + m[1] + rnd(-6, 6), vx: f * rnd(420, 760), vy: rnd(40, 190), life: rnd(0.3, 0.5), size: rnd(18, 34), size2: 64, col: [1, rnd(0.4, 0.75), 0.1], a: 0.85 }); } });
  });
  later(3.2, () => {
    spawnMesh({ mesh: 'phoenix', x: gx - f * 620, y: gy - 430, vx: f * 820, vy: 250, life: 1.6, scale: 44, face: f, pitch: -0.3, clip: 'stoop', clipT: 0.35, clipSpeed: 0.25, loop: false, ember: 1.8, fadeIn: 0.15, fade: 0.3, light: [1, 0.55, 0.15], lightR: 260,
      trail: (e) => { parts.add({ shape: 'flame', x: e.x - f * 40 + rnd(-14, 14), y: e.y + rnd(-14, 14), vy: -30, life: rnd(0.3, 0.6), size: rnd(18, 34), size2: 4, col: [1, rnd(0.45, 0.8), 0.12] }); } });
  });
}
