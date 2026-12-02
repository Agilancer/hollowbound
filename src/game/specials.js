// The three specials, after Velscour's (mayhem.js MADNESS, the SMITE button, hearth.js): round buttons over the menu
// row, each a meter that fills and a thing only the HANDS can do. Auto-play never presses them (as it never rolls).
//   MADNESS     fills as you fight (kills, and slowly with time out in the wilds). Unleash: MAD.dur seconds of double
//               damage and half again the speed. The meter is the hero's (char.madness 0..1), kept in the save.
//   SMITE       fills with your kills. Arm it, then click or tap where the heavens should strike (keyboard and pad:
//               press again and it falls on your target, or just ahead of you). A share of a creature's life.
//   HEARTHSTONE ready every HEARTH.fill seconds (a new hero's is ready). Channel HEARTH.channel seconds without moving
//               and you stand in the last town you walked through; from there it carries you back to where you left,
//               once, for HEARTH.back seconds: a two-way road.
// Wiring: game.js update -> tickSpecials; combat.js onKill -> specialKill; ui/specials.js draws the buttons and calls
// use(id); the canvas pointerdown (ui/specials.js) -> aimAt for an armed smite.
import { G, emit, rnd, clamp } from '../state.js';
import { hit as pressed, down } from '../core/input.js';
import { audio } from '../core/audio.js';
import { hit } from './combat.js';
import { blast } from './effects.js';
import { pulse } from '../gfx/light.js';
import { MAP_BY_ID } from '../world/map.js';
import { tip } from './tips.js';
import { bump } from './deeds.js';

export const MAD = { fill: 300, perKill: 0.022, dur: 30, dmg: 100, speed: 50 };
export const SMITE = { perKill: 0.045, arm: 6, r: 250, delay: 0.5, pct: { mob: 0.75, elite: 0.35, boss: 0.07 } };
export const HEARTH = { fill: 480, channel: 1.8, back: 600 };
const RED = [1, 0.13, 0.25], VIO = [0.75, 0.13, 1];
let chan = null;            // { t, x, y } while the stone is being held
let armed = 0;              // seconds the smite stays armed

const C = () => G.char;
const wild = () => !!G.map && G.map.def.kind !== 'town';
const alive = () => !!G.player && !G.player.dead && G.mode === 'play' && !G.loading;
export const madOn = () => !!C() && C().madT > 0;
export const state = () => {
  const c = C(); if (!c) return null;
  const back = c.hearthBack && G.time < c.hearthBack.until && !wild() ? c.hearthBack : null;
  return {
    madness: { v: madOn() ? c.madT / MAD.dur : c.madness || 0, on: madOn(), ready: !madOn() && (c.madness || 0) >= 1 && wild(), left: Math.ceil(c.madT || 0) },
    smite: { v: c.smite || 0, on: armed > 0, ready: (c.smite || 0) >= 1 && wild() },
    hearth: { v: back ? 1 : c.hearth ?? 1, on: !!chan, ready: (!!back || ((c.hearth ?? 1) >= 1 && wild())) && !chan, back: !!back, left: Math.ceil((1 - (c.hearth ?? 1)) * HEARTH.fill), k: chan ? chan.t / HEARTH.channel : 0 },
  };
};

/** combat.js: the player (or their summons) felled something. */
export function specialKill(m) {
  const c = C(); if (!c || !m) return;
  const k = m.boss ? 8 : m.elite ? 3 : 1;
  if (!madOn()) c.madness = Math.min(1, (c.madness || 0) + MAD.perKill * k);
  c.smite = Math.min(1, (c.smite || 0) + SMITE.perKill * k);
}

function madness() {
  const c = C(), P = G.player; if (madOn() || (c.madness || 0) < 1 || !wild()) return false;
  c.madT = MAD.dur; c.madness = 0;
  P.buffs = P.buffs.filter((b) => b.id !== '_madness'); P.buffs.push({ id: '_madness', name: 'MADNESS: double damage, half again the speed', stat: { dmg: MAD.dmg, speed: MAD.speed }, t: MAD.dur, dur: MAD.dur }); P.recompute();
  G.floaters.push({ x: P.x, y: P.cy - P.h * 0.8, word: 'MADNESS!', color: '#ff2a55', t: 0, scale: 1.7, slow: true });
  G.parts.burst(P.x, P.cy, 34, { shape: 'spark', speed: 620, life: 0.6, size: 30, col: RED, orient: true, drag: 2.5 });
  G.parts.add({ shape: 'wave', x: P.x, y: P.cy, life: 0.45, size: 60, size2: 620, col: RED, a: 0.9 });
  pulse(P.x, P.cy, RED, 1); G.cam.shake = Math.max(G.cam.shake || 0, 10); G.rd.post.flash = 0.2;
  audio.sfx('boss_roar', { vol: 0.8 }); audio.sfx('shadow', { vol: 0.7 });
  emit('notice', { head: 'MADNESS', rest: `double damage for ${MAD.dur} seconds`, kind: 'info' }); try { bump('madness'); } catch {}
  return true;
}

/** Where a smite pressed without a pointer should fall: on what you are fighting, else a few strides ahead. */
function ahead() {
  const P = G.player, t = P.target && !P.target.dead ? P.target : null; if (t) return [t.x, t.cy];
  let best = null, bd = 620; for (const a of G.actors) { if (a.kind !== 'mob' || a.dead || Math.abs(a.y - P.y) > 260) continue; const d = Math.abs(a.x - P.x); if (d < bd) { bd = d; best = a; } }
  return best ? [best.x, best.cy] : [P.x + P.body.face * 260, P.cy];
}
function strike(x, y) {
  const c = C(), P = G.player; c.smite = 0; armed = 0;
  blast({ owner: P, x, y, r: SMITE.r, ry: SMITE.r * 0.8, dmg: () => ({ amount: 0 }), el: 'holy', big: true, pillar: true, delay: SMITE.delay, hopts: {} });
  G.effects.push({ t: 0, done: false, upd(dt) { this.t += dt; if (!this.done && this.t >= SMITE.delay) { this.done = true; land(x, y); } return this.t < SMITE.delay + 0.1; }, draw() {} });
  audio.sfx('holy', { vol: 0.9 }); try { bump('smites'); } catch {}
}
function land(x, y) {
  const P = G.player; let n = 0;
  for (const a of G.actors) {
    if (a.kind !== 'mob' || a.dead || !P.enemyOf(a) || Math.abs(a.x - x) > SMITE.r || Math.abs(a.cy - y) > SMITE.r * 0.9) continue;
    hit(P, a, a.maxHp * (a.boss ? SMITE.pct.boss : a.elite ? SMITE.pct.elite : SMITE.pct.mob), { el: 'holy', crit: true, dir: Math.sign(a.x - x) || 1, smite: true }); n++;
  }
  G.cam.shake = Math.max(G.cam.shake || 0, 12); audio.sfx('thunder', { vol: 0.9 }); pulse(x, y, [1, 0.9, 0.55], 1);
  G.parts.burst(x, y, 30, { shape: 'spark', speed: 700, life: 0.5, size: 34, col: [1, 0.9, 0.5], orient: true, drag: 2.2 });
}
function smite() {
  const c = C(); if ((c.smite || 0) < 1 || !wild()) return false;
  if (armed > 0) { const [x, y] = ahead(); strike(x, y); return true; }          // pressed twice: it falls where you are looking
  armed = SMITE.arm; audio.sfx('buff'); emit('toast', { text: 'Smite is armed: click or tap where it should fall (or press again).' });
  return true;
}
/** A click or tap at client px while the smite is armed. */
export function aimAt(px, py) {
  if (!(armed > 0) || !alive() || G.paused) return false;
  const cam = G.cam, k = cam.viewW / innerWidth; strike(cam.x + px * k, cam.y + py * k); return true;
}
export const smiteArmed = () => armed > 0;

function hearth() {
  const c = C(), P = G.player; if (chan) { chan = null; return false; }
  const s = state().hearth; if (!s.ready || G.map.instance && G.bossFight) return false;
  chan = { t: 0, x: P.x, y: P.y, back: s.back }; audio.sfx('cast');
  return true;
}
async function carry(back) {
  const c = C(), P = G.player;
  if (back) { const b = c.hearthBack; c.hearthBack = null; await G.game.travel(b.map, null); if (G.map.def.id === b.map) { P.body.place(G.map.geo, clamp(b.x, 60, G.map.geo.w - 60)); P.inv = Math.max(P.inv || 0, 2); } emit('toast', { text: 'The stone carries you back to where you left.' }); return; }
  const home = c.hearthHome && MAP_BY_ID.get(c.hearthHome) ? c.hearthHome : 'hh_square';
  c.hearth = 0;
  if (!G.map.instance) c.hearthBack = { map: G.map.def.id, x: P.x, until: G.time + HEARTH.back }; else c.hearthBack = null;
  await G.game.travel(home, null);
  emit('toast', { text: c.hearthBack ? `Home. The stone will carry you back for ${Math.round(HEARTH.back / 60)} minutes.` : 'Home.' }); try { bump('hearths'); } catch {}
}

/** The buttons and the keys. Never called by auto-play. */
export function use(id) {
  if (!alive() || G.paused) return false;
  const ok = id === 'madness' ? madness() : id === 'smite' ? smite() : id === 'hearth' ? hearth() : false;
  if (!ok && id !== 'hearth') audio.sfx('ui_error');
  return ok;
}

export function tickSpecials(dt) {
  const c = C(), P = G.player; if (!c || !P) return;
  if (!wild()) c.hearthHome = G.map.def.id;                               // the last town you walked through is home
  if (pressed('madness')) use('madness'); if (pressed('smite')) use('smite'); if (pressed('hearth')) use('hearth');
  if (armed > 0 && (armed -= dt) <= 0) emit('toast', { text: 'Smite stands down.' });
  if (c.madT > 0) {
    c.madT = Math.max(0, c.madT - dt);
    if (!P.buffs.some((b) => b.id === '_madness') && !P.dead) { P.buffs.push({ id: '_madness', name: 'MADNESS: double damage, half again the speed', stat: { dmg: MAD.dmg, speed: MAD.speed }, t: c.madT, dur: MAD.dur }); P.recompute(); }
    if (Math.random() < dt * 26) G.parts.add({ shape: 'glow', x: P.x + rnd(-26, 26), y: P.cy + rnd(-40, 40), vx: rnd(-20, 20), vy: rnd(-150, -60), life: rnd(0.35, 0.7), size: rnd(8, 16), size2: 0, col: Math.random() < 0.5 ? RED : VIO });
    if (c.madT === 0) { P.buffs = P.buffs.filter((b) => b.id !== '_madness'); P.recompute(); G.floaters.push({ x: P.x, y: P.cy - P.h * 0.7, word: 'The madness fades', color: '#c080ff', t: 0, scale: 1 }); }
  } else if (wild() && !P.dead && (c.madness || 0) < 1) { c.madness = Math.min(1, (c.madness || 0) + dt / MAD.fill); if (c.madness >= 1) { tip('madness'); audio.sfx('bell', { vol: 0.5 }); } }
  if ((c.hearth ?? 1) < 1) c.hearth = Math.min(1, c.hearth + dt / HEARTH.fill);
  else if (wild() && c.lvl >= 4 && !P.dead && P.hp < P.maxHp * 0.45 && !G.bossFight) tip('hearth');
  if ((c.smite || 0) >= 1 && !c._smiteTold) { c._smiteTold = true; tip('smite'); } else if ((c.smite || 0) < 1) c._smiteTold = false;
  if (chan) {
    const moved = Math.hypot(P.x - chan.x, P.y - chan.y) > 14 || down.attack || P.dead || P.hurtT > 0;
    if (moved) { chan = null; emit('toast', { text: 'The stone goes cold: stand still to use it.' }); return; }
    chan.t += dt;
    const a = chan.t * 7, r = 70 * (1 - chan.t / HEARTH.channel) + 18;
    for (let i = 0; i < 2; i++) G.parts.add({ shape: 'glow', x: P.x + Math.cos(a + i * 3.14) * r, y: P.cy + Math.sin(a + i * 3.14) * r * 0.9, vy: -40, life: 0.5, size: 14, size2: 0, col: [1, 0.55, 0.2] });
    if (chan.t >= HEARTH.channel) { const b = chan.back; chan = null; carry(b); }
  }
}
