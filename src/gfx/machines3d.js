// Velscour's class machines and thrown steel as live 3D models (baked from its three.js sources by tools/models3d/bake.mjs
// into assets/models/gunner and assets/models/blades; drawn through gfx/beasts3d.js like every other model):
//   the Gunner's four turrets (summon keys turret, flameturret, rocketturret, cryoturret): a stand and a head that
//       turns. The head slews to its target (through the viewer when it changes side) and tips its barrel up or down
//       at it, sweeps slowly while it has none, drops onto its stand spinning when summoned; the Gun Turret's barrels
//       spin while it fires, the Flame Turret's pilot light flares, the Rocket Turret's exhausts light, the Cryo
//       Turret's coils and crystal glow. turretMuzzle() is where the barrel ends, so its shots leave from there.
//   his Bombing Run biplane: drawBiplane(rd, x, y, { face, pitch, roll, t }) with the propeller turning.
//   the Rogue's and the Ninja's steel: drawSteel(rd, 'dagger' | 'kunai' | 'shuriken' | 'caltrop' | 'hook', x, y, o).
// Every draw returns false until its model is in (or without 3D): the caller keeps its painted piece.
import { G, clamp } from '../state.js';
import { drawBeast, modelPath, outlineOf, beast } from './beasts3d.js';
import { SHAPES } from './fx.js';

const TAU = Math.PI * 2;
/** World units per model unit: the bake's unit is 1/1024 of a Velscour tile, and a Velscour hero (1.53 tiles) stands ~100 here. */
const KT = 64 / 1024, TILE3 = 64;
// pivot: the head's height on the stand, mz: [the barrel's reach, its height over the pivot] (Velscour tiles, from the bake)
export const TURRETS = {
  turret: { pivot: 0.784, mz: [1.092, 0.238], glow: [1, 0.82, 0.44], top: 92 },
  flameturret: { pivot: 0.7, mz: [1.008, 0.21], glow: [1, 0.54, 0.12], top: 84 },
  rocketturret: { pivot: 0.69, mz: [0.54, 0.45], glow: [1, 0.7, 0.25], top: 96 },
  cryoturret: { pivot: 0.756, mz: [1.092, 0.21], glow: [0.44, 0.85, 1], top: 90 },
};
for (const k in TURRETS) modelPath(k, 'gunner/' + k);
modelPath('biplane', 'gunner/biplane');
export const STEEL = ['dagger', 'kunai', 'shuriken', 'caltrop', 'hook'];
for (const k of STEEL) modelPath(k, 'blades/' + k);
const on = () => G.settings.machines3d !== false;

/** Which turret model a summon wears (its summon key), or null. */
export function turretKey(a) { const k = a && a.kind === 'summon' && a.sk && a.sk.m && a.sk.m.sum; return k && TURRETS[k] ? k : null; }
/** Start loading the Gunner's models (his signature's init, the title's class preview). */
export function preloadGunner3D() { if (!on()) return; for (const k in TURRETS) beast(k); beast('biplane'); }

/** Where a turret's barrel ends when it aims along ang (the screen angle to its target): [x, y] in the world, or null for anything else. */
export function turretMuzzle(a, ang) {
  const k = turretKey(a); if (!k || !on()) return null;
  const T = TURRETS[k], sc = (a.scale || 1) * TILE3, el = clamp(Math.atan2(-Math.sin(ang), Math.abs(Math.cos(ang))), -0.45, 0.6), f = Math.cos(ang) < 0 ? -1 : 1;
  return [a.x + f * Math.cos(el) * T.mz[0] * sc, a.y - (T.pivot + T.mz[1]) * sc - Math.sin(el) * T.mz[0] * sc];
}

const STAND_YAW = 0.55, O = {}, HEAD = { ry: 0, rx: 0 }, BARRELS = { rz: 0 }, BONES = { head: HEAD, barrels: BARRELS }, RINK = [0, 0, 0], FLASH = [1, 1, 1, 0], FROZEN = [0.6, 0.85, 1.3];
const HIDE_ROCKET = ['exhaust:flame'], HIDE_CRYO = ['coils:lit'], PTS = ['muzzle'];
/** A Gunner turret summon in 3D. False: draw its painted sprite. */
export function drawTurretActor(rd, a, light) {
  const key = turretKey(a); if (!key || !on()) return false;
  const T = TURRETS[key], b = a.body, now = G.time, S = a._t3 || (a._t3 = { h: b.face < 0 ? -1 : 1, base: b.face < 0 ? -1 : 1, el: 0, spin: 0, rev: 0, idle: 0, age: 0, last: now, at: {}, ok: false });
  const dt = clamp(now - S.last, 0, 0.1), sc = a.scale || 1; S.last = now; S.age += dt;
  const frozen = a.status.freeze > 0, tg = a.target && !a.target.dead && !a.dead ? a.target : null, firing = a.lunge > 0.05 && !a.dead;
  let wantH, wantEl = 0;
  if (tg) { const dx = tg.x - b.x, dy = tg.cy - (b.y - (T.pivot + T.mz[1]) * TILE3 * sc); wantH = dx >= 0 ? 1 : -1; wantEl = clamp(Math.atan2(-dy, Math.abs(dx)), -0.45, 0.6); S.base = wantH; S.idle = 0; }
  else { S.idle += dt; wantH = clamp(S.base * 0.6 + Math.sin(S.idle * 0.7) * 0.55, -1, 1); }            // sweeping round its last bearing
  if (!frozen) { const v = dt * (tg ? 7 : 1.6); S.h += clamp(wantH - S.h, -v, v); S.el += (wantEl - S.el) * Math.min(1, dt * 10); }
  S.rev = firing ? 1 : Math.max(0, S.rev - dt * 1.6); S.spin += dt * 30 * S.rev;
  const land = Math.min(1, S.age / 0.3), drop = (1 - land) * (1 - land) * 70 * sc, up = S.age < 0.45 ? (1 - S.age / 0.45) ** 2 * TAU * 1.5 : 0;      // it falls onto its spot, the head spinning up
  const dead = a.dead ? Math.min(1, (a.deadT || 0) / 0.8) : 0, alpha = (a.alpha ?? 1) * Math.min(1, land * 2) * (1 - dead);
  if (alpha <= 0.01) return true;
  HEAD.ry = S.h * (Math.PI / 2 - 0.22) + up - STAND_YAW; HEAD.rx = -S.el - (firing ? a.lunge * 0.05 : 0) + dead * 0.5; BARRELS.rz = S.spin;
  for (const k in O) O[k] = undefined;
  O.k = KT * sc; O.yaw = STAND_YAW; O.tilt = 0.2; O.bones = BONES; O.lit = light; O.alpha = alpha; O.points = PTS; O.at = S.at; O.tint = frozen ? FROZEN : null;
  O.ember = key === 'flameturret' ? (firing ? 2.6 : 1) : key === 'cryoturret' ? (firing ? 2 : 1.1) : key === 'rocketturret' ? 1.6 : 1.2;
  O.hide = key === 'rocketturret' && !firing ? HIDE_ROCKET : key === 'cryoturret' && !firing ? HIDE_CRYO : null;
  if (G.settings.outlines && !a.dead) { const L = outlineOf(a); RINK[0] = L.ink[0]; RINK[1] = L.ink[1]; RINK[2] = L.ink[2]; O.ring = RINK; O.rim = L.rim; O.rimA = L.rimA; }
  if (a.flash > 0) { const c = a.flashCol; FLASH[0] = c ? c[0] : 1; FLASH[1] = c ? c[1] : 1; FLASH[2] = c ? c[2] : 1; FLASH[3] = Math.min(c ? 0.5 : 0.8, a.flash * (c ? 1.1 : 1.9)); O.flash = FLASH; }
  const y = b.y + (b.sy || 0) - drop - 3 * sc;
  if (land < 1 && land > 0.6) { const r = 34 * sc; rd.quad(SHAPES.glow, b.x - r, b.y - r * 0.4, r * 2, r * 0.8, [0.75, 0.63, 0.5, (1 - land) * 1.6 * (a.alpha ?? 1)], null, 1); }      // dust where it lands
  S.ok = drawBeast(rd, key, b.x, y, O);
  if (!S.ok) return false;
  a._top = y - T.top * sc - 6;
  // the muzzle: a flash when it fires, the pilot light, the ice crystal's glow, the rockets' back-blast
  const m = S.at.muzzle, t = a.animT || now;
  if (m && !a.dead) {
    const mx = b.x + m[0], my = y + m[1], g = T.glow, kick = Math.min(1, a.lunge || 0);
    const gl = (r, al) => { if (al > 0.02) rd.quad(SHAPES.glow, mx - r, my - r, r * 2, r * 2, [g[0], g[1], g[2], Math.min(1, al) * alpha], null, 1); };
    if (key === 'turret') { if (firing) gl((10 + Math.random() * 6) * sc, 0.9 * kick + 0.2); }
    else if (key === 'flameturret') gl((firing ? 20 : 7 + Math.sin(t * 17) * 1.4) * sc, firing ? 0.9 : 0.5);
    else if (key === 'cryoturret') gl((10 + Math.sin(t * 3) * 2 + (firing ? 10 : 0)) * sc, firing ? 0.9 : 0.4);
    else if (firing) { const r = 18 * sc, bx = b.x - m[0] * 0.9; rd.quad(SHAPES.glow, bx - r, my - r, r * 2, r * 2, [g[0], g[1], g[2], kick * alpha], null, 1); }
  }
  return true;
}

const PLANE = {}, PROP = { rz: 0 }, PBONES = { prop: PROP };
/**
 * The Bombing Run biplane with its middle at (x, y). o: { face (-1 | 1), pitch (+ nose up), roll, t (seconds: the
 * propeller), k (size; 1 = Velscour's: ~120 units nose to tail, 2.6 tiles of wing), quarter, alpha, lit }. False until the model is in.
 */
export function drawBiplane(rd, x, y, o = {}) {
  if (!on()) return false;
  for (const k in PLANE) PLANE[k] = undefined;
  PROP.rz = (o.t || 0) * 38;
  PLANE.k = KT * (o.k || 1); PLANE.face = o.face < 0 ? -1 : 1; PLANE.quarter = o.quarter ?? 0.3; PLANE.tilt = o.tilt ?? 0.24; PLANE.pitch = o.pitch; PLANE.roll = o.roll; PLANE.bones = PBONES;
  PLANE.alpha = o.alpha; PLANE.lit = o.lit; PLANE.ember = 1.2; PLANE.points = o.points; PLANE.at = o.at;
  if (!drawBeast(rd, 'biplane', x, y, PLANE)) return false;
  const f = PLANE.face, r = 22 * (o.k || 1), nx = x + f * 52 * (o.k || 1) * Math.cos(o.pitch || 0), ny = y - 52 * (o.k || 1) * Math.sin(o.pitch || 0) * 1;      // the propeller's blur
  rd.quad(SHAPES.glow, nx - r * 0.35, ny - r, r * 0.7, r * 2, [0.95, 0.9, 0.8, 0.22 * (o.alpha ?? 1)], null, 1);
  return true;
}

const ST = {}, SROT = [0, 0, 0];
/**
 * A piece of thrown steel centred at (x, y). o: { len: world units long (the star: across), ang: its heading on screen
 * (radians, like atan2(dy, dx)) for the long pieces, roll: turned about its own length, pitch: tipped toward the viewer,
 * spin: the star's / the caltrop's turn (radians), tint, glow, alpha, lit, flash, floor: world units below (x, y) under
 * which nothing is drawn (a blade bursting out of the floor) }. False until the model is in.
 */
export function drawSteel(rd, kind, x, y, o = {}) {
  if (!on()) return false;
  for (const k in ST) ST[k] = undefined;
  ST.k = (o.len || 40) / 1024; ST.yaw = 0; ST.tint = o.tint; ST.glow = o.glow; ST.alpha = o.alpha; ST.lit = o.lit; ST.flash = o.flash; ST.light = o.light ?? 1.15; ST.poster = 0; ST.rot = SROT; ST.floor = o.floor;
  if (kind === 'shuriken') { ST.yaw = 0.3; ST.tilt = o.tilt ?? 0.85; SROT[0] = 0; SROT[1] = 0; SROT[2] = o.spin || 0; }
  else if (kind === 'caltrop') { ST.tilt = 0.3; SROT[0] = (o.spin || 0) * 0.7; SROT[1] = o.spin || 0; SROT[2] = (o.spin || 0) * 0.4; }
  else { ST.tilt = 0; SROT[0] = o.pitch ?? 0.3; SROT[1] = o.roll || 0; SROT[2] = 0; ST.ang = (o.ang || 0) + Math.PI / 2; }
  return drawBeast(rd, kind, x, y, ST);
}
