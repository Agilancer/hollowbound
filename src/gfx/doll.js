// Paper dolls (Settings > Paper dolls, G.settings.paperDoll, on by default): every painted figure is a card standing
// in the world. Turning round, the card swings about its upright axis instead of mirroring in one frame: a quick
// spring through edge-on (a little overshoot, so it settles like card), seen from slightly above, so the edge coming
// toward the eye dips and the far one rises. All of it is one 2x3 affine: outlines, afterimages, gear effects follow.
import { G } from '../state.js';

const W = 25, Z = 0.66;          // the spring: stiffness (rad/s) and damping; about 0.1 s through the turn, settled by 0.22
export const PITCH = 0.21;       // how far above the eye stands: the skew of a card seen mid-turn
export const EDGE = 0.045;       // a card is never thinner than this, edge-on

export const dollOn = () => G.settings.paperDoll !== false;

/** The card's angle for a figure facing `face`: 0 = right, PI = left. S keeps { phi, w, last } between frames. */
export function dollTurn(S, face, now) {
  const tg = face < 0 ? Math.PI : 0, dt = now - (S.last ?? -9); S.last = now;
  if (S.phi == null || dt > 0.25 || dt < 0 || !dollOn()) { S.phi = tg; S.w = 0; return tg; }      // (first seen, back on screen, or off: no flourish)
  if (S.phi === tg && !S.w) return tg;
  let n = Math.max(1, Math.ceil(dt / 0.005)); const h = dt / n;
  while (n-- > 0) { S.w += (W * W * (tg - S.phi) - 2 * Z * W * S.w) * h; S.phi += S.w * h; }
  if (Math.abs(tg - S.phi) < 0.004 && Math.abs(S.w) < 0.06) { S.phi = tg; S.w = 0; }
  return S.phi;
}
/** cos of the card's angle, kept off zero so a sliver of card always shows (sign kept through the turn). */
export const dollCos = (phi) => { const c = Math.cos(phi); return Math.abs(c) < EDGE ? (phi > Math.PI / 2 ? -EDGE : EDGE) : c; };
