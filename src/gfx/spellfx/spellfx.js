// The spell effects: registry and hooks (after Velscour's docs/SPELL_FX.md, rebuilt for a side view).
// The game's effect primitives (game/effects.js), skills (game/skillrun.js), monsters (game/brain.js) and bosses
// (game/raid.js) ask here for a LOOK; when nothing answers (or Settings > Spell effects is off, or the caster is a
// bystander drawn quietly) they draw their old plain look. Looks only: nothing here deals damage.
//
// The themed files (storm, fire, beam, arcane, foe, missile, melee, aura, ground; loaded by all.js) each
// `export const DEFS = { fx, skill, looks, hooks }` and all.js registers them:
//   fx      FX[id] = { name, cat, desc, uses }            the showcase table (CLAUDE.md lists how to shoot them)
//   skill   SKILL['Skill Name'] or SKILL['class:Skill Name'] = handlers for that one skill (asked first)
//   looks   LOOKS[slot][fx key] = handler                 by the skill data's fx key ("fireball", "arrow", ...)
//   hooks   HOOKS[slot] = [handler, ...]                  the families, asked in order; each returns null/false
//                                                         unless it draws that element / fx / role
// Slots (the same handler names on a skill, in `looks` and in `hooks`). T is the cast's tag, see tagOf():
//   proj(o, e, T)      -> { draw(rd, e), tick?(e, dt), hit?(e, target), end?(e) }   a projectile (e.x/y/vx/vy/t/size)
//   blast(o, e, T)     -> true: the explosion at o.x, o.y (radius o.r, ry o.ry) was drawn here
//   tele(o, e, T)      -> { draw(rd, e, u), tick?(e, dt, u) }   a delayed blast's wait, u 0..1 (target mark, what falls)
//   zone(o, e, T)      -> { draw(rd, e, fade), tick?(e, dt) }   fields, walls, traps (o.style; e.x, e.y = floor)
//   beam(o, e, T)      -> { draw(rd, e, g, fade), tick?(e, dt, g) }   g = { x0, y0, x1, y1, dx, dy, len, th, face }
//   chain(pts, el, T)  -> true: the hops [[x, y], ...] were drawn
//   orbit(o, e, T)     -> { draw(rd, e, i, x, y, z, fade), tick?(e, dt) }   one orbiter (z < 0: behind the hero)
//   cyclone(o, e, T)   -> { draw(rd, e, fade), tick?(e, dt) }
//   hit(el, tgt, src, crit, k, T) -> true: the impact on tgt was drawn
// Family events: handler(a, sk, info, T) -> true when drawn (the old plain picture is then skipped). See castWith()
//   and fxSwing / fxFlash / fxPillar / fxPuff below for when each fires and what info holds:
//   cast | melee | whirl | dash | leap | blink | heal | curse | summon | buff | flash | puff
//   (a nova is a blast with T.role 'nova'; a leap's landing a blast with T.role 'leap'; a trap's a blast 'trap')
// Monsters and bosses: fxFoe(kind, m, info) -> true ('windup', 'mark', 'swing', 'slam', 'blink', 'ward', 'frenzy',
//   'summon', 'death' ...), fxRaid(kind, rd, z, E, info) -> true for a raid mechanic's floor / air drawing.
// World hooks: HOOKS.status (a, dt) for every visible actor each frame, HOOKS.death (a, el, src) once per kill.
import { G } from '../../state.js';
import { SKILLS } from '../../data/game.js';
import { FRAME } from '../fx.js';
import { weightOf, seen, clearMarks } from './kit.js';

export const FX = {};
export const SKILL = {};
const SLOTS = ['proj', 'blast', 'tele', 'zone', 'beam', 'chain', 'orbit', 'cyclone', 'hit'];
const EVENTS = ['cast', 'melee', 'whirl', 'dash', 'leap', 'blink', 'buff', 'heal', 'curse', 'summon', 'flash', 'puff'];
export const LOOKS = {}; for (const s of SLOTS) LOOKS[s] = {};
export const HOOKS = { foe: [], raid: [], status: [], death: [] }; for (const s of [...SLOTS, ...EVENTS]) HOOKS[s] = [];

/** Merge a themed file's DEFS into the registry. */
export function register(D) {
  if (!D) return;
  Object.assign(FX, D.fx || {});
  for (const k in D.skill || {}) SKILL[k] = Object.assign(SKILL[k] || {}, D.skill[k]);
  for (const s in D.looks || {}) Object.assign(LOOKS[s] || (LOOKS[s] = {}), D.looks[s]);
  for (const s in D.hooks || {}) { const h = D.hooks[s]; (HOOKS[s] || (HOOKS[s] = [])).push(...(Array.isArray(h) ? h : [h])); }
}
export const spellOn = () => G.settings.spellFx !== false;
/** the handlers of a skill, or null */
export const spellOf = (sk) => (sk && (SKILL[sk.classId + ':' + sk.name] || SKILL[sk.name])) || null;
let BY = null;
const byName = (name, cls) => { if (!BY) { BY = {}; for (const s of Object.values(SKILLS)) { BY[s.classId + ':' + s.name] = s; if (!BY[s.name]) BY[s.name] = s; } } return BY[cls + ':' + name] || BY[name] || null; };

// ------------------------------------------------------------------ the cast context
// skillrun.cast() runs a skill's kind inside castWith(): every effect made meanwhile, and every effect those make
// later from their own upd (multi-strikes, fissure steps, a projectile's blast), knows which skill it belongs to.
export const CTX = { sk: null, a: null, role: null };
function adopt(e, sk, a, role) {
  if (!e || e._ctx || !e.upd) return; e._ctx = sk; const u = e.upd;
  e.upd = (dt) => { const s0 = CTX.sk, a0 = CTX.a, r0 = CTX.role; CTX.sk = sk; CTX.a = a; CTX.role = role; try { return u.call(e, dt); } finally { CTX.sk = s0; CTX.a = a0; CTX.role = r0; } };
}
const AFTER = { dash: 1, leap: 1, blink: 1, heal: 1, summon: 1, curse: 1, whirl: 1 };
/** Run a cast's behaviour with its skill as the context (skillrun.cast wraps the kind's function in this). Then the
 *  cast's own events: 'cast' for every skill, and the kind's name for the kinds that spawn no primitive to hang a
 *  look on (dash, leap, blink, heal, summon, curse, whirl): info = { x0, y0 (where the hero stood), target }. */
export function castWith(a, sk, fn, target) {
  const n0 = G.effects.length, s0 = CTX.sk, a0 = CTX.a, r0 = CTX.role, x0 = a.x, y0 = a.y; CTX.sk = sk; CTX.a = a; CTX.role = sk.kind;
  try { return fn(); } finally {
    for (let i = n0; i < G.effects.length; i++) adopt(G.effects[i], sk, a, sk.kind);
    const n1 = G.effects.length;
    if (AFTER[sk.kind]) fxGen(sk.kind, a, sk, { x0, y0, target }); fxGen('cast', a, sk, { x0, y0, target });
    for (let i = n1; i < G.effects.length; i++) adopt(G.effects[i], sk, a, sk.kind);
    CTX.sk = s0; CTX.a = a0; CTX.role = r0;
  }
}
// The plain one-shot pictures of effects.js (slashFx, flashFx, pillarFx, puff) ask here first. With a cast in context
// they become family events:  melee / whirl (info: { o, shape: 'slash' | 'thrust' | 'claw' ... } o = the picture's
// options: follow, ox, oy, w, h, flip, rot)  |  flash (info: { o, shape } any other flashFx of a cast: a nova's ring,
// a curse's rune, a blink's streak; return true to swallow it)  |  buff (info: { f: who received it, o })  |
// puff (info: { x, y, n }: the little bursts of a blink or a summon; return true to swallow)
const skOf = (o) => o.sk || (o.name ? byName(o.name, o.follow && o.follow.cls) : null) || CTX.sk;
export function fxSwing(o) { const sk = skOf(o), a = o.follow || CTX.a; return !!sk && !!a && fxGen(sk.kind === 'whirl' ? 'whirl' : 'melee', a, sk, { o, shape: 'slash', tier: o.tier, power: o.power }); }
export function fxFlash(o) { const sk = skOf(o), a = CTX.a || o.follow; if (!sk || !a) return false; const melee = sk.kind === 'melee' && o.follow === a && (o.shape === 'thrust' || o.shape === 'claw' || o.shape === 'slash'); return fxGen(melee ? 'melee' : 'flash', a, sk, { o, shape: o.shape, tier: o.tier, power: o.power }); }
export function fxPillar(o) { const sk = CTX.sk, a = CTX.a; return !!sk && !!a && sk.kind === 'buff' && !!o.follow && fxGen('buff', a, sk, { f: o.follow, o }); }
export function fxPuff(x, y, n) { const sk = CTX.sk, a = CTX.a; return !!sk && !!a && fxGen('puff', a, sk, { x, y, n }); }
/** effects.js: an effect was made (keeps the context alive for what it spawns later). */
export function keep(e) { if (CTX.sk) adopt(e, CTX.sk, CTX.a, CTX.role); return e; }

const quiet = (owner) => { const r = owner && (owner.owner || owner); return !!r && r.kind !== 'mob' && !r.isPlayer && (!r.inParty || G.bossFight || !!(G.map.instance && G.map.instance.raid)); };
/** The tag of a spawn: which skill, fx key, element, role and weight, and whose it is. null = draw the old look
 *  (effects off, or a bystander's spell, which stays quiet and cheap). o: the spawn's options (it may carry
 *  sk / name / fx / el / tier / power / role itself: those win over the cast context). */
export function tagOf(o, slot) {
  if (!spellOn()) return null;
  const owner = o.owner || CTX.a; if (quiet(owner)) return null;
  const root = owner ? owner.owner || owner : null;
  const sk = o.sk || (o.name ? byName(o.name, root && root.cls) : null) || (owner && CTX.a && (owner === CTX.a || owner.owner === CTX.a) ? CTX.sk : null);
  const hostile = !!root && root.kind === 'mob';
  return { sk, H: spellOf(sk), fx: o.fx || (sk ? sk.fx : hostile ? 'foe' : 'orb'), el: o.el || (sk ? sk.el : 'phys'), role: o.role || (sk && CTX.sk === sk ? CTX.role : null) || (sk ? sk.kind : slot),
    W: weightOf(o, sk, owner), owner, root, hostile, mine: !!root && !!root.isPlayer, m: o.m || (sk ? sk.m : {}) };
}
/** Ask the skill's own handler, then the fx key's look, then the families. */
export function find(slot, o, e, T) {
  if (!T) return null;
  try {
    const h = T.H && T.H[slot]; if (h) { const r = h(o, e, T); if (r) return r; }
    const l = LOOKS[slot][T.fx]; if (l) { const r = l(o, e, T); if (r) return r; }
    for (const f of HOOKS[slot]) { const r = f(o, e, T); if (r) return r; }
  } catch (err) { if (!find._err) { find._err = true; console.error('spellfx', slot, T.fx, err); } }
  return null;
}
/** A family event of a cast (see the header). */
export function fxGen(name, a, sk, info = {}) {
  if (!spellOn() || !sk || quiet(a) || !seen(a.x, 500)) return false;
  const T = { sk, H: spellOf(sk), fx: sk.fx, el: sk.el, role: sk.kind, W: weightOf(info, sk, a), owner: a, root: a.owner || a, hostile: false, mine: !!a.isPlayer, m: sk.m || {} };
  try {
    const h = T.H && T.H[name]; if (h && h(a, sk, info, T)) return true;
    for (const f of HOOKS[name] || []) if (f(a, sk, info, T)) return true;
  } catch (err) { if (!fxGen._err) { fxGen._err = true; console.error('spellfx', name, sk.name, err); } }
  return false;
}
/** A monster's move. */
export function fxFoe(kind, m, info = {}) {
  if (!spellOn() || !seen(m.x, 600)) return false;
  try { for (const f of HOOKS.foe) if (f(kind, m, info)) return true; } catch (err) { if (!fxFoe._err) { fxFoe._err = true; console.error('spellfx foe', kind, err); } }
  return false;
}
/** A raid mechanic's drawing (game/raid.js drawGround / drawOver / drawHazard). */
export function fxRaid(kind, rd, z, E, info) {
  if (!spellOn()) return false;
  try { for (const f of HOOKS.raid) if (f(kind, rd, z, E, info)) return true; } catch (err) { if (!fxRaid._err) { fxRaid._err = true; console.error('spellfx raid', kind, err); } }
  return false;
}
/** Where a blow lands (effects.impactFx): remembers what last struck the target (deaths), then the element's hit. */
export function fxHit(el, tgt, src, crit, k) {
  tgt._hitEl = el; tgt._hitBy = src;
  if (!spellOn() || k < 1) return false;
  const root = src ? src.owner || src : null, T = { sk: CTX.sk, el, W: weightOf(null, CTX.sk, src), owner: src, root, hostile: !!root && root.kind === 'mob', mine: !!root && !!root.isPlayer };
  try { for (const f of HOOKS.hit) if (f(el, tgt, src, crit, k, T)) return true; } catch (err) { if (!fxHit._err) { fxHit._err = true; console.error('spellfx hit', err); } }
  return false;
}

// ------------------------------------------------------------------ the world, once a frame (statuses, deaths)
let lastMap = null;
FRAME.push((dt) => {
  if (G.map !== lastMap) { lastMap = G.map; clearMarks(); }
  if (G.settings.reduceFlashing && G.rd) { const P = G.rd.post; if (P.flash > 0.06 && !(G.player && G.player.dead)) P.flash = 0.06; P.pulse[3] = 0; }      // Settings > Reduce flashing covers every flash and pulse ring
  if (!spellOn() || !G.map || G.mode !== 'play' || dt <= 0) return;
  const st = HOOKS.status, de = HOOKS.death; if (!st.length && !de.length) return;
  for (const a of G.actors) {
    if (!seen(a.x, 100)) continue;
    if (a.dead) { if (!a._fxDead && a.kind === 'mob') { a._fxDead = true; for (const f of de) if (f(a, a._hitEl || 'phys', a._hitBy)) break; } continue; }
    for (const f of st) f(a, dt);
  }
});
