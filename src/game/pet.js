// Pets: Velscour's familiars trot behind their owners (the player's also fetches loot; see combat.js).
// Dragons, ravens and the ember crow are drawn as live 3D models (gfx/beasts3d.js petLook), the rest as painted sprites.
// Fliers (dragons, crows) just drift after their owner. Walkers keep to the footholds: on the owner's
// level they trot alongside; once the owner climbs, drops or jumps to another level they follow the
// owner's own trail, so they go up and down ropes and ladders a little behind the hero.
import { G } from '../state.js';
import { mobDef } from './bestiary.js';
import { mobSprite } from '../gfx/sprites.js';
import { SHAPES } from '../gfx/fx.js';
import { platAt } from './body.js';
import { petLook, drawBeastPet } from '../gfx/beasts3d.js';
import { dollTurn, dollCos, PITCH } from '../gfx/doll.js';

const FLIERS = /dragon|drake|whelp|wyvern|raven|crow|bat|owl|hawk|bird|wisp|sprite|fairy|faerie|ghost|spectre/i;
const GAP = 46;         // how far behind the owner a pet keeps
const STEP = 8;         // trail point spacing
const GROUND = 0, ROPE = 1, AIR = 2;

export function givePet(h, id, scope) {
  const def = mobDef(id); if (!def) return;
  const hw = Math.max(26, Math.min(46, def.hw * 0.62));
  h.pet = { def, x: h.x - 40, y: h.y, t: Math.random() * 9, face: 1, sp: mobSprite(def, scope), k: hw / def.h, hop: 0,
    fly: !!def.fly || FLIERS.test(def.name), trail: [], last: null, mode: GROUND, ground: true, foot: true,
    look3d: petLook(def) };          // dragons, ravens and the ember crow are live 3D models (gfx/beasts3d.js); null = the painted sprite
}

const stateOf = (b) => (b.rope ? ROPE : b.plat ? GROUND : AIR);

export function tickPet(h, dt) {
  const p = h.pet; p.t += dt;
  if (p.fly) return tickFlier(h, p, dt);
  const b = h.body, geo = G.map.geo, st = stateOf(b), hy = h.y + (b.sy || 0);      // (where the owner is drawn: a stair step is a ramp, body.js)
  // a long way off (a dash, a knockback across the map, a teleport): catch up at once
  if (Math.abs(h.x - p.x) > 900 || Math.abs(hy - p.y) > 600) return snap(h, p);
  // the owner's trail
  const l = p.last;
  if (!l || l.k !== st || Math.hypot(h.x - l.x, hy - l.y) >= STEP || (!b.sy && l.y !== hy)) { const pt = { x: h.x, y: hy, k: st }; p.trail.push(pt); p.last = pt; if (p.trail.length > 600) p.trail.splice(0, 100); }
  if (p.ground && st === GROUND && Math.abs(hy - p.y) < 3) { p.trail.length = 0; p.last = null; }        // side by side again
  if (!p.trail.length && p.ground) return trot(h, p, dt, null);
  // the owner jumped from the pet's own level and has not landed yet: wait at the edge
  if (p.ground && st === AIR && p.trail.length && p.trail.every(q => q.k !== ROPE && (q.k === AIR || Math.abs(q.y - p.y) < 3))) {
    const pl = platAt(geo, p.x, p.y); return trot(h, p, dt, pl);
  }
  // otherwise walk the owner's trail, keeping a little way behind on ropes and in the air
  let rest = p.trail.reduce((s, q, i) => s + (i ? Math.hypot(q.x - p.trail[i - 1].x, q.y - p.trail[i - 1].y) : Math.hypot(q.x - p.x, q.y - p.y)), 0);
  let budget = (p.mode === ROPE ? 200 : p.mode === AIR ? 520 : 260) * (1 + Math.max(0, rest - 160) / 220) * dt;
  const ox = p.x;
  while (p.trail.length && budget > 0) {
    const q = p.trail[0];
    const home = q.k === GROUND && st === GROUND && Math.abs(q.y - hy) < 3;          // the owner's own level: walk right up to it
    // keep back while the owner is still climbing or in the air; once they stand on a foothold, go all the way
    if (st !== GROUND && Math.hypot(h.x - q.x, hy - q.y) < GAP) break;
    const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy);
    p.mode = q.k === ROPE && Math.abs(dx) > 3 ? GROUND : q.k;                             // walking over to a rope is still walking
    if (d <= budget) { p.x = q.x; p.y = q.y; budget -= d; p.trail.shift(); p.ground = q.k === GROUND; if (home) break; }
    else { p.x += dx / d * budget; p.y += dy / d * budget; budget = 0; p.ground = false; }
  }
  p.foot = p.ground || p.mode === GROUND && Math.abs(p.trail[0] ? p.trail[0].y - p.y : 0) < 8;   // for the shadow
  if (p.mode === ROPE) { p.hop *= 0.7; p.face = h.face; }
  else if (Math.abs(p.x - ox) > 0.5) { p.face = p.x > ox ? 1 : -1; p.hop = p.mode === GROUND ? Math.abs(Math.sin(p.t * 9)) * 7 : 0; }
  else p.hop *= 0.8;
  if (!p.trail.length && st === GROUND && Math.abs(hy - p.y) < 3) { p.ground = true; p.mode = GROUND; p.last = null; }
}

// on the owner's level: trot to a spot just behind them (kept on the pet's own foothold if `pl`)
function trot(h, p, dt, pl) {
  let tx = h.x - h.face * GAP; if (pl) tx = Math.max(pl.x1 + 10, Math.min(pl.x2 - 10, tx));
  const dx = tx - p.x; p.mode = GROUND; p.ground = p.foot = true;
  if (Math.abs(dx) > 14) { p.x += Math.sign(dx) * Math.min(Math.abs(dx), (Math.abs(dx) > 300 ? 900 : 250) * dt); p.face = dx > 0 ? 1 : -1; p.hop = Math.abs(Math.sin(p.t * 9)) * 7; } else p.hop *= 0.8;
}

function tickFlier(h, p, dt) {
  const tx = h.x - h.face * GAP, dx = tx - p.x;
  if (Math.abs(dx) > 14) { p.x += Math.sign(dx) * Math.min(Math.abs(dx), (Math.abs(dx) > 300 ? 900 : 250) * dt); p.face = dx > 0 ? 1 : -1; }
  p.hop = 22 + Math.sin(p.t * 3) * 6;                       // hovers at the owner's shoulder
  p.y += (h.y + (h.body.sy || 0) - p.y) * Math.min(1, dt * 6);
}

function snap(h, p) { p.x = h.x - h.face * GAP; p.y = h.y + (h.body.sy || 0); p.trail.length = 0; p.last = null; p.mode = stateOf(h.body); p.foot = p.ground = p.mode === GROUND; if (!p.ground) p.x = h.x; }

export function drawPet(rd, h, light) {
  const p = h.pet, sp = p.sp, r = sp.r;
  if (p.look3d && drawBeastPet(rd, h, light)) return;
  if (!r || r.layer < 0) return;
  const k = p.k * (1 + Math.sin(p.t * 2.2) * 0.02), phi = dollTurn(p._an || (p._an = {}), p.face, G.time), f = dollCos(phi) * (sp.faceL ? -1 : 1), sk = Math.sin(phi) * PITCH * k;      // (a paper doll like its owner: gfx/doll.js)
  if (p.fly) rd.quad(SHAPES.shadow, p.x - 12, p.y - 3, 24, 7, [1, 1, 1, 0.4]);
  else if (p.foot) rd.quad(SHAPES.shadow, p.x - 16, p.y - 4, 32, 9, [1, 1, 1, 0.7]);
  // on a rope a walker clings to it and scrabbles up or down
  const sway = p.mode === ROPE ? Math.sin(p.t * 10) * 0.08 : 0, c = Math.cos(sway), s = Math.sin(sway);
  rd.affine(r, [c * k * f - s * sk, s * k * f + c * sk, -s * k, c * k, p.x, p.y - p.hop], -sp.ax, -sp.ay, sp.w, sp.h, [light[0], light[1], light[2], h.alpha]);
}
