// The element language: ONE canonical look per element for every slot (explosion, hit, telegraph, zone, beam,
// chain, orbiter, cyclone, projectile). It is registered last, so it is what a skill gets when no bespoke handler
// and no family (missile, melee, aura, ground ...) claims it; the families build on explode() and hitFx() too.
import { G, rnd, clamp, S, TAU, pal, PAL, spr, sprM, seg, glow, hot, ring, dome, disc, under, flare, path, mix, mul, WHITE, INK, SOOT, DUST, STEEL,
  HOSTILE, HOSTILE_DARK, HOSTILE_HOT, fx, after, Ribbon, sparks, embers, tongues, puffs, smoke, debris, shards, motes, flakes, dust,
  groundAt, onPlat, mark, boltFx, shade, fireball, frostBurst, FK, jag, seeded, light, flashLight, flash, hitStop, shake, shockwave, N, beat, easeOut, easeOut3, lerp, noise1, crowded, seen } from './kit.js';

export const KIND = (el) => (el === 'fire' ? 'fire' : el === 'cold' ? 'cold' : el === 'light' ? 'light' : el === 'poison' ? 'tox' : el === 'acid' ? 'tox' : el === 'shadow' ? 'dark' : el === 'blood' ? 'blood' : el === 'holy' ? 'holy' : el === 'phys' || !el ? 'phys' : 'arc');

// ------------------------------------------------------------------ explosions
/** A shock front: a crisp ellipse opening to the radius a beat after the flash, a dark hairline inside it. */
export function shockRing(x, y, rx, ry, col, o = {}) {
  return fx({ t: -(o.delay ?? 0.08), life: o.life ?? 0.26, layer: o.layer, paint(rd, e, u) { const q = 0.35 + 0.65 * easeOut3(u), a = (o.a ?? 0.9) * (1 - u) * (1 - u); spr(rd, S.ringT, x, y, rx * 2 * q * 0.97, ry * 2 * q * 0.97, 0, INK, 0.35 * a, 0); shade(rd, FK.ring, x, y, rx * 2.2 * q, ry * 2.2 * q, 0, col, a, 1, u, x * 0.01); } });
}
/** The brief flash that opens an explosion: 2-3 frames at ~1.3x the radius, never white over an area for longer. */
export const pop = (x, y, r, col, a = 0.6, life = 0.05) => fx({ life, paint(rd, e, u) { spr(rd, S.glow, x, y, r * 2.6, r * 2.3, 0, col, a * (1 - u), 1); } });
const BOOM = {
  // flash -> fireball of lumps (an additive heart in a soot rim that swallows it as it climbs) -> shock ring -> sparks ->
  // charred debris -> smoke that arrives late and lingers -> a scorch with cooling cinders
  fire(x, y, r, W, gy) {
    const pl = PAL.fire;
    pop(x, y, r, pl.core, 0.5);
    fx({ life: 0.4, paint(rd, e, u) { under(rd, x, y, r * 1.05, r * 0.9, 0.4 * (1 - u)); } });
    fireball(x, y, r * 1.12, { life: 0.7 + 0.12 * W.tier });      // the fireball itself: it swells, tears open along its folds and goes to soot (fxshader.js)
    puffs(x, y, 3 * W.n, { r: r * 0.3, size: r * 0.6, grow: 1.5, speed: r * 1.1, life: 0.4, ramp: pl.life, a: 0.4, g: -110 });
    puffs(x, y - r * 0.05, 3 * W.n, { r: r * 0.12, size: r * 0.5, grow: 1.25, speed: r * 0.3, life: 0.3, ramp: [pl.hot, pl.core, pl.body], a: 0.55 });
    after(0.1, () => smoke(x, y - r * 0.15, 3 * W.n, { r: r * 0.4, size: r * 0.6, grow: 1.9, life: 0.7, rise: 90, col: [0.13, 0.08, 0.06], a: 0.6, front: true }));      // the soot rim rolling over the fireball
    shockRing(x, y, r, r * 0.86, pl.core);
    sparks(x, y, 9 * W.n, { col: pl.core, cool: pl.deep, speed: r * 4.4, life: 0.5, floor: gy });
    embers(x, y, 6 * W.n, { r: r * 0.6, rise: 150 });
    after(0.16, () => smoke(x, y - r * 0.3, 4 * W.n, { r: r * 0.45, size: r * 0.75, life: 2, rise: 55, a: 0.42 }));
    if (gy != null) { debris(x, gy - 6, 3 * W.n, { col: [0.16, 0.12, 0.1], floor: gy, speed: r * 3.6, size: 9 }); mark(W.big ? 'crust' : 'scorch', x, gy, r * 1.9, { el: 'fire', dur: W.big ? 6 : 4 }); }
    flashLight(x, y, r * 2.7, pl.body, 0.9, 0.36);
  },
  // a short star flash, glassy splinters flung out glinting, a crystalline ring, ferns on the floor, vapour that lingers
  cold(x, y, r, W, gy) {
    const pl = PAL.cold;
    fx({ life: 0.12, paint(rd, e, u) { flare(rd, x, y, r * 1.3 * (0.6 + u), pl.core, 1 - u, 0.4, 0.8); flare(rd, x, y, r * (0.5 + u), pl.core, (1 - u) * 0.8, 1.2, 0.8); glow(rd, x, y, r * 0.5, pl.hot, 0.7 * (1 - u)); } });
    fx({ life: 0.36, paint(rd, e, u) { const q = 0.4 + 0.6 * easeOut3(u), n = 14; under(rd, x, y, r * q, r * 0.8 * q, 0.22 * (1 - u), PAL.cold.dark); for (let i = 0; i < n; i++) { const a = i / n * TAU + 0.3, cx = x + Math.cos(a) * r * q, cy = y + Math.sin(a) * r * 0.86 * q; spr(rd, S.splinter, cx, cy, 9 + (i % 3) * 4, 26 + (i % 4) * 8, a + Math.PI / 2, pl.core, (1 - u) * 0.9, 0.4); } spr(rd, S.shock, x, y, r * 2 * q, r * 1.72 * q, 0, pl.body, 0.6 * (1 - u), 1); } });
    shards(x, y, 10 * W.n, { col: pl.core, speed: r * 3.6, floor: gy, life: 0.75, size: 10 });
    smoke(x, y, 4 * W.n, { r: r * 0.5, size: r * 0.6, life: 1.5, rise: 26, col: pl.smoke, a: 0.2, front: true });
    motes(x, y, 6 * W.n, { r: r * 0.6, col: pl.core, rise: 20, life: 0.9, shape: 'rime', size: 12 });
    if (gy != null) mark('frost', x, gy, r * 2, { dur: 3.2 });
    frostBurst(x, y, r * 1.05, { sq: 0.92, life: 0.45, grow: 0.14, layer: 'top', a: 0.6 }); if (gy != null) frostBurst(x, gy - 1, r * 1.5, { life: 2.2, grow: 0.35 });      // a crystal bursting in the air, frost running out over the floor
    flashLight(x, y, r * 2.2, pl.body, 0.7, 0.3);
  },
  // two frames of white, a blue star, sparks on gravity arcs that bounce, a crackling edge out to the radius
  light(x, y, r, W, gy) {
    const pl = PAL.light, seed = (Math.random() * 1e5) | 0;
    pop(x, y, r * 0.7, pl.hot, 0.6, 0.04);
    fx({ life: 0.16, paint(rd, e, u) { flare(rd, x, y, r * 1.5 * (0.5 + u * 0.6), pl.body, 1 - u, 0, 0.5); glow(rd, x, y, r * 0.55, pl.deep, 0.8 * (1 - u)); } });
    fx({ life: 0.26, paint(rd, e, u) {      // the crackling edge: short arcs from the heart to the rim, re-struck on holds
      const R = seeded(seed + Math.floor(e.t / 0.034) * 31), n = 5 + W.tier, a = 1 - u;
      for (let i = 0; i < n; i++) { const an = R() * TAU, d = r * (0.55 + 0.45 * R()), p = jag(x, y, x + Math.cos(an) * d, y + Math.sin(an) * d * 0.86, 0.28, R, 14); path(rd, p, 9, 3, pl.deep, 0.5 * a, 1, S.soft); path(rd, p, 3.2, 1, pl.body, a, 1); path(rd, p, 1.3, 0.6, WHITE, a, 1); } } });
    sparks(x, y, 12 * W.n, { col: pl.core, cool: pl.deep, speed: r * 4.8, life: 0.55, floor: gy, g: 1100 });
    if (gy != null) mark('burn', x, gy, r * 1.3, { el: 'light', dur: 2.6 });
    flashLight(x, y, r * 3, pl.body, 1, 0.2);
  },
  // a cruciform flare (a level gold band, a shorter upright one, diagonal spikes), a gold ring, motes that rise
  holy(x, y, r, W, gy) {
    const pl = PAL.holy;
    fx({ life: 0.3, paint(rd, e, u) { const a = (1 - u) * (1 - u), q = 0.6 + 0.5 * easeOut(u); under(rd, x, y, r * 0.7, r * 0.5, 0.25 * a, pl.dark); spr(rd, S.streak, x, y, r * 2.5 * q, r * 0.2, 0, pl.deep, a, 1); spr(rd, S.streak, x, y, r * 2.3 * q, r * 0.07, 0, pl.core, a, 1); spr(rd, S.streak, x, y, r * 1.6 * q, r * 0.16, Math.PI / 2, pl.deep, a, 1); spr(rd, S.streak, x, y, r * 1.5 * q, r * 0.06, Math.PI / 2, pl.core, a, 1); for (const d of [0.785, -0.785]) spr(rd, S.streak, x, y, r * 1.1 * q, r * 0.05, d, pl.body, a * 0.8, 1); if (u < 0.3) glow(rd, x, y, r * 0.2, pl.hot, 1 - u * 3.3); } });
    shockRing(x, y, r, r * 0.86, pl.body, { a: 0.7 });
    motes(x, y, 9 * W.n, { r: r * 0.6, col: pl.core, rise: 110, life: 0.9, size: 11 });
    sparks(x, y, 5 * W.n, { col: pl.core, cool: pl.deep, speed: r * 3, life: 0.4, g: 300 });
    if (gy != null && W.big) mark('glyph', x, gy, r * 1.6, { el: 'holy', dur: 2.4 });
    flashLight(x, y, r * 2.5, pl.body, 0.8, 0.32);
  },
  // magenta and cyan: a ring with a chromatic fringe, glass shards of two hues, a star flare, runes that pop and drift
  arc(x, y, r, W, gy, el) {
    const pl = pal(el), cy = pl.cyan || PAL.arcane.cyan;
    fx({ life: 0.3, paint(rd, e, u) { const q = 0.35 + 0.65 * easeOut3(u), a = (1 - u) * (1 - u); under(rd, x, y, r * 0.8, r * 0.7, 0.3 * a, pl.dark); spr(rd, S.shock, x, y, r * 2.06 * q, r * 1.78 * q, 0, pl.body, a, 1); spr(rd, S.shock, x, y, r * 1.94 * q, r * 1.66 * q, 0, cy, a * 0.8, 1); if (u < 0.4) { flare(rd, x, y, r * (0.7 + u), pl.core, 1 - u * 2.5, 0.5, 0.7); glow(rd, x, y, r * 0.45, pl.deep, 0.8 * (1 - u * 2.5)); } } });
    shards(x, y, 6 * W.n, { col: pl.body, speed: r * 3.2, floor: gy, life: 0.6, size: 8, add: 0.7 }); shards(x, y, 4 * W.n, { col: cy, speed: r * 3.4, floor: gy, life: 0.55, size: 7, add: 0.7 });
    for (let i = N(3 * W.n); i > 0; i--) G.parts.add({ shape: 'rune' + ((Math.random() * 8) | 0), x: x + rnd(-r, r) * 0.5, y: y + rnd(-r, r) * 0.4, vy: -rnd(30, 80), life: rnd(0.5, 0.9), size: rnd(14, 22), col: pl.core, fin: 0.2, a: 0.9 });
    if (gy != null && W.big) mark('glyph', x, gy, r * 1.6, { el, dur: 2.4 });
    flashLight(x, y, r * 2.4, pl.body, 0.8, 0.3);
  },
  // void is dark: ink puffs in normal blend rolling out under a thin broken rim of cold teal light, wisps lifting off
  dark(x, y, r, W, gy) {
    const pl = PAL.shadow;
    puffs(x, y, 8 * W.n, { r: r * 0.25, size: r * 0.6, grow: 1.7, speed: r * 2.2, life: 0.6, ramp: [[0.02, 0.01, 0.04], [0.05, 0.02, 0.09], [0.08, 0.04, 0.13]], a: 0.8, add: 0, g: -20, drag: 3 });
    fx({ life: 0.34, paint(rd, e, u) { const q = 0.35 + 0.65 * easeOut3(u), a = 1 - u; for (let i = 0; i < 9; i++) { const a0 = i / 9 * TAU + 0.4 * Math.sin(i * 7.1), cx = x + Math.cos(a0) * r * q, cy = y + Math.sin(a0) * r * 0.86 * q; spr(rd, S.streak, cx, cy, r * 0.5, 5, a0 + Math.PI / 2, pl.rim, a * (0.5 + 0.5 * Math.sin(i * 3.3 + e.t * 30)), 1); } if (u < 0.3) glow(rd, x, y, r * 0.35, pl.body, 0.6 * (1 - u * 3.3)); } });
    for (let i = N(4 * W.n); i > 0; i--) G.parts.add({ shape: 'wisp', x: x + rnd(-r, r) * 0.5, y: y + rnd(-r, r) * 0.3, vy: -rnd(40, 110), life: rnd(0.6, 1), size: rnd(20, 34), col: pl.body, add: 0.5, a: 0.7, fin: 0.2, curl: 40 });
    flashLight(x, y, r * 2, pl.body, 0.5, 0.3);
  },
  // glossy drops lashing out on arcs, spatter, a pool left on the floor
  blood(x, y, r, W, gy) {
    const pl = PAL.blood;
    fx({ life: 0.2, paint(rd, e, u) { under(rd, x, y, r * 0.8, r * 0.7, 0.3 * (1 - u), pl.dark); spr(rd, S.shock, x, y, r * 2 * (0.4 + 0.6 * easeOut(u)), r * 1.72 * (0.4 + 0.6 * easeOut(u)), 0, pl.body, 0.7 * (1 - u), 0.6); } });
    for (let i = N(12 * W.n); i > 0; i--) { const a = rnd(TAU), v = r * rnd(2, 4.6); G.parts.add({ shape: 'drop', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, g: 900, life: rnd(0.4, 0.75), size: rnd(7, 13), asp: 1.7, orient: true, rot: a, col: i % 3 ? pl.body : pl.core, add: 0.15, floor: gy, bounce: 0 }); }
    puffs(x, y, 4 * W.n, { r: r * 0.2, size: r * 0.5, speed: r * 1.2, life: 0.35, ramp: [pl.core, pl.body, pl.deep], a: 0.35, add: 0.5 });
    if (gy != null) mark('splat', x, gy, r * 1.5, { el: 'blood', dur: 3.5 });
    flashLight(x, y, r * 2, pl.body, 0.6, 0.25);
  },
  // goo: droplets on gravity, a lit rolling puff of miasma with a dark underbelly, a bubbling splat left behind
  tox(x, y, r, W, gy, el) {
    const pl = pal(el);
    fx({ life: 0.22, paint(rd, e, u) { const q = 0.4 + 0.6 * easeOut(u); spr(rd, S.shock, x, y, r * 2 * q, r * 1.72 * q, 0, pl.core, 0.7 * (1 - u), 1); if (u < 0.4) glow(rd, x, y, r * 0.4, pl.body, 0.6 * (1 - u * 2.5)); } });
    for (let i = N(11 * W.n); i > 0; i--) { const a = -Math.PI / 2 + rnd(-1.9, 1.9), v = r * rnd(1.6, 4); G.parts.add({ shape: 'drop', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 1000, life: rnd(0.45, 0.8), size: rnd(6, 12), asp: 1.7, orient: true, rot: a, col: i % 3 ? pl.body : pl.core, add: 0.4, floor: gy, bounce: 0 }); }
    puffs(x, y, 5 * W.n, { r: r * 0.4, size: r * 0.6, grow: 1.7, speed: r * 0.8, life: 1.1, ramp: [mul(pl.body, 0.55), mul(pl.deep, 0.8), mul(pl.deep, 0.5)], a: 0.5, add: 0.25, g: -14, fin: 0.2 });
    for (let i = N(4 * W.n); i > 0; i--) G.parts.add({ shape: 'bubble', x: x + rnd(-r, r) * 0.6, y: y + rnd(-r, r) * 0.3, vy: -rnd(20, 70), life: rnd(0.5, 1), size: rnd(6, 13), size2: rnd(14, 20), col: pl.core, a: 0.8, fin: 0.2 });
    if (gy != null) mark('splat', x, gy, r * 1.6, { el, dur: 4 });
    flashLight(x, y, r * 2, pl.body, 0.55, 0.3);
  },
  // a physical blow: warm steel, never blue. Dust rolling low, angular chunks, cracks in the floor
  phys(x, y, r, W, gy) {
    fx({ life: 0.16, paint(rd, e, u) { const q = 0.4 + 0.6 * easeOut(u); spr(rd, S.shock, x, y, r * 2 * q, r * 1.72 * q, 0, STEEL, 0.5 * (1 - u), 1); if (u < 0.5) flare(rd, x, y, r * 0.6 * (0.6 + u), STEEL, 0.8 * (1 - u * 2), rnd(-0.2, 0.2), 0.5); } });
    sparks(x, y, 6 * W.n, { col: [1, 0.86, 0.6], cool: [0.6, 0.3, 0.1], speed: r * 3.6, life: 0.3, floor: gy });
    if (gy != null && gy - y < r) { dust(x, gy, 6 * W.n, 0, { speed: r * 2.4, size: r * 0.32 }); debris(x, gy - 6, 4 * W.n, { floor: gy, speed: r * 3.4, size: 9 + W.tier * 2 }); mark('crack', x, gy, r * 1.7, { dur: W.big ? 5 : 3 }); }
    else smoke(x, y, 3 * W.n, { r: r * 0.3, size: r * 0.4, life: 0.5, col: DUST, a: 0.35, rise: 20, front: true });
    flashLight(x, y, r * 1.6, STEEL, 0.4, 0.14);
  },
};
/** The canonical explosion of an element at (x, y), radius r (the hitbox), sized and layered by W (kit.weightOf).
 *  o: { ry, air (no floor marks), hostile, quiet (no shake) } */
export function explode(x, y, r, el, W, o = {}) {
  if (!seen(x, r + 100)) return;
  const gp = o.air ? null : groundAt(x, y, Math.max(90, (o.ry || r) + 40)), gy = gp ? gp.y : null, k = KIND(el);
  BOOM[k](x, y, r, W, gy, el);
  if (o.hostile) fx({ life: 0.2, layer: 'over', paint(rd, e, u) { spr(rd, S.ringT, x, y, r * 2, (o.ry || r * 0.86) * 2, 0, HOSTILE_HOT, (1 - u) * 0.9, 1); } });      // the hot snap of a monster's blow
  if (W.big && !o.quiet) { shake(4 + W.tier * 2); if (gy != null && k !== 'phys') dust(x, gy, 5, 0, { speed: r * 2.2, size: r * 0.3, a: 0.3 }); }
  if (W.ult && !o.quiet) { shockwave(x, y, pal(el).core, 0.8); if (o.mine) hitStop(0.04); }
}

// ------------------------------------------------------------------ hits
/** Where a blow lands: a small hot flash (never wider than 0.6 of the target, white for 2 frames), sparks thrown
 *  along the blow, the element's own debris. Loud only for crits. */
export function hitFx(el, tgt, src, crit, k, T) {
  const pl = pal(el), kind = KIND(el), x = tgt.x + (src ? Math.sign(src.x - tgt.x) * tgt.w * 0.2 : 0), y = tgt.cy - tgt.h * 0.06, dir = src ? (src.x > tgt.x ? Math.PI : 0) : -Math.PI / 2, s = Math.min(tgt.w * 0.6, 54) * (crit ? 1.35 : 1), n = crit ? 1.7 : 1, gy = tgt.y;
  if (G.time - (tgt._hitFxT || 0) < 0.05 && !crit) return true; tgt._hitFxT = G.time;
  fx({ life: crit ? 0.12 : 0.085, paint(rd, e, u) { flare(rd, x, y, s * (0.7 + u * 0.6), kind === 'phys' ? STEEL : pl.core, 1 - u, dir + 0.5, 0.55); glow(rd, x, y, s * 0.5, pl.body, 0.7 * (1 - u)); if (u < 0.35) glow(rd, x, y, s * 0.16, WHITE, 1); } });
  if (kind === 'fire') { sparks(x, y, 4 * n, { col: pl.core, cool: pl.deep, speed: 260, dir: dir + Math.PI, arc: 2.4, life: 0.4, floor: gy }); tongues(x, y + 6, 2 * n, { r: 8, h: 30, life: 0.3 }); }
  else if (kind === 'cold') { shards(x, y, 4 * n, { col: pl.core, speed: 240, dir: dir + Math.PI, arc: 2.6, floor: gy, size: 8, life: 0.5 }); motes(x, y, 2, { r: 10, col: pl.core, shape: 'rime', size: 10, rise: 10, life: 0.5 }); }
  else if (kind === 'light') { sparks(x, y, 5 * n, { col: pl.core, cool: pl.deep, speed: 340, life: 0.35, floor: gy, g: 1100 }); crawl(tgt, pl); }
  else if (kind === 'tox') { for (let i = N(4 * n); i > 0; i--) G.parts.add({ shape: 'drop', x, y, vx: rnd(-140, 140), vy: -rnd(40, 220), g: 900, life: 0.6, size: rnd(5, 9), asp: 1.7, orient: true, col: pl.body, add: 0.4, floor: gy, bounce: 0 }); }
  else if (kind === 'blood') { for (let i = N(5 * n); i > 0; i--) { const a = dir + Math.PI + rnd(-1, 1); G.parts.add({ shape: 'drop', x, y, vx: Math.cos(a) * rnd(120, 300), vy: Math.sin(a) * rnd(120, 300) - 80, g: 1000, life: 0.55, size: rnd(5, 10), asp: 1.7, orient: true, col: pl.body, add: 0.1, floor: gy, bounce: 0 }); } }
  else if (kind === 'dark') { for (let i = N(2 * n); i > 0; i--) G.parts.add({ shape: 'wisp', x: x + rnd(-8, 8), y, vy: -rnd(50, 110), life: 0.6, size: rnd(18, 28), col: pl.body, add: 0.5, a: 0.7, curl: 40 }); puffs(x, y, 2, { size: s * 0.6, life: 0.3, ramp: [INK, [0.06, 0.03, 0.1]], add: 0, a: 0.7, speed: 40 }); }
  else if (kind === 'holy') { fx({ life: 0.16, paint(rd, e, u) { spr(rd, S.streak, x, y, s * 2.2, 7, 0, pl.deep, 1 - u, 1); spr(rd, S.streak, x, y, s * 1.4, 6, Math.PI / 2, pl.deep, 1 - u, 1); } }); motes(x, y, 3 * n, { r: 12, col: pl.core, rise: 90, life: 0.6 }); }
  else if (kind === 'arc') { shards(x, y, 3 * n, { col: pl.body, speed: 220, size: 7, life: 0.45, add: 0.7, floor: gy }); motes(x, y, 2 * n, { r: 14, col: pl.cyan || pl.core, rise: 40, life: 0.5 }); }
  else {      // steel on flesh or bone: sparks along the blow, blood or bone chips thrown down and away
    sparks(x, y, 4 * n, { col: [1, 0.88, 0.62], cool: [0.6, 0.3, 0.1], speed: 320, dir: dir + Math.PI, arc: 1.8, life: 0.22, floor: gy });
    if (tgt.kind === 'mob') { const und = tgt.def && tgt.def.undead; if (und) shards(x, y, 3 * n, { col: [0.86, 0.82, 0.7], speed: 230, dir: dir + Math.PI, arc: 1.8, floor: gy, size: 6, add: 0 }); else for (let i = N(4 * n); i > 0; i--) { const a = dir + Math.PI + rnd(-0.9, 0.9); G.parts.add({ shape: 'drop', x, y, vx: Math.cos(a) * rnd(100, 260), vy: Math.sin(a) * rnd(100, 260) - 60, g: 1000, life: 0.5, size: rnd(4, 8), asp: 1.7, orient: true, col: [0.62, 0.04, 0.05], add: 0, floor: gy, bounce: 0 }); } }
  }
  if (crit) fx({ life: 0.22, paint(rd, e, u) { const q = 0.3 + 0.7 * easeOut3(u); spr(rd, S.shock, x, y, s * 3.2 * q, s * 3.2 * q, 0, kind === 'phys' ? STEEL : pl.core, 0.8 * (1 - u), 1); } });
  flashLight(x, y, crit ? 240 : 150, pl.body, crit ? 0.8 : 0.5, crit ? 0.2 : 0.13);
  return true;
}
/** Electrified bodies: one small crisp arc crawls over a struck body for half a second, re-jagged at a new spot. */
export function crawl(a, pl = PAL.light, dur = 0.5) {
  if (a._crawl > G.time) { a._crawl = G.time + dur; return; } a._crawl = G.time + dur;
  let pts = null, hold = 0;
  fx({ life: 3, tick(e, dt) { if (a.dead || a._crawl <= G.time) return false; hold -= dt; if (hold <= 0) { hold = rnd(0.03, 0.06); const y0 = a.y - rnd(0.1, 0.9) * a.h, x0 = a.x + rnd(-0.4, 0.4) * a.w, an = rnd(TAU), L = rnd(0.3, 0.6) * a.h; pts = jag(x0, y0, clamp(x0 + Math.cos(an) * L, a.x - a.w * 0.5, a.x + a.w * 0.5), clamp(y0 + Math.sin(an) * L, a.y - a.h, a.y), 0.35, Math.random, 8); if (Math.random() < 0.25) sparks(x0, y0, 1, { col: pl.core, cool: pl.deep, speed: 120, life: 0.3, floor: a.y }); } },
    paint(rd) { if (!pts) return; path(rd, pts, 7, 3, pl.deep, 0.5, 1, S.soft); path(rd, pts, 2.4, 1, pl.body, 1, 1); path(rd, pts, 1, 0.5, WHITE, 1, 1); } });
}

// ------------------------------------------------------------------ telegraphs (a delayed blast's wait)
/** The hero's target mark: a thin rim on the floor in the element's colour with ticks closing in. No fill: it must
 *  never read as an enemy's warning. */
export function heroMark(rd, x, gy, hw, pl, u, t) {
  const a = 0.35 + 0.4 * u;
  spr(rd, S.ringT, x, gy, hw * 2, Math.max(10, hw * 0.2), 0, INK, 0.3 * a, 0); spr(rd, S.ringT, x, gy - 1, hw * 2, Math.max(10, hw * 0.2), 0, pl.body, a, 1);
  for (const s of [-1, 1]) { const d = hw * (1.25 - 0.4 * u); spr(rd, S.taper, x + s * d, gy - 2, -s * 22, 7, 0, pl.core, a, 1); }
}
/** A monster's warning: a dark wash, a bright hostile outline over a dark hairline with sparks crawling round it,
 *  and a fill that reaches the edge exactly when the blow lands. (rx, ry) is the blast's own ellipse. */
export function hostileMark(rd, x, y, rx, ry, u, t, gy) {
  const pu = 0.85 + 0.15 * Math.sin(t * 16);
  spr(rd, S.glow, x, y, rx * 2.3, ry * 2.3, 0, HOSTILE_DARK, 0.5, 0);
  spr(rd, S.glow, x, y, rx * 2.3 * u, ry * 2.3 * u, 0, HOSTILE, 0.3 + 0.25 * u, 1);
  spr(rd, S.ringT, x, y, rx * 2 * u, ry * 2 * u, 0, HOSTILE_HOT, 0.5 * u, 1);
  spr(rd, S.ringT, x, y, rx * 2 + 5, ry * 2 + 5, 0, HOSTILE_DARK, 0.8, 0); spr(rd, S.ringT, x, y, rx * 2, ry * 2, 0, HOSTILE, 0.9 * pu, 1);
  for (let i = 0; i < 3; i++) { const a = t * 3.2 + i * TAU / 3; glow(rd, x + Math.cos(a) * rx, y + Math.sin(a) * ry, 7, HOSTILE_HOT, 0.9); }
  if (gy != null) { spr(rd, S.streak, x, gy - 2, rx * 2.3, 9, 0, HOSTILE, 0.8 * pu, 1); spr(rd, S.streak, x, gy - 2, rx * 2.3 * u, 4, 0, HOSTILE_HOT, 0.9, 1); }
}
function teleBase(o, e, T) {
  const pl = pal(o.el), ry = o.ry || o.r * 0.7, gp = groundAt(o.x, o.y, 220), gy = gp ? gp.y : null, fit = gp ? onPlat(gp, o.x, o.r) : null;
  if (T.hostile) return { draw(rd, e2, u) { hostileMark(rd, o.x, o.y, o.r, ry, u, e2.t, gy); if (o.pillar) { const yy = lerp(o.y - 520, o.y, u * u); spr(rd, S.taper, o.x, yy - 40, 90, 12, Math.PI / 2, HOSTILE, 0.8, 1); glow(rd, o.x, yy, 16, HOSTILE_HOT, 0.9); } } };
  return { draw(rd, e2, u) {
    if (fit) heroMark(rd, fit[0], gy, fit[1], pl, u, e2.t);
    if (o.pillar) { const yy = lerp(o.y - 560, o.y, u * u * u); spr(rd, S.soft, o.x, (yy + o.y - 600) / 2, 600 - (o.y - yy), 16 * T.W.k, Math.PI / 2, pl.deep, 0.35 * u, 1); spr(rd, S.taper, o.x, yy - 46, 110, 14 * T.W.k, Math.PI / 2, pl.body, 0.9, 1); glow(rd, o.x, yy, 14 * T.W.k, pl.core, 0.9); light(o.x, yy, 150, pl.body, 0.4); }
  } };
}

// ------------------------------------------------------------------ zones
const TOX_RAMP = (pl) => [mul(pl.body, 0.5), mul(pl.deep, 0.8), mul(pl.deep, 0.4)];
function zoneBase(o, e, T) {
  const pl = pal(o.el), k = KIND(o.el), rx = o.rx, H = T.hostile, W = T.W, seed = Math.random() * 100;
  const edge = (rd, gy, fade, t) => { if (!H) return; spr(rd, S.streak, e.x, gy - 2, rx * 2.2, 10, 0, HOSTILE_DARK, 0.8 * fade, 0); spr(rd, S.streak, e.x, gy - 3, rx * 2.2, 6, 0, HOSTILE, 0.9 * fade, 1); for (let i = 0; i < 2; i++) glow(rd, e.x + Math.sin(t * 1.7 + i * 3.1) * rx, gy - 3, 6, HOSTILE_HOT, fade); };
  if (o.style === 'trap') return { draw(rd, e2, fade) { const armed = e2.t >= 0.5, pu = 0.6 + 0.4 * Math.sin(e2.t * 9); disc(rd, S.glyph, e2.x, e2.y - 2, 30, 0.22, e2.t * 0.8, INK, 0.5, 0); disc(rd, S.glyph, e2.x, e2.y - 3, 30, 0.22, e2.t * 0.8, pl.body, armed ? 0.8 : 0.35, 1); if (armed) glow(rd, e2.x, e2.y - 8, 7, H ? HOSTILE : pl.core, pu); } };
  if (o.style === 'wall') {
    if (k === 'fire') return { tick(e2, dt) { e2.acc = (e2.acc || 0) + dt * 26; const g = Math.min(1, e2.t * 3); while (e2.acc > 1) { e2.acc--; const x = e2.x + rnd(-rx, rx) * g, h = (1 - Math.abs(x - e2.x) / rx * 0.5) * 110 * W.k; tongues(x, e2.y - 4, 1, { r: 6, h, rise: 150, life: 0.5 }); if (Math.random() < 0.2) embers(x, e2.y - 30, 1, { r: 10, rise: 200 }); if (Math.random() < 0.1) smoke(x, e2.y - 100, 1, { size: 40, life: 1.2, a: 0.35, rise: 90 }); } },
      draw(rd, e2, fade) { const g = Math.min(1, e2.t * 3); spr(rd, S.scorch, e2.x, e2.y + 2, rx * 2.2 * g, 20, 0, SOOT, 0.8 * fade, 0); spr(rd, S.glow, e2.x, e2.y - 20, rx * 2.2 * g, 70, 0, PAL.fire.deep, 0.35 * fade, 1); light(e2.x, e2.y - 50, rx * 2.2, PAL.fire.body, 0.45 * fade); edge(rd, e2.y, fade, e2.t); } };
    return { tick(e2, dt) { if (G.frame % 6 === 0) motes(e2.x + rnd(-rx, rx), e2.y - rnd(0, 120), 1, { r: 4, col: pl.core, rise: 80, life: 0.7 }); },
      draw(rd, e2, fade) { const g = Math.min(1, e2.t * 4), n = Math.max(3, Math.round(rx / 26)); for (let i = 0; i < n; i++) { const u = (i + 0.5) / n * 2 - 1, x = e2.x + u * rx, h = (150 - Math.abs(u) * 40) * W.k * g * (1 + 0.06 * Math.sin(e2.t * 6 + i * 1.9)); if (k === 'cold') { spr(rd, S.crystal, x, e2.y - h * 0.45, 30 + (i % 3) * 8, h, (i % 2 ? 0.08 : -0.06), pl.core, fade, 0.25); } else if (k === 'phys') spr(rd, S.spike, x, e2.y - h * 0.4, 30, h * 0.85, (i % 2 ? 0.07 : -0.05), [0.62, 0.58, 0.54], fade, 0); else { spr(rd, S.soft, x, e2.y - h * 0.5, h, 26, Math.PI / 2, pl.deep, 0.5 * fade, 1); spr(rd, S.soft, x, e2.y - h * 0.5, h * 0.9, 7, Math.PI / 2, pl.core, 0.7 * fade, 1); } }
        spr(rd, S.streak, e2.x, e2.y - 3, rx * 2.3 * g, 12, 0, pl.body, 0.7 * fade, 1); light(e2.x, e2.y - 60, rx * 2, pl.body, 0.35 * fade); edge(rd, e2.y, fade, e2.t); } };
  }
  // fields
  if (k === 'fire') return {      // napalm: charred blotches with breathing embers, standing flame patches, a burning edge of tongues taking turns
    tick(e2, dt) { e2.acc = (e2.acc || 0) + dt * (10 + rx * 0.08); while (e2.acc > 1) { e2.acc--; const x = e2.x + rnd(-rx, rx), edgey = Math.abs(x - e2.x) > rx * 0.75; tongues(x, e2.y - 3, 1, { r: 5, h: (edgey ? 34 : 56) * W.k, rise: 90, life: 0.45 }); if (Math.random() < 0.25) embers(x, e2.y - 10, 1, { r: 10, rise: 130 }); if (Math.random() < 0.08) smoke(x, e2.y - 50, 1, { size: 36, life: 1.3, a: 0.3, rise: 70 }); } },
    draw(rd, e2, fade) { spr(rd, S.scorch, e2.x, e2.y + 2, rx * 2.2, 22, 0, SOOT, 0.85 * fade, 0); spr(rd, S.seams, e2.x, e2.y + 3, rx * 1.9, 16, 0, PAL.fire.body, (0.35 + 0.2 * Math.sin(e2.t * 2.3)) * fade, 1); spr(rd, S.glow, e2.x, e2.y - 10, rx * 2.1, 46, 0, PAL.fire.deep, 0.3 * fade, 1); light(e2.x, e2.y - 30, rx * 1.8, PAL.fire.body, 0.4 * fade); edge(rd, e2.y, fade, e2.t); } };
  if (k === 'tox') return {      // a dark pool with a slow sheen, bubbles swelling and popping, low wisps
    tick(e2, dt) { e2.acc = (e2.acc || 0) + dt * (3 + rx * 0.03); while (e2.acc > 1) { e2.acc--; const x = e2.x + rnd(-rx, rx) * 0.9; G.parts.add({ shape: 'bubble', x, y: e2.y - 3, vy: -rnd(8, 30), life: rnd(0.5, 1), size: 4, size2: rnd(12, 22), col: pl.core, a: 0.85 }); if (Math.random() < 0.5) puffs(x, e2.y - 10, 1, { size: 34, grow: 1.8, life: 1.3, speed: 14, ramp: TOX_RAMP(pl), a: 0.4, add: 0.25, g: -12, fin: 0.25 }); } },
    draw(rd, e2, fade) { const pu = 0.8 + 0.2 * Math.sin(e2.t * 2.1); spr(rd, S.splat, e2.x, e2.y + 2, rx * 2.15, 24, 0, mul(pl.deep, 0.35), 0.92 * fade, 0); spr(rd, S.splat, e2.x + Math.sin(e2.t * 0.7) * 6, e2.y + 1, rx * 1.9, 15, 0, pl.deep, 0.6 * fade, 0.5); spr(rd, S.streak, e2.x + Math.sin(e2.t * 0.9 + seed) * rx * 0.3, e2.y - 1, rx * 0.9, 5, 0, pl.core, 0.5 * fade * pu, 1); if (H) edge(rd, e2.y, fade, e2.t); else spr(rd, S.streak, e2.x, e2.y - 2, rx * 2.1, 5, 0, pl.body, 0.45 * fade * pu, 1); light(e2.x, e2.y - 20, rx * 1.5, pl.body, 0.25 * fade); } };
  if (k === 'cold') return {      // rime creeping in from the edges, wind-driven snow, a low haze
    tick(e2, dt) { e2.acc = (e2.acc || 0) + dt * (14 + rx * 0.1); while (e2.acc > 1) { e2.acc--; flakes(e2.x + rnd(-rx, rx), e2.y - rnd(120, 260) * W.k, 1, { r: 4, col: pl.core, size: rnd(3, 6), fall: 260, wind: -80, life: 0.9, floor: e2.y - 2, curl: 90 }); if (Math.random() < 0.06) motes(e2.x + rnd(-rx, rx), e2.y - rnd(10, 90), 1, { r: 2, shape: 'rime', col: pl.core, size: 13, rise: 6, life: 1 }); } },
    draw(rd, e2, fade) { const g = Math.min(1, e2.t * 1.2); spr(rd, S.scorch, e2.x, e2.y + 1, rx * 2.1, 16, 0, [0.78, 0.92, 1], 0.5 * fade, 0.4); for (const s of [-1, 1]) spr(rd, S.fern, e2.x + s * rx * (1 - 0.3 * g), e2.y - 6, -s * rx * 0.7 * g, 30, 0, [0.88, 0.97, 1], 0.7 * fade, 0.6); spr(rd, S.glow, e2.x, e2.y - 40, rx * 2, 130 * W.k, 0, pl.deep, 0.14 * fade, 1); edge(rd, e2.y, fade, e2.t); light(e2.x, e2.y - 40, rx * 1.6, pl.body, 0.25 * fade); } };
  if (k === 'light') return {      // arcs jumping between spots on the floor, re-struck on holds
    tick(e2, dt) { e2.hold = (e2.hold || 0) - dt; if (e2.hold <= 0) { e2.hold = rnd(0.05, 0.12); e2.arcs = []; const n = 2 + W.tier; for (let i = 0; i < n; i++) { const x0 = e2.x + rnd(-rx, rx), x1 = clamp(x0 + rnd(-rx, rx) * 0.6, e2.x - rx, e2.x + rx); e2.arcs.push(jag(x0, e2.y - 3, x1, e2.y - rnd(4, 70) * W.k, 0.4, Math.random, 12)); } if (Math.random() < 0.4) sparks(e2.x + rnd(-rx, rx), e2.y - 6, 1, { col: pl.core, cool: pl.deep, speed: 180, life: 0.3, floor: e2.y }); } },
    draw(rd, e2, fade) { spr(rd, S.streak, e2.x, e2.y - 2, rx * 2.2, 7, 0, pl.deep, 0.7 * fade, 1); if (e2.arcs) for (const p of e2.arcs) { path(rd, p, 9, 4, pl.deep, 0.45 * fade, 1, S.soft); path(rd, p, 2.6, 1, pl.body, fade, 1); path(rd, p, 1.1, 0.5, WHITE, fade, 1); } edge(rd, e2.y, fade, e2.t); light(e2.x, e2.y - 30, rx * 1.7, pl.body, 0.35 * fade * (0.7 + 0.3 * Math.random())); } };
  if (k === 'holy') return {      // carried by its rim: a gold line on a dark groove, an engraved ring turning, quiet shafts of light with motes
    tick(e2, dt) { if (G.frame % 5 === 0) motes(e2.x + rnd(-rx, rx), e2.y - rnd(0, 150) * W.k, 1, { r: 2, col: pl.core, rise: 26, life: 1.3, size: 8, a: 0.8 }); },
    draw(rd, e2, fade) { disc(rd, S.glyph, e2.x, e2.y, rx, 0.14, e2.t * 0.25, INK, 0.35 * fade, 0); disc(rd, S.glyph, e2.x, e2.y - 1, rx, 0.14, e2.t * 0.25, pl.body, 0.55 * fade, 1); spr(rd, S.streak, e2.x, e2.y - 2, rx * 2.2, 5, 0, pl.core, 0.7 * fade, 1);
      for (let i = 0; i < 4; i++) { const u = (i + 0.5) / 4 * 2 - 1, x = e2.x + u * rx * 0.8, h = 260 * W.k, sw = 60, a = 0.2 * fade * (0.6 + 0.4 * Math.sin(e2.t * 0.9 + i * 2.1)); sprM(rd, S.pillar, x + sw / 2, e2.y - h / 2, 34, 0, -sw, h, pl.body, a, 1); } light(e2.x, e2.y - 50, rx * 1.8, pl.body, 0.3 * fade); } };
  if (k === 'dark') return {      // a pool of ink with a teal rim and wisps lifting off it
    tick(e2, dt) { if (G.frame % 7 === 0) G.parts.add({ shape: 'wisp', x: e2.x + rnd(-rx, rx) * 0.9, y: e2.y - 6, vy: -rnd(30, 80), life: rnd(0.7, 1.2), size: rnd(18, 30), col: PAL.shadow.body, add: 0.4, a: 0.6, fin: 0.2, curl: 40 }); },
    draw(rd, e2, fade) { const sh = PAL.shadow; spr(rd, S.splat, e2.x, e2.y + 2, rx * 2.2, 24, 0, sh.dark, 0.95 * fade, 0); spr(rd, S.streak, e2.x, e2.y - 2, rx * 2.1, 5, 0, sh.rim, (0.5 + 0.2 * Math.sin(e2.t * 2.6)) * fade, 1); spr(rd, S.glow, e2.x, e2.y - 20, rx * 1.9, 70, 0, sh.deep, 0.3 * fade, 0.5); edge(rd, e2.y, fade, e2.t); } };
  if (k === 'blood') return { tick(e2, dt) { if (G.frame % 9 === 0) G.parts.add({ shape: 'drop', x: e2.x + rnd(-rx, rx), y: e2.y - 4, vy: -rnd(120, 240), g: 700, life: 0.6, size: rnd(5, 9), asp: 1.7, orient: true, col: pl.body, add: 0.1, floor: e2.y, bounce: 0 }); },
    draw(rd, e2, fade) { spr(rd, S.splat, e2.x, e2.y + 2, rx * 2.15, 22, 0, pl.dark, 0.95 * fade, 0); spr(rd, S.splat, e2.x, e2.y + 1, rx * 1.9, 14, 0, pl.deep, 0.7 * fade, 0.3); spr(rd, S.streak, e2.x - rx * 0.2, e2.y - 1, rx * 0.8, 4, 0, pl.hot, 0.4 * fade, 1); edge(rd, e2.y, fade, e2.t); } };
  if (k === 'phys') return { tick(e2, dt) { if (G.frame % 8 === 0) dust(e2.x + rnd(-rx, rx), e2.y, 1, 0, { speed: 60, size: 22, a: 0.3 }); },
    draw(rd, e2, fade) { const n = Math.max(4, Math.round(rx / 20)); for (let i = 0; i < n; i++) { const u = (i + 0.5) / n * 2 - 1, x = e2.x + u * rx; spr(rd, S.spike, x, e2.y - 9, 10, 24 + (i % 3) * 6, (i % 2 ? 0.25 : -0.2), [0.7, 0.68, 0.66], fade, 0); } spr(rd, S.streak, e2.x, e2.y - 2, rx * 2.1, 4, 0, STEEL, 0.3 * fade, 1); edge(rd, e2.y, fade, e2.t); } };
  return {      // arcane: a glyph circle turning on the floor, runes drifting up
    tick(e2, dt) { if (G.frame % 8 === 0) G.parts.add({ shape: 'rune' + ((Math.random() * 8) | 0), x: e2.x + rnd(-rx, rx) * 0.8, y: e2.y - 8, vy: -rnd(30, 70), life: rnd(0.7, 1.1), size: rnd(12, 18), col: pl.core, fin: 0.2, a: 0.8 }); },
    draw(rd, e2, fade) { const pu = 0.75 + 0.25 * Math.sin(e2.t * 4); disc(rd, S.glyph, e2.x, e2.y, rx, 0.16, e2.t * 0.5, INK, 0.4 * fade, 0); disc(rd, S.glyph, e2.x, e2.y - 1, rx, 0.16, e2.t * 0.5, pl.body, 0.7 * fade * pu, 1); disc(rd, S.ringT, e2.x, e2.y - 1, rx * 0.5, 0.16, -e2.t, pl.cyan || pl.core, 0.5 * fade, 1); spr(rd, S.glow, e2.x, e2.y - 14, rx * 2, 60, 0, pl.deep, 0.25 * fade, 1); edge(rd, e2.y, fade, e2.t); light(e2.x, e2.y - 30, rx * 1.6, pl.body, 0.3 * fade); } };
}

// ------------------------------------------------------------------ beams
/** A layered laser a -> b: dark underlay, wide soft glow, a deep body with dashes of energy scrolling out along it,
 *  a width pulse, a thin white core. The impact is the brightest point. */
export function laser(rd, g, th, pl, fade, t, o = {}) {
  const { x0, y0, x1, y1 } = g, pu = 1 + 0.12 * Math.sin(t * 42), w = th * pu;
  seg(rd, S.soft, x0, y0, x1, y1, w * 2.2, INK, 0.4 * fade, 0);
  seg(rd, S.soft, x0, y0, x1, y1, w * 4.6, pl.deep, 0.42 * fade, 1);
  seg(rd, S.soft, x0, y0, x1, y1, w * 1.9, pl.body, 0.85 * fade, 1);
  const n = Math.max(3, Math.round(g.len / 90));
  for (let i = 0; i < n; i++) { const u = ((t * 2.6 + i / n) % 1), cx = lerp(x0, x1, u), cy = lerp(y0, y1, u); spr(rd, S.streak, cx, cy, 70, w * 0.9, Math.atan2(y1 - y0, x1 - x0), pl.core, 0.7 * fade * Math.sin(u * Math.PI), 1); }
  seg(rd, S.line, x0, y0, x1, y1, Math.max(2, w * 0.36), o.core || WHITE, fade, 1);
  glow(rd, x0, y0, w * 1.1, pl.body, 0.8 * fade);
  flare(rd, x1, y1, w * 3.2 * pu, pl.core, fade, t * 3, 0.7); hot(rd, x1, y1, w * 1.9, pl.body, fade);
}
function beamBase(o, e, T) {
  const pl = pal(o.el), k = KIND(o.el), W = T.W, H = T.hostile;
  if (o.breath) {      // rolling breath: turbulent puffs from a small hot mouth, cooling down the cone, smoke off the back half
    const rp = k === 'fire' ? PAL.fire.life : k === 'cold' ? [pl.hot, pl.core, pl.body, pl.deep] : k === 'tox' ? [pl.core, pl.body, pl.deep, mul(pl.deep, 0.5)] : [pl.core, pl.body, pl.deep, mul(pl.deep, 0.6)];
    return { tick(e2, dt, g) { e2.acc = (e2.acc || 0) + dt * 90; while (e2.acc > 1) { e2.acc--; const sp = rnd(560, 820), da = rnd(-0.16, 0.16), c = Math.cos(da), s = Math.sin(da), vx = (g.dx * c - g.dy * s) * sp, vy = (g.dx * s + g.dy * c) * sp, life = g.len / sp * rnd(0.85, 1.05), sz = rnd(16, 24);
        G.parts.add({ shape: 'puff' + ((Math.random() * 4) | 0), x: g.x0, y: g.y0, vx, vy, drag: 0.5, life, size: sz, size2: (g.th * 2.2 + 30) * W.k * rnd(0.8, 1.2), rot: rnd(TAU), spin: rnd(-3, 3), ramp: rp, a: 0.42, add: 1, fin: 0.05 });
        if (Math.random() < 0.12) k === 'fire' ? embers(g.x0 + g.dx * g.len * rnd(0.3, 1), g.y0 + g.dy * g.len * rnd(0.3, 1), 1, { r: 20, rise: 140 }) : k === 'cold' ? motes(g.x0 + g.dx * g.len * rnd(0.3, 1), g.y0 + g.dy * g.len * rnd(0.3, 1) + rnd(-30, 30), 1, { r: 6, shape: 'rime', col: pl.core, size: 12, rise: 0, life: 0.7 }) : motes(g.x0 + g.dx * g.len * rnd(0.3, 1), g.y0 + g.dy * g.len * rnd(0.3, 1), 1, { r: 20, col: pl.core, rise: 30, life: 0.6 });
        if (k === 'fire' && Math.random() < 0.07) smoke(g.x0 + g.dx * g.len * rnd(0.55, 1.05), g.y0 + g.dy * g.len * rnd(0.55, 1.05) - 20, 1, { size: 44, life: 1.2, a: 0.4, rise: 80 }); } },
      draw(rd, e2, g, fade) { hot(rd, g.x0, g.y0, 15, pl.body, fade, pl.hot); light(g.x0 + g.dx * g.len * 0.3, g.y0 + g.dy * g.len * 0.3, 200, pl.body, 0.6 * fade); light(g.x0 + g.dx * g.len * 0.75, g.y0 + g.dy * g.len * 0.75, 230, pl.body, 0.5 * fade); if (H) seg(rd, S.streak, g.x0, g.y0 + g.th, g.x1, g.y1 + g.th * 2, 6, HOSTILE, 0.5 * fade, 1); },
      touch(e2, t) { if (k === 'fire') tongues(t.x, t.cy + 10, 2, { r: 12, h: 40 }); } };
  }
  if (k === 'light') {      // a lightning beam: three strands braided round its line, re-jagged on holds
    let strands = null, hold = 0; const cols = [pl.cyan, pl.body, pl.violet];
    return { tick(e2, dt, g) { hold -= dt; if (hold <= 0 || !strands) { hold = rnd(0.03, 0.06); strands = [0, 1, 2].map(() => jag(g.x0, g.y0, g.x1, g.y1, 0.09, Math.random, 22)); if (Math.random() < 0.5) { const u = rnd(0.2, 0.9), x = lerp(g.x0, g.x1, u), y = lerp(g.y0, g.y1, u), gp = groundAt(x, y, 300); if (gp) boltFx(x, y, x + rnd(-30, 30), gp.y, { el: 'light', w: 1.6, life: 0.12, forks: 1, sparks: 2, scorch: null, lit: false }); } } sparks(g.x1, g.y1, 1, { col: pl.core, cool: pl.deep, speed: 300, life: 0.3 }); },
      draw(rd, e2, g, fade) { if (!strands) return; seg(rd, S.soft, g.x0, g.y0, g.x1, g.y1, g.th * 3.4, pl.deep, 0.3 * fade, 1); strands.forEach((p, i) => { path(rd, p, 4, 3, INK, 0.3 * fade, 0, S.soft); path(rd, p, 3.4, 2.4, cols[i], fade, 1); path(rd, p, 1.2, 0.9, WHITE, fade, 1); }); flare(rd, g.x1, g.y1, 30, pl.core, fade, e2.t * 4); for (let i = 1; i <= 3; i++) light(lerp(g.x0, g.x1, i / 3.3), lerp(g.y0, g.y1, i / 3.3), 190, pl.body, 0.5 * fade); } };
  }
  return { tick(e2, dt, g) { if (G.frame % 2 === 0) { sparks(g.x1, g.y1, 1, { col: pl.core, cool: pl.deep, speed: 320, life: 0.3, dir: Math.atan2(-g.dy, -g.dx), arc: 2.6 }); const u = Math.random(); motes(lerp(g.x0, g.x1, u), lerp(g.y0, g.y1, u) + rnd(-g.th, g.th), 1, { r: 2, col: pl.core, rise: 30, life: 0.4, size: 7 }); } },
    draw(rd, e2, g, fade) { laser(rd, g, g.th * (0.55 + 0.25 * W.tier * 0.5), H ? { deep: HOSTILE_DARK, body: HOSTILE, core: HOSTILE_HOT, hot: HOSTILE_HOT } : pl, fade, e2.t, H ? { core: HOSTILE_DARK } : {}); for (let i = 1; i <= 3; i++) light(lerp(g.x0, g.x1, i / 3.3), lerp(g.y0, g.y1, i / 3.3), 170 + g.th * 2, pl.body, 0.5 * fade); },
    touch(e2, t) { sparks(t.x, t.cy, 2, { col: pl.core, cool: pl.deep, speed: 260, life: 0.3 }); } };
}

// ------------------------------------------------------------------ chains, orbiters, cyclones, projectiles
function chainBase(pts, el, T) {
  const k = KIND(el), pl = pal(el);
  if (k === 'light' || k === 'holy') { for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], gp = groundAt(b[0], b[1], 120), go = () => boltFx(a[0], a[1], b[0], b[1], { el, w: 3.6 * T.W.k, forks: i ? 2 : 3, scorch: gp ? gp.y : null, life: 0.3 }); i ? after(i * 0.06, go) : go(); } return true; }
  // other elements: a sinuous tether of the element, a knot of light on each victim
  const seed = (Math.random() * 1e5) | 0;
  fx({ life: 0.36, paint(rd, e, u) { const a = 1 - u * u, R = seeded(seed + Math.floor(e.t / 0.05) * 13); for (let i = 0; i < pts.length - 1; i++) { const p = jag(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], 0.12, R, 26); path(rd, p, 5, 4, INK, 0.3 * a, 0, S.soft); path(rd, p, 13, 9, pl.deep, 0.45 * a, 1, S.soft); path(rd, p, 4, 2.4, pl.body, a, 1, S.soft); glow(rd, pts[i + 1][0], pts[i + 1][1], 16, pl.core, a); } } });
  for (let i = 1; i < pts.length; i++) flashLight(pts[i][0], pts[i][1], 180, pl.body, 0.6, 0.2);
  return true;
}
function orbitBase(o, e, T) {
  const pl = pal(o.el), dark = KIND(o.el) === 'dark';
  return { draw(rd, e2, i, x, y, z, fade) { const s = (0.82 + 0.2 * z) * T.W.k, a = fade * (z < 0 ? 0.6 : 1); if (dark) glow(rd, x, y, 15 * s, INK, 0.8 * a, 0); glow(rd, x, y, 24 * s, pl.deep, 0.7 * a); spr(rd, S.arc, x, y, 34 * s, 34 * s, e2.t * 9 + i, dark ? PAL.shadow.rim : pl.body, a, 1); glow(rd, x, y, 7 * s, pl.core, a); if (z >= 0 && i < 4) light(x, y, 100, pl.body, 0.4 * fade); },
    tick(e2, dt) {} };
}
function cycloneBase(o, e, T) {
  const pl = pal(o.el), k = KIND(o.el), W = T.W, H = 200 * W.k, col = k === 'phys' ? [0.6, 0.56, 0.5] : pl.body;
  return { tick(e2, dt) { if (G.frame % 3 === 0) { dust(e2.x, e2.y, 1, 0, { speed: 200, size: 24, a: 0.35, front: true }); if (k === 'fire') tongues(e2.x + rnd(-o.r, o.r) * 0.4, e2.y - rnd(0, H * 0.6), 1, { h: 44, rise: 240, life: 0.4 }); else if (k !== 'phys') motes(e2.x + rnd(-o.r, o.r) * 0.5, e2.y - rnd(0, H), 1, { r: 3, col: pl.core, rise: 160, life: 0.5 }); } },
    draw(rd, e2, fade) { const sway = Math.sin(e2.t * 3.1) * 10, n = 9;
      for (let pass = 0; pass < 2; pass++) for (let i = 0; i < n; i++) { const u = i / (n - 1), w = lerp(o.r * 0.28, o.r * 1.15, Math.pow(u, 0.8)), y = e2.y - 6 - u * H, x = e2.x + sway * u + Math.sin(e2.t * 9 + i * 1.3) * 5 * u;
        if (pass === 0) { spr(rd, S.puff0, x, y, w * 2, H / n * 2.6, 0, k === 'fire' ? [0.1, 0.06, 0.05] : mul(col, 0.22), 0.5 * fade, 0); }
        else { const ph = e2.t * 13 + i * 0.9, c = Math.cos(ph), s = Math.sin(ph); spr(rd, S.streak, x + c * w * 0.55, y, w * (1.1 + 0.5 * Math.abs(s)), 7 + 6 * u, 0.12 * c, s > 0 ? (k === 'phys' ? STEEL : pl.core) : mul(col, 0.7), (s > 0 ? 0.85 : 0.35) * fade, 1); } }
      if (k !== 'phys') light(e2.x, e2.y - H * 0.4, o.r * 2.6, pl.body, 0.4 * fade); } };
}
function projBase(o, e, T) {
  const pl = T.hostile && KIND(o.el) === 'phys' ? { hot: HOSTILE_HOT, core: HOSTILE_HOT, body: HOSTILE, deep: HOSTILE, dark: HOSTILE_DARK } : pal(o.el), dark = KIND(o.el) === 'dark', rb = new Ribbon(10), W = T.W;
  return { tick(e2, dt) { rb.push(dt, e2.x, e2.y); if (G.frame % 4 === 0) motes(e2.x, e2.y, 1, { r: 6, col: pl.core, rise: 10, life: 0.35, size: 6 }); },
    draw(rd, e2) { const s = e2.size * W.k, pu = 1 + 0.1 * Math.sin(e2.t * 30); rb.draw(rd, e2.x, e2.y, 20 * s, pl.deep, 0.6); rb.draw(rd, e2.x, e2.y, 7 * s, pl.body, 0.8); under(rd, e2.x, e2.y, 20 * s, 20 * s, dark ? 0.9 : 0.35, dark ? INK : pl.dark); glow(rd, e2.x, e2.y, 26 * s * pu, pl.deep, 0.75); spr(rd, S.arc, e2.x, e2.y, 34 * s, 34 * s, e2.rot, dark ? PAL.shadow.rim : pl.body, 0.95, 1); spr(rd, S.arc, e2.x, e2.y, 24 * s, 24 * s, -e2.rot * 1.4, pl.core, 0.9, 1); glow(rd, e2.x, e2.y, 6 * s, WHITE, dark ? 0.4 : 1); if (T.hostile) spr(rd, S.ringT, e2.x, e2.y, 34 * s, 34 * s, 0, HOSTILE, 0.8, 1); light(e2.x, e2.y, 200 * s, pl.body, 0.7); },
    hit(e2, t) { if (!o.exp) explode(e2.x, e2.y, 30 * e2.size * W.k, o.el, { ...W, n: W.n * 0.5, big: false, ult: false }, { air: true, quiet: true }); } };
}

export const DEFS = {
  fx: {
    explode: { name: 'Element explosions', cat: 'core', desc: 'One canonical explosion per element in explosion order: flash, body, shock ring, sparks, late smoke, a mark left on the floor.', uses: 'Every blast with no bespoke look.' },
    telegraph: { name: 'Telegraphs', cat: 'core', desc: 'Heroes: a thin rim in the element with ticks closing in. Monsters: a dark wash, the hostile outline, a fill completing at the damage moment.', uses: 'Every delayed blast.' },
  },
  hooks: {
    hit: (el, tgt, src, crit, k, T) => hitFx(el, tgt, src, crit, k, T),
    blast: (o, e, T) => { explode(o.x, o.y, o.r, o.el, T.W, { ry: o.ry, hostile: T.hostile, quiet: o.quiet, mine: T.mine }); return true; },
    tele: teleBase, zone: zoneBase, beam: beamBase, chain: chainBase, orbit: orbitBase, cyclone: cycloneBase, proj: projBase,
  },
};
