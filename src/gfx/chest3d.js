// The storage chest that stands in every town: bm's animated treasure chest (assets/models/props/chest.glb, made lean by
// tools/props3d/chest.py: a body, and a lid on its hinge with the opening keyed as the clip `chest_lidAction`), drawn as a
// 3D cell like the beasts. The lid follows `ch.k` (0 shut .. 1 open); gold light comes out of it as it lifts.
// Without 3D (?no3d, no WebGPU cell to spare) a plain painted box stands in its place.
import { G } from '../state.js';
import { SHAPES } from './fx.js';
import { modelPath, beast, drawBeast } from './beasts3d.js';

modelPath('chest', 'props/chest');
export const CHEST_K = 84;                     // world units per model unit: 77 wide, 37 to the rim (a hero is ~100 tall)
const O = { k: CHEST_K, yaw: 0.42, tilt: 0.24, clip: 'chest_lidAction', t: 0, loop: false, lit: null, inner: 3, light: 1.25 };
const WOOD = [0.36, 0.23, 0.13, 1], DARK = [0.2, 0.12, 0.07, 1], IRON = [0.3, 0.29, 0.31, 1], GOLD = [0.95, 0.75, 0.3, 1];

export function drawChest(rd, ch, light) {
  const x = ch.x, y = ch.y, k = ch.k || 0, e = k * k * (3 - 2 * k);
  rd.quad(SHAPES.glow, x - 52, y - 9, 104, 18, [0, 0, 0, 0.42], null, 0);                      // it stands on the floor
  O.lit = light; O.t = e * (beast('chest').clips.chest_lidAction || 1) * 0.999;
  if (!drawBeast(rd, 'chest', x, y, O)) {
    const px = SHAPES.px, q = (c, x0, y0, w, h) => rd.quad(px, x0 - w / 6, y0 - h / 6, w * 4 / 3, h * 4 / 3, c, null, 0);
    q(DARK, x - 38, y - 38, 76, 38); q(WOOD, x - 36, y - 36, 72, 34); q(IRON, x - 38, y - 22, 76, 4); q(IRON, x - 30, y - 36, 5, 34); q(IRON, x + 25, y - 36, 5, 34);
    const up = e * 26; q(DARK, x - 38, y - 52 - up, 76, 16); q(WOOD, x - 36, y - 50 - up, 72, 12); q(GOLD, x - 4, y - 42 - up * 0.2, 8, 9);
  }
  if (e > 0.03) { const r = 46 + 8 * Math.sin(G.time * 3); rd.quad(SHAPES.glow, x - r, y - 44 - r * 0.7, r * 2, r * 1.4, [1, 0.8, 0.36, 0.34 * e], null, 1); }
}
