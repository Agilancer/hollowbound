// Creature life. How each kind of creature moves (its gait, data/gaits.js), what it does when nothing is going on, how it
// answers at range and up close, and how the creatures of a pack work together. brain.js tickMob calls in here; the
// pictures are transforms in gfx/draw.js (stoneK, sleepK, downK, tumble, sniffK, recoverT, glyphs over the head).
//
// The governor first, because everything below adds danger: a hero hands out attack tokens (two blows, two shots, one
// heavy move at a time; an elite costs two), a creature without one circles at a distance, every blow is followed by a
// recovery in which the creature slumps, cannot act and takes more harm, and no more than six creatures hunt one hero.
//
// Out of scope on purpose: bosses and their adds, the Hulking Knights (their own kits), dungeons and raids (raid.js tuning).
// Every system has a switch in MOBPLAY (?mobplay=0 turns them all off, ?mobplay=-toss,-burrow some of them).
import { G, rnd, ri, clamp, pick, chance } from '../state.js';
import { hit, heal, die, sfxAt, elemRgb, elemCore } from './combat.js';
import { spawnProj, blast, flashFx, spr } from './effects.js';
import { SHAPES } from '../gfx/fx.js';
import { dropTo } from './body.js';
import { Mob } from './actor.js';
import { mobSprite } from '../gfx/sprites.js';
import { fxFoe } from '../gfx/spellfx/spellfx.js';
import { gaitFor, stoneOf, roleFor, tossOf } from '../data/gaits.js';

export const MOBPLAY = { tokens: 1, recover: 1, gaits: 1, feint: 1, toss: 1, shove: 1, flip: 1, blink: 1, wave: 1, burrow: 1, alert: 1, attend: 1, mender: 1, cower: 1, fear: 1,
  brute: 1, bones: 1, split: 1, dominoes: 1, doze: 1, statue: 1, meet: 1, scavenge: 1, fidget: 1, screen: 1 };
try { const q = new URLSearchParams(location.search).get('mobplay'); if (q != null) for (const w of q.split(',')) { if (w === '0') for (const k in MOBPLAY) MOBPLAY[k] = 0; else if (w === '1') for (const k in MOBPLAY) MOBPLAY[k] = 1; else if (w[0] === '-') MOBPLAY[w.slice(1)] = 0; else MOBPLAY[w] = 1; } } catch { /* (node) */ }
/** Is this system on for this creature: the switch, and a creature of the open world (not a boss, a knight, a dungeon's). */
const mine = (m) => !m.boss && !m.add && !m.raid && !(m.def && m.def.knight) && !(G.map && G.map.instance);
const on = (k, m) => !!MOBPLAY[k] && (!m || mine(m));
const hashS = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const near = (x, pad = 300) => Math.abs(x - G.cam.cx) < G.cam.viewW * 0.5 + pad;
const tally = (k) => { if (G.tally) G.tally[k] = (G.tally[k] || 0) + 1; };
const shake = (m, v) => { if (near(m.x, 0)) G.cam.shake = Math.max(G.cam.shake, m.elite || m.boss ? v : Math.min(4, v)); };      // (trash never rocks the screen past 4)

// ------------------------------------------------------------------ gaits: a few numbers each, read by gaitMove / idleMove
//  spd  speed;  circle  how far (in reaches) it waits without a token;  strafe  the sway of that wait;  burst/stop  skitter's
//  rhythm;  hop  the height of a hop (jump multiplier);  surge  shamble's stall-and-surge;  alt  hover height above you
export const GAITS = {
  walk: { spd: 1, circle: 1.35 }, stalker: { spd: 1.08, circle: 1.75, strafe: 46, feint: 0.3, scavenge: 1, fidget: ['sniff', 'scratch'] },
  skitter: { spd: 1.22, circle: 1.5, burst: [0.26, 0.5], stop: [0.12, 0.34], back: 110, fidget: ['twitch'] }, hopper: { spd: 1, circle: 1.4, hop: 0.44, fidget: ['hop'] },
  shamble: { spd: 1, circle: 1.3, surge: 2.4, fidget: ['twitch', 'sway'] }, lumber: { spd: 0.84, circle: 1.3, heavy: 1, steps: 78, fidget: ['stretch', 'stomp'] },
  guard: { spd: 0.94, circle: 1.35, screen: 1, fidget: ['look', 'stretch'] }, kite: { spd: 1.04, circle: 1.4, fidget: ['look'] }, blink: { spd: 0.96, circle: 1.4, fidget: ['look', 'sway'] },
  hover: { spd: 0.95, circle: 1.4, alt: 70 }, swoop: { spd: 1.2, circle: 1.4, swing: 230, dip: 150, scavenge: 1 }, burrow: { spd: 0.9, circle: 1.4, fidget: ['sway'] },
  perch: { spd: 1, circle: 1.5, scavenge: 1 }, sway: { spd: 0.72, circle: 1.3, fidget: ['sway'] },
};
/** First tick of a creature: its gait, its pack part, what it throws, and how it is found (asleep, as stone, on a perch). */
export function initMob(m) {
  m._mp = 1; const def = m.def || {}, ai = def.A?.ai || 'melee', ok = mine(m);
  m.gait = ok && MOBPLAY.gaits ? gaitFor(def, ai) : 'walk'; m.gp = GAITS[m.gait] || GAITS.walk;
  if (!ok) return;
  m.role = MOBPLAY.mender && roleFor(def, m.gait, hashS(def.id + ':role')) === 'mender' ? 'mender' : null;
  if (m.role === 'mender') m.priority = 0.15;                                        // (the Bot goes for the healer: brain.js pickTarget)
  const t = tossOf(def, m.gait); m.toss = MOBPLAY.toss && t && hashS(def.id + ':toss') % 2 === 0 ? t : null;        // half the melee kinds throw
  if (m.gait === 'perch' && !stoneOf(def)) m.gp = { ...GAITS.hopper, scavenge: 1 };        // (a bird off its perch goes in hops)
  m.heavy = !!m.gp.heavy; m.big = m.gait === 'lumber' && m.h >= 110;
  if (m.elite || m.child) return;
  if (m.gait === 'perch' && MOBPLAY.statue && m.spawn && m.spawn.plat) startAct(m, 'perch', { stone: stoneOf(def), max: 1e9 });
  else if (MOBPLAY.doze && ['stalker', 'lumber', 'shamble', 'walk', 'guard'].includes(m.gait) && hashS(m.uid + ':doze') % 100 < 15) startAct(m, 'doze', { max: 1e9 });
}

// ------------------------------------------------------------------ the governor: attack tokens
const CAP = { melee: 2, shot: 2, heavy: 1 };
/** How many creatures hunt this hero (cached a step). */
const huntN = (tg) => { if (tg._hF !== G.frame) { tg._hF = G.frame; tg._hN = hunters(tg); } return tg._hN; };
/** The caps for this hero now: a pack that has pulled four gets two heavy moves at once, and a hero below 40 % with three on it is
 *  blood in the water (three blows, two heavies, one howl, and they come faster for 3 s). */
function capOf(tg, kind) {
  let c = CAP[kind]; const n = huntN(tg);
  if (kind === 'heavy' && n >= 3) c = 2;
  if (tg.hp < tg.maxHp * 0.4 && n >= 3 && !tg.dead) { if (kind === 'melee') c = 3; if (kind === 'heavy') c = 2; blood(tg); }
  return c;
}
function blood(tg) {
  if ((tg._bloodT || 0) > G.time - 8) return; tg._bloodT = G.time;
  let howl = null; for (const o of G.actors) if (o.kind === 'mob' && !o.dead && o.aggro === tg && mine(o)) { o.atkT *= 0.7; o.spT = Math.min(o.spT ?? 9, 1.2); if (!howl || Math.abs(o.x - tg.x) < Math.abs(howl.x - tg.x)) howl = o; }
  if (howl) { howl.think('!!', 1.4); sfxAt('boss_roar', howl, 0.3); fxFoe('roar', howl, {}); tally('blood'); }
}
function holders(tg) { const L = tg._tok || (tg._tok = []); for (let i = L.length - 1; i >= 0; i--) { const h = L[i]; if (h.m.dead || h.m.hidden && h.kind !== 'heavy' || G.time > h.until) L.splice(i, 1); } return L; }
/** May m start a move of this kind (melee | shot | heavy) on tg now? take: claim it for dur seconds (wind-up + recovery). */
export function token(m, tg, kind, dur = 0, take = true) {
  if (!tg || tg.kind !== 'hero' || !on('tokens', m)) return true;
  const L = holders(tg), lane = m.elite ? 'e' + kind : kind; let used = 0;      // (an elite has a lane of its own: one of each, never the pack's)
  for (const h of L) { if (h.m === m && h.kind === lane) { if (take) h.until = Math.max(h.until, G.time + dur + 0.25); return true; } if (h.kind === lane) used += 1; }
  if (used && used + 1 > (m.elite ? 1 : capOf(tg, kind))) return false;
  if (take) L.push({ m, kind: lane, cost: 1, until: G.time + dur + 0.25 });
  return true;
}
/** Does m hold a token of this kind on tg right now? */
export function holding(m, tg, kind) { const L = tg && tg._tok; if (!L) return false; const lane = m.elite ? 'e' + kind : kind; for (const h of L) if (h.m === m && h.kind === lane && G.time <= h.until) return true; return false; }
export function dropToken(m) { const tg = m.aggro; if (tg && tg._tok) { const L = tg._tok; for (let i = L.length - 1; i >= 0; i--) if (L[i].m === m) L.splice(i, 1); } }
/** How many creatures hunt this hero (alerts, roars and sight stop at six). */
export function hunters(tg) { let n = 0; for (const o of G.actors) if (o.kind === 'mob' && !o.dead && o.aggro === tg) n++; return n; }
export const crowded = (tg) => !!MOBPLAY.alert && !(G.map && G.map.instance) && tg && tg.kind === 'hero' && hunters(tg) >= 6;
/** A blow has landed (brain.js attack releases a wind-up): the recovery. Heavy moves slump longer and the creature stops dead a breath. */
export function recover(m) {
  if (!on('recover', m)) return;
  const heavy = m.mvHeavy, t = heavy ? rnd(0.7, 1.0) : 0.4;
  m.recoverT = t + (m.busyT > 0 ? m.busyT : 0); if (heavy) m.stopT = 0.05;
  const tg = m.aggro; if (tg && tg._tok) for (const h of tg._tok) if (h.m === m) h.until = G.time + m.recoverT + 0.25;
  m.tokWait = G.time + m.recoverT + rnd(0.5, 1.3);                  // (then it waits its turn: the others in the ring get theirs)
}
/** The wind-up of a move (the plain blow, a signature, a throw): the tell grammar is drawn from windup / windup0 (draw.js). */
export function windUp(m, t, fn, name, heavy) { m.windup = m.windup0 = t; m.pending = fn; m.mvNow = name; m.mvHeavy = !!heavy; tally(name); }

// ------------------------------------------------------------------ floor warnings (also used by brain.js)
export const mark = (m, x, y, r, t) => { const d = { t: 0, danger: { x, y, r }, upd(dt) { this.t += dt; if (this.t >= t || m.dead) { this.danger = null; return false; } return true; }, draw(rd) { if (this.fx) return; const u = this.t / t, c = elemRgb(m.el); spr(rd, SHAPES.ring, x, y, r * 2 * (0.5 + 0.5 * u), 30, 0, [c[0], c[1], c[2], 0.3 + 0.5 * u], 1); } }; d.fx = fxFoe('mark', m, { x, y, r, t, d }); G.effects.push(d); return d; };
/** A straight warning along the floor: a thrust, a charge, a hook's reach (danger: false for one no step aside answers). */
export const lane = (m, x1, x2, y, t, danger = true) => { const lo = Math.min(x1, x2), hi = Math.max(x1, x2), d = { t: 0, danger: danger ? { x: (lo + hi) / 2, y, r: (hi - lo) / 2 + 20 } : null, upd(dt) { this.t += dt; if (this.t >= t || m.dead) { this.danger = null; return false; } return true; }, draw(rd) { if (this.fx) return; const u = this.t / t, c = elemRgb(m.el === 'phys' ? 'fire' : m.el); rd.rect(lo, y - 16, hi - lo, 16, [c[0], c[1], c[2], 0.1 + 0.22 * u], 1); rd.rect(lo, y - 3, hi - lo, 4, [c[0], c[1], c[2], 0.45 + 0.45 * u], 1); rd.rect(lo, y - 16, (hi - lo) * u, 2, [c[0], c[1], c[2], 0.7], 1); } }; d.fx = fxFoe('lane', m, { lo, hi, y, t, d, f: Math.sign(x2 - x1) || 1 }); G.effects.push(d); return d; };
const gy = (x, y) => { const p = dropTo(G.map.geo, x, y - 60); return p ? p.y : y; };
const dust = (x, y, n = 6, k = 1) => { if (!near(x)) return; G.parts.burst(x, y - 6, n, { shape: 'smoke', speed: 90 * k, life: 0.55, size: 24 * k, size2: 60 * k, col: [0.36, 0.3, 0.24], add: 0, a: 0.5, g: -30 }); };
const rubble = (x, y, n = 8, col = [0.42, 0.38, 0.34]) => { if (!near(x)) return; for (let i = 0; i < n; i++) G.parts.add({ shape: 'rock', x: x + rnd(-24, 24), y: y - rnd(4, 20), vx: rnd(-160, 160), vy: -rnd(260, 560), g: 1600, life: rnd(0.5, 0.9), size: rnd(7, 15), col, add: 0, spin: rnd(-10, 10), floor: y }); };
const stars = (m, t = 0.6) => { const e = { t: 0, upd(dt) { this.t += dt; return this.t < t && !m.dead; }, draw(rd) { const a = Math.min(1, (t - this.t) * 5); for (let i = 0; i < 3; i++) { const q = G.time * 6 + i * 2.1, x = m.x + Math.cos(q) * m.w * 0.45, y = m.y - m.h - 10 + Math.sin(q) * 6; spr(rd, SHAPES.star, x, y, 16, 16, q, [1, 0.92, 0.45, a], 1); } } }; G.effects.push(e); };

// ------------------------------------------------------------------ action states: one at a time, each with a hard limit
// k: doze | perch | wake | feed | meet | cower | flip | burrow | down | rise | lift | carried | thrown | dizzy | channel
// idle states end the moment the creature has a quarry; brk states end on a stagger; the rest own the body till done.
const ACT = {};
export function startAct(m, k, o = {}) { if (m.act) endAct(m, 'next'); const a = m.act = { k, t: 0, max: 4, fixed: !!ACT[k].own, ...o }; ACT[k].start?.(m, a); return a; }
export function endAct(m, why) { const a = m.act; if (!a) return; m.act = null; try { ACT[a.k].end?.(m, a, why); } catch (e) { console.error('mob act end', a.k, e); } }
/** The creature's action state for this step; true = it owned the body (brain.js tickMob returns). */
export function runAct(m, dt) {
  const a = m.act, D = ACT[a.k]; a.t += dt;
  if (a.t > a.max) { endAct(m, 'time'); return false; }
  if (D.idle && m.aggro) { endAct(m, 'aggro'); return false; }
  if (D.brk && a.t > 0.15 && (m.stagger > 0 || m.status.stun > 0 || m.status.freeze > 0)) { endAct(m, 'broken'); return false; }      // (the blow that started it does not end it)
  if (D.own) m.stagger = 0;
  return D.run(m, a, dt) !== false;
}
const stand = (m, dt, move = 0, want = {}) => { const b = m.body; b.speed = m.stats.speed * 0.45 * (m.gp?.spd || 1); b.step(G.map.geo, dt, move, want); };
const heroNear = (m, r, ry = 110) => { let best = null, bd = r; for (const h of G.heroes || []) { if (h.dead || h.team === m.team) continue; const d = Math.abs(h.x - m.x); if (d < bd && Math.abs(h.y - m.y) < ry) { bd = d; best = h; } } return best; };

ACT.doze = {
  start(m, a) { m.sleepK = m.sleepK || 0; a.t0 = G.time; },
  run(m, a, dt) { m.sleepK = Math.min(1, m.sleepK + dt * 2); if ((a.zt = (a.zt || 0) - dt) <= 0) { a.zt = 2.3; if (near(m.x, 0)) m.think('z', 2.2); }
    if ((m.hurtAt || 0) > a.t0 || m.aggro) return wake(m, m.aggro || m.hurtBy); const h = heroNear(m, 150, 90); if (h) return wake(m, h);
    stand(m, dt); },
  end(m) { m.sleepK = 0; if (m.glyph === 'z') m.glyphT = 0; },
};
function wake(m, h) { endAct(m, 'woke'); m.body.vy = -300; m.body.plat = null; m.think('!', 1); if (h && !crowded(h)) { m.aggro = h; m.aggroT = 10; } m.atkT = Math.max(m.atkT, 0.6); return true; }

// a gargoyle sits as stone (its eyes glint now and then), a bird sits on a ledge; either one comes off it when you come near
ACT.perch = {
  start(m, a) { a.t0 = G.time; const b = m.body, s = m.spawn; m._fly = m._fly ?? b.fly; b.fly = false; if (s && s.plat && !b.plat) { b.plat = s.plat; b.y = s.plat.y; b.x = clamp(b.x, s.plat.x1 + 20, s.plat.x2 - 20); } m.stoneK = a.stone ? 1 : 0; m.stone = a.stone; },
  run(m, a, dt) {
    if (a.stone && (a.gl = (a.gl || rnd(1, 4)) - dt) <= 0) { a.gl = 4; if (near(m.x, 0)) { const x = m.x + m.face * m.w * 0.18, y = m.y - m.h * 0.78; flashFx({ shape: 'glow', x, y, w: 22, h: 22, col: [1, 0.25, 0.15], dur: 0.45, a: 0.9 }); flashFx({ shape: 'glow', x: x + m.face * 9, y, w: 18, h: 18, col: [1, 0.25, 0.15], dur: 0.45, a: 0.9 }); } }
    if (!a.stone && (a.bob = (a.bob || rnd(1, 3)) - dt) <= 0) { a.bob = rnd(1.5, 4); m.peekK = 1; if (chance(0.4)) m.body.face = -m.body.face; }
    const hit = (m.hurtAt || 0) > a.t0, h = heroNear(m, a.stone ? 220 : 260, 200) || m.aggro || (hit ? m.hurtBy : null); if (h || hit) { endAct(m, 'roused'); startAct(m, 'wake', { stone: a.stone, h: h && !h.dead && G.actors.includes(h) ? h : null, max: a.stone ? 0.6 : 0.2 }); return true; }
    if (m.peekK > 0) m.peekK = Math.max(0, m.peekK - dt * 3);
    stand(m, dt); },
  end(m, a, why) { if (why !== 'roused') { m.stoneK = 0; if (m._fly) m.body.fly = true; } },
};
ACT.wake = { own: 1,
  start(m, a) { if (a.stone) { sfxAt('hit_heavy', m, 0.5); m.downShake = 1; } },
  run(m, a, dt) { const u = a.t / a.max; if (a.stone) { m.stoneK = 1 - u; if (G.frame % 4 === 0 && near(m.x)) G.parts.add({ shape: 'rock', x: m.x + rnd(-m.w * 0.4, m.w * 0.4), y: m.y - rnd(m.h * 0.2, m.h * 0.9), vx: rnd(-60, 60), vy: -rnd(40, 160), g: 1500, life: 0.7, size: rnd(5, 10), col: [0.5, 0.5, 0.54], add: 0, spin: 8, floor: m.y }); }
    m.tumble = Math.sin(a.t * 40) * 0.03 * (1 - u); stand(m, dt); },
  end(m, a) { m.stoneK = 0; m.tumble = 0; m.downShake = 0; m.stone = false; if (a.stone) { rubble(m.x, m.y, 10, [0.5, 0.5, 0.54]); shake(m, 3); } if (m._fly) { m.body.fly = true; m.body.plat = null; m.body.vy = -260; }
    else { m.body.vy = -240; m.body.plat = null; } m.think('!', 1); if (a.h && !a.h.dead && !crowded(a.h)) { m.aggro = a.h; m.aggroT = 10; } m.atkT = Math.max(m.atkT, 0.35); },
};
// scavengers (hounds, ghouls, crows) go to what died lately and feed: the fight leaves its aftermath
ACT.feed = { idle: 1,
  run(m, a, dt) { const dx = a.x - m.x;
    if (Math.abs(dx) > 18 && !a.at) { const b = m.body; if (b.fly) { b.speed = m.stats.speed * 0.6; b.step(G.map.geo, dt, Math.sign(dx), { down: m.y < a.y - 30, up: m.y > a.y + 10 }); } else stand(m, dt, Math.sign(dx)); if (a.t > 3) endAct(m, 'lost'); return; }
    if (!a.at) { a.at = a.t; a.max = a.t + rnd(3, 6); m.body.face = Math.sign(dx) || m.face; if (m._fly0 == null && m.body.fly) { m._fly0 = 1; } }
    m.sniffK = 0.6 + 0.4 * Math.abs(Math.sin(a.t * 7)); if (G.frame % 20 === 0 && near(m.x, 0)) G.parts.add({ shape: 'dot', x: m.x + m.face * m.w * 0.4, y: m.y - 8, vx: rnd(-50, 50), vy: -rnd(80, 160), g: 1200, life: 0.5, size: 4, col: [0.5, 0.05, 0.05], add: 0, floor: m.y });
    stand(m, dt); },
  end(m) { m.sniffK = 0; m._fly0 = null; },
};
// two or three of a kind drift together and stand facing one another, bobbing: they are talking
ACT.meet = { idle: 1,
  run(m, a, dt) { const o = a.o; if (!o || o.dead || o.aggro || !o.act || o.act.k !== 'meet') { endAct(m, 'parted'); return false; }
    const dx = a.x - m.x; if (Math.abs(dx) > 10 && a.t < 3) { stand(m, dt, Math.sign(dx)); return; }
    m.body.face = o.x > m.x ? 1 : -1; if ((a.bt = (a.bt || rnd(0.2, 0.9)) - dt) <= 0) { a.bt = rnd(0.5, 1.3); m.squash = -0.08; if (chance(0.25)) m.body.vy = -170, m.body.plat = null; if (chance(0.12) && near(m.x, 0)) m.think('...', 1.4); }
    stand(m, dt); },
};
// low on life (not the undead, not the big ones): a moment of fear, backing off along its own ledge, then a desperate blow
ACT.cower = { brk: 1,
  start(m) { m.think('!!', 1.3); m.downShake = 0.5; },
  run(m, a, dt) { const tg = m.aggro, b = m.body, p = b.plat; let mv = 0;
    if (tg && p) { const away = m.x >= tg.x ? 1 : -1; if (Math.abs(m.x - a.x0) < 160 && m.x + away * 30 > p.x1 + 10 && m.x + away * 30 < p.x2 - 10) mv = away; }
    b.speed = m.stats.speed * 0.9; b.step(G.map.geo, dt, mv, {}); if (tg) b.face = tg.x > m.x ? 1 : -1; m.peekK = 0.6; },
  end(m) { m.downShake = 0; m.peekK = 0; m.atkT = 0; m.desperate = true; },
};
// the archer's leap back, loosing a shot at the top of it
ACT.flip = { own: 1,
  start(m, a) { const b = m.body; b.plat = null; b.vy = -620; b.vx = a.dir * 330; m.squash = 0.12; tally('flip'); m.mvNow = 'flip'; },
  run(m, a, dt) { const b = m.body, tg = m.aggro; b.speed = m.stats.speed; const ev = b.step(G.map.geo, dt, 0, {}); if (tg) b.face = tg.x > m.x ? 1 : -1; m.tumble = -a.dir * Math.sin(Math.min(1, a.t / 0.55) * Math.PI) * 0.5;
    if (!a.shot && (b.vy > -60 || a.t > 0.3)) { a.shot = true; if (tg && !tg.dead && token(m, tg, 'shot', 0.4)) shoot(m, tg, 0.8, 520); }
    if (ev === 'land' || (b.plat && a.t > 0.1)) { m.squash = -0.2; endAct(m, 'landed'); } },
  end(m) { m.tumble = 0; m.atkT = Math.max(m.atkT, 0.5); },
};
// the worm: down into the floor, a mound running along it, a ring of rubble, and up out of it under you
ACT.burrow = { own: 1,
  start(m, a) { a.ph = 'dive'; a.x0 = m.x; const b = m.body; b.vy = -380; b.plat = null; m.mvNow = 'erupt'; tally('burrow');
    // the mound: a hump of earth with stones riding it, running along the floor; it swells and shakes before it breaks
    const D = [0.16, 0.12, 0.08], S0 = [0.72, 0.6, 0.44], S1 = [0.86, 0.76, 0.6];
    G.effects.push({ upd() { return m.act === a && !m.dead; }, draw(rd) { if (a.ph !== 'under' && a.ph !== 'rise') return;
      const k = (a.ph === 'rise' ? 1 + 0.35 * Math.min(1, (a.t - a.t1) / 0.7) : 1) * 1.5, sh = a.ph === 'rise' ? Math.sin(G.time * 70) * 3 : 0, x = m.x + sh, y = m.y, w = Math.max(70, m.w * 0.9) * k, run = a.ph === 'under' ? Math.sin(G.time * 18) * 2 : 0;
      spr(rd, SHAPES.glow, x, y - 4, w * 1.6, 26 * k, 0, [0, 0, 0, 0.5], 0);
      spr(rd, SHAPES.smoke, x, y - 10 * k + run, w * 1.08, 38 * k, 0, [D[0], D[1], D[2], 0.95], 0); spr(rd, SHAPES.smoke, x, y - 11 * k + run, w, 32 * k, 0, [S0[0], S0[1], S0[2], 0.95], 0); spr(rd, SHAPES.smoke, x, y - 17 * k + run, w * 0.55, 20 * k, 0, [S1[0], S1[1], S1[2], 0.9], 0);
      for (let i = 0; i < 4; i++) { const q = i * 1.7 + m.uid, ox = Math.sin(q) * w * 0.3, oy = -12 * k - Math.abs(Math.sin(G.time * 9 + q)) * 6 * k; spr(rd, SHAPES.rock, x + ox, y + oy + run, 13 + (i % 2) * 6, 11 + (i % 2) * 5, q + G.time * (i % 2 ? 3 : -2), i % 2 ? S1 : S0, 0); } } }); },
  run(m, a, dt) { const b = m.body, tg = m.aggro, f = a.dir;
    if (a.ph === 'dive') { b.speed = m.stats.speed * 0.6; b.step(G.map.geo, dt, f, {}); m.tumble = f * Math.min(1.35, a.t * 4); if (a.t > 0.18 && (b.plat || a.t > 0.5)) { a.ph = 'under'; a.t0 = a.t; m.hidden = true; m.alpha = 0; m.tumble = 0; dust(m.x, m.y, 9, 1.2); rubble(m.x, m.y, 6); b.vx = 0; if (!b.plat) b.place(G.map.geo, m.x, m.y - 20); a.p = b.plat; sfxAt('hit_heavy', m, 0.35); } return; }
    if (a.ph === 'under') { const p = a.p, tx = tg && !tg.dead && tg.body.plat === p ? tg.x : m.x + f * 200, dx = tx - m.x, v = 215 * 0.75 * dt;
      if (Math.abs(dx) > 8) b.x = clamp(b.x + Math.sign(dx) * Math.min(Math.abs(dx), v), p.x1 + 20, p.x2 - 20); b.y = p.y;
      if (G.frame % 12 === 0 && near(m.x)) { for (let i = 0; i < 3; i++) G.parts.add({ shape: 'dot', x: m.x + rnd(-20, 20), y: m.y - 6, vx: rnd(-90, 90), vy: -rnd(160, 320), g: 1500, life: 0.5, size: rnd(4, 7), col: [0.78, 0.66, 0.5], add: 0, floor: m.y }); G.parts.add({ shape: 'smoke', x: m.x - f * 30, y: m.y - 10, vx: -f * 40, vy: -30, life: 0.6, size: 24, size2: 56, col: [0.6, 0.52, 0.42], add: 0, a: 0.45, front: true }); }
      if (a.t - a.t0 > 1.5 || Math.abs(dx) < 12) { a.ph = 'rise'; a.t1 = a.t; a.ring = mark(m, m.x, m.y - 4, 80, 0.7); }
      return; }
    if (a.ph === 'rise') { m.downShake = 1; if (G.frame % 2 === 0 && near(m.x)) G.parts.add({ shape: 'rock', x: m.x + rnd(-50, 50), y: m.y - 2, vx: rnd(-40, 40), vy: -rnd(80, 220), g: 1500, life: 0.4, size: rnd(5, 9), col: [0.4, 0.34, 0.28], add: 0, floor: m.y });
      if (a.t - a.t1 >= 0.7) { a.ph = 'up'; a.t2 = a.t; m.hidden = false; m.alpha = 1; m.downShake = 0; b.plat = null; b.vy = -640; m.lunge = 1; rubble(m.x, m.y, 12); dust(m.x, m.y, 10, 1.4); shake(m, 4);
        blast({ owner: m, x: m.x, y: m.y - 40, r: 80, ry: 70, dmg: () => ({ amount: m.dmg * 1.15 * rnd(0.85, 1.15), crit: false }), el: 'phys', hopts: { kb: 1.1, mv: 'erupt' }, big: true }); m.mvHeavy = true; }
      return; }
    b.speed = m.stats.speed; const ev = b.step(G.map.geo, dt, 0, {}); m.tumble = Math.sin(Math.min(1, (a.t - a.t2) / 0.5) * Math.PI) * 0.18 * f;
    if (ev === 'land' || (b.plat && a.t - a.t2 > 0.15)) { m.squash = -0.3; endAct(m, 'up'); } },
  end(m) { m.hidden = false; m.alpha = 1; m.tumble = 0; m.downShake = 0; m.burrowT = rnd(4, 7); recover(m); },
};
// a skeleton falls to a heap of bones on its first death and gets up again, unless the heap is struck
ACT.down = { own: 1,
  start(m) { m.downK = 0; m.think('?', 0.8); tally('bones');
    if (near(m.x)) for (let i = 0; i < 6; i++) G.parts.add({ shape: 'shard', x: m.x + rnd(-m.w * 0.6, m.w * 0.6), y: m.y - 12, vx: rnd(-140, 140), vy: -rnd(120, 300), g: 1700, life: 3, size: rnd(8, 13), col: [0.9, 0.86, 0.74], add: 0, spin: 10, floor: m.y - 3, front: true }); },      // (bones strewn round the heap)
  run(m, a, dt) { m.downK = Math.min(1, m.downK + dt * 5); const b = m.body; if (!b.plat) { b.speed = 0; b.step(G.map.geo, dt, 0, {}); }
    if (a.t > 1.1 && G.frame % 9 === 0 && near(m.x)) { const s = chance(0.5) ? 1 : -1, d = rnd(40, 90); G.parts.add({ shape: 'shard', x: m.x + s * d, y: m.y - 4, vx: -s * d / 0.45, vy: -420, g: 1866, life: 0.45, size: rnd(7, 12), col: [0.9, 0.86, 0.74], add: 0, spin: 12 }); }
    if (a.t > a.max - 0.35) { m.downK = Math.max(0, 1 - (a.t - (a.max - 0.35)) / 0.35 * 1.15); m.downShake = 1; } },
  end(m, a, why) { m.downK = 0; m.downShake = 0; if (m.dead) return; m.hp = Math.max(m.hp, Math.round(m.maxHp * 0.4)); m.squash = 0.18; m.scaleK = 1.15; m.think('!', 0.9); m.atkT = 0.8; sfxAt('mob_die_bone', m, 0.4); },
};
// the brute: steps to its small friend, hoists it, rears back and throws it at you
ACT.lift = { brk: 1,
  start(m, a) { tally('brute_toss'); G._toss = G.time + 3; },
  run(m, a, dt) { const o = a.ally, tg = m.aggro, b = m.body;
    if (!o || o.dead || !tg || tg.dead) { endAct(m, 'lost'); return false; }
    if (!a.got) { const dx = o.x - m.x; if (Math.abs(dx) > m.w * 0.5 + 12 && a.t < 0.8) { b.speed = m.stats.speed; b.step(G.map.geo, dt, Math.sign(dx), {}); return; }
      a.got = a.t; startAct(o, 'carried', { by: m, max: 3 }); m.act = a; windUp(m, 0.58, null, 'brute_toss', true); m.pending = null; b.face = tg.x > m.x ? 1 : -1; }
    if (!o.act || o.act.k !== 'carried') { endAct(m, 'lost'); return false; }
    m.windup = Math.max(0, 0.58 - (a.t - a.got)); b.face = tg.x > m.x ? 1 : -1; stand(m, dt);
    if (m.windup <= 0) { // the throw: two turns over the arc, the landing ring shown for the whole flight
      const p = tg.body.plat || dropTo(G.map.geo, tg.x, tg.y - 20), T = 0.8, g = 1800, sd = Math.sign(m.x - tg.x) || 1, tx = p ? clamp(tg.x + sd * 80, p.x1 + 20, p.x2 - 20) : tg.x + sd * 80, ty = p ? p.y : tg.y, x0 = o.x, y0 = o.y;      // (80 short: the stars are on it, not on you)
      mark(m, tx, ty - 4, 85, T + 0.05); endAct(o, 'thrown'); startAct(o, 'thrown', { vx: (tx - x0) / T, vy: (ty - y0 - 0.5 * g * T * T) / T, g, T, dir: Math.sign(tx - x0) || 1, by: m, tg, p, max: 2.5 });
      m.lunge = 1; m.mvHeavy = true; sfxAt('swing_heavy', m, 0.6); endAct(m, 'thrown'); recover(m); } },
  end(m, a, why) { m.windup = 0; G._toss = 0; const o = a.ally; m.btT = 15; if (why !== 'thrown' && o && o.act && o.act.k === 'carried') endAct(o, 'dropped'); },
};
ACT.carried = { own: 1,
  run(m, a) { const by = a.by; if (!by || by.dead || !by.act || by.act.k !== 'lift') { endAct(m, 'dropped'); return false; }
    const b = m.body; b.plat = null; b.vx = b.vy = 0; b.x = by.x - by.face * 8; b.y = by.y - by.h * 0.86 - Math.sin(G.time * 20) * 2; b.face = by.face; m.tumble = Math.sin(G.time * 62.8) * 0.25; },
  end(m) { m.tumble = 0; },
};
ACT.thrown = { own: 1,
  run(m, a, dt) { const b = m.body; a.vy += a.g * dt; const nx = b.x + a.vx * dt, ny = b.y + a.vy * dt; m.tumble = a.dir * (a.t / a.T) * Math.PI * 4;
    let land = null; if (a.vy > 0) for (const p of G.map.geo.plats) if (nx >= p.x1 && nx <= p.x2 && b.y <= p.y + 0.01 && ny >= p.y && (!land || p.y < land.y) && (p === a.p || !a.p || p.y > a.p.y + 4 || a.t > a.T + 0.3)) land = p;      // (over the ledges between: it lands where it was thrown)
    b.x = clamp(nx, 30, G.map.geo.w - 30); b.y = ny; b.plat = null;
    if (land) { b.y = land.y; b.plat = land; b.vx = b.vy = 0; m.squash = -0.35; dust(m.x, m.y, 10, 1.2); shake(m, 4); if (near(m.x, 0) && G.time - (G._stopT2 || 0) > 0.3) { G._stopT2 = G.time; G.hitStop = Math.max(G.hitStop || 0, 0.05); }
      const by = a.by; blast({ owner: m, x: m.x, y: m.y - 30, r: 85, ry: 60, dmg: () => ({ amount: (by && !by.dead ? by.dmg : m.dmg) * 0.85 * rnd(0.85, 1.15), crit: false }), el: 'phys', hopts: { kb: 1, mv: 'brute_toss' } });
      m.thrownOnce = true; endAct(m, 'landed'); startAct(m, 'dizzy', { max: 0.6 }); if (a.tg && !a.tg.dead) { m.aggro = a.tg; m.aggroT = 10; } return; }
    if (b.y > G.map.geo.h + 100) { b.place(G.map.geo, b.x, null); endAct(m, 'lost'); } },
  end(m) { m.tumble = 0; },
};
ACT.dizzy = { own: 1, start(m, a) { stars(m, a.max); }, run(m, a, dt) { m.tumble = Math.sin(a.t * 14) * 0.08; stand(m, dt); }, end(m) { m.tumble = 0; m.atkT = Math.min(m.atkT, 0.3); } };
// the mender's channel: a green thread to a hurt friend; any blow breaks it
ACT.channel = { brk: 1,
  start(m, a) { m.priority = 0.85; m.think('+', a.max); tally('mend'); const o = a.ally, c = [0.4, 1, 0.55];
    G.effects.push({ upd() { return !!m.act && m.act === a && !m.dead && !o.dead; }, draw(rd) { const u = Math.min(1, a.t / a.T), x0 = m.x, y0 = m.cy - m.h * 0.2, x1 = o.x, y1 = o.cy, n = 9;
      const pt = (k) => [x0 + (x1 - x0) * k, y0 + (y1 - y0) * k - Math.sin(k * Math.PI) * 30];
      for (let i = 0; i < n; i++) { const [ax, ay] = pt(i / n), [bx, by] = pt((i + 1) / n), len = Math.hypot(bx - ax, by - ay), ang = Math.atan2(by - ay, bx - ax);
        spr(rd, SHAPES.ribbon, (ax + bx) / 2, (ay + by) / 2, len + 4, 12, ang, [c[0], c[1], c[2], 0.35 + 0.3 * u], 1); spr(rd, SHAPES.ribbon, (ax + bx) / 2, (ay + by) / 2, len + 2, 4, ang, [0.85, 1, 0.9, 0.7 + 0.3 * u], 1); }
      for (let j = 0; j < 4; j++) { const k = (G.time * 1.6 + j / 4) % 1, [fx, fy] = pt(k); spr(rd, SHAPES.glow, fx, fy, 20, 20, 0, [0.8, 1, 0.85, 0.9 * Math.sin(k * Math.PI)], 1); }      // (motes flowing to the friend)
      spr(rd, SHAPES.glow, x1, y1, o.w + 40 * u, o.h * 0.8 + 30 * u, 0, [c[0], c[1], c[2], 0.25 * u], 1); spr(rd, SHAPES.glow, x0, y0, 50, 50, 0, [c[0], c[1], c[2], 0.5 + 0.3 * Math.sin(G.time * 20)], 1); } }); },
  run(m, a, dt) { const o = a.ally; if (!o || o.dead) { endAct(m, 'lost'); return false; } m.castT = Math.max(m.castT, 0.5); m.body.face = o.x > m.x ? 1 : -1; stand(m, dt);
    if (a.t >= a.T) { heal(o, o.maxHp * 0.15); if (near(o.x)) G.parts.burst(o.x, o.cy, 12, { shape: 'mote', speed: 80, life: 0.9, size: 12, col: [0.6, 1, 0.65], g: -160, spread: o.w * 0.5 }); endAct(m, 'done'); } },
  end(m, a, why) { m.priority = 0.15; m.mendT = 12; if (m.glyph === '+') m.glyphT = 0; if (why === 'broken' || why === 'hurt') { if (near(m.x)) G.parts.burst(m.x, m.cy, 8, { shape: 'glow', speed: 140, life: 0.35, size: 14, col: [0.5, 1, 0.6] }); m.think('!', 0.6); } },
};

// ------------------------------------------------------------------ every step: notices, alerts, timers (brain.js tickMob)
/** The bits that run every step whatever the creature is doing; returns true when the creature is gone or stunned by it. */
export function lifeTick(m, dt) {
  if (m.child && G.time > m.dieAt) { m.dead = true; m.deadT = 0.6; m.hp = 0; return true; }      // (a slime's leftovers melt away)
  if (m.scaleK > 1) m.scaleK = Math.max(1, m.scaleK - dt * 1.2);
  if (m.sniffK > 0 && (!m.act || m.act.k !== 'feed')) m.sniffK = Math.max(0, m.sniffK - dt * 2);
  if (m.peekK > 0 && (!m.act || m.act.k === 'meet')) m.peekK = Math.max(0, m.peekK - dt * 3);
  if (m.fuse > 0) { m.fuse -= dt; m.flash = Math.sin(m.fuse * 38) > 0 ? 0.55 : 0; m.flashCol = [1, 0.15, 0.08]; if (m.fuse <= 0) { pop(m, m.fuseBy); return true; } }
  if (!m.aggro && m.hp < m.maxHp && !m.act && mine(m) && G.time - (m.hurtAt || 0) > 6) m.hp = Math.min(m.maxHp, m.hp + m.maxHp * 0.2 * dt);      // (left alone, it mends: no old scratch wakes it again)
  if (m.alertIn > 0 && (m.alertIn -= dt) <= 0) { const tg = m.alertTg; m.alertTg = null;
    if (!m.aggro && tg && !tg.dead && !crowded(tg)) { if (m.act && (ACT[m.act.k].idle || m.act.k === 'doze')) endAct(m, 'alert'); m.alerted = true; m.aggro = tg; m.aggroT = 10; m.body.face = tg.x > m.x ? 1 : -1; if (m.body.plat) { m.body.vy = -150; m.body.plat = null; } m.atkT = Math.max(m.atkT, 0.4); } }
  // a quarry found and a quarry lost
  if (m.aggro && m._agg !== m.aggro) { onAggro(m); }
  else if (!m.aggro && m._agg) { m.feinted = false; m.blinked = false; if (!m._agg.dead && !m._agg.remove && on('attend', m) && near(m.x, 0)) m.think('?', 1.2); }
  m._agg = m.aggro;
  if (m.mendT > 0) m.mendT -= dt; if (m.btT > 0) m.btT -= dt; if (m.tossT > 0) m.tossT -= dt; if (m.flipT > 0) m.flipT -= dt; if (m.burrowT > 0) m.burrowT -= dt; if (m.waveT > 0) m.waveT -= dt; if (m.shoveT > 0) m.shoveT -= dt;
  return false;
}
function onAggro(m) {
  const tg = m.aggro; if (!mine(m) || !tg || tg.kind !== 'hero') return;
  if (m.act && (ACT[m.act.k].idle)) endAct(m, 'aggro');
  if (m.alerted) { m.alerted = false; return; }                                        // (an alerted creature does not pass it on)
  if (!MOBPLAY.alert) return;
  const kin = []; for (const o of G.actors) if (o !== m && o.kind === 'mob' && !o.dead && !o.aggro && !(o.alertIn > 0) && mine(o) && sameGround(m, o) && Math.abs(o.x - m.x) < 320 && (o.def.arch === m.def.arch || o.def.id === m.def.id) && !(o.act && o.act.k === 'perch')) kin.push(o);
  if (!kin.length || G.time - (m._shoutT || 0) < 6) { if (G.time - (m._shoutT || 0) > 6 && near(m.x, 0)) m.think('!', 1); return; }
  m._shoutT = G.time; m.think('!', 1.1); if (m.body.plat) { m.body.vy = -200; m.body.plat = null; }
  if (hunters(tg) >= 4) return;
  kin.sort((a, b) => Math.abs(a.x - m.x) - Math.abs(b.x - m.x));
  for (let i = 0; i < Math.min(2, kin.length); i++) { const o = kin[i]; o.alertIn = rnd(0.2, 0.6); o.alertTg = tg; o._shoutT = G.time; tally('alert'); }
}
/** On the same foothold or one that joins it. */
const sameGround = (a, b) => { const p = a.body.plat || a.spawn?.plat, q = b.body.plat || b.spawn?.plat; return !!p && !!q && (p === q || p.nl === q || p.nr === q) || a.body.fly && b.body.fly && Math.abs(a.y - b.y) < 200; };

// ------------------------------------------------------------------ blows taken and deaths (combat.js, through G.mobHooks)
function hurt(m, src, amt, opts) {
  const root = src && (src.owner || src); if (root && root.kind === 'hero') { m.hurtAt = G.time; m.hurtBy = root; if (m.evadeT > 0 && Math.abs(root.x - m.x) < 400) m.evadeT = 0; }      // (struck on its way home: it turns and fights)
  if (m.act && m.act.k === 'channel') endAct(m, 'hurt');
  if (m.act && (m.act.k === 'doze' || m.act.k === 'meet' || m.act.k === 'feed')) endAct(m, 'hurt');
  if (!m.dead && m.hp > 0 && m.hp < m.maxHp * 0.22 && !m.cowered && on('cower', m) && !m.def.undead && !m.elite && !['lumber', 'guard', 'perch', 'burrow', 'swoop', 'hover'].includes(m.gait) && m.aggro && !m.act && Math.abs(m.aggro.x - m.x) < 260 && chance(0.12)) { m.cowered = true; startAct(m, 'cower', { x0: m.x, max: 1.2 }); tally('cower'); }
  if (m.ai === 'exploder' && on('dominoes', m) && opts && opts.ff && !m.fuse) { m.fuse = 0.25; m.fuseBy = opts.ffBy || null; m.chain = opts.chain || null; }      // (a quarter second, three red blinks: lifeTick)
}
/** First death of a skeleton: down to a heap that gets up again (true = it did not die). */
function cheat(m, src, opts) {
  if (!on('bones', m) || m.boned || m.child) return false;
  const a = String(m.def.arch || ''); if (!(a === 'skeleton' || a.startsWith('skeleton') || m.def.undead && /bone|skelet|ossu/i.test(m.name))) return false;
  if (hashS(m.uid + ':bones') % 4 !== 0 || opts.dot || opts.ff) return false;
  m.boned = true; m.hp = 1; m.dots.length = 0; dropToken(m); startAct(m, 'down', { max: 3.2 }); sfxAt('mob_die_bone', m, 0.6); return true;
}
/** What died lately on this map (a new map starts with none). */
const remains = () => { if (!G.remains || G.remains.map !== G.map) { G.remains = []; G.remains.map = G.map; } return G.remains; };
function died(m, src, opts) {
  if (m.act) endAct(m, 'died');
  if (!mine(m)) return;
  // what died lies there a while for the scavengers
  const R = remains(); R.push({ x: m.x, y: m.y, plat: m.body.plat, t: G.time, n: 0 }); while (R.length > 12) R.shift();
  if (m.elite && on('fear')) for (const o of G.actors) if (o.kind === 'mob' && !o.dead && o !== m && mine(o) && Math.abs(o.x - m.x) < 500 && Math.abs(o.y - m.y) < 200) { o.status.fear = Math.max(o.status.fear, 2); o.think('!!', 1.6); }
  if (m.ai === 'exploder' && on('dominoes') && !m.popped) { m.popped = true; const by = src && (src.owner || src); m.flash = 0.6; m.flashCol = [1, 0.15, 0.08]; G.game.later(0.18, () => pop(m, by && by.kind === 'hero' ? by : m.fuseBy, true)); }
  if (on('split') && !m.child && (String(m.def.arch || '').startsWith('slime') || /slime|ooze|jelly|blob|droplet/i.test(m.name))) split(m);
}
G.mobHooks = { hurt, cheat, died };

// ------------------------------------------------------------------ the exploders' dominoes and the slimes' leftovers
/** A beetle goes off: its own blast (brain.js) or, killed or caught in another's, a pop that hurts its own kind too. */
export function pop(m, by, dead) {
  const x = m.x, y = m.cy, r = 150, chain = m.chain || { n: 0, f: null }; chain.n++;
  if (!dead) { m.popped = true; m.hp = 0; die(m, by && !by.dead ? by : null, { el: 'fire' }); }
  // its own blast reaches heroes only when it went off at them (the telegraphed suicide), never when it was killed or set off by another
  if (!dead && !m.chain) blast({ owner: m, x, y, r, dmg: () => ({ amount: m.dmg * 1.8, crit: false }), el: 'fire', hopts: { kb: 1.4, mv: 'explode' }, big: true });
  else if (near(x)) { G.parts.burst(x, y, 18, { shape: 'flame', speed: 260, life: 0.45, size: 30, size2: 6, col: [1, 0.5, 0.1] }); G.parts.add({ shape: 'wave', x, y, life: 0.3, size: 30, size2: r * 2.2, asp: 0.7, col: [1, 0.7, 0.3], a: 0.8 }); sfxAt('explode', m, 0.7); }
  const hb = by && !by.dead && !crowded(by) ? by : null;
  for (const o of G.actors) { if (o === m || o.kind !== 'mob' || o.dead || o.hidden || !mine(o) || Math.abs(o.x - x) > r + o.w * 0.4 || Math.abs(o.cy - y) > r) continue;
    if (by && !o.tagged) o.tagged = by;
    hit(hb && !o.aggro ? hb : null, o, o.maxHp * (o.ai === 'exploder' ? 1 : o.elite ? 0.08 : 0.35), { el: 'fire', kb: 1.2, dir: Math.sign(o.x - x) || 1, ff: true, ffBy: by, chain, mv: 'ff', silent: true, sig: true }); }
  if (near(x, 0)) { if (G.time - (G._popT || 0) > 0.16) { G._popT = G.time; G.hitStop = Math.max(G.hitStop || 0, 0.05); } shake(m, 5);
    if (chain.n > 1) { if (chain.f) chain.f.t = 1; chain.f = { x, y: y - 60, word: 'x' + chain.n, color: '#ffb640', t: 0, scale: 1 + chain.n * 0.1 }; G.floaters.push(chain.f); } }      // (one running count a chain)
  tally('pop');
}
function split(m) {
  let live = 0; for (const o of G.actors) if (o.kind === 'mob' && !o.dead) live++; if (live > (G.map.spawns.length || 20) * 1.2) return;
  for (const s of [-1, 1]) {
    const c = new Mob(m.def, m.x + s * 20, m.y, { lvl: m.lvl }); c.sprite = m.sprite || mobSprite(m.def, 'map'); c.scale = (m.scale || 1) * 0.62; c.h = m.h * 0.62; c.w = m.w * 0.62;
    c.maxHp = c.hp = Math.max(1, Math.round(m.maxHp * 0.3)); c.dmg = m.dmg * 0.6; c.xp = 0; c.child = true; c.dieAt = G.time + 20; c.spawn = null; c.aggro = m.aggro; c.aggroT = 10; c.tagged = m.tagged;
    c.body.plat = null; c.body.vy = -480; c.body.vx = s * 230; c.body.face = s; c.spawnT = 0.3; c._mp = undefined; G.actors.push(c);
  }
  tally('split');
}

// ------------------------------------------------------------------ moving: in a fight (brain.js, after the route is chosen)
/** How a gait moves toward (or round) its quarry. move: the walk the route chose; ctx: { dx, adx, dy, samePlat, link }. Returns the walk. */
export function gaitMove(m, tg, dt, move, want, c) {
  const gp = m.gp || GAITS.walk, b = m.body, t = G.time + m.uid * 1.7; m.gSpd = gp.spd;
  if (!MOBPLAY.gaits || m.gait === 'walk') return move;
  if (m.gait === 'swoop' && b.fly) {        // a pendulum through the quarry: low as it passes, high at each end
    m.swPh = (m.swPh ?? rnd(6)) + dt * 1.55 * (m.windup > 0 ? 0.35 : 1); const s = Math.sin(m.swPh), tx = tg.x + gp.swing * s, ty = tg.cy - 30 - gp.dip * Math.abs(s);
    want.up = m.cy > ty + 14; want.down = m.cy < ty - 14; m.gSpd = gp.spd * (0.75 + 0.5 * Math.abs(Math.cos(m.swPh))); return clamp((tx - m.x) / 70, -1, 1); }
  if (m.gait === 'hover' && b.fly) {        // above you (never out of a sword's reach for long), drifting; down to strike height to strike
    const alt = m.windup > 0 || m.atkT < 0.4 ? 10 : gp.alt + (m.uid % 2) * 14, ty = tg.cy - alt; want.up = m.cy > ty + 16; want.down = m.cy < ty - 16;
    if (move === 0 || c.adx < 420) { const sw = Math.sin(t * 0.9), dir = Math.sign(sw); if (Math.abs(sw) > 0.35 && !(m.windup > 0) && (c.adx > 110 || dir !== Math.sign(tg.x - m.x))) move = dir * 0.5; }
    return move; }
  if (c.link) { if (gp.hop) b.jumpMul = 1; return move; }                // (following a route: hops, drops and stairs as they are)
  if (m.gait === 'shamble') m.gSpd = gp.spd * (0.35 + 1.05 * Math.pow(Math.abs(Math.sin(t * gp.surge * 0.5)), 1.6));
  if (m.gait === 'skitter') { m.skT = (m.skT ?? 0) - dt; if (m.skT <= 0) { m.skOn = !m.skOn; m.skT = m.skOn ? rnd(gp.burst[0], gp.burst[1]) : rnd(gp.stop[0], gp.stop[1]); } if (!m.skOn && !(m.windup > 0)) { b.face = tg.x > m.x ? 1 : -1; return 0; } m.gSpd = gp.spd * 1.25;
    if (m.backT > 0) { m.backT -= dt; const away = m.x > tg.x ? 1 : -1, p = b.plat; if (!p || (m.x + away * 30 > p.x1 + 12 && m.x + away * 30 < p.x2 - 12)) return away; } }
  if (gp.hop && b.plat && move && !(m.windup > 0)) {                         // everything in hops (never off the end of its ledge)
    m.hopT = (m.hopT ?? 0) - dt; const p = b.plat, nx = m.x + move * 95; b.jumpMul = gp.hop;
    if (m.hopT <= 0 && nx > p.x1 + 16 && nx < p.x2 - 16) { want.jump = true; m.hopT = rnd(0.22, 0.45); m.squash = -0.1; } else if (m.hopT > 0.12) move = 0; }
  else if (gp.hop) b.jumpMul = 1;
  if (m.gait === 'lumber') footsteps(m);
  return move;
}
/** Where a creature without an attack token stands: off at circle x its reach, swaying (the stalkers' circling). */
export function postureDist(m, reachM, d) {
  const gp = m.gp || GAITS.walk, k = (gp.circle || 1.35) - 1;
  let w = Math.max(d, reachM + 50 + m.w * 0.6 + reachM * k * 0.5 + (m.slotRing || 0) * Math.max(70, m.w * 0.9) + (m.uid % 3) * 10);      // (clear of the two at its throat, and a body apart from each other)
  if (gp.strafe) w += gp.strafe * 0.5 * Math.sin(G.time * 1.7 + (m.slotRing || 0) * 0.4);      // (the ring sways together, not into one another)
  return w;
}
/** Feet that shake the floor a little (the big ones), at most a few puffs on screen at once. */
function footsteps(m) {
  const b = m.body; if (!b.plat) return; m._sd = (m._sd || 0) + Math.abs(b.vx) * G.dt; if (m._sd < (m.gp.steps || 78)) return; m._sd = 0;
  if (!near(m.x, 0) || G.time - (G._dustT || 0) < 0.06) return; G._dustT = G.time;
  G.parts.add({ shape: 'smoke', x: m.x - m.face * m.w * 0.2, y: m.y - 6, vx: -m.face * 30, vy: -30, life: 0.5, size: 18 + m.h * 0.08, size2: 46 + m.h * 0.2, col: [0.34, 0.3, 0.26], add: 0, a: 0.45, front: false });
  if (m.h > 150) { G.cam.shake = Math.max(G.cam.shake, 1.1); sfxAt('land', m, 0.25); }
}
/** Where the castle's men at arms stand: between you and their shooters. */
export function screenSide(m, tg) {
  if (!on('screen', m) || !m.gp?.screen || !m.slotSide) return;
  if (G.time - (m._scT || 0) < 1) { if (m._scS) m.slotSide = m._scS; return; } m._scT = G.time; m._scS = 0;
  for (const o of G.actors) if (o.kind === 'mob' && !o.dead && o !== m && o.rangedAtk && o.aggro === tg && Math.abs(o.x - tg.x) < 700 && Math.abs(o.y - m.y) < 80) { m._scS = m.slotSide = o.x >= tg.x ? 1 : -1; break; }
}

// ------------------------------------------------------------------ moving: nothing to fight
/** The idle walk as the gait has it, the creature's notice of a passer-by, fidgets, and the start of the idle states. */
export function idleMove(m, dt, move, want) {
  const b = m.body, gp = m.gp || GAITS.walk; m.gSpd = gp.spd; if (!mine(m)) return move;
  // attention: an idle creature turns to look at a hero who comes near; the timid ones stop and wonder a moment
  if ((m.atT = (m.atT ?? rnd(0.5)) - dt) <= 0) { m.atT = 0.45 + (m.uid % 5) * 0.03;
    const h = MOBPLAY.attend ? heroNear(m, 350, 160) : null; m.look = h;
    if (h && m.seenH !== h && !m.ai.match(/brute|charger|exploder|swarm|nova/) && Math.abs(h.x - m.x) > 160) { m.seenH = h; m.pauseT = 0.7; if (near(m.x, 0)) m.think('?', 0.7); }
    if (!h && m.seenH && chance(0.05)) m.seenH = null;
    if (!m.act && !m.elite && near(m.x, G.cam.viewW)) startIdle(m); }      // (idle life where it can be seen: within a screen and a half)
  if (m.pauseT > 0) { m.pauseT -= dt; move = 0; }
  if (m.look && !m.look.dead && !move) b.face = m.look.x > m.x ? 1 : -1;
  if (!MOBPLAY.gaits) return move;
  const t = G.time * 0.5 + m.uid * 1.3, home = m.spawn || { x: m.x, y: m.y };
  if (b.fly && (m.gait === 'swoop' || m.gait === 'hover')) {            // loops round home: a figure of eight, or a slow bob
    const sw = m.gait === 'swoop', tx = home.x + (sw ? 170 : 90) * Math.sin(t * (sw ? 1.1 : 0.6)), ty = (home.y || G.map.geo.groundY) - 130 + (sw ? 40 * Math.sin(t * 2.2) : 18 * Math.sin(t * 1.3));
    want.up = m.y > ty + 10; want.down = m.y < ty - 10; m.gSpd = gp.spd * 0.55; return clamp((tx - m.x) / 80, -1, 1); }
  if (m.gait === 'shamble') m.gSpd = gp.spd * (0.3 + 0.9 * Math.pow(Math.abs(Math.sin(t * 2.4)), 1.6));
  if (m.gait === 'skitter' && move) { m.skT = (m.skT ?? 0) - dt; if (m.skT <= 0) { m.skOn = !m.skOn; m.skT = m.skOn ? rnd(0.3, 0.8) : rnd(0.3, 1.1); } if (!m.skOn) move = 0; else m.gSpd = gp.spd * 1.4; }
  if (gp.hop && b.plat && move) { m.hopT = (m.hopT ?? 0) - dt; const p = b.plat, nx = m.x + move * 90; b.jumpMul = gp.hop * 0.8; if (m.hopT <= 0 && nx > p.x1 + 16 && nx < p.x2 - 16) { want.jump = true; m.hopT = rnd(0.35, 0.8); m.squash = -0.1; } else if (m.hopT > 0.2) move = 0; }
  if (m.gait === 'lumber') footsteps(m);
  // a fidget in the pauses: a sniff, a scratch, a twitch, a stretch, a look round
  if (!move && b.plat && MOBPLAY.fidget && gp.fidget && (m.fidT = (m.fidT ?? rnd(1, 4)) - dt) <= 0) { m.fidT = rnd(2.5, 6); fidget(m, pick(gp.fidget)); }
  return move;
}
function fidget(m, k) {
  if (!near(m.x, 200)) return;
  if (k === 'sniff') m.sniffK = 1; else if (k === 'scratch') { m.downShake = 0.6; G.game.later(0.5, () => { if (!m.act) m.downShake = 0; }); }
  else if (k === 'twitch') { m.tumble = rnd(-0.12, 0.12); G.game.later(0.18, () => { if (!m.act) m.tumble = 0; }); }
  else if (k === 'sway') m.peekK = 0.8; else if (k === 'stretch') m.squash = 0.12;
  else if (k === 'stomp') { m.squash = -0.18; dust(m.x, m.y, 3, 0.8); } else if (k === 'hop') { if (m.body.plat) { m.body.vy = -220; m.body.plat = null; } }
  else if (k === 'look') m.body.face = -m.body.face;
}
/** Now and then an idle creature does something: lies down to sleep, goes to feed, drifts over to a friend. */
function startIdle(m) {
  m.idT = (m.idT ?? rnd(4, 12)) - 0.45; if (m.idT > 0 || !m.body.plat && !m.body.fly) return; m.idT = rnd(6, 14);
  const gp = m.gp || GAITS.walk;
  if (MOBPLAY.scavenge && gp.scavenge) { for (const r of remains()) { if (G.time - r.t > 20 || r.n >= 2 || Math.abs(r.x - m.x) > 400 || Math.abs(r.y - m.y) > (m.body.fly ? 400 : 20)) continue; if (!m.body.fly && r.plat !== m.body.plat) continue; r.n++; startAct(m, 'feed', { x: r.x + rnd(-20, 20), y: r.y, max: 9 }); tally('feed'); return; } }
  if (MOBPLAY.meet && m.body.plat && chance(0.3)) { const p = m.body.plat; for (const o of G.actors) { if (o === m || o.kind !== 'mob' || o.dead || o.aggro || o.act || o.body.plat !== p || o.def.arch !== m.def.arch || Math.abs(o.x - m.x) > 400 || !mine(o)) continue;
      const mid = clamp((m.x + o.x) / 2, p.x1 + 50, p.x2 - 50), gap = 26 + (m.w + o.w) * 0.25, s = m.x < o.x ? -1 : 1, T = rnd(4, 8); startAct(m, 'meet', { o, x: mid + s * gap, max: T }); startAct(o, 'meet', { o: m, x: mid - s * gap, max: T }); tally('meet'); return; } }
  if (MOBPLAY.doze && ['stalker', 'lumber', 'shamble', 'walk', 'guard'].includes(m.gait) && m.spawn && Math.abs(m.x - m.spawn.x) < 300 && hashS(m.uid + ':doze') % 100 < 15 && chance(0.3)) startAct(m, 'doze', { max: 1e9 });
  if (m.gait === 'perch' && MOBPLAY.statue && m.spawn && Math.abs(m.x - m.spawn.x) < 120 && chance(0.4)) startAct(m, 'perch', { stone: stoneOf(m.def), max: 1e9 });
}

// ------------------------------------------------------------------ fighting: what a creature does besides its blow and its signatures
/** The answers a creature has at range and up close: throw (can't reach you), shove (you're in its face), leap back, blink away,
 *  a wave along the floor, burrow, hoist a small friend and throw it, mend a hurt friend. true = it started one. */
export function extra(m, tg, dt, adx, dy) {
  if (!mine(m) || m.windup > 0 || m.busyT > 0 || m.status.stun > 0 || m.status.freeze > 0 || m.act) return false;
  const b = m.body, f = Math.sign(tg.x - m.x) || 1, gait = m.gait;
  // the mender first: a hurt friend near, nobody else mending close by
  if (m.role === 'mender' && on('mender') && !(m.mendT > 0) && (m.mtk = (m.mtk || 0) - dt) <= 0) { m.mtk = 0.5;
    let best = null; for (const o of G.actors) if (o.kind === 'mob' && !o.dead && o !== m && !o.boss && !o.elite && !o.hidden && !o.act && o.hp < o.maxHp * 0.6 && Math.abs(o.x - m.x) < 420 && Math.abs(o.y - m.y) < 160 && (!best || o.hp / o.maxHp < best.hp / best.maxHp)) best = o;
    if (best && !G.actors.some(o => o !== m && o.act && o.act.k === 'channel' && Math.abs(o.x - m.x) < 600)) { startAct(m, 'channel', { ally: best, T: 1.5, max: 1.7 }); return true; } }
  // the brute's throw: a small friend beside it, you a fair way off
  if (m.big && on('brute') && !(m.btT > 0) && !(G._toss > G.time) && adx > 200 && adx < 560 && Math.abs(dy) < 150 && b.plat && (m.bk = (m.bk || 0) - dt) <= 0) { m.bk = 0.6;
    let o = null; for (const q of G.actors) if (q.kind === 'mob' && !q.dead && q !== m && !q.elite && !q.boss && !q.body.fly && !q.thrownOnce && !q.act && mine(q) && q.h <= m.h * 0.65 && q.body.plat === b.plat && Math.abs(q.x - m.x) < 240) { o = q; break; }
    if (o && token(m, tg, 'heavy', 1.8)) { startAct(m, 'lift', { ally: o, max: 2.2 }); return true; } }
  // the worm goes under
  if (gait === 'burrow' && on('burrow') && !(m.burrowT > 0) && b.plat && tg.body.plat === b.plat && adx > 160 && adx < 380) {
    if (m.burrowT === undefined) { m.burrowT = rnd(1.5, 4); return false; }
    let under = 0; for (const o of G.actors) if (o.act && o.act.k === 'burrow' && near(o.x, 0)) under++;
    if (!under && token(m, tg, 'heavy', 3.5)) { startAct(m, 'burrow', { dir: f, max: 4 }); return true; } m.burrowT = 1; }
  // a creature that keeps its distance, cornered: the archer leaps back and shoots; the caster blinks away once a fight; otherwise a shove
  if (m.rangedAtk && adx < 140 && Math.abs(dy) < 70) {
    if (gait === 'kite' && on('flip') && !(m.flipT > 0) && b.plat && room(m, -f, 230)) { m.flipT = 6; startAct(m, 'flip', { dir: -f, max: 1.4 }); return true; }
    if (gait === 'blink' && on('blink') && !m.blinked && b.plat && blinkAway(m, tg)) return true;
    if (on('shove') && !(m.shoveT > 0) && adx < 110 && token(m, tg, 'melee', 0.8)) { m.shoveT = 6;
      windUp(m, 0.4, () => { m.lunge = 1; if (!tg.dead && Math.abs(tg.x - m.x) < 140 && Math.abs(tg.cy - m.cy) < 100) hit(m, tg, m.dmg * 0.5 * rnd(0.85, 1.15), { el: 'phys', kb: 0.6, mv: 'shove' });
        fxFoe('swing', m, { shape: 'slash', follow: m, ox: m.face * m.w * 0.5, oy: 0, w: m.w + 40, h: m.h * 0.7, flip: m.face < 0, col: [1, 0.85, 0.7], dur: 0.15 });
        G.game.later(0.25, () => { if (!m.dead && m.body.plat && room(m, -m.face, 160)) { m.body.vy = -420; m.body.vx = -m.face * 300; m.body.plat = null; } }); }, 'shove', false); return true; }
  }
  // a wave along the floor (casters and fungi): jump it
  if ((gait === 'blink' || gait === 'sway' || gait === 'hover' && !b.fly) && on('wave') && !(m.waveT > 0) && b.plat && tg.body.plat === b.plat && adx > 160 && adx < 560 && (m.wvk = (m.wvk || 0) - dt) <= 0) { m.wvk = 0.7;
    if (m.waveT === undefined) { m.waveT = rnd(2, 6); return false; }
    if (chance(0.5) && token(m, tg, 'heavy', 1.5)) { m.waveT = rnd(9, 13); const el = m.el === 'phys' ? 'shadow' : m.el, p = b.plat;
      windUp(m, 0.7, () => { m.castT = 1; groundWave(m, m.x + f * m.w * 0.4, p, f, el); }, 'wave', true); fxFoe('windup', m, { t: 0.7, name: 'wave', special: true }); m.flash = 0.7; m.flashCol = elemRgb(el); return true; }
    m.waveT = rnd(2, 4); }
  // can't come to grips: throw something
  if (m.toss && !m.rangedAtk && !(m.tossT > 0) && (m.unreach || 0) > 2 && adx < 640 && (m.tsk = (m.tsk || 0) - dt) <= 0) { m.tsk = 0.4;
    if (token(m, tg, 'shot', 1.4)) { m.tossT = rnd(5, 8); toss(m, tg); return true; } }
  return false;
}
/** Is there floor behind it to land on, dist along dir? */
function room(m, dir, dist) { const p = m.body.plat; if (!p) return false; const x = m.x + dir * dist; if (x > p.x1 + 20 && x < p.x2 - 20) return true; const q = dropTo(G.map.geo, x, m.y - 10); return !!q && q.y - m.y < 300 && x > 40 && x < G.map.geo.w - 40; }
function blinkAway(m, tg) {
  const p = m.body.plat, away = m.x >= tg.x ? 1 : -1; let x = null;
  for (const d of [300, 260, -300]) { const nx = tg.x + (d > 0 ? away : -away) * Math.abs(d); if (nx > p.x1 + 30 && nx < p.x2 - 30) { x = nx; break; } }
  if (x == null) return false;
  m.blinked = true; tally('blink'); const vfx = (vx, vy) => { if (!fxFoe('vanish', m, { x: vx, y: vy })) G.parts.burst(vx, vy, 12, { shape: 'smoke', speed: 90, life: 0.6, size: 36, size2: 80, col: [0.12, 0.1, 0.16], add: 0, a: 0.7 }); };
  vfx(m.x, m.cy); m.body.x = x; m.body.vx = 0; m.body.face = tg.x > x ? 1 : -1; m.spawnT = 0.25; vfx(x, p.y - m.h * 0.5); m.atkT = Math.min(m.atkT, 0.5); sfxAt('dash', m, 0.4); return true;
}
/** One aimed shot (the archer's, mid-leap). */
function shoot(m, tg, k, sp) { const a = Math.atan2(tg.cy - m.cy, tg.x - m.x); spawnProj({ owner: m, x: m.x + m.face * 20, y: m.cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, dmg: () => ({ amount: m.dmg * k * rnd(0.85, 1.15), crit: false }), el: m.el, fx: m.el === 'phys' ? 'arrow' : 'orb', hopts: { kb: 0.5, mv: 'flip' }, range: 640 }); sfxAt('shoot', m, 0.4); }
const TOSS = { bone: ['bone', 'phys', {}], glob: ['blob', 'poison', { poison: true }], rock: ['rock', 'phys', {}], ember: ['orb', 'fire', { burn: true }], web: ['blob', 'cold', { slow: 1.6, root: 0.5 }], javelin: ['javelin', 'phys', {}], knife: ['dagger', 'phys', { bleed: true }] };
/** A lobbed throw at a quarry out of reach: the landing marked for the whole flight. */
function toss(m, tg) {
  const [fx, el0, ho] = TOSS[m.toss] || TOSS.rock, el = m.toss === 'ember' && m.el !== 'phys' ? m.el : el0, p = tg.body.plat, tx = tg.x + (tg.body.vx || 0) * 0.3, ty = p ? p.y : tg.y, T = clamp(Math.abs(tx - m.x) / 520, 0.8, 1.0), g = 1300;
  mark(m, tx, ty - 4, 70, 0.45 + T);
  windUp(m, 0.45, () => { m.lunge = 0.8; const x0 = m.x + m.face * 16, y0 = m.y - m.h * 0.8; spawnProj({ owner: m, x: x0, y: y0, vx: (tx - x0) / T, vy: (ty - 30 - y0 - 0.5 * g * T * T) / T, grav: g, dmg: () => ({ amount: m.dmg * 0.6 * rnd(0.85, 1.15), crit: false }), el, fx, hopts: { kb: 0.6, mv: 'toss', ...ho, ...(ho.root ? { slow: 1.6 } : {}) }, range: 2200, exp: 60, size: m.toss === 'rock' ? 1.3 : 1 }); sfxAt('swing', m, 0.4); }, 'toss', false);
  fxFoe('windup', m, { t: 0.45, name: 'toss' });
}
/** A wave of the element rolling along the floor from the caster: jump it (danger.jump: the Bot hops instead of side-stepping). */
function groundWave(m, x0, p, f, el) {
  const col = elemRgb(el), core = elemCore(el), seen = new Set(), H = 54, sp = 390, L = 620; let x = x0, d = 0;
  const e = { t: 0, danger: { x, y: p.y - 30, r: 46, jump: true, vx: f * sp }, upd(dt) { this.t += dt; const step = sp * dt; x += f * step; d += step;
      const stop = d > L || x < p.x1 + 6 || x > p.x2 - 6 || m.dead && this.t > 2; this.danger.x = x;
      for (const h of G.actors) { if (!m.enemyOf(h) || seen.has(h) || Math.abs(h.x - x) > 26 + h.w * 0.3 || h.y < p.y - 40 || h.y > p.y + 6 || !h.body.plat) continue; seen.add(h); hit(m, h, m.dmg * 1.0 * rnd(0.85, 1.15), { el, kb: 0.9, mv: 'wave' }); }
      if (G.frame % 2 === 0 && near(x)) G.parts.add({ shape: el === 'fire' ? 'flame' : 'glow', x: x - f * 10, y: p.y - rnd(6, 40), vx: -f * 60, vy: -rnd(60, 160), life: 0.45, size: rnd(14, 26), size2: 4, col: chance(0.5) ? col : core, add: 1 });
      if (stop) this.danger = null; return !stop; },
    draw(rd) { const fl = 0.85 + 0.15 * Math.sin(this.t * 30), h = 38 * fl;
      spr(rd, SHAPES.glow, x - f * 30, p.y - 14, 150, 46, 0, [col[0], col[1], col[2], 0.5], 1);
      spr(rd, SHAPES.glow, x - f * 8, p.y - h * 0.45, 96, h * 1.35, 0, [col[0], col[1], col[2], 0.95], 1); spr(rd, SHAPES.glow, x, p.y - h * 0.4, 52, h * 0.9, 0, [core[0], core[1], core[2], 0.95], 1);
      rd.rect(Math.min(x0, x), p.y - 3, Math.abs(x - x0), 3, [col[0], col[1], col[2], 0.3], 1);
      for (let i = 0; i < 2; i++) { const yy = p.y - h - 14 - i * 13 - (this.t * 40 % 10); for (const s of [-1, 1]) spr(rd, SHAPES.px, x + s * 6, yy + 3, 16, 4, s * 0.75, [1, 1, 1, 0.95], 0); } } };      // (a chevron stack over the crest: jump it)
  G.effects.push(e); sfxAt('cast', m, 0.5); if (near(x0)) G.parts.burst(x0, p.y - 10, 10, { shape: 'glow', speed: 160, life: 0.4, size: 18, col });
}

/** (tools/shots/mobs.mjs) Make a creature do one of its things now: wave | toss | burrow | flip | lift | blink | mend | doze | perch | meet. */
export function force(m, what, o = {}) {
  const tg = m.aggro || G.player, f = Math.sign(tg.x - m.x) || 1, b = m.body;
  if (what === 'wave') { m.windup = 0; return windUp(m, 0.7, () => { m.castT = 1; groundWave(m, m.x + f * m.w * 0.4, b.plat, f, m.el === 'phys' ? 'shadow' : m.el); }, 'wave', true); }
  if (what === 'toss') { m.toss = m.toss || 'rock'; return toss(m, tg); }
  if (what === 'burrow') return startAct(m, 'burrow', { dir: f, max: 4 });
  if (what === 'flip') return startAct(m, 'flip', { dir: -f, max: 1.4 });
  if (what === 'lift') return startAct(m, 'lift', { ally: o.ally, max: 2.2 });
  if (what === 'blink') return blinkAway(m, tg);
  if (what === 'mend') return startAct(m, 'channel', { ally: o.ally, T: 1.5, max: 1.7 });
  if (what === 'doze') return startAct(m, 'doze', { max: 1e9 });
  if (what === 'perch') return startAct(m, 'perch', { stone: o.stone ?? stoneOf(m.def), max: 1e9 });
  if (what === 'meet') { const T = 8, gap = 26 + (m.w + o.o.w) * 0.25, mid = (m.x + o.o.x) / 2, s = m.x < o.o.x ? -1 : 1; startAct(m, 'meet', { o: o.o, x: mid + s * gap, max: T }); startAct(o.o, 'meet', { o: m, x: mid - s * gap, max: T }); }
  if (what === 'feed') { remains().push({ x: o.x, y: b.y, plat: b.plat, t: G.time, n: 0 }); return startAct(m, 'feed', { x: o.x, y: b.y, max: 9 }); }
}
