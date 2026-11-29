// Effect primitives shared by hero skills, summons and monsters: projectiles, blasts,
// ground zones, beams, chains, orbiters. Each effect is { upd(dt) -> alive?, draw(rd) }.
import { G, rnd, clamp } from '../state.js';
import { SHAPES, fxQ } from '../gfx/fx.js';
import { hit, heal, elemRgb, elemCore, sfxAt } from './combat.js';
import { dropTo } from './body.js';
import { light, flashLight, pulse } from '../gfx/light.js';
import { tagOf, find, keep, fxHit, fxSwing, fxFlash, fxPillar, fxPuff } from '../gfx/spellfx/spellfx.js';
import '../gfx/spellfx/all.js';
// Looks: every primitive below asks the spell-effects registry (gfx/spellfx/spellfx.js) for its look first and
// draws its old plain one only when nothing answers (effects off in Settings, or a bystander's quiet spell).

const TAU = Math.PI * 2;
export const foes = (a) => { const out = []; for (const o of G.actors) if (a.enemyOf(o)) out.push(o); return out; };
export const friends = (a, r = 700) => { const out = []; for (const o of G.actors) if (!o.dead && o.team === a.team && (o.kind === 'hero' || o.kind === 'summon') && Math.abs(o.x - a.x) < r && Math.abs(o.y - a.y) < r * 0.6) out.push(o); return out; };
/** Enemies whose body overlaps an ellipse. */
export function inEllipse(a, x, y, rx, ry, max = 99) {
  const out = [];
  for (const o of G.actors) {
    if (!a.enemyOf(o)) continue;
    const dx = Math.max(0, Math.abs(o.x - x) - o.w * 0.5) / rx, dy = Math.max(0, Math.abs(o.cy - y) - o.h * 0.5) / ry;
    if (dx * dx + dy * dy <= 1) { o._d = Math.abs(o.x - x); out.push(o); }
  }
  if (out.length > max) { out.sort((p, q) => p._d - q._d); out.length = max; }
  return out;
}
export function inBox(a, x1, x2, y1, y2, max = 99) {
  const out = []; if (x1 > x2) { const t = x1; x1 = x2; x2 = t; }
  for (const o of G.actors) { if (!a.enemyOf(o)) continue; if (o.x + o.w * 0.5 >= x1 && o.x - o.w * 0.5 <= x2 && o.y >= y1 && o.y - o.h <= y2) { o._d = Math.abs(o.x - a.x); out.push(o); } }
  if (out.length > max) { out.sort((p, q) => p._d - q._d); out.length = max; }
  return out;
}
export function nearestFoe(a, x, y, range, skip, yTol = 1e9) {
  let best = null, bd = range;
  for (const o of G.actors) { if (!a.enemyOf(o) || (skip && skip.has(o))) continue; if (Math.abs(o.cy - y) > yTol) continue; const d = Math.hypot(o.x - x, (o.cy - y) * 1.6); if (d < bd) { bd = d; best = o; } }
  return best;
}
const add = (e) => { G.effects.push(e); return keep(e); };
/** How loudly an effect is drawn: yours, your party's and the monsters' at full strength, bystanders' quietly. */
export const loud = (o) => { const r = o && (o.owner || o); return !r || r.kind === 'mob' || r.isPlayer || r.inParty && !G.bossFight && !(G.map.instance && G.map.instance.raid) ? 1 : G.bossFight ? 0.3 : 0.38; };
// (in a boss fight only your own spells and the monsters' are drawn at full strength: the boss and its warnings must read)

// ------------------------------------------------------------------ element dressing
const KIND_OF = (el) => (el === 'fire' ? 'fire' : el === 'cold' ? 'cold' : el === 'light' ? 'light' : el === 'poison' || el === 'acid' ? 'tox' : el === 'shadow' || el === 'blood' ? 'dark' : el === 'holy' ? 'holy' : el === 'phys' ? 'phys' : 'arc');
/** What a spell leaves behind it as it flies. */
export function elemTrail(el, x, y, s = 1, vx = 0, vy = 0) {
  const P = G.parts, col = elemRgb(el), core = elemCore(el), k = KIND_OF(el);
  if (k === 'fire') { P.add({ shape: 'flame', x: x + rnd(-5, 5) * s, y: y + rnd(-5, 5) * s, vx: -vx * 0.12 + rnd(-20, 20), vy: -rnd(30, 90), life: rnd(0.22, 0.4), size: rnd(16, 26) * s, size2: 4, asp: 1.5, col: [1, rnd(0.35, 0.7), 0.08], rot: rnd(-0.4, 0.4) }); if (Math.random() < 0.5) P.add({ shape: 'dot', x, y, vx: rnd(-60, 60), vy: rnd(-90, 20), g: 260, life: rnd(0.4, 0.8), size: rnd(2, 4), col: [1, 0.8, 0.3] }); if (Math.random() < 0.25) P.add({ shape: 'smoke', x, y, vy: -40, life: 0.7, size: 18 * s, size2: 46 * s, col: [0.1, 0.08, 0.08], add: 0, a: 0.35 }); }
  else if (k === 'cold') { P.add({ shape: 'glow', x, y, life: 0.3, size: 16 * s, size2: 3, col, a: 0.7 }); if (Math.random() < 0.6) P.add({ shape: 'shard', x: x + rnd(-6, 6), y: y + rnd(-6, 6), vx: rnd(-40, 40), vy: rnd(-20, 60), g: 200, life: rnd(0.3, 0.6), size: rnd(4, 8), col: core, add: 0.4, spin: rnd(-8, 8) }); if (Math.random() < 0.3) P.add({ shape: 'smoke', x, y, life: 0.6, size: 14, size2: 40, col: [0.6, 0.8, 1], a: 0.18 }); }
  else if (k === 'light') { P.add({ shape: 'zap', x, y, life: 0.09, size: rnd(40, 70) * s, asp: 0.25, col: Math.random() < 0.5 ? core : col, rot: rnd(0, 6.28) }); P.add({ shape: 'glow', x, y, life: 0.15, size: 22 * s, size2: 4, col }); }
  else if (k === 'tox') { P.add({ shape: 'glow', x, y, life: 0.3, size: 14 * s, size2: 3, col, a: 0.7 }); if (Math.random() < 0.6) P.add({ shape: 'dot', x, y, vx: rnd(-30, 30), vy: rnd(0, 60), g: 500, life: 0.6, size: rnd(3, 6), col, add: 0.5 }); }
  else if (k === 'dark') { P.add({ shape: 'smoke', x: x + rnd(-4, 4), y: y + rnd(-4, 4), vx: -vx * 0.1, vy: -vy * 0.1 - 20, life: 0.45, size: 16 * s, size2: 40 * s, col: [col[0] * 0.5, col[1] * 0.3, col[2] * 0.6], add: 0.35, a: 0.6 }); P.add({ shape: 'glow', x, y, life: 0.2, size: 12 * s, size2: 2, col }); }
  else if (k === 'holy') { P.add({ shape: 'glow', x, y, life: 0.28, size: 16 * s, size2: 3, col, a: 0.8 }); if (Math.random() < 0.5) P.add({ shape: 'star', x: x + rnd(-8, 8), y: y + rnd(-8, 8), vy: -30, life: 0.45, size: rnd(6, 13), size2: 1, col: core, spin: rnd(-5, 5) }); }
  else if (k === 'arc') { P.add({ shape: 'glow', x, y, life: 0.3, size: 15 * s, size2: 2, col, a: 0.8 }); if (Math.random() < 0.5) P.add({ shape: 'star', x: x + rnd(-10, 10), y: y + rnd(-10, 10), life: 0.35, size: rnd(5, 10), size2: 1, col: core, spin: 6 }); }
  else P.add({ shape: 'glow', x, y, life: 0.2, size: 10 * s, size2: 2, col, a: 0.5 });
}
/** What a spell does where it lands. */
export function elemBurst(el, x, y, r, big) {
  const P = G.parts, col = elemRgb(el), core = elemCore(el), k = KIND_OF(el), n = big ? 1.6 : 1;
  if (k === 'fire') { for (let i = 0; i < 9 * n; i++) P.add({ shape: 'flame', x: x + rnd(-r, r) * 0.6, y: y + rnd(-r, r) * 0.25, vy: -rnd(120, 340), vx: rnd(-80, 80), life: rnd(0.3, 0.65), size: rnd(26, 52), size2: 6, asp: 1.5, col: [1, rnd(0.3, 0.7), 0.06] }); P.burst(x, y, 10 * n, { shape: 'dot', speed: r * 3.4, life: 0.8, size: 4, col: [1, 0.75, 0.25], g: 500 }); for (let i = 0; i < 3 * n; i++) P.add({ shape: 'smoke', x: x + rnd(-r, r) * 0.5, y, vy: -rnd(40, 90), life: 1.1, size: 40, size2: 110, col: [0.09, 0.07, 0.07], add: 0, a: 0.5, front: false }); }
  else if (k === 'cold') { P.burst(x, y, 12 * n, { shape: 'shard', speed: r * 3.2, life: 0.55, size: 11, col: core, add: 0.35, g: 500, spin: 9 }); for (let i = 0; i < 4 * n; i++) P.add({ shape: 'smoke', x: x + rnd(-r, r) * 0.6, y: y + rnd(-10, 10), vx: rnd(-50, 50), life: 0.9, size: 30, size2: 90, col: [0.6, 0.82, 1], a: 0.22 }); }
  else if (k === 'light') { for (let i = 0; i < 7 * n; i++) P.add({ shape: 'zap', x, y, life: rnd(0.08, 0.2), size: r * rnd(1.2, 2.2), asp: 0.25, col: i % 2 ? core : col, rot: rnd(0, 6.28) }); P.burst(x, y, 8, { shape: 'spark', speed: r * 4, life: 0.25, size: 26, col: core, orient: true }); }
  else if (k === 'tox') { P.burst(x, y, 12 * n, { shape: 'dot', speed: r * 2.6, life: 0.7, size: 6, col, g: 700, add: 0.5 }); for (let i = 0; i < 4 * n; i++) P.add({ shape: 'smoke', x: x + rnd(-r, r) * 0.5, y, vy: -30, life: 1.2, size: 30, size2: 100, col: [col[0] * 0.5, col[1] * 0.6, col[2] * 0.3], add: 0.2, a: 0.4 }); }
  else if (k === 'dark') { for (let i = 0; i < 6 * n; i++) P.add({ shape: 'smoke', x: x + rnd(-r, r) * 0.5, y: y + rnd(-r, r) * 0.3, vx: rnd(-60, 60), vy: -rnd(20, 80), life: 0.9, size: 30, size2: 90, col: [col[0] * 0.45, col[1] * 0.25, col[2] * 0.55], add: 0.3, a: 0.6 }); P.burst(x, y, 4 * n, { shape: 'skull', speed: 70, life: 0.8, size: 15, col, add: 0.3, g: -80 }); }
  else if (k === 'holy') { P.burst(x, y, 10 * n, { shape: 'star', speed: r * 2.6, life: 0.6, size: 15, col: core, spin: 6, drag: 2 }); G.parts.add({ shape: 'pillar', x, y: y - 120, life: 0.35, size: 46, asp: 6, col, a: 0.7 }); }
  else if (k === 'arc') { P.burst(x, y, 10 * n, { shape: 'star', speed: r * 2.8, life: 0.5, size: 12, col: core, spin: 8, drag: 2.5 }); P.burst(x, y, 6, { shape: 'spark', speed: r * 3.6, life: 0.3, size: 28, col, orient: true }); }
}

/** Where a blow lands: a hot flash, sparks thrown along the blow, the element's own debris, a little light.
 *  k = loudness (1 for your side and bosses, less for bystanders); crits add a shockwave ring. */
export function impactFx(el, tgt, src, crit, k = 1) {
  if (fxHit(el, tgt, src, crit, k)) return;
  const P = G.parts, col = elemRgb(el), core = elemCore(el), kind = KIND_OF(el), x = tgt.x + (src ? Math.sign(src.x - tgt.x) * tgt.w * 0.22 : 0), y = tgt.cy - tgt.h * 0.08;
  const dir = src ? (src.x > tgt.x ? Math.PI : 0) : -Math.PI / 2, n = (crit ? 1.7 : 1) * k;
  // the flash: a white-hot star over a glow of the element, for a few frames
  P.add({ shape: 'star', x, y, life: crit ? 0.14 : 0.09, size: crit ? 74 : 46, size2: crit ? 110 : 60, col: core, rot: Math.random() * 3, a: k });
  P.add({ shape: 'glow', x, y, life: 0.14, size: crit ? 120 : 70, size2: 20, col, a: 0.8 * k });
  P.burst(x, y, 5 * n, { shape: 'spark', speed: 330, life: 0.24, size: 26, col: core, orient: true, drag: 4, dir, arc: 2.2 });
  if (kind === 'fire') { P.burst(x, y, 5 * n, { shape: 'dot', speed: 220, life: 0.7, size: 4, col: [1, 0.72, 0.25], g: 420, dir: -Math.PI / 2, arc: 2.6, flick: 0.5 }); P.burst(x, y - 6, 2 * n, { shape: 'flame', speed: 70, life: 0.32, size: 26, size2: 6, asp: 1.5, col: [1, 0.5, 0.08], dir: -Math.PI / 2, arc: 1 }); }
  else if (kind === 'cold') { P.burst(x, y, 5 * n, { shape: 'shard', speed: 240, life: 0.5, size: 10, col: core, add: 0.4, g: 600, spin: 10, dir, arc: 2.4, floor: tgt.y }); P.add({ shape: 'smoke', x, y, life: 0.6, size: 30, size2: 80, col: [0.65, 0.85, 1], a: 0.25 * k }); }
  else if (kind === 'light') { for (let i = 0; i < 2 * n; i++) P.add({ shape: 'zap', x: x + rnd(-10, 10), y: y + rnd(-14, 14), life: rnd(0.06, 0.13), size: rnd(46, 80), asp: 0.25, col: i % 2 ? core : col, rot: rnd(0, 6.28), a: k }); }
  else if (kind === 'tox') { P.burst(x, y, 5 * n, { shape: 'dot', speed: 160, life: 0.7, size: 5, col, g: 800, add: 0.5, floor: tgt.y, dir: -Math.PI / 2, arc: 2.6 }); }
  else if (kind === 'dark') { P.burst(x, y, 3 * n, { shape: 'wisp', speed: 60, life: 0.7, size: 26, size2: 40, col: [col[0] * 0.7, col[1] * 0.4, col[2] * 0.8], add: 0.6, g: -60, a: 0.8 }); }
  else if (kind === 'holy') { P.burst(x, y, 4 * n, { shape: 'mote', speed: 150, life: 0.6, size: 14, col: core, drag: 3, g: -80 }); }
  else if (kind === 'arc') { P.burst(x, y, 4 * n, { shape: 'star', speed: 170, life: 0.45, size: 11, col: core, spin: 9, drag: 3 }); }
  else if (tgt.kind === 'mob') {      // a physical blow: blood or bone chips, thrown down and away
    const und = tgt.def && tgt.def.undead;
    P.burst(x, y, (und ? 4 : 5) * n, { shape: und ? 'shard' : 'dot', speed: 230, life: 0.6, size: und ? 7 : 5, col: und ? [0.86, 0.82, 0.7] : [0.62, 0.04, 0.05], g: 1000, add: 0, floor: tgt.y, dir, arc: 1.8, spin: und ? 12 : 0 });
  }
  if (crit) { P.add({ shape: 'wave', x, y, life: 0.26, size: 30, size2: 170, asp: 1, col: core, a: 0.85 * k }); }
  if (k >= 1) flashLight(x, y, crit ? 260 : 170, col, crit ? 0.9 : 0.55, crit ? 0.22 : 0.14);
}
/** A blocked blow: a ring of sparks off the shield and a ping of pale light. */
export function blockFx(tgt, src) {
  const f = src ? Math.sign(src.x - tgt.x) || tgt.face : tgt.face, x = tgt.x + f * tgt.w * 0.45, y = tgt.cy - 6;
  G.parts.burst(x, y, 8, { shape: 'spark', speed: 300, life: 0.22, size: 24, col: [1, 0.92, 0.7], orient: true, drag: 4, dir: f > 0 ? 0 : Math.PI, arc: 2.4 });
  G.parts.add({ shape: 'ring', x, y, life: 0.16, size: 26, size2: 70, asp: 1.4, col: [0.85, 0.92, 1], a: 0.8 });
  flashLight(x, y, 140, [0.85, 0.9, 1], 0.6, 0.15);
}
/** Scorch, frost or a sigil left on the ground where a spell burst; fades away. */
export function decal(el, x, y, r, dur = 4) {
  let decals = 0; for (const f of G.effects) if (f.decal) decals++;
  if (decals >= (fxQ() < 1 ? 6 : 18)) return;
  const gp = dropTo(G.map.geo, x, y - 60); if (!gp || gp.y - y > 220 || x < gp.x1 || x > gp.x2) return;
  const col = elemRgb(el), core = elemCore(el), kind = KIND_OF(el), gy = gp.y + 2, w = Math.min(r * 2.1, (Math.min(x - gp.x1, gp.x2 - x) + 20) * 2), rot = rnd(-0.08, 0.08);
  if (w < 30) return;
  const e = { t: 0, back: true, decal: true };
  e.upd = (dt) => { e.t += dt; return e.t < dur; };
  e.draw = (rd) => {
    const fade = Math.min(1, e.t * 8, (dur - e.t) / (dur * 0.5)), hot = Math.max(0, 1 - e.t / 0.9);
    // the stain itself (alpha), then the element's glow that cools off it (additive)
    const stain = kind === 'cold' ? [0.7, 0.88, 1] : kind === 'tox' ? [col[0] * 0.4, col[1] * 0.5, col[2] * 0.2] : kind === 'holy' ? [0.9, 0.8, 0.45] : [0.04, 0.03, 0.03];
    spr(rd, SHAPES.scorch, x, gy - 4, w, w * 0.2, rot, [stain[0], stain[1], stain[2], (kind === 'cold' || kind === 'holy' ? 0.45 : 0.85) * fade], kind === 'cold' || kind === 'holy' ? 0.5 : 0);
    if (kind === 'phys' || kind === 'fire' || kind === 'light') spr(rd, SHAPES.crack, x, gy - 3, w * 0.8, w * 0.17, rot, [kind === 'phys' ? 0.05 : core[0], kind === 'phys' ? 0.04 : core[1] * 0.8, kind === 'phys' ? 0.04 : core[2] * 0.5, (kind === 'phys' ? 0.7 : hot) * fade], kind === 'phys' ? 0 : 1);
    if (hot > 0) spr(rd, SHAPES.glow, x, gy - 6, w * 1.1, w * 0.24, 0, [col[0], col[1], col[2], 0.55 * hot * fade], 1);
    if (kind === 'arc' || kind === 'holy' || kind === 'dark') spr(rd, SHAPES.rune, x, gy - 4, w * 0.75, w * 0.17, 0, [col[0], col[1], col[2], 0.5 * fade * (0.6 + 0.4 * Math.sin(e.t * 6))], 1);
    if (kind === 'fire' && hot > 0.1 && G.frame % 6 === 0) G.parts.add({ shape: 'dot', x: x + rnd(-w, w) * 0.4, y: gy - 4, vy: -rnd(30, 90), vx: rnd(-10, 10), life: 0.8, size: 3, col: [1, 0.6, 0.2], flick: 0.6, front: false });
  };
  G.effects.push(e);
}

// ------------------------------------------------------------------ projectiles
const SHAPE_OF = (fx) => (/arrow|javelin|spear|thrust|kunai|dagger|lance/.test(fx) ? 'arrow' : /rocket|missile|grenade|cannon|mortar|bomb|shell/.test(fx) ? 'rocket' : /bullet/.test(fx) ? 'bulletS' : /bolt|laser|lightning|spark|shock|beam|pulsar|starline/.test(fx) ? 'bolt'
  : /shard|frost|ice|bone|spike|thorn|feather|caltrop/.test(fx) ? 'shard' : /rang|chakram|shuriken|blade|axe|hammer|shield|disc|claw/.test(fx) ? 'spinner' : /^n_|note/.test(fx) ? 'note' : 'orb');
/** o: { owner, x, y, vx, vy, dmg:()=>({amount,crit}), el, fx, hopts, range, pierce, home, exp, bounce, ret, grav, size, onHit } */
export function spawnProj(o) {
  const shape = SHAPE_OF(o.fx || 'orb'), col = elemRgb(o.el), core = elemCore(o.el), owner = o.owner, PL = loud(owner);
  const e = { x: o.x, y: o.y, vx: o.vx, vy: o.vy, dist: 0, range: o.range || 620, hitSet: new Set(), bounce: o.bounce || 0, back: false, rot: 0, t: 0, size: o.size || 1, dead: false };
  const T = tagOf(o, 'proj'), look = find('proj', o, e, T), tag = { name: o.name, fx: o.fx, tier: o.tier, power: o.power, m: o.m, sk: T && T.sk };
  // a ribbon of the last positions, drawn as one tapering stroke behind it (only for the fights that are loud)
  const TR = PL === 1 && shape !== 'note' && !look ? 9 : 0, tx = new Float32Array(TR), ty = new Float32Array(TR); let tn = 0, th = 0, tt = 0;
  if (PL === 1) flashLight(o.x, o.y, 120, col, 0.7, 0.12);
  e.upd = (dt) => {
    e.t += dt;
    if (o.home && !e.back) { const tg = nearestFoe(owner, e.x, e.y, 420, e.hitSet); if (tg) { const sp = Math.hypot(e.vx, e.vy), ang = Math.atan2(tg.cy - e.y, tg.x - e.x), cur = Math.atan2(e.vy, e.vx); let d = ang - cur; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; const na = cur + clamp(d, -6 * dt, 6 * dt); e.vx = Math.cos(na) * sp; e.vy = Math.sin(na) * sp; } }
    if (e.back) { const dx = owner.x - e.x, dy = owner.cy - e.y, d = Math.hypot(dx, dy) || 1, sp = Math.hypot(e.vx, e.vy) || 700; e.vx = dx / d * sp; e.vy = dy / d * sp; if (d < 40 || owner.dead) return false; }
    if (o.grav) e.vy += o.grav * dt;
    const sx = e.vx * dt, sy = e.vy * dt; e.x += sx; e.y += sy; if (!o.grav && e.vy > 0) { const fp = dropTo(G.map.geo, e.x, e.y - 60); if (fp && e.y > fp.y - 14) { e.y = fp.y - 14; e.vy = 0; } } e.dist += Math.hypot(sx, sy); e.rot += dt * 16;
    if (TR) { tt -= dt; if (tt <= 0) { tt = 1 / 70; tx[th] = e.x; ty[th] = e.y; th = (th + 1) % TR; if (tn < TR) tn++; } }
    if (look) { if (look.tick && Math.abs(e.x - G.cam.cx) < G.cam.viewW) look.tick(e, dt); }
    else if (G.frame % (PL < 1 ? 5 : 2) === 0 && Math.abs(e.x - G.cam.cx) < G.cam.viewW) {
      if (shape === 'orb' || shape === 'bolt' || shape === 'shard') elemTrail(o.el, e.x, e.y, e.size, e.vx, e.vy);
      else if (shape === 'rocket') { const sp = Math.hypot(e.vx, e.vy) || 1, bx = e.x - e.vx / sp * 16 * e.size, by = e.y - e.vy / sp * 16 * e.size; G.parts.add({ shape: 'smoke', x: bx, y: by, vx: rnd(-20, 20), vy: rnd(-30, 0), life: 0.7, size: 14 * e.size, size2: 46 * e.size, col: [0.34, 0.32, 0.3], add: 0, a: 0.45, front: false }); G.parts.add({ shape: 'flame', x: bx, y: by, vx: -e.vx * 0.15, vy: -e.vy * 0.15, life: 0.12, size: 14 * e.size, size2: 4, asp: 1.5, rot: Math.atan2(e.vy, e.vx) - Math.PI / 2, col: [1, 0.6, 0.15] }); }
      else G.parts.add({ shape: 'glow', x: e.x, y: e.y, life: 0.25, size: 14 * e.size, size2: 2, col, a: 0.7 });
    }
    for (const t of G.actors) {
      if (!owner.enemyOf(t) || e.hitSet.has(t)) continue;
      if (Math.abs(t.x - e.x) < t.w * 0.5 + 12 * e.size && e.y > t.y - t.h - 8 && e.y < t.y + 8) {
        e.hitSet.add(t);
        const d = o.dmg(); hit(owner, t, d.amount, { ...o.hopts, el: o.el, crit: d.crit, dir: Math.sign(e.vx) || 1 });
        if (o.onHit) o.onHit(t, e);
        if (o.exp) blast({ owner, x: e.x, y: t.cy, r: o.exp, dmg: () => { const q = o.dmg(); q.amount *= 0.6; return q; }, el: o.el, hopts: o.hopts, skip: t, delay: 0, role: 'exp', ...tag });
        if (e.bounce > 0) { e.bounce--; const n = nearestFoe(owner, e.x, e.y, 460, e.hitSet); if (n) { const sp = Math.hypot(e.vx, e.vy), a = Math.atan2(n.cy - e.y, n.x - e.x); e.vx = Math.cos(a) * sp; e.vy = Math.sin(a) * sp; e.dist = 0; continue; } }
        if (look) { if (look.hit && Math.abs(e.x - G.cam.cx) < G.cam.viewW) look.hit(e, t); }
        else if (PL === 1 && Math.abs(e.x - G.cam.cx) < G.cam.viewW) { elemBurst(shape === 'rocket' ? 'fire' : o.el, e.x, e.y, (shape === 'rocket' ? 50 : 34) * e.size, shape === 'rocket'); if (shape === 'rocket') { flashLight(e.x, e.y, 260, [1, 0.6, 0.2], 0.9, 0.3); G.parts.add({ shape: 'wave', x: e.x, y: e.y, life: 0.25, size: 20, size2: 160, col: [1, 0.8, 0.5], a: 0.8 }); G.cam.shake = Math.max(G.cam.shake, 3); } }
        if (!o.pierce) { if (o.ret) { e.back = true; e.hitSet.clear(); e.hitSet.add(t); } else { if (look) { if (look.end) look.end(e, t); } else puff(e.x, e.y, col); return false; } }
      }
    }
    if (e.dist > e.range) { if (o.ret && !e.back) { e.back = true; e.hitSet.clear(); } else if (!e.back) { if (look && look.end) look.end(e, null); return false; } }
    if (e.x < -50 || e.x > G.map.geo.w + 50 || e.y > G.map.geo.h + 100 || e.y < -400) return false;
    if (o.grav && e.vy > 0) { const p = dropTo(G.map.geo, e.x, e.y - 30); if (p && e.y >= p.y) { if (o.exp) blast({ owner, x: e.x, y: p.y - 20, r: o.exp, dmg: o.dmg, el: o.el, hopts: o.hopts, role: 'exp', ...tag }); else if (look && look.end) look.end(e, null, p); return false; } }
    return true;
  };
  e.draw = (rd) => { const k0 = rd.addK; if (PL < 1) rd.addK = k0 * 0.5; try { draw(rd); } finally { rd.addK = k0; } };      // (bystanders' and party projectiles at half strength: a boss fight stays readable)
  const draw = (rd) => {
    if (look) { look.draw(rd, e); return; }
    const ang = Math.atan2(e.vy, e.vx), s = e.size;
    if (tn > 1) {      // the ribbon: oldest faint and thin, newest bright, joined to the head
      let px = e.x, py = e.y;
      for (let i = 1; i <= tn; i++) {
        const j = (th - i + TR) % TR, qx = tx[j], qy = ty[j], dx = px - qx, dy = py - qy, len = Math.hypot(dx, dy);
        if (len > 0.5) { const u = 1 - i / (tn + 1), w = (shape === 'arrow' || shape === 'bulletS' || shape === 'rocket' ? 6 : 22) * s * (0.3 + 0.7 * u); spr(rd, SHAPES.ribbon, (px + qx) / 2, (py + qy) / 2, len + w * 0.6, w, Math.atan2(dy, dx), [col[0], col[1], col[2], (shape === 'arrow' ? 0.4 : 0.75) * u], 1); if (i < 4 && shape !== 'arrow') spr(rd, SHAPES.ribbon, (px + qx) / 2, (py + qy) / 2, len + 2, w * 0.35, Math.atan2(dy, dx), [core[0], core[1], core[2], 0.8 * u], 1); }
        px = qx; py = qy;
      }
    }
    if (PL === 1 && shape !== 'arrow' && shape !== 'rocket') light(e.x, e.y, (shape === 'bulletS' ? 100 : 240) * s, col, shape === 'bulletS' ? 0.4 : 0.95);
    if (shape === 'arrow') spr(rd, SHAPES.arrow, e.x, e.y, 62 * s, 12 * s, ang, [1, 1, 1, 1], 0), spr(rd, SHAPES.glow, e.x, e.y, 30 * s, 30 * s, 0, [col[0], col[1], col[2], 0.6], 1);
    else if (shape === 'bulletS') spr(rd, SHAPES.spark, e.x, e.y, 46 * s, 9 * s, ang, [1, 0.9, 0.6, 1], 1);
    else if (shape === 'rocket') { const ca = Math.cos(ang), sa = Math.sin(ang), fl = 0.8 + 0.2 * Math.sin(e.t * 60); spr(rd, SHAPES.glow, e.x - ca * 18 * s, e.y - sa * 18 * s, 54 * s * fl, 54 * s * fl, 0, [1, 0.55, 0.15, 0.85], 1); spr(rd, SHAPES.flame, e.x - ca * 22 * s, e.y - sa * 22 * s, 18 * s, 40 * s * fl, ang + Math.PI / 2, [1, 0.8, 0.4, 1], 1); spr(rd, SHAPES.thrust, e.x, e.y, 34 * s, 12 * s, ang, [0.2, 0.18, 0.17, 1], 0); spr(rd, SHAPES.dot, e.x + ca * 12 * s, e.y + sa * 12 * s, 9 * s, 9 * s, 0, [0.55, 0.5, 0.45, 1], 0); light(e.x, e.y, 170 * s, [1, 0.6, 0.2], 0.8); }
    else if (shape === 'bolt') spr(rd, SHAPES.bolt, e.x, e.y, 84 * s, 26 * s, ang, [col[0], col[1], col[2], 1], 1), spr(rd, SHAPES.bolt, e.x, e.y, 60 * s, 12 * s, ang, [core[0], core[1], core[2], 1], 1);
    else if (shape === 'shard') spr(rd, SHAPES.shard, e.x, e.y, 16 * s, 34 * s, ang + Math.PI / 2, [core[0], core[1], core[2], 1], 0), spr(rd, SHAPES.glow, e.x, e.y, 34 * s, 34 * s, 0, [col[0], col[1], col[2], 0.55], 1);
    else if (shape === 'spinner') spr(rd, SHAPES.slash, e.x, e.y, 54 * s, 54 * s, e.rot * 1.4, [core[0], core[1], core[2], 1], 0.6), spr(rd, SHAPES.star, e.x, e.y, 30 * s, 30 * s, e.rot, [col[0], col[1], col[2], 1], 1);
    else if (shape === 'note') spr(rd, SHAPES.star, e.x, e.y + Math.sin(e.t * 20) * 6, 26 * s, 26 * s, e.rot * 0.4, [col[0], col[1], col[2], 1], 1), spr(rd, SHAPES.dot, e.x, e.y + Math.sin(e.t * 20) * 6, 9, 9, 0, [1, 1, 1, 1], 1);
    else if (o.el === 'fire') { const fl = 1 + 0.15 * Math.sin(e.t * 40); spr(rd, SHAPES.glow, e.x, e.y, 80 * s, 80 * s, 0, [1, 0.35, 0.05, 0.75], 1); spr(rd, SHAPES.flame, e.x - Math.cos(ang) * 16 * s, e.y - Math.sin(ang) * 16 * s, 40 * s * fl, 74 * s * fl, ang + Math.PI / 2, [1, 0.5, 0.08, 1], 1); spr(rd, SHAPES.flame, e.x - Math.cos(ang) * 6 * s, e.y - Math.sin(ang) * 6 * s, 24 * s, 46 * s, ang + Math.PI / 2, [1, 0.9, 0.55, 1], 1); spr(rd, SHAPES.glow, e.x, e.y, 22 * s, 22 * s, 0, [1, 1, 0.9, 1], 1); }
    else { const pu = 1 + 0.12 * Math.sin(e.t * 30); spr(rd, SHAPES.glow, e.x, e.y, 64 * s * pu, 64 * s * pu, 0, [col[0], col[1], col[2], 0.85], 1); spr(rd, SHAPES.arc, e.x, e.y, 40 * s, 40 * s, e.rot, [core[0], core[1], core[2], 0.9], 1); spr(rd, SHAPES.arc, e.x, e.y, 30 * s, 30 * s, -e.rot * 1.4, [col[0], col[1], col[2], 0.9], 1); spr(rd, SHAPES.glow, e.x, e.y, 22 * s, 22 * s, 0, [core[0], core[1], core[2], 1], 1); }
  };
  return add(e);
}
export function spr(rd, r, x, y, w, h, rot, tint, addv) {
  const c = Math.cos(rot), s = Math.sin(rot);
  rd.affine(r, [c, s, -s, c, x, y], -w / 2, -h / 2, w, h, tint, null, addv);
}
const NOP = { t: 0, upd: () => false, draw() {} };
export function puff(x, y, col, n = 6) { if (fxPuff(x, y, n)) return; G.parts.burst(x, y, n, { shape: 'glow', speed: 150, life: 0.3, size: 16, col }); }

// ------------------------------------------------------------------ blasts
/** A (possibly delayed, telegraphed) explosion. o: { owner, x, y, r, ry, dmg, el, hopts, delay, skip, heal, max, big, pillar } */
export function blast(o) {
  const col = elemRgb(o.el), core = elemCore(o.el), ry = o.ry || o.r * 0.7, L = loud(o.owner);
  const e = { t: -(o.delay || 0), done: false };
  const T = tagOf(o, 'blast'), tele = o.delay > 0.05 ? find('tele', o, e, T) : null;
  if (o.delay > 0.3 && o.owner && o.owner.team !== 0) e.danger = { x: o.x, y: o.y, r: o.r + 40 };       // telegraphed: heroes on auto step out of it
  e.upd = (dt) => {
    e.t += dt;
    if (tele && tele.tick && e.t < 0) tele.tick(e, dt, 1 + e.t / o.delay);
    if (!e.done && e.t >= 0) { e.danger = null;
      e.done = true;
      for (const t of inEllipse(o.owner, o.x, o.y, o.r, ry, o.max || 12)) { if (t === o.skip) continue; const d = o.dmg(); hit(o.owner, t, d.amount, { ...o.hopts, el: o.el, crit: d.crit, dir: Math.sign(t.x - o.x) || 1 }); if (o.pull) t.body.vx = Math.sign(o.x - t.x) * 420; }
      if (Math.abs(o.x - G.cam.cx) < G.cam.viewW && T && find('blast', o, e, T)) { e.looked = true; if (!o.quiet) sfxAt(o.big ? 'explode' : 'hit_heavy', { x: o.x }, o.big ? 0.8 : 0.4); }
      else if (Math.abs(o.x - G.cam.cx) < G.cam.viewW) {
        if (L === 1) { G.parts.burst(o.x, o.y, o.big ? 26 : 12, { shape: 'glow', speed: o.r * 2.6, life: 0.45, size: o.big ? 30 : 20, col, drag: 2.5 });
        G.parts.burst(o.x, o.y, o.big ? 14 : 6, { shape: 'spark', speed: o.r * 3.4, life: 0.35, size: 30, col: core, orient: true, drag: 2 }); }
        if (L === 1) elemBurst(o.el, o.x, o.y, o.r, o.big);
        if (L === 1) { const wk = 1 - 0.5 * Math.min(core[0], core[1], core[2]) * Math.min(col[0], col[1], col[2]); G.parts.add({ shape: 'wave', x: o.x, y: o.y, life: o.big ? 0.34 : 0.24, size: o.r * 0.4, size2: o.r * (o.big ? 2.6 : 2.1), asp: ry / o.r, col: core, a: (o.big ? 0.85 : 0.55) * wk }); flashLight(o.x, o.y, o.r * (o.big ? 2.9 : 2.2), col, o.big ? 0.9 : 0.65, o.big ? 0.42 : 0.25); if (o.big || o.r > 90) decal(o.el, o.x, o.y, o.r, o.big ? 4.5 : 3); }
        if (o.big && L === 1) { G.cam.shake = Math.max(G.cam.shake, 8); G.parts.burst(o.x, o.y, 8, { shape: 'smoke', speed: 90, life: 0.9, size: 50, size2: 110, col: [0.12, 0.1, 0.1], add: 0, a: 0.5, front: false }); if (o.owner && o.owner.kind === 'hero' && o.owner.lvl) { const gp = dropTo(G.map.geo, o.x, o.y - 40); if (gp && gp.y - o.y < 160) G.parts.burst(o.x, gp.y - 4, 6, { shape: 'dot', speed: 260, life: 0.7, size: 5, col: [0.35, 0.3, 0.26], g: 1300, add: 0, dir: -Math.PI / 2, arc: 1.6, floor: gp.y }); } }
        if (o.ult && L === 1) pulse(o.x, o.y, core, 1);
        if (!o.quiet) sfxAt(o.big ? 'explode' : 'hit_heavy', { x: o.x }, o.big ? 0.8 : 0.4);
      }
    }
    return e.t < 0.32;
  };
  e.draw = (rd) => {
    if (e.t < 0 && tele) { tele.draw(rd, e, 1 + e.t / o.delay); return; }
    if (e.looked) return;
    if (e.t < 0) { const u = 1 + e.t / (o.delay || 1), a = 0.25 + 0.5 * u; if (e.gy === undefined) { const gp = dropTo(G.map.geo, o.x, o.y - 70); e.gy = gp && gp.y - o.y < 200 ? gp.y : o.y + ry * 0.55; } spr(rd, SHAPES.ring, o.x, e.gy - 5, o.r * 2 * (0.5 + 0.5 * u), Math.min(34, ry * 0.4), 0, [col[0], col[1], col[2], a], 1); spr(rd, SHAPES.glow, o.x, e.gy - 6, o.r * 2 * u, Math.min(40, ry * 0.5), 0, [col[0], col[1], col[2], 0.25 * u * L], 1); if (o.pillar) spr(rd, SHAPES.pillar, o.x, o.y - 300 + u * 100, 20, 600, 0, [col[0], col[1], col[2], 0.25 * u], 1); if (L === 1) light(o.x, e.gy - 20, o.r * 1.5 * u, col, 0.3 * u); return; }
    const u = e.t / 0.32, s = o.r * 2 * (0.45 + u * 0.75), dim = !o.el || o.el === 'phys' ? 0.45 : 1;     // (pale physical blasts would bleach the screen)
    spr(rd, SHAPES.glow, o.x, o.y, s * 1.2, s * 1.2 * (ry / o.r), 0, [col[0], col[1], col[2], (1 - u) * 0.5 * L * dim], 1);
    spr(rd, SHAPES.ring, o.x, o.y, s * 1.15, s * 1.15 * (ry / o.r), 0, [col[0] * 0.6 + core[0] * 0.4, col[1] * 0.6 + core[1] * 0.4, col[2] * 0.6 + core[2] * 0.4, (1 - u) * 0.7 * L * dim], 1);
    if (o.pillar) spr(rd, SHAPES.pillar, o.x, o.y - 260, 70 * (1 - u * 0.5) * (L < 1 ? 0.6 : 1), 620, 0, [core[0], core[1], core[2], (1 - u) * L], 1);
  };
  return add(e);
}

// ------------------------------------------------------------------ zones (ground fields, walls, traps)
/** o: { owner, x, y, rx, ry, dur, tick, dmg, el, hopts, follow, heal, style:'field'|'wall'|'trap'|'aura', armed } */
export function zone(o) {
  const col = elemRgb(o.el), core = elemCore(o.el);
  const e = { t: 0, tk: o.first ?? 0.1, x: o.x, y: o.y, sprung: false };
  const T = tagOf(o, 'zone'), look = find('zone', o, e, T), tag = { name: o.name, fx: o.fx, tier: o.tier, power: o.power, m: o.m, sk: T && T.sk };
  e.upd = (dt) => {
    e.t += dt; if (o.follow) { if (o.follow.dead) return false; e.x = o.follow.x; e.y = o.follow.y; }
    if (look && look.tick && Math.abs(e.x - G.cam.cx) < G.cam.viewW) look.tick(e, dt);
    if (o.style === 'trap') {
      if (e.t < 0.5) return true;
      if (inEllipse(o.owner, e.x, e.y - 30, o.rx * 0.6, 70, 1).length) { blast({ owner: o.owner, x: e.x, y: e.y - 30, r: o.rx, dmg: o.dmg, el: o.el, hopts: o.hopts, big: true, role: 'trap', ...tag }); return false; }
      return e.t < (o.dur || 20);
    }
    e.tk -= dt;
    if (e.tk <= 0) {
      e.tk += o.tick || 0.5;
      for (const t of inEllipse(o.owner, e.x, e.y - (o.ry || 50) * 0.6, o.rx, o.ry || 70, 10)) { const d = o.dmg(); hit(o.owner, t, d.amount, { ...o.hopts, el: o.el, crit: d.crit, kb: 0, silent: true }); }
      if (o.heal) for (const f of friends(o.owner, o.rx + 40)) if (Math.abs(f.x - e.x) < o.rx) heal(f, f.maxHp * o.heal, true);
      if (!look && Math.abs(e.x - G.cam.cx) < G.cam.viewW) for (let i = 0; i < 3; i++) G.parts.add({ shape: o.style === 'wall' ? 'glow' : 'star', x: e.x + rnd(-o.rx, o.rx), y: e.y - rnd(0, 12), vy: -rnd(60, o.style === 'wall' ? 260 : 120), life: rnd(0.4, 0.9), size: rnd(8, o.style === 'wall' ? 26 : 14), size2: 2, col: Math.random() < 0.3 ? core : col });
    }
    return e.t < o.dur;
  };
  e.draw = (rd) => {
    const fade = Math.min(1, e.t * 4, ((o.dur || 20) - e.t) * 2), pulse = 0.75 + 0.25 * Math.sin(e.t * 5);
    if (look) { look.draw(rd, e, Math.max(0, fade)); return; }
    if (o.style !== 'trap' && loud(o.owner) === 1) light(e.x, e.y - 40, o.rx * (o.style === 'wall' ? 2.2 : 1.8), col, 0.42 * fade * pulse);
    if (o.style === 'trap') { spr(rd, SHAPES.rune, e.x, e.y - 3, 46, 14, 0, [col[0], col[1], col[2], e.t < 0.5 ? 0.4 : 0.9], 1); spr(rd, SHAPES.dot, e.x, e.y - 8, 10, 10, 0, [core[0], core[1], core[2], 0.6 + 0.4 * Math.sin(e.t * 9)], 1); return; }
    if (o.style === 'wall') { for (let i = -2; i <= 2; i++) spr(rd, SHAPES.pillar, e.x + i * o.rx * 0.42, e.y - 60, 46, 150 + Math.sin(e.t * 9 + i) * 18, 0, [col[0], col[1], col[2], 0.55 * fade], 1); spr(rd, SHAPES.glow, e.x, e.y - 8, o.rx * 2.4, 46, 0, [core[0], core[1], core[2], 0.5 * fade], 1); return; }
    spr(rd, SHAPES.rune, e.x, e.y - 2, o.rx * 2, o.rx * 0.5, 0, [col[0], col[1], col[2], 0.75 * fade * pulse], 1);
    spr(rd, SHAPES.glow, e.x, e.y - 6, o.rx * 2.3, o.rx * 0.7, 0, [col[0], col[1], col[2], 0.32 * fade], 1);
  };
  e.back = true;
  return add(e);
}

// ------------------------------------------------------------------ beams
/** o: { owner, dur, len, thick, dmg, el, hopts, tick, origin:()=>[x,y], ang (rad, 0 = straight ahead, + = downward), breath } */
export function beam(o) {
  const col = elemRgb(o.el), core = elemCore(o.el), e = { t: 0, tk: 0.05 }, ang = o.ang || 0;
  const org = () => (o.origin ? o.origin() : [o.owner.x + o.owner.face * 24, o.owner.cy - 6]);
  const T = tagOf(o, 'beam'), look = find('beam', o, e, T), g = { x0: 0, y0: 0, x1: 0, y1: 0, dx: 1, dy: 0, len: o.len, th: o.thick, face: 1, breath: !!o.breath };
  const geom = () => { const [x0, y0] = org(), f = o.owner.face; g.x0 = x0; g.y0 = y0; g.dx = Math.cos(ang) * f; g.dy = Math.sin(ang); g.x1 = x0 + g.dx * o.len; g.y1 = y0 + g.dy * o.len; g.face = f; return g; };
  e.upd = (dt) => {
    const a = o.owner; if (a.dead) return false; e.t += dt; e.tk -= dt;
    const [x0, y0] = org(), f = a.face, dx = Math.cos(ang) * f, dy = Math.sin(ang);
    if (e.tk <= 0) { e.tk += o.tick || 0.2; const seen = new Set(); for (let d = 40; d <= o.len; d += 70) { const w = o.breath ? o.thick * (0.5 + d / o.len) : o.thick; for (const t of inEllipse(a, x0 + dx * d, y0 + dy * d, 46, w + 30, 6)) { if (seen.has(t)) continue; seen.add(t); const q = o.dmg(); hit(a, t, q.amount, { ...o.hopts, el: o.el, crit: q.crit, kb: 0.15, silent: true }); if (!look) elemBurst(o.el, t.x, t.cy, 26, false); else if (look.touch && Math.abs(t.x - G.cam.cx) < G.cam.viewW) look.touch(e, t, geom()); } } }
    if (look) { if (look.tick && Math.abs(x0 - G.cam.cx) < G.cam.viewW) look.tick(e, dt, geom()); }
    else if (o.breath && Math.abs(x0 - G.cam.cx) < G.cam.viewW) for (let i = 0; i < 5; i++) {      // a roiling cone of the element
      const sp = rnd(520, 820), da = rnd(-0.16, 0.16), vx = Math.cos(ang + da) * f * sp, vy = Math.sin(ang + da) * sp, life = o.len / sp * rnd(0.8, 1.05);
      const fire = o.el === 'fire';
      G.parts.add({ shape: fire ? 'flame' : 'glow', x: x0, y: y0, vx, vy, life, size: rnd(14, 22), size2: rnd(60, 96), asp: fire ? 1.3 : 1, rot: Math.atan2(vy, vx) + Math.PI / 2, col: fire ? [1, rnd(0.3, 0.75), 0.06] : (i % 3 ? col : core), a: 0.85, drag: 0.6 });
      if (i === 0) G.parts.add({ shape: 'dot', x: x0, y: y0, vx: vx * 1.1, vy: vy * 1.1 - 40, g: 300, life: life * 1.2, size: 4, col: core });
      if (i === 1 && fire) G.parts.add({ shape: 'smoke', x: x0 + dx * o.len * 0.7, y: y0 + dy * o.len * 0.7, vy: -60, life: 0.8, size: 30, size2: 90, col: [0.1, 0.08, 0.08], add: 0, a: 0.3, front: false });
    }
    return e.t < o.dur;
  };
  e.draw = (rd) => {
    if (look) { look.draw(rd, e, geom(), Math.max(0, Math.min(1, e.t * 14, (o.dur - e.t) * 6))); return; }
    const a = o.owner, [x0, y0] = org(), f = a.face, fade = Math.min(1, (o.dur - e.t) * 6), fl = 0.85 + 0.15 * Math.sin(e.t * 50);
    spr(rd, SHAPES.glow, x0, y0, 70 * fl, 70 * fl, 0, [core[0], core[1], core[2], fade], 1);
    if (loud(a) === 1) { const ca = Math.cos(ang) * f, sa = Math.sin(ang); light(x0, y0, 180, col, 0.8 * fade * fl); for (let i = 1; i <= 3; i++) light(x0 + ca * o.len * i / 3.4, y0 + sa * o.len * i / 3.4, 160 + o.thick * 2, col, 0.6 * fade * fl); }
    if (o.breath) return;
    const th = o.thick * 1.5 * fl, rot = f > 0 ? ang : Math.PI - ang, cx = Math.cos(ang) * f, sy = Math.sin(ang), mx = x0 + cx * o.len / 2, my = y0 + sy * o.len / 2, k = KIND_OF(o.el);
    // a wide soft sheath, the coloured body, and a hot core; then what the element does along it
    spr(rd, SHAPES.thrust, mx, my, o.len * 1.04, th * 3.4, rot, [col[0], col[1], col[2], 0.3 * fade], 1);
    spr(rd, SHAPES.thrust, mx, my, o.len, th * 1.6, rot, [col[0], col[1], col[2], 0.9 * fade], 1);
    spr(rd, SHAPES.thrust, mx, my, o.len * 0.98, th * 0.55, rot, [core[0], core[1], core[2], fade], 1);
    spr(rd, SHAPES.glow, x0 + cx * o.len, y0 + sy * o.len, th * 4, th * 4, 0, [core[0], core[1], core[2], 0.8 * fade], 1);
    if (k === 'arc' || k === 'holy') for (let i = 1; i <= 3; i++) { const u = ((e.t * 1.6 + i / 3) % 1); spr(rd, SHAPES.ring, x0 + cx * o.len * u, y0 + sy * o.len * u, th * 0.9, th * 3.2, rot, [core[0], core[1], core[2], 0.8 * fade * (1 - u)], 1); }
    if (k === 'dark') { const pu = 0.5 + 0.5 * Math.sin(e.t * 14); for (let i = 0; i < 5; i++) { const u = (i + ((e.t * 2) % 1)) / 5; spr(rd, SHAPES.glow, x0 + cx * o.len * (1 - u), y0 + sy * o.len * (1 - u), th * (1.6 + pu), th * (1.6 + pu), 0, [col[0], col[1] * 0.4, col[2] * 0.5, 0.8 * fade], 1); } }
    if (Math.abs(x0 - G.cam.cx) < G.cam.viewW && G.frame % 2 === 0) { const u = Math.random(); elemTrail(o.el, x0 + cx * o.len * u + rnd(-4, 4), y0 + sy * o.len * u + rnd(-th, th) * 0.6, 0.9, cx * 300, sy * 300); }
    if (o.el === 'light') for (let i = 0; i < 3; i++) spr(rd, SHAPES.zap, x0 + Math.cos(ang) * f * o.len * (0.2 + i * 0.3), y0 + Math.sin(ang) * o.len * (0.2 + i * 0.3) + rnd(-8, 8), o.len * 0.36, 30, rot, [1, 1, 1, fade], 1);
  };
  return add(e);
}

// ------------------------------------------------------------------ chains
export function chainFx(points, el, o = {}) {
  if (points.length > 1 && find('chain', points, el, tagOf({ el, ...o }, 'chain'))) return null;
  const col = elemRgb(el), core = elemCore(el), e = { t: 0 };
  const segs = [];
  for (let i = 0; i < points.length - 1; i++) { const [x1, y1] = points[i], [x2, y2] = points[i + 1], n = Math.max(2, Math.floor(Math.hypot(x2 - x1, y2 - y1) / 46)); let px = x1, py = y1; for (let k = 1; k <= n; k++) { const u = k / n, nx = x1 + (x2 - x1) * u + (k < n ? rnd(-16, 16) : 0), ny = y1 + (y2 - y1) * u + (k < n ? rnd(-16, 16) : 0); segs.push([px, py, nx, ny]); px = nx; py = ny; } }
  for (let i = 1; i < points.length; i++) { flashLight(points[i][0], points[i][1], 200, col, 0.85, 0.22); G.parts.burst(points[i][0], points[i][1], 4, { shape: 'spark', speed: 260, life: 0.2, size: 22, col: core, orient: true, drag: 3 }); }
  e.upd = (dt) => { e.t += dt; return e.t < 0.28; };
  e.draw = (rd) => { const a = 1 - e.t / 0.28; for (const s of segs) { const len = Math.hypot(s[2] - s[0], s[3] - s[1]), ang = Math.atan2(s[3] - s[1], s[2] - s[0]), mx = (s[0] + s[2]) / 2, my = (s[1] + s[3]) / 2; spr(rd, SHAPES.spark, mx, my, len * 1.5, 26, ang, [col[0], col[1], col[2], a], 1); spr(rd, SHAPES.zap, mx, my, len * 1.25, 22, ang, [core[0], core[1], core[2], a], 1); } };
  return add(e);
}

// ------------------------------------------------------------------ orbiters / cyclones
/** o: { owner, n, dur, radius, grow, dmg, el, hopts } */
export function orbit(o) {
  const col = elemRgb(o.el), core = elemCore(o.el), e = { t: 0, last: new Map() };
  const T = tagOf(o, 'orbit'), look = find('orbit', o, e, T);
  const pos = (i) => { const a = o.owner, ang = e.t * 4.6 + i * TAU / o.n, r = o.radius + (o.grow || 0) * e.t; return [a.x + Math.cos(ang) * r, a.cy + Math.sin(ang) * r * 0.55, Math.sin(ang)]; };
  e.upd = (dt) => {
    if (o.owner.dead) return false; e.t += dt; if (look && look.tick) look.tick(e, dt);
    for (let i = 0; i < o.n; i++) { const [x, y] = pos(i); for (const t of inEllipse(o.owner, x, y, 34, 40, 3)) { if (G.time - (e.last.get(t) || 0) < 0.45) continue; e.last.set(t, G.time); const d = o.dmg(); hit(o.owner, t, d.amount, { ...o.hopts, el: o.el, crit: d.crit, kb: 0.3 }); } }
    return e.t < o.dur;
  };
  // (with a look: the far half of the ring is drawn behind the fighters by a twin effect in the `mid` layer)
  if (look) { const half = (near) => (rd) => { const fade = Math.max(0, Math.min(1, (o.dur - e.t) * 3, e.t * 5)); for (let i = 0; i < o.n; i++) { const [x, y, z] = pos(i); if ((z >= 0) === near) look.draw(rd, e, i, x, y, z, fade); } };
    e.draw = half(true); add({ mid: true, upd: () => !o.owner.dead && e.t < o.dur, draw: half(false) }); return add(e); }
  e.draw = (rd) => { const fade = Math.min(1, (o.dur - e.t) * 3), L = loud(o.owner) === 1; for (let i = 0; i < o.n; i++) { const [x, y] = pos(i); spr(rd, SHAPES.glow, x, y, 46, 46, 0, [col[0], col[1], col[2], 0.8 * fade], 1); spr(rd, SHAPES.star, x, y, 30, 30, e.t * 9, [core[0], core[1], core[2], fade], 1); if (L && i < 4) light(x, y, 110, col, 0.5 * fade); if (L && G.frame % 3 === i % 3) G.parts.add({ shape: 'glow', x, y, life: 0.25, size: 18, size2: 3, col, a: 0.6 }); } };
  return add(e);
}
/** o: { owner, x, y, dir, speed, dur, r, dmg, el, hopts } — a travelling whirl on the ground */
export function cyclone(o) {
  const col = elemRgb(o.el), e = { t: 0, x: o.x, y: o.y, dir: o.dir, tk: 0 };
  const T = tagOf(o, 'cyclone'), look = find('cyclone', o, e, T);
  e.upd = (dt) => {
    e.t += dt; e.x += e.dir * o.speed * dt; e.tk -= dt; if (look && look.tick && Math.abs(e.x - G.cam.cx) < G.cam.viewW) look.tick(e, dt);
    const p = dropTo(G.map.geo, e.x, e.y - 20); if (!p || Math.abs(p.y - e.y) > 90 || e.x < 60 || e.x > G.map.geo.w - 60) e.dir *= -1; else e.y = p.y;
    if (e.tk <= 0) { e.tk += 0.3; for (const t of inEllipse(o.owner, e.x, e.y - 60, o.r, 90, 8)) { const d = o.dmg(); hit(o.owner, t, d.amount, { ...o.hopts, el: o.el, crit: d.crit, kb: 0.4 }); } }
    if (!look && G.frame % 2 === 0) G.parts.add({ shape: 'smoke', x: e.x + rnd(-o.r, o.r) * 0.5, y: e.y - rnd(0, 120), vx: rnd(-200, 200), vy: -rnd(40, 160), life: 0.4, size: 30, col, a: 0.5 });
    return e.t < o.dur;
  };
  e.draw = (rd) => { const fade = Math.min(1, (o.dur - e.t) * 3, e.t * 5); if (look) { look.draw(rd, e, Math.max(0, fade)); return; } if (loud(o.owner) === 1) light(e.x, e.y - 70, o.r * 2.4, col, 0.45 * fade); for (let i = 0; i < 5; i++) { const w = (o.r * 0.6 + i * o.r * 0.32) * (1 + 0.12 * Math.sin(e.t * 14 + i)); spr(rd, SHAPES.ring, e.x + Math.sin(e.t * 11 + i * 1.3) * 8, e.y - 14 - i * 30, w * 2, w * 0.55, 0, [col[0], col[1], col[2], 0.55 * fade], 1); } };
  return add(e);
}
/** A melee swing: a soft smear of the element, a crisp white edge, sparks flicked off the tip, a little light.
 *  o: { follow, ox, oy, w, h, flip, rot, col, core, dur, around } */
export function slashFx(o) {
  if (fxSwing(o)) return NOP;
  const e = { t: 0 }, dur = o.dur || 0.18, a = o.follow, L = loud(a), col = o.col, core = o.core || [1, 1, 1];
  e.upd = (dt) => {
    e.t += dt;
    if (L === 1 && e.t < dur * 0.6 && G.frame % 2 === 0) { const u = e.t / dur, fx = o.flip ? -1 : 1, ang = (o.rot || 0) + (-0.9 + u * 1.9) * fx, x = a.x + (o.ox || 0) + Math.cos(ang) * o.w * 0.42 * fx, y = a.cy + (o.oy || 0) + Math.sin(ang * fx) * o.h * 0.38; G.parts.add({ shape: 'spark', x, y, vx: fx * rnd(120, 260), vy: rnd(-120, 60), drag: 4, life: 0.2, size: 18, col: core, orient: true }); }
    return e.t < dur;
  };
  e.draw = (rd) => {
    const u = e.t / dur, s = 1 + 0.22 * u, x = a.x + (o.ox || 0), y = a.cy + (o.oy || 0), c = Math.cos(o.rot || 0), sn = Math.sin(o.rot || 0), fx = o.flip ? -1 : 1, w = o.w * s, h = o.h * s, fade = 1 - u * u;
    const M = [c * fx, sn * fx, -sn, c, x, y];
    rd.affine(SHAPES.smear, M, -w * 0.55, -h * 0.55, w * 1.1, h * 1.1, [col[0], col[1], col[2], 0.42 * fade * L], null, 1);
    rd.affine(SHAPES.slash, M, -w / 2, -h / 2, w, h, [col[0], col[1], col[2], 0.8 * fade * L], null, 1);
    rd.affine(SHAPES.slash, M, -w * 0.47, -h * 0.47, w * 0.94, h * 0.94, [core[0], core[1], core[2], 0.9 * fade * (1 - u) * L], null, 1);
    if (L === 1) light(x + fx * w * 0.2, y, Math.max(120, w * 0.9), col, 0.45 * fade);
  };
  G.effects.push(e); return e;
}
/** A one-shot picture: slash arcs, thrusts, rings. o: { shape, x, y, w, h, rot, flip, col, dur, grow, follow, ox, oy, add } */
export function flashFx(o) {
  if (fxFlash(o)) return NOP;
  const e = { t: 0 }, dur = o.dur || 0.2;
  e.upd = (dt) => { e.t += dt; return e.t < dur; };
  e.draw = (rd) => {
    const u = e.t / dur, s = 1 + (o.grow || 0) * u, x = o.follow ? o.follow.x + (o.ox || 0) : o.x, y = o.follow ? o.follow.cy + (o.oy || 0) : o.y;
    const c = Math.cos(o.rot || 0), sn = Math.sin(o.rot || 0), fx = o.flip ? -1 : 1, w = o.w * s, h = o.h * s;
    rd.affine(SHAPES[o.shape], [c * fx, sn * fx, -sn, c, x, y], -w / 2, -h / 2, w, h, [o.col[0], o.col[1], o.col[2], (1 - u * u) * (o.a ?? 1)], null, o.add ?? 1);
  };
  return add(e);
}
export function pillarFx(o) {       // level-ups, strikes from the sky
  if (fxPillar(o)) return NOP;
  const e = { t: 0, kind: 'pillar' }, dur = o.dur || 0.5;
  e.upd = (dt) => { e.t += dt; return e.t < dur; };
  e.draw = (rd) => { const u = e.t / dur, x = o.follow ? o.follow.x : o.x, y = o.follow ? o.follow.y : o.y, w = (o.w || 90) * (1 - u * 0.4); light(x, y - 90, w * 2.6, o.col, 0.6 * (1 - u)); const bk = G.bossFight ? 0.55 : 1; rd.quad(SHAPES.pillar, x - w / 2, y - 640, w, 640, [o.col[0], o.col[1], o.col[2], (1 - u) * bk], null, 1); spr(rd, SHAPES.ring, x, y - 4, w * 2.4 * (0.5 + u), 26, 0, [o.col[0], o.col[1], o.col[2], 1 - u], 1); };
  return add(e);
}
