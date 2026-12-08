// Class-specific moving parts that the general effect primitives (effects.js) do not have: the boomerang that
// flies an arc out and comes back to the hand, the Bard's note projectiles on their staves, ground saws, things
// that fall out of the sky (hammers, lances, daggers, bombs, meteors), and little timers. Each is an effect
// { upd(dt) -> alive?, draw(rd) } like the rest. Every spawn accepts the skill tag (name, fx, el, tier, power, m).
import { G, rnd, clamp } from '../state.js';
import { SHAPES } from '../gfx/fx.js';
import { hit, elemRgb, sfxAt } from './combat.js';
import { nearestFoe, loud, spr, blast } from './effects.js';
import { dropTo } from './body.js';
import { light, flashLight } from '../gfx/light.js';
import { drawMesh } from '../gfx/fx3d.js';
import { drawCoilWyrm } from '../gfx/beasts3d.js';
import { drawSteel } from '../gfx/machines3d.js';
import { drawShield3D, shieldVariant } from '../gfx/shields3d.js';
import { tagOf } from '../gfx/spellfx/spellfx.js';
import { rangLook, sawLook } from '../gfx/spellfx/missile.js';

const TAU = Math.PI * 2, TILE = 62;
const add = (e) => { G.effects.push(e); return e; };
const seen = (x) => Math.abs(x - G.cam.cx) < G.cam.viewW;
/** Run fn after t seconds of game time (hit-stop and pause hold it); dropped if `who` dies or leaves. */
export const after = (t, fn, who) => add({ upd(dt) { if (who && (who.dead || who.remove)) return false; t -= dt; if (t <= 0) { fn(); return false; } return true; }, draw() {} });
/** A straight stroke of a stretched shape between two points (threads, webs, staves, tethers). */
export function seg(rd, x0, y0, x1, y1, w, col, a = 1, shape = 'ribbon', addv = 1) {
  const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy); if (len < 1) return;
  spr(rd, SHAPES[shape], (x0 + x1) / 2, (y0 + y1) / 2, len + 1, w, Math.atan2(dy, dx), [col[0], col[1], col[2], a], addv);
}
/** The last positions of a moving thing, drawn as one tapering stroke (or a five-line staff) behind it. */
export class Trail {
  constructor(n = 10, every = 1 / 70) { this.n = n; this.x = new Float32Array(n); this.y = new Float32Array(n); this.h = 0; this.c = 0; this.t = 0; this.every = every; }
  push(dt, x, y) { this.t -= dt; if (this.t > 0) return; this.t = this.every; this.x[this.h] = x; this.y[this.h] = y; this.h = (this.h + 1) % this.n; if (this.c < this.n) this.c++; }
  draw(rd, hx, hy, w, col, a = 0.7, shape = 'ribbon') {
    let px = hx, py = hy;
    for (let i = 1; i <= this.c; i++) { const j = (this.h - i + this.n) % this.n, u = 1 - i / (this.c + 1); seg(rd, px, py, this.x[j], this.y[j], shape === 'staff' ? w : w * (0.3 + 0.7 * u), col, a * (shape === 'staff' ? Math.min(1, u * 1.6) : u), shape); px = this.x[j]; py = this.y[j]; }
  }
}
const touches = (t, x, y, r) => Math.abs(t.x - x) < t.w * 0.5 + r && y > t.y - t.h - r * 0.7 && y < t.y + r * 0.7;

// ------------------------------------------------------------------ the boomerang
export const RANG_SKINS = {
  'Curved Boomerang': { c: [0.82, 0.56, 0.26], s: [0.98, 0.93, 0.8] }, 'Twin Boomerangs': { c: [0.86, 0.3, 0.24], s: [1, 1, 1] },
  'Chakram': { c: [0.86, 0.88, 0.94], s: [1, 0.82, 0.3], shape: 'chakram' }, 'Heavy Rang': { c: [0.42, 0.45, 0.5], s: [0.95, 0.72, 0.2] },
  'Seeking Rang': { c: [0.66, 0.32, 0.9], s: [0.95, 0.88, 1], glow: [0.7, 0.4, 1] }, 'Ricochet Rang': { c: [0.94, 0.78, 0.2], s: [0.14, 0.14, 0.14] },
  'Horizon Rang': { c: [0.56, 0.28, 1], s: [0.3, 1, 0.9], glow: [0.6, 0.4, 1] }, 'Blade Ring Nova': { c: [0.2, 0.72, 0.66], s: [1, 1, 1] },
  'Windmill Shuriken': { c: [0.8, 0.84, 0.9], s: [1, 1, 1], shape: 'shuriken' }, 'Trick Shot': { c: [1, 0.82, 0.25], s: [1, 1, 0.85], glow: [1, 0.8, 0.25] },
  lit: { c: [0.23, 0.61, 1], s: [0.85, 0.95, 1], glow: [0.25, 0.6, 1] }, dim: { c: [0.36, 0.38, 0.42], s: [0.5, 0.52, 0.56] },
};
const DEF_SKIN = { c: [0.24, 0.78, 0.66], s: [1, 1, 1] };
/** Draw one boomerang / chakram: spun in its own plane and laid over like a thin slab seen at an angle. */
export function drawRang(rd, x, y, size, spin, skin = DEF_SKIN, alpha = 1, tilt = 0.7) {
  const shape = SHAPES[skin.shape || 'rang'], s = 58 * size, c = Math.cos(spin), sn = Math.sin(spin), M = [c, sn * tilt, -sn, c * tilt, x, y];
  rd.affine(shape, M, -s / 2, -s / 2, s, s, [skin.c[0], skin.c[1], skin.c[2], alpha], null, 0);
  if (!skin.shape) rd.affine(SHAPES.rangS, M, -s / 2, -s / 2, s, s, [skin.s[0], skin.s[1], skin.s[2], alpha], null, 0);
}
/**
 * A thrown boomerang (Velscour's `ret` projectiles): it leaves the hand, bows up and out to `dist`, hangs a breath at the
 * apex, and comes home to wherever the hand now is, bowing the other way. It cuts everything it crosses on the way out
 * and again on the way back. `bounce`: outbound it springs from foe to foe (nearest not yet cut, 6 tiles) and turns for
 * home when the bounces are spent; `home`: it bends toward foes on the way out.
 * o: { owner, x, y, ang, dist, speed, dmg, el, hopts, bow, size, home, bounce, skin, onHit, onCatch, name, fx, tier, power }
 */
export function spawnRang(o) {
  const owner = o.owner, L = loud(owner), col = elemRgb(o.el), size = o.size || 1, skin = o.skin || RANG_SKINS[o.name] || DEF_SKIN, glow = skin.glow || (o.el === 'phys' ? [0.75, 0.95, 0.9] : col);
  const e = { x: o.x, y: o.y, bx: o.x, by: o.y, ang: o.ang || 0, d: 0, D: o.dist || 350, back: false, hold: 0, t: 0, tb: 0, spin: rnd(6), hitSet: new Set(), bounce: o.bounce || 0, hop: null, hopT: 0, bounced: false, r0: 1, rang: true };
  const tr = new Trail(11), sp0 = o.speed || 620, face = Math.cos(e.ang) >= 0 ? 1 : -1, bow = (o.bow ?? 0.16) * e.D * face;
  const hand = () => [owner.x + owner.face * 18, owner.cy - 6];
  const T = tagOf(o, 'proj'), look = T && L === 1 ? rangLook(o, e, T, skin, glow, size, (rd, x, y, sz, spin, tilt) => drawRang(rd, x, y, sz, spin, skin, 1, tilt)) : null;      // the spell-effects look (gfx/spellfx/missile.js): a large blade in a smear disc
  const turn = () => { if (e.back) return; e.back = true; e.hop = null; e.hold = 0.07; e.hitSet.clear(); e.bx = e.x; e.by = e.y; const [hx, hy] = hand(); e.r0 = Math.hypot(hx - e.x, hy - e.y) || 1; if (L === 1 && !look && seen(e.x)) G.parts.add({ shape: 'wave', x: e.x, y: e.y, life: 0.2, size: 10, size2: 70 * size, col: glow, a: 0.6 }); };
  const strike = () => {
    for (const t of G.actors) {
      if (!owner.enemyOf(t) || e.hitSet.has(t) || !(touches(t, e.x, e.y, 24 * size) || touches(t, e.x, e.by, 24 * size))) continue;      // (the bow of its flight never carries it over a foe's head)
      e.hitSet.add(t);
      const q = o.dmg(); hit(owner, t, q.amount, { ...o.hopts, el: o.el, crit: q.crit, dir: e.back ? -face : face, cut: true });
      if (o.onHit) o.onHit(t, e);
      if (e.back) continue;
      if (e.bounce > 0) { e.bounce--; e.bounced = true; const n = nearestFoe(owner, t.x, t.cy, 6 * TILE, e.hitSet); if (n) { e.hop = n; e.hopT = 0; e.bx = e.x; e.by = e.y; } else turn(); }
      else if (e.bounced) turn();
    }
  };
  if (L === 1) flashLight(o.x, o.y, 110, glow, 0.5, 0.12);
  e.upd = (dt) => {
    e.t += dt; e.spin += dt * (e.hold > 0 ? 34 : 24) * face;
    if (owner.dead && !e.back) turn();
    if (e.hold > 0) e.hold -= dt;
    else if (e.back) {                                   // home to the hand, wherever he has gone, through anything
      e.tb += dt; const [hx, hy] = hand(), dx = hx - e.bx, dy = hy - e.by, d = Math.hypot(dx, dy) || 1, sp = Math.min(sp0 * 1.1 * (0.45 + Math.min(1, e.tb * 2.4)), d / dt);
      e.bx += dx / d * sp * dt; e.by += dy / d * sp * dt;
      const v = clamp(1 - d / e.r0, 0, 1), lat = bow * 0.7 * Math.sin(Math.PI * v) * (e.bounced ? 0.3 : 1);
      e.x = e.bx - dy / d * lat * -face; e.y = e.by + Math.abs(dx / d) * lat;
      if (d < 30 || e.tb > 8 || owner.dead) {
        if (!owner.dead && L === 1 && seen(hx)) { G.parts.burst(hx, hy, 5, { shape: 'spark', speed: 180, life: 0.18, size: 18, col: glow, orient: true, drag: 4 }); G.parts.add({ shape: 'ring', x: hx, y: hy, life: 0.14, size: 14, size2: 46, col: glow, a: 0.7 }); }
        if (!owner.dead) { owner.squash = Math.min(owner.squash || 0, -0.05); if (o.onCatch) o.onCatch(e); if (owner.isPlayer) sfxAt('block', owner, 0.25); }
        return false;
      }
    } else if (e.hop) {                                  // a ricochet: straight at the next foe
      e.hopT += dt; const n = e.hop; if (n.dead || e.hopT > 1.2) { const m = nearestFoe(owner, e.x, e.y, 6 * TILE, e.hitSet); if (m && e.hopT <= 1.2) { e.hop = m; } else { turn(); return true; } }
      const dx = e.hop.x - e.x, dy = e.hop.cy - e.y, d = Math.hypot(dx, dy) || 1, sp = sp0 * 1.15;
      e.x += dx / d * sp * dt; e.y += dy / d * sp * dt; e.bx = e.x; e.by = e.y;
    } else {                                             // out along the throw, bowing, slowing into the apex
      if (o.home) { const tg = nearestFoe(owner, e.bx, e.by, 420, e.hitSet); if (tg) { let da = Math.atan2(tg.cy - e.by, tg.x - e.bx) - e.ang; while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU; e.ang += clamp(da, -6 * dt, 6 * dt); } }
      const u = e.d / e.D, sp = sp0 * Math.max(0.28, 1 - 0.78 * u * u), st = sp * dt;
      e.bx += Math.cos(e.ang) * st; e.by += Math.sin(e.ang) * st; e.d += st;
      const lat = -bow * Math.sin(Math.PI * Math.min(1, e.d / e.D));
      e.x = e.bx - Math.sin(e.ang) * lat * face; e.y = e.by + Math.cos(e.ang) * lat * face;
      if (e.d >= e.D || e.bx < 20 || e.bx > G.map.geo.w - 20) turn();
    }
    tr.push(dt, e.x, e.y);
    if (look) { if (seen(e.x)) look.tick(e, dt); }
    else if (L === 1 && G.frame % 3 === 0 && seen(e.x)) G.parts.add({ shape: 'spark', x: e.x, y: e.y, vx: rnd(-90, 90), vy: rnd(-90, 90), life: 0.16, size: 14 * size, col: glow, orient: true, a: 0.7 });
    strike();
    return e.t < 14;
  };
  e.draw = (rd) => {
    const k0 = rd.addK; if (L < 1) rd.addK = k0 * 0.5;
    try {
      if (look) { look.draw(rd, e); return; }
      if (L === 1) { tr.draw(rd, e.x, e.y, 18 * size, glow, 0.5); light(e.x, e.y, 130 * size, glow, 0.4); }
      const s = 58 * size;
      spr(rd, SHAPES.arc, e.x, e.y, s * 1.5, s * 1.05, e.spin * 0.6, [glow[0], glow[1], glow[2], 0.5 * L], 1);       // the whirr of the spin
      spr(rd, SHAPES.arc, e.x, e.y, s * 1.5, s * 1.05, e.spin * 0.6 + Math.PI, [1, 1, 1, 0.3 * L], 1);
      drawRang(rd, e.x, e.y, size, e.spin, skin, 1, 0.62 + 0.3 * Math.abs(Math.sin(e.t * 3.1)));
    } finally { rd.addK = k0; }
  };
  return add(e);
}

// ------------------------------------------------------------------ a projectile with its own look and rules
/**
 * o: { owner, x, y, vx, vy, dmg, el, hopts, range, life, pierce, home (rad/s), homeR, bounce, grav, exp, size, hitR, skip:Set,
 *      onHit(t, e), onTick(e, dt), onEnd(e), draw(rd, e), target, name, fx, tier, power }
 */
export function flyer(o) {
  const owner = o.owner, size = o.size || 1;
  const e = { x: o.x, y: o.y, vx: o.vx, vy: o.vy, dist: 0, t: 0, size, hitSet: o.skip || new Set(), bounce: o.bounce || 0, hits: 0, L: loud(owner), dmgMul: 1 };
  const end = () => { if (o.exp) blast({ owner, x: e.x, y: e.y, r: o.exp, dmg: () => { const q = o.dmg(); q.amount *= 0.6 * e.dmgMul; return q; }, el: o.el, hopts: o.hopts, name: o.name, fx: o.fx, tier: o.tier, power: o.power, m: o.m }); if (o.onEnd) o.onEnd(e); return false; };
  e.upd = (dt) => {
    e.t += dt;
    if (o.home) { const tg = o.target && !o.target.dead && !e.hitSet.has(o.target) ? o.target : nearestFoe(owner, e.x, e.y, o.homeR || 480, e.hitSet); if (tg) { const sp = Math.hypot(e.vx, e.vy), cur = Math.atan2(e.vy, e.vx); let d = Math.atan2(tg.cy - e.y, tg.x - e.x) - cur; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; const na = cur + clamp(d, -o.home * dt, o.home * dt); e.vx = Math.cos(na) * sp; e.vy = Math.sin(na) * sp; } }
    if (o.grav) e.vy += o.grav * dt;
    if (o.onTick) o.onTick(e, dt);
    const sx = e.vx * dt, sy = e.vy * dt; e.x += sx; e.y += sy; e.dist += Math.hypot(sx, sy);
    if (!o.grav && !o.home && e.vy > 0) { const fp = dropTo(G.map.geo, e.x, e.y - 60); if (fp && e.y > fp.y - 14) { e.y = fp.y - 14; e.vy = 0; } }
    for (const t of G.actors) {
      if (!owner.enemyOf(t) || e.hitSet.has(t) || !touches(t, e.x, e.y, (o.hitR || 14) * e.size)) continue;
      e.hitSet.add(t); e.hits++;
      const q = o.dmg(); hit(owner, t, q.amount * e.dmgMul, { ...o.hopts, el: o.el, crit: q.crit, dir: Math.sign(e.vx) || 1 });
      if (o.onHit) o.onHit(t, e);
      if (e.bounce > 0) { e.bounce--; const n = nearestFoe(owner, e.x, e.y, 6 * TILE, e.hitSet); if (n) { const sp = Math.hypot(e.vx, e.vy), a = Math.atan2(n.cy - e.y, n.x - e.x); e.vx = Math.cos(a) * sp; e.vy = Math.sin(a) * sp; e.dist = 0; continue; } }
      if (!o.pierce) return end();
    }
    if (e.dist > (o.range || 620) || (o.life && e.t > o.life)) return end();
    if (e.x < -50 || e.x > G.map.geo.w + 50 || e.y > G.map.geo.h + 100 || e.y < -600) return false;
    if (o.grav && e.vy > 0) { const p = dropTo(G.map.geo, e.x, e.y - 30); if (p && e.y >= p.y) { e.y = p.y - 16; return end(); } }
    return true;
  };
  e.draw = (rd) => { const k0 = rd.addK; if (e.L < 1) rd.addK = k0 * 0.5; try { o.draw(rd, e); } finally { rd.addK = k0; } };
  return add(e);
}

// ------------------------------------------------------------------ the Bard's notes
export const NOTE_TIERS = [[1, 0.93, 0.72], [0.55, 0.9, 1], [0.78, 0.62, 1], [1, 0.56, 0.76], [1, 0.82, 0.3]];
export const glyphShape = (g) => SHAPES['n_' + g] || SHAPES.n_q;
/** Draw a glyph upright at (x, y); s = 1 is about 40 units tall. */
export function drawGlyph(rd, g, x, y, s, col, a = 1, rot = 0) {
  const sh = glyphShape(g), w = 40 * s;
  spr(rd, SHAPES.glow, x, y, w * 1.5, w * 1.5, 0, [col[0], col[1], col[2], 0.4 * a], 1);
  spr(rd, sh, x, y - w * 0.12, w, w, rot, [col[0] * 0.5 + 0.5, col[1] * 0.5 + 0.5, col[2] * 0.5 + 0.5, a], 0);
}
/** Little noteheads thrown off where music lands. */
export function noteBurst(x, y, n, col, glyphs = ['q', 'e', 'e2']) {
  if (!seen(x)) return;
  for (let i = 0; i < n; i++) { const ang = rnd(-Math.PI, 0), sp = rnd(70, 190); G.parts.add({ shape: 'n_' + glyphs[i % glyphs.length], x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 40, g: 160, drag: 1.5, life: rnd(0.5, 0.9), size: rnd(18, 26), size2: 12, col: [col[0] * 0.4 + 0.6, col[1] * 0.4 + 0.6, col[2] * 0.4 + 0.6], add: 0, asp: 1 }); }
  G.parts.add({ shape: 'ring', x, y, life: 0.3, size: 12, size2: 80, col, a: 0.7 });
}
/** A sound ring: an upright ellipse of pressure that swells and thins (sonic skills, chords, the Bard's bass key). */
export function soundRing(x, y, r, col, o = {}) {
  if (!seen(x)) return;
  const n = o.n || 3;
  for (let i = 0; i < n; i++) G.parts.add({ shape: 'ring', x: x + (o.dx || 0) * i, y, vx: o.vx || 0, life: (o.life || 0.4) + i * 0.09, size: r * 0.25, size2: r * (2 - i * 0.35), asp: o.asp || 1, col: i % 2 ? [1, 1, 1] : col, a: (o.a || 0.75) - i * 0.15, front: o.front !== false });
}
/** A cosmetic note that flies from one point to another and bursts (the cast flights of the Bard's non-projectile skills). */
export function glyphFly(o) {
  const e = { t: -(o.delay || 0) }, dur = o.dur || 0.4, col = o.col || NOTE_TIERS[0], tr = new Trail(7, 1 / 50);
  const at = (u) => { const k = o.ease ? 1 - (1 - u) * (1 - u) : u; return [o.x0 + (o.x1 - o.x0) * k, o.y0 + (o.y1 - o.y0) * k - (o.arc || 0) * Math.sin(Math.PI * u)]; };
  e.upd = (dt) => { e.t += dt; if (e.t < 0) return true; const u = Math.min(1, e.t / dur), [x, y] = at(u); tr.push(dt, x, y); if (e.t >= dur) { if (o.burst) noteBurst(x, y, o.burst, col, [o.glyph]); if (o.onEnd) o.onEnd(x, y); return false; } return true; };
  e.draw = (rd) => { if (e.t < 0) return; const u = Math.min(1, e.t / dur), [x, y] = at(u); tr.draw(rd, x, y, 16 * (o.s || 1), col, 0.55, 'staff'); drawGlyph(rd, o.glyph, x, y, o.s || 1, col, Math.min(1, (1 - u) * 4 + 0.3)); };
  return add(e);
}
/**
 * A note projectile: the glyph rides upright on a wavy five-line staff it draws behind it.
 * o: flyer's fields + { glyph, tierCol, cresc (grows and hits harder as it flies), wavy }
 */
export function noteProj(o) {
  const col = o.tierCol || NOTE_TIERS[0], tr = new Trail(12, 1 / 45), seed = rnd(TAU), s0 = o.size || 1;
  return flyer({ ...o, hitR: 16,
    onTick(e, dt) {
      if (o.cresc) { const k = Math.min(1, e.t / 0.9); e.size = s0 * (1 + 0.8 * k); e.dmgMul = 1 + 0.9 * k; }
      tr.push(dt, e.x, e.y + Math.sin(e.t * 9 + seed) * 5);
      if (e.L === 1 && G.frame % 7 === 0 && seen(e.x)) G.parts.add({ shape: 'mote', x: e.x + rnd(-8, 8), y: e.y + rnd(-10, 10), vy: -20, life: 0.4, size: rnd(6, 11), size2: 1, col });
      if (o.onTick) o.onTick(e, dt);
    },
    onHit(t, e) { if (e.L === 1 && Math.random() < 0.7) noteBurst(t.x, t.cy - 10, 2, col, [o.glyph]); if (o.onHit) o.onHit(t, e); },
    onEnd(e) { if (e.L === 1) noteBurst(e.x, e.y, 2, col, [o.glyph]); if (o.onEnd) o.onEnd(e); },
    draw(rd, e) {
      const by = e.y + Math.sin(e.t * 9 + seed) * 5;
      if (e.L === 1) { tr.draw(rd, e.x, by, 20 * Math.min(1.6, e.size), col, 0.75, 'staff'); light(e.x, by, 110 * e.size, col, 0.4); }
      drawGlyph(rd, o.glyph, e.x, by, 1.05 * e.size, col, 1, Math.sin(e.t * 7 + seed) * 0.12);
    } });
}

// ------------------------------------------------------------------ a saw that rolls along the ground
/** o: { owner, x, y, dir, speed, range, r, dmg, el, hopts, size, name, fx, tier, power } (Buzzsaw, Razor Ring Fissure) */
export function saw(o) {
  const owner = o.owner, L = loud(owner), size = o.size || 1, r = o.r || 46, col = elemRgb(o.el), last = new Map();
  const e = { x: o.x, y: o.y, d: 0, t: 0, back: false };
  const T = tagOf(o, 'proj'), look = T && L === 1 ? sawLook(o, e, T) : null;
  e.upd = (dt) => {
    e.t += dt; const st = (o.speed || 520) * dt; e.x += o.dir * st; e.d += st;
    const p = dropTo(G.map.geo, e.x, e.y - 30); if (!p || Math.abs(p.y - e.y) > 70 || e.x < 30 || e.x > G.map.geo.w - 30) return false; e.y = p.y;
    for (const t of G.actors) { if (!owner.enemyOf(t) || !touches(t, e.x, e.y - r * 0.6, r)) continue; if (G.time - (last.get(t) || -9) < 0.25) continue; last.set(t, G.time); const q = o.dmg(); hit(owner, t, q.amount, { ...o.hopts, el: o.el, crit: q.crit, dir: o.dir, kb: 0.25, cut: true }); }
    if (look) { if (G.frame % 2 === 0 && seen(e.x)) look.tick(e, dt); }
    else if (L === 1 && G.frame % 2 === 0 && seen(e.x)) { G.parts.add({ shape: 'spark', x: e.x - o.dir * r * 0.5, y: e.y - 4, vx: -o.dir * rnd(140, 380), vy: -rnd(120, 420), g: 1200, life: 0.3, size: rnd(14, 24), col: [1, 0.85, 0.5], orient: true }); if (G.frame % 6 === 0) G.parts.add({ shape: 'smoke', x: e.x - o.dir * r * 0.4, y: e.y - 4, vx: -o.dir * 40, vy: -30, life: 0.5, size: 16, size2: 46, col: [0.42, 0.38, 0.34], add: 0, a: 0.4, front: false }); }
    return e.d < (o.range || 500);
  };
  e.draw = (rd) => {
    const s = r * 1.8 * size, y = e.y - s * 0.42, fade = Math.min(1, e.t * 10, ((o.range || 500) - e.d) / 60 + 0.2);
    if (look) { look.draw(rd, e, s, y, fade); return; }
    if (L === 1) light(e.x, e.y, s * 1.2, [1, 0.7, 0.4], 0.25 * fade);
    spr(rd, SHAPES.saw, e.x, y, s, s, e.t * 26 * o.dir, [0.6, 0.64, 0.72, fade], 0);
    spr(rd, SHAPES.arc, e.x, y, s * 1.12, s * 1.12, e.t * 30 * o.dir, [1, 0.9, 0.7, 0.35 * fade * L], 1);
    spr(rd, SHAPES.glow, e.x - o.dir * s * 0.2, e.y - 4, s * 0.9, 16, 0, [1, 0.8, 0.4, 0.6 * fade * L], 1);
  };
  return add(e);
}

// ------------------------------------------------------------------ things that fall from the sky
/**
 * A shape falls (slanted, easing in) onto a point, then onLand(x, y). The art points up, so `point` turns it to lead with
 * its tip; `spin` tumbles it instead.
 * o: { owner, shape, x, y, dx, h, dur, w, hh, col, add, spin, point, trail (element), delay, onLand, glow,
 *   hold: seconds it stays stuck where it landed (fading out over the last third), model(rd, x, y, rot, hh, alpha) }
 */
export function drop(o) {
  const e = { t: -(o.delay || 0) }, dur = o.dur || 0.45, H = o.h ?? 520, dx = o.dx || 0, col = o.col || [1, 1, 1], L = o.owner ? loud(o.owner) : 1, tr = new Trail(8, 1 / 60);
  const rot0 = Math.atan2(H, -dx) + Math.PI / 2;      // tip first along the fall
  const at = () => { const k = Math.min(1, Math.max(0, e.t) / dur), q = k * k; return [o.x + dx * (1 - q), o.y - H * (1 - q), k]; };
  e.upd = (dt) => {
    e.t += dt; if (e.t < 0) return true; const [x, y] = at(); tr.push(dt, x, y);
    if (o.trail && L === 1 && G.frame % 2 === 0 && seen(x)) G.parts.add({ shape: o.trail === 'fire' ? 'flame' : 'glow', x: x + rnd(-8, 8), y: y + rnd(-8, 8), vy: -rnd(20, 80), life: 0.35, size: (o.w || 40) * 0.55, size2: 6, asp: o.trail === 'fire' ? 1.4 : 1, col: o.trail === 'fire' ? [1, rnd(0.35, 0.7), 0.08] : elemRgb(o.trail) });
    if (e.t >= dur && !e.landed) { e.landed = true; if (o.onLand) o.onLand(o.x, o.y); }
    return e.t < dur + (o.hold || 0);
  };
  e.draw = (rd) => {
    if (e.t < 0) return; const [x, y, k] = at(), g = o.glow || col, w = o.w || 40, hh = o.hh || w * 2, held = Math.max(0, e.t - dur), al = o.hold ? Math.min(1, (o.hold - held) / (o.hold / 3)) : 1;
    if (L === 1 && !held) { tr.draw(rd, x, y, w * 0.7, g, 0.5); light(x, y, w * 3, g, 0.5); }
    spr(rd, SHAPES.shadow, o.x, o.y - 2, w * (0.6 + k), 14, 0, [1, 1, 1, 0.5 * k * al], 0);
    spr(rd, SHAPES.glow, x, y, w * 2.2, w * 2.2, 0, [g[0], g[1], g[2], 0.45 * L * al * (held ? 0.5 : 1)], 1);
    // a falling rock is a real 3D boulder, tumbling (gfx/fx3d.js); the painted shape is the fallback
    if (o.shape === 'rock' && L === 1 && drawMesh(rd, 'meteor', x, y, { scale: w * 0.6, rot: [e.t * 5, e.t * 3.2, e.t * 1.7], ember: 1, glow: 0.6 })) return;
    if (o.model && L === 1 && o.model(rd, x, y, o.spin ? Math.min(e.t, dur) * o.spin : rot0, hh, al)) return;      // a 3D model of its own (a hero's weapon)
    spr(rd, SHAPES[o.shape], x, y, w, hh, o.spin ? Math.min(e.t, dur) * o.spin : (o.point === false ? 0 : rot0), [col[0], col[1], col[2], al], o.add || 0);
  };
  return add(e);
}
/** A blade that stabs up out of the ground under a foe and sinks back (the Rogue's ground blades: her 3D dagger, gfx/machines3d.js). */
export function spike(o) {
  const e = { t: -(o.delay || 0), done: false }, col = o.col || [1, 0.3, 0.35], w = o.w || 26, H = o.h || 110;
  e.upd = (dt) => { e.t += dt; if (!e.done && e.t >= 0.06) { e.done = true; if (o.onLand) o.onLand(o.x, o.y); } return e.t < 0.6; };
  e.draw = (rd) => { if (e.t < 0) return; const u = e.t / 0.6, k = u < 0.15 ? u / 0.15 : 1 - Math.max(0, u - 0.5) / 0.5, h = H * k; spr(rd, SHAPES.glow, o.x, o.y - 6, w * 3, 20, 0, [col[0], col[1], col[2], 0.6 * k], 1); if (h > 3 && drawSteel(rd, 'dagger', o.x, o.y + 4 - h + H * 0.525, { len: H * 1.05, ang: -Math.PI / 2, roll: o.x * 0.37, pitch: 0.2, floor: h - H * 0.525, glow: [col[0] * 0.25, col[1] * 0.25, col[2] * 0.25] })) return; spr(rd, SHAPES.blade, o.x, o.y - h * 0.5 + 6, w, Math.max(4, h), 0, [col[0] * 0.5 + 0.5, col[1] * 0.5 + 0.5, col[2] * 0.5 + 0.5, Math.min(1, k * 2)], 0); };
  return add(e);
}

/** A row of blades stabbing up across [x - hw, x + hw] on the floor at gy and sinking back (Velscour's GroundBlades: the Rogue's
 *  Fangs of the Earth, Death from Above's landing), the middle first. o: { n, h (the tallest), spread (s), col } */
export function groundBlades(x, gy, hw, o = {}) {
  const n = o.n || 9, H = o.h || 80, sp = o.spread ?? 0.22;
  for (let i = 0; i < n; i++) { const u = n > 1 ? (i / (n - 1)) * 2 - 1 : 0, bx = x + u * hw + rnd(-10, 10), p = dropTo(G.map.geo, bx, gy - 30); if (!p || Math.abs(p.y - gy) > 40) continue; spike({ x: bx, y: p.y, delay: Math.abs(u) * sp + rnd(0, 0.04), h: H * (1 - 0.35 * Math.abs(u)) * rnd(0.8, 1.15), w: 18, col: o.col }); }
}
/**
 * The Ninja's caltrops: a handful thrown from his hand in little arcs, tumbling, to lie spread across the ground while
 * the zone lasts (Velscour's three.js caltrops, gfx/machines3d.js; a glint of a shard where 3D cannot draw).
 * o: { owner, x0, y0 (the hand), x, y (the ground), rx, dur, n }
 */
export function caltrops(o) {
  const L = o.owner ? loud(o.owner) : 1; if (L !== 1) return null;
  const n = o.n || 6, dur = o.dur || 5, c = [];
  for (let i = 0; i < n; i++) { const x = o.x + (n > 1 ? (i / (n - 1) * 2 - 1) : 0) * o.rx * 0.8 + rnd(-14, 14), p = dropTo(G.map.geo, x, o.y - 60); c.push({ x, y: (p && Math.abs(p.y - o.y) < 90 ? p.y : o.y) - 5, at: rnd(0, 0.2), fly: rnd(0.22, 0.4), seed: rnd(6), s: rnd(0.85, 1.15) }); }
  const e = { t: 0 };
  e.upd = (dt) => (e.t += dt) < dur;
  e.draw = (rd) => {
    const fade = Math.min(1, (dur - e.t) * 2);
    for (const q of c) {
      if (e.t < q.at) continue; const u = Math.min(1, (e.t - q.at) / q.fly), x = o.x0 + (q.x - o.x0) * u, y = o.y0 + (q.y - o.y0) * u - 90 * 4 * u * (1 - u);
      if (!drawSteel(rd, 'caltrop', x, y, { len: 26 * q.s, spin: u < 1 ? q.seed + (e.t - q.at) * 16 : q.seed + q.fly * 16, alpha: fade })) spr(rd, SHAPES.shard, x, y, 12, 12, q.seed, [0.67, 0.7, 0.75, fade], 0);
    }
  };
  return add(e);
}

// ------------------------------------------------------------------ things that circle the hero in their own shape
const ORB_LOOK = {
  rang: (rd, x, y, t, i, s) => drawRang(rd, x, y, 0.8 * s, t * 20 + i, RANG_SKINS['Blade Ring Nova']),
  chakram: (rd, x, y, t, i, s) => drawRang(rd, x, y, 0.85 * s, t * 20 + i, RANG_SKINS.Chakram),
  shuriken: (rd, x, y, t, i, s) => drawSteel(rd, 'shuriken', x, y, { len: 50 * s, spin: t * 22 + i }) || drawRang(rd, x, y, 0.8 * s, t * 22 + i, RANG_SKINS['Windmill Shuriken']),
  // the Lancer's shields: his 3D models (gfx/shields3d.js), facing out from the ring (front on the near side, back on the far)
  tshield: (rd, x, y, t, i, s, col, z, ang, o) => drawShield3D(rd, shieldVariant(o && o.skName), x, y, { k: 1.15 * s, yaw: Math.PI / 2 - ang, tilt: 0.15 })
    || spr(rd, SHAPES.shield, x, y, 44 * s * (0.55 + 0.45 * Math.abs(z)), 52 * s, 0, [0.8 + 0.2 * col[0], 0.8 + 0.2 * col[1], 0.85 + 0.15 * col[2], 1], 0),
  // the Rogue's daggers and the Ninja's stars: Velscour's steel in 3D (gfx/machines3d.js), point leading round the ring
  dagger3: (rd, x, y, t, i, s, col, z, ang) => drawSteel(rd, 'dagger', x, y, { len: 56 * s, ang: ang + Math.PI / 2, roll: t * 5 + i, pitch: 0.3 })
    || spr(rd, SHAPES.blade, x, y, 12 * s, 52 * s, ang + Math.PI, [1, 0.9, 0.9, 1], 0),
  // Wyrm Coil: small ember wyrms in 3D banking round her (they turn through the viewer at the ends of the ring)
  dragon: (rd, x, y, t, i, s, col, z, ang) => drawCoilWyrm(rd, x, y - 6, { k: 62 * s, face: -Math.sin(ang), roll: 0.45 * Math.cos(ang), t: t * 2 + i * 0.4 })
    || spr(rd, SHAPES.flame, x, y, 30 * s, 44 * s, 0, [1, 0.55, 0.15, 1], 1),
  blade: (rd, x, y, t, i, s, col, z, ang) => spr(rd, SHAPES.blade, x, y, 14 * s, 62 * s, t * 9 + i, [0.9, 0.95, 1, 1], 0),
  spear: (rd, x, y, t, i, s, col, z, ang) => spr(rd, SHAPES.lance, x, y, 84 * s, 11 * s, -Math.PI / 2, [0.9, 0.95, 1, 1], 0),
  // the Paladin's Blessed Hammers: the 3D hammer (gfx/meshes3d.js), tumbling end over end, its crosses lit
  hammer: (rd, x, y, t, i, s) => drawMesh(rd, 'hammer', x, y, { k: 2.3 * s, yaw: 0.35, tilt: 0.2, rot: [0, 0, -(t * 10 + i)], glow: [1, 0.85, 0.4] })
    || spr(rd, SHAPES.hammer, x, y, 40 * s, 54 * s, t * 10 + i, [1, 0.9, 0.55, 1], 0),
};
export const hasOrbLook = (fx) => !!ORB_LOOK[fx] || /^n_/.test(fx);
/**
 * Orbiters with a shape of their own (rangs, chakrams, tower shields, daggers, hammers; the Bard's notes ride a ring-shaped
 * staff). Same rules as effects.orbit: each one hits a foe it touches at most every 0.33 s.
 * o: { owner, n, dur, radius, grow, speed, dmg, el, hopts, fx, size, glyph, tierCol, name, tier, power }; returns the effect (set .dead to end it).
 */
export function orbiters(o) {
  const col = o.tierCol || elemRgb(o.el), e = { t: 0, last: new Map(), dead: false }, note = /^n_/.test(o.fx), look = ORB_LOOK[o.fx], sz = o.size || 1, w = o.speed || 4.2;
  const SQ = o.fx === 'tshield' ? 0.3 : 0.5;      // the Lancer's shield ring lies flatter (seen from a little above)
  const R = () => (o.radius * Math.min(1, e.t / 0.25)) + (o.grow || 0) * e.t;
  const pos = (i) => { const a = o.owner, ang = e.t * w + i * TAU / o.n, r = R(); return [a.x + Math.cos(ang) * r, a.cy + Math.sin(ang) * r * SQ, Math.sin(ang), ang]; };
  e.upd = (dt) => {
    if (o.owner.dead || e.dead) return false; e.t += dt;
    for (let i = 0; i < o.n; i++) { const [x, y] = pos(i); for (const t of G.actors) { if (!o.owner.enemyOf(t) || !touches(t, x, y, 26 * sz)) continue; if (G.time - (e.last.get(t) || -9) < 0.33) continue; e.last.set(t, G.time); const q = o.dmg(); hit(o.owner, t, q.amount, { ...o.hopts, el: o.el, crit: q.crit, kb: 0.3, cut: !note }); if (note && loud(o.owner) === 1) noteBurst(t.x, t.cy, 1, col, [o.glyph]); } }
    return e.t < o.dur;
  };
  // the ring is a real circle round him: the far half (z < 0, up the screen) is drawn in the `mid` layer behind the fighters,
  // the near half over them, so a shield passes behind his back and comes round in front of him
  const half = (near) => (rd) => {
    const fade = Math.min(1, (o.dur - e.t) * 3), L = loud(o.owner), a = o.owner, r = R();
    if (note && near) for (let k = 0; k < 24; k++) { const a0 = k / 24 * TAU + e.t * 0.8, a1 = (k + 1) / 24 * TAU + e.t * 0.8; seg(rd, a.x + Math.cos(a0) * r, a.cy + Math.sin(a0) * r * SQ, a.x + Math.cos(a1) * r, a.cy + Math.sin(a1) * r * SQ, 16, col, 0.5 * fade * L, 'staff'); }
    // farthest first, so a nearer shield covers the one behind it
    const ord = []; for (let i = 0; i < o.n; i++) { const p = pos(i); if ((p[2] >= 0) === near) ord.push([i, ...p]); }
    ord.sort((p, q) => p[3] - q[3]);
    for (const [i, x, y, z, ang] of ord) {
      const dim = near ? 1 : 0.7;
      spr(rd, SHAPES.glow, x, y, 50 * sz, 50 * sz, 0, [col[0], col[1], col[2], 0.45 * fade * L * dim], 1);
      if (note) drawGlyph(rd, o.glyph, x, y, 0.95 * sz, col, fade);
      else { spr(rd, SHAPES.arc, x, y, 54 * sz, 40 * sz, e.t * 12 + i, [col[0], col[1], col[2], 0.4 * fade * L * dim], 1); look(rd, x, y, e.t, i, sz * (0.86 + 0.14 * z), col, z, ang, o); }
      if (L === 1 && i < 4) light(x, y, 100, col, 0.35 * fade);
    }
  };
  e.draw = half(true);
  add({ mid: true, upd: () => !o.owner.dead && !e.dead && e.t < o.dur, draw: half(false) });
  return add(e);
}
