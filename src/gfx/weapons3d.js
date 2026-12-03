// Held weapons as live 3D models: Velscour's three.js designs (its weapons3d bake, the same builds as the held sprites)
// for the sets that have them, baked by tools/weapons3d/bake.mjs into assets/models/held/<set>/NN.glb and drawn through
// the beast path (gfx/beasts3d.js, gpu/mesh3d.js): toon light, posterise, the 1px ink line, like the dragons.
// An item is dressed as its sprite is (gfx/herolook.js heldSprite): metal, trim and grip take its palette finish
// (luminance through the palette's ramps), the glow parts its element; each look is a model of its own ('held:...').
//
//   weapon3d(item, cls, slot)  -> { set, n, id } the design an item shows in 3D, or null (no model for its set)
//   drawWeapon3D(rd, item, cls, x, y, o) -> false until loaded / unsupported (keep the flat sprite), else true. o: {
//       ang: the direction the point aims on screen (radians, atan2(dy, dx); default -PI/2, point up),
//       len: world units from grip to tip (default: the design's own length), unit: world units per model unit (instead of
//       len: the design's own proportions at the bake's scale), at: 'grip' | 'mid' | 'tip' (what sits
//       at x, y; default 'grip'), spin: radians about the blade (0 = the flat faces the viewer), tilt: a lean of the
//       flat toward the viewer, plus drawBeast's look options (alpha, add, glow, lit, ring, flash, light, outline ...) }
//   preloadWeapon3D(item, cls, slot)   start the load ahead of the first draw.
//   weapon3DReady(item, cls, slot)     true once it can be drawn (the Ninja's live katana, gfx/ninjagear.js).
//   weapon3DLen(item, cls, slot)       the design's grip-to-tip length in model units (0 until loaded).
import { G } from '../state.js';
import { asset } from '../core/paths.js';
import { HELD_PER, HELD_START, heldSetOf } from '../data/held.js';
import { PALETTES } from '../data/gear.js';
import { luts, ELEMENT_COL } from './herolook.js';
import { loadGLB } from './glb.js';
import { drawBeast, defineModel, beastReady } from './beasts3d.js';
import { TRS } from './glb.js';

/** The sets baked as models (tools/weapons3d/bake.mjs): a set name -> where its files are. */
export const SETS3D = { greatswords: 'greatswords', katanas: 'katanas', stilettos: 'stilettos', offstilettos: 'stilettos' };
const bases = new Map();      // 'set/NN' -> { model, len, tip, failed } (model null while loading)
const looks = new Set();      // dressed model ids already defined

/** The design an item shows in 3D: { set, n, id, finish, element }, or null. */
export function weapon3d(it, cls, slot = 'weapon') {
  if (!it) return null;
  const set = heldSetOf(it.base, slot, cls), dir = set && SETS3D[set];
  if (!dir) return null;
  const R = Math.min(5, Math.max(0, it.rarity | 0)), n = HELD_START[R] + (it.look ? it.look[0] % HELD_PER[R] : 0);
  return { set: dir, n, id: dir + '/' + String(n).padStart(2, '0'), finish: it.look ? it.look[1] | 0 : 0, element: it.el || null };
}

/** The design's base model (loads it; null while loading). */
function base(id) {
  let b = bases.get(id);
  if (!b) {
    bases.set(id, (b = { model: null, failed: false }));
    loadGLB(asset('models/held/' + id + '.glb')).then((m) => {
      // positions come quantised (int16, the mesh node scales them back): fold the scale into the vertices, so a cell's
      // bounds (measured from the joints plus the vertices' reach) come out in model units
      m.prims.forEach((p, i) => {
        const s = m.rest[m.pal[i] * TRS + 7]; if (!s || s === 1) return;
        for (let v = 0; v < p.count; v++) { const o = v * 12; p.vtx[o] *= s; p.vtx[o + 1] *= s; p.vtx[o + 2] *= s; }
      });
      for (const ni of m.pal) { const o = ni * TRS + 7; m.rest[o] = m.rest[o + 1] = m.rest[o + 2] = 1; }
      const at = (name) => { const i = m.byName[name]; return i == null ? null : [m.rest[i * TRS], m.rest[i * TRS + 1], m.rest[i * TRS + 2]]; };
      const tip = at('tip') || [0, 40, 0];
      b.len = Math.max(1, Math.hypot(tip[0], tip[1])); b.tipAng = Math.atan2(tip[0], tip[1]); b.model = m;
    }).catch((e) => { b.failed = true; console.warn('weapon model unavailable:', id, e.message || e); });
  }
  return b;
}

const lum = (c) => c[0] * 0.299 + c[1] * 0.587 + c[2] * 0.114;
const RAMP = { metal: 'metal', trim: 'trim', grip: 'leather' };
/** The design dressed for a finish and an element: a model sharing the base's vertices with its own materials. */
function dressedId(D, b) {
  const key = 'held:' + D.id + '|' + D.finish + '|' + (D.element || '-');
  if (looks.has(key)) return key;
  const P = D.finish && PALETTES[D.finish]?.ramps ? PALETTES[D.finish] : null, L = P ? luts(D.finish) : null, k = P ? P.k : 0;
  const ec = (ELEMENT_COL[D.element] || ELEMENT_COL[b.model.extras.element] || ELEMENT_COL.arcane).map((v) => v / 255);
  const materials = b.model.materials.map((mt) => {
    const c = mt.color;
    if (mt.name === 'glow') return { ...mt, color: [ec[0] * 0.35, ec[1] * 0.35, ec[2] * 0.35, c[3]], emissive: ec.slice() };
    const t = L && RAMP[mt.name] && (L[RAMP[mt.name]] || L.metal);
    if (!t) return mt;
    const l = lum(c), i = Math.round(Math.min(1, l) * 255) * 3, r = [t[i], t[i + 1], t[i + 2]], f = (l + 0.01) / (lum(r) + 0.01);
    return { ...mt, color: [0, 1, 2].map((j) => c[j] * (1 - k) + Math.min(1, r[j] * f) * k).concat(c[3]) };
  });
  defineModel(key, { ...b.model, materials, images: [] });
  looks.add(key);
  return key;
}

export function preloadWeapon3D(it, cls, slot) { const D = weapon3d(it, cls, slot); if (D) base(D.id); }
/** Can the item be drawn in 3D right now? (starts the load when not) */
export function weapon3DReady(it, cls, slot = 'weapon') { const D = weapon3d(it, cls, slot); if (!D) return false; const b = base(D.id); return !!b.model && beastReady(dressedId(D, b)); }
export function weapon3DLen(it, cls, slot = 'weapon') { const D = weapon3d(it, cls, slot), b = D && base(D.id); return b && b.model ? b.len : 0; }

const O = {}, NONE = {};
export function drawWeapon3D(rd, it, cls, x, y, o = NONE, slot = 'weapon') {
  if (!rd.mesh3d || !rd.mesh3d.ok || G.settings.weapons3d === false) return false;
  const D = weapon3d(it, cls, slot); if (!D) return false;
  const b = base(D.id); if (!b.model) return false;
  const id = dressedId(D, b); if (!beastReady(id)) return false;
  const ang = o.ang ?? -Math.PI / 2, len = o.unit ? b.len * o.unit : o.len || b.len, k = len / b.len, at = o.at === 'tip' ? 1 : o.at === 'mid' ? 0.5 : 0;
  for (const q in O) O[q] = undefined;
  Object.assign(O, o);
  O.k = k; O.yaw = 0; O.tilt = o.tilt || 0; O.ang = ang + Math.PI / 2 - b.tipAng; O.rot = [0, o.spin || 0, 0]; O.quarter = undefined; O.face = undefined;
  if (O.inner == null) O.inner = 3;
  return drawBeast(rd, id, x - Math.cos(ang) * len * at, y - Math.sin(ang) * len * at, O);
}
