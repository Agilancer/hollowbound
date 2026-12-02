// Hollow vermin (after Velscour's gilded critters, src/game/critters.js there): now and then something small and
// wrong comes out of the stonework, glowing like a coal. It scuttles along the ledges in fits and starts, climbs the
// ladders and ropes, watches, and is gone again in half a minute. Catch it and it pays: a share of a level, or gold.
//   - a click or a tap on it catches it from anywhere on the screen;
//   - so does running it down by hand (it bolts from the hero, up the nearest climb): never on auto-play, like the
//     roll and the specials these belong to the hands;
//   - nothing fights them and they hurt nothing. FEW of them: at most MAX at once, one every GAP seconds, never in town.
// Art: tools/critters/bake.py (Velscour's models charred black, only their lights left burning red).
// Wiring: game.js update -> tickCritters, draw -> drawCritters (after the actors), main canvas pointerdown -> catchAt.
import { G, emit, rnd, chance, clamp, pick } from '../state.js';
import { asset } from '../core/paths.js';
import { audio } from '../core/audio.js';
import { xpToNext, mobGold } from '../data/game.js';
import { walkNext, platAt, dropTo } from './body.js';
import { gainXp } from './combat.js';
import { SHAPES } from '../gfx/fx.js';
import { light } from '../gfx/light.js';
import { spr } from './effects.js';
import { bump } from './deeds.js';

export const CRITTERS = {
  mite: { name: 'Cinder Mite', w: 60, size: 46, speed: 95, life: 30, pay: { gold: 14 } },
  tick: { name: 'Gravetick', w: 28, size: 62, speed: 70, life: 34, pay: { xp: 0.05 } },
  moth: { name: 'Widow Moth', w: 12, size: 58, speed: 60, life: 24, fly: true, pay: { xp: 0.09 } },
};
export const GAP = [50, 95], MAX = 2, CELL = 64;
const URL = () => asset('fx/critters/critters.webp');
const ROWS = { walk: [0, 6], climb: [1, 6], moth: [2, 8] };
const RED = [1, 0.12, 0.06];
let regs = null, wait = 20;

function art() {
  if (regs) return regs;
  const at = G.rd && G.rd.atlas; if (!at) return null;
  regs = {};
  for (const k in ROWS) { regs[k] = []; for (let i = 0; i < ROWS[k][1]; i++) regs[k].push(at.cell(URL(), i * CELL, ROWS[k][0] * CELL, CELL, CELL, 'keep')); }
  return regs;
}
const list = () => (G.map.critters || (G.map.critters = []));
const ropesOn = (geo, p) => geo.ropes.filter((r) => r.x > p.x1 + 12 && r.x < p.x2 - 12 && (Math.abs(r.y2 - p.y) < 70 || Math.abs(r.y1 - p.y) < 14));

function spawn() {
  const geo = G.map.geo, P = G.player, cam = G.cam;
  const keys = Object.keys(CRITTERS); let roll = rnd(0, keys.reduce((s, k) => s + CRITTERS[k].w, 0)), key = keys[0];
  for (const k of keys) { if ((roll -= CRITTERS[k].w) <= 0) { key = k; break; } }
  const K = CRITTERS[key];
  // out of a ledge near the hero but not under their feet: somewhere on screen or just off it
  const near = geo.plats.filter((p) => !p.art && p.x2 - p.x1 > 160 && p.x2 > P.x - 900 && p.x1 < P.x + 900 && Math.abs(p.y - P.y) < 520);
  if (!near.length) return null;
  const p = pick(near); let x = clamp(P.x + (chance(0.5) ? 1 : -1) * rnd(260, 700), p.x1 + 30, p.x2 - 30);
  if (Math.abs(x - P.x) < 200 && Math.abs(p.y - P.y) < 80) x = clamp(x + (x < P.x ? -260 : 260), p.x1 + 30, p.x2 - 30);
  const c = { key, K, x, y: p.y, plat: p, dir: chance(0.5) ? 1 : -1, t: 0, st: 'walk', go: 0, rest: rnd(0.2, 0.8), ph: rnd(0, 6.28), rope: null, seen: false };
  if (K.fly) { c.st = 'fly'; c.y = p.y - rnd(150, 260); c.hy = c.y; }
  list().push(c); return c;
}

function pay(c) {
  const P = G.player, d = G.char, K = c.K;
  if (K.pay.xp) { const n = Math.round(xpToNext(d.lvl) * K.pay.xp); gainXp(P, n); G.floaters.push({ x: c.x, y: c.y - 50, word: `+${n.toLocaleString('en-US')} exp`, color: '#ff8a6a', t: 0, scale: 1.15 }); }
  if (K.pay.gold) { const n = Math.round(mobGold(d.lvl) * K.pay.gold * (1 + (P.stats.gf || 0) / 100)); d.gold += n; G.floaters.push({ x: c.x, y: c.y - 50, word: `+${n.toLocaleString('en-US')} gold`, color: '#ffd86a', t: 0, scale: 1.15 }); audio.sfx('coin'); }
  emit('toast', { text: `Caught: ${K.name}` });
  try { bump('critters'); } catch {}
}
export function catchCritter(c) {
  if (c.gone || c.caught) return false;
  c.caught = true; c.t0 = c.t; pay(c);
  audio.sfx('squish', { vol: 0.8 }); audio.sfx('critping', { vol: 0.5 });
  G.parts.burst(c.x, c.y - 14, 22, { shape: 'spark', speed: 420, life: 0.5, size: 22, col: RED, orient: true, drag: 3 });
  G.parts.burst(c.x, c.y - 14, 10, { shape: 'glow', speed: 160, life: 0.7, size: 26, col: RED, drag: 2 });
  return true;
}
/** A click or tap at client (px, py): the nearest critter within a thumb's width. */
export function catchAt(px, py) {
  if (G.mode !== 'play' || G.loading || G.paused || !G.map || !G.map.critters || !G.map.critters.length) return false;
  const cam = G.cam, k = cam.viewW / innerWidth, wx = cam.x + px * k, wy = cam.y + py * k;
  let best = null, bd = 70 * Math.max(1, k);
  for (const c of G.map.critters) { if (c.gone || c.caught) continue; const d = Math.hypot(c.x - wx, c.y - c.K.size * 0.3 - wy); if (d < bd) { bd = d; best = c; } }
  return best ? catchCritter(best) : false;
}

function tickOne(c, dt) {
  const K = c.K, geo = G.map.geo, P = G.player;
  c.t += dt;
  if (c.caught) return c.t - c.t0 < 0.35;
  if (c.t > K.life && !c.gone) { c.gone = true; c.t0 = c.t; }
  if (c.gone) { if (K.fly) c.y -= dt * 260; return c.t - c.t0 < 0.7; }
  const dx = P.x - c.x, dy = P.y - c.y, hd = Math.hypot(dx, dy);
  const scared = !P.dead && hd < 250 && Math.abs(dy) < 150;
  if (scared && !G.auto && hd < 40 && !K.fly) { catchCritter(c); return true; }       // run down by hand
  if (K.fly) {                                          // the moth: a slow figure through the air, away from the hero
    if (scared) c.dir = dx > 0 ? -1 : 1; else if ((c.go -= dt) <= 0) { c.go = rnd(1.5, 4); if (chance(0.4)) c.dir = -c.dir; }
    if (Math.abs(c.x - P.x) > 760) c.dir = Math.sign(P.x - c.x) || 1;
    c.x = clamp(c.x + c.dir * K.speed * (scared ? 2.4 : 1) * dt, 40, geo.w - 40);
    c.y = c.hy + Math.sin(c.t * 1.7 + c.ph) * 34 + Math.sin(c.t * 4.3) * 8;
    if (!G.auto && hd < 44) catchCritter(c);
    return true;
  }
  if (c.st === 'climb') {                               // hand over hand, in bursts
    const r = c.rope, v = K.speed * 0.9 * (scared ? 1.7 : 1) * (0.35 + 0.65 * Math.abs(Math.sin(c.t * 9 + c.ph)));
    c.y += c.cd * v * dt; c.x = r.x;
    if (c.cd < 0 && c.y <= r.y1) { const p = platAt(geo, r.tx ?? r.x, r.y1) || geo.plats.find((q) => Math.abs(q.y - r.y1) < 14 && r.x >= q.x1 - 20 && r.x <= q.x2 + 20); if (p) { c.plat = p; c.y = p.y; c.x = clamp(r.tx ?? r.x, p.x1 + 4, p.x2 - 4); c.st = 'walk'; c.rest = 0.5; } else c.cd = 1; }
    else if (c.cd > 0 && c.y >= r.y2 - 2) { const p = dropTo(geo, r.x, r.y2 - 30); if (p) { c.plat = p; c.y = p.y; c.st = 'walk'; c.rest = 0.4; } else c.cd = -1; }
    return true;
  }
  // on a ledge: stop, listen, scuttle. Frightened, it runs from the hero and takes the first climb it reaches
  const p = c.plat;
  if (scared) { c.dir = dx > 0 ? -1 : 1; c.rest = 0; c.go = 0.5; }
  if (c.rest > 0) { c.rest -= dt; if (c.rest <= 0) { c.go = rnd(0.5, 1.8); if (chance(0.3)) c.dir = -c.dir;
      // it likes a climb: more often than not it makes for the nearest one
      if (chance(0.65)) { let br = null; for (const r of ropesOn(geo, p)) if (r !== c.lastRope && (!br || Math.abs(r.x - c.x) < Math.abs(br.x - c.x))) br = r; if (br) { c.dir = br.x > c.x ? 1 : -1; c.go = Math.max(c.go, Math.min(3, Math.abs(br.x - c.x) / K.speed + 0.2)); c.want = br; } }
      if (Math.abs(c.x - P.x) > 820) c.dir = Math.sign(P.x - c.x) || 1; } return true; }
  if ((c.go -= dt) <= 0 && !scared) { c.rest = rnd(0.3, 1.5); return true; }
  const nx = c.x + c.dir * K.speed * (scared ? 2.1 : 1) * dt;
  for (const r of ropesOn(geo, p)) {                    // a climb here: take it (always when running, sometimes when not)
    if ((c.x - r.x) * (nx - r.x) > 0 || c.lastRope === r && !scared) continue;
    if (!(scared || c.want === r || chance(0.6))) { c.lastRope = r; continue; }
    const up = Math.abs(r.y2 - p.y) < 70 && r.y1 < p.y - 40;
    c.st = 'climb'; c.rope = c.lastRope = r; c.cd = up ? -1 : 1; c.x = r.x; if (!up) c.y = r.y1 + 4; return true;
  }
  if (nx < p.x1 + 6 || nx > p.x2 - 6) { const q = walkNext(geo, p, nx); if (q && !q.art) { c.plat = q; c.x = nx; c.y = q.y; } else { c.dir = -c.dir; if (scared) c.rest = 0; } }
  else c.x = nx;
  return true;
}

export function tickCritters(dt) {
  const M = G.map; if (!M || !M.geo) return;
  const L = list();
  for (let i = L.length - 1; i >= 0; i--) { let alive = false; try { alive = tickOne(L[i], dt); } catch (e) { console.error('critter', e); } if (!alive) L.splice(i, 1); }
  if (M.def.kind === 'town' || M.instance && G.bossFight || G.player.dead) return;
  if ((wait -= dt) <= 0) { wait = rnd(GAP[0], GAP[1]); if (L.length < MAX && art()) spawn(); }
}
/** For tools and the curious: one now, beside the hero. */
export function loose(key) { art(); const c = spawn(); if (c && key && CRITTERS[key]) { c.key = key; c.K = CRITTERS[key]; if (c.K.fly) { c.st = 'fly'; c.hy = c.y - 200; } } return c; }

export function drawCritters(rd) {
  const L = G.map && G.map.critters; if (!L || !L.length) return;
  const R = art(); if (!R) return;
  for (const c of L) {
    const K = c.K, s = K.size, moving = c.st !== 'walk' || c.rest <= 0;
    let fade = Math.min(1, c.t * 1.6), sink = 0;
    if (c.gone) { const u = (c.t - c.t0) / 0.7; fade = 1 - u; sink = K.fly ? 0 : u * s * 0.6; }
    if (c.caught) fade = 1 - (c.t - c.t0) / 0.35;
    if (fade <= 0) continue;
    const beat = 0.5 + 0.5 * Math.pow(Math.abs(Math.sin(c.t * 2.6 + c.ph)), 6);       // a heartbeat, not a twinkle
    const late = !c.gone && K.life - c.t < 5 ? 0.5 + 0.5 * Math.sin(c.t * 16) : 1;
    const cy = c.st === 'walk' ? c.y - s * 0.36 + sink : c.y - s * 0.4;
    rd.quad(SHAPES.glow, c.x - s * 1.5, cy - s * 1.4, s * 3, s * 2.8, [1, 0.06, 0.03, (0.2 + 0.26 * beat) * fade * late], null, 1);
    light(c.x, cy, 150 + 50 * beat, RED, 0.5 * fade);
    let set = R.walk, fps = 16, rot = 0, flip = c.dir < 0 ? -1 : 1;
    if (c.st === 'climb') { set = R.climb; rot = c.cd > 0 ? Math.PI : 0; flip = 1; fps = 18; }
    else if (c.st === 'fly') { set = R.moth; fps = 14; flip = -flip; }
    const f = moving || c.st === 'fly' ? Math.floor(c.t * fps) % set.length : 0;
    const r = set[f]; if (!r || r.layer < 0) continue;
    const jit = moving ? 0 : (Math.sin(c.t * 31 + c.ph) > 0.93 ? 2 : 0);              // it twitches when it is still
    spr(rd, r, c.x + jit, cy, s * flip, s, rot, [1, 1, 1, fade], 0);
    spr(rd, r, c.x + jit, cy, s * flip, s, rot, [1, 0.2, 0.1, 0.3 * beat * fade], 1);   // its coals flare with the beat
    if (!G.paused && chance(0.08)) G.parts.add({ shape: 'glow', x: c.x + rnd(-8, 8), y: cy, vx: rnd(-10, 10), vy: rnd(-70, -30), life: rnd(0.5, 1), size: rnd(5, 9), size2: 0, col: RED, a: 0.9 * fade });
  }
}
