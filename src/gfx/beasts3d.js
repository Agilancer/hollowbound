// Live 3D creatures and meshes in the side view. Models are Velscour's Blender-built GLBs (assets/models/beasts/<id>.glb:
// y up, facing +z, feet or hover point at the origin, named clips, WebP textures) loaded by gfx/glb.js, posed on the
// CPU, skinned and lit on the GPU by gpu/mesh3d.js into a cell of the atlas, and that cell is drawn as a sprite. A cell
// is one texel per world unit (the heroes' pixel grid) with crisp alpha, toon-banded light from the upper left and a
// dark outline, so a dragon beside a painted knight reads as the same kind of art.
//
//   drawBeast(rd, id, x, y, o)     draw model `id` (or a gfx/meshes3d.js mesh) with its origin at world (x, y). Returns
//                                  false while the model loads, without WebGPU support, or when the frame's cells are
//                                  full: every caller keeps its painted sprite as the fallback.
//   drawBeastActor(rd, a, light)   a summon whose key has a look here (LOOKS): the clip state machine below drives it
//                                  from the actor's state (idle, fly/walk, attack, hit, death). gfx/draw.js asks first.
//   beastPet / drawBeastPet        the same for familiars (game/pet.js), picked by bestiary id / name (petLook).
//   drawHeroBack(rd, a, light)     what a hero wears on the back in 3D: the Dragon Knight's wings.
//   beastPoint(a, name)            where a bone asked for in a look's `points` was last drawn, in the world.
//   drawDkWings / drawDoll / drawFirebird   Velscour's signature models by name, for game/sigs.js and the spells.
//   preloadBeasts(...ids)          start loading models ('id' or 'id:skin') ahead of their first draw.
//   defineModel(id, model)         a model made elsewhere drawn by id (held weapons: gfx/weapons3d.js).
//   modelPath(id, rel)             a GLB that lives elsewhere under assets/models (gfx/machines3d.js).
// Effects built on this (spells): gfx/fx3d.js.
import { G, clamp } from '../state.js';
import { asset } from '../core/paths.js';
import { loadGLB, Poser } from './glb.js';
import { meshModel } from './meshes3d.js';
import { SHAPES } from './fx.js';
import { pixelShapes } from './light.js';

const BASE = asset('models/beasts/'), ROOT_DIR = asset('models/');
const models = new Map(), skins = new Map(), paths = new Map();
/** A model kept outside models/beasts: `rel` under assets/models, without .glb (gfx/machines3d.js: 'gunner/turret'). */
export function modelPath(id, rel) { paths.set(id, rel); }
const ease = (u) => u * u * (3 - 2 * u), TAU = Math.PI * 2;
/** The side view's camera: how far a beast is turned toward the viewer out of pure profile, and the downward tilt. */
export const VIEW = { quarter: 0.5, tilt: 0.2 };

function finish(B, m) {
  // how far the skin reaches from the joint that carries it (bind pose): the margin a cell needs round the joints
  const n = m.pal.length, bind = new Float32Array(n * 3);
  for (let k = 0; k < n; k++) {
    const a = m.ibm, o = k * 16, a00 = a[o], a01 = a[o + 4], a02 = a[o + 8], a10 = a[o + 1], a11 = a[o + 5], a12 = a[o + 9], a20 = a[o + 2], a21 = a[o + 6], a22 = a[o + 10];
    const det = a00 * (a11 * a22 - a12 * a21) - a01 * (a10 * a22 - a12 * a20) + a02 * (a10 * a21 - a11 * a20) || 1, tx = a[o + 12], ty = a[o + 13], tz = a[o + 14];
    bind[k * 3] = -((a11 * a22 - a12 * a21) * tx + (a02 * a21 - a01 * a22) * ty + (a01 * a12 - a02 * a11) * tz) / det;
    bind[k * 3 + 1] = -((a12 * a20 - a10 * a22) * tx + (a00 * a22 - a02 * a20) * ty + (a02 * a10 - a00 * a12) * tz) / det;
    bind[k * 3 + 2] = -((a10 * a21 - a11 * a20) * tx + (a01 * a20 - a00 * a21) * ty + (a00 * a11 - a01 * a10) * tz) / det;
  }
  let fat = 0;
  for (const p of m.prims) {
    const j16 = new Uint16Array(p.jc);
    for (let v = 0; v < p.count; v++) {
      const o = v * 12; let best = 0; for (let k = 1; k < 4; k++) if (p.vtx[o + 8 + k] > p.vtx[o + 8 + best]) best = k;
      const j = j16[v * 6 + best] * 3; fat = Math.max(fat, Math.hypot(p.vtx[o] - bind[j], p.vtx[o + 1] - bind[j + 1], p.vtx[o + 2] - bind[j + 2]));
    }
  }
  B.model = m; B.poser = new Poser(m); B.fat = fat; B.ready = true;
  for (const c in m.clips) B.clips[c] = m.clips[c].dur;
}
/** The record of model id (starts its load): { ready, failed, clips: { name: seconds }, model }. */
export function beast(id) {
  let B = models.get(id);
  if (B) return B;
  models.set(id, (B = { id, ready: false, failed: false, model: null, poser: null, gpu: null, fat: 0, clips: {} }));
  const proc = meshModel(id);
  if (proc) finish(B, proc);
  else loadGLB(paths.has(id) ? ROOT_DIR + paths.get(id) + '.glb' : BASE + id + '.glb').then((m) => finish(B, m)).catch((e) => { B.failed = true; console.warn('beast model unavailable:', id, e.message || e); });
  return B;
}
export const beastReady = (id) => beast(id).ready;
/** Register a model built in code or dressed from another (gfx/weapons3d.js: a weapon in an item's finish) under `id`. */
export function defineModel(id, m) {
  const old = models.get(id); if (old && old.ready) return old;
  const B = old || { id, ready: false, failed: false, model: null, poser: null, gpu: null, fat: 0, clips: {} };
  models.set(id, B); finish(B, m); return B;
}
export function preloadBeasts(...ids) { for (const s of ids) { const [id, skin] = s.split(':'); beast(id); if (skin && G.rd && G.rd.mesh3d.ok) skinTex(G.rd.mesh3d, id, skin); } }
/** Another hide for a model's UVs: assets/models/beasts/<id>_<skin>.webp. undefined while loading, null if missing. */
function skinTex(m3, id, skin) {
  const k = id + ':' + skin;
  let s = skins.get(k);
  if (!s) {
    skins.set(k, (s = { tex: undefined }));
    fetch(BASE + id + '_' + skin + '.webp').then((r) => { if (!r.ok) throw new Error(r.status); return r.blob(); })
      .then((b) => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })).then((bm) => { s.tex = m3.texture(bm); bm.close && bm.close(); })
      .catch(() => { s.tex = null; });
  }
  return s.tex;
}

// ------------------------------------------------------------------ drawBeast
const ROOT = new Float32Array(16), PR = {}, TINT = [1, 1, 1, 1], RING = [1, 1, 1, 1], RINGF = [0, 0, 0, 1], NOPTS = {};
const OX = [1, 0.7, 0, -0.7, -1, -0.7, 0, 0.7], OY = [0, 0.7, 1, 0.7, 0, -0.7, -1, -0.7];
/** ROOT = Rz(-ang) * Rx(tilt) * Ry(yaw) * Rx(-pitch) * Rz(roll) * R(rot) * k, in cell space (x right, y up, z to the viewer). */
function rootMatrix(o, k) {
  let m = [k, 0, 0, 0, k, 0, 0, 0, k];                                    // row-major 3x3
  const rx = (a) => { const c = Math.cos(a), s = Math.sin(a); m = [m[0], m[1], m[2], c * m[3] - s * m[6], c * m[4] - s * m[7], c * m[5] - s * m[8], s * m[3] + c * m[6], s * m[4] + c * m[7], s * m[5] + c * m[8]]; };
  const ry = (a) => { const c = Math.cos(a), s = Math.sin(a); m = [c * m[0] + s * m[6], c * m[1] + s * m[7], c * m[2] + s * m[8], m[3], m[4], m[5], -s * m[0] + c * m[6], -s * m[1] + c * m[7], -s * m[2] + c * m[8]]; };
  const rz = (a) => { const c = Math.cos(a), s = Math.sin(a); m = [c * m[0] - s * m[3], c * m[1] - s * m[4], c * m[2] - s * m[5], s * m[0] + c * m[3], s * m[1] + c * m[4], s * m[2] + c * m[5], m[6], m[7], m[8]]; };
  const r = o.rot;
  if (r) { if (r[2]) rz(r[2]); if (r[0]) rx(r[0]); if (r[1]) ry(r[1]); }                                               // the model's own turn (Y, then X, then Z)
  if (o.roll) rz(o.roll);
  if (o.pitch) rx(-o.pitch);
  const yaw = o.yaw ?? (o.face ?? 1) * (Math.PI / 2 - (o.quarter ?? VIEW.quarter)); if (yaw) ry(yaw);
  const tilt = o.tilt ?? VIEW.tilt; if (tilt) rx(tilt);
  if (o.ang) rz(-o.ang);
  ROOT[0] = m[0]; ROOT[1] = m[3]; ROOT[2] = m[6]; ROOT[3] = 0; ROOT[4] = m[1]; ROOT[5] = m[4]; ROOT[6] = m[7]; ROOT[7] = 0;
  ROOT[8] = m[2]; ROOT[9] = m[5]; ROOT[10] = m[8]; ROOT[11] = 0; ROOT[12] = 0; ROOT[13] = 0; ROOT[14] = 0; ROOT[15] = 1;
}
/**
 * Draw model `id` with its origin (feet / hover point) at world (x, y). o: {
 *   k: world units per model unit (size), res: cell texels per world unit (default 1: the heroes' pixel grid),
 *   face: -1..1 (left..right; in between it turns through the viewer) or yaw: radians about the vertical (0 = toward the
 *   viewer, +PI/2 = profile to the right), quarter / tilt: the camera (default VIEW), pitch (+ nose up), roll,
 *   ang: a turn in the screen plane (radians, like atan2(dy, dx): the nose follows a flight direction), rot: [rx, ry, rz]
 *   the model's own turn first (tumbling rocks, spinning blades),
 *   clip, t (seconds), loop (false: clamp at the end), clip2 + t2 + mix (0..1): a blend toward a second clip,
 *   or layers: [{ clip, t, w, loop }, ...] blended in order (nLayers: how many of them to use),
 *   bones: { name: { rx, ry, rz, s, sx, sy, sz } } after the clips, hide / show: [mesh names],
 *   skin / eskin: hide and glow-map textures <id>_<skin>.webp, tint: [r, g, b] on the hide, hue (radians) / sat / val,
 *   glow: [r, g, b] light from within (on a procedural mesh: through its glow mask), ember: strength of the glow map,
 *   light: brightness of the 3D light, unlit: 0..1 flat colour,
 *   lit: [r, g, b] the scene's light (the map's tint, as painted sprites get), alpha, add: draw as light (0..1),
 *   flash: [r, g, b, amount], ring: [r, g, b] a coloured outline (the game's Outlines setting), bloom: 0..1 itself again as light,
 *   outline: false for no ink line, inner: px of depth step that inks an overlap (0 off), poster: brightness levels (0 off),
 *   cut: [nx, ny, nz, d] drop what is behind a plane (cell space: px, y up, origin = the model's), floor: world units
 *   below the origin under which nothing is drawn (a head rising out of a rune),
 *   points: [bone names] and at: {} to receive { name: [dx, dy] } world offsets from (x, y) }
 */
export function drawBeast(rd, id, x, y, o = NOPTS) {
  const m3 = rd.mesh3d;
  if (!m3 || !m3.ok) return false;
  const B = beast(id);
  if (!B.ready) return false;
  let skin = null, eskin = null;
  if (o.skin) { skin = skinTex(m3, id, o.skin); if (skin === undefined) return false; }      // never a frame in the wrong hide
  if (o.eskin) { eskin = skinTex(m3, id, o.eskin); if (eskin === undefined) return false; }
  const t0 = performance.now(), M = B.model;
  if (!B.gpu) { B.gpu = m3.upload(M, { glowMask: !!M.procedural }); for (const im of M.images) im && im.close && im.close(); M.images = []; }
  const res = o.res || 1, k = (o.k || 1) * res, Pz = B.poser;
  rootMatrix(o, k);
  if (o.layers) { const L = o.layers, ln = o.nLayers ?? L.length; Pz.set(L[0].clip, L[0].t, L[0].loop); for (let i = 1; i < ln; i++) Pz.mix(L[i].clip, L[i].t, L[i].w, L[i].loop); }
  else { Pz.set(o.clip, o.t || 0, o.loop); if (o.clip2 && o.mix > 0) Pz.mix(o.clip2, o.t2 ?? o.t ?? 0, o.mix, o.loop2 ?? o.loop); }
  if (o.bones) Pz.bones(o.bones);
  Pz.solve(ROOT);
  const n = M.pal.length, base = m3.reserve(n); Pz.write(m3.pal, base * 16);
  // the cell: the joints' bounds on screen, plus the skin's reach
  const W = Pz.world, pal = M.pal; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, zr = 0;
  for (let i = 0; i < n; i++) { const q = pal[i] * 16, px = W[q + 12], py = W[q + 13], pz = W[q + 14]; if (px < x0) x0 = px; if (px > x1) x1 = px; if (py < y0) y0 = py; if (py > y1) y1 = py; if (pz > zr) zr = pz; else if (-pz > zr) zr = -pz; }
  const fat = B.fat * k * (o.fat || 1) + 2;
  let ox = Math.ceil(fat - x0), w = ox + Math.ceil(x1 + fat), oy = Math.ceil(y1 + fat), h = oy + Math.ceil(fat - y0);
  if (o.floor != null) { const f = Math.ceil(o.floor * res) + 2; if (h > oy + f) h = Math.max(4, oy + f); }
  if (!(w > 0 && h > 0) || w > 1200 || h > 1200) { m3.unreserve(n); return false; }
  PR.ox = ox; PR.oy = oy; PR.zr = zr + fat; PR.tint = o.tint; PR.light = o.light; PR.glow = o.glow; PR.ember = o.ember;
  PR.cut = o.cut || (o.floor != null ? [0, 1, 0, o.floor * res] : null);
  PR.outline = o.add ? false : o.outline; PR.inner = o.inner ?? clamp(0.04 * Math.max(w, h), 3, 14); PR.cover = o.cover; PR.poster = o.poster ?? 8; PR.ink = o.ink; PR.unlit = o.unlit;
  PR.hue = o.hue; PR.sat = o.sat; PR.val = o.val; PR.hide = o.hide; PR.show = o.show; PR.skin = skin; PR.eskin = eskin;
  const r = m3.draw(B.gpu, base, w, h, PR);
  if (!r) { m3.unreserve(n); return false; }
  const s = 1 / res, wx = Math.round(x * res) * s - ox * s, wy = Math.round(y * res) * s - oy * s, a = o.alpha ?? 1, lit = o.lit;
  if (o.ring && a > 0.05 && !o.add) {            // the game's outline: the cell as a flat silhouette, nudged eight ways behind it
    if (o.rim && a >= 0.99) { RING[3] = (o.rimA ?? 0.5) * 0.55; RINGF[0] = o.rim[0]; RINGF[1] = o.rim[1]; RINGF[2] = o.rim[2]; for (let i = 0; i < 8; i++) rd.quad(r, wx + OX[i] * 2.1, wy + OY[i] * 2.1, w * s, h * s, RING, RINGF, 0); }
    RING[3] = a >= 0.99 ? 0.9 : a * a * a * 0.45; RINGF[0] = o.ring[0]; RINGF[1] = o.ring[1]; RINGF[2] = o.ring[2];
    for (let i = 0; i < 8; i++) rd.quad(r, wx + OX[i], wy + OY[i], w * s, h * s, RING, RINGF, 0);
  }
  TINT[0] = lit ? lit[0] : 1; TINT[1] = lit ? lit[1] : 1; TINT[2] = lit ? lit[2] : 1; TINT[3] = a;
  rd.quad(r, wx, wy, w * s, h * s, TINT, o.flash || null, o.add ? (o.add === true ? 1 : o.add) : 0);
  if (o.bloom > 0) { const e = 0.035; TINT[3] = a * o.bloom; rd.quad(r, wx - w * s * e, wy - h * s * e, w * s * (1 + 2 * e), h * s * (1 + 2 * e), TINT, null, 1); }     // itself again as light, a touch larger: it burns
  if (o.points && o.at) for (const name of o.points) { const i = M.byName[name]; if (i != null) { const p = o.at[name] || (o.at[name] = [0, 0]); p[0] = W[i * 16 + 12] * s; p[1] = -W[i * 16 + 13] * s; } }
  m3.stats.cpu += performance.now() - t0;
  return true;
}

// ------------------------------------------------------------------ looks: which model a summon or a pet wears, and how it moves
// a hatchling's proportions on the grown dragon's rig: big head on a short neck, stubby tail, small wings, thick limbs
const WHELP = { neck1: { s: 0.8 }, head: { s: 1.85 }, tail1: { s: 0.62 }, wroot_L: { s: 0.84 }, wroot_R: { s: 0.84 }, chest: { s: 1.08 },
  thigh_L: { s: 1.15 }, thigh_R: { s: 1.15 }, upperarm_L: { s: 1.15 }, upperarm_R: { s: 1.15 } };
// each grub kind's own build on the shared rig (bone scales: x/z girth, y length)
const GRUB_SHAPE = (() => {
  const b = (f) => { const o = {}; for (let i = 0; i < 12; i++) { const r = f(i / 11); if (r) o['seg' + i] = r; } return o; };
  const mid = (u) => Math.sin(Math.PI * Math.min(1, u / 0.85));
  return { white: {}, orange: b((u) => ({ sx: 1 + 0.38 * mid(u), sz: 1 + 0.32 * mid(u), sy: 0.97 })), brown: { ...b(() => ({ sx: 0.78, sz: 0.8, sy: 1.14 })), head: { sx: 0.85, sz: 0.85, sy: 1.25 } },
    yellow: { ...b((u) => (u > 0.75 ? { sx: 1.12, sz: 1.12 } : null)), head: { s: 1.28 } }, green: b((u) => ({ sx: 1 + 0.18 * mid(u), sz: 1 + 0.26 * mid(u) })), pink: b((u) => (u > 0.2 && u < 0.7 ? { sx: 1.22, sz: 1.18 } : null)) };
})();
const HATCH = ['white', 'orange', 'pink', 'yellow', 'green', 'brown'];      // the brood's order (Velscour's carriongrubs.js)
const GRUB_GLOW = { white: [0.9, 0.86, 0.7], orange: [1, 0.55, 0.2], pink: [1, 0.6, 0.7], yellow: [0.95, 0.85, 0.3], green: [0.6, 0.85, 0.3], brown: [0.8, 0.35, 0.25] };
const DOLL_HIDE = ['rotten_1', 'rotten_2', 'rotten_3', 'rotten_4', 'rotten_5', 'rotten_6', 'rotten_7', 'rotten_8'];

// A look: model + hide + size, and the clips of its state machine.
//   k: world units per model unit (a hero stands ~100)        dy: the origin against the actor's feet (world units, + down)
//   idle / move: [clip, rate]                                 atk: [{ clip, t0, t1, dur, in, out, w }] one is picked per attack
//   hit: { clip, t0, t1, dur, w }                             die: { clip, t0, t1, fall }  (a dead summon is drawn for 1.3 s)
//   born: seconds to grow in (and bornClip: { clip, t0, t1 }) fly: banks into turns, bobs, no ground shadow of its own
//   top: world units from the origin up to where bars sit     shadow: ground shadow width for fliers (0 none)
const DRAGON = { idle: ['fly_hover', 1], move: ['fly', 1.15], movePitch: -0.1, fly: true, bob: 4,
  atk: [{ clip: 'hover_breath_hold', t0: 0.4, t1: 0.95, dur: 0.55, in: 0.08, out: 0.28, pitch: 0.1 }], hit: { clip: 'hit_air', t0: 0.1, t1: 0.66, dur: 0.4, w: 0.85 },
  die: { clip: 'death_air', t0: 0.9, t1: 2.9, fall: 70, roll: 0.5 }, born: 0.4, points: ['mouth'], emberAtk: 1.2 };
const BIRD = { idle: ['hover', 1], move: ['fly', 1], movePitch: -0.14, fly: true, bob: 3, beat: true,
  atk: [{ clip: 'strike', t0: 0.1, t1: 0.65, dur: 0.5, in: 0.07, out: 0.16 }], hit: { clip: 'screech', t0: 0.2, t1: 0.6, dur: 0.3, w: 0.6 }, die: { clip: 'stoop', t0: 0, t1: 0.6, fall: 90, roll: 1.1 }, points: ['head'] };
const GRUB = { idle: ['idle', 1], move: ['slither', 1.2], quarter: 0.42,
  atk: [{ clip: 'bite', t0: 0, t1: 0.7, dur: 0.6, in: 0.05, out: 0.12 }, { clip: 'slam', t0: 0, t1: 1, dur: 0.75, in: 0.06, out: 0.14 }, { clip: 'whip', t0: 0, t1: 0.9, dur: 0.7, in: 0.06, out: 0.14 }, { clip: 'spit', t0: 0, t1: 0.83, dur: 0.65, in: 0.06, out: 0.12 }],
  hit: { clip: 'hit', t0: 0, t1: 0.41, dur: 0.36, w: 0.9 }, die: { clip: 'death', t0: 0, t1: 1.29, fall: 0 }, born: 0.55, emberAtk: 1.6 };
const grub = (kind) => ({ model: 'grub', ...(kind === 'white' ? {} : { skin: kind, eskin: kind + '_glow' }), k: 24, bones: GRUB_SHAPE[kind], ember: 0.5, top: 34, glowCol: GRUB_GLOW[kind], ...GRUB });
export const LOOKS = {
  // the Dragon Knight's and the Dragoon's dragons
  whelp: { model: 'dragon', skin: 'whelp', k: 92, bones: WHELP, speed: 1.7, ember: 1.5, dy: -6, top: 62, shadow: 46, ...DRAGON },
  wyvern: { model: 'dragon_wyvern', k: 150, speed: 1.2, ember: 1.2, dy: -8, top: 88, shadow: 70, ...DRAGON },
  frostwyrm: { model: 'dragon_frost', k: 180, speed: 1, ember: 1.5, dy: -10, top: 104, shadow: 84, ...DRAGON },
  elderwyrm: { model: 'dragon', k: 215, speed: 0.9, ember: 1.6, dy: -10, top: 122, shadow: 100, ...DRAGON },
  // the Ranger's firebird and the Carrion Witch's ravens
  phoenix: { model: 'phoenix', k: 33, speed: 1.3, ember: 1.3, dy: -30, top: 40, shadow: 60, born: 0.9, bornClip: { clip: 'flare', t0: 0.3, t1: 1.14 }, glowCol: [1, 0.5, 0.12], halo: [1, 0.48, 0.11, 0.3], ...BIRD },
  raven: { model: 'raven', k: 24, speed: 2.1, ember: 2.5, light: 0.62, sat: 0.7, dy: -22, top: 26, shadow: 34, born: 0.3, ...BIRD },
  // the Carrion Witch's brood, one model in six hides
  grub_white: grub('white'), grub_orange: grub('orange'), grub_pink: grub('pink'), grub_yellow: grub('yellow'), grub_green: grub('green'), grub_brown: grub('brown'),
  // her Hex Poppet: the hanged burlap doll (the Effigy that curses what comes near)
  poppet: { model: 'voodoodoll', k: 56, quarter: 0.9, idle: ['idle', 1], move: ['dance', 1], hide: DOLL_HIDE, dy: -14, top: 86, bob: 3, hover: true, ember: 1.4,
    atk: [1, 2, 3, 4, 5, 6, 7, 8].map((i) => ({ clip: 'jab' + i, t0: 0, t1: 0.6, dur: 0.6, in: 0.04, out: 0.18 })), hit: { clip: 'squeeze', t0: 0.3, t1: 0.8, dur: 0.4, w: 0.8 }, born: 0.35 },
  // the skull lantern, hung from its chain (the origin is the ring it hangs by)
  lantern: { model: 'skulllantern', k: 40, quarter: 1.0, idle: ['idle', 1], move: ['idle', 1], dy: -84, top: 12, bob: 3, hover: true, ember: 1.5, glowCol: [0.4, 1, 0.55],
    atk: [{ clip: 'burst', t0: 0.1, t1: 1.2, dur: 0.7, in: 0.06, out: 0.2 }], hit: { clip: 'catch', t0: 0, t1: 0.5, dur: 0.35, w: 0.8 }, born: 0.35, emberAtk: 1.5 },
  // the Treasure Imp (no creature of this game wears it yet: drawBeast / the review sheet)
  imp: { model: 'treasureimp', k: 96, quarter: 0.45, idle: ['idle', 1], move: ['run', 1.1], atk: [{ clip: 'taunt', t0: 0.4, t1: 1.6, dur: 0.7, in: 0.08, out: 0.2 }], hit: { clip: 'hit', t0: 0, t1: 0.6, dur: 0.4, w: 0.9 }, die: { clip: 'death', t0: 0, t1: 2.2, fall: 0 }, top: 118, light: 1.15 },
};
/** Summon keys (skill data `sum`, data/velscour/summons.js) that wear a look. A value may be a function of the actor. */
const SUMMON_LOOK = {
  whelp: 'whelp', wyvern: 'wyvern', frostwyrm: 'frostwyrm', elderwyrm: 'elderwyrm', phoenix: 'phoenix', raven: 'raven',
  grub: (a) => 'grub_' + broodKind(a), grub_white: 'grub_white', grub_orange: 'grub_orange', grub_pink: 'grub_pink', grub_yellow: 'grub_yellow', grub_green: 'grub_green', grub_brown: 'grub_brown',
  effigy: 'poppet', lantern: 'lantern',
};
/** Which hide the next grub of a brood hatches in: the first kind its owner has none of, else white. */
function broodKind(a) {
  if (a._grub) return a._grub;
  const have = new Set(); if (a.owner) for (const s of a.owner.summons) if (s !== a && !s.dead && s._grub) have.add(s._grub);
  return (a._grub = HATCH.find((k) => !have.has(k)) || 'white');
}
export function lookOfSummon(a) {
  if (a._look !== undefined) return a._look;
  const key = a.beastKey || (a.sk && a.sk.m && a.sk.m.sum); let v = key && SUMMON_LOOK[key];
  if (typeof v === 'function') v = v(a);
  return (a._look = (v && LOOKS[v]) || null);
}

// ------------------------------------------------------------------ the clip state machine
const LAY = [{}, {}, {}, {}], OPT = { layers: null, at: null, points: null }, FLASH = [1, 1, 1, 0];
const OUT_GREEN = [0.25, 1, 0.35], OUT_BLUE = [0.3, 0.6, 1], OUT_RED = [1, 0.18, 0.15], OUT_GREY = [0.62, 0.6, 0.58], OUT_GOLD = [1, 0.78, 0.25];
const INK = [0.05, 0.04, 0.07], OUTL = { ink: [0, 0, 0], rim: null, rimA: 0 };
/**
 * An actor's outline (the game's Outlines setting), for painted sprites and 3D cells alike: `ink`, a dark line like the
 * art's own with a little of the side's colour in it (red foes, green yours, blue others, gold elites, grey the harmless),
 * and for the few that matter `rim` + `rimA`: the bright colour as a faint second line (you, your target, elites and
 * bosses, a duel foe, a monster winding up a blow). The returned record is reused: read it at once.
 */
export function outlineOf(a) {
  const P = G.player, O = OUTL; let c, rim = 0, mix = 0.3;
  if (a.kind === 'mob') {
    if (a.boss || a.elite) { c = OUT_GOLD; rim = 0.5; mix = 0.45; }
    else { c = P && a.lvl < P.lvl - 6 ? OUT_GREY : OUT_RED; if (P && P.target === a) rim = 0.5; if (a.windup > 0) rim = 0.8; }
  } else { const own = a.owner || a; c = a.team === 2 ? OUT_RED : own.isPlayer ? OUT_GREEN : OUT_BLUE; if (a.kind === 'hero') rim = a.team === 2 ? 0.5 : a.isPlayer ? 0.3 : 0; }
  for (let i = 0; i < 3; i++) O.ink[i] = INK[i] + (c[i] - INK[i]) * mix;
  O.rim = rim > 0 ? c : null; O.rimA = rim;
  return O;
}
/**
 * Advance a beast's state S by what its body is doing, and draw it. I: { x, y, face, moving, speedK, atk (a rising
 * counter or level: an attack starts when it jumps), hp, maxHp, dead, deadT, born (seconds alive), alpha, lit, flash,
 * flashCol, scale, ring, frozen }. Returns false when the 3D cell could not be drawn (the caller draws its sprite).
 */
function drawLook(rd, L, S, I) {
  const now = G.time, dt = clamp(now - (S.last ?? now), 0, 0.1); S.last = now;
  if (S.t == null) { S.t = Math.random() * 5; S.face = I.face < 0 ? -1 : 1; S.mv = 0; S.roll = 0; S.atk = 0; S.av = null; S.pa = I.atk || 0; S.hit = 0; S.hp = I.hp; S.n = 0; S.at = {}; }
  if (!I.frozen) S.t += dt * (L.speed || 1);
  // turning: through the viewer, quick, and a flier banks into it
  const want = I.face < 0 ? -1 : 1, df = want - S.face;
  S.face += clamp(df, -dt * 7, dt * 7);
  S.mv += ((I.moving ? 1 : 0) - S.mv) * Math.min(1, dt * 6);
  if (L.fly) S.roll += (clamp(df * 0.5, -0.5, 0.5) * (I.moving ? 1 : 0.4) - S.roll) * Math.min(1, dt * 5);
  // an attack starts on the lunge's rising edge; a hit when life drops
  const av = I.atk || 0;
  if (av > S.pa + 0.3 && L.atk && !I.dead) { S.av = L.atk[S.n++ % L.atk.length]; S.atk = S.av.dur; }
  S.pa = av; if (S.atk > 0) S.atk -= dt;
  if (L.hit && I.hp < S.hp - I.maxHp * 0.01 && !I.dead) S.hit = L.hit.dur;
  S.hp = I.hp; if (S.hit > 0) S.hit -= dt;
  const [ic, ir] = L.idle, [mc, mr] = L.move || L.idle, ph = S.t;
  // base: idle <-> move. A bird's two clips are one wing beat each, so they share a phase.
  let n = 0, pitch = (L.movePitch || 0) * S.mv, ember = L.ember ?? 1, roll = S.roll, fall = 0, alpha = I.alpha ?? 1, grow = 1;
  const B = models.get(L.model), dur = (c) => (B && B.clips[c]) || 1;
  const lay = (clip, t, w, loop) => { const l = LAY[n++]; l.clip = clip; l.t = t; l.w = w; l.loop = loop; };
  if (L.beat) { const u = ph % 1; lay(ic, u * dur(ic), 1, true); if (S.mv > 0.02) lay(mc, u * dur(mc), ease(S.mv), true); }
  else { lay(ic, ph * ir, 1, true); if (S.mv > 0.02 && mc !== ic) lay(mc, ph * mr, ease(S.mv), true); }
  const born = L.born ? Math.min(1, (I.born ?? 9) / L.born) : 1;
  if (I.dead && L.die) {                       // the death clip takes over; a flier drops out of the air, burning down
    const D = L.die, u = Math.min(1, (I.deadT || 0) / 1.3);
    lay(D.clip, D.t0 + (D.t1 - D.t0) * u, Math.min(1, (I.deadT || 0) / 0.12), false);
    fall = u * u * (D.fall || 0); roll += u * (D.roll || 0) * S.face; alpha *= u > 0.7 ? 1 - (u - 0.7) / 0.3 : 1; ember *= 1 + 2 * u;
  } else if (born < 1 && L.bornClip) { const C = L.bornClip; lay(C.clip, C.t0 + (C.t1 - C.t0) * born, 1 - ease(clamp((born - 0.82) / 0.18, 0, 1)), false); pitch = 0; }
  else if (S.hit > 0 && L.hit) { const H = L.hit, u = 1 - S.hit / H.dur; lay(H.clip, H.t0 + (H.t1 - H.t0) * u, Math.min(1, u * H.dur / 0.06, S.hit / 0.2) * (H.w ?? 1), false); }
  else if (S.atk > 0 && S.av) { const A = S.av, u = 1 - S.atk / A.dur, w = Math.min(1, u * A.dur / A.in, S.atk / A.out); lay(A.clip, A.t0 + (A.t1 - A.t0) * u, w, false); pitch += (A.pitch || 0) * w; ember += (L.emberAtk || 0) * w; }
  if (born < 1) { grow = 0.3 + 0.7 * ease(born); alpha *= Math.min(1, born * 2.5); }
  if (I.dead && !L.die) { const u = Math.min(1, (I.deadT || 0) / 0.8); alpha *= 1 - u; grow *= 1 - 0.3 * u; }
  const k = L.k * (I.scale || 1) * grow, bob = L.bob && !I.dead ? Math.sin(S.t * 2.3 / (L.speed || 1)) * L.bob : 0;
  const x = I.x, y = I.y + (L.dy || 0) * (L.fly || L.hover ? 0.3 + 0.7 * grow : grow) + bob + fall;
  if (L.halo && alpha > 0.05) { const g = L.halo, r = k * 2.6; rd.quad(SHAPES.glow, x - r, y - r, r * 2, r * 2, [g[0], g[1], g[2], g[3] * alpha], null, 1); }
  OPT.layers = LAY; OPT.nLayers = n; OPT.k = k; OPT.face = S.face; OPT.quarter = L.quarter; OPT.tilt = L.tilt; OPT.pitch = pitch; OPT.roll = roll;
  OPT.skin = L.skin; OPT.eskin = L.eskin; OPT.bones = L.bones; OPT.hide = L.hide; OPT.ember = ember; OPT.light = L.light; OPT.tint = I.frozen ? FROZEN : L.tint; OPT.hue = L.hue; OPT.sat = L.sat; OPT.val = L.val;
  OPT.glow = null; OPT.lit = I.lit; OPT.alpha = alpha; OPT.ring = I.ring; OPT.rim = I.rim; OPT.rimA = I.rimA; OPT.points = L.points; OPT.at = S.at; OPT.flash = null;
  if (I.flash > 0) { const c = I.flashCol; FLASH[0] = c ? c[0] : 1; FLASH[1] = c ? c[1] : 1; FLASH[2] = c ? c[2] : 1; FLASH[3] = Math.min(c ? 0.5 : 0.8, I.flash * (c ? 1.1 : 1.9)); OPT.flash = FLASH; }
  const ok = drawBeast(rd, L.model, x, y, OPT);
  S.ok = ok; S.x = x; S.y = y; S.k = k;
  return ok;
}
const FROZEN = [0.6, 0.85, 1.3];

/** A summon (or any actor with `beastKey`) drawn in 3D. False: draw the painted sprite. */
export function drawBeastActor(rd, a, light) {
  const L = lookOfSummon(a);
  if (!L) return false;
  const S = a._b3 || (a._b3 = {}), b = a.body, P = G.player;
  const I = IN; I.x = b.x; I.y = b.y + (b.sy || 0); I.face = b.face; I.moving = Math.abs(b.vx) > 20 || (b.fly && Math.abs(b.vy) > 30); I.atk = a.lunge; I.hp = a.hp; I.maxHp = a.maxHp; I.dead = a.dead; I.deadT = a.deadT;
  I.born = S.age = (S.age || 0) + Math.min(0.1, G.time - (S.last ?? G.time)); I.alpha = a.alpha; I.lit = light; I.flash = a.flash; I.flashCol = a.flashCol; I.scale = a.scale || 1; I.frozen = a.status.freeze > 0;
  I.ring = null; I.rim = null; if (G.settings.outlines && !a.dead) { const O = outlineOf(a); I.ring = RINK; RINK[0] = O.ink[0]; RINK[1] = O.ink[1]; RINK[2] = O.ink[2]; I.rim = O.rim; I.rimA = O.rimA; }
  if (L.fly) {                                 // fliers of one owner hold a loose formation instead of piling onto one spot
    let i = 0; if (a.owner) for (const s of a.owner.summons) if (s !== a && !s.dead && s.uid < a.uid && s._look && s._look.fly) i++;
    const f = FORM[i % FORM.length], kk = 0.75 + L.k / 280, dt = Math.min(0.1, G.time - (S.last ?? G.time)), q = Math.min(1, dt * 3);
    S.fx = (S.fx ?? f[0] * kk) + (f[0] * kk - (S.fx ?? f[0] * kk)) * q; S.fy = (S.fy ?? f[1] * kk) + (f[1] * kk - (S.fy ?? f[1] * kk)) * q;
    I.x += S.fx; I.y += S.fy - (L.k > 120 ? (L.k - 120) * 0.35 : 0);
  }
  if (b.fly && L.shadow && !a.dead && S.ok) groundShadow(rd, I.x, Math.min(I.y, b.y), L.shadow * (a.scale || 1), a.alpha);      // (under where it is drawn: the formation lifts it clear of the ground its body may skim)
  if (!drawLook(rd, L, S, I)) return false;
  a._top = S.y - (L.top || 60) * (S.k / L.k) - 6;
  return true;
}
const RINK = [0, 0, 0], IN = {}, FORM = [[0, 0], [-72, -46], [78, -70], [-128, -6], [136, -30], [8, -112], [-176, -66], [184, -92]];
function groundShadow(rd, x, y, w, alpha) {
  const geo = G.map && G.map.geo; if (!geo) return;
  let gy = null; for (const p of geo.plats) if (x >= p.x1 && x <= p.x2 && p.y >= y - 4 && (gy == null || p.y < gy)) gy = p.y;
  if (gy == null) return;
  // the same hard two-tone ellipse the walkers stand on (gfx/light.js pixelShapes), smaller and fainter the higher it flies
  const d = Math.min(1, (gy - y) / 320), ww = w * 1.25 * (1 - d * 0.4), hh = Math.max(8, ww * 0.22);
  rd.quad(pixelShapes().shadow, x - ww / 2, gy + 1 - hh / 2, ww, hh, [1, 1, 1, alpha * (1 - d * 0.5)]);
}
/** Where a bone named in the look's `points` was last drawn: [x, y] in the world, or null (not drawn in 3D yet). */
export function beastPoint(a, name) {
  const S = a && a._b3, p = S && S.ok && S.at && S.at[name];
  return p ? [S.x + p[0], S.y + p[1]] : null;
}

// ------------------------------------------------------------------ familiars (game/pet.js)
// The dragon familiars come in forty hides; the whelp's ember hide is turned to each one's colour (hue, saturation, value).
const DRAGON_HUES = { red: [0, 1.05, 1], crimson: [-0.12, 1.15, 0.9], rose: [-0.5, 0.9, 1.05], rust: [0.08, 0.85, 0.85], copper: [0.18, 0.9, 0.95], bronze: [0.3, 0.75, 0.9], amber: [0.42, 1.05, 1.05],
  brass: [0.55, 0.8, 1], gold: [0.62, 1.05, 1.1], frost: [3.5, 0.7, 1.15], ice: [3.3, 0.55, 1.25], sun: [0.7, 1.15, 1.15], leaf: [1.7, 0.85, 0.9], forest: [1.9, 0.8, 0.7], moss: [1.5, 0.6, 0.75], pine: [2.1, 0.75, 0.65], bog: [1.4, 0.5, 0.6], emerald: [2.2, 1, 0.9],
  jade: [2.4, 0.75, 0.95], teal: [2.9, 0.9, 0.85], azure: [3.5, 0.95, 1], sapphire: [3.8, 1.05, 0.9], cobalt: [3.9, 0.9, 0.75], violet: [4.6, 0.9, 0.9], amethyst: [4.8, 0.8, 1], plum: [5.1, 0.75, 0.7], lilac: [4.9, 0.55, 1.15],
  smoke: [0, 0.12, 0.8], steel: [3.6, 0.18, 1], iron: [3.6, 0.1, 0.7], pearl: [0.5, 0.15, 1.35], night: [4.1, 0.45, 0.45], shadow: [4.6, 0.3, 0.4], obsidian: [0, 0.15, 0.35], black: [0, 0.1, 0.3] };
const petLooks = new Map();
/** The look a familiar wears (bestiary def), or null: it stays a painted sprite. */
export function petLook(def) {
  if (!def) return null;
  if (petLooks.has(def.id)) return petLooks.get(def.id);
  const name = def.name.toLowerCase(), first = name.split(' ')[0]; let L = null;
  if (/dragon|drake|whelp/.test(name) && def.grp === 'familiars') {
    if (first === 'bone') L = { ...LOOKS.frostwyrm, k: 62, dy: -4, top: 40, shadow: 34, speed: 1.6, sat: 0.2, val: 1.05 };      // the skeletal wyrm, bleached
    else { const h = DRAGON_HUES[first]; if (h) L = { ...LOOKS.whelp, k: 64, dy: -4, top: 44, shadow: 34, back: 22, hue: h[0], sat: h[1] * (h[0] ? 0.82 : 1), val: h[2] }; }      // (a turned hue comes out louder than the ember hide: calmed)
  } else if (def.id === 'cr0') L = { ...LOOKS.raven, k: 20, dy: -16, top: 22, shadow: 26, back: 14 };
  else if (def.id === 'cr1') L = { ...LOOKS.raven, k: 20, dy: -16, top: 22, shadow: 26, back: 14, tint: [0.75, 0.95, 1.5], sat: 1, ember: 5, light: 1.6 };
  else if (def.id === 'cr3') L = { ...LOOKS.phoenix, k: 16, dy: -18, top: 22, shadow: 26, back: 16 };
  petLooks.set(def.id, L);
  return L;
}
/** Draw a hero's familiar in 3D. p: the pet record of game/pet.js (x, y, face, hop, fly, look3d). False: the sprite. */
export function drawBeastPet(rd, h, light) {
  const p = h.pet, L = p.look3d; if (!L) return false;
  const S = p._b3 || (p._b3 = {}), I = IN;
  I.x = p.x - (h.face < 0 ? -1 : 1) * (L.back || 0); I.y = p.y - (p.hop || 0); I.face = p.face;      // (a model is wider than the sprite it replaces: a step further behind its owner) I.moving = Math.abs(p.x - (S.px ?? p.x)) > 0.2; S.px = p.x; I.atk = 0; I.hp = 1; I.maxHp = 1; I.dead = false; I.deadT = 0; I.born = 9; I.alpha = h.alpha; I.lit = light;
  I.flash = 0; I.flashCol = null; I.scale = 1; I.frozen = false; I.ring = null; I.rim = null;
  if (L.shadow && S.ok) rd.quad(SHAPES.shadow, p.x - L.shadow / 2, p.y - 3, L.shadow, L.shadow * 0.26, [1, 1, 1, 0.45 * h.alpha]);
  return drawLook(rd, L, S, I);
}

// ------------------------------------------------------------------ Velscour's signature models, by name
// (the same calls Velscour's sigs make, for game/sigs.js and the spells: each returns false until it can draw in 3D)
const WING = { layers: [{}, {}], k: 60 }, DOLL = { layers: [{}, {}, {}] }, BIRD_O = { layers: [{}, {}, {}] }, HIDE = [];
/**
 * The Dragon Knight's wings with their root at (x, y) (her back, ~58 above her feet). o: { face, open 0..1 (folded ->
 * spread), flap 0..1 with flapClip 'flap' | 'dash' and flapT, t, k (default 56 + 26 * open), ember, tint, lit, alpha, ring }.
 */
export function drawDkWings(rd, x, y, o) {
  const open = clamp(o.open ?? 0, 0, 1), t = o.t || 0, L = WING.layers; let n = 2;
  if (open < 0.5) { L[0].clip = 'rest'; L[1].clip = 'idle'; L[1].w = ease(open * 2); } else { L[0].clip = 'idle'; L[1].clip = 'spread'; L[1].w = ease(open * 2 - 1); }
  L[0].t = L[1].t = t; L[0].w = 1; L[0].loop = L[1].loop = true;
  if (o.flap > 0.02) { if (L[1].w > 0.5) L[0].clip = L[1].clip; L[1].clip = o.flapClip || 'flap'; L[1].t = o.flapT ?? t * 1.3; L[1].w = Math.min(1, o.flap); }
  if (L[1].w <= 0.001) n = 1;
  WING.nLayers = n; WING.k = o.k ?? 56 + 26 * open; WING.face = o.face < 0 ? -1 : 1; WING.quarter = o.quarter ?? 1.0; WING.tilt = o.tilt ?? 0.12; WING.lit = o.lit; WING.alpha = o.alpha; WING.ember = o.ember ?? 0.15 + 0.5 * open;
  WING.light = o.light ?? 1.1; WING.tint = o.tint; WING.ring = o.ring; WING.rim = o.rim; WING.rimA = o.rimA; WING.add = o.add; WING.flash = o.flash;
  return drawBeast(rd, 'dkwings', x, y, WING);
}
/**
 * The Carrion Witch's Hex Poppet with its feet at (x, y). o: { k (world units tall, default 56), face or yaw, pins: live
 * needles shown (0..8), rot: rotten ones after them, clip ('idle' | 'dance' | 'squeeze'), t, loop, clip2 + t2 + mix (a blend
 * toward a second, looping clip), jab: { slot 0..7, t } plays
 * that needle's stab over the clip, at: {} receives 'pin_1'..'pin_8' and 'head' offsets, alpha, lit, tint, ember, ring }.
 */
export function drawDoll(rd, x, y, o = NOPTS) {
  const pins = Math.min(8, o.pins | 0), rot = Math.min(8 - pins, o.rot | 0), L = DOLL.layers; HIDE.length = 0; let n = 1;
  for (let i = 0; i < 8; i++) { if (i >= pins) HIDE.push('needle_' + (i + 1)); if (i < pins || i >= pins + rot) HIDE.push('rotten_' + (i + 1)); }
  L[0].clip = o.clip || 'idle'; L[0].t = o.t || 0; L[0].w = 1; L[0].loop = o.loop;
  if (o.clip2 && o.mix > 0) { L[n].clip = o.clip2; L[n].t = o.t2 || 0; L[n].w = Math.min(1, o.mix); L[n].loop = o.loop2 ?? true; n++; }      // a blend back toward another clip (the squeeze letting go)
  const j = o.jab; if (j && j.t < 0.6) { L[n].clip = 'jab' + (j.slot + 1); L[n].t = j.t; L[n].w = Math.min(1, (0.6 - j.t) / 0.18); L[n].loop = false; n++; }
  DOLL.nLayers = n;
  DOLL.k = o.k || 56; DOLL.face = o.face; DOLL.yaw = o.yaw; DOLL.quarter = o.quarter ?? 0.9; DOLL.hide = HIDE; DOLL.points = o.at ? DOLL_PTS : null; DOLL.at = o.at; DOLL.alpha = o.alpha; DOLL.lit = o.lit; DOLL.tint = o.tint;
  DOLL.ember = o.ember; DOLL.add = o.add; DOLL.ring = o.ring; DOLL.roll = o.roll; DOLL.pitch = o.pitch; DOLL.flash = o.flash; DOLL.light = o.light;
  return drawBeast(rd, 'voodoodoll', x, y, DOLL);
}
/**
 * The red dragon as a thing of fire (Velscour's drawSpectre): its body faintly, so it reads on bright ground, then itself
 * again as light. For the Dragon Knight's Dragonheart, her roar and her dragon form. o: drawBeast's (k, face / yaw, clip,
 * t, loop, clip2, t2, mix, pitch, roll, points + at, floor) plus heat 0..1 (how hot it burns), body (the solid pass's share
 * of alpha, default 0.5), tint, alpha. False until it can draw.
 */
export function drawSpectre(rd, x, y, o) {
  const h = o.heat ?? 1, a = o.alpha ?? 1, S = SPECTRE;
  for (const key in S) if (key !== 'layers') S[key] = undefined;
  Object.assign(S, o); S.loop = o.loop ?? true; S.tint = o.tint || SP_TINT; S.ember = 1.6 + 2.4 * h; S.light = 0.95 + 0.35 * h; S.outline = false;
  if (!o.tint) { SP_TINT[0] = 1.15; SP_TINT[1] = 0.5 + 0.2 * h; SP_TINT[2] = 0.22 + 0.1 * h; }
  S.alpha = a * (o.body ?? 0.5); S.add = 0;
  if (!drawBeast(rd, 'dragon', x, y, S)) return false;
  S.alpha = a; S.add = 1; S.points = null;
  return drawBeast(rd, 'dragon', x, y, S);
}
const SPECTRE = {}, SP_TINT = [1.15, 0.6, 0.27];
/** Wyrm Coil: one small ember wyrm (the whelp's build and hide) banking round her. o: { k, face -1..1, roll, t, alpha }. */
export function drawCoilWyrm(rd, x, y, o) {
  const C = COIL; C.k = o.k || 60; C.face = o.face; C.roll = o.roll; C.t = o.t || 0; C.alpha = o.alpha; C.lit = o.lit;
  return drawBeast(rd, 'dragon', x, y, C);
}
const COIL = { skin: 'whelp', bones: WHELP, clip: 'fly', loop: true, pitch: 0.05, ember: 2.4, quarter: 0.5 };
const DOLL_PTS = ['pin_1', 'pin_2', 'pin_3', 'pin_4', 'pin_5', 'pin_6', 'pin_7', 'pin_8', 'head'];
/**
 * The Ranger's phoenix at (x, y) (its hover point). o: { k (default 33), face or yaw, pitch, roll, beat: wing-beat phase
 * 0..1 (or t seconds), mv 0..1 hover -> flight, clip2 + t2 + mix: 'strike' | 'stoop' | 'screech' | 'flare' | 'glide' over
 * it, heat 0..1 (how hard it burns), at: {} with points: [...] (tip_L, tip_R, tailtip0..6, head), alpha, lit, ring }.
 */
export function drawFirebird(rd, x, y, o = NOPTS) {
  const L = BIRD_O.layers, B = models.get('phoenix'), d = (c) => (B && B.clips[c]) || 1, u = (((o.beat ?? (o.t || 0) * 1.3) % 1) + 1) % 1, heat = o.heat ?? 0.3; let n = 1;
  L[0].clip = 'hover'; L[0].t = u * d('hover'); L[0].w = 1; L[0].loop = true;
  if (o.mv > 0.02) { L[n].clip = 'fly'; L[n].t = u * d('fly'); L[n].w = ease(Math.min(1, o.mv)); L[n].loop = true; n++; }
  if (o.clip2 && o.mix > 0) { L[n].clip = o.clip2; L[n].t = o.t2 || 0; L[n].w = Math.min(1, o.mix); L[n].loop = false; n++; }
  BIRD_O.nLayers = n; BIRD_O.k = o.k || 33; BIRD_O.face = o.face; BIRD_O.yaw = o.yaw; BIRD_O.pitch = o.pitch; BIRD_O.roll = o.roll; BIRD_O.ember = o.ember ?? 1 + 0.8 * heat; BIRD_O.bloom = 0.12 + 0.3 * heat;
  BIRD_O.points = o.points; BIRD_O.at = o.at; BIRD_O.alpha = o.alpha; BIRD_O.lit = o.lit; BIRD_O.ring = o.ring; BIRD_O.flash = o.flash; BIRD_O.ang = o.ang;
  return drawBeast(rd, 'phoenix', x, y, BIRD_O);
}

// ------------------------------------------------------------------ the Dragon Knight's wings, worn
const WSTATE = { open: 0 }, FORM_O = { clip: 'fly_hover', heat: 0.4, body: 0.35, quarter: 0.55 };
/** Called before a hero's body is drawn: her wings, folded on the ground, spread and beating in the air or in dragon form. */
export function drawHeroBack(rd, a, light, lift = 0) {
  if (a.cls !== 'dragon_knight' || a.dead || G.settings.wings3d === false) return (a._w3ok = false);
  const S = a._w3 || (a._w3 = { open: 0, t: Math.random() * 3, last: G.time, flap: 0 }), b = a.body, now = G.time, dt = clamp(now - S.last, 0, 0.1); S.last = now;
  const air = !b.plat && !b.rope, form = a.buffs.some((q) => q.aura);      // (a transform buff: True Dragon Form)
  const heat = a.sig && a.sig.n > 0 ? Math.min(1, a.sig.n / 100) : 0;                  // her Dragonheart (game/sigs.js): the wings open as it fills
  const want = Math.max(form ? 1 : air ? 0.9 : (a.ghostUntil || 0) > now ? 0.8 : a.castT > 0.2 ? 0.45 : 0.08, 0.1 + 0.8 * heat);
  S.open += (want - S.open) * Math.min(1, dt * (want > S.open ? 7 : 3)); S.t += dt * (0.8 + 0.6 * S.open);
  S.flap += ((air || form ? 1 : 0) - S.flap) * Math.min(1, dt * 6);
  const W = WSTATE, f = b.face < 0 ? -1 : 1;
  W.face = f; W.open = S.open; W.t = S.t; W.flap = S.flap * 0.9; W.flapClip = air && !form ? 'dash' : 'flap'; W.flapT = S.t * 1.3; W.k = (56 + 26 * S.open) * (a.scale || 1); W.lit = light; W.alpha = a.alpha;
  W.ember = 0.15 + (form ? 1.6 : 0.5 * S.open) + 1.4 * heat * heat;
  W.ring = null; W.rim = null; if (G.settings.outlines) { const O = outlineOf(a); W.ring = RINK; RINK[0] = O.ink[0]; RINK[1] = O.ink[1]; RINK[2] = O.ink[2]; W.rim = O.rim; W.rimA = O.rimA; }
  if (form) {      // True Dragon Form: the dragon she has become hovers over her, a ghost of fire (Velscour's dragonknight.js)
    const F = FORM_O; F.k = 200 * (a.scale || 1); F.face = f; F.t = S.t * 1.2; F.alpha = (0.42 + 0.08 * Math.sin(S.t * 5)) * (a.alpha ?? 1); F.lit = light;
    drawSpectre(rd, b.x - f * 26, b.y - 14 - lift, F);
  }
  return (a._w3ok = drawDkWings(rd, b.x - f * 5, b.y - 58 * (a.scale || 1) - lift, W));      // (her signature's flat wings stand down while these draw)
}
