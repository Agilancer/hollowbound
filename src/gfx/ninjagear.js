// The Ninja's katana as a live 3D model in his right fist (after Velscour's gfx/ninjagear.js): the equipped design
// (gfx/weapons3d.js: its finish and element) held in a ready stance, the blade up and forward; low and trailing at a run,
// streaming behind in the air, and a cut through an arc on every attack (a.lunge), down then up by turns, with a pale
// sweep behind the point. Now and then a gleam runs up the edge.
// Yours only: while it can draw, your hero's image is composed without the baked katana (gfx/sprites.js heroSprite),
// so the two never show at once; until the model is in (or with Settings > 3D weapons off) the baked one stays.
//
//   liveKatana(hero, item)          true when the hero's katana is drawn live (the composed image leaves it out)
//   drawKatana(rd, a, item, sp, M, o)   from draw.js after the body: M is the body's affine (art px -> world), sp its sprite
import { G, clamp } from '../state.js';
import { SHAPES } from './fx.js';
import { heldSetOf } from '../data/held.js';
import { drawWeapon3D, weapon3DReady, weapon3DLen } from './weapons3d.js';

const D = Math.PI / 180, ease = (u) => u * u * (3 - 2 * u);
export const NINJA_GEAR = {
  scale: 1.1,                                                // art px per katana model unit (the bake's scale: tools/weapons3d SETS.katanas)
  rest: -52 * D, run: 132 * D, air: 160 * D,                 // the blade's angle in the art, facing right (-90: straight up)
  cut: [[-128 * D, 44 * D], [72 * D, -112 * D]],             // a cut's sweep: down, then the rising one
};
const N = NINJA_GEAR, HALF = 0.5;

const katanaOf = (it) => !!it && heldSetOf(it.base, 'weapon', 'ninja') === 'katanas';
/** Is this hero's katana drawn live? (the player's Ninja, with a katana whose model has loaded) */
export function liveKatana(hero, it) {
  return !!hero && hero.isPlayer && hero.cls === 'ninja' && katanaOf(it) && G.settings.weapons3d !== false && !!G.rd && !!G.rd.mesh3d && G.rd.mesh3d.ok && weapon3DReady(it, 'ninja');
}

/** A cut's angle u of the way through an attack (0..1): the sweep in the first half, back to rest in the second. */
const arc = (c, u) => (u < HALF ? c[0] + (c[1] - c[0]) * ease(u / HALF) : c[1] + (N.rest - c[1]) * ease((u - HALF) / (1 - HALF)));
/** The blade this frame (in the art, facing right): { a, spin, tilt, tail: the sweep's far end or null, sa: its alpha }. */
function stance(a, S, dt) {
  const L = a.lunge || 0, b = a.body;
  if (L > S.lunge + 0.3) S.n++;      // a new attack: the other cut
  S.lunge = L;
  let to = !b.plat && !b.rope ? N.air : Math.abs(b.vx) > 20 && b.plat ? N.run : N.rest + Math.sin(G.time * 1.9) * 0.035, rate = 13, spin = 0, tilt = 0, tail = null, sa = 0;
  if (L > 0) {
    const u = 1 - Math.min(1, L), c = N.cut[S.n & 1], back = u < HALF ? 1 : 1 - ease((u - HALF) / (1 - HALF));
    to = arc(c, u); rate = 60;
    spin = (S.n & 1 ? Math.PI : 0) * back;      // the rising cut leads with the edge too
    tilt = Math.sin(Math.PI * Math.min(1, u / HALF)) * 0.4;
    if (u < 0.8) { tail = arc(c, Math.max(0, u - 0.3)); sa = Math.sin(Math.PI * u / 0.8); }
  }
  S.a += (to - S.a) * (dt > 0 ? 1 - Math.exp(-dt * rate) : 0);
  P.a = S.a; P.spin = spin; P.tilt = tilt; P.tail = tail; P.sa = sa;
  return P;
}
const P = {}, O = {}, SW = [1, 1, 1, 1];

/** The art-space direction (angle th, facing right) through the body's affine: [angle on screen, world units per art px]. */
function through(M, th) { const cx = Math.cos(th), sy = Math.sin(th), x = M[0] * cx + M[2] * sy, y = M[1] * cx + M[3] * sy; return [Math.atan2(y, x), Math.hypot(x, y)]; }

/** Draw the katana in his fist. o: { light, alpha, ring, rim, rimA } (the body's). */
export function drawKatana(rd, a, it, sp, M, o) {
  const S = a._kat || (a._kat = { a: N.rest, lunge: 0, n: -1, last: G.time }), dt = clamp(G.time - S.last, 0, 0.1); S.last = G.time;
  const hand = sp.hand || [48, 133], hx = hand[0] - sp.ax, hy = hand[1] - sp.ay, gx = M[0] * hx + M[2] * hy + M[4], gy = M[1] * hx + M[3] * hy + M[5];
  const pose = stance(a, S, dt), art = M[0] < 0 ? -1 : 1;      // (M carries the facing: the angle is the art's, mirrored with it)
  const [ang, k] = through(M, pose.a), unit = N.scale * k, len = (weapon3DLen(it, 'ninja') || 40) * unit, alpha = o.alpha ?? 1;
  if (pose.tail != null && alpha > 0.05) {      // the pale sweep behind the point through a cut
    const [t0] = through(M, pose.tail); let d = ang - t0; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    for (let i = 0; i < 10; i++) { const u = (i + 0.5) / 10, b = t0 + d * u, r = len * (0.92 - 0.25 * (1 - u)), L = r * Math.abs(d) / 10 + 2, w = len * (0.1 + 0.16 * u), c = -Math.sin(b), s = Math.cos(b); SW[3] = alpha * pose.sa * u * u * 0.55;
      rd.affine(SHAPES.ribbon, [c, s, -s, c, gx + Math.cos(b) * (r - w * 0.4), gy + Math.sin(b) * (r - w * 0.4)], -L / 2, -w / 2, L, w, SW, null, 1); }
  }
  for (const q in O) O[q] = undefined;
  O.ang = ang; O.unit = unit; O.at = 'grip'; O.spin = pose.spin + (art < 0 ? Math.PI : 0); O.tilt = pose.tilt; O.lit = o.light; O.alpha = alpha; O.ring = o.ring; O.rim = o.rim; O.rimA = o.rimA;
  if (!drawWeapon3D(rd, it, 'ninja', gx, gy, O)) return false;
  const gl = (G.time % 4.2) / 0.55;      // now and then a gleam runs up the edge
  if (gl < 1 && pose.tail == null && alpha > 0.5) { const x = gx + Math.cos(ang) * len * (0.2 + 0.8 * gl), y = gy + Math.sin(ang) * len * (0.2 + 0.8 * gl), r = 7 * Math.sin(Math.PI * gl); SW[3] = 0.85 * alpha;
    rd.quad(SHAPES.spark, x - r, y - 1, r * 2, 2, SW, null, 1); rd.affine(SHAPES.spark, [0, 1, -1, 0, x, y], -r, -1, r * 2, 2, SW, null, 1); }
  return true;
}
