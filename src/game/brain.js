// Brains. Monsters wander their foothold, wake when struck (or when you come too close to
// the nasty ones) and chase along their platform. Heroes that are not under your thumb
// (auto-play, simulated players, party members, duel foes) are driven by Bot, which finds
// its way over ropes, drops and ledges with a small platform graph.
import { G, rnd, ri, clamp, pick, chance } from '../state.js';
import { TILE, SKILLS } from '../data/game.js';
import { hit, heal, sfxAt, elemRgb, elemCore } from './combat.js';
import { spawnProj, blast, zone, beam, nearestFoe, flashFx, spr } from './effects.js';
import { SHAPES } from '../gfx/fx.js';
import { cast, ready, reach, costOf } from './skillrun.js';
import { sigAllows, sigWants } from './sigs.js';
import { dropTo, STAIR } from './body.js';
import { encounterFor, planFor, focusFor, stepOk } from './raid.js';
import { fxFoe } from '../gfx/spellfx/spellfx.js';
import { folkTick, folkAfter, folkKill, habits, FOLK } from './folk.js';
import { initMob, lifeTick, runAct, gaitMove, idleMove, extra, token, holding, dropToken, recover, postureDist, screenSide, crowded, mark, lane, pop, MOBPLAY } from './mobplay.js';
// a monster's move asks the spell effects for its look (gfx/spellfx/foe.js); the plain picture when they are off
const foeFx = (kind, m, o) => { if (!fxFoe(kind, m, o)) flashFx(o); };
/** (tools/check_mobs.mjs) how often each move is used, when G.tally is set */
export const tally = (k) => { if (G.tally) G.tally[k] = (G.tally[k] || 0) + 1; };

// ------------------------------------------------------------------ monsters
const AGGRESSIVE = new Set(['brute', 'charger', 'exploder', 'swarm', 'boss', 'nova']);
export function tickMob(m, dt) {
  const b = m.body, geo = G.map.geo, st = m.status;
  if (m._mp === undefined) initMob(m);
  if (lifeTick(m, dt)) return;                                       // creature life (mobplay.js): alerts, fuses, a quarry found or lost
  if (m.act && runAct(m, dt)) return;                                // ...and its action state owns the body: asleep, stone, under the floor, thrown
  if (m.stopT > 0) { m.stopT -= dt; return; }                        // (the weight of its own heavy blow)
  if (m.stagger > 0) { dropToken(m); m.stagger -= dt; b.step(geo, dt, 0, {}); b.vx *= 0.9; return; }
  // who am I angry at (a train's creatures stay on the one who pulled them: folk.js)
  if (m.trainOf) { if (m.trainOf.dead || !G.actors.includes(m.trainOf)) m.trainOf = null; else { m.aggro = m.trainOf; m.aggroT = 10; } }
  if (m.aggro && (m.aggro.dead || m.aggro.remove || Math.abs(m.aggro.x - m.x) > 1500)) m.aggro = null;
  if (m.evadeT > 0 && evade(m, dt)) return;                          // lost its quarry far from home: back where it lives
  if (m.aggro) { m.aggroT -= dt; if (m.aggroT <= 0 && !m.boss) { m.aggro = null; m.threat.clear(); } }
  if (!m.aggro && !(m.evadeT > 0) && (m.boss || m.elite || AGGRESSIVE.has(m.ai) || m.def.guard || G.map.instance)) {
    m.lookT = (m.lookT || 0) - dt;
    if (m.lookT <= 0) { m.lookT = 0.5; const r = G.map.instance ? 2600 : m.boss ? 900 : 300; const t = nearestFoe(m, m.x, m.cy, r, null, G.map.instance ? 2000 : m.boss || b.fly ? 500 : 110); if (t && (m.boss || !crowded(t))) { m.aggro = t; m.aggroT = 10; } }
  }
  let move = 0; const want = {};
  const tg = m.aggro;
  const casting = m.boss ? encounterFor(m).tick(dt, tg) : false;          // a boss runs its encounter script (game/raid.js)
  if (st.fear > 0 && tg) move = tg.x > m.x ? -1 : 1;
  else if (tg) {
    const dx = tg.x - m.x, adx = Math.abs(dx), dy = tg.cy - m.cy; let keep = m.rangedAtk ? 330 : m.w * 0.5 + 34;
    const samePlat = b.fly || !b.plat || (tg.body.plat === b.plat) || Math.abs(tg.y - m.y) < 40;
    // personal space: attackers take places round their quarry on both sides, a second rank waits a step behind and
    // comes in for its blow; shooters each hold a distance of their own (slotOf, below)
    let slotted = false;
    if (adx > 400) m.feinted = false;                                 // (a fresh approach: one feint each)
    m.posture = false;
    if (!m.boss) {
      slotOf(m, tg, dt); screenSide(m, tg); const ring = m.slotRing || 0;
      if (m.rangedAtk) keep = 250 + ring * 85;
      else if (samePlat && adx < 700) {
        let d = keep + ring * clamp(m.w, 60, 120); const reachM = m.w * 0.5 + 58 + (m.def.reach || 0);
        // without an attack token it waits its turn off at a distance, circling (mobplay.js): the wolves round the fire
        // (a token is claimed when it commits to closing in, held through the blow and its recovery, then it waits its turn again)
        const ready = m.atkT <= 0.7 && !(m.tokWait > G.time) && adx < reachM + 260, gov = MOBPLAY.tokens && !G.map.instance && !m.def.knight && !m.add && tg.kind === 'hero';
        const turn = !gov || m.windup > 0 || m.recoverT > 0 || holding(m, tg, 'melee') || ready && token(m, tg, 'melee', 1.6);
        m.posture = !turn; if (m.posture) d = postureDist(m, reachM, d);
        else if (ring > 0 && (m.atkT <= 0.3 || m.windup > 0)) d = Math.min(d, reachM - 10);
        let side = m.slotSide, tx = tg.x + side * d; const p = b.plat;
        if (p && (tx < p.x1 + 16 || tx > p.x2 - 16)) { const ox = tg.x - side * d; if (ox > p.x1 + 16 && ox < p.x2 - 16 && ring === 0) { tx = ox; m.slotSide = -side; } else tx = clamp(tx, p.x1 + 16, p.x2 - 16); }
        slotted = true; if (Math.abs(tx - m.x) > 14) move = Math.sign(tx - m.x); else b.face = dx >= 0 ? 1 : -1;
      }
    }
    if (slotted) { /* walking to its place */ } else
    if (adx > keep + 12) move = Math.sign(dx); else if (m.rangedAtk && adx < keep - 120 && samePlat) move = -Math.sign(dx); else b.face = dx >= 0 ? 1 : -1;
    if (b.fly) { const alt = ((m.uid % 3) - 1) * 28; want.up = dy + alt < -24; want.down = dy + alt > 24; }      // (fliers come in at three heights)
    // the way to the quarry: along its own foothold and the ones that join it (terraces, stairs); across to another
    // foothold by the platform graph (hops, drops, stairs, never a rope); where there is no way it holds back from the
    // edge (each at its own distance: no pile at the ledge's end) until the leap below takes it over
    if (!b.fly && !b.plat && m.airTx != null) move = Math.abs(m.airTx - m.x) > 8 ? Math.sign(m.airTx - m.x) : 0;
    if (!b.fly && b.plat) {
      const p = b.plat, tp = tg.body.plat, nav = G.map.nav; m.airTx = null;
      let l = null; if (tp && tp !== p && nav && !(st.fear > 0)) { const rt = m.rt; if (rt && rt.cur === p && rt.to === tp && rt.nav === nav) l = rt.l; else { l = nextLink(nav, nav.ix.get(p), nav.ix.get(tp), m.x, m.stats.speed >= 0.95 ? 1 : 2); m.rt = { cur: p, to: tp, nav, l }; } }
      if (l && !(m.rangedAtk && adx < 520 && Math.abs(dy) < 140)) { move = steer(m.x, l, want); if (want.jump && !want.down) { m.airTx = l.tx + (l.type === 'gap' ? l.dir * 20 : 0); if (!move) b.vx = 0; } m.edgeT = 0; }
      else if (move) {
        const hold = tp && tp !== p ? 10 + (m.uid % 6) * 38 : 8, nx = m.x + move * 26;
        if (nx < p.x1 + hold || nx > p.x2 - hold) {
          const n = move < 0 ? p.nl : p.nr;
          if (n && (n.ground || !tp || tp === n || Math.abs(tg.y - m.y) < 60)) m.edgeT = 0;                // a neighbour to walk onto
          else if (tg.y > m.y + 60 && (nx < p.x1 + 8 || nx > p.x2 - 8) && nx > 40 && nx < geo.w - 40 && !p.ground) { m.edgeT = (m.edgeT || 0) + dt; if (m.edgeT < 1.2) move = 0; }
          else if (tg.body.rope) { m.pace = (m.pace || 0) + dt; move = Math.sin(m.pace * 1.3 + m.uid) > 0 ? -move : 0; }
          else move = 0;
        } else m.edgeT = 0;
      }
    }
    if (tg.body.rope && !m.rangedAtk && !b.fly && adx < 70) { m.pace = (m.pace || 0) + dt; move = Math.sin(m.pace * 1.6 + m.uid) > 0 ? 1 : -1; if (b.plat) { const nx = m.x + move * 30; if (nx < b.plat.x1 + 12 || nx > b.plat.x2 - 12) move = -move; } m.aggroT -= dt * 2; }
    move = gaitMove(m, tg, dt, move, want, { adx, dy, samePlat, link: !!(!b.fly && b.plat && tg.body.plat && tg.body.plat !== b.plat && m.rt && m.rt.l) });
    if (casting) { b.face = dx >= 0 ? 1 : -1; } else
    if (m.recoverT > 0) { m.recoverT -= dt; if (m.busyT > 0) m.busyT -= dt; } else            // the slump after a blow: it cannot act (mobplay.js recover)
    if (extra(m, tg, dt, adx, dy)) { /* a throw, a shove, a leap back, a wave, a burrow, a mend */ } else
    if (special(m, tg, dt, adx, dy)) { /* a signature move is under way */ } else
    attack(m, tg, dt, adx, dy);
    // out of reach on another foothold for a while: it leaps to where its quarry stands
    if (!m.raid && (!b.fly && tg.body.plat && b.plat && tg.body.plat !== b.plat && Math.abs(tg.y - m.y) > 60 && !m.rangedAtk || (G.map.instance && adx > 1200))) { m.unreach = (m.unreach || 0) + dt; if (m.unreach > (G.map.instance ? 5 : m.toss ? 14 : 9) && tg.body.plat) { m.unreach = 0; const p = tg.body.plat, nx = clamp(tg.x + (m.x > tg.x ? 1 : -1) * rnd(110, 200), p.x1 + 20, p.x2 - 20); G.parts.burst(m.x, m.cy, 10, { shape: 'smoke', speed: 80, life: 0.6, size: 40, size2: 80, col: [0.2, 0.15, 0.2], add: 0, a: 0.6 }); b.x = nx; b.y = p.y; b.plat = p; b.vx = b.vy = 0; m.spawnT = 0.3; m.atkT = Math.max(m.atkT, 0.8); } } else m.unreach = 0;
  } else {
    // idle wander: every ~1.6s pick stand / left / right; turn at the edge of the foothold
    m.thinkT -= dt; m.slotSide = 0; m.slotRing = 0;
    if (m.spawn && m.spawn.plat && !b.fly && b.plat && !m.boss && (Math.abs(b.plat.y - m.spawn.plat.y) > 60 || Math.abs(m.x - m.spawn.x) > 900) && MOBPLAY.alert && !G.map.instance) m.evadeT = 12;      // (stranded away from home: walk back)
    if (m.thinkT <= 0) {
      // mostly on the move: a stroll of a few seconds one way, a short pause, then on again
      m.thinkT = rnd(1.4, 4.2); m.move = pick([0, -1, 1, -1, 1, m.move || 1]);
      if (b.plat && !m.move) { const rope = geo.ropes.find(q => Math.abs(q.x - m.x) < 120 && (Math.abs(q.y1 - b.plat.y) < 6 || Math.abs(q.y2 + 14 - b.plat.y) < 30)); if (rope) { m.move = m.x >= rope.x ? 1 : -1; m.thinkT = rnd(1.2, 2.2); } }   // never stand guard on a rope
      if (!m.move) m.thinkT = rnd(0.6, 1.4);
    }
    move = m.move;
    // a beat: its own foothold and the ground that joins it (terraces, solid stairs), never far from where it lives
    if (b.plat && move) { const p = b.plat, nx = m.x + move * 30, n = move < 0 ? p.nl : p.nr, home = m.spawn ? m.spawn.x : null;
      if ((nx < p.x1 + 12 || nx > p.x2 - 12) && !(n && n.ground && p.ground)) m.move = move = -move;
      else if (home != null && (m.x - home) * move > 620) m.move = move = -move; }

    if (b.fly) { const hy = (m.spawn ? m.spawn.y : geo.groundY) - 130; want.up = m.y > hy + 30; want.down = m.y < hy - 30; }
    move = idleMove(m, dt, move, want);                             // the gait's own idle: loops, hops, a pause to look at you, a fidget, a nap
  }
  if (st.stun > 0 || st.freeze > 0 || m.windup > 0 || casting || m.recoverT > 0 && !(m.backT > 0)) move = 0;
  const walk = tg ? 1 : 0.45;
  b.speed = m.stats.speed * walk * (st.slow > 0 ? 0.55 : 1) * (st.fear > 0 ? 1.3 : 1) * (m.gSpd || 1);
  const back = tg && m.posture && move && Math.sign(tg.x - m.x) !== move && b.plat && !b.fly; if (back) b.speed *= 0.6;      // (waiting its turn it backs off facing you, it never turns its back)
  const ev = b.step(geo, dt, move, want); b.jumpMul = 1; if (tg && m.posture && b.plat && Math.abs(tg.x - m.x) > 20) b.face = tg.x > m.x ? 1 : -1; if (!tg) m.posture = false;
  if (ev === 'land' && m.heavy) m.squash = -0.25;
  if (!m.boss && !(m.busyT > 0) && !(m.windup > 0) && (b.plat || b.fly)) separate(m, dt);
  // touch: brushing against a monster hurts (the hop and the blink of invulnerability follow)
  if (!m.dead && !m.hidden && st.stun <= 0 && st.freeze <= 0) {
    for (const h of G.heroes) {
      if (h.dead || h.inv > 0 || h.team === m.team) continue;
      if (Math.abs(h.x - m.x) < (m.w + h.w) * 0.42 && h.y > m.y - m.h && h.y - h.h < m.y) hit(m, h, m.dmg * (bodyBlow(m, h) ? 0.4 : 0.15), { el: 'phys', kb: 1, mv: 'touch' });
    }
  }
}
/** Walk home after losing a quarry (a train's leader gone through a door, a long chase): no new quarry on the way; anything
 *  still out of reach after 12 s is home in a puff of smoke. */
function evade(m, dt) {
  const b = m.body, s = m.spawn, nav = G.map.nav; m.evadeT -= dt; m.aggro = null;
  if (!s || !s.plat || b.fly) { m.evadeT = 0; return false; }
  if (m.evadeT <= 0) { if (b.plat !== s.plat || Math.abs(m.x - s.x) > 300) { G.parts.burst(m.x, m.cy, 10, { shape: 'smoke', speed: 80, life: 0.6, size: 40, size2: 80, col: [0.2, 0.15, 0.2], add: 0, a: 0.6 }); b.place(G.map.geo, s.x, s.y - 10); m.spawnT = 0.3; } return false; }
  const want = {}; let move = 0;
  if (b.plat === s.plat) { if (Math.abs(s.x - m.x) < 40) { m.evadeT = 0; return false; } move = Math.sign(s.x - m.x); }
  else if (b.plat && nav) { const l = nextLink(nav, nav.ix.get(b.plat), nav.ix.get(s.plat), m.x, 1); if (l) move = steer(m.x, l, want); else { m.evadeT = Math.min(m.evadeT, 0.5); } }
  b.speed = m.stats.speed * 1.2; b.step(G.map.geo, dt, move, want); return true;
}
/** Is the creature throwing its body at you (a lunge, a charge, a dive, a swoop): then brushing it hurts in full. Otherwise
 *  touching it stings (mobplay.js: the danger is meant to come from the blows you can see coming, not from standing close). */
function bodyBlow(m, h) { if (!MOBPLAY.tokens || G.map.instance || m.add || m.def.knight) return true; if (m.stagger > 0) return false; const at = Math.sign(h.x - m.x) || 1;      // (a creature knocked into you by your own blow is not attacking you)
  return m.lunge > 0.4 && m.face === at || m.body.vx * at > 300 || m.body.fly && Math.abs(m.body.vy) > 120; }
/** A monster's place round its quarry: m.slotSide (-1 left of it, 1 right) and m.slotRing (0 = at arm's length, 1.. = the
 *  ranks behind; for shooters: its turn in the line of distances). Looked at again a few times a second; places stick. */
function slotOf(m, tg, dt) {
  m.slotT = (m.slotT || 0) - dt;
  if (m.slotT > 0 && m.slotTg === tg && m.slotSide) return;
  m.slotT = 0.3 + (m.uid % 5) * 0.03;
  const fresh = m.slotTg !== tg || !m.slotSide, my = fresh ? (m.x >= tg.x ? 1 : -1) : m.slotSide, d0 = Math.abs(m.x - tg.x), r0 = fresh ? 99 : m.slotRing; m.slotTg = tg;
  let ring = 0, same = 1, other = 0;
  for (const o of G.actors) {
    if (o === m || o.kind !== 'mob' || o.dead || o.aggro !== tg || o.rangedAtk !== m.rangedAtk || (Math.abs(o.y - m.y) > 70 && !(o.body.fly && m.body.fly))) continue;
    const set = o.slotTg === tg && o.slotSide, os = set ? o.slotSide : (o.x >= tg.x ? 1 : -1), or = o.boss ? -1 : set ? o.slotRing : 99, od = Math.abs(o.x - tg.x);
    const ahead = or < r0 || (or === r0 && (od < d0 - 4 || (Math.abs(od - d0) <= 4 && o.uid < m.uid)));
    if (m.rangedAtk) { if (ahead) ring++; continue; }
    if (os === my) { same++; if (ahead) ring++; } else other++;
  }
  let side = my;
  if (!m.rangedAtk && ring === same - 1 && same >= other + 2) { side = -my; ring = other; }      // the odd one out goes round to the open side
  m.slotSide = side; m.slotRing = Math.min(ring, 3);
}
/** Same-side monsters on one level never stand in one another: a soft push apart along the foothold. */
function separate(m, dt) {
  const b = m.body; let push = 0;
  for (const o of G.actors) {
    if (o === m || o.kind !== 'mob' || o.dead || o.hidden || o.team !== m.team) continue;
    const dy = o.y - m.y; if (dy > 60 || dy < -60) continue;
    const dx = m.x - o.x, ad = dx < 0 ? -dx : dx, sep = (m.w + o.w) * 0.45; if (ad >= sep) continue;
    push += (ad < 0.5 ? (m.uid > o.uid ? 1 : -1) : dx > 0 ? 1 : -1) * (1 - ad / sep) * (o.boss ? 2 : 1);
  }
  if (!push) return;
  const nx = b.x + clamp(push, -1, 1) * 130 * dt, p = b.plat;
  if (p ? nx > p.x1 + 10 && nx < p.x2 - 10 : nx > 40 && nx < G.map.geo.w - 40) b.x = nx;
}
function attack(m, tg, dt, adx, dy) {
  if (m.windup > 0) {
    if (m.feintT > 0 && (m.feintT -= dt) <= 0) { m.windup = 0; m.pending = null; m.peekK = 1; m.body.vx = -m.face * 240; m.atkT = rnd(0.5, 0.8); dropToken(m); return; }      // a feint: half a wind-up, and back
    m.windup -= dt; if (m.windup <= 0 && m.pending) { const f = m.pending; m.pending = null; if (!m.dead && m.status.stun <= 0 && m.status.freeze <= 0) { try { f(); } catch (e) { console.error('mob move failed', m.def && m.def.id, e); } recover(m); } } return; }
  if (m.boss) return;                                              // the encounter (raid.js) swings for bosses
  m.atkT -= dt; if (m.atkT > 0 || m.status.stun > 0 || m.status.freeze > 0) return;
  const el = m.el, kn = m.def.knight && !G.map.instance ? 1.8 : 1, dmg = () => ({ amount: m.dmg * kn * rnd(0.85, 1.15) * (m.status.weaken > 0 ? 0.7 : 1), crit: false });
  const T = (kind, d) => { if (token(m, tg, kind, d)) return true; m.atkT = 0.25 + (m.uid % 4) * 0.05; return false; };      // (the governor: mobplay.js token)
  const tele = (t, f) => { m.mvNow = m.ai; m.mvHeavy = m.ai === 'charger'; tally(m.ai); m.windup = m.windup0 = t; m.pending = f; m.flash = 0.6; m.flashCol = [1, 0.92, 0.6]; m.squash = -0.1; m.castT = 1; fxFoe('windup', m, { t, name: m.ai }); if (m.boss || m.elite) { const d = { t: 0, danger: { x: m.x, y: m.cy, r: m.w * 0.5 + 190 }, upd(dt) { this.t += dt; if (this.t >= t || m.dead) { this.danger = null; return false; } return true; }, draw() {} }; G.effects.push(d); } };
  const reachM = m.w * 0.5 + 58 + (m.def.reach || 0);              // (a polearm's plain blow lands from further off)
  if (m.ai === 'ranged' || m.ai === 'beamer') {
    if (adx < 560 && Math.abs(dy) < 150 && T('shot', 0.75)) { const gv = m.gait && m.gait !== 'walk' && !G.map.instance; m.atkT = gv ? rnd(1.5, 2.5) : rnd(1.8, 3); tele(0.35, () => { m.lunge = 0.8; const a = Math.atan2(tg.cy - m.cy, tg.x - m.x), sp = 430; spawnProj({ owner: m, x: m.x + m.face * 20, y: m.cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, dmg: gv ? () => { const d = dmg(); d.amount *= 1.2; return d; } : dmg, el, fx: el === 'phys' ? 'arrow' : 'orb', hopts: { kb: 0.6 }, range: 640 }); sfxAt('shoot', m, 0.4); }); }
  } else if (m.ai === 'caster') {
    if (adx < 620 && Math.abs(dy) < 260 && T('shot', 1.1)) { m.atkT = rnd(2.4, 3.6); const x = tg.x, y = tg.y; tele(0.2, () => { blast({ owner: m, x, y: y - 40, r: 95, dmg, el, hopts: { kb: 0.8 }, delay: 0.85, pillar: true, big: true }); sfxAt('cast', m, 0.5); }); }
  } else if (m.ai === 'nova') {
    if (adx < 150 && Math.abs(dy) < 110 && T('melee', 0.95)) { m.atkT = rnd(2.2, 3.2); tele(0.55, () => { blast({ owner: m, x: m.x, y: m.cy, r: 170, ry: 110, dmg, el, hopts: { kb: 1 }, big: true }); }); }
  } else if (m.ai === 'exploder') {
    if (adx < 70 && Math.abs(dy) < 90) { m.atkT = 9; tele(0.6, () => { if (MOBPLAY.dominoes && !G.map.instance && !m.add) return pop(m, null); blast({ owner: m, x: m.x, y: m.cy, r: 150, dmg: () => ({ amount: m.dmg * 1.8, crit: false }), el: 'fire', hopts: { kb: 1.4 }, big: true }); m.hp = 0; m.dead = true; m.deadT = 0.4; if (m.spawn) { m.spawn.alive = false; m.spawn.t = rnd(6, 11); } }); }
  } else if (m.ai === 'charger') {
    if (adx < 420 && adx > 120 && Math.abs(dy) < 60 && T('heavy', 1.5)) { m.atkT = rnd(3, 4.5); const f = Math.sign(tg.x - m.x) || 1; tele(0.5, () => { m.body.vx = f * 720; m.lunge = 1; m.stagger = 0.01; let t = 0; const seen = new Set(); G.effects.push({ upd(d) { t += d; m.body.vx = f * 720 * (1 - t / 0.5); for (const h of G.heroes) { if (seen.has(h) || h.dead || h.team === m.team) continue; if (Math.abs(h.x - m.x) < 60 && Math.abs(h.cy - m.cy) < 80) { seen.add(h); hit(m, h, m.dmg * 1.4, { el: 'phys', kb: 1.4 }); } } return t < 0.5 && !m.dead; }, draw() {} }); }); }
    else if (adx < reachM && Math.abs(dy) < 90 && T('melee', 0.85)) melee(m, tg, dmg, reachM);
  } else if (adx < reachM && Math.abs(dy) < 90 && T('melee', 0.85)) melee(m, tg, dmg, reachM);
}
// Signature moves. Each creature has two, picked from the set that suits its temperament by a hash of its id,
// so a Gravehound always pounces and howls while a Crowmask Sneak always vanishes and throws knives.
const hashId = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const MOVESETS = {
  melee: ['pounce', 'whirl', 'spikes', 'frenzy', 'slam', 'vanish', 'roar', 'cleave'], brute: ['slam', 'spikes', 'quake', 'roar', 'cleave', 'boulder'], swarm: ['pounce', 'frenzy', 'vanish', 'spit'],
  charger: ['pounce', 'quake', 'frenzy', 'cleave'], ranged: ['volley', 'bombs', 'vanish', 'snare', 'rain'], caster: ['rain', 'orbs', 'snare', 'vanish', 'ward', 'beam'], beamer: ['beam', 'orbs', 'rain'],
  nova: ['quake', 'orbs', 'ward', 'spikes'], exploder: ['pounce', 'frenzy'], fly: ['dive', 'volley', 'orbs', 'spit'], boss: [],
};
export function movesOf(m) { if (m.moves) return m.moves; if (m.def.moves) return (m.moves = m.def.moves);      // a creature with a kit of its own (the Hulking Castle Knights: its weapon's two moves)
  const set = MOVESETS[m.ai] || MOVESETS.melee, h = hashId(m.def.id); const a = set[h % set.length]; let b2 = set[(h >>> 8) % set.length]; if (b2 === a) b2 = set[(set.indexOf(a) + 1) % set.length]; return (m.moves = [a, b2]); }
function special(m, tg, dt, adx, dy) {
  if (m.boss || m.windup > 0 || m.busyT > 0) { if (m.busyT > 0) m.busyT -= dt; return m.busyT > 0; }
  m.spT = (m.spT ?? rnd(2.5, 6)) - dt; if (m.spT > 0 || m.status.stun > 0 || m.status.freeze > 0 || Math.abs(dy) > 170 || adx > 560) return false;
  if (!token(m, tg, 'heavy', 0, false)) { m.spT = 0.6; return false; }                           // (one heavy move at a hero at a time: mobplay.js)
  const mv = movesOf(m), name = mv[(m.spN = (m.spN || 0) + 1) % 2], el = m.el, b = m.body, f = Math.sign(tg.x - m.x) || 1, geo = G.map.geo;
  const SK = m.gait && m.gait !== 'walk' && !G.map.instance ? (m.elite ? 1.6 : 1.35) : 1;      // (with the governor on, a signature you could have stepped out of is worth more)
  const D = (k = 1) => () => ({ amount: m.dmg * k * SK * rnd(0.85, 1.15) * (m.status.weaken > 0 ? 0.7 : 1), crit: false });
  const wind = (t, fn) => { token(m, tg, 'heavy', t + 1); m.mvNow = name; m.mvHeavy = true; tally(name); m.windup = m.windup0 = t; m.pending = fn; m.flash = 0.7; m.flashCol = elemRgb(el === 'phys' ? 'fire' : el); m.castT = 1; fxFoe('windup', m, { t, name, special: true }); };
  const gy = (x) => { const p = dropTo(geo, x, tg.y - 60); return p ? p.y : tg.y; };
  // a Hulking Knight in the open field hits like its size: its weapon's moves are worth stepping out of (harder, and never
  // less than a share of the life of whoever stood in them, whatever the armour); dungeon and boss knights have their own numbers
  const KN = m.def.knight && !G.map.instance ? 2.4 : 1, fl = (s) => (KN > 1 ? s : 0);
  m.spT = (m.gait && m.gait !== 'walk' && !G.map.instance ? rnd(4, 7) : rnd(5, 9)) * (m.elite ? 0.7 : 1) * (m.def.knight && !G.map.instance ? 0.75 : 1); b.face = f;
  switch (name) {
    case 'pounce': if (adx < 90 || adx > 420 || !b.plat) return (m.spT = 1, false);
      wind(0.35, () => { b.plat = null; b.vy = -560; b.vx = clamp((tg.x - m.x) / 0.42, -900, 900); m.lunge = 1; m.busyT = 0.5; let t = 0; G.effects.push({ upd(d) { t += d; if (m.dead) return false; if (t > 0.12 && b.plat) { b.vx = 0; m.squash = -0.25; blast({ owner: m, x: m.x, y: m.y - 30, r: 85, dmg: D(1.2), el: 'phys', hopts: { kb: 1.1 } }); return false; } return t < 1.4; }, draw() {} }); }); return true;
    case 'slam': if (adx > 200) return (m.spT = 1, false);
      mark(m, m.x + f * 70, m.y - 4, 150, 0.7); wind(0.7, () => { m.squash = -0.3; G.cam.shake = Math.max(G.cam.shake, m.elite ? 6 : Math.min(4, 6)); blast({ owner: m, x: m.x + f * 70, y: m.y - 40, r: 150, ry: 80, dmg: D(1.5), el, hopts: { kb: 1.4, stun: 0.5 }, big: true }); }); return true;
    case 'quake': { mark(m, m.x, m.y - 4, 210, 0.8); wind(0.8, () => { m.squash = -0.3; G.cam.shake = Math.max(G.cam.shake, m.elite ? 8 : Math.min(4, 8)); for (const s2 of [-1, 1]) { let i = 0, t = 0; G.effects.push({ upd(d) { t += d; while (t > 0.07 && i < 6) { t -= 0.07; i++; const x = m.x + s2 * i * 62; blast({ owner: m, x, y: gy(x) - 26, r: 52, dmg: D(0.9), el, hopts: { kb: 0.8 }, pillar: i % 2 === 0, quiet: i % 2 === 1 }); } return i < 6 && !m.dead; }, draw() {} }); } }); return true; }
    case 'spikes': if (adx > 480) return (m.spT = 1, false);
      { const x0 = m.x; for (let i = 1; i <= 7; i++) mark(m, x0 + f * i * 60, m.y - 4, 34, 0.55 + i * 0.07); wind(0.5, () => { let i = 0, t = 0; G.effects.push({ upd(d) { t += d; while (t > 0.07 && i < 7) { t -= 0.07; i++; const x = x0 + f * i * 60; blast({ owner: m, x, y: gy(x) - 34, r: 40, ry: 70, dmg: D(1.1), el, hopts: { kb: 0.7 }, pillar: true, quiet: i % 2 === 0 }); for (let k = 0; k < 3; k++) G.parts.add({ shape: 'shard', x: x + rnd(-14, 14), y: gy(x), vy: -rnd(260, 520), g: 1500, life: 0.5, size: rnd(12, 22), col: elemCore(el), add: 0.3 }); } return i < 7 && !m.dead; }, draw() {} }); }); return true; }
    case 'whirl': if (adx > 150) return (m.spT = 1, false);
      wind(0.3, () => { m.busyT = 1.1; let t = 0, tk = 0; G.effects.push({ upd(d) { t += d; tk -= d; m.spin = 1; b.vx = f * 90; if (tk <= 0) { tk += 0.22; for (const h of G.heroes) if (!h.dead && h.team !== m.team && Math.abs(h.x - m.x) < m.w * 0.5 + 80 && Math.abs(h.cy - m.cy) < 100) hit(m, h, m.dmg * 0.6, { el: 'phys', kb: 0.5 }); foeFx('swing', m, { kind: 'whirl', shape: 'slash', follow: m, ox: 0, oy: 0, w: m.w + 150, h: m.h * 0.8, flip: (t * 9 | 0) % 2 === 0, col: [1, 0.85, 0.7], dur: 0.18, a: 0.6 }); } return t < 1.1 && !m.dead; }, draw() {} }); }); return true;
    case 'cleave': if (adx > 170) return (m.spT = 1, false);
      mark(m, m.x + f * 80, m.y - 4, 130, 0.5); wind(0.5, () => { m.lunge = 1; for (const h of G.heroes) if (!h.dead && h.team !== m.team && (h.x - m.x) * f > -30 && Math.abs(h.x - m.x) < m.w * 0.5 + 150 && Math.abs(h.cy - m.cy) < 120) hit(m, h, m.dmg * 1.6, { el: 'phys', kb: 1.5, bleed: true }); foeFx('swing', m, { kind: 'cleave', shape: 'slash', follow: m, ox: f * (m.w * 0.5 + 40), oy: 0, w: m.w + 190, h: m.h * 1.3, flip: f < 0, col: [1, 0.3, 0.25], dur: 0.2, grow: 0.2 }); }); return true;
    case 'frenzy': m.buffT = 6; m.aura = [1, 0.2, 0.15]; m.stats.speed *= 1.45; m.frenzy = true; foeFx('frenzy', m, { shape: 'ring', follow: m, ox: 0, oy: 0, w: 60, h: 60, col: [1, 0.2, 0.15], dur: 0.35, grow: 2.5 }); G.game.later(6, () => { if (m.frenzy) { m.frenzy = false; m.stats.speed /= 1.45; if (!m.elite) m.aura = null; } }); m.atkT = 0; return false;
    case 'roar': if (adx > 260) return (m.spT = 1, false);
      wind(0.45, () => { sfxAt('boss_roar', m, 0.35); foeFx('roar', m, { shape: 'ring', follow: m, ox: 0, oy: 0, w: 80, h: 60, col: [0.9, 0.85, 0.7], dur: 0.45, grow: 5 }); for (const h of G.heroes) if (!h.dead && h.team !== m.team && Math.abs(h.x - m.x) < 280 && Math.abs(h.cy - m.cy) < 140) { h.status.slow = Math.max(h.status.slow, 2.5); h.status.weaken = Math.max(h.status.weaken, 4); h.body.vx = Math.sign(h.x - m.x) * 300; } for (const o of G.actors) if (o.kind === 'mob' && !o.dead && o !== m && Math.abs(o.x - m.x) < 420 && !o.aggro && !crowded(tg)) { o.aggro = tg; o.aggroT = 10; } }); return true;
    case 'vanish': if (!tg.body.plat) return (m.spT = 1, false);
      wind(0.3, () => { const p = tg.body.plat || b.plat; if (!p) return; const nx = clamp(tg.x - tg.face * 70, p.x1 + 20, p.x2 - 20); if (!fxFoe('vanish', m, { x: m.x, y: m.cy })) G.parts.burst(m.x, m.cy, 12, { shape: 'smoke', speed: 90, life: 0.6, size: 36, size2: 80, col: [0.12, 0.1, 0.16], add: 0, a: 0.7 }); b.x = nx; b.y = p.y; b.plat = p; b.vx = b.vy = 0; b.face = tg.x > nx ? 1 : -1; m.spawnT = 0.25; m.atkT = 0.25; if (!fxFoe('vanish', m, { x: nx, y: p.y - m.h * 0.5 })) G.parts.burst(nx, p.y - m.h * 0.5, 12, { shape: 'smoke', speed: 90, life: 0.6, size: 36, size2: 80, col: [0.12, 0.1, 0.16], add: 0, a: 0.7 }); }); return true;
    case 'volley': wind(0.45, () => { const base = Math.atan2(tg.cy - m.cy, tg.x - m.x); for (let i = -1; i <= 1; i++) spawnProj({ owner: m, x: m.x + f * 20, y: m.cy, vx: Math.cos(base + i * 0.16) * 470, vy: Math.sin(base + i * 0.16) * 470, dmg: D(0.7), el, fx: el === 'phys' ? 'arrow' : 'orb', hopts: { kb: 0.5 }, range: 680 }); sfxAt('shoot', m, 0.4); }); return true;
    case 'bombs': for (let i = 0; i < 3; i++) { const x = tg.x + (i - 1) * 110; mark(m, x, gy(x) - 4, 70, 0.95 + i * 0.12); }
      wind(0.3, () => { for (let i = 0; i < 3; i++) { const x = tg.x + (i - 1) * 110 + rnd(-20, 20), T = 0.65 + i * 0.12; spawnProj({ owner: m, x: m.x, y: m.cy - 20, vx: (x - m.x) / T, vy: -420, grav: 1300, dmg: D(1.1), el: el === 'phys' ? 'fire' : el, fx: 'bomb', hopts: { kb: 1 }, range: 2000, exp: 75 }); } }); return true;
    case 'spit': wind(0.3, () => { const T = 0.6, e2 = el === 'phys' ? 'poison' : el; spawnProj({ owner: m, x: m.x + f * 16, y: m.cy, vx: (tg.x - m.x) / T, vy: -300, grav: 1000, dmg: D(0.8), el: e2, fx: 'blob', hopts: { poison: true, slow: 1.5, kb: 0.3 }, range: 1500, exp: 55 }); }); return true;
    case 'rain': { const cx = tg.x; mark(m, cx, gy(cx) - 4, 200, 1.5); wind(0.4, () => { for (let i = 0; i < 6; i++) { const x = cx + rnd(-180, 180); blast({ owner: m, x, y: gy(x) - 30, r: 58, dmg: D(0.9), el, hopts: { kb: 0.6 }, delay: 0.6 + i * 0.16, pillar: true, quiet: i % 2 === 1 }); } sfxAt('cast', m, 0.5); }); return true; }
    case 'orbs': wind(0.4, () => { for (let i = 0; i < 4; i++) { const a = -Math.PI / 2 + (i - 1.5) * 0.5; spawnProj({ owner: m, x: m.x, y: m.cy - 20, vx: Math.cos(a) * 240 + f * 120, vy: Math.sin(a) * 240, dmg: D(0.75), el, fx: 'orb', hopts: { kb: 0.5 }, range: 1200, home: true }); } sfxAt('cast_arcane', m, 0.4); }); return true;
    case 'snare': { const x = tg.x; mark(m, x, gy(x) - 4, 110, 0.8); wind(0.8, () => { zone({ owner: m, x, y: gy(x), rx: 110, ry: 80, dur: 4.5, tick: 0.6, dmg: D(0.3), el: el === 'phys' ? 'shadow' : el, hopts: { slow: 1.2 }, style: 'field' }); }); return true; }
    case 'ward': m.inv = 2.2; m.aura = elemRgb(el); foeFx('ward', m, { shape: 'ring', follow: m, ox: 0, oy: 0, w: m.w + 60, h: m.h + 40, col: elemRgb(el), dur: 2.2, grow: 0.15, a: 0.8 }); G.game.later(2.2, () => { if (!m.elite && !m.frenzy) m.aura = null; }); m.atkT = 0; return false;
    case 'beam': if (Math.abs(dy) > 70) return (m.spT = 1, false);
      wind(0.7, () => { m.busyT = 1.0; beam({ owner: m, dur: 1.0, len: 430, thick: 22, dmg: D(0.35), el: el === 'phys' ? 'arcane' : el, hopts: {}, tick: 0.2, origin: () => [m.x + m.face * m.w * 0.4, m.cy - m.h * 0.15] }); }); return true;
    case 'boulder': wind(0.6, () => { const T = 0.8; mark(m, tg.x, gy(tg.x) - 4, 95, T); spawnProj({ owner: m, x: m.x, y: m.y - m.h, vx: (tg.x - m.x) / T, vy: -520, grav: 1300, dmg: D(1.6), el: 'phys', fx: 'rock', hopts: { kb: 1.4, stun: 0.6 }, range: 2200, exp: 95, size: 1.8 }); }); return true;
    // ---- the Hulking Castle Knights' weapons (def.moves, read off each one's weapon brief by tools/gen_bestiary.mjs)
    case 'thrust': {          // a pike, a lance, an estoc: everything down the lane in front
      const L = m.w * 0.5 + 300; if (adx > L + 20 || Math.abs(dy) > 70) return (m.spT = 1, false);
      lane(m, m.x + f * m.w * 0.3, m.x + f * L, m.y - 2, 0.55);
      wind(0.55, () => { m.lunge = 1; for (const h of G.heroes) if (!h.dead && h.team !== m.team && (h.x - m.x) * f > -10 && Math.abs(h.x - m.x) < L + 16 && Math.abs(h.cy - m.cy) < 100) hit(m, h, m.dmg * 1.5 * KN, { el: 'phys', kb: 1.2, bleed: true, floor: fl(0.18) });
        foeFx('thrust', m, { kind: 'thrust', shape: 'thrust', follow: m, ox: f * (m.w * 0.3 + L * 0.5), oy: -m.h * 0.08, w: L, h: 44, flip: f < 0, col: [1, 0.92, 0.8], dur: 0.2 }); sfxAt('hit_heavy', m, 0.5); }); return true; }
    case 'hook': {            // a polehook, a guisarme: reaches out, bites and drags its catch to the knight's feet
      const L = m.w * 0.5 + 340; if (adx < 110 || adx > L || Math.abs(dy) > 70) return (m.spT = 1, false);
      lane(m, m.x + f * m.w * 0.3, m.x + f * L, m.y - 2, 0.6);
      wind(0.6, () => { m.lunge = 1; const got = []; for (const h of G.heroes) if (!h.dead && h.team !== m.team && (h.x - m.x) * f > 60 && Math.abs(h.x - m.x) < L + 16 && Math.abs(h.cy - m.cy) < 100) { hit(m, h, m.dmg * 0.9 * KN, { el: 'phys', kb: 0, noHop: true, slow: 1.2, floor: fl(0.10) }); if (!h.dead && !h.body.rope) got.push(h); }
        foeFx('thrust', m, { kind: 'hook', shape: 'thrust', follow: m, ox: f * (m.w * 0.3 + L * 0.5), oy: -m.h * 0.08, w: L, h: 30, flip: f > 0, col: [0.9, 0.86, 0.8], dur: 0.3 });
        if (got.length) { const to = m.x + f * (m.w * 0.5 + 46); let t = 0; m.atkT = Math.min(m.atkT, 0.35); G.effects.push({ upd(d) { t += d; for (const h of got) { const hb = h.body; if (h.dead || hb.rope) continue; let nx = hb.x + (to - hb.x) * Math.min(1, d * 14); if (hb.plat) nx = clamp(nx, hb.plat.x1 + 4, hb.plat.x2 - 4); hb.x = nx; hb.vx = 0; } return t < 0.28 && !m.dead; }, draw() {} }); sfxAt('gate', m, 0.4); } }); return true; }
    case 'sweep': {           // a flail, a glaive, a fauchard: one wide stroke on both sides
      const R = m.w * 0.5 + 170 + (m.def.reach || 0); if (adx > R - 20 || Math.abs(dy) > 90) return (m.spT = 1, false);
      mark(m, m.x, m.y - 4, R, 0.65); wind(0.65, () => { m.spin = 1; m.squash = -0.15; G.cam.shake = Math.max(G.cam.shake, m.elite ? 4 : Math.min(4, 4));
        for (const h of G.heroes) if (!h.dead && h.team !== m.team && Math.abs(h.x - m.x) < R && Math.abs(h.cy - m.cy) < 120) hit(m, h, m.dmg * 1.35 * KN, { el: 'phys', kb: 1.3, floor: fl(0.16) });
        for (const s2 of [1, -1]) foeFx('swing', m, { kind: 'sweep', shape: 'slash', follow: m, ox: s2 * R * 0.45, oy: 0, w: R * 1.1, h: m.h * 1.1, flip: s2 < 0, col: [1, 0.88, 0.72], dur: 0.22, grow: 0.2 }); sfxAt('hit_heavy', m, 0.5); }); return true; }
    case 'bolt': {            // a heavy crossbow, an arbalest: one long aim, one bolt that knocks its mark flat (jump it, or be elsewhere)
      if (adx < 150 || adx > 660 || Math.abs(dy) > 60) return (m.spT = 1, false);
      const y = m.cy - m.h * 0.05; lane(m, m.x + f * m.w * 0.4, m.x + f * 720, y + 8, 0.9, false);
      wind(0.9, () => { m.lunge = 0.8; spawnProj({ owner: m, x: m.x + f * m.w * 0.4, y, vx: f * 980, vy: 0, dmg: D(1.9 * KN), el: 'phys', fx: 'arrow', hopts: { kb: 1.5, stun: 0.3, floor: fl(0.22) }, range: 760, size: 1.7 }); sfxAt('shoot', m, 0.7); }); return true; }
    case 'ram': {             // a battering maul, a lance, a spiked shield: a charge down the length of its foothold
      const p = b.plat; if (!p || adx < 140 || adx > 640 || Math.abs(dy) > 60) return (m.spT = 1, false);
      const x1 = clamp(m.x + f * 660, p.x1 + 24, p.x2 - 24), dist = Math.abs(x1 - m.x); if (dist < 150) return (m.spT = 1, false);
      lane(m, m.x + f * m.w * 0.3, x1 + f * m.w * 0.4, m.y - 2, 0.7);
      wind(0.7, () => { const T = dist / 860, seen = new Set(); let t = 0; m.busyT = T + 0.25; m.lunge = 1;
        G.effects.push({ upd(d) { t += d; if (m.dead || m.status.stun > 0 || m.status.freeze > 0 || b.plat !== p) { b.vx = 0; return false; } b.vx = f * 860; b.face = f; m.lunge = 1;
          for (const h of G.heroes) { if (seen.has(h) || h.dead || h.team === m.team) continue; if (Math.abs(h.x - m.x) < m.w * 0.5 + 34 && Math.abs(h.cy - m.cy) < 90) { seen.add(h); hit(m, h, m.dmg * 1.6 * KN, { el: 'phys', kb: 1.7, stun: 0.4, floor: fl(0.22) }); } }
          if (G.frame % 3 === 0) G.parts.add({ shape: 'smoke', x: m.x - f * m.w * 0.3, y: m.y - 8, vx: -f * 60, vy: -40, life: 0.45, size: 26, size2: 60, col: [0.3, 0.26, 0.22], add: 0, a: 0.5, front: false });
          if (t >= T || (x1 - m.x) * f <= 0) { b.vx = f * 120; m.squash = -0.2; G.cam.shake = Math.max(G.cam.shake, m.elite ? 5 : Math.min(4, 5)); return false; } return true; }, draw() {} }); }); return true; }
    case 'guard': {           // a pavise, a tower shield: nothing in front of it bites until somebody gets behind it
      if (m.guardT > 0 || adx > 420) return (m.spT = 1, false);
      m.guardT = 3.4; m.spT = rnd(6, 9); const col = elemRgb(el === 'phys' ? 'holy' : el);
      G.effects.push({ upd(d) { m.guardT -= d; if (m.dead || m.guardT <= 0) { m.guardT = 0; m.takeMul = 1; return false; }
          let flanked = false; for (const h of G.heroes) if (!h.dead && h.team !== m.team && (h.x - m.x) * m.face < -24 && Math.abs(h.x - m.x) < 260 && Math.abs(h.cy - m.cy) < 130) { flanked = true; break; }
          m.takeMul = flanked || m.status.stun > 0 || m.status.freeze > 0 ? 1 : 0.3; this.open = m.takeMul === 1; return true; },
        draw(rd) { if (m.dead) return; const fc = m.face, a = this.open ? 0.25 : 0.75 + 0.2 * Math.sin(G.time * 9), x = m.x + fc * (m.w * 0.5 + 14);
          spr(rd, SHAPES.pillar, x, m.cy, 26, m.h * 1.05, 0, [col[0], col[1], col[2], a * 0.8], 1); spr(rd, SHAPES.slash, x + fc * 6, m.cy, m.h * 0.7, m.h * 1.15, fc > 0 ? 0 : Math.PI, [col[0], col[1], col[2], a * 0.5], 1); } });
      flashFx({ shape: 'ring', follow: m, ox: m.face * m.w * 0.4, oy: 0, w: 70, h: m.h, col, dur: 0.3, grow: 0.6 }); sfxAt('block', m, 0.6); return false; }
    case 'dive': if (!b.fly) return (m.spT = 1, false);
      wind(0.4, () => { m.busyT = 0.7; const sx = m.x, sy = m.y, tx = tg.x, ty = tg.y - 10; let t = 0, hitOnce = false; G.effects.push({ upd(d) { t += d; const u = Math.min(1, t / 0.7), k = u < 0.5 ? u * 2 : 2 - u * 2; b.x = sx + (tx - sx) * Math.min(1, u * 1.6); b.y = sy + (ty - sy) * k; m.lunge = 1; if (!hitOnce && u > 0.4) for (const h of G.heroes) if (!h.dead && h.team !== m.team && Math.abs(h.x - m.x) < 70 && Math.abs(h.cy - m.cy) < 90) { hit(m, h, m.dmg * 1.4, { el: 'phys', kb: 1.2 }); hitOnce = true; } return u < 1 && !m.dead; }, draw() {} }); }); return true;
  }
  return false;
}
function melee(m, tg, dmg, reachM) {
  m.mvNow = 'melee'; m.mvHeavy = false; tally('melee'); m.atkT = rnd(1.1, 1.9) / (m.ai === 'swarm' ? 1.5 : 1); m.windup = m.windup0 = m.ai === 'swarm' ? 0.32 : 0.42;
  if (m.gait === 'stalker' && MOBPLAY.feint && !m.feinted && !G.map.instance && chance(0.3)) {      // a feint: the real wind-up, cut off half way (the Bot may well step away from it)
    m.feinted = true; m.feintT = m.windup * 0.5; m.pending = null; m.lunge = 0.3; m.flash = 0.45; m.flashCol = [1, 0.96, 0.82]; tally('feint'); const f = m.face, R = reachM;
    G.effects.push({ t: 0, danger: { x: m.x + f * R * 0.5, y: m.cy, r: R * 0.6 }, upd(d) { this.t += d; if (this.t > 0.25 || m.dead) { this.danger = null; return false; } return true; }, draw() {} }); return; }
  const des = m.desperate ? 1.3 : 1; m.desperate = false; m.lunge = 0.5; m.squash = -0.12; m.flash = 0.45; m.flashCol = [1, 0.96, 0.82]; fxFoe('windup', m, { t: m.windup, name: 'melee' });     // a crouch and a pale glint before the blow
  m.pending = () => { m.lunge = 1; if (!tg.dead && Math.abs(tg.x - m.x) < reachM + 30 && Math.abs(tg.cy - m.cy) < 110) { const d = dmg(); hit(m, tg, d.amount * des, { el: 'phys', kb: 0.9, mv: 'melee' }); } foeFx('swing', m, { shape: 'slash', follow: m, ox: m.face * m.w * 0.5, oy: 0, w: m.w + 60, h: m.h * 0.9, flip: m.face < 0, col: [1, 0.85, 0.7], dur: 0.15, a: 0.7 }); };
}
// ------------------------------------------------------------------ platform graph
// Links between footholds: walk (off an end onto the neighbour: same level or one stair step), mount (onto the foot of
// an open flight, holding up), rope, step (a low wall hopped), walkoff (off an open end), drop (through a one-way
// ledge), jump (up onto a ledge within a hop), gap (a hop across). Each carries x (where to act), tx (where it lands)
// and a cost, so routes are the shortest walk and not the fewest links.
export function buildNav(geo) {
  const P = geo.plats, links = P.map(() => []);
  const ix = new Map(P.map((p, i) => [p, i]));
  const add = (a, b, l) => { if (a != null && b != null && a !== b && a >= 0 && b >= 0) links[a].push({ to: b, ...l }); };
  const under = (x, y, not) => { let q = null; for (const o of P) if (o !== not && x >= o.x1 && x <= o.x2 && o.y > y + 10 && (!q || o.y < q.y)) q = o; return q; };
  const next = (p, dir) => { const n = dir < 0 ? p.nl : p.nr; if (n !== undefined) return n; const x = dir < 0 ? p.x1 - 1 : p.x2 + 1; let best = null; for (const q of P) { if (q === p || x < q.x1 || x > q.x2) continue; const dy = Math.abs(q.y - p.y), bd = best ? Math.abs(best.y - p.y) : 1e9; if (dy <= STAIR && (dy < bd - 0.5 || (dy < bd + 0.5 && q.y < best.y))) best = q; } return best; };
  for (const r of geo.ropes) {
    const tp = r.top || P.find(p => Math.abs(p.y - r.y1) < 3 && r.x >= p.x1 && r.x <= p.x2), bp = r.bot || dropTo(geo, r.x, r.y2), top = tp ? ix.get(tp) : -1, bot = bp ? ix.get(bp) : -1, len = (r.y2 - r.y1) * 1.15 + 40;
    add(bot, top, { type: 'rope', x: r.x, tx: r.tx ?? r.x, up: true, rope: r, cost: len }); add(top, bot, { type: 'rope', x: r.tx ?? r.x, tx: r.x, up: false, rope: r, cost: len });
  }
  for (const s of geo.stairs || []) { const fx = s.dir > 0 ? s.x1 : s.x2, fl = P.find(p => Math.abs(p.y - s.yBot) < 3 && fx - s.dir * 4 >= p.x1 && fx - s.dir * 4 <= p.x2), t0 = s.dir > 0 ? s.treads.reduce((a, b) => (b.x1 < a.x1 ? b : a)) : s.treads.reduce((a, b) => (b.x2 > a.x2 ? b : a));
    if (fl && geo.mountLinks) add(ix.get(fl), ix.get(t0), { type: 'mount', x: fx - s.dir * 30, foot: fx, dir: s.dir, tx: fx + s.dir * 20, cost: 0 }); }
  P.forEach((p, i) => {
    for (const dir of [-1, 1]) {
      const ex = dir < 0 ? p.x1 : p.x2, n = next(p, dir);
      if (n) { add(i, ix.get(n), { type: 'walk', x: ex, dir, tx: ex + dir * 4, cost: 0 }); continue; }
      const wall = P.find(q => q.ground && q !== p && Math.abs(dir > 0 ? q.x1 - p.x2 : p.x1 - q.x2) < 2 && q.y < p.y);
      if (wall) { if (p.y - wall.y <= 100) add(i, ix.get(wall), { type: 'step', x: ex - dir * 30, dir, up: true, tx: ex + dir * 20, cost: 40 }); continue; }
      const x = clamp(ex + dir * 45, 32, geo.w - 32), q = dropTo(geo, x, p.y + 6), q2 = dropTo(geo, clamp(ex + dir * 15, 32, geo.w - 32), p.y + 6);
      if (q && q === q2 && q !== p) add(i, ix.get(q), { type: 'walkoff', x: ex, dir, edge: ex, tx: x, cost: 20 });
    }
    if (!p.ground) for (const f of [0.2, 0.5, 0.8]) { const x = p.x1 + (p.x2 - p.x1) * f, q = under(x, p.y, p); if (q && x >= q.x1 + 30 && x <= q.x2 - 30) add(i, ix.get(q), { type: 'drop', x, tx: x, cost: 30 }); }
    for (const o of P) {
      if (o === p) continue;
      // hop up onto p from o just below it
      if (o.y > p.y && o.y - p.y <= 108) { const lo = Math.max(o.x1, p.x1 - 70), hi = Math.min(o.x2, p.x2 + 70); if (lo <= hi) { const x = clamp((p.x1 + p.x2) / 2, lo, hi); add(ix.get(o), i, { type: 'jump', x, tx: clamp(x, p.x1 + 16, p.x2 - 16), cost: 70 }); } }
      // hop across from the end of o to the near end of p (level, a little up, or down)
      const g = p.x1 - o.x2, g2 = o.x1 - p.x2, gap = g > 2 ? g : g2 > 2 ? g2 : 0, rise = o.y - p.y;
      if (gap && rise <= 70 && rise >= -108 && gap <= (rise > 0 ? 104 - rise * 0.55 : 112) && !next(o, g > 2 ? 1 : -1) && !next(p, g > 2 ? -1 : 1)) { const dir = g > 2 ? 1 : -1; add(ix.get(o), i, { type: 'gap', x: dir > 0 ? o.x2 - 6 : o.x1 + 6, dir, tx: dir > 0 ? p.x1 + 14 : p.x2 - 14, cost: 50 }); }
    }
  });
  return { links, ix, P, cache: new Map() };
}
/** The first link of the cheapest route from foothold `from` (standing at x) to `to`. mode 1: no ropes (monsters); 2: no ropes, no hops across. */
export function nextLink(nav, from, to, x, mode = 0) {
  if (from == null || to == null || from === to) return null;
  const n = nav.P.length, dist = new Float64Array(n).fill(Infinity), ax = new Float64Array(n), first = new Array(n).fill(null), done = new Uint8Array(n);
  dist[from] = 0; ax[from] = x ?? (nav.P[from].x1 + nav.P[from].x2) / 2;
  for (;;) {
    let c = -1, bd = Infinity; for (let i = 0; i < n; i++) if (!done[i] && dist[i] < bd) { bd = dist[i]; c = i; }
    if (c < 0 || c === to) break; done[c] = 1;
    for (const e of nav.links[c]) { if (mode && (e.type === 'rope' || (mode === 2 && e.type === 'gap'))) continue; const d = bd + Math.abs(e.x - ax[c]) + e.cost; if (d < dist[e.to]) { dist[e.to] = d; ax[e.to] = e.tx; first[e.to] = c === from ? e : first[c]; } }
  }
  return dist[to] < Infinity ? first[to] : null;
}
/** Which way to move (and what to press, in `w`) to take link l from x. */
function steer(x, l, w) {
  const dx = l.x - x;
  switch (l.type) {
    case 'walk': case 'walkoff': return l.dir;
    case 'step': if (Math.abs(dx) < 60) w.jump = true; return l.dir;
    case 'mount': { const d = (l.foot - x) * l.dir; if (d > 3) { if (d < 46) w.up = true; return l.dir; } return -l.dir; }
    case 'drop': if (Math.abs(dx) > 14) return Math.sign(dx); w.down = true; w.jump = true; return 0;
    case 'jump': if (Math.abs(dx) > 16) return Math.sign(dx); w.jump = true; return Math.abs(l.tx - x) > 22 ? Math.sign(l.tx - x) : 0;
    case 'gap': if (dx * l.dir > 8) return l.dir; w.jump = true; return l.dir;
  }
  return 0;
}

// ------------------------------------------------------------------ hero bot
/** A friend (you, your party, a stranger hunting near) below half life within a heal's reach. */
function hurtFriend(h) { for (const o of G.heroes || []) if (o !== h && o.team === h.team && !o.dead && o.hp < o.maxHp * 0.5 && Math.abs(o.x - h.x) < 520 && Math.abs(o.y - h.y) < 200) return true; return false; }
export class Bot {
  constructor(h) { this.h = h; this.goal = { type: 'idle' }; this.t = rnd(0.5); this.stuckT = 0; this.lastX = h.x; this.potT = 0; this.move = 0; this.want = {}; this.wait = 0; this.sk = null; }
  /** Walk toward (x, plat). Returns true when there. */
  go(x, plat, tol = 26) {
    const h = this.h, b = h.body, nav = G.map.nav, w = this.want;
    if (b.rope) {                       // on a rope: keep climbing the way the route wants
      const l = this.link; if (plat) this.ropeTo = plat;
      if (l && l.type === 'rope' && l.rope === b.rope) { if (l.up) w.up = true; else w.down = true; } else if (plat && plat.y > h.y) w.down = true; else w.up = true;
      return false;
    }
    // in the air: keep the heading the jump was made with (a hop up a step or onto a ledge must carry through)
    const cur = b.plat; if (!cur) { this.move = this.airTx != null ? (Math.abs(this.airTx - h.x) > 8 ? Math.sign(this.airTx - h.x) : 0) : this.airDir != null ? this.airDir : Math.sign(x - h.x) * (Math.abs(x - h.x) > 20 ? 1 : 0); return false; }
    this.airDir = null; this.airTx = null;
    if (!plat || plat === cur) { this.link = null; const dx = x - h.x; if (Math.abs(dx) <= tol) return true; this.move = Math.sign(dx); this.unstick(); return false; }
    // the route is chosen when the Bot sets foot on a foothold (or its goal moves to another) and then kept: no dithering
    const rt = this.rt; let l; if (rt && rt.cur === cur && rt.to === plat && rt.nav === nav) l = rt.l; else { l = nextLink(nav, nav.ix.get(cur), nav.ix.get(plat), h.x); this.rt = { cur, to: plat, nav, l }; }
    this.link = l;
    if (!l) { const dx = x - h.x; this.move = Math.abs(dx) > tol ? Math.sign(dx) : 0; return Math.abs(dx) <= tol; }
    const dx = l.x - h.x;
    if (l.type === 'rope') { if (Math.abs(dx) > 9) this.move = Math.sign(dx); else { this.move = 0; b.vx = 0; if (l.up) w.up = true; else w.down = true; } }
    else if (l.type === 'drop') { if (Math.abs(dx) > 14) { this.move = Math.sign(dx); if (Math.abs(dx) < 60 && Math.abs(b.vx) > 90) b.vx = Math.sign(b.vx) * 90; } else { b.vx = 0; w.down = true; w.jump = true; this.airDir = 0; } }
    else if (l.type === 'walkoff') { this.move = l.dir; this.airDir = 0; if (Math.abs(l.edge - h.x) < 50 && Math.abs(b.vx) > 80) b.vx = Math.sign(b.vx) * 80; }      // step off the edge, do not sprint off it
    else if (l.type === 'step') { this.move = l.dir; this.airDir = l.dir; if (l.up && Math.abs(dx) < 60) w.jump = true; }
    else if (l.type === 'walk') this.move = l.dir;
    else if (l.type === 'mount') { const d = (l.foot - h.x) * l.dir; if (d > 3) { this.move = l.dir; if (d < 46) w.up = true; } else this.move = -l.dir; }
    else if (l.type === 'gap') { if (dx * l.dir > 8) this.move = l.dir; else { w.jump = true; this.move = l.dir; this.airTx = l.tx + l.dir * 20; } }
    else if (l.type === 'jump') { if (Math.abs(dx) > 16) { this.move = Math.sign(dx); if (Math.abs(dx) < 50 && Math.abs(b.vx) > 90) b.vx = Math.sign(b.vx) * 90; } else { w.jump = true; this.move = Math.abs(l.tx - h.x) > 22 ? Math.sign(l.tx - h.x) : 0; if (!this.move) b.vx = 0; this.airTx = l.tx; } }      // (a hop is aimed: straight up onto a narrow block, steered in the air)
    this.unstick();
    return false;
  }
  unstick() { const h = this.h; if (this.move && Math.abs(h.x - this.lastX) < 0.5 && h.body.plat) { this.stuckT += G.dt; if (this.stuckT > 0.35) { this.want.jump = true; this.stuckT = 0; } } else this.stuckT = 0; this.lastX = h.x; }

  pickTarget(range = 900) {
    const h = this.h, g = this.goal, f = g.filter, zone = g.zone, P = G.player; let best = null, bs = 1e9;
    const loner = h.fake && !h.inParty && h.team !== 2;             // another player out on their own business
    const wide = g.type === 'grind' && !G.map.instance && G.map.def.kind !== 'arena';      // out in the open the whole map is hunted, ledges and all
    const others = loner ? G.actors.filter(a => a !== h && a.kind === 'hero' && !a.dead && a.target) : null;
    const help = this.folk && this.folk.k === 'help' && this.folk.who;                // answering a call for help (folk.js)
    for (const o of G.actors) {
      if (!h.enemyOf(o)) continue; const onMe = o.aggro === h && Math.abs(o.x - h.x) < 320 && Math.abs(o.y - h.y) < 90 || help && o.aggro === help;
      if (f && !f(o) && !onMe) continue;
      if (zone && !onMe && (o.x < zone[0] || o.x > zone[1])) continue;                 // their own stretch of the map
      const dx = Math.abs(o.x - h.x), dy = Math.abs(o.y - h.y); if (dx > range) continue;
      let s = dx + dy * (wide ? 1.2 : 2.2);
      if (wide && !onMe && o.body.plat && o.body.plat !== h.body.plat) s -= this.stale(o.body.plat) * (o.body.plat.ground ? 3 : 7);      // the ledges nobody has been up to lately
      if (loner && !onMe) {
        if (g.prefer && o.def && o.def.id === g.prefer) s -= 380;                      // what their quest wants
        if (others.some(a => a.target === o)) s += 600;                                // someone is already on it
        if (Math.abs(o.x - P.x) < 420 && Math.abs(o.y - P.y) < 220) s += 500;          // leave the player's fights alone
      } if (o.body.plat === h.body.plat) s -= 260; if (o.aggro === h) s -= 300; if (o.boss && !G.map.instance) s += 400;
      if (dx > 700) s += 1500 + dx;                                  // far quarry only when nothing is near
      if (o === h.target) s -= 220;                                  // stick with what we are fighting
      if (help && o.aggro === help) s -= 900;
      if (o.priority) s -= 700 * o.priority; if (o.immune) s += 4000;  // boss fights: the warder first, never the warded; creatures: the mender first
      const vic = o.aggro; if (vic && vic !== h && vic.kind === 'hero' && !vic.dead && vic.hp < vic.maxHp * 0.45 && !(h.fake && h.fake.bad && !h.inParty) && Math.abs(vic.x - h.x) < 700) s -= 450;      // a friend in trouble: what is on them
      if (h.fake && !h.inParty && o.tagged && o.tagged !== h && (o.tagged === G.player || o.tagged.inParty)) { if (!h.fake.bad) continue; s += 600; }   // only the rude ones steal your kills
      else if (h.fake && o.tagged && o.tagged !== h && o.tagged.kind === 'hero' && !h.fake.bad && !h.inParty) s += 500;
      if (s < bs) { bs = s; best = o; }
    }
    return best;
  }
  /** Something hostile standing in the way (or already on us): it gets fought, not walked through. */
  blocker() {
    const h = this.h, dir = this.lastMove || h.face; let best = null, bd = 1e9;
    for (const o of G.actors) {
      if (!h.enemyOf(o) || o.kind !== 'mob' && o.team !== 2) continue;
      const dx = o.x - h.x, adx = Math.abs(dx), dy = Math.abs(o.y - h.y); if (dy > 85) continue;
      const ahead = dx * dir > -20 && adx < 150 + o.w * 0.5, onUs = o.aggro === h && adx < 300;
      if ((ahead || onUs) && adx < bd) { bd = adx; best = o; }
    }
    return best;
  }
  chooseSkill(tg, dist) {
    const h = this.h, d = h.data; let best = null;
    const hb = h.fake && !h.inParty && FOLK.fav ? habits(h) : null;                         // a stranger's favourite: most of its casts (folk.js)
    if (hb && hb.fav && chance(0.65)) { const sk = SKILLS[hb.fav]; if (sk && ready(h, sk) && sigAllows(h, sk) && dist <= reach(sk) && (h.cls === 'barbarian' || costOf(h, sk) <= h.mp)) return sk; }
    const nearby = () => { let n = 0; for (const o of G.actors) if (h.enemyOf(o) && Math.abs(o.x - h.x) < 240 && Math.abs(o.y - h.y) < 120) n++; return n; };
    let crowd = -1;
    for (const id of d.bar) {
      const sk = SKILLS[id]; if (!sk || !ready(h, sk)) continue;
      if (!sigAllows(h, sk)) continue;                                                        // a Bard does not overfill his measure (a Discord)
      if (sigWants(h, sk) && dist <= reach(sk)) return sk;                                    // ...and plays the note that completes it (a Cadence)
      if (h.cls === 'rogue' && sk.m.fin) { if ((h.cp || 0) >= 4 && dist <= reach(sk)) return sk; if ((h.cp || 0) < 3) continue; }      // finishers wait for Combo Points
      if (sk.kind === 'buff') { if (!h.buffs.some(b => b.id === id)) return sk; continue; }
      if (sk.kind === 'heal') { if (h.hp < h.maxHp * 0.6 || hurtFriend(h)) return sk; continue; }      // (a heal reaches every friend within 600: skillrun.js)
      if (sk.kind === 'summon') { const cap = Math.min(10, sk.m.max || Math.max(sk.m.n || 1, 3)); if (h.summons.filter(s => !s.dead && s.skId === id).length < (sk.m.sum === 'grub' ? 7 : Math.min(cap, sk.m.n || 1))) return sk; continue; }
      if (sk.kind === 'zone' && (sk.m.heal || sk.m.follow)) { if (dist < 200) best = best || sk; continue; }
      if (h.cls !== 'barbarian' && h.mp < h.maxMp * 0.2 && costOf(h, sk) > 0) continue;
      if (dist > reach(sk)) continue;
      if (['nova', 'whirl'].includes(sk.kind)) { if (crowd < 0) crowd = nearby(); if (crowd >= 2 || tg.boss) return sk; continue; }
      if (['dash', 'leap', 'blink'].includes(sk.kind)) { if (dist > 150 && !h.ranged) return sk; continue; }
      if (!best || sk.row > best.row || (sk.row === best.row && Math.random() < 0.4)) best = sk;
    }
    if (best && (Math.random() < 0.75 || tg.boss)) return best;
    const basic = SKILLS[d.basic]; return basic && ready(h, basic) && dist <= reach(basic) ? basic : (best || null);
  }
  /** Fight tg: close in, keep range if ranged, throw skills. */
  fight(tg) {
    const h = this.h; let dx = tg.x - h.x, adx = Math.abs(dx), dy = Math.abs(tg.y - h.y), basic = SKILLS[h.data.basic];
    const slot = (h.uid % 5), want = (h.ranged ? Math.min(380, reach(basic) * 0.75) + slot * 16 : Math.max(60, reach(basic) - 34 + tg.w * 0.35)) + (h.inParty && !h.ranged ? slot * 9 : 0);
    h.target = tg;
    if (!h.body.rope && h.body.plat && (adx > want + 80 || dy > 50)) { const b = this.blocker(); if (b && b !== tg) { tg = b; h.target = b; return this.fight(b); } }
    if (h.body.rope) { this.go(tg.x, this.ropeTo || tg.body.plat || null, want); return; }      // on a rope: always finish the climb and step off before fighting      // mid-climb: finish it (or let go if the quarry came to us)
    else if (tg.body.plat && h.body.plat && tg.body.plat !== h.body.plat && dy > 50 && !tg.body.fly) { this.go(tg.x, tg.body.plat, want); if (!(h.ranged && adx < 460 && dy < 150)) return; }
    else if (adx > want) this.move = Math.sign(dx);
    else if (h.ranged && adx < 130 && !tg.boss && this.t > 0) this.move = -Math.sign(dx);
    else { this.move = 0; }
    if (h.busy || h.body.rope) return;
    if (adx <= want + 60 || h.ranged) {
      const sk = this.chooseSkill(tg, adx); if (!sk) return;
      if (dy > 150 && !['buff', 'heal', 'summon'].includes(sk.kind)) return;
      h.body.face = dx >= 0 ? 1 : -1;
      cast(h, sk, tg);
    }
  }
  potions() {
    const h = this.h; this.potT -= G.dt; if (this.potT > 0 || h.dead) return;
    if (h.isPlayer) { const c = G.char; if (h.hp < h.maxHp * 0.42 && c.potions.hp > 0) { G.game.usePotion('hp'); this.potT = 1.2; } else if (h.cls !== 'barbarian' && h.mp < h.maxMp * 0.22 && c.potions.mp > 0) { G.game.usePotion('mp'); this.potT = 1.2; } }
    else if (h.hp < h.maxHp * 0.35 && (!h.fake || h.inParty || !FOLK.rest || h.target && !h.target.dead || this.goal.flee)) { heal(h, h.maxHp * 0.4); this.potT = h.inParty ? 6 : 9; sfxAt('potion', h, 0.3); }
    else if (h.mp < h.maxMp * 0.15 && h.cls !== 'barbarian') { h.mp = Math.min(h.maxMp, h.mp + h.maxMp * 0.5); this.potT = 7; }
  }
  tick(dt) {
    const h = this.h, g = this.goal; this.move = 0; this.want = {}; this.t -= dt; if (this.t < -1) this.t = rnd(0.5, 1.5);
    if (h.dead) return;
    if (this.seenNav !== G.map.nav) { this.seenNav = G.map.nav; this.seen = new Map(); this.exTo = null; this.exT = null; }
    if (h.body.plat) this.seen.set(h.body.plat, G.time);
    this.potions();
    const own = h.fake && !h.inParty && h.team !== 2 && !h.companion && folkTick(h, this, dt);      // a stranger's own business: typing, resting, AFK, a revive (folk.js)
    if (!own && this.wait > 0) { this.wait -= dt; if (h.fake && G.actors.some(o => o.aggro === h && !o.dead && Math.abs(o.x - h.x) < 300 && Math.abs(o.y - h.y) < 120)) this.wait = 0; }
    if (own || this.wait > 0 && g.type !== 'grind') { /* the goal waits */ }
    else if (g.type === 'grind' || g.type === 'duel') {
      let tg = h.target; this.scan = (this.scan || 0) - dt;
      const foc = focusFor(h); if (foc && foc !== tg && h.enemyOf(foc)) { tg = h.target = foc; this.lockT = 1.5; }
      const gone = !tg || tg.dead || tg.remove || !h.enemyOf(tg); this.lockT = (this.lockT || 0) - dt;
      if (gone && tg && tg.dead && h.fake && !h.inParty && chance(FOLK.rest ? 0.8 : 0.45)) { this.wait = (FOLK.rest ? rnd(1.2, 5.5) : rnd(0.5, 3.2)) * (g.pace || 1); h.target = null; tg = null; }   // a breath between pulls, like a person
      if (this.wait > 0) { /* resting */ }
      else if (gone || (this.scan <= 0 && this.lockT <= 0)) { this.scan = 0.6; const n = this.pickTarget(g.range || 1400); if (n && n !== tg && (gone || (n.aggro === h && tg.aggro !== h) || Math.abs(n.x - h.x) + 260 < Math.abs(tg.x - h.x))) { tg = n; this.lockT = 2; } if (tg && (tg.dead || tg.remove)) tg = null; h.target = tg; }
      // every so often, up a ladder to a ledge not stood on lately (and the hunt goes on from there)
      const free = g.type === 'grind' && !g.home && !foc && !(tg && tg.boss) && !G.map.instance && G.map.def.kind !== 'arena' && !(this.wait > 0);
      if (!free) this.exTo = null;
      else if (!this.exTo) { this.exT = (this.exT ?? rnd(5, 12)) - dt; if (this.exT <= 0 && h.body.plat && (!tg || this.exT < -6)) { this.exTo = this.vantage(g.zone); this.exEnd = 24; if (!this.exTo) this.exT = 10; } }
      if (this.exTo) {
        const b = !h.body.rope && h.body.plat ? this.blocker() : null; h.target = b;
        if (b) this.fight(b);
        else if (this.go(this.exTo.x, this.exTo.plat, 40) || (this.exEnd -= dt) <= 0) { this.exTo = null; this.exT = rnd(10, 20) * (h.fake ? 1.8 : 1); this.scan = 0; this.lockT = 0; }
      }
      else if (tg) this.fight(tg);
      else if (g.home) { if (this.go(g.home.x, g.home.plat, 60)) { if (chance(0.01)) g.home = this.roam(); } }
      else if (this.wait > 0) { /* resting */ }
      else { this.roamT = (this.roamT || 0) - dt; if (!this.roamTo || this.roamT <= 0) { this.roamTo = this.roam(false, g.zone); this.roamT = rnd(5, 11); } if (this.go(this.roamTo.x, this.roamTo.plat, 50)) this.roamTo = null; }
    } else if (g.type === 'follow') {
      const L = g.leader; let tg = focusFor(h) || (L.target && !L.target.dead && h.enemyOf(L.target) && !L.target.immune ? L.target : null);
      if (!tg) { const n = this.pickTarget(520); if (n && (n.aggro || G.map.instance || n.kind === 'hero')) tg = n; }
      const far = Math.abs(L.x - h.x) > (tg ? 900 : 190 + (g.slot || 0) * 46) || Math.abs(L.y - h.y) > 150;
      if (tg && Math.abs(L.x - h.x) < 1100) this.fight(tg);
      else if (far && !L.dead) { if (Math.abs(L.x - h.x) > 1500 || (Math.abs(L.y - h.y) > 520 && L.body.plat)) { h.body.place(G.map.geo, L.x - L.face * 40, L.y - 10); h.spawnT = 0.25; } else this.go(L.x - L.face * (60 + (g.slot || 0) * 40), L.body.plat || h.body.plat, 50); }
    } else if (g.type === 'goto') {
      const b = !g.flee && !h.body.rope && h.body.plat ? this.blocker() : null;      // (running a train: no stopping)
      if (b) this.fight(b);
      else if (this.go(g.x, g.plat, g.tol || 24)) { const f = g.then; this.goal = { type: 'idle' }; if (f) f(); }
    }
    else if (g.type === 'town') {
      // loiter: drift to a spot, stand a while, maybe hop for no reason
      if (!g.to) { g.to = this.roam(true); g.stay = rnd(4, 22); }
      if (this.go(g.to.x, g.to.plat, 30)) { g.stay -= dt; if (chance(0.004)) this.want.jump = true; if (g.stay <= 0) g.to = null; h.body.face = g.faceTo ? Math.sign(g.faceTo.x - h.x) || 1 : h.body.face; }
    }
    if (h.fake && !h.inParty && !own) folkAfter(h, this, dt);
    // boss mechanics (raid.js): soak, spread, drop pools at the edge, climb out of a flood, jump waves, step out of telegraphs
    const plan = planFor(h);
    if (plan && plan.plat) { this.move = 0; this.want = {}; this.go(plan.x, plan.plat, plan.tol || 24); this.dodge = 0.12; }
    if (plan && plan.jump && h.body.plat) { this.want.jump = true; this.want.down = false; }
    if (h.body.rope && !this.want.up && !this.want.down) { const r = h.body.rope; if (h.y - r.y1 < 140) this.want.up = true; else this.want.down = true; this.move = 0; }   // never jump off a rope: climb to the nearer end
    if (!h.body.rope) this.ropeTo = null;
    const flee = g.type === 'goto' && g.flee;                                                       // (running a train: straight for the door)
    if (!plan && !flee && this.move && h.body.plat && !stepOk(h, h.x + this.move * 40)) this.move = 0;          // never walk into a telegraph
    // a marked patch of ground about to erupt under us: get out of it (unless mid-climb). Like a person, a beat late (0.25-0.45 s
    // after it shows; quicker when low), and one time in five not at all when healthy and it would rather finish its swing; a wave along the
    // floor (danger.jump) is jumped, never side-stepped (the Bot never rolls)
    if (!plan && !flee && !h.body.rope && h.body.plat) for (const e of G.effects) { const d = e.danger; if (!d || Math.abs(d.y - h.cy) > 160) continue; const dx = h.x - d.x;
      if (d.jump) { const ahead = (h.x - d.x) * Math.sign(d.vx || 1), ok = ahead > 0 && this.react(e, h); if (ok && ahead > 20 && ahead < 105 && Math.abs(h.y - d.y - 30) < 40) { this.want.jump = true; this.want.down = false; } continue; }
      if (Math.abs(dx) < d.r) { if (!this.react(e, h)) continue; this.move = dx >= 0 ? 1 : -1; this.dodge = 0.2; const p = h.body.plat; if ((this.move > 0 && h.x > p.x2 - 30) || (this.move < 0 && h.x < p.x1 + 30)) this.move = -this.move; this.dodging = 0.25; break; } }
    if (this.move) this.lastMove = this.move;
    if (h.status.stun > 0 || h.status.freeze > 0) { this.move = 0; this.want = {}; }
    if (this.dodge > 0) { this.dodge -= dt; h.useT = Math.min(h.useT, 0); } else if (h.useT > 0 && !h.whirl) this.move *= h.ranged ? 0.25 : 0.4;
    if (flee) h.body.speed *= 1.25;
    const ev = h.body.step(G.map.geo, dt, this.move, this.want);
    if (ev === 'land') h.squash = -0.14; else if (ev === 'jump') h.squash = 0.1;
  }
  /** A stranger's kill (combat.js die): maybe a walk over to pick it up (folk.js). */
  onKill(m) { folkKill(this.h, m); }
  /** Has this Bot taken in telegraph e yet (a human beat after it appeared), and will it answer it at all? */
  react(e, h) {
    const W = this.tele || (this.tele = new WeakMap()); let s = W.get(e);
    if (s === undefined) { const on = MOBPLAY.tokens && !G.map.instance; s = on && h.hp > h.maxHp * 0.6 && chance(0.2) ? -1 : G.time + (on ? (h.hp < h.maxHp * 0.35 ? rnd(0.15, 0.3) : rnd(0.25, 0.45)) : rnd(0.15, 0.3)); W.set(e, s); }
    return s >= 0 && G.time >= s;
  }
  /** Seconds since this hero stood on a foothold (60 = long ago or never). */
  stale(p) { const t = this.seen && this.seen.get(p); return t == null ? 60 : Math.min(60, G.time - t); }
  /** A foothold worth a climb: off the ground, not stood on lately, on another level than this one. Null when there is none to reach. */
  vantage(zone) {
    const M = G.map, nav = M.nav, h = this.h, cur = h.body.plat; if (!nav || !cur) return null; let best = null, bs = 0;
    for (const p of M.geo.plats) {
      if (p === cur || p.small || p.x2 - p.x1 < 110 || !nav.ix.has(p)) continue;
      if (zone && (p.x2 - 60 < zone[0] || p.x1 + 60 > zone[1])) continue;
      const dx = Math.max(0, p.x1 - h.x, h.x - p.x2), s = this.stale(p) * (p.ground ? 0.5 : 1.5) + Math.min(300, Math.abs(p.y - cur.y)) * 0.1 - dx * 0.012 + rnd(25);
      if (s > bs + (best ? 0 : 30)) { bs = s; best = p; }
    }
    if (!best || !nextLink(nav, nav.ix.get(cur), nav.ix.get(best), h.x)) return null;
    const x1 = Math.max(best.x1 + 50, zone ? zone[0] : -1e9), x2 = Math.min(best.x2 - 50, zone ? zone[1] : 1e9);
    return { x: x2 > x1 ? rnd(x1, x2) : (best.x1 + best.x2) / 2, plat: best };
  }
  /** Somewhere to wander to: inside zone if given, and of a few spots, the one furthest from other players. */
  roam(town, zone) {
    const geo = G.map.geo, h = this.h; let ps = geo.plats.filter(p => (town ? !p.small : !p.small || chance(0.3)));
    if (zone) { const z = ps.filter(p => p.x2 - 80 > zone[0] && p.x1 + 80 < zone[1]); if (z.length) ps = z; }
    const people = h.fake ? G.actors.filter(a => a !== h && a.kind === 'hero' && !a.dead) : [];
    let best = null, bd = -1;
    for (let i = 0; i < (people.length ? 4 : 1); i++) {
      const p = pick(ps), x1 = Math.max(p.x1 + 60, zone ? zone[0] : -1e9), x2 = Math.min(p.x2 - 60, zone ? zone[1] : 1e9), c = { x: x2 > x1 ? rnd(x1, x2) : (p.x1 + p.x2) / 2, plat: p };
      let d = 1e9; for (const a of people) { const goal = a.brain && a.brain.goal, gx = goal && goal.to ? goal.to.x : a.brain && a.brain.roamTo ? a.brain.roamTo.x : a.x; d = Math.min(d, Math.abs(gx - c.x) + Math.abs(a.y - p.y)); }
      if (d > bd) { bd = d; best = c; }
    }
    return best;
  }
}
