// Combat rules: damage in and out, statuses, knockback, floating numbers, death, drops,
// experience. Skills (skillrun.js) and monster attacks (brain.js) all end up in hit().
import { G, emit, rnd, ri, chance, clamp, pick } from '../state.js';
import { skillBaseDamage, weaponCoef, armorDiv, xpToNext, mobGold, ELEM, MAX_LEVEL } from '../data/game.js';
import { makeGear, canEquip, itemScore, rivalOf } from './items.js';
import { GEMS, GEM_IDS, SCROLLS, SCROLL_IDS, gemName } from '../data/bling.js';
import { grantSkills, autoSpend } from './actor.js';
import { hexRgb, rarityRgb } from '../gfx/draw.js';
import { audio } from '../core/audio.js';
import { pillarFx, impactFx, blockFx, loud } from './effects.js';
import { SHAPES } from '../gfx/fx.js';
import { flashLight, pulse } from '../gfx/light.js';
import { sigHit, sigKill, sigHurt, sigDmgMul } from './sigs.js';
import { bump, top } from './deeds.js';
import { tip } from './tips.js';
/** Playing by your own hand (auto-play off) pays: more experience, more gold, a richer streak. */
export const HAND = { xp: 1.25, gold: 1.25, streak: 2 };
export const byHand = () => !G.auto;
/** Poise: once a blow has staggered a creature it keeps its feet for this long, so a hail of hits cannot hold it helpless for ever
 *  and what you fight gets its own blows in. */
const POISE = 1.1;
const HEAL_COL = [0.35, 1, 0.5];

export const elemRgb = (el) => { const e = ELEM[el] || ELEM.phys; return e._g || (e._g = hexRgb(e.glow)); };
export const elemCore = (el) => { const e = ELEM[el] || ELEM.phys; return e._c || (e._c = hexRgb(e.core)); };
const near = (a) => Math.abs(a.x - G.cam.cx) < G.cam.viewW * 0.7;
// what a creature is made of, for the sound it makes falling: read off its temperament and name
const BODY = [[/skeleton|bone|skull|lich|ossu/, 'bone'], [/wraith|ghost|shade|spirit|djinn|spectre|phantom|banshee|eye/, 'spirit'], [/golem|gargoyle|statue|elemental|colossus|titan/, 'stone'],
  [/knight|man_at_arms|halberdier|lancer|maulman|bulwark|arbalester|duelist|flailman|raider|bandit|archer|velscour/, 'metal'],
  [/spider|scorpion|beetle|locust|moth|crab|worm/, 'chitin'], [/slime|shroom|ooze|jelly/, 'slime'], [/hound|jackal|hyena|bat|vulture|roc|hawk|viper|wolf|imp|demon|dragon|wyrm|hydra/, 'beast']];
const bodies = {};
function bodyOf(def) {
  if (!def) return 'flesh';
  if (bodies[def.id]) return bodies[def.id];
  const arch = String(def.arch || '').toLowerCase(), key = `${def.id || ''} ${def.name || ''}`.toLowerCase();
  const hit = BODY.find(([re]) => re.test(arch)) || BODY.find(([re]) => re.test(key));      // its temperament first, then its name
  return (bodies[def.id] = hit ? hit[1] : 'flesh');
}
export function sfxAt(name, a, vol = 1) { if (!a || near(a)) audio.sfx(name, { vol: vol * (a && !a.isPlayer && a.kind === 'hero' ? 0.45 : 1), pan: a ? clamp((a.x - G.cam.cx) / (G.cam.viewW * 0.6), -1, 1) : 0 }); }

/** Damage of one hit of a hero's skill. Returns { amount, crit }. */
export function skillHit(hero, sk, mul = 1) {
  const rank = hero.rank ? Math.max(1, hero.rank(sk.id)) : 1;
  const base = skillBaseDamage(sk, rank) * rnd(0.85, 1.15) + (hero.weaponDmg || 0) * rnd(0.8, 1.2) * weaponCoef(sk);
  let amt = base * hero.stats.dmgMul * mul * (sk.m.pow || 1) * (hero.status.weaken > 0 ? 0.7 : 1) * sigDmgMul(hero);
  const crit = chance(hero.stats.crit / 100); if (crit) amt *= 1 + hero.stats.critDmg / 100;
  return { amount: Math.max(1, amt), crit };
}

// ------------------------------------------------------------------ floating text
// Numbers only for fights that are yours: what you, your party and your summons deal, and what is dealt to you.
// A flurry of small hits on one target ticks up one number instead of stacking a column; at most three numbers
// ride over a target at once, in three lanes; DoT ticks gather into one quiet number; crits pop.
const LIFE = { n: 0.78, c: 1.05, p: 0.9, h: 0.95, x: 1.05, s: 0.7 };
const MERGE = 0.3, LANES = [0, -46, 46];        // (far enough apart that two numbers never read as one)
const ease = (u) => 1 - (1 - u) * (1 - u);
export function floater(x, y, str, style = 'n', scale = 1) {
  if (!(G.settings.dmgNumbers || style === 'x' || style === 'h')) return null;
  const f = { x: x + rnd(-6, 6), y0: y, y, str, style, scale, t: 0, life: LIFE[style] || 0.9 }; G.floaters.push(f); return f;
}
const sideOf = (a) => { const r = a && (a.owner || a); return !!r && (r.isPlayer || !!r.inParty); };
const ofTarget = (tgt) => { let n = 0, old = null; for (const f of G.floaters) if (f.tgt === tgt) { n++; if (!old || f.t > old.t) old = f; } return [n, old]; };
/** A number over a target: merged with the last one if it is still fresh, capped, staggered. */
function numberOn(tgt, amt, style, scale, kind) {
  if (!G.settings.dmgNumbers || !near(tgt)) return;
  const now = G.time, key = kind === 'dot' ? '_fDot' : '_fNum', last = tgt[key];
  if (last && last.tgt === tgt && now - last.born < (kind === 'dot' ? 0.9 : MERGE) && last.style === style && last.t < last.life * 0.6 && G.floaters.includes(last)) {
    last.val += amt; last.str = String(last.val); last.born = now; last.t = Math.min(last.t, 0.05); last.hits++; last.scale = Math.min(scale * 1.25, last.scale + 0.03); return;
  }
  const [n, oldest] = ofTarget(tgt); if (n >= 3 && oldest) G.floaters.splice(G.floaters.indexOf(oldest), 1);
  const lane = tgt._fLane = ((tgt._fLane ?? -1) + 1) % 3;
  // (over a monster the numbers start clear of its plate: the bar and the name under them stay readable, gfx/draw.js)
  const head = Math.min(tgt._top ?? tgt.y - tgt.h, tgt.y - tgt.h);
  const top = tgt.kind === 'mob' ? Math.min(head - 46, G.time - (tgt._plateAt ?? -9) < 0.5 ? tgt._plateTop : 1e9) - 14 : head - (tgt.barT > 0 ? 34 : 14);
  const dx = LANES[lane] + rnd(-4, 4), f = { tgt, dx, x: tgt.x + dx, y0: top - lane * 14, y: 0, val: amt, str: String(amt), style, scale, t: 0, life: LIFE[style] || 0.8, born: now, hits: 1, crit: style === 'c' };
  f.y = f.y0; G.floaters.push(f); tgt[key] = f;
}
/** A word over a target (BLOCK, MISS, IMMUNE): refreshed rather than repeated. */
function wordOn(tgt, str, style, scale) {
  if (!G.settings.dmgNumbers || !near(tgt)) return;
  const last = tgt._fWord; if (last && last.str === str && G.floaters.includes(last) && last.t < 0.5) { last.t = Math.min(last.t, 0.08); return; }
  const f = floater(tgt.x, tgt.cy - tgt.h * 0.5 - 30, str, style, scale); if (f) { f.tgt = tgt; tgt._fWord = f; }
}
/** +XP / +gold over the hero gather into one running total. */
export function gainFloater(a, amount, suffix, dy) {
  const k = '_f' + suffix, last = a[k];
  if (last && G.floaters.includes(last) && last.t < 0.7) { last.val += amount; last.str = '+' + last.val + suffix; last.t = Math.min(last.t, 0.1); return; }
  const f = floater(a.x, a.cy - dy, '+' + amount + suffix, 'x', 0.7); if (f) { f.val = amount; a[k] = f; }
}
export function tickFloaters(dt) {
  const F = G.floaters;
  for (let i = F.length - 1; i >= 0; i--) {
    const f = F[i]; f.t += dt; const life = f.life || (f.slow ? 2 : f.word ? 1.2 : 0.95);
    if (f.t > life) { F.splice(i, 1); continue; }
    if (f.y0 !== undefined) { if (f.tgt && !f.tgt.dead) f.x += (f.tgt.x + (f.dx || 0) - f.x) * Math.min(1, dt * 2); f.y = f.y0 - (f.slow ? 60 : f.style === 'x' ? 46 : 54) * ease(Math.min(1, f.t / life)); }
    else f.y -= (f.slow ? 26 : 44) * dt;
  }
  if (F.length > 60) F.splice(0, F.length - 60);
}
const STAR = [1, 0.5, 0.9, 1];
export function drawFloaters(rd) {
  const T = G.text;
  for (const f of G.floaters) {
    const life = f.life || (f.slow ? 2 : f.word ? 1.2 : 0.95), al = Math.min(1, (life - f.t) / (life * 0.35));
    if (f.word) { T.draw(rd, T.word(f.word, f.color || '#fff', 15), f.x, f.y, Math.min(1, (life - f.t) * 2.2), f.scale || 1); continue; }
    if (!f.str) continue;
    let pop = f.t < 0.09 ? 0.7 + f.t / 0.09 * 0.55 : 1.25 - Math.min(0.25, (f.t - 0.09) * 1.6);
    if (f.crit) { pop = f.t < 0.07 ? 0.6 + f.t / 0.07 * 1.0 : 1.6 - Math.min(0.35, (f.t - 0.07) * 2.2); if (f.t < 0.3) { const k = 1 - f.t / 0.3, sz = 70 * (f.scale || 1) * (0.6 + k * 0.5); STAR[3] = k * 0.8; rd.quad(SHAPES.star, f.x - sz / 2, f.y - sz / 2, sz, sz, STAR, null, 1); } }
    T.glyphs(rd, f.str, f.style, f.x, f.y, (f.scale || 1) * pop, al);
  }
}

/** Apply damage. opts: { el, crit, kb (0..), dir, sk, stun, freeze, slow, burn, poison, bleed, leech, silent } */
/** The flawless streak: every blow you (or your summons) land within 2.6 s of the last keeps it going (kills count
 * triple) and any hit you take breaks it. A streak of 40+ that runs out on its own pays gold (G.combo, hud.js). */
export function combo(n) {
  const C = G.combo || (G.combo = { n: 0, t: 0, best: 0 });
  C.n += n; C.t = 2.6; C.best = Math.max(C.best, C.n); C.bump = G.time; if (C.n >= 100) top('streak', C.n);
}
export function tickCombo(dt) {
  const C = G.combo; if (!C || C.t <= 0) return;
  C.t -= dt; if (C.t > 0) return;
  if (C.n >= 40 && G.char) { const hand = byHand(), g = Math.round(C.n * (1 + G.char.lvl * 0.4) * (hand ? HAND.streak : 1)); G.char.gold += g; emit('comboEnd', { n: C.n, gold: g, hand }); emit('bag'); }
  C.n = 0;
}
export function hit(src, tgt, amount, opts = {}) {
  if (!tgt || tgt.dead || tgt.kind === 'npc' || !(amount > 0.001)) return 0;      // (a blast of no damage is only a picture)
  if (tgt.inv > 0 && !opts.dot) { if (tgt.isPlayer && tgt.dodgeT > 0 && !tgt.dodgeHit && src && src !== tgt && tgt.enemyOf(src.owner || src)) perfectDodge(tgt, src); return 0; }
  // a boss behind a warder's ward (game/raid.js) shrugs it off
  if (tgt.immune) { if (!opts.dot && (src === G.player || src?.owner === G.player) && G.time - (tgt._immT || 0) > 1.8 && near(tgt)) { tgt._immT = G.time; G.floaters.push({ x: tgt.x, y: tgt.cy - tgt.h * 0.5, word: 'Immune', color: '#ffd86a', t: 0, scale: 1 }); } return 0; }
  if (tgt.act && tgt.act.k === 'down' && (opts.dot || opts.ff || tgt.act.t < 0.6)) return 0;      // a heap of bones shrugs off splash and ticks: a deliberate blow breaks it (game/mobplay.js)
  const el = opts.el || 'phys';
  let amt = amount;
  if (opts.raw) { /* raid mechanics: a share of the hero's life, past block and armour */ }
  else if (tgt.kind === 'hero' || tgt.kind === 'summon') {
    if (!opts.dot && tgt.stats.block && chance(tgt.stats.block / 100)) { if (sideOf(tgt) || sideOf(src)) wordOn(tgt, 'BLOCK', 's', 0.8); sfxAt('block', tgt); tgt.flash = 0.3; if (near(tgt) && loud(tgt) === 1) blockFx(tgt, src); return 0; }
    if (el === 'phys') amt *= 1 - tgt.stats.armor / (tgt.stats.armor + armorDiv(tgt.lvl));
    else amt *= 1 - clamp(tgt.stats.res, 0, 75) / 100;
  } else {
    amt *= 1 - tgt.stats.armor / (tgt.stats.armor + armorDiv(tgt.lvl) * 2.5);
    if (el === 'holy' && tgt.def && (tgt.def.undead || tgt.def.demon)) amt *= 1.5;
    if (src && src.lvl < tgt.lvl - 5) amt *= Math.max(0.35, 1 - (tgt.lvl - 5 - src.lvl) * 0.08);   // punching far above your level
  }
  if (opts.floor && tgt.kind === 'hero') amt = Math.max(amt, tgt.maxHp * opts.floor);      // (a field knight's signature move: brain.js)
  if (tgt.status.amp > 0) amt *= 1.3;
  if (tgt.takeMul) amt *= tgt.takeMul;                                                    // exposed (raid.js burn windows)
  if (tgt.recoverT > 0) amt *= 1.25;
  if (tgt.kind === 'mob' && src && !G.map.instance && G.mobHooks) { const r = src.owner || src; if (r.fake && !r.inParty && !r.companion && r.team !== 2) amt *= 0.5; }      // (a stranger's kill takes a few blows: their fights play out, and they leave you some)                                                      // a creature slumped after its blow (game/mobplay.js): the opening
  if (src && tgt.kind === 'hero' && (src.kind === 'hero' || (src.owner && src.owner.kind === 'hero'))) amt *= 0.4;      // duels last longer than a blink
  amt = Math.max(1, Math.round(amt));
  if (G.tallyHurt && tgt.isPlayer && src && (src.kind === 'mob' || src.owner?.kind === 'mob')) { const k = opts.dot ? 'dot' : (src.boss || src.owner?.boss) ? 'boss' : opts.mv || src.mvNow || src.owner?.mvNow || 'other'; G.tallyHurt[k] = (G.tallyHurt[k] || 0) + amt / tgt.maxHp; }      // (tools/check_mobs.mjs: what the life went to)
  tgt.hp -= amt; tgt.barT = 3; tgt.flash = opts.dot ? 0.2 : opts.crit ? 0.6 : 0.42;
  if (tgt.boss) { if (G.time - (tgt._flT || 0) < 0.25) tgt.flash = Math.min(tgt.flash, 0.05); else { tgt._flT = G.time; tgt.flash = 0.12; } }      // twenty attackers must not bleach the boss
  if (tgt.isPlayer && !opts.dot && amt > 0 && G.combo && G.combo.n > 0) { if (G.combo.n >= 10) emit('comboBreak', { n: G.combo.n }); G.combo.n = 0; G.combo.t = 0; }      // the streak is hits landed without being hit tgt.flashCol = el === 'phys' || opts.dot ? null : elemCore(el); tgt.hurtT = Math.max(tgt.hurtT, opts.dot ? 0.2 : 0.7);
  const mine = src && (src.isPlayer || src.owner === G.player), ours = mine || sideOf(src), hurtOurs = sideOf(tgt);
  if (mine || tgt.isPlayer || !G.bossFight && (ours || hurtOurs) || G.settings.allNumbers) {      // (in a boss fight: only what you dealt and what you took)
    const style = tgt.isPlayer ? 'p' : opts.crit && !opts.dot ? 'c' : mine && !opts.dot ? 'n' : hurtOurs ? 'p' : 's';
    numberOn(tgt, amt, style, (opts.crit && !opts.dot ? 1.3 : 1) * (mine || tgt.isPlayer ? 1 : opts.dot ? 0.55 : 0.62), opts.dot ? 'dot' : 'hit');
  }
  if (!opts.dot && !opts.silent) {
    sfxAt(opts.crit ? 'crit' : 'hit', tgt, mine || tgt.isPlayer ? 1 : 0.5);
    if (near(tgt)) impactFx(el, tgt, src, opts.crit, ours || hurtOurs || tgt.boss ? 1 : 0.4);
  }
  if (tgt.isPlayer) { const big = amt > tgt.maxHp * 0.2; G.rd.post.flash = Math.min(0.35, 0.12 + amt / tgt.maxHp); G.rd.post.flashCol = [0.5, 0, 0]; G.cam.shake = Math.max(G.cam.shake, big ? 9 : 5); if (big && !opts.dot) G.hitStop = Math.max(G.hitStop || 0, 0.05); sfxAt('hurt', tgt); }
  // statuses
  if (!tgt.boss || opts.dot) {
    if (opts.stun) tgt.status.stun = Math.max(tgt.status.stun, tgt.boss ? 0 : opts.stun);
    if (opts.freeze) tgt.status.freeze = Math.max(tgt.status.freeze, opts.freeze);
  }
  if (opts.slow) tgt.status.slow = Math.max(tgt.status.slow, opts.slow);
  for (const k of ['burn', 'poison', 'bleed']) if (opts[k] && tgt.dots.length < 6) tgt.dots.push({ t: 3, tick: 0.5, dmg: amt * 0.12, el: k === 'burn' ? 'fire' : k === 'poison' ? 'poison' : 'blood', src });
  if (src && src.stats.leech && !opts.dot) heal(src, amt * src.stats.leech / 100, true);
  if (opts.leech && src) heal(src, amt * 0.06, true);
  if (src && tgt.stats.thorns && !opts.dot && src.kind === 'mob') hit(tgt, src, amt * tgt.stats.thorns / 100, { dot: true, el: 'phys' });
  // knockback: monsters are shoved along the ground (hit-stun), heroes take the classic backward hop
  const kb = opts.kb ?? (opts.dot ? 0 : 0.5);
  if (kb > 0 && !tgt.body.rope) {
    const dir = opts.dir || (src ? Math.sign(tgt.x - src.x) || 1 : 1);
    if (tgt.kind === 'mob') { if (!tgt.boss && !(tgt.poiseT > G.time) && !(tgt.act && tgt.act.fixed)) { tgt.body.vx = dir * 260 * kb * (tgt.elite ? 0.4 : 1) * (tgt.heavy ? 0.5 : 1); tgt.stagger = tgt.elite ? 0.2 : 0.3; tgt.poiseT = G.time + tgt.stagger + POISE * (tgt.elite ? 1.5 : 1); } tgt.squash = Math.min(tgt.squash || 0, tgt.boss ? -0.05 : -0.13); }
    else if (tgt.isPlayer || tgt.kind === 'hero') { if (!opts.noHop && src && src.kind === 'mob') { tgt.body.knock(dir, 0.75); tgt.inv = tgt.isPlayer ? 1.3 : 0.5; tgt.hurtInv = true; } }
  }
  if (tgt.kind === 'mob' && src) {
    const root = src.owner || src;
    tgt.threat.set(root, (tgt.threat.get(root) || 0) + amt * (root.taunt || 1));
    if (!tgt.aggro || tgt.aggro.dead || (tgt.threat.get(root) > (tgt.threat.get(tgt.aggro) || 0) * 1.3)) tgt.aggro = root;
    tgt.aggroT = 12; tgt.tagged = tgt.tagged || root;
    if (root.cls === 'barbarian') root.mp = Math.min(100, root.mp + 6);
  }
  if (src && !opts.dot && !opts.sig) sigHit(src, tgt, amt, opts);                         // the classes' signatures build on blows landed
  if (tgt.kind === 'hero' && !opts.dot) sigHurt(tgt, amt);
  // weight: every blow you land freezes the world for a breath (rate-limited so a storm of AoE ticks never stutters)
  if (mine && tgt.kind === 'mob' && !opts.dot) {
    const big = opts.crit || tgt.hp <= 0, stop = big ? (tgt.boss ? 0.07 : 0.045) : 0.018 + Math.min(0.022, amt / tgt.maxHp * 0.08);
    if (big || G.time - (G._stopT || 0) > 0.14) { G._stopT = G.time; G.hitStop = Math.max(G.hitStop || 0, stop); }
    if (big) G.cam.shake = Math.max(G.cam.shake, opts.crit ? 4 : 3);       // the screen only jolts for crits and kills; a plain hit is the flash and the shove
  }
  if (mine && tgt.kind === 'mob' && amt > 0 && !opts.dot) combo(tgt.hp <= 0 ? 3 : 1);              // the hit counter (HUD)
  if (tgt.raid) tgt.raid.onHit(src, amt, opts);                                          // break bars of great casts
  if (tgt.kind === 'mob' && G.mobHooks) G.mobHooks.hurt(tgt, src, amt, opts);             // creature life (game/mobplay.js): a mend broken, a fuse lit, a cower
  if (tgt.hp <= 0) die(tgt, src, opts);
  return amt;
}
/** A blow that passed through a dodge (game.js dodge): the roll comes back at once and the answer hits harder. */
function perfectDodge(P, src) {
  P.dodgeHit = true; P.dodgeCd = 0; bump('perfect'); combo(5);
  P.buffs = P.buffs.filter(b => b.id !== '_riposte'); P.buffs.push({ id: '_riposte', name: 'Riposte: +40% damage', stat: { dmg: 40 }, t: 4, dur: 4 }); P.recompute();
  G.floaters.push({ x: P.x, y: P.cy - P.h * 0.5 - 34, word: 'PERFECT DODGE', color: '#ffe27a', t: 0, scale: 1.15 });
  G.hitStop = Math.max(G.hitStop || 0, 0.07); sfxAt('block', P, 0.9); audio.sfx('crit', { vol: 0.5, rate: 1.5 });
  G.parts.add({ shape: 'wave', x: P.x, y: P.cy, life: 0.32, size: 30, size2: 230, asp: 0.8, col: [1, 0.9, 0.5], a: 0.8 });
  flashLight(P.x, P.cy, 240, [1, 0.9, 0.55], 0.7, 0.35, P);
  tip('riposte');
}
export function heal(a, amount, quiet) {
  if (a.dead || amount <= 0) return;
  const v = Math.min(a.maxHp - a.hp, Math.round(amount)); if (v <= 0) return;
  a.hp += v; if (!quiet && near(a)) { if (a.isPlayer || sideOf(a) && !G.bossFight) floater(a.x, a.cy - 40, '+' + v, 'h', 0.9); G.parts.burst(a.x, a.cy, 6, { shape: 'glow', speed: 60, life: 0.7, size: 16, col: [0.4, 1, 0.5], g: -120 }); G.parts.burst(a.x, a.cy + 20, 5, { shape: 'mote', speed: 40, life: 0.9, size: 12, col: [0.7, 1, 0.75], g: -160, spread: 40 }); flashLight(a.x, a.cy, 150, HEAL_COL, 0.5, 0.45, a); }
}
export function tickDots(a, dt) {
  for (let i = a.dots.length - 1; i >= 0; i--) {
    const d = a.dots[i]; if (!d) continue; d.t -= dt; d.tick -= dt;      // (a blow can clear the list mid-loop: a skeleton falling to its bones)
    if (d.tick <= 0) { d.tick += 0.5; hit(d.src, a, d.dmg, { dot: true, el: d.el, kb: 0 }); if (a.dead) return; }
    if (d.t <= 0) a.dots.splice(i, 1);
  }
}

export function die(a, src, opts = {}) {
  if (a.dead) return;
  if (a.kind === 'mob' && G.mobHooks && G.mobHooks.cheat(a, src, opts)) return;           // a skeleton falls to a heap of bones instead (game/mobplay.js)
  a.dead = true; a.deadT = 0; a.hp = 0; a.buffs.length = 0; a.dots.length = 0; a.say = null;
  const root = src ? src.owner || src : null;
  if (a.kind === 'mob') {
    if (root) sigKill(root, a);
    if (a.def && G.char && !a.child) { const root = src && (src.owner || src); if (root && (root.isPlayer || root.inParty)) { const sn = G.char.seen || (G.char.seen = {}); sn[a.def.id] = (sn[a.def.id] || 0) + 1; } }      // the bestiary fills as you slay
    sfxAt(a.boss ? 'boss_roar' : 'mob_die_' + bodyOf(a.def), a, 0.9);
    a.body.vx = (opts.dir || (src ? Math.sign(a.x - src.x) : 1)) * 120; if (!a.body.fly) { a.body.vy = -260; a.body.plat = null; }
    const c = a.def && a.def.undead ? [0.85, 0.8, 0.68] : [0.55, 0.03, 0.05];
    if (near(a)) {
      G.parts.burst(a.x, a.cy, a.boss ? 60 : 14, { shape: 'dot', speed: a.boss ? 420 : 250, life: 0.8, size: 7, col: c, g: 1000, add: 0, floor: a.y });
      G.parts.burst(a.x, a.cy, 6, { shape: 'smoke', speed: 50, life: 0.8, size: 46, size2: 90, col: [0.15, 0.1, 0.12], add: 0, a: 0.6 });
      // the soul goes out of it: a pale flare and motes climbing away
      const el = opts.el || 'phys', sc = el === 'phys' ? [0.9, 0.86, 0.75] : elemRgb(el);
      G.parts.burst(a.x, a.cy, a.boss ? 30 : 8, { shape: 'mote', speed: 70, life: 1.1, size: 11, col: sc, g: -140, drag: 1.2, spread: a.w * 0.6 });
      G.parts.add({ shape: 'wave', x: a.x, y: a.cy, life: 0.35, size: a.h * 0.6, size2: a.h * 2, asp: 0.7, col: sc, a: 0.7 });
      flashLight(a.x, a.cy, a.boss ? 600 : 220, sc, a.boss ? 1 : 0.55, a.boss ? 1.2 : 0.35);
    }
    if (a.boss) { G.cam.shake = 22; G.rd.post.flash = 0.5; G.rd.post.flashCol = [1, 0.9, 0.7]; pulse(a.x, a.cy, [1, 0.85, 0.55], 1.1); for (let i = 0; i < 3; i++) G.parts.add({ shape: 'wave', x: a.x, y: a.cy, life: 0.6 + i * 0.25, size: 40, size2: 900 + i * 300, asp: 0.55, col: [1, 0.85, 0.6], a: 0.8 - i * 0.2 }); }
    const side = root && (root === G.player || root.inParty || G.map.instance);     // the player's side made the kill
    const tagMine = a.tagged === G.player || (a.tagged && a.tagged.inParty) || G.map.instance;
    if (side || tagMine) {
      const share = 1;      // party kills pay in full: grinding together is the point
      const hand = byHand();
      gainXp(G.player, a.xp * share * lvlPenalty(G.player.lvl, a.lvl) * (hand ? HAND.xp : 1));
      if (hand && !a.child) bump('hand'); if (a.boss) { bump('boss'); audio.sting('triumph'); } else if (a.elite) bump('elite');
      if (!a.child) { dropLoot(a); G.game.onKill(a); }                                    // (a slime's leftovers carry nothing and count for nothing)
    } else if (root && root.fake && !a.child) { const f = root.fake; f.kills = (f.kills || 0) + 1; if (f.q && a.def && a.def.id === f.q.mob) f.q.have++; if (root.brain && root.brain.onKill) root.brain.onKill(a); }
    if (a.spawn) { a.spawn.alive = false; a.spawn.t = a.spawn.respawn || (a.def && G.game.questWants(a.def.id) ? rnd(1.5, 3) : rnd(3, 6)); }      // (what a quest sends you after comes back sooner)
    if (G.mobHooks) G.mobHooks.died(a, src, opts);                                       // remains for the scavengers, an elite's fall, a beetle's pop, a slime's split
  } else if (a.kind === 'hero') {
    sfxAt('die', a); G.parts.burst(a.x, a.cy, 16, { shape: 'smoke', speed: 70, life: 1, size: 40, size2: 80, col: [0.2, 0.2, 0.25], add: 0, a: 0.5 });
    for (const s of a.summons) if (!s.dead) die(s, null);
    if (a.isPlayer) { emit('playerDied', { by: root ? root.name : 'the dark' }); audio.sting('fell');
      // the gravestone that falls out of the sky onto the spot
      const gx = a.x, gy = a.y; let ty = gy - 700, vy = 0, landed = false, t = 0;
      G.effects.push({ upd(dt) { t += dt; if (!landed) { vy += 2600 * dt; ty += vy * dt; if (ty >= gy) { ty = gy; landed = true; G.cam.shake = 9; sfxAt('land', a); G.parts.burst(gx, gy, 12, { shape: 'smoke', speed: 110, life: 0.6, size: 30, size2: 70, col: [0.4, 0.38, 0.36], add: 0, a: 0.6 }); } } return a.dead && G.actors.includes(a); },
        draw(rd) { rd.quad(SHAPES.tomb, gx + 30, ty - 62, 48, 62); } }); G.rd.post.flash = 0.7; G.rd.post.flashCol = [0.4, 0, 0]; }
    else G.game.onHeroDied(a, root);
  } else if (a.kind === 'summon') { G.parts.burst(a.x, a.cy, 10, { shape: 'smoke', speed: 60, life: 0.7, size: 30, size2: 60, col: [0.3, 0.3, 0.4], add: 0, a: 0.5 }); }
}
// what you have outgrown teaches you little: full experience to a level under you, then a steep fall (the road onward pays)
export const lvlPenalty = (pl, ml) => (pl > ml + 1 ? Math.max(0.05, 1 - (pl - ml - 1) * 0.2) : 1);

export function gainXp(p, amount) {
  const d = p.data; if (d.lvl >= MAX_LEVEL) return;
  amount = Math.round(amount * (1 + (p.stats.xp || 0) / 100) * (G.char.kindled ? 1.1 : 1)); if (amount <= 0) return;
  d.xp = (d.xp || 0) + amount;
  if (p.isPlayer) gainFloater(p, amount, 'XP', 70);
  let up = false;
  while (d.lvl < MAX_LEVEL && d.xp >= xpToNext(d.lvl)) { d.xp -= xpToNext(d.lvl); d.lvl++; d.sp = (d.sp || 0) + 1; up = true; }
  if (up) levelUp(p);
}
export function levelUp(p) {
  grantSkills(p.data); if (p.data.autoSkills || !p.isPlayer || G.auto) autoSpend(p.data);      // your own choice, unless you asked for it to be made (or auto-play is on)
  p.recompute(true);
  levelFx(p);
  if (p.isPlayer) { emit('levelUp', { lvl: p.lvl }); G.game.onLevel(p.lvl); }
}
export function levelFx(a) {
  sfxAt('levelup', a, a.isPlayer ? 1 : 0.4);
  const col = [1, 0.86, 0.4];
  pillarFx({ follow: a, col, dur: 1.4, w: 110 });
  for (let i = 0; i < 26; i++) G.parts.add({ shape: 'star', x: a.x + rnd(-40, 40), y: a.y - rnd(0, 30), vy: -rnd(120, 420), vx: rnd(-40, 40), life: rnd(0.6, 1.3), size: rnd(8, 20), col, spin: rnd(-4, 4) });
  if (near(a) && loud(a) === 1) {
    // a ring of light rolls out along the ground, golden motes spiral up around the hero
    G.parts.add({ shape: 'wave', x: a.x, y: a.y - 4, life: 0.7, size: 40, size2: 520, asp: 0.22, col, a: 0.9 });
    G.parts.add({ shape: 'wave', x: a.x, y: a.cy, life: 0.5, size: 30, size2: 300, asp: 1, col: [1, 0.95, 0.75], a: 0.7 });
    for (let i = 0; i < 18; i++) { const ang = i / 18 * Math.PI * 2, r = 46; G.parts.add({ shape: 'mote', x: a.x + Math.cos(ang) * r, y: a.y - 10 - i * 4, vx: -Math.sin(ang) * 90, vy: -rnd(140, 260), drag: 0.8, life: rnd(1, 1.6), size: rnd(10, 18), col: i % 3 ? col : [1, 1, 0.85], spin: 3 }); }
    flashLight(a.x, a.cy, 420, col, 1, 1.3, a);
    if (a.isPlayer) pulse(a.x, a.cy, col, 0.8);
  }
  const f = floater(a.x, a.y - a.h - 40, 'LEVEL UP!', 'x', 1.5); if (f) { f.slow = true; f.life = 2; f.crit = true; }
}

// ------------------------------------------------------------------ drops
export function spawnDrop(d, x, y, i = 0) {
  const side = i === 0 ? 0 : (i % 2 ? 1 : -1) * Math.ceil(i / 2);
  G.drops.push({ ...d, x, y: y - 20, vx: side * 55 + rnd(-12, 12), vy: -rnd(430, 560), rot: 0, spin: rnd(-9, 9), landed: false, t: 75, seed: rnd(9), pick: 0.45 });
}
function dropLoot(m) {
  const P = G.player, L = m.lvl; let i = 0;
  const gf = (1 + (P.stats.gf || 0) / 100) * (byHand() ? HAND.gold : 1);
  if (m.boss || chance(0.62)) spawnDrop({ kind: 'gold', amount: Math.round(mobGold(L) * rnd(0.6, 1.5) * gf * (m.boss ? 25 : m.elite ? 6 : 1)) }, m.x, m.y, i++);
  if (chance(m.boss ? 1 : 0.07)) spawnDrop({ kind: 'potion', pot: chance(0.6) ? 'hp' : 'mp', n: m.boss ? 5 : 1, color: [0.9, 0.2, 0.2], rarity: 0 }, m.x, m.y, i++);
  const n = m.boss ? ri(3, 5) : m.elite ? ri(1, 2) : chance(0.085) ? 1 : 0;
  for (let k = 0; k < n; k++) {
    const it = makeGear({ ilvl: L, cls: P.cls, luck: m.boss ? 4 : m.elite ? 1.5 : 0, rarity: m.boss && k === 0 ? Math.max(2, Math.min(4, 2 + (chance(0.3) ? 1 : 0))) : undefined });
    spawnDrop({ kind: 'item', item: it, rarity: it.rarity, color: rarityRgb(it.rarity) }, m.x, m.y, i++);
    if (it.rarity >= 3) emit('rareDrop', { item: it });
  }
  // gems, scrolls and starmetal
  for (let k = m.boss ? ri(2, 3) : m.elite ? (chance(0.5) ? 1 : 0) : chance(0.035) ? 1 : 0; k > 0; k--) { const g = pick(GEM_IDS), t = clamp(Math.floor(L / 16) - ri(0, 1) + (m.boss && chance(0.4) ? 1 : 0), 0, L >= 60 ? 4 : 3); spawnDrop({ kind: 'gem', gem: g, tier: t, color: GEMS[g].c1, rarity: Math.min(4, 1 + t) }, m.x, m.y, i++); }
  if (chance(m.boss ? 0.4 : m.elite ? 0.08 : 0.005)) { let tot = 0; for (const s of SCROLL_IDS) tot += SCROLLS[s].weight; let x = Math.random() * tot, id = SCROLL_IDS[0]; for (const s of SCROLL_IDS) { x -= SCROLLS[s].weight; if (x <= 0) { id = s; break; } } spawnDrop({ kind: 'scroll', scroll: id, color: SCROLLS[id].c1, rarity: 3 }, m.x, m.y, i++); }
  if (L >= 8 && chance(m.boss ? 0.6 : m.elite ? 0.12 : 0.003)) spawnDrop({ kind: 'metal', n: m.boss ? ri(1, 3) : 1, color: [0.8, 0.9, 1], rarity: 3 }, m.x, m.y, i++);
  for (const q of G.game.questDrops(m)) spawnDrop({ kind: 'etc', name: q.item, quest: q.quest, color: [0.95, 0.85, 0.5], rarity: 1 }, m.x, m.y, i++);
}
export function tickDrops(dt) {
  const P = G.player, map = G.map.geo;
  for (let i = G.drops.length - 1; i >= 0; i--) {
    const d = G.drops[i]; d.t -= dt; d.pick -= dt;
    if (d.fly) {                 // flying into the player's hands
      d.fly += dt; const u = Math.min(1, d.fly / 0.32); d.x += (P.x - d.x) * u * 0.5; d.y += (P.cy - d.y) * u * 0.5; d.rot += dt * 14;
      if (u >= 1) { collect(d); G.drops.splice(i, 1); }
      continue;
    }
    if (!d.landed) {
      d.vy += 1900 * dt; d.x += d.vx * dt; const ny = d.y + d.vy * dt; d.rot += d.spin * dt;
      d.x = clamp(d.x, 40, map.w - 40);
      if (d.vy > 0) { let land = null; for (const p of map.plats) if (d.x >= p.x1 && d.x <= p.x2 && d.y <= p.y + 1 && ny >= p.y && (!land || p.y < land.y)) land = p; if (land) { d.y = land.y; d.landed = true; d.rot = 0; continue; } }
      d.y = ny; if (d.y > map.h + 100) { G.drops.splice(i, 1); }
      continue;
    }
    if (d.t <= 0) { G.drops.splice(i, 1); continue; }
    // what is yours comes to you: quest spoils from anywhere on the map, and on auto-play everything in sight
    // (a hero who fights from range never walks over what falls on the next ledge)
    const dx = Math.abs(d.x - P.x), dy = Math.abs(d.y - P.y), reach = d.kind === 'etc' || (G.auto && d.pick <= -0.4 && dx < 1100 && dy < 520);
    if (d.pick <= 0 && !P.dead && (reach || dx < (G.auto ? 170 : P.pet ? 120 : 46) && dy < 70)) {
      if (d.kind === 'item' && G.char.bag.length >= G.char.bagMax && !sellsOnSight(d.item)) { if (!d.warned) { d.warned = true; bump('left'); if (G.time - (G._fullT || -99) > 25) { G._fullT = G.time; emit('toast', { text: 'Your bag is full. Sell at any shop, or set what to sell on sight in your bag.', kind: 'warn' }); tip('bagfull'); } } continue; }
      d.fly = 0.001; sfxAt(d.kind === 'gold' ? 'coin' : d.rarity >= 3 ? 'loot_rare' : 'loot', P, 0.8);
    }
  }
}
/** Would the hero's loot rule (char.lootRule: sell finds below this rarity) sell this on pick-up? Never an upgrade. */
export function sellsOnSight(it) {
  const c = G.char, r = c.lootRule || 0; if (!r || !it || it.type !== 'gear' || it.rarity >= r || it.lock || it.ench) return false;
  return !canEquip(it, c.cls) || itemScore(it) <= itemScore(rivalOf(c.equip, it)) * 1.02;
}
function collect(d) {
  const c = G.char;
  if (d.kind === 'gold') { c.gold += d.amount; gainFloater(G.player, d.amount, 'G', 50); }
  else if (d.kind === 'potion') { c.potions[d.pot] = (c.potions[d.pot] || 0) + d.n; }
  else if (d.kind === 'etc') { c.etc[d.name] = (c.etc[d.name] || 0) + 1; G.game.onCollect(d.name); }
  else if (d.kind === 'gem') { tip('gem'); G.game.addGem(d.gem, d.tier); emit('toast', { text: `Found: ${gemName(d.gem, d.tier)}`, kind: 'item', rarity: d.rarity }); G.game.autoGem(d.gem, d.tier); }
  else if (d.kind === 'scroll') { G.game.addScroll(d.scroll); emit('toast', { text: 'Found: ' + SCROLLS[d.scroll].name, kind: 'item', rarity: 3 }); }
  else if (d.kind === 'metal') { c.metal = (c.metal || 0) + d.n; emit('toast', { text: `Found: Starmetal ×${d.n}`, kind: 'item', rarity: 4 }); }
  else if (d.kind === 'item') {
    const had = new Set(c.bag); c.bag.push(d.item); G.game.autoEquip(d.item);
    // the loot rule (bag window): plain finds that are no better than what you wear are sold where they fall,
    // and so is the piece a find has just replaced
    let kept = false;
    for (let i = c.bag.length - 1; i >= 0; i--) { const it = c.bag[i]; if (had.has(it)) continue;
      if (sellsOnSight(it)) { c.bag.splice(i, 1); G.game.pryAll(it); c.gold += it.value; gainFloater(G.player, it.value, 'G', 50); const S = G._sold || (G._sold = { n: 0, g: 0 }); S.n++; S.g += it.value; } else kept = true; }
    if (kept || !c.bag.includes(d.item)) { emit('gotItem', { item: d.item }); tip('loot'); }
  }
  emit('bag');
}
