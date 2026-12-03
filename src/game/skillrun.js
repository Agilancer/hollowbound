// Runs Velscour's skills in a side-scroller. The 684 skills are data
// (src/data/velscour/skilldata.js: "Name|kind|element|fx|mods"); this file gives each of the
// 23 kinds a side-view behaviour and reads the same mods Velscour does.
//
// Every effect a skill spawns carries the skill's tag: { name, fx, el, kind, tier, power, m } (tierOf below), so the
// looks (effects.js, gfx/spellfx) can pick the right picture and scale it. tier 0 = basic attacks and first-row
// skills, 1 = second row, 2 = third row, 3 = third-row skills on a long cooldown (the set pieces); power is the
// same thing as a number (0..1.5) that also grows with the hero's level and the skill's rank.
import { drawLance, leapStyle } from './skylance.js';
import { G, rnd, ri, clamp, pick, chance } from '../state.js';
import { SKILLS, SUMMONS, manaCost, cooldown, useTime, buffAmount, skillDuration, TILE, ELEM } from '../data/game.js';
import { hit, heal, skillHit, elemRgb, elemCore, sfxAt, floater } from './combat.js';
import { loud, spawnProj, blast, zone, beam, chainFx, orbit, cyclone, flashFx, slashFx, pillarFx, inEllipse, inBox, nearestFoe, friends, foes, puff, elemTrail, elemBurst } from './effects.js';
import { after, spawnRang, flyer, noteProj, saw, drop, glyphFly, noteBurst, soundRing, orbiters, hasOrbLook, Trail, NOTE_TIERS, caltrops, groundBlades } from './classfx.js';
import { sigCast, sigSpend, sigWake } from './sigs.js';
import { castWith } from '../gfx/spellfx/spellfx.js';      // (the spell effects' cast context: looks only)
import { noteTier } from '../data/velscour/notation.js';
import { SHAPES } from '../gfx/fx.js';
import { flashLight, pulse, light } from '../gfx/light.js';
import { Actor } from './actor.js';
import { dropTo, platAt } from './body.js';
import { mobDef, BEST } from './bestiary.js';
import { mobSprite, shownOf } from '../gfx/sprites.js';
import { turretMuzzle, drawSteel } from '../gfx/machines3d.js';
import { drawWeapon3D } from '../gfx/weapons3d.js';

const MELEE_KINDS = new Set(['melee', 'whirl', 'leap', 'dash']);
export const rageCost = (sk) => (sk.m.free || sk.idx === 0 ? 0 : sk.kind === 'whirl' ? 20 : 12 + sk.row * 9);
export function costOf(a, sk) { return a.cls === 'barbarian' ? rageCost(sk) : manaCost(sk, Math.max(1, a.rank(sk.id))); }
export function ready(a, sk) { return !a.dead && !a.busy && !a.cd[sk.id] && !a.body.rope && a.mp >= costOf(a, sk); }
/** How far away a bot should stand to use this (world units). */
export function reach(sk) {
  switch (sk.kind) {
    case 'melee': return 1.5 * TILE * (sk.m.range ?? 1) * (sk.m.r ?? 1) + 26;
    case 'whirl': case 'nova': return 2.4 * TILE * (sk.m.r ?? 1);
    case 'dash': return 4.5 * TILE; case 'leap': case 'blink': return 6 * TILE;
    case 'beam': return 7 * TILE * (sk.m.cone ? 0.5 : 1) * (sk.m.range ?? 1);
    case 'buff': case 'heal': case 'summon': case 'zone': case 'orbit': return 9 * TILE;
    case 'curse': return sk.m.at === 'self' ? 3.5 * TILE : 8 * TILE;
    case 'fissure': case 'cyclone': return 7 * TILE;
    case 'proj': return 9.5 * TILE * (sk.m.range ?? 1) * (sk.m.ret ? 0.6 : 1);
    default: return 8 * TILE;
  }
}
/** The tag every spawned effect carries: which skill it is and how grand it should be. */
export function tierOf(a, sk, rank = 1) {
  const cd = cooldown(sk), lv = 0.8 + 0.4 * Math.min(1, (a.lvl || 1) / 80);
  const base = sk.m.free ? 0 : sk.row * 0.42 + Math.min(0.4, cd / 25);
  return { name: sk.name, fx: sk.fx, el: sk.el, kind: sk.kind, m: sk.m, tier: sk.m.free ? 0 : sk.row === 2 ? (cd >= 5 ? 3 : 2) : sk.row === 1 ? 1 : cd >= 4 ? 1 : 0, power: clamp((base + (rank - 1) * 0.01) * lv, 0, 1.5), mul: 1 };
}
const hopts = (sk) => { const m = sk.m; return { kb: m.knock ? 1.7 : MELEE_KINDS.has(sk.kind) ? 0.6 : 0.35, stun: m.stun ? 0.9 : 0, freeze: m.freeze ? 1.3 : 0, slow: m.slow ? 2.5 : 0, burn: !!m.burn, poison: !!m.poison, bleed: !!m.bleed, leech: !!m.leech }; };
function aim(a, range, yTol = 170) {
  const t = a.target;
  if (t && a.enemyOf(t) && Math.abs(t.x - a.x) <= range && Math.abs(t.cy - a.cy) < yTol + 60) return t;
  let best = null, bd = range;
  for (const o of G.actors) { if (!a.enemyOf(o)) continue; const dx = (o.x - a.x) * a.face, dy = Math.abs(o.cy - a.cy); if (dy > yTol) continue; const d = dx >= -30 ? Math.abs(dx) : Math.abs(dx) * 2.2 + 60; if (d < bd) { bd = d; best = o; } }
  return best;
}
/** Where a hero's spells and attacks leave from (from the held-gear data): the tip of a staff, wand, bow or gun;
 *  with a melee weapon, the fist that holds it. */
export function muzzle(a) {
  const sp = a.sprite; if (!(sp && sp.ready && sp.hero)) return [a.x + a.face * 26, a.cy - 8];
  const p = sp.tip || sp.hand, s = a.scale || 1;
  if (p) return [a.x + a.face * (p[0] - 64) * s, a.y + (p[1] - (sp.ay || 183)) * s];
  return [a.x + a.face * 26, a.cy - 8];
}
/** The Dragoon's breath comes out of his mouth. */
export const mouth = (a) => [a.x + a.face * 10, a.y - a.h * 0.9];
const groundAt = (x, y) => { const p = dropTo(G.map.geo, x, y - 40); return p ? p.y : y; };
const castSfx = (el) => ({ fire: 'cast_fire', cold: 'cast_cold', light: 'cast_light', holy: 'cast_holy', shadow: 'cast_shadow', blood: 'cast_shadow', poison: 'cast_poison', acid: 'cast_poison', arcane: 'cast_arcane', astral: 'cast_arcane' }[el] || 'cast');
const seen = (a) => Math.abs(a.x - G.cam.cx) < G.cam.viewW;
/** Weight on the screen: yours at full strength, your party's at half, strangers' none; softer in a boss fight. */
function jolt(a, shake, stop = 0) {
  if (!seen(a)) return; const k = (a.isPlayer ? 1 : loud(a) === 1 ? 0.5 : 0) * (G.bossFight ? 0.6 : 1); if (!k) return;
  G.cam.shake = Math.max(G.cam.shake, shake * k); if (stop && a.isPlayer) G.hitStop = Math.max(G.hitStop || 0, stop);
}
/** Slide the hero along the foothold he stands on (never off its end). */
function shift(a, dx) { const p = a.body.plat; if (!p || a.body.rope) return; a.body.x = clamp(a.body.x + dx, p.x1 + 14, p.x2 - 14); }
const WINDUP = new Set(['aoe', 'rain', 'strike', 'nova', 'corpse', 'fissure', 'beam', 'chain', 'zone', 'wall', 'cyclone']);
const RANGED_GUN = /bullet|rocket|bomb/;

export function cast(a, sk, target, echo) {
  if (!echo && !ready(a, sk)) return false;
  const rank = Math.max(1, a.rank(sk.id)), m = sk.m, T = tierOf(a, sk, rank);
  if (!echo) {
    a.mp -= costOf(a, sk);
    const as = a.stats.asMul || 1, ut = useTime(sk) / as;
    a.cd[sk.id] = Math.max(cooldown(sk), ut * 0.95);
    a.useT = Math.max(0.12, ut * (sk.kind === 'buff' || sk.kind === 'summon' ? 0.6 : 0.8));
  }
  if (target && a.enemyOf(target) && Math.abs(target.x - a.x) > 6) a.body.face = target.x > a.x ? 1 : -1;
  if (target) a.target = target;
  if (MELEE_KINDS.has(sk.kind) || sk.attack) a.lunge = 1; else a.castT = 1;
  // the Rogue's Combo Points (Velscour's rogue.js): builders add, finishers spend them all for 0.55 + 0.33 a point
  if (a.cls === 'rogue') {
    if (G.time - (a.cpT || 0) > 10) a.cp = 0; a.cpT = G.time;
    if (m.fin) { const cp = a.cp || 0; T.mul = 0.55 + 0.33 * cp; T.cp = cp; a.cp = 0; if (cp) sigSpend(a, cp); }
    else if (m.cp) a.cp = Math.min(5, (a.cp || 0) + m.cp);
  }
  a._castSk = sk;
  const mine = loud(a) === 1 && seen(a);
  if (!MELEE_KINDS.has(sk.kind) && mine) {
    const fromMouth = sk.kind === 'beam' && (a.cls === 'dragoon' || a.cls === 'dragon_knight') && (sk.m.cone || /breath|dragon|flame|fire/.test(sk.fx));
    const c = elemRgb(sk.el), [mx, my] = fromMouth ? mouth(a) : muzzle(a);
    if (sk.kind === 'proj' && RANGED_GUN.test(sk.fx) && a.cls === 'gunner') {      // a gun: a cone of flame at the barrel, a kick, a spent case
      flashFx({ shape: 'cone', x: mx + a.face * 30, y: my, w: 70 + 40 * T.power, h: 46 + 20 * T.power, flip: a.face < 0, col: [1, 0.8, 0.4], dur: 0.07 }); flashFx({ shape: 'star', x: mx, y: my, w: 40, h: 40, col: [1, 0.95, 0.7], dur: 0.05, rot: Math.random() * 3 });
      flashLight(mx, my, 190, [1, 0.75, 0.4], 0.9, 0.1); a.body.vx -= a.face * (60 + 160 * T.power);
      G.parts.add({ shape: 'px', x: a.x, y: my, vx: -a.face * rnd(60, 140), vy: -rnd(180, 300), g: 1500, life: 0.7, size: 5, col: [0.9, 0.75, 0.3], add: 0, spin: 14, floor: a.y });
    } else {
      flashFx({ shape: 'ring', x: mx, y: my, w: 16, h: 16, col: c, dur: 0.14, grow: 1.4, a: 0.8 });
      flashFx({ shape: 'star', x: mx, y: my, w: 22, h: 22, col: c, dur: 0.07, grow: 0.5, rot: Math.random() * 3, a: 0.9 });
      for (let i = 0; i < 2; i++) elemTrail(sk.el, mx + rnd(-5, 5), my + rnd(-5, 5), 0.7);
      flashLight(mx, my, 150 + sk.row * 40, c, 0.75, 0.2);
    }
    // the bigger spells gather first: motes drawn in toward the hand
    if (sk.row >= 1) for (let i = 0; i < 4 + sk.row * 3; i++) { const ang = rnd(0, 6.28), d = rnd(40, 80); G.parts.add({ shape: 'mote', x: mx + Math.cos(ang) * d, y: my + Math.sin(ang) * d, vx: -Math.cos(ang) * d * 4, vy: -Math.sin(ang) * d * 4, drag: 2, life: 0.25, size: rnd(8, 14), size2: 3, col: i % 2 ? c : elemCore(sk.el) }); }
  }
  // the top row of a tree is a show-stopper when it is yours: the screen takes a pulse where it lands
  if (a.isPlayer && sk.row === 2 && ULT_KINDS[sk.kind] !== undefined) {
    const at = target && a.enemyOf(target) ? target : aim(a, reach(sk)), px = sk.kind === 'nova' || sk.kind === 'whirl' || sk.kind === 'beam' || !at ? a.x : at.x, py = sk.kind === 'nova' || sk.kind === 'whirl' || sk.kind === 'beam' || !at ? a.cy : at.cy;
    const col = elemCore(sk.el), d = ULT_KINDS[sk.kind] + (T.tier >= 3 && WINDUP.has(sk.kind) ? 0.2 : 0);
    if (d <= 0) pulse(px, py, col, 0.9); else G.effects.push({ t: 0, upd(dt) { this.t += dt; if (this.t >= d) { pulse(px, py, col, 0.9); return false; } return true; }, draw() {} });
  }
  sfxAt(sk.kind === 'melee' ? (m.cleave || m.n > 2 ? 'swing_heavy' : 'swing') : sk.kind === 'proj' && sk.attack ? (sk.fx === 'rang' || sk.fx === 'chakram' ? 'swing' : 'shoot') : sk.kind === 'buff' ? 'buff' : sk.kind === 'heal' ? 'heal' : sk.kind === 'summon' ? 'summon' : sk.kind === 'dash' || sk.kind === 'blink' ? 'dash' : a.cls === 'bard' ? 'cast' : castSfx(sk.el), a, a.isPlayer ? 0.9 : 0.35);
  if (a.isPlayer && sk.row >= 1 && sk.id !== a.data.basic && !echo) { for (let i = G.floaters.length - 1; i >= 0; i--) if (G.floaters[i].banner) G.floaters.splice(i, 1); }
  if (a.isPlayer && sk.row >= 1 && sk.id !== a.data.basic && !G.bossFight && !echo) G.floaters.push({ banner: true, x: a.x, y: a.y - a.h - 26, str: null, word: sk.name, color: ELEM[sk.el]?.glow || '#fff', t: 0.45, scale: 1 });
  const run = () => castWith(a, sk, () => (KIND[sk.kind] || KIND.proj)(a, sk, rank, m, target && !target.dead ? target : null, T), target);
  if (T.tier >= 3 && WINDUP.has(sk.kind) && !echo) {
    // a set piece gathers for a beat: the caster holds the pose over a closing circle, the light dips, then it breaks
    const d = 0.2, col = elemRgb(sk.el); a.useT = Math.max(a.useT, d + 0.25);
    if (mine) { flashFx({ shape: 'rune', x: a.x, y: a.y - 6, w: 300, h: 70, col, dur: d + 0.12, grow: -0.55, a: 0.85 }); flashFx({ shape: 'ring', x: a.x, y: a.cy, w: 260, h: 260, col, dur: d, grow: -0.8, a: 0.5 }); }
    if (a.isPlayer && !G.bossFight && G.rd && G.rd.post) G.rd.post.dark = Math.max(G.rd.post.dark, 0.3);
    after(d, () => { a.castT = 1; jolt(a, 6, 0.03); run(); }, a);
  } else { run(); if (T.tier >= 2 && !MELEE_KINDS.has(sk.kind) && sk.kind !== 'buff' && sk.kind !== 'summon' && sk.kind !== 'heal') jolt(a, T.tier >= 3 ? 5 : 3); }
  if (!echo) { sigWake(a); sigCast(a, sk, target, rank); }
  if (m.canon && !echo) after(0.32, () => cast(a, sk, a.target, true), a);      // Canon: an echo of the note follows
  return true;
}

const dm = (a, sk, T, mul = 1) => () => skillHit(a, sk, mul * (T.mul || 1));
const sh = (a, sk, T, mul = 1) => skillHit(a, sk, mul * (T.mul || 1));
const ULT_KINDS = { nova: 0, whirl: 0, beam: 0.05, aoe: 0.24, rain: 0.35, strike: 0.14, fissure: 0.1, leap: 0.55, corpse: 0.24, cyclone: 0, chain: 0, wall: 0.05, zone: 0.05 };
/** Afterimages: the actor leaves fading copies of itself in the element's colour (draw.js). */
const ghost = (a, col, t = 0.3) => { if (loud(a) !== 1) return; a.ghostUntil = Math.max(a.ghostUntil || 0, G.time + t); a.ghostCol = col; };
const RAY_LEN = [4, 4.8, 5.8, 6.6, 5.8, 4.8, 4], GEMS = [[1, 0.25, 0.25], [1, 0.6, 0.2], [1, 0.95, 0.3], [0.4, 1, 0.4], [0.3, 0.8, 1], [0.4, 0.45, 1], [0.8, 0.4, 1]];
const HATCH = ['white', 'orange', 'pink', 'yellow', 'green', 'brown'], GRUB_MAX = 7;
const KIND = {
  melee(a, sk, rank, m, target, T) {
    const n = Math.min(10, m.n || 1), around = m.arc >= 300 || sk.fx === 'spin', wide = m.cleave || m.arc || around;
    const rx = reach(sk), col = elemRgb(sk.el), core = elemCore(sk.el), thrust = /thrust|spear|javelin|lance|dagger/.test(sk.fx), claw = /claw|bite/.test(sk.fx), big = 1 + 0.3 * T.power;
    const heavy = n === 1 && !thrust && !around && a.body.plat && (T.tier >= 2 || (m.dmg || 1) >= 2), flurry = n >= 5 && T.tier >= 1;
    let left = n, t = 0, k = 0;
    const strike = (last, mul = 1) => {
      const f = a.face, list = around ? inBox(a, a.x - rx, a.x + rx, a.y - a.h - 40, a.y + 20, 8) : inBox(a, a.x - 18 * f, a.x + rx * f, a.y - a.h - 34, a.y + 24, wide || heavy ? 6 : n > 1 ? 2 : 3);
      let first = null;
      for (const tg of list) {
        const d = sh(a, sk, T, mul); hit(a, tg, d.amount, { ...hopts(sk), el: sk.el, crit: d.crit, dir: around ? Math.sign(tg.x - a.x) || f : f, cut: !thrust && sk.fx !== 'smash', melee: true, tier: T.tier }); first = first || tg;
        if (m.exp && last) blast({ owner: a, x: tg.x, y: tg.cy, r: 1.2 * TILE * (m.r ?? 1), dmg: dm(a, sk, T, 0.6), hopts: {}, skip: tg, quiet: true, ...T });
      }
      if (m.chain && first) { const seenSet = new Set([first]), pts = [[first.x, first.cy]]; let c = first; for (let i = 0; i < m.chain; i++) { c = nearestFoe(a, c.x, c.cy, 5 * TILE, seenSet); if (!c) break; seenSet.add(c); pts.push([c.x, c.cy]); const d = sh(a, sk, T, 0.6); hit(a, c, d.amount, { el: sk.el, crit: d.crit }); } if (pts.length > 1) chainFx(pts, sk.el); }
      const up = k % 2 === 1; k++;
      if (thrust) { flashFx({ shape: 'thrust', follow: a, ox: f * (rx * 0.55), oy: -6 + rnd(-8, 8), w: rx * 1.25 * big, h: 34 * big, flip: f < 0, col, dur: 0.14 }); flashFx({ shape: 'thrust', follow: a, ox: f * (rx * 0.6), oy: -6, w: rx * 1.1 * big, h: 12, flip: f < 0, col: core, dur: 0.1 }); if (loud(a) === 1) flashLight(a.x + f * rx * 0.8, a.cy, 140, col, 0.5, 0.14); }
      else if (claw) flashFx({ shape: 'claw', follow: a, ox: f * rx * 0.5, oy: -6, w: rx * 1.3 * big, h: rx * 1.3 * big, flip: f < 0, rot: (up ? 0.5 : -0.3) * f, col: core, dur: 0.16 });
      else slashFx({ follow: a, ox: f * (around ? 0 : rx * 0.42), oy: -4, w: rx * (around ? 2.1 : 1.35) * big * mul ** 0.3, h: (around ? 1.0 : 1.25) * Math.max(100, rx * 0.9) * big, flip: f < 0, rot: (up ? 0.5 : -0.25) * f, col, core, dur: 0.17, ...T, sw: around ? 'around' : up ? 'up' : 'down' });
      if (around) slashFx({ follow: a, ox: 0, oy: -4, w: rx * 2.1 * big, h: rx * big, flip: f > 0, col, core, dur: 0.17, ...T, sw: 'around' });
      a.lunge = Math.max(a.lunge, 0.75);
      if (list.length && T.tier >= 1 && (last || n === 1)) jolt(a, 2 + T.tier * 2, T.tier >= 2 ? 0.035 : 0);
      return list;
    };
    // the Barbarian's Bash throws a fan of five short forks of lightning
    if (sk.id === 'barbarian.0.0') for (let i = -2; i <= 2; i++) spawnProj({ owner: a, x: muzzle(a)[0], y: muzzle(a)[1], vx: Math.cos(i * 0.23) * 12 * TILE * a.face, vy: Math.sin(i * 0.23) * 12 * TILE, dmg: dm(a, sk, T, 0.24), hopts: { kb: 0.1 }, range: 3.1 * TILE, size: 0.68, ...T, el: 'light', fx: 'bolt' });
    if (heavy) {
      // a heavy blow is a rising cut and a falling strike: he goes up with the blade and comes down on them
      const b = a.body, f = a.face; a.useT = Math.max(a.useT, 0.5); a.inv = Math.max(a.inv, 0.42); a.hurtInv = false; ghost(a, col, 0.55);
      slashFx({ follow: a, ox: f * rx * 0.3, oy: -30, w: rx * 1.1 * big, h: 190 * big, flip: f < 0, rot: -1.1 * f, col, core, dur: 0.2, ...T, sw: 'rise' });
      b.plat = null; b.rope = null; b.vy = -560 - 90 * T.tier; b.vx = f * 70; a.leaping = true;
      G.effects.push({ upd(dt) {
        t += dt; if (a.dead) { a.leaping = false; return false; }
        if (t < 0.1 || (!b.plat && t < 1.3)) { if (b.vy > 0) b.vy += 2400 * dt; b.vx = f * 70; return true; }
        a.leaping = false; b.vx = 0; a.squash = -0.24; a.body.face = f;
        const got = strike(true, 1); slashFx({ follow: a, ox: f * rx * 0.45, oy: -20, w: rx * 1.5 * big, h: 250 * big, flip: f < 0, rot: 0.9 * f, col, core, dur: 0.22, ...T, sw: 'fall' });
        if (loud(a) === 1 && seen(a) && !(a._fxMove > G.time)) { G.parts.add({ shape: 'wave', x: a.x + f * rx * 0.5, y: a.y - 6, life: 0.35, size: 40, size2: 300 + 200 * T.power, asp: 0.2, col: core, a: 0.85 }); G.parts.burst(a.x + f * rx * 0.5, a.y - 4, 8, { shape: 'smoke', speed: 220, life: 0.5, size: 26, size2: 70, col: [0.4, 0.36, 0.32], add: 0, a: 0.5, dir: -Math.PI / 2, arc: 3, drag: 3 }); }
        jolt(a, 7 + T.tier * 2, got.length ? 0.05 : 0); sfxAt('hit_heavy', a, 0.6);
        return false; }, draw() {} });
      return;
    }
    strike(left === 1); left--;
    if (left > 0) G.effects.push({ upd(dt) { if (a.dead) return false; t += dt; while (t >= 0.085 && left > 0) { t -= 0.085; left--;
      // a long flurry carries him through the pack and back: every other pair of cuts lands from the far side
      if (flurry && (n - left) % 3 === 0 && a.body.plat) { const tg = aim(a, rx + 60); if (tg) { const side = Math.sign(tg.x - a.x) || a.face; ghost(a, col, 0.2); shift(a, (tg.x + side * (tg.w * 0.5 + 34)) - a.x); a.body.face = -side; if (loud(a) === 1 && seen(a)) flashFx({ shape: 'thrust', x: tg.x, y: a.cy, w: 200, h: 26, flip: side < 0, col: core, dur: 0.12 }); } }
      else if (n > 2) shift(a, a.face * 7);
      strike(left === 0, left === 0 && n > 2 ? 1.0 : 1); sfxAt('swing', a, 0.4); } return left > 0; }, draw() {} });
  },
  proj(a, sk, rank, m, target, T) {
    const n0 = m.n || 1, tg = target && a.enemyOf(target) ? target : aim(a, reach(sk) * 1.1), f = a.face;
    const range = reach(sk);
    const [ox, oy] = muzzle(a);
    let base = 0; if (tg) base = clamp(Math.atan2(tg.cy - oy, Math.abs(tg.x - ox) + 1), -0.65, 0.65);
    const full = m.ring || m.nova;
    // ---- boomerangs: out along an arc and home to the hand, cutting on both passes
    if (m.ret) {
      const n = Math.min(8, n0), dist = (m.r ?? 1) >= 2 && a.cls === 'boomerang_knight' ? Math.max(range * 1.45, (G.cam.fit ? G.cam.fit.viewW : G.cam.viewW) * 0.48) : range, size = Math.pow(m.r ?? 1, 0.8) * (1 + 0.15 * T.power), speed = 9 * TILE * (m.spd || 1) * 1.1;
      for (let i = 0; i < n; i++) {
        const ang = full ? i / n * Math.PI * 2 : (f > 0 ? base : Math.PI - base), bow = full ? 0.12 : n === 1 ? 0.16 : (i - (n - 1) / 2) / ((n - 1) / 2) * 0.34;
        spawnRang({ owner: a, x: ox, y: oy, ang, dist: dist * (full ? 0.8 : 1), speed, dmg: dm(a, sk, T), hopts: hopts(sk), bow, size, home: !!m.home, bounce: m.bounce || 0, ...T, name: sk.fx === 'shuriken' ? 'Windmill Shuriken' : sk.fx === 'chakram' && sk.name !== 'Chakram' ? 'Chakram' : sk.name });
      }
      return;
    }
    const sp = clamp((m.spd || 1) * 9 * TILE * (/bullet/.test(sk.fx) ? 1.4 : /arrow/.test(sk.fx) ? 1.25 : 1.15), 380, 1250);
    // ---- the Bard's notes: glyphs on their staves
    if (/^n_/.test(sk.fx)) {
      const n = Math.min(8, n0), step = Math.min(0.2, (m.spread ? m.spread * Math.PI / 180 : 0.5) / Math.max(1, n - 1)), tc = NOTE_TIERS[noteTier(rank)], g = sk.fx.slice(2);
      for (let i = 0; i < n; i++) {
        const ang = base + (i - (n - 1) / 2) * step, lob = !!m.lob;
        noteProj({ owner: a, x: ox, y: oy, vx: Math.cos(ang) * sp * f * (lob ? 0.75 : 1), vy: Math.sin(ang) * sp + (lob ? -330 : 0), grav: lob ? 900 : 0, dmg: dm(a, sk, T), hopts: hopts(sk), range, pierce: !!m.pierce, bounce: m.bounce || 0, exp: m.exp ? 1.1 * TILE * (m.r ?? 1) : 0, cresc: !!m.cresc, size: lob ? 1.5 : 1, glyph: g, tierCol: tc, ...T,
          onEnd: lob ? (e) => { soundRing(e.x, e.y - 20, 1.8 * TILE * (m.r ?? 1), tc, { n: 3, asp: 0.6 }); jolt(a, 6); } : null });
      }
      return;
    }
    // ---- Wyrmflame Serpent: a slow serpent of fire that swims an S through the pack and leaves a burning wake
    if (sk.fx === 'serpent') {
      const tr = new Trail(22, 1 / 40), ph = chance(0.5) ? 0 : Math.PI, col = elemRgb(sk.el); let wakeT = 0.1;
      flyer({ owner: a, x: ox, y: oy, vx: sp * f, vy: 0, dmg: dm(a, sk, T), hopts: hopts(sk), range, pierce: true, hitR: 30, ...T,
        onTick(e, dt) { const d = e.dist, ramp = Math.min(1, d / 50); e.vy = 34 * (Math.PI * 2 / 150) * Math.cos(Math.PI * 2 * d / 150 + ph) * ramp * sp; tr.push(dt, e.x, e.y); if ((wakeT -= dt) <= 0) { wakeT = 0.25; const gy = groundAt(e.x, e.y); if (gy - e.y < 160) zone({ owner: a, x: e.x, y: gy, rx: 0.6 * TILE, ry: 60, dur: 1.6, tick: 0.5, dmg: dm(a, sk, T, 0.15), hopts: { burn: sk.el === 'fire' }, style: 'field', ...T, fx: 'serpentwake', el: sk.el }); } if (e.L === 1 && G.frame % 2 === 0) elemTrail(sk.el, e.x, e.y, 1.2, e.vx, e.vy); },
        draw(rd, e) { tr.draw(rd, e.x, e.y, 46, [1, 0.45, 0.08], 0.85); tr.draw(rd, e.x, e.y, 18, [1, 0.9, 0.5], 0.9); rd.affine(SHAPES.flame, [0, f, -1, 0, e.x + f * 10, e.y], -30, -46, 60, 92, [1, 0.6, 0.15, 1], null, 1); rd.affine(SHAPES.dot, [1, 0, 0, 1, e.x + f * 16, e.y - 8], -4, -4, 8, 8, [1, 1, 0.7, 1], null, 1); light(e.x, e.y, 200, col, 0.7); } });
      return;
    }
    const n = Math.min(full ? 12 : m.rand ? 16 : 7, n0), more = Math.pow(n0 / n, 0.65);
    const step = full ? (Math.PI * 2) / n : Math.min(0.16, (m.spread ? 0.9 : 0.5) / Math.max(1, n - 1));
    const size = (/meteor|fireball|comet|sun|quasar|nuke|rocket/.test(sk.fx) ? 1.5 : 1) * (1 + 0.3 * T.power) * (m.r && !m.exp ? Math.min(1.6, Math.sqrt(m.r)) : 1);
    const ricN = m.ricochet ? Math.min(m.ricochet, 2 + Math.floor((rank - 1) / 4)) : 0;
    const fire = (i, ang) => {
      const [mx, my] = m.rand ? muzzle(a) : [ox, oy], ff = full ? 1 : m.rand ? a.face : f;
      const vx = Math.cos(ang) * sp * ff, vy = Math.sin(ang) * sp;
      spawnProj({ owner: a, x: mx, y: my, vx, vy: vy + (m.lob ? -260 : 0), grav: m.lob ? 900 : 0, dmg: dm(a, sk, T, more), hopts: hopts(sk), range,
        pierce: !!m.pierce, home: !!m.home, exp: m.exp ? 1.5 * TILE : 0, bounce: m.bounce || (ricN ? ricN - 1 : 0) || (m.chain ? 3 : 0), size, ...T,
        onHit: ricN || m.split || m.refract ? (t, e) => {
          if (ricN && (e.bounce === 0 || !nearestFoe(a, e.x, e.y, 460, e.hitSet)) && !e._burst) { e._burst = true; blast({ owner: a, x: t.x, y: t.cy, r: 1.5 * TILE, dmg: dm(a, sk, T, 0.75), hopts: {}, skip: t, big: true, ...T, el: 'holy' }); }      // Shield Throw bursts at its last foe
          if (m.split && !e._split) { e._split = true; const b0 = Math.atan2(e.vy, e.vx); for (let k = -1; k <= 1; k++) spawnProj({ owner: a, x: t.x, y: t.cy, vx: Math.cos(b0 + k * 0.45) * sp, vy: Math.sin(b0 + k * 0.45) * sp, dmg: dm(a, sk, T, 0.55), hopts: hopts(sk), range: range * 0.6, size: size * 0.8, exp: m.exp ? TILE : 0, ...T }).hitSet.add(t); }
          if (m.refract && !e._refr) {      // Prismatic Refractor: the crystal splits into seven rays on its first foe
            e._refr = true; const b0 = Math.atan2(e.vy, e.vx), hits = new Map();
            for (let k = 0; k < 7; k++) {
              const ra = b0 + (k / 6 - 0.5) * 1.22, L = RAY_LEN[k] * TILE * 1.1 * rnd(0.92, 1.06), ex = e.x + Math.cos(ra) * L, ey = e.y + Math.sin(ra) * L;
              for (let d = 30; d <= L; d += 44) for (const c of inEllipse(a, e.x + Math.cos(ra) * d, e.y + Math.sin(ra) * d, 28, 34, 4)) { if (e.hitSet.has(c)) continue; const hn = hits.get(c) || 0; if (hn >= 2 || c._rk === k) continue; c._rk = k; hits.set(c, hn + 1); const q = sh(a, sk, T, 0.5); hit(a, c, q.amount, { el: 'arcane', crit: q.crit, kb: 0.2 }); }
              flashFx({ shape: 'thrust', x: (e.x + ex) / 2, y: (e.y + ey) / 2, w: L, h: 22, rot: ra, col: GEMS[k], dur: 0.32, ...T, fx: 'refract' }); flashFx({ shape: 'thrust', x: (e.x + ex) / 2, y: (e.y + ey) / 2, w: L, h: 7, rot: ra, col: [1, 1, 1], dur: 0.22 });
            }
            for (const c of hits.keys()) c._rk = undefined; flashFx({ shape: 'star', x: e.x, y: e.y, w: 120, h: 120, col: [1, 1, 1], dur: 0.2, grow: 0.6 }); jolt(a, 5, 0.03);
          }
        } : null });
    };
    if (m.rand) {      // a stream of shots, one after another, each a little off the line (Full Auto, Strafe, Minigun)
      let i = 0, t = 0; a.useT = Math.max(a.useT, n * 0.035 * 0.8);
      const spread = (m.spread || 28) * Math.PI / 180 * 0.35;
      G.effects.push({ upd(dt) { if (a.dead) return false; t += dt; while (t >= 0 && i < n) { t -= 0.035; i++; fire(i, base + rnd(-spread, spread)); if (i % 2 === 0) sfxAt('shoot', a, 0.3); if (a.cls === 'gunner' && loud(a) === 1 && seen(a)) { const [mx, my] = muzzle(a); flashFx({ shape: 'cone', x: mx + a.face * 24, y: my, w: 56, h: 36, flip: a.face < 0, col: [1, 0.8, 0.4], dur: 0.05 }); } } return i < n; }, draw() {} });
      return;
    }
    for (let i = 0; i < n; i++) fire(i, base + (full ? i * step : (i - (n - 1) / 2) * step));
  },
  nova(a, sk, rank, m, target, T) {
    const r = 3.1 * TILE * (m.r ?? 1), col = elemRgb(sk.el), n = Math.min(4, m.n || 1), bard = a.cls === 'bard';
    const pulseAt = (i) => {
      const rr = r * (n > 1 ? 0.7 + 0.3 * (i + 1) / n : 1);
      blast({ owner: a, x: a.x, y: a.cy, r: rr, ry: rr * 0.62, dmg: dm(a, sk, T, n > 1 ? 1 / Math.sqrt(n) : 1), hopts: hopts(sk), pull: !!m.pull, big: sk.row > 0, max: 14, quiet: i > 0 && i < n - 1, ...T });
      flashFx({ shape: 'ring', x: a.x, y: a.cy, w: rr * 1.2, h: rr * 0.75, col, dur: 0.3, grow: 0.9, a: sk.el === 'phys' ? 0.4 : 0.85 });
      if (bard || /sonic|drum|shock|note/.test(sk.fx)) soundRing(a.x, a.cy, rr, bard ? NOTE_TIERS[noteTier(rank)] : col, { n: 3, asp: 0.62 });
      if (T.tier >= 2) jolt(a, 5 + T.tier * 2, i === n - 1 ? 0.04 : 0);
    };
    pulseAt(0); for (let i = 1; i < n; i++) after(i * 0.28, () => pulseAt(i), a);
    if (m.heal) for (const f of friends(a, r)) heal(f, f.maxHp * 0.08);
  },
  aoe(a, sk, rank, m, target, T) {
    const tg = target && a.enemyOf(target) ? target : aim(a, reach(sk)), n = Math.min(12, m.n || 1), r = 2.1 * TILE * (m.r ?? 1);
    const self = !!m.barrage, x = self ? a.x : tg ? tg.x : a.x + a.face * 4 * TILE, y = self ? a.cy : tg ? tg.cy : a.cy, col = elemRgb(sk.el);
    const delay0 = m.delay ?? (m.rog === 'giant' ? 0.6 : 0.22),      // (the executioner's blade takes its time to fall: Velscour's is 0.75 s)
      fall = /meteor|comet|sun|moon|starfall|nuke|bomb|pillar|hammer/.test(sk.fx), gy = groundAt(x, y);
    if (m.barrage) {      // the Dragoon's Spearfall: wave after wave of spears on his own position
      for (let w = 0; w < m.barrage; w++) after(w * 0.4, () => { for (let i = 0; i < 7; i++) { const sx = a.x + (i - 3) * r * 0.3 + rnd(-14, 14), sy = groundAt(sx, a.y); drop({ owner: a, shape: 'lance', x: sx, y: sy - 30, dx: -a.face * 120, h: 420, dur: 0.24, delay: i * 0.03, w: 150, hh: 14, col: [0.9, 0.95, 1], glow: col, model: (rd, px, py, rot, hh, al) => drawLance(rd, px, py, rot - Math.PI / 2, 150, leapStyle(w * 7 + i), { at: 'mid', alpha: al, bloom: 0.4 }) }); } blast({ owner: a, x: a.x, y: a.cy, r, ry: 110, dmg: dm(a, sk, T, 1 / m.barrage), hopts: hopts(sk), delay: 0.26, big: true, max: 14, ...T }); after(0.26, () => jolt(a, 9, 0.04), a); }, a);
      return;
    }
    if (m.pull) {      // a gravity well: it drags them in while it gathers, then it goes
      const dur = Math.max(delay0, Math.min(1.2, m.dur || 0.6)); let t = 0;
      G.effects.push({ upd(dt) { t += dt; for (const o of inEllipse(a, x, y, r * 1.5, r, 12)) if (!o.boss && !o.body.rope) o.body.vx = Math.sign(x - o.x) * Math.min(260, Math.abs(x - o.x) * 5); return t < dur; }, draw() {} });
      blast({ owner: a, x, y, r, dmg: dm(a, sk, T), hopts: hopts(sk), delay: dur, big: true, pull: true, ...T }); after(dur, () => jolt(a, 6 + T.tier * 2, 0.04), a);
      return;
    }
    if (m.rog === 'giant' && loud(a) === 1) {      // Executioner's Blade: her own dagger, grown huge, falls out of the sky point first (3D: gfx/weapons3d.js)
      const it = (shownOf(a) || {}).weapon, g = [col[0] * 0.25, col[1] * 0.25, col[2] * 0.25];
      drop({ owner: a, shape: 'blade', x, y: gy - 100, dx: -a.face * 90, h: 560, dur: Math.max(0.2, delay0), hold: 1.2, w: 60, hh: 280, col: [1, 0.75, 0.75], glow: col, trail: sk.el,      // (it stands in the ground a moment, as Velscour's does)
        model: (rd, px, py, rot, hh, alpha) => { const an = rot - Math.PI / 2;      // (its point buried in the floor: cut at the ground line)
          return drawWeapon3D(rd, it, a.cls, px, py, { ang: an, len: hh, at: 'mid', tilt: 0.2, glow: g, alpha, floor: gy - (py - Math.sin(an) * hh * 0.5) }) || drawSteel(rd, 'dagger', px, py, { len: hh, ang: an, pitch: 0.2, glow: g, alpha, floor: gy - py }); } });
    }
    if (m.rog === 'fangs' && loud(a) === 1) groundBlades(x, gy, r * 0.75, { n: 11, h: 82, spread: 0.2, col });      // Fangs of the Earth: her 3D daggers up out of the floor (Velscour's GroundBlades)
    for (let i = 0; i < n; i++) {
      const bx = x + (n > 1 ? rnd(-r * 0.5, r * 0.5) : 0), d = delay0 + i * ((m.dur || n * 0.45) / n);
      blast({ owner: a, x: bx, y, r, dmg: dm(a, sk, T), hopts: hopts(sk), delay: d, big: true, pillar: /pillar|star|meteor|holy|smash|sun|hammer|thunderhead/.test(sk.fx), ult: T.tier >= 3 && i === 0, ...T });
      if (fall && /meteor|comet|nuke|bomb|sun|moon/.test(sk.fx) && loud(a) === 1) drop({ owner: a, shape: /nuke|bomb/.test(sk.fx) ? 'bomb' : 'rock', x: bx, y: gy - 30, dx: -a.face * (160 + 120 * T.power), h: 560, dur: Math.max(0.18, d), w: (/nuke|bomb/.test(sk.fx) ? 44 : 70) * (1 + 0.5 * T.power), hh: (/nuke|bomb/.test(sk.fx) ? 52 : 70) * (1 + 0.5 * T.power), col: /nuke|bomb/.test(sk.fx) ? [1, 1, 1] : [1, 0.7, 0.5], glow: col, trail: sk.el, spin: 7, ...T });
      if (T.tier >= 2 && i === 0) after(d, () => {
        jolt(a, 8 + T.tier * 3, 0.05);
        // the great ones break in stages: the blow, then the ground answering on either side
        if (T.tier >= 3) for (let k = 0; k < 4; k++) blast({ owner: a, x: bx + (k % 2 ? 1 : -1) * r * (0.55 + 0.35 * (k >> 1)), y, r: r * 0.5, dmg: () => ({ amount: 0 }), delay: 0.12 + 0.08 * (k >> 1), quiet: true, max: 1, ...T, aftershock: true });
      }, a);
    }
  },
  corpse(a, sk, rank, m, target, T) { KIND.aoe(a, sk, rank, { ...m, r: (m.r ?? 1) * 1.15 }, target, T); },
  beam(a, sk, rank, m, target, T) {
    if (m.root) {      // Thunderroot: lightning crawls the floor away from him as a branching figure; every foe it reaches is struck once
      const f = a.face, len = reach(sk), y0 = a.y, col = elemRgb(sk.el), core = elemCore(sk.el), got = new Set(), segs = []; let d = 0, t = 0, px = a.x, py = a.y - 6;
      G.effects.push({ back: false,
        upd(dt) { t += dt; const want = Math.min(len, t / 0.45 * len);
          while (d < want) { d += 26; const x = a.x0r + f * d, gy = groundAt(x, y0); if (Math.abs(gy - y0) > 90 || x < 30 || x > G.map.geo.w - 30) { d = len + 1; break; } const ny = gy - 6 + rnd(-5, 5); segs.push([px, py, x, ny, t]); if (chance(0.34)) { const bl = rnd(40, 110), ba = -rnd(0.5, 1.3) * (chance(0.8) ? 1 : -0.2); segs.push([x, ny, x + Math.cos(ba) * bl * f, ny + Math.sin(ba) * bl, t]); } px = x; py = ny;
            for (const o of inEllipse(a, x, gy - 40, 0.6 * TILE, 70, 6)) { if (got.has(o)) continue; got.add(o); const q = sh(a, sk, T); hit(a, o, q.amount, { ...hopts(sk), el: sk.el, crit: q.crit, dir: f }); }
            if (loud(a) === 1 && seen(a)) flashLight(x, ny, 160, col, 0.7, 0.15); }
          return t < 0.9; },
        draw(rd) { const fade = Math.min(1, (0.9 - t) * 4); for (const s of segs) { const age = t - s[4], fl = age < 0.08 ? 1 : 0.55 + 0.25 * Math.sin(t * 50 + s[0]); const dx = s[2] - s[0], dy = s[3] - s[1], L = Math.hypot(dx, dy), ang = Math.atan2(dy, dx), mx = (s[0] + s[2]) / 2, my = (s[1] + s[3]) / 2; rd.affine(SHAPES.zap, [Math.cos(ang), Math.sin(ang), -Math.sin(ang), Math.cos(ang), mx, my], -L * 0.6, -9, L * 1.2, 18, [core[0], core[1], core[2], fade * fl], null, 1); rd.affine(SHAPES.spark, [Math.cos(ang), Math.sin(ang), -Math.sin(ang), Math.cos(ang), mx, my], -L * 0.7, -10, L * 1.4, 20, [col[0], col[1], col[2], fade * fl * 0.8], null, 1); } } });
      a.x0r = a.x; jolt(a, 3);
      return;
    }
    const dur = m.dur || 1.2, ticks = Math.max(3, Math.round(dur / 0.2));
    const breath = !!m.cone || /breath|dragon|flame|fire|frost|blizzard|acid|poison|plague|locust|spray|wave|tide/.test(sk.fx), dragon = a.cls === 'dragoon' || a.cls === 'dragon_knight';
    beam({ owner: a, dur, len: reach(sk) * (breath ? 0.8 : 1), thick: (m.cone ? 70 : breath ? 44 : 30) * (1 + 0.45 * T.power), dmg: dm(a, sk, T, 2.4 / ticks), hopts: hopts(sk), tick: dur / ticks, breath,
      origin: breath && dragon ? () => mouth(a) : () => muzzle(a), ang: breath && dragon ? 0.34 : 0, ...T });
    if (a.cls === 'bard') {      // the Resonance Beam is a straight five-line staff with notes streaming along it
      const len = reach(sk), tc = NOTE_TIERS[noteTier(rank)]; let t = 0, tk = 0;
      G.effects.push({ upd(dt) { t += dt; if (a.dead) return false; if ((tk -= dt) <= 0 && loud(a) === 1) { tk = 0.09; const [mx, my] = muzzle(a); glyphFly({ x0: mx, y0: my + rnd(-8, 8), x1: mx + a.face * len, y1: my + rnd(-10, 10), dur: 0.36, glyph: pick(['q', 'e', 's2', 'e2', 't8']), col: tc, s: 0.85 }); } return t < dur; },
        draw(rd) { const [mx, my] = muzzle(a), fade = Math.min(1, (dur - t) * 6); rd.affine(SHAPES.staff, [a.face, 0, 0, 1, mx, my], 0, -17, len, 34, [tc[0], tc[1], tc[2], 0.9 * fade], null, 1); rd.affine(SHAPES.n_treble, [1, 0, 0, 1, mx + a.face * 14, my], -18, -24, 36, 48, [1, 1, 1, fade], null, 0); } });
    }
    a.useT = Math.max(a.useT, dur * 0.55);
    if (T.tier >= 2 && a.isPlayer) { let t = 0; G.effects.push({ upd(dt) { t += dt; G.cam.shake = Math.max(G.cam.shake, 1.5 + T.tier); return t < dur && !a.dead; }, draw() {} }); }
  },
  chain(a, sk, rank, m, target, T) {
    let tg = target && a.enemyOf(target) ? target : aim(a, reach(sk)); if (!tg) { puff(a.x + a.face * 60, a.cy, elemRgb(sk.el)); return; }
    if (m.lattice) {      // Storm Lattice: a web strung between every foe in reach, each node shocked every 0.3 s for 1.5 s
      const nodes = inEllipse(a, tg.x, tg.cy, 4.5 * TILE, 300, 99).sort((p, q) => Math.abs(p.x - tg.x) - Math.abs(q.x - tg.x)).slice(0, Math.max(2, m.n || 5)), links = [];
      for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) if (j === i + 1 || chance(0.35)) links.push([nodes[i], nodes[j]]);
      let t = 0, tk = 0; const redraw = () => { for (const [p, q] of links) if (!p.dead && !q.dead) chainFx([[p.x, p.cy], [q.x, q.cy]], sk.el); };
      chainFx([muzzle(a), [nodes[0].x, nodes[0].cy]], sk.el);
      G.effects.push({ upd(dt) { t += dt; if ((tk -= dt) <= 0) { tk = 0.3; for (const o of nodes) if (!o.dead) { const q = sh(a, sk, T, 0.4); hit(a, o, q.amount, { ...hopts(sk), el: sk.el, crit: q.crit, kb: 0, silent: t > 0.1 }); } redraw(); } return t < 1.5; }, draw() {} });
      return;
    }
    const seenSet = new Set(), pts = [muzzle(a)]; let mul = 1;
    for (let i = 0; i < (m.n || 5) && tg; i++) { seenSet.add(tg); pts.push([tg.x, tg.cy]); const d = sh(a, sk, T, mul); hit(a, tg, d.amount, { ...hopts(sk), el: sk.el, crit: d.crit }); if (m.nin === 'grapple' && !tg.boss) { tg.body.x = clamp(a.x + a.face * 50, 40, G.map.geo.w - 40); tg.body.y = a.y; tg.body.plat = a.body.plat; } mul *= 0.88; tg = nearestFoe(a, tg.x, tg.cy, 5 * TILE, seenSet); }
    chainFx(pts, sk.el); if (T.tier >= 2) { after(0.07, () => chainFx(pts, sk.el), a); jolt(a, 4 + T.tier); }
  },
  wall(a, sk, rank, m, target, T) {
    const tg = target && a.enemyOf(target) ? target : aim(a, reach(sk)), x = tg ? tg.x : a.x + a.face * 3 * TILE, gy = groundAt(x, tg ? tg.y : a.y);
    zone({ owner: a, x, y: gy, rx: 1.7 * TILE * (m.r ?? 1), ry: 120, dur: m.dur || 4, tick: 0.5, dmg: dm(a, sk, T), hopts: hopts(sk), style: 'wall', ...T });
    if (a.cls === 'bard' || sk.fx === 'sonic') { const tc = a.cls === 'bard' ? NOTE_TIERS[noteTier(rank)] : elemRgb(sk.el), dur = m.dur || 4; let t = 0; G.effects.push({ upd(dt) { t += dt; return t < dur; }, draw(rd) { const fade = Math.min(1, t * 5, (dur - t) * 3); for (let i = -4; i <= 4; i++) { const h = 60 + 70 * Math.abs(Math.sin(t * 7 + i * 1.3)); rd.rect(x + i * 22 - 7, gy - h, 14, h, [tc[0], tc[1], tc[2], 0.55 * fade]); rd.rect(x + i * 22 - 7, gy - h - 5, 14, 3, [1, 1, 1, 0.8 * fade]); } } }); }
  },
  zone(a, sk, rank, m, target, T) {
    const self = m.follow || m.at === 'self' || m.heal, tg = self ? null : (target && a.enemyOf(target) ? target : aim(a, reach(sk))), x = tg ? tg.x : a.x, gy = groundAt(x, tg ? tg.y : a.y), rx = 2.6 * TILE * (m.r ?? 1);
    zone({ owner: a, x, y: gy, rx, ry: 90, dur: m.dur || 5, tick: 0.5, dmg: dm(a, sk, T), hopts: hopts(sk), follow: m.follow ? a : null, heal: m.heal ? 0.015 : 0, style: 'field', ...T });
    if (sk.fx === 'caltrop') caltrops({ owner: a, x0: a.x + a.face * 20, y0: a.cy - 10, x, y: gy, rx, dur: m.dur || 5, n: 6 });
    if (m.pull) { const dur = m.dur || 5; let t = 0; G.effects.push({ upd(dt) { t += dt; for (const o of inEllipse(a, x, gy - 40, rx * 1.3, 110, 10)) if (!o.boss && !o.body.rope && Math.abs(o.x - x) > 20) o.body.vx += Math.sign(x - o.x) * 900 * dt; return t < dur; }, draw() {} }); }      // a vortex drags them to its eye
  },
  trap(a, sk, rank, m, target, T) { const n = Math.min(4, m.n || 1); for (let i = 0; i < n; i++) { const x = a.x + a.face * (40 + i * 70); zone({ owner: a, x, y: groundAt(x, a.y), rx: 2 * TILE * (m.r ?? 1), dur: 25, dmg: dm(a, sk, T), hopts: hopts(sk), style: 'trap', ...T }); } },
  orbit(a, sk, rank, m, target, T) {
    let n = Math.min(10, m.n || 3); const o = { owner: a, n, dur: m.dur || 6, radius: m.spiral ? 50 : 1.6 * TILE * (m.r ?? 1), grow: m.spiral ? 85 : 0, dmg: dm(a, sk, T), hopts: hopts(sk), ...T };
    if (m.shields) { o.n = Math.min(10, (m.n || 2) + Math.floor((rank - 1) / 2)); o.speed = 2.4; if (a._shields) a._shields.dead = true; }      // the Lancer's tower shields: more with rank, a recast replaces the ring
    if (hasOrbLook(sk.fx)) { const e = orbiters({ ...o, skName: sk.name, glyph: sk.fx.slice(2), tierCol: /^n_/.test(sk.fx) ? NOTE_TIERS[noteTier(rank)] : null, size: 1 + 0.2 * T.power, speed: o.speed || (m.spiral ? 5 : 4.2) }); if (m.shields) a._shields = e; }
    else orbit(o);
  },
  cyclone(a, sk, rank, m, target, T) { const n = Math.min(5, m.n || 1); for (let i = 0; i < n; i++) cyclone({ owner: a, x: a.x + a.face * (50 + i * 40), y: a.y, dir: i % 2 && n > 1 ? -a.face : a.face, speed: (m.spd || 1) * 2.6 * TILE * (1 + i * 0.15), dur: m.dur || 3.5, r: 1.1 * TILE * (m.r ?? 1) * (1 + 0.25 * T.power), dmg: dm(a, sk, T), hopts: hopts(sk), pull: !!m.pull, ...T }); if (T.tier >= 3) jolt(a, 6); },
  whirl(a, sk, rank, m, target, T) {
    const barb = a.cls === 'barbarian', dur = barb ? 30 : m.dur || 2, r = 1.9 * TILE * (m.r ?? 1) * (1 + 0.15 * T.power), col = elemRgb(sk.el), pullIn = (m.suck ? 1 : 0) + (barb && rank >= 6 ? 0.55 : 0); let t = 0, tk = 0; a.useT = 0.1; a.whirl = dur;
    G.effects.push({ upd(dt) { if (a.dead) { a.whirl = 0; return false; } t += dt; tk -= dt; a.spin = 1; a.whirl = dur - t;
      if (barb) { a.mp -= 10 * dt; if (a.mp <= 0) { a.mp = 0; a.whirl = 0; return false; } }      // the Barbarian's Whirlwind runs on rage and ends when it is spent
      if (!a.isPlayer && a.body.plat) { const tg = a.target && a.enemyOf(a.target) ? a.target : aim(a, 6 * TILE); if (tg && Math.abs(tg.x - a.x) > 30) a.body.vx = Math.sign(tg.x - a.x) * 4.2 * TILE * (barb ? 1.25 : 0.9); }      // bots carry it into the pack (you steer your own)
      if (pullIn) for (const o of inEllipse(a, a.x, a.cy, r * 1.6, 110, 10)) if (!o.boss && Math.abs(o.x - a.x) > 30) o.body.vx += Math.sign(a.x - o.x) * pullIn * 1400 * dt;
      if (tk <= 0) { tk += 0.22; for (const tg of inEllipse(a, a.x, a.cy, r, 80, 8)) { const d = sh(a, sk, T); hit(a, tg, d.amount, { ...hopts(sk), el: sk.el, crit: d.crit, kb: 0.3, cut: true, melee: true }); } slashFx({ follow: a, ox: 0, oy: 0, w: r * 2, h: r * 0.9, flip: (t * 8 | 0) % 2 === 0, col, core: elemCore(sk.el), dur: 0.2, ...T }); sfxAt('swing', a, 0.3); if (a.cls === 'bard' && loud(a) === 1) noteBurst(a.x + rnd(-r, r), a.cy, 1, NOTE_TIERS[noteTier(rank)]); if (T.tier >= 2) ghost(a, col, 0.25); }
      if (t >= dur) { a.whirl = 0; return false; } return true; }, draw() {} });
  },
  leap(a, sk, rank, m, target, T) {
    const back = m.nin === 'backflip', tg = target && a.enemyOf(target) ? target : aim(a, reach(sk), 260), b = a.body, maxd = 6.5 * TILE * (m.range ?? 1);
    const dx = back ? -a.face * 3 * TILE : tg ? clamp(tg.x - a.x, -maxd, maxd) : a.face * 4 * TILE, dive = T.tier >= 2 || /dragon|meteor/.test(sk.fx), T0 = dive ? 0.62 : 0.52, x0 = a.x, y0 = a.y, col = elemRgb(sk.el);
    if (back && sk.fx === 'caltrop') caltrops({ owner: a, x0: a.x, y0: a.cy, x: a.x, y: a.y, rx: 1.2 * TILE * (m.r ?? 1), dur: 5.3, n: 5 });      // caltrops where he stood
    b.plat = null; b.rope = null; b.vy = dive ? -1000 : -760; b.vx = dx / T0; a.inv = Math.max(a.inv, 0.7); a.hurtInv = false; a.useT = 0.5; let t = 0; a.leaping = true; ghost(a, col, 0.8);
    G.effects.push({ upd(dt) { t += dt; if (a.dead) { a.leaping = false; return false; } if (t < 0.12 || !b.plat) { if (t > 1.8) { a.leaping = false; return false; } b.vx = dx / T0; if (dive && b.vy > 0) { b.vy += 2600 * dt; if (G.frame % 2 === 0 && loud(a) === 1 && !(a._fxMove > G.time)) elemTrail(sk.el, a.x, a.cy, 1.6, 0, b.vy); } return true; }
      a.leaping = false; b.vx = 0; a.squash = dive ? -0.34 : -0.25; a.ghostUntil = 0;
      blast({ owner: a, x: a.x, y: a.y - 30, r: 2.3 * TILE * (m.r ?? 1), ry: 90, dmg: dm(a, sk, T), hopts: hopts(sk), big: true, ult: T.tier >= 3, ...T });
      if (m.nova || T.tier >= 3) blast({ owner: a, x: a.x, y: a.y - 30, r: 3.7 * TILE * (m.r ?? 1), ry: 100, dmg: m.nova ? dm(a, sk, T, 0.5) : () => ({ amount: 0 }), hopts: { kb: 0.6 }, delay: 0.14, quiet: true, ...T, aftershock: true });
      if (m.rog === 'dfa' && loud(a) === 1) groundBlades(a.x, a.y, 1.2 * TILE, { n: 6, h: 68, spread: 0.12, col });      // Death from Above: daggers stand in the ground where she lands
      if (back) zone({ owner: a, x: x0, y: y0, rx: 1.2 * TILE * (m.r ?? 1), ry: 70, dur: 5, tick: 0.5, dmg: dm(a, sk, T, 0.3), hopts: hopts(sk), style: 'field', ...T });
      if (loud(a) === 1 && !(a._fxMove > G.time)) { G.parts.burst(a.x, a.y - 4, 10, { shape: 'smoke', speed: 260, life: 0.6, size: 30, size2: 80, col: [0.4, 0.36, 0.32], add: 0, a: 0.55, dir: -Math.PI / 2, arc: 3.0, drag: 3 }); G.parts.add({ shape: 'wave', x: a.x, y: a.y - 6, life: 0.4, size: 40, size2: 420 + 260 * T.power, asp: 0.2, col: elemCore(sk.el), a: 0.9 }); }
      jolt(a, 8 + T.tier * 3, dive ? 0.06 : 0.03);
      return false; }, draw() {} });
  },
  dash(a, sk, rank, m, target, T) {
    const col = elemRgb(sk.el), segs = Math.min(4, m.n || 1); let seg = 0;
    const go = (tg0) => {
      const tg = tg0 && a.enemyOf(tg0) ? tg0 : null; if (tg && Math.abs(tg.x - a.x) > 8) a.body.face = tg.x > a.x ? 1 : -1;
      // as far as the foe and a little past (Velscour: min(5 x range, distance + half a tile)), at 16 tiles a second
      const f = a.face, dist = Math.min(5 * TILE * (m.range ?? 1), Math.max(2 * TILE, tg ? Math.abs(tg.x - a.x) + 0.5 * TILE + tg.w * 0.5 : 5 * TILE)), dur = Math.max(0.1, dist / (16 * TILE)), hitSet = new Set(); let t = 0, n = 0;
      a.inv = Math.max(a.inv, dur + 0.08); a.hurtInv = false; a.useT = Math.max(a.useT, dur); ghost(a, col, dur + 0.14 + 0.1 * T.tier);
      G.effects.push({ upd(dt) { if (a.dead) return false; t += dt; a.body.vx = f * dist / dur; a.lunge = 1;
        for (const o of inBox(a, a.x - 30, a.x + f * 60, a.y - a.h - 20, a.y + 20, 8)) { if (hitSet.has(o)) continue; hitSet.add(o); n++; const d = sh(a, sk, T); hit(a, o, d.amount, { ...hopts(sk), el: sk.el, crit: d.crit, dir: f, cut: true, melee: true }); if (m.exp && !m.n) blast({ owner: a, x: o.x, y: o.cy, r: 1.3 * TILE, dmg: dm(a, sk, T, 0.5), hopts: {}, skip: o, quiet: true, ...T });
          if (m.chain && n === 1) { const ss = new Set([o]), pts = [[o.x, o.cy]]; let c = o; for (let i = 0; i < m.chain; i++) { c = nearestFoe(a, c.x, c.cy, 5 * TILE, ss); if (!c) break; ss.add(c); pts.push([c.x, c.cy]); const q = sh(a, sk, T, 0.6); hit(a, c, q.amount, { el: sk.el, crit: q.crit }); } if (pts.length > 1) chainFx(pts, sk.el); } }
        if (a._fxMove > G.time) { /* gfx/spellfx/melee.js draws the dash */ } else if (G.frame % 3 === 0) G.parts.add({ shape: 'thrust', x: a.x - f * 30, y: a.cy, life: 0.22, size: 110 * (1 + 0.4 * T.power), asp: 0.45, col, a: 0.45, rot: f > 0 ? 0 : Math.PI });
        if (G.frame % 4 === 0 && a.body.plat && !(a._fxMove > G.time)) G.parts.add({ shape: 'smoke', x: a.x - f * 20, y: a.y - 6, vx: -f * 60, vy: -30, life: 0.45, size: 22, size2: 60, col: [0.45, 0.4, 0.36], add: 0, a: 0.4, front: false });
        if (t < dur) return true;
        a.body.vx = f * 120; seg++;
        if (m.exp && m.n) blast({ owner: a, x: a.x, y: a.cy, r: 1.5 * TILE, dmg: dm(a, sk, T, 0.5), hopts: {}, quiet: true, ...T });
        if (T.tier >= 1 && n) { slashFx({ follow: a, ox: -f * 40, oy: -6, w: 190 * (1 + 0.4 * T.power), h: 150, flip: f > 0, col, core: elemCore(sk.el), dur: 0.16, ...T }); jolt(a, 3 + T.tier * 2, T.tier >= 2 ? 0.04 : 0); }
        if (seg < segs) { const nx = nearestFoe(a, a.x, a.cy, 6 * TILE, null, 150); go(nx); }      // extra segments turn on the nearest foe again
        return false; }, draw() {} });
    };
    go(target && a.enemyOf(target) ? target : aim(a, 5 * TILE));
  },
  blink(a, sk, rank, m, target, T) {
    const tg = target && a.enemyOf(target) ? target : aim(a, reach(sk), 300), geo = G.map.geo, col = elemRgb(sk.el), ox = a.x, oy = a.cy;
    // he comes out of it BEHIND his mark, facing its back (if the foothold reaches that far)
    const side = tg ? Math.sign(tg.x - a.x) || a.face : a.face; let nx = tg ? tg.x + side * (tg.w * 0.5 + 44) : a.x + a.face * 5 * TILE;
    const tp = tg && tg.body.plat; if (tp && (nx < tp.x1 + 12 || nx > tp.x2 - 12)) nx = tg.x - side * (tg.w * 0.5 + 44);
    nx = clamp(nx, 50, geo.w - 50);
    const p = tp ? tp : (a.body.plat && nx >= a.body.plat.x1 && nx <= a.body.plat.x2 ? a.body.plat : dropTo(geo, nx, a.y - 30));
    puff(ox, oy, col, 10);
    if (p) { a.body.x = clamp(nx, p.x1 + 10, p.x2 - 10); a.body.y = p.y; a.body.plat = p; a.body.vx = a.body.vy = 0; a.body.rope = null; }
    if (tg) a.body.face = tg.x >= a.x ? 1 : -1;
    a.spawnT = 0.15; a.inv = Math.max(a.inv, 0.25); a.hurtInv = false; puff(a.x, a.cy, col, 10); ghost(a, col, 0.25);
    if (loud(a) === 1) { flashLight(ox, oy, 180, col, 0.8, 0.25); flashLight(a.x, a.cy, 200, col, 0.9, 0.3); G.parts.add({ shape: 'wave', x: a.x, y: a.cy, life: 0.25, size: 20, size2: 140, col: elemCore(sk.el), a: 0.8 }); G.parts.add({ shape: 'wave', x: ox, y: oy, life: 0.25, size: 140, size2: 10, col, a: 0.6 }); }
    flashFx({ shape: 'thrust', x: (ox + a.x) / 2, y: oy, w: Math.abs(a.x - ox) + 40, h: 30, flip: a.x < ox, col, dur: 0.22 });
    if ((m.dmg ?? 1) > 0 && tg) { blast({ owner: a, x: a.x, y: a.cy, r: 1.6 * TILE * (m.nova ? 1.5 : 1), dmg: dm(a, sk, T), hopts: hopts(sk), ...T }); a.lunge = 1; slashFx({ follow: a, ox: a.face * 50, oy: -4, w: 170, h: 150, flip: a.face < 0, rot: -0.4 * a.face, col, core: elemCore(sk.el), dur: 0.16, ...T }); slashFx({ follow: a, ox: a.face * 50, oy: -4, w: 170, h: 150, flip: a.face < 0, rot: 0.5 * a.face, col, core: elemCore(sk.el), dur: 0.2, ...T }); jolt(a, 3 + T.tier * 2, T.tier >= 1 ? 0.03 : 0); }
  },
  rain(a, sk, rank, m, target, T) {
    const tg = target && a.enemyOf(target) ? target : aim(a, reach(sk)), n = Math.min(30, m.n || 12), R = 3 * TILE * (m.r ?? 1), cx = tg ? tg.x : a.x + a.face * 4 * TILE, cy = tg ? tg.y : a.y, span = m.dur ? Math.min(2.4, m.dur * 0.8) : 1.5, more = Math.pow((m.n || 12) / n, 0.65);
    const bard = /^n_/.test(sk.fx), rocks = /meteor/.test(sk.fx), tc = bard ? NOTE_TIERS[noteTier(rank)] : elemRgb(sk.el);
    for (let i = 0; i < n; i++) {
      const x = cx + rnd(-R, R), gy = groundAt(x, cy), d = 0.25 + i * (span / n);
      blast({ owner: a, x, y: gy - 30, r: 1.05 * TILE, dmg: dm(a, sk, T, more), hopts: hopts(sk), delay: d, pillar: !bard, quiet: i % 3 !== 0, big: T.tier >= 3 && i % 5 === 0, ...T });
      if (loud(a) !== 1) continue;
      if (bard) glyphFly({ x0: x - 40, y0: gy - 460, x1: x, y1: gy - 30, dur: 0.3, delay: d - 0.3, glyph: pick(['q', 'e', 'e2']), col: tc, s: 1.1, burst: 2 });
      else if (sk.fx === 'dagger3' && i % 2 === 0) drop({ owner: a, shape: 'blade', x, y: gy - 24, dx: -a.face * 90, h: 480, dur: 0.25, delay: d - 0.25, w: 14, hh: 64, col: [0.92, 0.94, 0.98], glow: tc,      // Rain of Daggers: Velscour's steel falling point first
        model: (rd, x, y, rot, hh) => drawSteel(rd, 'dagger', x, y, { len: hh, ang: rot - Math.PI / 2, roll: 0.5, pitch: 0.25 }) });
      else if (rocks && i % 3 === 0) drop({ owner: a, shape: 'rock', x, y: gy - 30, dx: -a.face * 200, h: 520, dur: 0.3, delay: d - 0.3, w: 44 * (1 + 0.5 * T.power), hh: 44 * (1 + 0.5 * T.power), col: [1, 0.7, 0.5], glow: tc, trail: sk.el, spin: 8, ...T });
    }
    if (T.tier >= 2 && a.isPlayer) { let t = 0; G.effects.push({ upd(dt) { t += dt; if (t > 0.25) G.cam.shake = Math.max(G.cam.shake, 2 + T.tier); return t < span + 0.25; }, draw() {} }); }
  },
  strike(a, sk, rank, m, target, T) {
    const n = Math.min(12, m.n || 3), list = foes(a).filter(o => Math.abs(o.x - a.x) < 8 * TILE && Math.abs(o.cy - a.cy) < 320).sort((p, q) => Math.abs(p.x - a.x) - Math.abs(q.x - a.x)), blades = /blade|dagger/.test(sk.fx), col = elemRgb(sk.el);
    for (let i = 0; i < n; i++) {
      const tg = list.length ? list[i % list.length] : null; if (!tg && i > 2) break; if (tg && i >= list.length * 3) break; const x = tg ? tg.x : a.x + a.face * (100 + i * 80), y = tg ? tg.cy : a.cy, d = 0.12 + i * 0.1;
      blast({ owner: a, x, y, r: 1.1 * TILE, dmg: dm(a, sk, T), hopts: hopts(sk), delay: d, pillar: !blades, big: i === 0, ...T });
      if (blades && loud(a) === 1) drop({ owner: a, shape: 'blade', x, y, dx: (i % 2 ? 1 : -1) * 150, h: 420, dur: 0.16, delay: Math.max(0, d - 0.16), w: 26, hh: 150, col: [0.9, 0.97, 1], glow: col, ...T });      // (Sky Cutter: blades shear down out of the sky)
    }
    if (T.tier >= 2) after(0.12, () => jolt(a, 5 + T.tier * 2, 0.03), a);
  },
  fissure(a, sk, rank, m, target, T) {
    const f = a.face, steps = Math.round(9 * (m.range ?? 1)), y0 = a.y, x0 = a.x; let i = 0, t = 0;
    if (sk.fx === 'blade') {      // a saw rolls along the ground (Buzzsaw); Razor Ring Fissure looses three
      const n = Math.min(3, m.n || 1); for (let k = 0; k < n; k++) after(k * 0.12, () => saw({ owner: a, x: a.x + f * 30, y: a.y, dir: f, speed: 9 * TILE * (1 - k * 0.12), range: 7 * TILE * (m.range ?? 1), r: 0.85 * TILE * (1 + 0.2 * T.power), dmg: dm(a, sk, T, n > 1 ? 0.6 : 1), hopts: hopts(sk), ...T }), a);
      return;
    }
    const sonic = /sonic|wave/.test(sk.fx), tc = a.cls === 'bard' ? NOTE_TIERS[noteTier(rank)] : elemRgb(sk.el);
    G.effects.push({ upd(dt) { t += dt; while (t >= 0.06 && i < steps) { t -= 0.06; i++; const x = x0 + f * i * 0.85 * TILE; if (x < 30 || x > G.map.geo.w - 30) return false; const gy = groundAt(x, y0); if (Math.abs(gy - y0) > 100) return false; blast({ owner: a, x, y: gy - 28, r: 0.95 * TILE * (1 + 0.2 * T.power), dmg: dm(a, sk, T), hopts: hopts(sk), quiet: i % 3 !== 0, pillar: !sonic && i % 2 === 0, ...T, step: i }); if (sonic && i % 2 === 0 && loud(a) === 1) soundRing(x, gy - 60, 70 + i * 6, tc, { n: 1, asp: 2.4, life: 0.3, vx: f * 240 }); if (T.tier >= 2 && i % 3 === 0) jolt(a, 3 + T.tier); } return i < steps; }, draw() {} });
  },
  heal(a, sk, rank, m, target, T) { const amt = (0.2 + 0.012 * rank) * (m.amt ? m.amt / 25 : 1); for (const f of friends(a, 600)) if (f.kind === 'hero' || f === a) { heal(f, f.maxHp * amt); if (loud(a) === 1) pillarFx({ follow: f, col: [0.4, 1, 0.55], dur: 0.5, w: 60, ...T }); } },
  buff(a, sk, rank, m, target, T) {
    const amt = buffAmount(sk, rank), dur = skillDuration(sk, rank), stat = {};
    for (const k of m.buff || ['dmg']) stat[k] = (stat[k] || 0) + (k === 'regen' ? amt * 0.5 : k === 'leech' ? Math.max(2, amt * 0.15) : k === 'block' ? amt * 0.5 : k === 'speed' ? Math.min(40, amt * 0.6) : k === 'crit' ? amt * 0.5 : amt);
    const col = elemRgb(sk.el), list = m.party ? friends(a, 700).filter(f => f.kind === 'hero') : [a];
    for (const f of list) {
      const old = f.buffs.findIndex(b => b.id === sk.id); if (old >= 0) f.buffs.splice(old, 1);
      f.buffs.push({ id: sk.id, name: sk.name, stat, t: dur, dur, el: sk.el, aura: m.transform ? col : null });
      if (f.recompute) f.recompute();
      pillarFx({ follow: f, col, dur: 0.6, w: 70 * (1 + 0.4 * T.power), ...T }); if (f !== a && f.isPlayer) floater(f.x, f.cy - 60, null, 'x');
    }
    if (m.transform) { a.squash = 0.2; jolt(a, 6, 0.04); if (loud(a) === 1 && seen(a)) { G.parts.add({ shape: 'wave', x: a.x, y: a.cy, life: 0.4, size: 30, size2: 380, col: elemCore(sk.el), a: 0.8 }); if (a.isPlayer) pulse(a.x, a.cy, elemCore(sk.el), 0.7); } }      // a transformation breaks out of him
    if (m.pulse || (sk.el !== 'holy' && (m.slow || m.burn))) { let t = 0, tk = 1; const r = 2.4 * TILE; G.effects.push({ upd(dt) { if (a.dead) return false; t += dt; tk -= dt; if (tk <= 0) { tk += 1; blast({ owner: a, x: a.x, y: a.cy, r, ry: r * 0.6, dmg: dm(a, sk, T), hopts: hopts(sk), quiet: true, ...T }); } return t < dur; }, draw() {} }); }
  },
  curse(a, sk, rank, m, target, T) {
    const self = m.at === 'self', tg = self ? null : (target && a.enemyOf(target) ? target : aim(a, reach(sk))), x = tg ? tg.x : a.x, y = tg ? tg.cy : a.cy;
    const r = 3.4 * TILE * (m.r ?? 1), dur = skillDuration(sk, rank), col = elemRgb(sk.el), kinds = m.curse || ['amp'];
    for (const t of inEllipse(a, x, y, r, r * 0.6, 12)) {
      const d = sh(a, sk, T); hit(a, t, d.amount, { el: sk.el, crit: d.crit, kb: 0, silent: true });
      for (const k of kinds) { if (k === 'slow') t.status.slow = dur; else if (k === 'weaken') t.status.weaken = dur; else if (k === 'fear') t.status.fear = t.boss ? 0 : Math.min(3, dur); else if (k === 'stun' || k === 'charm' || k === 'confuse') { if (!t.boss) t.status.stun = 1.4; } else if (k === 'freeze') { if (!t.boss) t.status.freeze = 1.6; } else if (k === 'decay' || k === 'doom' || k === 'bomb') t.dots.push({ t: Math.min(8, dur), tick: 0.5, dmg: d.amount * 0.35, el: sk.el, src: a }); else t.status.amp = dur; }
      G.parts.burst(t.x, t.cy - t.h * 0.4, 5, { shape: 'skull', speed: 50, life: 0.9, size: 16, col, g: -60, add: 0.3 });
    }
    flashFx({ shape: 'rune', x, y: y + 30, w: r * 1.1, h: r * 0.34, col, dur: 0.6, grow: 0.25, a: 0.6, ...T });
  },
  summon(a, sk, rank, m, target, T) {
    let key = m.sum, S = SUMMONS[key]; if (!S) { KIND.buff(a, sk, rank, m, target, T); return; }
    const mine = a.summons.filter(s => !s.dead && s.skId === sk.id);
    if (S.grubs) {      // the Carrion Witch's brood: one of each colour first, the rest white; a full brood is roused, never thinned
      if (mine.length >= GRUB_MAX) { for (const g of mine) { g.maxHp = Math.round(g.maxHp * 1.2); g.hp = Math.min(g.maxHp, g.hp + g.maxHp * 0.2); g.frenzy = 4; g.atkT = 0; puff(g.x, g.cy, elemRgb('poison'), 8); } return; }
      const n = Math.min(m.n || 3, GRUB_MAX - mine.length), have = new Set(mine.map(g => g.grubKind));
      for (let i = 0; i < n; i++) { const k = HATCH.find(c => !have.has(c)) || 'white'; have.add(k); const s = spawnSummon(a, sk, SUMMONS['grub_' + k] || S, m.dur || 60, i, n); s.grubKind = k; s.life = 1e9; }
      return;
    }
    const n = Math.min(8, m.n || 1), cap = Math.min(10, m.max || Math.max(n, 3));
    while (mine.length + n > cap && mine.length) { const old = mine.shift(); old.hp = 0; old.dead = true; old.deadT = 0; }
    for (let i = 0; i < n; i++) spawnSummon(a, sk, S, m.dur || 35, i, n);
  },
};

// the Slime Lord's court slimes are drawn (and collide) at half their bestiary size: little jellies round his feet
const SLIME_K = 0.5;
export function spawnSummon(owner, sk, S, dur, i = 0, n = 1) {
  const look = S.look || {}; let art = look.art; if (Array.isArray(art)) art = pick(art);
  let def = art && mobDef(art);
  if (owner.cls === 'slime_lord' || (look.sprite === 'slime')) { const kind = (sk.m.sum || '').replace(/^sl_/, ''), all = BEST.groups.slimes || []; const fit = all.filter(d => d.tag === kind); const pool = fit.length ? fit : all; if (pool.length) def = pool[(owner.uid * 7 + (sk.idx || 0) * 3 + Math.floor(Math.random() * pool.length)) % pool.length]; }
  if (!def) def = mobDef(S.ai === 'ranged' ? 'ns_archer' : 'ns_warrior');
  const still = !!S.static || !S.spd || S.spd <= 0;
  const s = new Actor('summon', owner.x + owner.face * (50 + i * 34) * (i % 2 ? -1 : 1), owner.y - 4);
  s.team = owner.team; s.owner = owner; s.skId = sk.id; s.name = S.name; s.lvl = owner.lvl; s.S = S; s.sk = sk; s.def = def; s.still = still;
  const hw = clamp(look.h ? look.h * 1.8 : def.hw * 0.9, 44, 150);
  s.h = hw; s.w = Math.max(30, def.ww * hw / def.hw * 0.6); s.sprite = mobSprite(def, 'map'); if (!def.slime) s.sprite = { ...s.sprite, k: hw / (s.sprite.h || def.h) }; else { s.scale = SLIME_K; s.h = Math.max(20, def.hw * SLIME_K); s.w = Math.max(20, 40 * SLIME_K); }
  s.maxHp = s.hp = Math.round(owner.maxHp * clamp(S.hp || 0.4, 0.15, 3)); s.life = dur; s.atkT = rnd(0.2, 0.8);
  s.stats.speed = still ? 0 : clamp((S.spd || 3) / 3.2, 0.6, 1.5); s.stats.armor = owner.stats.armor * 0.5;
  s.body.fly = (!!S.fly || /hawk|raven|bird|drone|wraith|wyvern|whelp|cloud|skull|lantern|rune/.test(sk.m.sum || '')) && !still;
  // a planted thing (totem, turret, banner) goes down a little way ahead of him, never more than 4 tiles off
  const px = still ? owner.x + owner.face * clamp(70 + i * 60, 0, 4 * TILE) : s.x;
  s.body.place(G.map.geo, clamp(px, 50, G.map.geo.w - 50), owner.y - 30); if (s.body.fly) { s.body.plat = null; s.body.y = owner.y - 120; }
  s.aura = S.look && S.look.pal && S.grub ? hexA(S.look.pal.a) : sk.el !== 'phys' ? elemRgb(sk.el).map(v => v * 0.6) : null;
  s.slot = owner.summons.filter(q => !q.dead && !q.still).length;
  owner.summons.push(s); G.actors.push(s);
  puff(s.x, s.cy, elemRgb(sk.el), 10);
  return s;
}
const hexA = (h) => [parseInt(h.slice(1, 3), 16) / 255 * 0.7, parseInt(h.slice(3, 5), 16) / 255 * 0.7, parseInt(h.slice(5, 7), 16) / 255 * 0.7];

// ---- the summon brain, after Velscour's minions (monster.js pickFoe / followOwner). Distances are from the OWNER:
// a minion only ever picks a foe within PICK tiles of its owner, keeps it while it stays within KEEP of him, goes back
// to him when it finds itself more than FAR away, and blinks to his side beyond REJOIN. It fights what he is fighting or
// what is on him; a foe nobody has engaged is only fair game right beside him, and a sleeping boss never.
const PICK = 10, KEEP = 14, FAR = 16, REJOIN = 18, NEARBY = 3.5;
const engaged = (e, o) => e.aggro === o || (e.aggro && e.aggro.owner === o) || e === o.target || (e.threat && e.threat.has(o));
function pickFoe(s, o, ranged, yTol) {
  let best = null, bs = 1e9;
  for (const e of G.actors) {
    if (!s.enemyOf(e)) continue; const od = Math.abs(e.x - o.x), ody = Math.abs(e.cy - o.cy); if (od > PICK * TILE || ody > 340) continue;
    const eng = engaged(e, o); if (!eng && (e.boss || od > NEARBY * TILE || ody > 130)) continue;
    if (!ranged && !s.body.fly && Math.abs(e.y - o.y) > 140 && Math.abs(e.y - s.y) > 140) continue;      // a walker does not go after what is on another floor
    let sc = Math.abs(e.x - s.x) + 0.4 * od - (e.aggro === o ? 2.5 * TILE : 0) - (e.aggro === s ? 2 * TILE : 0) - (e === s.target ? 1.5 * TILE : 0) - (e === o.target ? 3 * TILE : 0);
    if (!ranged) for (const q of o.summons) if (q !== s && !q.dead && q.target === e && !q.still) sc += 1.2 * TILE;      // melee minions spread over the pack
    if (sc < bs) { bs = sc; best = e; }
  }
  return best;
}
/** Per-frame brain for a summon: leashed to its owner, fighting his fight. */
export function tickSummon(s, dt) {
  const o = s.owner, S = s.S; s.life -= dt;
  if (s.life <= 0 || !o || o.remove || o.dead && s.life > 2) { s.dead = true; s.deadT = 0; return; }
  const A = S.atk || { type: 'melee', cd: 1 }, aura = S.ai === 'aura' || A.type === 'buff' || A.type === 'heal' || A.type === 'curse' && s.still;
  const ranged = S.ai === 'ranged' || S.ai === 'turret' || S.ai === 'follow' || A.type !== 'melee' || s.still, exploder = S.ai === 'exploder';
  const range = ranged ? (A.range || 7) * TILE : 70 + s.w * 0.5, yTol = s.body.fly || ranged ? 330 : 150;
  let tg = s.target; s.pickT = (s.pickT || 0) - dt; if (s.frenzy > 0) s.frenzy -= dt;
  if (s.still) {
    // planted: it shoots what comes within its own range, first whatever struck it last
    if (!tg || tg.dead || Math.abs(tg.x - s.x) > range || s.pickT <= 0) { s.pickT = 0.3; let best = null, bd = range + 1; for (const e of G.actors) { if (!s.enemyOf(e) || Math.abs(e.cy - s.cy) > yTol) continue; const d = Math.abs(e.x - s.x) - (e.aggro === s ? 2 * TILE : 0); if (Math.abs(e.x - s.x) <= range + (e.aggro === s ? 2 * TILE : 0) && d < bd) { bd = d; best = e; } } tg = s.target = best; }
  } else {
    const od = Math.abs(s.x - o.x);
    if (od > FAR * TILE) tg = s.target = null;                                                    // too far from him: back first
    else if (!tg || tg.dead || s.pickT <= 0 || Math.abs(tg.x - o.x) > KEEP * TILE || Math.abs(tg.cy - o.cy) > 420) { s.pickT = rnd(0.35, 0.55); tg = s.target = pickFoe(s, o, ranged, yTol); }
  }
  let move = 0; const want = {};
  if (!s.still) {
    const follow = S.ai === 'follow';
    if (tg && !follow) { const dx = tg.x - s.x; if (Math.abs(dx) > range * 0.85) move = Math.sign(dx); else if (ranged && Math.abs(dx) < 2.5 * TILE * 0.6 && !exploder) move = -Math.sign(dx) * 0.6; else s.body.face = dx > 0 ? 1 : -1; if (s.body.fly) { want.up = tg.cy < s.cy - 20; want.down = tg.cy > s.cy + 20; } }
    else {
      // heel: a place in the file behind him, the further back the later it was called
      const slot = s.slot || 0, gx = follow ? o.x - o.face * 74 : o.x - o.face * (62 + 36 * slot), dx = gx - s.x, od = Math.abs(o.x - s.x);
      if (Math.abs(dx) > (Math.abs(o.body.vx) > 30 ? 24 : 54)) move = Math.sign(dx); else if (tg) s.body.face = tg.x > s.x ? 1 : -1; else s.body.face = o.face;
      s.body.speed = Math.max(s.body.speed, (od > 4 * TILE ? 1.35 : od > 2.5 * TILE ? 1.1 : 0.9) * (o.body.speed || 1));      // it keeps up with him
      if (s.body.fly) { const hy = o.cy - (follow ? 150 : 70); want.up = hy < s.cy - 20; want.down = hy > s.cy + 20; }
    }
    // lost: too far, or stranded on another floor for a while: it blinks to his side
    const stranded = !s.body.fly && Math.abs(o.y - s.y) > 200 && o.body.plat && !(tg && Math.abs(tg.y - s.y) < 60);
    s.lostT = stranded ? (s.lostT || 0) + dt : 0;
    if (Math.abs(o.x - s.x) > REJOIN * TILE || s.lostT > 1.2) { s.body.place(G.map.geo, clamp(o.x - o.face * rnd(30, 90), 40, G.map.geo.w - 40), o.y - 20); if (s.body.fly) { s.body.plat = null; s.body.y = o.y - 110; } s.spawnT = 0.2; s.target = null; s.lostT = 0; puff(s.x, s.cy, [0.7, 0.8, 1], 6); return; }
  } else if (tg) s.body.face = tg.x > s.x ? 1 : -1;
  if (s.status.stun > 0 || s.status.freeze > 0) move = 0;
  s.body.step(G.map.geo, dt, move, want);
  s.atkT -= dt;
  const cdK = s.frenzy > 0 ? 0.6 : 1, el = A.el || S.el || s.sk.el, T = { name: S.name, fx: A.fx || s.sk.fx, el, kind: 'summon', tier: 0, power: 0, summon: true };
  const dmgf = () => skillHit(o, s.sk, clamp(S.dmg || 1, 0.3, 2.5) * 0.9), ho = { burn: !!A.burn, bleed: !!A.bleed, slow: A.slow ? 2 : 0, kb: 0.3, poison: s.grubKind === 'green' || s.grubKind === 'yellow' };
  if (aura) {      // banners, healing totems, cauldrons: they work every cooldown, target or no
    if (s.atkT > 0) return; s.atkT = (A.cd || 1) * cdK; const r = (A.r || 5) * TILE;
    if (A.type === 'heal') { for (const f of friends(s, r)) if (f.kind === 'hero') heal(f, f.maxHp * 0.03, true); if (G.frame % 2 === 0) puff(s.x, s.cy, [0.4, 1, 0.5], 4); }
    else if (A.type === 'buff') { for (const f of friends(s, r)) { if (f.kind !== 'hero') continue; const id = 'aura_' + s.skId, b = f.buffs.find(q => q.id === id); if (b) b.t = 1.6; else { f.buffs.push({ id, name: S.name, stat: { [A.stat || 'dmg']: (A.amt || 20) * 0.6 }, t: 1.6, dur: 1.6, el }); f.recompute(); } } }
    else if (A.type === 'curse') { for (const e of inEllipse(s, s.x, s.cy, r, 200, 12)) { if (A.curse === 'slow' || !A.curse) e.status.slow = Math.max(e.status.slow, 1.5); if (A.curse === 'amp') e.status.amp = Math.max(e.status.amp, 1.5); if (A.curse === 'fear' && !e.boss) e.status.fear = 1; } }
    else if (inEllipse(s, s.x, s.cy, r * 0.6, 160, 1).length) blast({ owner: s, x: s.x, y: s.cy, r: r * 0.6, dmg: dmgf, hopts: ho, quiet: true, ...T });
    return;
  }
  if (!tg) return;
  const adx = Math.abs(tg.x - s.x), ady = Math.abs(tg.cy - s.cy);
  if (exploder) { if (adx < 50 && ady < 90) { blast({ owner: o, x: s.x, y: s.cy, r: (A.aoe || 1.8) * TILE, dmg: dmgf, hopts: { ...ho, burn: true }, big: true, ...T }); s.dead = true; s.deadT = 0; s.hp = 0; } return; }
  if (s.atkT <= 0 && adx <= range && ady < (ranged ? 300 : 130)) {
    s.atkT = (A.cd || 1) * rnd(0.9, 1.15) * cdK; s.lunge = 1;
    if (A.type === 'heal' || A.type === 'buff') { for (const f of friends(s, 500)) if (f.kind === 'hero') heal(f, f.maxHp * 0.04, true); puff(s.x, s.cy, [0.4, 1, 0.5], 8); }
    else if (ranged && A.type !== 'nova') { const ang = Math.atan2(tg.cy - s.cy, tg.x - s.x), sp = 680, mz = turretMuzzle(s, ang), ox = mz ? mz[0] : s.x, oy = mz ? mz[1] : s.cy;      // (a 3D turret shoots from its barrel: gfx/machines3d.js)
      if (A.type === 'chain' || A.type === 'beam' || A.type === 'strike') { const d = dmgf(); hit(o, tg, d.amount, { ...ho, el, crit: d.crit }); if (A.type === 'strike') blast({ owner: o, x: tg.x, y: tg.cy, r: 60, dmg: () => ({ amount: 0 }), pillar: true, quiet: true, ...T }); else chainFx([[ox, oy], [tg.x, tg.cy]], el); }
      else if (/^n_/.test(A.fx || '')) noteProj({ owner: s, x: s.x, y: s.cy - 10, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, dmg: dmgf, hopts: ho, range: range + TILE, home: A.home ? 5 : 0, target: tg, glyph: A.fx.slice(2), ...T, el })
      else { const a2 = mz ? Math.atan2(tg.cy - oy, tg.x - ox) : ang; spawnProj({ owner: s, x: ox, y: oy, vx: Math.cos(a2) * sp, vy: Math.sin(a2) * sp, dmg: dmgf, hopts: ho, range: range + TILE, pierce: !!A.pierce, home: !!A.home, ...T, fx: A.fx || 'orb' }); } }
    else if (A.type === 'nova') blast({ owner: s, x: s.x, y: s.cy, r: 2 * TILE, dmg: dmgf, hopts: ho, ...T });
    else { const d = dmgf(); const dealt = hit(s, tg, d.amount, { ...ho, el: s.grubKind ? el : 'phys', crit: d.crit }); if (s.grubKind === 'brown' && dealt) heal(o, dealt * 0.2, true); if (s.grubKind === 'pink') for (const q of o.summons) if (!q.dead && q.grubKind) heal(q, q.maxHp * 0.03, true); }
  }
}
export const skillById = (id) => SKILLS[id];
