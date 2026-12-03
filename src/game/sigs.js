// The classes' signature mechanics, after Velscour's src/game/sigs/*.js (and bard.js): each calling builds its own
// thing as it fights (runes, feathers, souls, a hit counter, a measure of music...) and looses a signature attack when
// it is full. Signature damage is a multiple of the hero's basic hit (P), always a "crit", and never feeds a signature.
// Only you and your party run them (the street's strangers do not). Hooks: sigCast (skillrun.cast), sigHit / sigKill /
// sigHurt (combat.js). Each hero's state is hero.sig; one effect per hero ticks it and draws what hangs over the head.
import { G, rnd, clamp, pick, chance } from '../state.js';
import { SKILLS, CLASS_SKILLS, SUMMONS, TILE, skillBaseDamage, weaponCoef } from '../data/game.js';
import { NOTES, MEASURE, noteTier } from '../data/velscour/notation.js';
import { SHAPES } from '../gfx/fx.js';
import { audio } from '../core/audio.js';
import { hit, heal, elemRgb } from './combat.js';
import { blast, zone, beam, chainFx, nearestFoe, loud, spr, flashFx, pillarFx, slashFx } from './effects.js';
import { after, seg, drop, spike, spawnRang, drawRang, RANG_SKINS, flyer, noteProj, glyphFly, noteBurst, soundRing, drawGlyph, NOTE_TIERS } from './classfx.js';
import { dropTo } from './body.js';
import { heroSprite, shownOf } from '../gfx/sprites.js';
import { drawWeapon3D, preloadWeapon3D } from '../gfx/weapons3d.js';
import { drawMesh } from '../gfx/fx3d.js';
import { drawDoll, drawFirebird, drawSpectre } from '../gfx/beasts3d.js';
import { drawBiplane, preloadGunner3D } from '../gfx/machines3d.js';
import { drawTotem3D, totemFaceY, totemHeight } from '../gfx/totem3d.js';
import { light, flashLight, pulse } from '../gfx/light.js';
import { spawnSummon } from './skillrun.js';
import { forge, wingTick, drawWings, launchWings, skyLance, splinter } from './skylance.js';

const TAU = Math.PI * 2, EPS = 1e-6;
const seen = (a) => Math.abs(a.x - G.cam.cx) < G.cam.viewW;
/** P: what the hero's basic attack hits for on average. */
export const pw = (a) => { const b = SKILLS[a.data.basic]; return (skillBaseDamage(b, Math.max(1, a.rank(b.id))) + (a.weaponDmg || 0) * weaponCoef(b)) * a.stats.dmgMul * (b.m.pow || 1); };
const avg = (a, sk, rank) => (skillBaseDamage(sk, Math.max(1, rank || a.rank(sk.id))) + (a.weaponDmg || 0) * weaponCoef(sk)) * a.stats.dmgMul * (sk.m.pow || 1);
const SIG_K = 0.9;
const sd = (a, mul) => () => ({ amount: pw(a) * mul * SIG_K * rnd(0.9, 1.1), crit: true });
const shit = (a, t, mul, el, o) => hit(a, t, pw(a) * mul * SIG_K * rnd(0.9, 1.1), { el, crit: true, sig: true, ...o });
const tag = (name) => ({ name, fx: 'sig', tier: 3, power: 1.2, sig: true });
const near = (a, x, y, r, ytol = 300) => { const out = []; for (const o of G.actors) if (a.enemyOf(o) && Math.abs(o.x - x) < r * TILE && Math.abs(o.cy - y) < ytol) out.push(o); return out; };
const rankOf = (o) => (o.boss ? 3 : o.elite ? 1 : 0);
const toughest = (a, r) => { let b = null; for (const o of near(a, a.x, a.cy, r)) if (!b || rankOf(o) > rankOf(b) || (rankOf(o) === rankOf(b) && o.maxHp > b.maxHp)) b = o; return b; };
const crowd = (a, r, around = 2.2) => { const L = near(a, a.x, a.cy, r); let b = null, bn = 0; for (const o of L) { let n = 0; for (const q of L) if (Math.abs(q.x - o.x) < around * TILE && Math.abs(q.cy - o.cy) < 160) n++; if (n > bn) { bn = n; b = o; } } return b; };
const floorY = (x, y) => { const p = dropTo(G.map.geo, x, y - 60); return p ? p.y : y; };
const word = (a, text, color) => { if (loud(a) === 1 && seen(a)) G.floaters.push({ x: a.x, y: a.y - a.h - 58, str: null, word: text, color, t: 0, scale: 1.25 }); };
const jolt = (a, shake, stop = 0) => { if (!seen(a)) return; const k = a.isPlayer ? 1 : loud(a) === 1 ? 0.5 : 0; if (!k) return; G.cam.shake = Math.max(G.cam.shake, shake * k); if (stop && a.isPlayer) G.hitStop = Math.max(G.hitStop || 0, stop); };
const buff = (a, id, name, stat, dur, el) => { const i = a.buffs.findIndex(b => b.id === id); if (i >= 0) a.buffs.splice(i, 1); a.buffs.push({ id, name, stat, t: dur, dur, el }); a.recompute(); };
const head = (a) => [a.x, a.y - a.h - 30];
/** The weapon a hero shows (its item), for the 3D weapon models (gfx/weapons3d.js). */
const own = (a) => (shownOf(a) || {}).weapon || null;
/** Zanshin: the Ninja's own katana drawn through a marked foe in a blink, point leading (3D; nothing where it cannot be). */
function katanaCut(a, t) {
  const it = own(a), ang0 = rnd(-0.5, 0.5) + (chance(0.5) ? Math.PI : 0), e = { t: 0, upd(dt) { return (e.t += dt) < 0.2; },
    draw(rd) { const u = e.t / 0.2, d = (u - 0.5) * 150; drawWeapon3D(rd, it, a.cls, t.x + Math.cos(ang0) * d, t.cy + Math.sin(ang0) * d, { ang: ang0, len: 90, at: 'mid', spin: 1.3, alpha: Math.min(1, (1 - u) * 4), glow: [0.12, 0.22, 0.25], flash: [0.6, 0.95, 1, 0.2] }); } };
  G.effects.push(e);
}
/** A sagging thread as a few straight pieces along a quadratic curve. */
function curve(rd, x0, y0, mx, my, x1, y1, w, col, a) {
  let px = x0, py = y0; for (let i = 1; i <= 8; i++) { const u = i / 8, v = 1 - u, x = v * v * x0 + 2 * u * v * mx + u * u * x1, y = v * v * y0 + 2 * u * v * my + u * u * y1; seg(rd, px, py, x, y, w, col, a); px = x; py = y; }
}
const BIRD_O3 = {}, PH_PTS = ['tip_L', 'tip_R', 'tailtip0', 'tailtip2', 'tailtip3', 'tailtip4', 'tailtip6', 'head'], EMBERS = [[1, 0.94, 0.63], [1, 0.82, 0.31], [1, 0.63, 0.16], [1, 0.39, 0.08]];
const DOLL_O = {}, DOLL_JAB = 0.6, DOLL_JAB_HIT = 0.14, HEXV = [0.69, 0.44, 1];
const BEADS = [[1, 0.25, 0.25], [1, 0.82, 0.25], [0.6, 0.78, 0.29], [0.38, 0.75, 1], [1, 0.44, 0.82], [1, 1, 1], [1, 0.56, 0.19]];
/** The Voodoo Doll curse (Velscour's Effigy): a great spectral poppet hangs over the cursed, dances on its rope and takes a
 *  needle for each of the cursed (up to three: skull, heart, eye), a glint at each wound. The rune of the curse is skillrun's. */
function effigy(a, target) {
  const tg = target && !target.dead && a.enemyOf(target) ? target : nearestFoe(a, a.x, a.cy, 8 * TILE); if (!tg || !seen(a)) return;
  const x = tg.x, top = tg.y - tg.h, jabs = clamp(near(a, x, tg.cy, 1.5).length, 1, 3), dur = 1.9, O = { at: {}, k: 150, add: true, tint: [0.75, 0.55, 1.15], ember: 3, light: 1.25 }, e = { t: 0 };
  e.upd = (dt) => (e.t += dt) < dur;
  e.draw = (rd) => {
    const t = e.t, rise = Math.min(1, t / 0.25), fade = Math.min(1, (dur - t) / 0.45), n = Math.min(jabs, Math.floor((t - 0.3) / 0.38) + 1), jt = t - 0.3 - (n - 1) * 0.38, slot = Math.max(0, n - 1);
    const fy = top - 30 - 40 * rise + Math.sin(t * 5) * 3, al = fade * rise;
    spr(rd, SHAPES.glow, x, fy - O.k * 0.5, O.k * 1.5, O.k * 1.5, 0, [0.69, 0.44, 1, 0.3 * al], 1);
    O.yaw = Math.sin(t * 3) * 0.35; O.clip = 'dance'; O.t = t; O.loop = true; O.pins = Math.max(0, n); O.alpha = 0.85 * al; O.jab = n > 0 && jt < DOLL_JAB ? { slot, t: jt } : null;
    if (!drawDoll(rd, x, fy, O)) { spr(rd, SHAPES.dot, x, fy - O.k * 0.6, 40, 40, 0, [0.7, 0.45, 1, 0.6 * al], 1); return; }
    if (n > 0 && jt > DOLL_JAB_HIT && jt < DOLL_JAB_HIT + 0.2) { const w = O.at['pin_' + (slot + 1)]; if (w) { const u = (jt - DOLL_JAB_HIT) / 0.2; spr(rd, SHAPES.star, x + w[0], fy + w[1], 18 + 26 * (1 - u), 18 + 26 * (1 - u), 0.3, [1, 1, 1, al * (1 - u)], 1); } }
  };
  G.effects.push(e);
}
const WAKE_O = { points: ['mouth'] }, ROAR_O = { clip: 'roar', loop: false, heat: 0.6 };
/** Draconic Roar, Dragon Fear: the red dragon's ghost rears over her and roars (Velscour's RoarGhost). */
function roarGhost(a) {
  if (!seen(a)) return; const e = { t: 0, back: true }, dur = 0.95;
  e.upd = (dt) => (e.t += dt) < dur && !a.dead;
  e.draw = (rd) => { const u = e.t / dur, f = a.face, O = ROAR_O; O.k = 215 * (0.8 + 0.2 * Math.min(1, u * 4)); O.face = f; O.t = 1.75 + e.t * 1.5; O.alpha = 0.85 * Math.min(1, u * 5, (1 - u) * 2.5); drawSpectre(rd, a.x - f * 40, a.y - 10, O); };
  G.effects.push(e);
}
const hex = (h) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
const GOLD = hex('#ffd040'), DIM = [0.34, 0.36, 0.42];

/** n things riding a flat ring over the head; the lit ones glow. */
function ringPips(rd, a, n, max, lit, shape = 'dot', size = 9, R = 22, spin = 1.8, ready = false) {
  const t = G.time, [cx, cy] = head(a), sh = SHAPES[shape], asp = sh.h / sh.w;
  for (let i = 0; i < max; i++) {
    const ang = t * spin + i / max * TAU, x = cx + Math.cos(ang) * R, y = cy + Math.sin(ang) * R * 0.36, on = i < n, c = on ? (ready ? [1, 1, 1] : lit) : DIM;
    if (on) spr(rd, SHAPES.glow, x, y, size * 2.8, size * 2.8, 0, [lit[0], lit[1], lit[2], 0.55], 1);
    spr(rd, sh, x, y, size, size * asp, 0, [c[0], c[1], c[2], on ? 1 : 0.6], 0);
  }
}
const bar = (rd, a, f, col, w = 44) => { const [cx, cy] = head(a); rd.rect(cx - w / 2 - 1, cy - 1, w + 2, 6, [0, 0, 0, 0.6]); rd.rect(cx - w / 2, cy, w * clamp(f, 0, 1), 4, [col[0], col[1], col[2], 0.95]); };
/** A copy of the hero's own image (the Barbarian's ancestor, the Lancer's phantom riders). */
function heroGhost(rd, a, x, y, scale, tint, alpha, face = a.face, addv = 0.6) {
  const sp = heroSprite(a); if (!sp || !sp.r || sp.r.layer < 0) return;
  const k = sp.k * scale * (sp.faceL ? -face : face);
  rd.affine(sp.r, [k, 0, 0, sp.k * scale, x, y], -sp.ax, -sp.ay, sp.w, sp.h, [tint[0], tint[1], tint[2], alpha], [tint[0], tint[1], tint[2], 0.7], addv);
}

// ===================================================================== the Bard's measure
const GMAP = { w: 'h', s: 'e', s3: 's2', s4: 's2', t16: 't8', t32: 't8', rw: 'rh', rs: 're', rt: 're' };
const gl = (g) => GMAP[g] || g;
const CADENCE_POWER = 1.5, SPB = 0.26;        // (Velscour's is 6 on skills tuned for it; here a bar replays at about its own worth)
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];
const semi = (n) => Math.pow(2, n / 12);
// the harpsichord's touch for a written note: long notes ring, short ones are plucked (the bar is replayed marcato)
const touchOf = (g) => { const b = NOTES[g] ? NOTES[g].beats : 1; return b >= 2 ? 'held' : b >= 1 ? 'normal' : 'staccato'; };
function pluck(a, s, note, vol = 0.5) {
  if (!seen(a) || loud(a) !== 1) return;
  if (NOTES[note.g].rest) return;
  s.step = clamp((s.step ?? 4) + pick([-2, -1, -1, 1, 1, 2]), 0, SCALE.length - 1);
  note.pitch = SCALE[s.step] + (s.key === 'bass' ? -12 : 0);
  audio.sfx('note', { vol: vol * (a.isPlayer ? 1 : 0.4), rate: semi(note.pitch), touch: touchOf(note.g), pan: clamp((a.x - G.cam.cx) / (G.cam.viewW * 0.6), -1, 1) });
}
function discord(a, s) {
  const [cx, cy] = head(a);
  if (loud(a) === 1) for (const n of s.notes) noteBurst(cx - 36 + n.at * 18, cy - 14, 1, [1, 0.4, 0.4], [gl(n.g)]);
  s.notes.length = 0; s.beats = 0; s.harmony = 0; s.discord = 1;
  word(a, 'Discord', '#ff6060');
  if (a.isPlayer) audio.sfx('ui_error', { vol: 0.5 });
}
function cadence(a, s, mul, perfect, label) {
  const notes = s.notes.splice(0); s.beats = 0; if (!notes.length) return;
  if (perfect) { s.harmony = Math.min(5, s.harmony + 1); s.harmonyT = 12; }
  s.flash = 1;
  const rests = notes.filter(n => NOTES[n.g].rest).length;
  if (rests) { a.mp = Math.min(a.maxMp, a.mp + a.maxMp * 0.04 * rests); heal(a, a.maxHp * 0.015 * rests, true); }
  word(a, label || (s.harmony > 1 ? `Cadence! Harmony ${s.harmony}` : 'Cadence!'), '#ffe07a');
  const end = notes.reduce((m, n) => Math.max(m, n.at + NOTES[n.g].beats), 0), land = perfect ? MEASURE : Math.max(1, Math.ceil(end - EPS));
  const H = 1 + 0.1 * s.harmony, K = mul * CADENCE_POWER, tier = Math.max(...notes.map(n => n.tier)), col = NOTE_TIERS[Math.min(4, tier)], clef = s.key;
  s.play = { t: 0, lock: land * SPB, end: land * SPB + 0.45, notes, clef };
  const T = { name: 'Cadence', fx: 'n_cadence', tier: 2, power: 0.8 };
  if (clef === 'bass') {
    after(land * SPB, () => {      // the whole measure lands as one ground-shaking chord
      const total = notes.reduce((q, n) => q + n.dmg, 0) * 0.42 * K * H, r = 3.2 * TILE, lastN = notes[notes.length - 1];
      for (let i = 0; i < 10; i++) { const ang = i / 10 * TAU; glyphFly({ x0: a.x, y0: a.cy, x1: a.x + Math.cos(ang) * r, y1: a.cy + Math.sin(ang) * r * 0.5, dur: 0.32, glyph: i % 2 ? 'bass' : gl(notes[i % notes.length].g), col, s: 1.1, burst: 2 }); }
      soundRing(a.x, a.cy, r, col, { n: 3, asp: 0.6 });
      blast({ owner: a, x: a.x, y: a.cy, r, ry: r * 0.6, dmg: () => ({ amount: total * rnd(0.9, 1.1), crit: false }), el: lastN.el, hopts: { kb: 1.4, stun: 0.9, sig: true }, big: true, max: 14, ...T });
      jolt(a, 7, 0.04); if (seen(a) && loud(a) === 1) audio.sfx('chord', { vol: a.isPlayer ? 0.7 : 0.3, rate: 0.5 });
    }, a);
  } else {
    const shots = notes.filter(n => !NOTES[n.g].rest).slice(0, 16);
    shots.forEach((n, i) => after(n.at * SPB, () => {      // each written note leaves the staff as a homing note as it is played
      const [cx, cy] = head(a), x = cx - 30 + n.at * 17, y = cy - 12;
      const fl = near(a, a.x, a.cy, 9).sort((p, q) => Math.abs(p.x - a.x) - Math.abs(q.x - a.x)), t = fl.length ? fl[i % fl.length] : null;
      const ang = t ? Math.atan2(t.cy - y, t.x - x) : -Math.PI / 2 + a.face * rnd(0.6, 1.3), d = n.dmg * 0.5 * K * H;
      noteProj({ owner: a, x, y, vx: Math.cos(ang) * 620, vy: Math.sin(ang) * 620, dmg: () => ({ amount: d * rnd(0.9, 1.1), crit: false }), el: n.el, hopts: { sig: true, kb: 0.3 }, range: 9 * TILE, home: 7, target: t, glyph: gl(n.g), tierCol: NOTE_TIERS[Math.min(4, n.tier)], ...T, fx: 'n_' + n.g });
      if (n.pitch != null && seen(a) && loud(a) === 1) audio.sfx('note', { vol: a.isPlayer ? 0.6 : 0.25, rate: semi(n.pitch), touch: 'marcato' });
    }, a));
    after(land * SPB, () => { const [cx, cy] = head(a); noteBurst(cx, cy - 10, 5, col, notes.map(n => gl(n.g))); soundRing(a.x, a.cy - 10, 150, col, { n: 2 }); if (seen(a) && loud(a) === 1) audio.sfx('chord', { vol: a.isPlayer ? 0.6 : 0.25 }); }, a);
  }
}
function compose(a, s, sk, rank) {
  let g = sk.m.note; const N0 = NOTES[g]; if (!N0) return;
  s.idle = 0;
  if (N0.clef) { if (s.key !== N0.clef) { s.key = N0.clef; word(a, N0.clef === 'bass' ? 'Bass Clef' : 'Treble Clef', '#ffe9a0'); } s.flash = Math.max(s.flash, 0.5); if (seen(a) && loud(a) === 1) audio.sfx('chord', { vol: 0.35, rate: N0.clef === 'bass' ? 0.5 : 1 }); return; }
  if (s.play && s.play.t < s.play.lock) return;            // the bar is being performed: the skill works but writes nothing
  if (sk.m.free) { const rem = MEASURE - s.beats; if (N0.beats > rem + EPS) g = ['e', 's', 'rt'].find(k => NOTES[k].beats <= rem + EPS) || g; }
  if (sk.m.dacapo && s.notes.length) { cadence(a, s, 1.5, false, 'Da Capo!'); return; }
  const N = NOTES[g];
  if (s.beats + N.beats > MEASURE + EPS) { if (a.buffs.some(b => SKILLS[b.id] && SKILLS[b.id].m.rubato)) { cadence(a, s, 1, true, 'Rubato!'); return; } discord(a, s); }
  const note = { g, at: s.beats, tier: noteTier(rank), dmg: Math.max(avg(a, sk, rank), pw(a)), el: sk.el };
  s.notes.push(note); s.beats += N.beats;
  if (Math.abs(s.beats - MEASURE) < EPS) cadence(a, s, 1, true); else pluck(a, s, note);
}
/** Every Bard skill that is not a note projectile still shoots its glyph (Velscour's bardCastFx). */
function bardCastFx(a, sk, rank, target) {
  const g = sk.m.note, k = sk.kind, m = sk.m; if (!g || !NOTES[g] || k === 'proj' || k === 'orbit' || k === 'rain' || k === 'beam' || loud(a) !== 1 || !seen(a)) return;
  const col = NOTE_TIERS[noteTier(rank)], s = 1 + noteTier(rank) * 0.06, G1 = gl(g), tx = target && a.enemyOf(target) ? target.x : a.x + a.face * 4 * TILE, ty = target && a.enemyOf(target) ? target.cy : a.cy;
  if (k === 'buff' || k === 'heal' || k === 'summon') for (let i = 0; i < 3; i++) { const dx = rnd(-26, 26); glyphFly({ x0: a.x + dx, y0: a.cy + 10, x1: a.x + dx + rnd(-30, 30), y1: a.y - a.h - 70, dur: 0.75, glyph: G1, col, delay: i * 0.09, s, ease: true }); }
  else if (k === 'nova' || k === 'whirl' || (k === 'curse' && m.at === 'self')) { const r = (k === 'curse' ? 2.2 : k === 'whirl' ? 1.4 : 3) * (m.r ?? 1) * TILE, n = 10, b = rnd(TAU); for (let i = 0; i < n; i++) { const ang = b + i / n * TAU; glyphFly({ x0: a.x, y0: a.cy, x1: a.x + Math.cos(ang) * r, y1: a.cy + Math.sin(ang) * r * 0.5, dur: 0.38, glyph: G1, col, burst: 1, s, ease: true }); } soundRing(a.x, a.cy, r, col, { n: 3, asp: 0.6 }); }
  else if (k === 'aoe') glyphFly({ x0: tx - 110, y0: ty - 420, x1: tx, y1: ty, dur: 0.42, glyph: G1, col, s: s * 1.6, burst: 8 });
  else if (k === 'leap' || k === 'dash' || k === 'blink') for (let i = 0; i < 6; i++) { const ang = i / 6 * TAU; after(0.22, () => glyphFly({ x0: a.x, y0: a.cy, x1: a.x + Math.cos(ang) * 100, y1: a.cy + Math.sin(ang) * 60, dur: 0.35, glyph: G1, col, burst: 1, s })); }
  else glyphFly({ x0: a.x + a.face * 20, y0: a.cy - 10, x1: tx, y1: ty, dur: 0.12 + Math.abs(tx - a.x) / 1100, arc: 30, glyph: G1, col, s, burst: 5 });
}
/** Harmony: +6% Bard damage a stack. */
export const sigDmgMul = (a) => (a.cls === 'bard' && a.sig && a.sig.harmony ? 1 + 0.06 * a.sig.harmony : 1);
/** For the Bot: would casting sk now overfill the measure (a Discord)? Clefs, the basic note and rubato never do. */
export function sigAllows(a, sk) {
  if (a.cls !== 'bard' || !a.sig || !sk.m.note || !NOTES[sk.m.note] || sk.m.free) return true;
  const N = NOTES[sk.m.note], s = a.sig; if (N.clef || (s.play && s.play.t < s.play.lock)) return true;
  return s.beats + N.beats <= MEASURE + EPS || a.buffs.some(b => SKILLS[b.id] && SKILLS[b.id].m.rubato);
}
/** For the Bot: does sk finish the bar exactly? */
export const sigWants = (a, sk) => a.cls === 'bard' && a.sig && sk.m.note && NOTES[sk.m.note] && !NOTES[sk.m.note].clef && Math.abs(a.sig.beats + NOTES[sk.m.note].beats - MEASURE) < EPS;

// ===================================================================== the signatures
const DKC = { frost: hex('#7ad0ff'), unholy: hex('#70e050'), blood: hex('#ff2a30') }, DKTREE = ['frost', 'unholy', 'blood', 'frost'];
const WIZ = ['fire', 'cold', 'light'];
const FACES = ['bear', 'wolf', 'eagle', 'serpent'], FACEC = { bear: hex('#c8873a'), wolf: hex('#9ad0ff'), eagle: hex('#ffe060'), serpent: hex('#80e060') };
const worth = (t) => (t.boss ? 3 : t.elite ? 1 : 0);
const SIG = {
  // ---- Paladin: Halo of Judgement
  paladin: { max: 7,
    cast(a, s, sk) { if (sk.m.free && (s.basic = (s.basic || 0) + 1) % 2) return; s.n = Math.min(7, s.n + 1); },
    kill(a, s, t) { if (worth(t)) s.n = Math.min(7, s.n + 1); },
    upd(a, s) { if (s.n >= 7 && s.poll <= 0) { s.poll = 0.3; if (toughest(a, 8)) this.fire(a, s); } },
    fire(a, s) {
      const t = toughest(a, 9) || crowd(a, 9), x = t ? t.x : a.x + a.face * 2 * TILE, y = floorY(x, t ? t.y : a.y), T = tag('Judgement'); s.n = 0; s.busy = 1;
      word(a, 'JUDGEMENT', '#ffd860');
      drop({ owner: a, shape: 'hammer', x, y: y - 40, dx: -a.face * 150, h: 560, dur: 0.55, w: 150, hh: 200, col: [1, 0.9, 0.55], glow: GOLD, trail: 'holy', spin: 5 * a.face, model: (rd, x, y, rot) => drawMesh(rd, 'hammer_light', x, y, { k: 8.5, yaw: rot * 0.35, tilt: 0.2, rot: [0, 0, Math.PI], glow: [1, 0.9, 0.5], ember: 1.5 }), onLand: () => {
        blast({ owner: a, x, y: y - 40, r: 2.6 * TILE, dmg: sd(a, 6), el: 'holy', hopts: { sig: true, stun: 0.9, kb: 1.2 }, big: true, pillar: true, ult: true, ...T });
        for (const o of near(a, x, y - 40, 4.5, 110)) shit(a, o, 2, 'holy', { silent: true });      // the cross of light along the floor
        flashFx({ shape: 'thrust', x: x + 2.25 * TILE, y: y - 40, w: 4.5 * TILE, h: 50, col: GOLD, dur: 0.3 }); flashFx({ shape: 'thrust', x: x - 2.25 * TILE, y: y - 40, w: 4.5 * TILE, h: 50, flip: true, col: GOLD, dur: 0.3 });
        zone({ owner: a, x, y, rx: 2.8 * TILE, ry: 90, dur: 6, tick: 0.5, dmg: sd(a, 0.3), el: 'holy', hopts: { sig: true }, heal: 0.012, style: 'field', ...T });
        jolt(a, 12, 0.06);
      } });
    },
    draw(rd, a, s) { const [cx, cy] = head(a); spr(rd, SHAPES.ring, cx, cy, 56, 20, 0, [1, 0.82, 0.3, 0.45 + 0.4 * (s.n / 7)], 1); ringPips(rd, a, s.n, 7, GOLD, 'mote', 12, 24, 1.2, s.n >= 7); } },
  // ---- Ranger: The Hunt
  ranger: { max: 6,
    upd(a, s, dt) {
      if (s.q && (s.q.dead || Math.abs(s.q.x - a.x) > 12 * TILE)) s.q = null;
      if (s.poll <= 0) { s.poll = 0.6; const t = toughest(a, 9); if (t && (!s.q || (worth(t) && !worth(s.q)))) s.q = t; }
      if (s.n >= 6 && s.q && !s.busy && !s.dive) this.fire(a, s);
      this.fly(a, s, dt);
    },
    hit(a, s, t) { if (t === s.q) { if (s.gap <= 0) { s.gap = 0.25; s.n = Math.min(6, s.n + 1); } } else s.n = Math.min(6, s.n + 0.1); },
    kill(a, s, t) { if (t === s.q) { s.n = Math.min(6, s.n + 1); s.q = null; buff(a, 'sig_ranger', "Hunter's Focus", { crit: 20, dmg: 25 }, 8, 'phys'); } },
    fire(a, s) { const q = s.q; s.n = 0; s.busy = 0.8; word(a, 'STOOP', '#ffb040'); s.dive = { q, t: 0, x0: s.bx, y0: s.by, hit: false }; },
    /** The phoenix wheels over her quarry (or over her), banking into its turns (Velscour's golden firebird, drawn in 3D below). */
    fly(a, s, dt) {
      const q = s.q, t = G.time;
      if (s.bx == null) { s.bx = a.x; s.by = a.y - a.h - 96; s.face = a.face; s.beat = 0; s.mv = 0; s.roll = 0; s.pitch = 0; s.ang = 0; s.at = {}; }
      const px = s.bx, py = s.by;
      if (s.dive) this.dive(a, s, dt);
      else { const ox = q ? q.x : a.x, oy = (q ? q.y - q.h : a.y - a.h) - 96 + Math.sin(t * 2) * 8, R = q ? 70 : 90; s.ang += dt * 1.6; const tx = ox + Math.cos(s.ang) * R, ty = oy + Math.sin(s.ang) * R * 0.3, k = Math.min(1, dt * 3); s.bx += (tx - s.bx) * k; s.by += (ty - s.by) * k; }
      if (Math.abs(s.bx - a.x) > 1400) { s.bx = a.x; s.by = a.y - a.h - 96; }      // (a portal: it catches up at once)
      const vx = dt > 0 ? (s.bx - px) / dt : 0, vy = dt > 0 ? (s.by - py) / dt : 0, sp = Math.hypot(vx, vy), e = (r) => Math.min(1, dt * r);
      if (Math.abs(vx) > 25) { const want = vx < 0 ? -1 : 1, df = want - s.face; s.face += clamp(df, -dt * 4, dt * 4); s.roll += (clamp(-df * 0.4, -0.45, 0.45) - s.roll) * e(4); } else s.roll *= 1 - e(3);
      s.pitch += (clamp(Math.atan2(-vy, Math.max(Math.abs(vx), 80)), -0.6, 1.2) * (s.dive ? 1 : 0.6) - s.pitch) * e(6);
      s.mv += (clamp(sp / 260, 0, 1) - s.mv) * e(4); s.beat += dt * (1.1 + 0.5 * s.mv) * (s.dive && s.dive.t < 0.5 ? 0 : 1);
    },
    /** The Stoop: wings folded, a screaming dive into the quarry, a rake of talons, a climb back out (Velscour's ranger.js). */
    dive(a, s, dt) {
      const D = s.dive, q = D.q; D.t += dt; const k = Math.min(1, D.t / 0.5), e = k * k;
      if (k < 1) { if (!q.dead) { D.qx = q.x; D.qy = q.cy - 10; } s.bx = D.x0 + ((D.qx ?? D.x0) - D.x0) * e; s.by = D.y0 + ((D.qy ?? D.y0) - D.y0) * e;
        if (seen(a) && dt > 0) { G.parts.add({ shape: 'flame', x: s.bx + rnd(-8, 8), y: s.by + rnd(-8, 8), vy: -20, life: rnd(0.25, 0.45), size: rnd(18, 28), size2: 4, col: [1, 0.55, 0.15], add: 1 }); if (chance(0.7)) G.parts.add({ shape: 'spark', x: s.bx, y: s.by, vx: (D.x0 - s.bx) * 0.8, vy: (D.y0 - s.by) * 0.8, life: 0.22, size: 26, col: chance(0.5) ? [1, 0.82, 0.35] : [1, 0.48, 0.11], orient: true, add: 1 }); } }
      else if (!D.hit) {
        D.hit = true; const T = tag('Stoop'), x = D.qx ?? s.bx, y = D.qy ?? s.by;
        if (!q.dead) shit(a, q, 8, 'phys', { bleed: true, kb: 0.6 });
        let n = 0; for (const o of near(a, x, y, 2.2, 160)) if (o !== q && n++ < 2) shit(a, o, 3, 'phys', { bleed: true });
        blast({ owner: a, x, y, r: 1.2 * TILE, dmg: () => ({ amount: 0, crit: false }), el: 'fire', hopts: { sig: true }, big: true, max: 0, ...T });
        if (seen(a)) G.parts.burst(x, y, 16, { shape: 'feather', speed: 260, life: 1.1, size: 14, col: [1, 0.82, 0.35], g: 120 });
        jolt(a, 9, 0.05);
      }
      if (k >= 1) { s.by -= dt * 300; if (D.t > 0.95) s.dive = null; }
    },
    draw(rd, a, s) {
      const t = G.time, q = s.q, [cx, cy] = head(a), heat = Math.min(1, s.n / 6 + (s.dive ? 0.6 : 0));
      for (let i = 0; i < 6; i++) { const ang = -Math.PI / 2 + (i - 2.5) * 0.3, on = i < Math.floor(s.n + 0.001); spr(rd, SHAPES.feather, cx + Math.cos(ang) * 20, cy + 8 + Math.sin(ang) * 20, 8, 22, ang + Math.PI / 2, on ? [0.5, 0.95, 0.4, 1] : [...DIM, 0.6], 0); }
      if (q) { const hot = s.n >= 5, c = hot ? [1, 1, 1] : [0.45, 1, 0.4]; spr(rd, SHAPES.reticle, q.x, q.cy, q.h * 0.9 + 30, q.h * 0.9 + 30, t * 1.2, [c[0], c[1], c[2], 0.8], 1); }
      if (s.bx == null) return;
      const bx = s.bx, by = s.by, B = BIRD_O3; B.k = 30; B.face = s.face; B.pitch = s.pitch; B.roll = s.roll; B.beat = s.beat; B.mv = s.mv; B.heat = heat; B.at = s.at; B.points = PH_PTS; B.alpha = 1;
      B.clip2 = null; B.mix = 0; if (s.dive) { const d = s.dive.t; if (d < 0.5) { B.clip2 = 'stoop'; B.t2 = Math.min(0.6, d * 1.2); B.mix = Math.min(1, d / 0.08); } else { B.clip2 = 'strike'; B.t2 = 0.1 + (d - 0.5) * 1.2; B.mix = Math.max(0, 1 - (d - 0.5) / 0.45); } }
      spr(rd, SHAPES.glow, bx, by, 90, 90, 0, [1, 0.48, 0.11, 0.28 + 0.25 * heat], 1);
      if (!drawFirebird(rd, bx, by, B)) { spr(rd, SHAPES.bird, bx, by, 44, 28 * (0.7 + 0.3 * Math.sin(t * 14)), 0, [1, 0.8, 0.35, 1], 0.5); if (G.frame % 5 === 0) G.parts.add({ shape: 'flame', x: bx, y: by, vy: 20, life: 0.3, size: 12, size2: 3, col: [1, 0.5, 0.1] }); }
      else if (seen(a) && G.frame % (s.dive ? 1 : 3) === 0) {      // embers off the tail plumes, the wing tips and the crest, left behind where it flew
        const nm = PH_PTS[(Math.random() * PH_PTS.length) | 0], p = s.at[nm]; if (p) { const c = EMBERS[(Math.random() * EMBERS.length) | 0]; G.parts.add(chance(0.25) ? { shape: 'flame', x: bx + p[0], y: by + p[1], vy: -rnd(20, 60), life: rnd(0.3, 0.6), size: rnd(10, 16) * (1 + heat * 0.5), size2: 3, col: c, add: 1 } : { shape: 'dot', x: bx + p[0], y: by + p[1], vx: rnd(-20, 20), vy: rnd(-40, 30), g: 80, life: rnd(0.4, 0.9), size: rnd(3, 5), col: c, add: 1 }); }
      }
      light(bx, by, 160, [1, 0.55, 0.2], 0.3 + 0.3 * heat);
    } },
  // ---- Wizard: Confluence
  wizard: { max: 9, init: () => ({ c: [0, 0, 0] }),
    cast(a, s, sk) {
      if (sk.kind === 'buff' || sk.kind === 'summon' || (sk.m.free && chance(0.5))) return;
      let i = WIZ.indexOf(sk.el); const c = s.c, dim = () => c.indexOf(Math.min(...c));
      if (i < 0) i = dim();
      if (c[i] >= 3) { const o = WIZ.map((_, k) => k).filter(k => k !== i); if (c[o[0]] === 0 && c[o[1]] === 0) { c[i] = 0; return this.overload(a, WIZ[i]); } i = dim(); }
      c[i] = Math.min(3, c[i] + 1); s.n = c[0] + c[1] + c[2];
    },
    overload(a, el) { word(a, 'OVERLOAD', '#ffe0a0'); blast({ owner: a, x: a.x, y: a.cy, r: 3 * TILE, ry: 3 * TILE * 0.6, dmg: sd(a, 3), el, hopts: { sig: true, kb: 1, freeze: el === 'cold' ? 1.3 : 0, burn: el === 'fire', stun: el === 'light' ? 0.9 : 0 }, big: true, max: 14, ...tag('Overload') }); jolt(a, 8, 0.04); },
    upd(a, s) { if (s.n >= 9 && s.poll <= 0) { s.poll = 0.3; if (crowd(a, 8)) this.fire(a, s); } },
    fire(a, s) {
      const t = crowd(a, 9), x = t.x, y = floorY(x, t.y), T = tag('Confluence'); s.c = [0, 0, 0]; s.n = 0; s.busy = 1.4; word(a, 'CONFLUENCE', '#ffffff');
      drop({ owner: a, shape: 'rock', x, y: y - 30, dx: -a.face * 260, h: 520, dur: 0.42, w: 96, hh: 96, col: [1, 0.6, 0.35], glow: [1, 0.45, 0.1], trail: 'fire', spin: 7, onLand: () => { blast({ owner: a, x, y: y - 30, r: 2.2 * TILE, dmg: sd(a, 3), el: 'fire', hopts: { sig: true, burn: true, kb: 0.8 }, big: true, ult: true, ...T, fx: 'meteor' }); jolt(a, 12, 0.06); } });
      after(0.62, () => blast({ owner: a, x, y: y - 30, r: 2.4 * TILE, dmg: sd(a, 3), el: 'cold', hopts: { sig: true, freeze: 1.3, slow: 2.5 }, big: true, ...T, fx: 'frost' }), a);
      after(0.95, () => { const L = near(a, x, y, 3.2).slice(0, 7), n = Math.max(4, L.length); for (let i = 0; i < n; i++) { const o = L[i % Math.max(1, L.length)], bx = o ? o.x : x + rnd(-150, 150), by = o ? o.cy : y - 40; blast({ owner: a, x: bx, y: by, r: 0.9 * TILE, dmg: i < L.length ? sd(a, 2.5) : () => ({ amount: 0 }), el: 'light', hopts: { sig: true, stun: 0.9 }, delay: i * 0.05, pillar: true, quiet: i > 1, max: i < L.length ? 3 : 0, ...T, fx: 'lightning' }); } jolt(a, 10); }, a);
    },
    draw(rd, a, s) {
      const t = G.time, [cx, cy] = head(a), all = s.n >= 9; let px, py, fx, fy;
      for (let i = 0; i < 3; i++) { const ang = t * 2 + i * TAU / 3, x = cx + Math.cos(ang) * 22, y = cy + Math.sin(ang) * 8, col = elemRgb(WIZ[i]), sz = 8 + 5 * s.c[i]; spr(rd, SHAPES.glow, x, y, sz * 2.2, sz * 2.2, 0, [col[0], col[1], col[2], 0.35 + 0.2 * s.c[i]], 1); spr(rd, SHAPES.dot, x, y, sz * 0.6, sz * 0.6, 0, [col[0] * 0.5 + 0.5, col[1] * 0.5 + 0.5, col[2] * 0.5 + 0.5, s.c[i] ? 1 : 0.4], s.c[i] ? 1 : 0); if (all) { if (i) seg(rd, px, py, x, y, 4, [1, 1, 1], 0.7); else { fx = x; fy = y; } px = x; py = y; } }
      if (all) seg(rd, px, py, fx, fy, 4, [1, 1, 1], 0.7);
    } },
  // ---- Necromancer: Soul Harvest
  necromancer: { max: 13,
    kill(a, s, t) {
      if (Math.abs(t.x - a.x) > 10 * TILE) return; const w = t.boss ? 6 : t.elite ? 2 : 1, x0 = t.x, y0 = t.cy, e = { t: 0 }, bend = rnd(-80, 80);
      e.upd = (dt) => { e.t += dt; if (e.t >= 0.9) { s.n = Math.min(13, s.n + w); if (s.n >= 13 && !a.dead) SIG.necromancer.fire(a, s); return false; } return true; };
      e.draw = (rd) => { const u = e.t / 0.9, k = u * u, x = x0 + (a.x - x0) * k + bend * Math.sin(Math.PI * u), y = y0 + (a.cy - 30 - y0) * k - 70 * Math.sin(Math.PI * u); spr(rd, SHAPES.wisp, x, y, 22, 30, Math.PI + u * 3, [0.45, 1, 0.55, 0.9], 1); spr(rd, SHAPES.glow, x, y, 34, 34, 0, [0.3, 1, 0.5, 0.6], 1); light(x, y, 70, [0.3, 1, 0.5], 0.3); };
      G.effects.push(e);
    },
    fire(a, s) {
      s.n = 0; word(a, 'DANSE MACABRE', '#70ff90'); const T = tag('Danse Macabre'), n = 13;
      for (const m of a.summons) if (!m.dead) m.hp = m.maxHp;
      for (let i = 0; i < n; i++) {
        const ang = i / n * TAU, col = [0.45, 1, 0.55]; let spiral = 0.35;
        flyer({ owner: a, x: a.x, y: a.cy - 20, vx: Math.cos(ang) * 310, vy: Math.sin(ang) * 310 * 0.6, dmg: sd(a, 1.2), el: 'shadow', hopts: { sig: true, kb: 0.2 }, range: 4000, life: 3.2, hitR: 22, ...T, fx: 'skull',
          onTick(e, dt) { if (spiral > 0) { spiral -= dt; if (spiral <= 0) { const L = near(a, a.x, a.cy, 9).sort((p, q) => Math.abs(p.x - a.x) - Math.abs(q.x - a.x)).slice(0, 3); e.tg = L.length ? pick(L) : null; } return; } const t = e.tg && !e.tg.dead ? e.tg : (e.tg = nearestFoe(a, e.x, e.y, 9 * TILE)); if (!t) return; const dx = t.x - e.x, dy = t.cy - e.y, d = Math.hypot(dx, dy) || 1; e.vx += (dx / d * 560 - e.vx) * Math.min(1, dt * 6); e.vy += (dy / d * 560 - e.vy) * Math.min(1, dt * 6); if (G.frame % 3 === 0 && e.L === 1) G.parts.add({ shape: 'glow', x: e.x, y: e.y, life: 0.3, size: 16, size2: 3, col, a: 0.6 }); },
          onHit(t) { if (chance(0.3) && !t.boss) t.status.fear = 2; },
          draw(rd, e) { spr(rd, SHAPES.glow, e.x, e.y, 50, 50, 0, [0.3, 1, 0.5, 0.6], 1); spr(rd, SHAPES.skull, e.x, e.y, 24, 26, Math.atan2(e.vy, e.vx) * 0.3, [0.8, 1, 0.85, 1], 0.2); light(e.x, e.y, 80, col, 0.3); } });
      }
      jolt(a, 6);
    },
    draw(rd, a, s) { const [cx, cy] = head(a), x = cx - 24, y = cy + 6 + Math.sin(G.time * 2.4) * 2, f = s.n / 13; spr(rd, SHAPES.glow, x, y, 30 + 26 * f, 30 + 26 * f, 0, [0.3, 1, 0.5, 0.25 + 0.5 * f], 1); spr(rd, SHAPES.skull, x, y, 16, 18, Math.sin(G.time * 2.4) * 0.15, [0.6 + 0.3 * f, 1, 0.7 + 0.2 * f, 0.95], 0); for (let i = 0; i < 13; i++) rd.rect(cx - 26 + i * 4, cy + 20, 3, 3, i < s.n ? [0.45, 1, 0.55, 1] : [0.2, 0.24, 0.22, 0.7]); } },
  // ---- Barbarian: Bloodlust
  barbarian: { max: 25, init: () => ({ combo: 0, ct: 0, tier: 0, pop: 0 }),
    hit(a, s) { s.combo++; s.ct = 2.6; s.pop = 1; this.check(a, s); },
    kill(a, s) { if (s.combo > 0) { s.combo += 2; s.ct = 2.6; this.check(a, s); } },
    next: (tier) => [25, 50, 100, 200][tier] || 200 + (tier - 3) * 100,
    check(a, s) { if (s.combo >= this.next(s.tier)) { s.tier++; this.fire(a, s, s.tier - 1); } s.n = s.combo; },
    upd(a, s, dt) { s.pop = Math.max(0, s.pop - dt * 5); if (s.combo > 0 && (s.ct -= dt) <= 0) { s.combo = 0; s.tier = 0; } },
    fire(a, s, tier) {
      word(a, ['RAMPAGE', 'SAVAGERY', 'BLOODBATH', 'UNSTOPPABLE', 'GODLIKE'][Math.min(4, tier)], '#ff5030'); const T = tag('Ancestor'), e = { t: 0, hitDone: false }, sc = 2.3 + 0.15 * tier;
      e.upd = (dt) => { e.t += dt; if (!e.hitDone && e.t >= 0.6) { e.hitDone = true; if (!a.dead) { blast({ owner: a, x: a.x, y: a.y - 30, r: (3.4 + 0.25 * tier) * TILE, ry: 110, dmg: sd(a, 4 + 1.2 * tier), el: 'phys', hopts: { sig: true, kb: 1.6, stun: 0.9 }, big: true, max: 16, ult: true, ...T, fx: 'smash' }); a.mp = Math.min(100, a.mp + 10); jolt(a, 14, 0.06); } } return e.t < 1.15 && !a.dead; };
      e.draw = (rd) => { const u = e.t / 1.15, rise = e.t < 0.6 ? Math.sin(e.t / 0.6 * Math.PI * 0.5) * 24 : 24 * (1 - Math.min(1, (e.t - 0.6) / 0.08)), al = Math.min(1, e.t * 5, (1.15 - e.t) * 4) * 0.6; heroGhost(rd, a, a.x - a.face * 28, a.y - rise + 6, sc, [1, 0.3, 0.2], al); light(a.x, a.cy - 80, 300, [1, 0.3, 0.15], 0.5 * al); };
      e.back = true; G.effects.push(e);
    },
    draw(rd, a, s) { if (s.combo < 3) return; const [cx, cy] = head(a), c = s.combo, k = c < 10 ? 'n' : c < 50 ? 'c' : 'p', sh = c >= 50 ? Math.sin(G.time * 40) * 1.5 : 0; G.text.glyphs(rd, String(c), k, cx + sh, cy - 4, 0.8 + 0.3 * s.pop + Math.min(0.4, c / 250), 1); bar(rd, a, s.ct / 2.6, c < 25 ? [1, 0.7, 0.25] : [1, 0.25, 0.1], 36); } },
  // ---- Dragoon: Sky Lances (the wings behind his back, the launch and the rain are game/skylance.js)
  dragoon: { max: 8, init: () => ({ born: [], flash: 0, launch: 0 }),
    add(a, s, n) { if (s.busy) return; const was = Math.floor(s.n + 0.001); s.n = Math.min(8, s.n + n); for (let i = was; i < Math.floor(s.n + 0.001); i++) forge(a, s, i); },
    cast(a, s, sk) { this.add(a, s, sk.kind === 'leap' ? 2 : sk.m.free ? 0.34 : 1); },
    kill(a, s) { this.add(a, s, 0.25); },
    upd(a, s, dt) { wingTick(a, s, dt); if (s.n >= 8 && s.poll <= 0) { s.poll = 0.3; if (near(a, a.x, a.cy, 9).length) this.fire(a, s); } },
    fire(a, s) {
      s.n = 0; s.busy = 1.4; word(a, "HEAVEN'S RAIN", '#8ac0ff'); const L = near(a, a.x, a.cy, 9.5), T = tag("Heaven's Rain"), END = 2.05;
      buff(a, 'sig_dragoon', 'Highwind', { speed: 25, dmg: 20 }, 6, 'light');
      launchWings(a, s);
      for (let i = 0; i < 8; i++) {
        const o = L.length ? L[i % L.length] : null, x = o ? o.x + rnd(-25, 25) : a.x + (i - 3.5) * 60, y = floorY(x, o ? o.y : a.y);
        skyLance({ owner: a, x, y, i, face: a.face, delay: 0.45 + i * 0.07, until: END, onLand: () => {
          blast({ owner: a, x, y: y - 30, r: 1.45 * TILE, dmg: sd(a, 2.2), el: 'phys', hopts: { sig: true, kb: 0.6, stun: 0.9 }, big: i % 3 === 0, quiet: i % 2 === 1, ...T, fx: 'spear' });
          for (let k = 0; k < 2; k++) { const sx = x + (k ? 1 : -1) * rnd(1.8, 2.5) * TILE, sy = floorY(sx, y); splinter({ owner: a, x0: x, y0: y, x: sx, y: sy, si: i + 1 + k * 2, onBurst: () => blast({ owner: a, x: sx, y: sy - 24, r: 0.95 * TILE, dmg: sd(a, 0.7), el: 'fire', hopts: { sig: true }, quiet: true, ...T, fx: 'bluefire' }) }); }
          if (i === 0) jolt(a, 10, 0.05); else jolt(a, 5);
        } });
      }
    },
    back(rd, a, s) { drawWings(rd, a, s); },
    draw() {} },
  // ---- Totem Master: Spirit Pole
  totem_master: { max: 4, init: () => ({ faces: [], casts: 0 }),
    cast(a, s, sk) { if (s.faces.length >= 4 || (sk.m.free && chance(0.5))) return; if (++s.casts % 2) return; s.faces.push(FACES[Number(sk.id.split('.')[1]) % 4]); s.n = s.faces.length; },
    upd(a, s) { if (s.n >= 4 && s.poll <= 0) { s.poll = 0.3; if (near(a, a.x, a.cy, 8).length) this.fire(a, s); } },
    fire(a, s) {
      const faces = s.faces.splice(0); s.n = 0; s.casts = 0; s.busy = 1.2; word(a, 'GREAT TOTEM', '#5ac8a0');
      const c = crowd(a, 6), x = clamp(c ? c.x : a.x + a.face * 2 * TILE, a.x - 3 * TILE, a.x + 3 * TILE), y = floorY(x, a.y), T = tag('Great Totem'), e = { t: 0, next: faces.map((_, i) => 1.4 + 0.3 * i) }, DUR = 9.4, teal = hex('#5ac8a0');
      const top1 = faces.slice().reverse(), f0 = a.face < 0 ? -1 : 1;      // (the model's faces run top first; ours stack from the bottom)
      const act = (f, i) => {
        const fy = y - totemFaceY(faces.length - 1 - i, faces.length), L = near(a, x, y, f === 'wolf' ? 4.5 : f === 'eagle' ? 7 : f === 'serpent' ? 6 : 2.5).sort((p, q) => Math.abs(p.x - x) - Math.abs(q.x - x));
        if (f === 'bear') { if (Math.abs(a.x - x) < 8 * TILE) heal(a, a.maxHp * 0.025, true); blast({ owner: a, x, y: y - 30, r: 2.5 * TILE, ry: 100, dmg: sd(a, 0.6), el: 'phys', hopts: { sig: true, kb: 1 }, quiet: true, ...T, fx: 'earth' }); }
        else if (f === 'wolf') { for (const o of L) shit(a, o, 0.5, 'cold', { slow: 2, silent: true }); soundRing(x, fy, 4.5 * TILE, FACEC.wolf, { n: 2, asp: 0.5 }); }
        else if (f === 'eagle') { const o = L.length ? pick(L.slice(0, 3)) : null; if (o) { shit(a, o, 1.2, 'light'); chainFx([[x, fy], [o.x, o.cy]], 'light'); } }
        else { const o = L[0]; if (o) { shit(a, o, 0.9, 'poison', { poison: true }); chainFx([[x, fy], [o.x, o.cy]], 'poison'); } }
      };
      e.upd = (dt) => { e.t += dt; if (e.t > 1.1 && e.t < 8.7 && !a.dead) faces.forEach((f, i) => { if (e.t >= e.next[i]) { e.next[i] += 1.2; act(f, i); } }); if (!e.boom && e.t >= 1.1) { e.boom = true; blast({ owner: a, x, y: y - 30, r: 1.6 * TILE, dmg: sd(a, 1), el: 'light', hopts: { sig: true, kb: 1 }, big: true, pillar: true, ...T }); jolt(a, 9); } return e.t < DUR; };
      e.draw = (rd) => {
        const up = e.t < 1.1 ? e.t / 1.1 : e.t > 8.7 ? 1 - (e.t - 8.7) / 0.7 : 1, H = (faces.length * 48 + 40) * up, sh = e.t < 1.1 ? Math.sin(e.t * 60) * 2 : 0;
        spr(rd, SHAPES.glow, x, y - 6, 220, 40, 0, [teal[0], teal[1], teal[2], 0.5 * up], 1); spr(rd, SHAPES.crack, x, y - 3, 180, 34, 0, [teal[0], teal[1], teal[2], 0.8 * up], 1);
        // Velscour's great totem in 3D (gfx/totem3d.js): it bursts out of the ground with its wings folded up, snaps them open as it lands, sinks again
        const n = faces.length, fold = e.t < 1.1 ? 1 : e.t > 8.7 ? Math.min(1, (e.t - 8.7) / 0.3) : Math.max(0, 1 - (e.t - 1.1) / 0.22), sink = (1 - up) * totemHeight(n);
        if (drawTotem3D(rd, x + sh, y, top1, { rise: up, fold, rune: 0.55 + 0.45 * Math.sin(e.t * 6), face: f0, flash: e.t > 1.1 && e.t < 1.35 ? [0.85, 1, 0.95, (1.35 - e.t) * 3] : null })) {
          faces.forEach((f, i) => { const fy = y + sink - totemFaceY(n - 1 - i, n); if (fy > y - 10 || e.next[i] - e.t <= 1.0) return; const c = FACEC[f]; spr(rd, SHAPES.glow, x + f0 * 18, fy, 110, 80, 0, [c[0], c[1], c[2], 0.5], 1); });
        } else {
          rd.rect(x - 22 + sh, y - H, 44, H, [0.3, 0.2, 0.13, 1]);
          faces.forEach((f, i) => { const fy = y - H + 62 + (faces.length - 1 - i) * 48; if (fy > y - 20) return; const c = FACEC[f], hot = e.next[i] - e.t > 1.0 ? 1 : 0; spr(rd, SHAPES.face, x + sh, fy, 56, 46, 0, [c[0], c[1], c[2], 1], 0); if (hot) spr(rd, SHAPES.glow, x, fy, 110, 80, 0, [c[0], c[1], c[2], 0.5], 1); });
          if (up >= 1) { const fl = 0.8 + 0.2 * Math.sin(e.t * 9); spr(rd, SHAPES.bird, x, y - H - 12, 150 * fl, 60, 0, [1, 0.9, 0.5, 0.95], 0.3); }
        }
        light(x, y - H * 0.5, 260, teal, 0.4 * up);
      };
      G.effects.push(e);
    },
    draw(rd, a, s) { const [cx, cy] = head(a); for (let i = 0; i < 4; i++) { const f = s.faces[i], c = f ? FACEC[f] : DIM; spr(rd, SHAPES.face, cx, cy + 12 - i * 11, 16, 11, 0, [c[0], c[1], c[2], f ? 1 : 0.45], 0); } if (s.n >= 4) spr(rd, SHAPES.bird, cx, cy - 30, 34 * (0.8 + 0.2 * Math.sin(G.time * 10)), 14, 0, [1, 0.9, 0.5, 1], 0.4); } },
  // ---- Death Knight: Runeblade
  death_knight: { max: 6, init: () => ({ runes: [] }),
    hitSk(a, s, t, o, sk) { if (s.gap > 0 || s.runes.length >= 6 || s.busy) return; s.gap = 0.5; const el = o.el; s.runes.push(el === 'cold' ? 'frost' : el === 'shadow' || el === 'poison' ? 'unholy' : el === 'blood' ? 'blood' : DKTREE[sk ? sk.tree % 4 : 0]); s.n = s.runes.length; },
    upd(a, s) { if (s.n >= 6 && s.poll <= 0) { s.poll = 0.3; if (crowd(a, 4.5)) this.fire(a, s); } },
    fire(a, s) {
      const runes = s.runes.splice(0), cnt = {}; s.n = 0; s.busy = 0.9; for (const r of runes) cnt[r] = (cnt[r] || 0) + 1;
      const maj = Object.keys(cnt).sort((p, q) => cnt[q] - cnt[p])[0], perfect = cnt[maj] === 6, el = maj === 'frost' ? 'cold' : maj === 'unholy' ? 'shadow' : 'blood', col = DKC[maj], c = crowd(a, 4.5), f = c.x >= a.x ? 1 : -1, T = tag('Runic Obliteration');
      a.body.face = f; word(a, perfect ? 'PERFECT OBLITERATION' : 'RUNIC OBLITERATION', perfect ? '#ffffff' : '#7ad0ff'); a.useT = Math.max(a.useT, 0.45);
      const e = { t: 0 }; e.upd = (dt) => { e.t += dt; if (!e.done && e.t >= 0.32) { e.done = true; if (a.dead) return false; a.lunge = 1;
        for (const o of near(a, a.x + f * 2.4 * TILE, a.cy, 2.6, 200)) if ((o.x - a.x) * f > -40) shit(a, o, 7 * (perfect ? 1.5 : 1), el, { kb: 1.2, freeze: maj === 'frost' && cnt[maj] >= 4 ? 1.6 : 0, cut: true });
        slashFx({ follow: a, ox: f * 2.2 * TILE, oy: -30, w: 5.2 * TILE, h: 320, flip: f < 0, rot: 0.2 * f, col, core: [1, 1, 1], dur: 0.3, ...T }); slashFx({ follow: a, ox: f * 2 * TILE, oy: -10, w: 4.4 * TILE, h: 240, flip: f < 0, rot: -0.3 * f, col, core: [1, 1, 1], dur: 0.36, ...T });
        if (maj === 'unholy' && cnt[maj] >= 4) blast({ owner: a, x: a.x + f * 2.6 * TILE, y: a.cy, r: 3.2 * TILE, dmg: sd(a, 0.3), el: 'poison', hopts: { sig: true, poison: true }, big: true, ...T, fx: 'plague' });
        if (maj === 'blood' && cnt[maj] >= 4) heal(a, a.maxHp * 0.12);
        pulse(a.x + f * 120, a.cy, col, 0.9); jolt(a, 14, 0.07); } return e.t < 0.6; };
      e.draw = (rd) => { const u = Math.min(1, e.t / 0.32), ang = (-0.5 + 2.0 * u * u) * f, len = 250; if (e.t < 0.45) drawWeapon3D(rd, own(a), a.cls, a.x, a.cy - 20, { ang: ang - Math.PI / 2, len: len * 0.8, spin: -f * 0.6, alpha: Math.min(1, (0.45 - e.t) * 8), glow: [col[0] * 0.3, col[1] * 0.3, col[2] * 0.3], flash: [col[0], col[1], col[2], 0.2] }); spr(rd, SHAPES.glow, a.x + Math.sin(ang) * len * 0.5, a.cy - 20 - Math.cos(ang) * len * 0.5, 120, 120, 0, [col[0], col[1], col[2], 0.5 * (1 - Math.max(0, e.t - 0.32) / 0.28)], 1); spr(rd, SHAPES.blade, a.x + Math.sin(ang) * len * 0.5, a.cy - 20 - Math.cos(ang) * len * 0.5, 54, len, ang, [col[0] * 0.5 + 0.5, col[1] * 0.5 + 0.5, col[2] * 0.5 + 0.5, 1 - Math.max(0, e.t - 0.32) / 0.28], 0.5); };
      G.effects.push(e);
    },
    draw(rd, a, s) { const [cx, cy] = head(a), bob = Math.sin(G.time * 2.2) * 3; if (!drawWeapon3D(rd, own(a), a.cls, cx - a.face * 30, cy + 26 + bob, { ang: Math.PI / 2 + a.face * 0.5, len: 60, at: 'mid', spin: G.time * 1.3, alpha: 0.95, glow: [0.06, 0.12, 0.2] })) spr(rd, SHAPES.blade, cx - a.face * 30, cy + 26 + bob, 12, 56, a.face * 0.5 + Math.PI, [0.75, 0.85, 1, 0.9], 0.2); for (let i = 0; i < 6; i++) { const r = s.runes[i], c = r ? DKC[r] : DIM, x = cx - 20 + i * 8; if (r) spr(rd, SHAPES.glow, x, cy, 16, 16, 0, [c[0], c[1], c[2], 0.7], 1); spr(rd, SHAPES.px, x, cy, 6, 8, 0, [c[0], c[1], c[2], r ? 1 : 0.5], 0); } } },
  // ---- Astronomer: the star chart
  arcane_sorcerer: { max: 5, init: () => ({ stars: [], basic: 0 }),
    cast(a, s, sk, target, rank) {
      if (['buff', 'heal', 'summon'].includes(sk.kind) || (sk.m.free && ++s.basic % 3)) return;
      const self = ['nova', 'whirl', 'blink', 'dash', 'leap'].includes(sk.kind) || sk.m.at === 'self' || sk.m.follow, tg = !self && target && a.enemyOf(target) ? target : null;
      this.star(a, s, tg ? clamp(tg.x, a.x - 9 * TILE, a.x + 9 * TILE) : a.x + (self ? 0 : a.face * 3 * TILE), tg ? tg.cy - 20 : a.cy - 30, avg(a, sk, rank));
    },
    kill(a, s, t) { if (chance(0.35)) this.star(a, s, t.x, t.cy - 20, pw(a)); },
    star(a, s, x, y, dmg) {
      const S = s.stars, last = S[S.length - 1];
      for (const q of S) if (Math.hypot(q.x - x, q.y - y) < 1.3 * TILE) { q.t = 12; q.dmg = Math.max(q.dmg, dmg); return; }
      if (last && Math.abs(last.x - x) > 9 * TILE) S.length = 0;
      S.push({ x, y, dmg, t: 12 }); s.n = S.length;
      if (S.length >= 5) this.fire(a, s);
    },
    upd(a, s, dt) {
      const S = s.stars; for (let i = S.length - 1; i >= 0; i--) if ((S[i].t -= dt) <= 0) S.splice(i, 1); s.n = S.length;
      if ((s.tk = (s.tk || 0) - dt) <= 0) { s.tk = 0.5; for (let i = 1; i < S.length; i++) this.line(a, S[i - 1], S[i], 0.16, 0.7); }
    },
    line(a, p, q, mul, slow) { const x1 = Math.min(p.x, q.x), x2 = Math.max(p.x, q.x); for (const o of G.actors) { if (!a.enemyOf(o) || o.x < x1 - 20 || o.x > x2 + 20) continue; const u = x2 - x1 < 1 ? 0 : (o.x - p.x) / (q.x - p.x), ly = p.y + (q.y - p.y) * clamp(u, 0, 1); if (ly < o.y - o.h - 26 || ly > o.y + 26) continue; hit(a, o, (p.dmg + q.dmg) / 2 * mul, { el: 'astral', sig: true, dot: mul < 0.3, kb: 0, slow }); } },
    fire(a, s) {
      const S = s.stars.splice(0), n = S.length, T = tag('Constellation'), P = S.reduce((q, st) => q + st.dmg, 0) / n * (1 + 0.07 * n); s.n = 0;
      let len = 0, minx = 1e9, maxx = -1e9; S.forEach((st, i) => { if (i) len += Math.hypot(st.x - S[i - 1].x, st.y - S[i - 1].y); minx = Math.min(minx, st.x); maxx = Math.max(maxx, st.x); });
      const spread = (maxx - minx) / TILE, closed = Math.hypot(S[0].x - S[n - 1].x, S[0].y - S[n - 1].y) < 2.6 * TILE;
      const [name, stat, colr] = closed && spread > 1.4 ? ['The Crown', { cdr: 40 }, '#ffe080'] : spread < 2.2 ? ['The Twins', { dmg: 15, as: 15 }, '#a0d0ff'] : len / TILE > 24 ? ['The Dragon', { dmg: 40 }, '#ff8060'] : spread > 5 ? ['The Bear', { armor: 60, life: 25 }, '#c0a070'] : ['The Scales', { regen: 60, res: 30 }, '#c0c0ff'];
      buff(a, 'sig_astro', name, stat, 15, 'astral'); word(a, name.toUpperCase(), colr);
      S.forEach((st, i) => blast({ owner: a, x: st.x, y: st.y, r: 1.5 * TILE, dmg: () => ({ amount: P * 0.9 * rnd(0.9, 1.1), crit: true }), el: 'astral', hopts: { sig: true }, delay: 0.05 + i * 0.07, pillar: true, big: i === n - 1, quiet: i % 2 === 1, ...T, fx: 'starfall' }));
      for (let i = 1; i < n; i++) this.line(a, { ...S[i - 1], dmg: P }, { ...S[i], dmg: P }, 0.5, 1.5);
      const e = { t: 0 }, col = hex(colr); e.upd = (dt) => (e.t += dt) < 0.7; e.draw = (rd) => { const al = 1 - e.t / 0.7; for (let i = 1; i < n; i++) { seg(rd, S[i - 1].x, S[i - 1].y, S[i].x, S[i].y, 18, col, al * 0.6); seg(rd, S[i - 1].x, S[i - 1].y, S[i].x, S[i].y, 5, [1, 1, 1], al); } }; G.effects.push(e);
      jolt(a, 8, 0.04);
    },
    draw(rd, a, s) {
      const S = s.stars, t = G.time, blue = hex('#4aa8ff');
      for (let i = 0; i < S.length; i++) { const st = S[i], al = Math.min(1, st.t / 2), tw = 0.8 + 0.2 * Math.sin(t * 6 + i); if (i) { seg(rd, S[i - 1].x, S[i - 1].y, st.x, st.y, 9, blue, 0.45 * al); seg(rd, S[i - 1].x, S[i - 1].y, st.x, st.y, 2.5, [1, 1, 1], 0.7 * al); const u = (t * 0.9 + i * 0.3) % 1; spr(rd, SHAPES.mote, S[i - 1].x + (st.x - S[i - 1].x) * u, S[i - 1].y + (st.y - S[i - 1].y) * u, 12, 12, 0, [1, 1, 1, al], 1); } spr(rd, SHAPES.glow, st.x, st.y, 50 * tw, 50 * tw, 0, [blue[0], blue[1], blue[2], 0.6 * al], 1); spr(rd, SHAPES.star, st.x, st.y, 26 * tw, 26 * tw, t + i, [1, 1, 1, al], 1); light(st.x, st.y, 90, blue, 0.25 * al); }
      ringPips(rd, a, S.length, 5, blue, 'mote', 11, 22, 0.9);
    } },
  // ---- Carrion Witch: Hex Poppet (Velscour's sigs/witch.js): the 3D burlap doll at her shoulder (gfx/beasts3d.js drawDoll) takes a
  // needle for every foe she strikes (the jab clip) and a hex-thread from that wound to the foe's head; the pins of the dead stay,
  // rotten; six and she SQUEEZES (the squeeze clip, the threads drawn taut and white). Her Voodoo Doll curse hangs a great spectral
  // poppet over the cursed and stabs it. The flat doll is drawn while the model loads or where there is no 3D.
  carrion_witch: { max: 6, init: () => ({ pins: [], rot: 0, jab: null, sqT: -1, sqPins: 0, sqRot: 0, sqList: null, wob: 0, at: {} }),
    hit(a, s, t) { if (s.busy || s.pins.includes(t) || s.pins.length >= 6) return; s.pins.push(t); s.rot = Math.min(s.rot, 6 - s.pins.length); s.n = s.pins.length + s.rot; s.jab = { slot: s.pins.length - 1, t: 0 }; s.wob = 1; },
    upd(a, s, dt) {
      if (s.jab && (s.jab.t += dt) >= DOLL_JAB) s.jab = null;
      if (s.sqT >= 0 && (s.sqT += dt) >= 1) { s.sqT = -1; s.sqList = null; }
      s.wob = Math.max(0, s.wob - dt * 3);
      for (let i = s.pins.length - 1; i >= 0; i--) { const p = s.pins[i]; if (p.dead) { s.pins.splice(i, 1); s.rot++; } else if (Math.abs(p.x - a.x) > 14 * TILE || p.remove) s.pins.splice(i, 1); }
      s.n = s.pins.length + s.rot; if (s.n >= 6 && !s.busy) { if (s.pins.length) this.fire(a, s); else { s.rot = 0; s.n = 0; } }
    },
    fire(a, s) {
      const pins = s.pins.slice(), rot = s.rot; s.busy = 0.85; s.sqT = 0; s.sqPins = pins.length; s.sqRot = rot; s.sqList = pins; s.jab = null; word(a, 'SQUEEZE', '#c080ff');
      after(0.45, () => { for (const p of pins) if (!p.dead) { shit(a, p, 4 * (1 + 0.15 * rot), 'poison', { stun: 0.9, poison: true }); p.status.amp = Math.max(p.status.amp, 6); if (p.dead && seen(a)) { G.parts.burst(p.x, p.cy, 10, { shape: 'dot', speed: 260, life: 0.9, size: 6, col: [0.6, 0.78, 0.29], g: 300 }); G.parts.burst(p.x, p.cy, 5, { shape: 'feather', speed: 220, life: 1, size: 16, col: [0.08, 0.05, 0.1], g: -40 }); } } s.pins.length = 0; s.rot = 0; s.n = 0; jolt(a, 8, 0.05); }, a);
    },
    cast(a, s, sk, target) { if (sk.name === 'Voodoo Doll') effigy(a, target); },
    draw(rd, a, s) {
      const t = G.time, f = a.face, K = 46, sc = a.scale || 1, dx = a.x + f * 36 * sc, fy = a.y - a.h * sc + 24 + Math.sin(t * 2.4) * 2.5;      // its feet: it hangs at her shoulder
      const sq = s.sqT >= 0, live = s.pins.length, early = sq && s.sqT < 0.5, sqz = sq ? Math.min(1, s.sqT / 0.45) * (s.sqT < 0.45 ? 1 : Math.max(0, 1 - (s.sqT - 0.45) / 0.3)) : 0, my = fy - K * 0.5;
      spr(rd, SHAPES.glow, dx, fy + 2, K * 0.9, K * 0.45, 0, s.rot ? [0.6, 0.78, 0.29, 0.3 + live * 0.05 + sqz * 0.4] : [0.69, 0.44, 1, 0.3 + live * 0.05 + sqz * 0.4], 1);      // the under-glow: hex violet, green once pins rot
      spr(rd, SHAPES.glow, dx, my, K * 1.1 + live * 4, K * 1.1 + live * 4, 0, [0.69, 0.44, 1, 0.18 + live * 0.04 + sqz * 0.5], 1);
      const O = DOLL_O; O.k = K * sc; O.yaw = Math.sin(t * 0.55) * 0.7; O.t = t; O.loop = true; O.clip = 'idle'; O.clip2 = null; O.mix = 0; O.jab = s.jab; O.at = s.at;
      O.pins = early ? s.sqPins : live; O.rot = early ? s.sqRot : s.rot; O.ember = 1 + live * 0.3 + sqz * 3; O.alpha = a.alpha ?? 1;
      if (sq) { O.clip = 'squeeze'; O.t = s.sqT; O.loop = false; O.jab = null; if (s.sqT > 0.8) { O.clip2 = 'idle'; O.t2 = t; O.mix = (s.sqT - 0.8) / 0.2; } }
      const d3 = drawDoll(rd, dx, fy, O), wound = (i) => { const w = d3 && s.at['pin_' + (i + 1)]; return w ? [dx + w[0], fy + w[1]] : [dx, my]; };
      if (!d3) {      // the flat doll (no 3D, or the model still on its way)
        const k = sqz ? 1 - sqz * 0.3 : 1, wb = s.wob * Math.sin(t * 40) * 3, y0 = my + 4;
        rd.rect(dx - 5 * k + wb, y0 - 8, 10 * k, 14, [0.62, 0.5, 0.34, 1]); rd.rect(dx - 9 + wb, y0 - 5, 18, 4, [0.62, 0.5, 0.34, 1]); spr(rd, SHAPES.dot, dx + wb, y0 - 12, 11, 11, 0, [0.7, 0.58, 0.4, 1], 0);
        for (let i = 0; i < 6; i++) rd.rect(dx - 11 + i * 4, y0 + 10, 3, 3, i < live ? [0.8, 0.5, 1, 1] : i < live + s.rot ? [0.15, 0.3, 0.1, 1] : [0.25, 0.22, 0.28, 0.7]);
      }
      const L = sq ? s.sqList || [] : s.pins, taut = sq && s.sqT < 0.75, hot = sqz > 0.8;
      L.forEach((p, i) => {      // hex-threads from the wounds to every puppet, sagging and swaying (taut and blazing in the squeeze)
        if (p.dead || p.remove) return; const [wx, wy] = wound(i), hx = p.x, hy = p.y - p.h - 6, al = sq ? Math.max(0, 1 - Math.max(0, s.sqT - 0.45) / 0.3) : 1;
        const mx = (wx + hx) / 2 + (taut ? 0 : Math.sin(t * 2 + i) * 8), mY = taut ? (wy + hy) / 2 : Math.max(wy, hy) + 22 + Math.sin(t * 1.6 + i * 2) * 6;
        curve(rd, wx, wy, mx, mY, hx, hy, taut ? 2 + 2 * sqz : 2, hot ? [1, 1, 1] : HEXV, (taut ? 0.9 : 0.6) * al);
        spr(rd, SHAPES.dot, hx, hy - 6, 6, 6, 0, [...BEADS[i % BEADS.length], al], 1); seg(rd, hx, hy - 4, hx, hy + 3, 1.5, [0.82, 0.85, 0.88], al, 'ribbon', 0);      // a pin bead over the puppet
      });
      const j = s.jab; if (d3 && j && j.t > DOLL_JAB_HIT && j.t < DOLL_JAB_HIT + 0.18) { const [wx, wy] = wound(j.slot), u = (j.t - DOLL_JAB_HIT) / 0.18; spr(rd, SHAPES.star, wx, wy, 10 + 14 * (1 - u), 10 + 14 * (1 - u), 0.3, [...BEADS[j.slot % BEADS.length], 1 - u], 1); }      // the glint of a needle going in
    } },
  // ---- Slime Lord: Gelatinous Mass
  slime_lord: { max: 100,
    hit(a, s) { if (!s.busy) s.n = Math.min(100, s.n + 0.6); },
    kill(a, s, t) { if (Math.abs(t.x - a.x) > 9 * TILE) return; const w = t.boss ? 50 : t.elite ? 20 : 9, x0 = t.x, y0 = t.y, e = { t: 0 }, dur = rnd(0.7, 1.1); e.upd = (dt) => { e.t += dt; if (e.t >= dur) { if (!s.busy) s.n = Math.min(100, s.n + w); return false; } return true; }; e.draw = (rd) => { const u = e.t / dur, x = x0 + (a.x - x0) * u * u; spr(rd, SHAPES.glow, x, y0 - 8, 40, 20, 0, [0.3, 0.65, 1, 0.6], 1); spr(rd, SHAPES.dot, x, y0 - 8 - Math.abs(Math.sin(u * 14)) * 8, 16, 13, 0, [0.35, 0.7, 1, 0.95], 0.3); }; e.back = true; G.effects.push(e); },
    upd(a, s) { a.scale = 1 + 0.4 * (s.n / 100) * (s.busy ? 1 : 1) + (s.n > 60 ? Math.sin(G.time * 5) * 0.012 : 0); if (s.n >= 100 && !s.busy && s.poll <= 0) { s.poll = 0.3; if (near(a, a.x, a.cy, 4, 160).length && a.body.plat) this.fire(a, s); } },
    fire(a, s) {
      s.busy = 1.3; word(a, 'ROYAL BELLY FLOP', '#60b0ff'); a.inv = Math.max(a.inv, 1); a.hurtInv = false; a.squash = -0.3; a.useT = Math.max(a.useT, 0.9); const T = tag('Royal Belly Flop'), b = a.body; let t = 0, up = false;
      G.effects.push({ upd(dt) { t += dt; if (a.dead) return false; if (!up && t >= 0.3) { up = true; b.plat = null; b.rope = null; b.vy = -820; a.leaping = true; } if (up && (b.plat || t > 2)) { a.leaping = false; a.squash = -0.4; s.n = 0;
        blast({ owner: a, x: a.x, y: a.y - 30, r: 3.6 * TILE, ry: 110, dmg: sd(a, 7), el: 'acid', hopts: { sig: true, slow: 2.5, kb: 1.4 }, big: true, max: 16, ult: true, ...T, fx: 'slime' });
        zone({ owner: a, x: a.x, y: a.y, rx: 2.4 * TILE, ry: 70, dur: 4, tick: 0.5, dmg: sd(a, 0.2), el: 'acid', hopts: { sig: true, slow: 1 }, style: 'field', ...T, fx: 'slime' });
        const sk = CLASS_SKILLS.slime_lord.find(q => q.kind === 'summon' && SUMMONS[q.m.sum]); if (sk) for (let i = 0; i < 3; i++) spawnSummon(a, sk, SUMMONS[sk.m.sum], 12, i, 3);
        jolt(a, 16, 0.07); return false; } return true; }, draw() {} });
    },
    draw(rd, a, s) { const f = s.n / 100, r = (0.62 + 0.8 * f) * TILE; spr(rd, SHAPES.glow, a.x, a.y - 4, r * 2, 22 + 10 * f, 0, [0.3, 0.6, 1, 0.45 + 0.25 * Math.sin(G.time * 3)], 1); bar(rd, a, f, [0.35, 0.7, 1]); } },
  // ---- Boomerang Knight: the Trick Shot
  boomerang_knight: { max: 8, init: () => ({ flash: 0 }),
    hit(a, s) { if (s.gap > 0 || s.busy > 0) return; s.gap = 0.25; if (s.n < 8) { s.n++; s.flash = 0.4; } },
    upd(a, s, dt) { s.flash = Math.max(0, s.flash - dt * 2); if (s.n >= 8 && s.busy <= 0 && s.poll <= 0) { s.poll = 0.25; if (near(a, a.x, a.cy, 8).length) this.fire(a, s); } },
    fire(a, s) {
      const all = near(a, a.x, a.cy, 9); if (!all.length) return;
      const path = [], left = all.slice(); let at = { x: a.x, y: a.cy };
      while (path.length < 10 && left.length) { left.sort((p, q) => Math.hypot(p.x - at.x, p.cy - at.y) - Math.hypot(q.x - at.x, q.cy - at.y)); if (path.length && Math.hypot(left[0].x - at.x, left[0].cy - at.y) > 6 * TILE) break; const c = left.shift(); at = { x: c.x, y: c.cy }; path.push(c); }
      const base = path.slice(), n = base.length;      // with few foes it bounces between them, or rings a lone one in a star
      for (let k = 0; path.length < 7 && k < 40; k++) { if (n >= 2) { const c = base[(k + 2) % n]; if (c !== path[path.length - 1]) path.push(c); } else { const c = base[0], ang = k * 2.5; path.push(k % 2 ? c : { x: c.x + Math.cos(ang) * 1.8 * TILE, cy: c.cy + Math.sin(ang) * 1.1 * TILE, ghost: true }); } }
      const HOP = 0.11, skin = RANG_SKINS['Trick Shot']; s.n = 0; s.busy = HOP * path.length + 1.6; word(a, 'TRICK SHOT', '#ffd040');
      const e = { t: 0, i: 0, segs: [], back: false, t0: 0, web: 0, snapped: false, spin: 0, x: a.x, y: a.cy }, pos = (p) => (p.ghost || !p.dead ? [p.x, p.cy] : [p.x, p.y - 30]);
      e.upd = (dt) => {
        if (a.dead) return false; e.t += dt; e.spin += dt * 30;
        if (!e.back) {
          while (e.i < path.length && e.t >= (e.i + 1) * HOP) { const c = path[e.i], [x1, y1] = pos(c), from = e.i ? pos(path[e.i - 1]) : [a.x, a.cy]; e.segs.push([from[0], from[1], x1, y1]); if (!c.ghost && !c.dead) shit(a, c, 1.6, 'phys', { kb: 0.3, cut: true }); if (seen(a)) G.parts.burst(x1, y1, 5, { shape: 'spark', speed: 220, life: 0.25, size: 20, col: GOLD, orient: true, drag: 3 }); e.i++; }
          if (e.i >= path.length) { e.back = true; e.t0 = e.t; }
          const i = Math.min(path.length - 1, Math.floor(e.t / HOP)), k = Math.min(1, (e.t - i * HOP) / HOP), p0 = i ? pos(path[i - 1]) : [a.x, a.cy], p1 = pos(path[i]); e.x = p0[0] + (p1[0] - p0[0]) * k; e.y = p0[1] + (p1[1] - p0[1]) * k;
        } else {
          const k = Math.min(1, (e.t - e.t0) / 0.2), l = pos(path[path.length - 1]); e.x = l[0] + (a.x - l[0]) * k; e.y = l[1] + (a.cy - l[1]) * k;
          if (e.t - e.t0 > 0.2 && !e.web) e.web = e.t;
        }
        if (e.web && !e.snapped && e.t - e.web > 0.55) {      // the web snaps: every thread cuts what stands across it
          e.snapped = true; const done = new Set();
          for (const [ax, ay, bx, by] of e.segs) { const x1 = Math.min(ax, bx) - 14, x2 = Math.max(ax, bx) + 14; for (const o of G.actors) { if (!a.enemyOf(o) || done.has(o) || o.x < x1 || o.x > x2) continue; const u = Math.abs(bx - ax) < 1 ? 0 : clamp((o.x - ax) / (bx - ax), 0, 1), ly = ay + (by - ay) * u; if (ly < o.y - o.h - 30 || ly > o.y + 30) continue; done.add(o); shit(a, o, 1.2, 'phys', { bleed: true, cut: true }); } }
          jolt(a, 8, 0.05);
        }
        return !(e.snapped && e.t - e.web > 0.9);
      };
      e.draw = (rd) => {
        const live = e.snapped ? Math.max(0, 1 - (e.t - e.web - 0.55) / 0.35) : 1, hum = e.web ? 0.6 + 0.4 * Math.sin((e.t - e.web) * 40) : 1, flash = e.snapped ? 2.2 : 1;
        for (const [ax, ay, bx, by] of e.segs) { seg(rd, ax, ay, bx, by, 10 * flash, GOLD, 0.35 * live); seg(rd, ax, ay, bx, by, 3 * flash, [1, 0.97, 0.75], 0.95 * live * hum); }
        if (e.back && e.t - e.t0 > 0.2) return;
        spr(rd, SHAPES.glow, e.x, e.y, 70, 70, 0, [1, 0.8, 0.25, 0.8], 1); drawRang(rd, e.x, e.y, 1.25, e.spin, skin, 1, 0.8); light(e.x, e.y, 150, GOLD, 0.5);
      };
      G.effects.push(e); flashFx({ shape: 'ring', x: a.x, y: a.cy, w: 30, h: 30, col: GOLD, dur: 0.3, grow: 3 });
    },
    draw(rd, a, s) {
      if (s.busy > 0 && !s.n) return; const t = G.time, [cx, cy] = head(a), R = 34;
      for (let i = 0; i < 8; i++) { const ang = t * 1.8 + i / 8 * TAU, x = cx + Math.cos(ang) * R, y = cy + 2 + Math.sin(ang) * R * 0.42, lit = i < s.n; if (lit) spr(rd, SHAPES.glow, x, y, 26, 26, 0, [0.23, 0.61, 1, 0.55], 1); drawRang(rd, x, y, 0.42, lit ? t * 14 + i : 0.4 + ang, lit ? RANG_SKINS.lit : RANG_SKINS.dim, lit ? 1 : 0.7, 0.7); }
      if (s.n >= 8) spr(rd, SHAPES.glow, cx, cy, R * 3, R * 1.6, 0, [0.75, 0.9, 1, 0.25 + 0.15 * Math.sin(t * 10)], 1);
    } },
  // ---- Lancer: Rally the Order
  lancer: { max: 100,
    hit(a, s) { s.n = Math.min(100, s.n + 1.8); }, kill(a, s) { s.n = Math.min(100, s.n + 5); },
    hurt(a, s, amt) { s.n = Math.min(100, s.n + amt / a.maxHp * 120); },
    upd(a, s) { if (s.n >= 100 && !s.busy && s.poll <= 0) { s.poll = 0.3; if (near(a, a.x, a.cy, 8, 160).length) this.fire(a, s); } },
    fire(a, s) {
      const c = crowd(a, 9), f = c && c.x < a.x ? -1 : 1, T = tag('Charge of the Order'), blue = hex('#8ab8ff'), y = a.y; s.n = 0; s.busy = 1.3; word(a, 'CHARGE OF THE ORDER', '#c0d8ff');
      buff(a, 'sig_lancer', 'Rallied', { armor: 40, res: 30 }, 8, 'holy');
      for (let i = 0; i < 5; i++) {
        const e = { t: -i * 0.07, x: a.x - f * (3.5 + 0.6 * Math.abs(i - 2)) * TILE, done: new Set() };
        e.upd = (dt) => { e.t += dt; if (e.t < 0) return true; e.x += f * 13 * TILE * dt; for (const o of G.actors) if (a.enemyOf(o) && !e.done.has(o) && Math.abs(o.x - e.x) < 0.9 * TILE + o.w * 0.5 && Math.abs(o.y - y) < 140) { e.done.add(o); shit(a, o, 3, 'light', { kb: 1.5, dir: f, stun: 0.9 }); } if (G.frame % 3 === 0 && seen(a)) G.parts.add({ shape: 'smoke', x: e.x - f * 30, y: y - 6, vx: -f * 60, vy: -30, life: 0.4, size: 20, size2: 54, col: [0.6, 0.7, 0.9], a: 0.3, front: false }); return e.t < 1.15; };
        e.draw = (rd) => { if (e.t < 0) return; const al = Math.min(1, e.t * 6, (1.15 - e.t) * 5) * 0.7, bob = Math.abs(Math.sin(e.t * 18 + i)) * 8; heroGhost(rd, a, e.x, y - bob - i % 2 * 3, 1.15, blue, al, f); spr(rd, SHAPES.lance, e.x + f * 60, y - 62 - bob, 170, 16, f > 0 ? 0 : Math.PI, [0.85, 0.92, 1, al], 0.7); light(e.x, y - 60, 160, blue, 0.35 * al); };
        G.effects.push(e);
      }
      jolt(a, 9, 0.04);
    },
    draw() {} },      // (the cloth banner on his back unrolls with his Valor: gfx/lancerbanner.js)
  // ---- Dragon Knight: Dragonheart
  dragon_knight: { max: 100,
    cast(a, s, sk) { if (sk.name === 'Draconic Roar' || sk.name === 'Dragon Fear') roarGhost(a); if (s.busy || ['buff', 'heal', 'summon'].includes(sk.kind)) return; s.n = Math.min(100, s.n + (sk.m.free ? 2 : 4)); },
    hit(a, s, t, o) { if (s.busy || s.gap > 0) return; s.gap = 0.1; s.n = Math.min(100, s.n + (o.el === 'fire' ? 3 : 2)); },
    kill(a, s) { if (!s.busy) s.n = Math.min(100, s.n + 3); },
    upd(a, s) { if (s.n >= 100 && !s.busy && s.poll <= 0) { s.poll = 0.3; if (near(a, a.x, a.cy, 6.5, 200).length) this.fire(a, s); } },
    fire(a, s) {
      const c = crowd(a, 6.5), f = c && c.x < a.x ? -1 : 1, T = tag('Dragonheart'); s.busy = 2.2; a.body.face = f; word(a, 'DRAGONHEART', '#ff8040');
      buff(a, 'sig_dk', 'Wyrmblood', { dmg: 25, res: 30 }, 7, 'fire');
      const e = { t: 0, m: null, at: {} }, org = () => (e.m ? [a.x + e.m[0], a.y + e.m[1]] : [a.x - a.face * 30, a.y - a.h - 110]);      // the breath leaves the 3D dragon's mouth
      e.upd = (dt) => { e.t += dt; if (!e.on && e.t >= 0.55 && !a.dead) { e.on = true; beam({ owner: a, dur: 1.2, len: 6.5 * TILE, thick: 90, dmg: sd(a, 0.9), el: 'fire', hopts: { sig: true, burn: true }, tick: 0.12, breath: true, origin: org, ang: 0.42, ...T, fx: 'dragonbreath' }); jolt(a, 8); } if (e.on && e.t < 1.75 && a.isPlayer) G.cam.shake = Math.max(G.cam.shake, 3); return e.t < 2.2 && !a.dead; };
      e.draw = (rd) => {      // Velscour's Wake: the red dragon as a thing of fire rises behind her, draws breath, breathes, and lets it out
        const t = e.t, rise = Math.min(1, t / 0.45), r2 = rise * (2 - rise), out = Math.min(1, (2.2 - t) / 0.45), fa = a.face, k = 300 * (0.55 + 0.45 * r2), dx = -fa * 70, dy = -14 - 46 * r2 - Math.sin(t * 5) * 4, O = WAKE_O;
        const breathing = t >= 0.55 && t < 1.75; O.clip2 = null; O.mix = 0; O.loop = false;
        if (t < 0.55) { O.clip = 'hover_breath_in'; O.t = 1.0 + (t / 0.55) * 1.15; }
        else if (breathing) { O.clip = 'hover_breath_in'; O.t = 2.15; O.clip2 = 'hover_breath_hold'; O.t2 = (t - 0.55) * 1.3; O.mix = Math.min(1, (t - 0.55) / 0.12); }
        else { O.clip = 'hover_breath_hold'; O.t = 1.2 * 1.3; O.clip2 = 'hover_breath_out'; O.t2 = (t - 1.75) * 2.2; O.mix = Math.min(1, (t - 1.75) / 0.1); }
        O.k = k; O.face = fa; O.pitch = breathing ? -0.12 : 0.1; O.alpha = Math.min(1, t / 0.25) * out; O.heat = breathing ? 1 : 0.55; O.at = e.at;
        spr(rd, SHAPES.glow, a.x + dx, a.y + dy - k * 0.25, k * 1.6, k * 1.3, 0, [1, 0.35, 0.05, 0.4 * O.alpha], 1);
        if (drawSpectre(rd, a.x + dx, a.y + dy, O)) { const m = e.at.mouth; if (m) { e.m = [dx + m[0], dy + m[1]]; if (breathing) spr(rd, SHAPES.glow, a.x + e.m[0], a.y + e.m[1], 60 + Math.sin(t * 30) * 10, 60, 0, [1, 0.9, 0.5, 0.9 * out], 1); } light(a.x + dx, a.y + dy - k * 0.2, 420, [1, 0.4, 0.1], 0.6 * O.alpha); return; }
        e.m = null; const [x, y] = org(), al = Math.min(1, e.t * 3, (2.2 - e.t) * 3); spr(rd, SHAPES.glow, x, y, 260, 200, 0, [1, 0.35, 0.05, 0.5 * al], 1); spr(rd, SHAPES.cone, x - fa * 30, y, 190, 130, fa > 0 ? 0.42 : Math.PI - 0.42, [1, 0.55, 0.15, 0.85 * al], 1); spr(rd, SHAPES.dot, x - fa * 10, y - 18, 14, 9, 0, [1, 1, 0.6, al], 1); spr(rd, SHAPES.slash, x - fa * 60, y - 30, 150, 150, fa > 0 ? 2.4 : 0.74, [1, 0.4, 0.1, 0.6 * al], 1); light(x, y, 380, [1, 0.4, 0.1], 0.6 * al); };
      e.back = true; G.effects.push(e); after(2.2, () => { s.n = 0; });
    },
    draw(rd, a, s) { const f = s.n / 100, open = 0.14 + 0.86 * f, bx = a.x - a.face * 10, by = a.cy - 20, c = [1, 0.35 + 0.3 * f, 0.1]; if (!a._w3ok) for (const side of [-1, 1]) spr(rd, SHAPES.slash, bx - a.face * 22 * open + side * 4, by - 14 * open, 70 * open, 90 * open, a.face > 0 ? Math.PI - 0.5 * side * open : 0.5 * side * open, [c[0], c[1], c[2], 0.35 + 0.4 * f], 1); if (f > 0.25 && G.frame % 9 === 0 && seen(a)) G.parts.add({ shape: 'dot', x: bx + rnd(-20, 20), y: by - rnd(0, 40), vy: -rnd(30, 80), life: 0.6, size: 3, col: [1, 0.6, 0.2], flick: 0.5 }); spr(rd, SHAPES.glow, a.x, a.cy - 6, 24 + 20 * f, 24 + 20 * f, 0, [1, 0.3, 0.1, 0.3 + 0.4 * f * (0.7 + 0.3 * Math.sin(G.time * 6))], 1); } },
  // ---- Gunner: Bombing Run
  gunner: { max: 10, init: () => { preloadGunner3D(); return { locks: [] }; },
    hit(a, s, t) { if (s.busy || s.locks.includes(t) || s.n >= 10) return; s.locks.push(t); s.n++; },
    upd(a, s) { for (let i = s.locks.length - 1; i >= 0; i--) { const l = s.locks[i]; if (l.dead || Math.abs(l.x - a.x) > 13 * TILE) s.locks.splice(i, 1); } if (s.n >= 10 && !s.busy && s.poll <= 0) { s.poll = 0.3; if (s.locks.length || near(a, a.x, a.cy, 9).length) this.fire(a, s); } },
    fire(a, s) {
      const tg = s.locks.slice(0, 8); for (const o of near(a, a.x, a.cy, 9).sort((p, q) => Math.abs(p.x - a.x) - Math.abs(q.x - a.x))) if (tg.length < 8 && !tg.includes(o)) tg.push(o);
      if (!tg.length) return; s.n = 0; s.locks.length = 0; s.busy = 2.6; word(a, 'BOMBING RUN', '#ff9040'); const T = tag('Bombing Run');
      const cx = tg.reduce((q, o) => q + o.x, 0) / tg.length, f = a.face, x0 = cx - f * 14 * TILE, sp = 16 * TILE, e = { t: 0, x: x0, dropped: new Set() }, top = () => G.cam.y + 90;
      e.upd = (dt) => { e.t += dt; e.x = x0 + f * sp * e.t; for (const o of tg) { if (e.dropped.has(o) || (o.x - e.x) * f > 0) continue; e.dropped.add(o); const bx = o.x, by = floorY(o.x, o.y); drop({ owner: a, shape: 'bomb', x: bx, y: by - 26, dx: f * 60, h: Math.max(160, by - top() - 40), dur: 0.5, w: 30, hh: 36, spin: 6, onLand: () => { blast({ owner: a, x: o.dead ? bx : o.x, y: by - 30, r: 1.6 * TILE, dmg: sd(a, 4.5), el: 'fire', hopts: { sig: true, burn: true, kb: 0.8 }, big: true, ...T, fx: 'bomb' }); jolt(a, 9, 0.03); } }); } return e.t < 28 * TILE / sp; };
      e.draw = (rd) => {      // Velscour's biplane in 3D (gfx/machines3d.js): it swoops in, levels out over the targets and climbs away rocking its wings
        const u = e.t / (28 * TILE / sp), y = top() + 70 * (2 * u - 1) * (2 * u - 1), pitch = -Math.atan(280 * (2 * u - 1) / (28 * TILE)) * 1.6, roll = Math.sin(e.t * 5) * 0.16 + (u > 0.7 ? (u - 0.7) * 1.6 : 0);
        spr(rd, SHAPES.shadow, e.x, floorY(e.x, a.y) - 2, 150, 20, 0, [1, 1, 1, 0.5], 0);
        if (drawBiplane(rd, e.x, y, { face: f, pitch, roll, t: e.t, k: 1.15 })) return;
        if (f < 0) rd.affine(SHAPES.plane, [-1, 0, 0, 1, e.x, y], -95, -47, 190, 95, [1, 1, 1, 1], null, 0); else spr(rd, SHAPES.plane, e.x, y, 190, 95, 0, [1, 1, 1, 1], 0);
      };
      G.effects.push(e);
    },
    draw(rd, a, s) { const t = G.time, [cx, cy] = head(a); for (const l of s.locks) if (!l.dead) spr(rd, SHAPES.reticle, l.x, l.cy, 46, 46, t * 2, [1, 0.25, 0.2, 0.85], 1); spr(rd, SHAPES.ring, cx, cy, 34, 34, 0, [0.3, 1, 0.4, 0.6], 1); seg(rd, cx, cy, cx + Math.cos(t * 4) * 14, cy + Math.sin(t * 4) * 14, 3, [0.4, 1, 0.5], 0.9); for (let i = 0; i < 10; i++) rd.rect(cx - 20 + i * 4, cy + 20, 3, 3, i < s.n ? [1, 0.3, 0.25, 1] : [0.2, 0.3, 0.22, 0.7]); } },
  // ---- Monk: Inner Harmony
  monk: { max: 7,
    cast(a, s, sk) { if (sk.m.free && (s.basic = (s.basic || 0) + 1) % 2) return; s.n = Math.min(7, s.n + 1); if (s.n >= 7) this.fire(a, s); },
    kill(a, s, t) { if (worth(t)) { s.n = Math.min(7, s.n + 1); if (s.n >= 7) this.fire(a, s); } },
    fire(a, s) { s.n = 0; const t = crowd(a, 7, 2.4) || toughest(a, 7), x = t ? t.x : a.x, y = t ? t.cy : a.cy, T = tag('Palm of Enlightenment'); word(a, 'PALM OF ENLIGHTENMENT', '#ffe080'); flashFx({ shape: 'thrust', x: (a.x + x) / 2, y: a.cy - 10, w: Math.abs(x - a.x) + 60, h: 46, flip: x < a.x, col: GOLD, dur: 0.25 }); blast({ owner: a, x, y, r: 3.6 * TILE, ry: 3.6 * TILE * 0.6, dmg: sd(a, 5.2), el: 'holy', hopts: { sig: true, stun: 0.9, kb: 1.4 }, big: true, max: 16, ult: true, ...T, fx: 'palm' }); heal(a, a.maxHp * 0.2); jolt(a, 12, 0.06); },
    draw(rd, a, s) { ringPips(rd, a, s.n, 7, GOLD, 'dot', 8, 22, 1.5, s.n >= 7); } },
  // ---- Rogue: Bloodletting (Combo Points spent)
  rogue: { max: 15,
    spend(a, s, cp) { s.n = Math.min(15, s.n + cp); },
    upd(a, s) { if (s.n >= 15 && !s.busy && s.poll <= 0) { s.poll = 0.3; if (near(a, a.x, a.cy, 8).length) this.fire(a, s); } },
    fire(a, s) {
      const q = toughest(a, 8), T = tag('Deathmark'), red = hex('#ff2a3c'); if (!q) return; s.n = 0; s.busy = 1; word(a, 'DEATHMARK', '#ff4050');
      drop({ owner: a, shape: 'blade', x: q.x, y: q.cy, dx: -a.face * 90, h: 480, dur: 0.5, w: 60, hh: 240, model: (rd, x, y, rot, hh) => drawWeapon3D(rd, own(a), a.cls, x, y, { ang: rot - Math.PI / 2, len: hh, at: 'mid', tilt: 0.2, glow: [red[0] * 0.25, red[1] * 0.25, red[2] * 0.25] }), col: [1, 0.75, 0.75], glow: red, trail: 'blood', onLand: () => { if (!q.dead) shit(a, q, 6, 'blood', { bleed: true, cut: true }); blast({ owner: a, x: q.x, y: q.cy, r: TILE, dmg: () => ({ amount: 0 }), el: 'blood', hopts: { sig: true }, big: true, max: 0, ...T }); jolt(a, 12, 0.07); } });
      near(a, a.x, a.cy, 8).filter(o => o !== q).slice(0, 12).forEach((o, i) => spike({ x: o.x, y: o.y, delay: 0.12 + 0.05 * i, col: red, onLand: () => { if (!o.dead) shit(a, o, 3, 'blood', { bleed: true, cut: true }); } }));
    },
    draw(rd, a, s) { const [cx, cy] = head(a), f = s.n / 15, cp = a.cp || 0; if (!drawWeapon3D(rd, own(a), a.cls, cx, cy, { ang: 0, len: 46, at: 'mid', tilt: 0.3, alpha: 0.9 })) spr(rd, SHAPES.blade, cx, cy, 9, 46, Math.PI / 2, [0.4, 0.4, 0.46, 0.8], 0); if (f > 0) rd.rect(cx - 23, cy - 1.5, 46 * f, 3, [1, 0.16, 0.24, 0.95]); for (let i = 0; i < 5; i++) spr(rd, SHAPES.dot, cx - 16 + i * 8, cy + 12, 6, 6, 0, i < cp ? [1, 0.25, 0.3, 1] : [0.3, 0.26, 0.28, 0.7], i < cp ? 1 : 0); } },
  // ---- Ninja: Zanshin
  ninja: { max: 16, init: () => ({ marks: new Map() }),
    hit(a, s, t, o) { if (s.busy || !(o.cut || o.melee) || s.n >= 16) return; const m = s.marks.get(t) || 0; if (m >= 4) return; s.marks.set(t, m + 1); s.n++; if (s.n >= 16) this.fire(a, s); },
    upd(a, s) { for (const [t] of s.marks) if (t.dead || t.remove) s.marks.delete(t); },
    fire(a, s) {
      const marks = [...s.marks]; s.busy = 0.9; word(a, 'ZANSHIN', '#80f0ff'); a.useT = Math.max(a.useT, 0.3);
      after(0.28, () => { for (const [t, m] of marks) { if (t.dead) continue; shit(a, t, 1.4 + 0.65 * m, 'phys', { bleed: true, cut: true }); for (let i = 0; i < m; i++) flashFx({ shape: 'thrust', x: t.x, y: t.cy + rnd(-20, 20), w: 140 + 24 * i, h: 14, rot: rnd(-0.9, 0.9), col: [0.6, 0.95, 1], dur: 0.22 + i * 0.035 }); katanaCut(a, t); } s.marks.clear(); s.n = 0; jolt(a, 9, 0.07); }, a);
    },
    draw(rd, a, s) { preloadWeapon3D(own(a), a.cls); const [cx, cy] = head(a), cy0 = cy; for (let i = 0; i < 16; i++) { const x = cx - 26 + i * 3 + (i >> 2) * 2, on = i < s.n; seg(rd, x, cy0 + 6, x + 3, cy0 - 6, 2, on ? [0.5, 0.95, 1] : DIM, on ? 1 : 0.5, 'ribbon', on ? 1 : 0); } const pu = 0.6 + 0.4 * Math.sin(G.time * 8); for (const [t, m] of s.marks) { if (t.dead) continue; for (let i = 0; i < m; i++) { const ang = (i * 1.9 + t.uid) % 3 - 1.5; seg(rd, t.x - Math.cos(ang) * 16, t.cy - 6 - Math.sin(ang) * 16, t.x + Math.cos(ang) * 16, t.cy - 6 + Math.sin(ang) * 16, 3, [0.5, 0.95, 1], pu); } } } },
  // ---- Bard: the measure (cast() composes; see above)
  bard: { max: 4, init: () => ({ notes: [], beats: 0, key: 'treble', harmony: 0, harmonyT: 0, idle: 0, flash: 0, discord: 0, play: null }),
    cast(a, s, sk, target, rank) { compose(a, s, sk, rank); bardCastFx(a, sk, rank, target); s.n = s.beats; },
    upd(a, s, dt) {
      s.flash = Math.max(0, s.flash - dt * 2); s.discord = Math.max(0, s.discord - dt * 2.5);
      if (s.harmony && (s.harmonyT -= dt) <= 0) s.harmony = 0;
      if (s.play && (s.play.t += dt) >= s.play.end) s.play = null;
      if (s.notes.length && (s.idle += dt) > 6) { s.notes.length = 0; s.beats = 0; }
      s.n = s.beats;
    },
    draw(rd, a, s) {
      const [cx, cy0] = head(a), W = 92, Hh = 24, x0 = cx - W / 2 + (s.discord ? Math.sin(G.time * 60) * 3 * s.discord : 0), cy = cy0 - 6, P = s.play, notes = P ? P.notes : s.notes, col = s.discord > 0 ? [1, 0.4, 0.4] : NOTE_TIERS[Math.min(4, s.harmony)], k = 0.75 + 0.25 * s.flash;
      rd.rect(x0 - 3, cy - Hh / 2 - 3, W + 6, Hh + 6, [0.03, 0.02, 0.06, 0.5]);
      if (s.flash > 0) spr(rd, SHAPES.glow, cx, cy, W * 1.6, Hh * 3, 0, [col[0], col[1], col[2], 0.5 * s.flash], 1);
      spr(rd, SHAPES.staff, x0 + W / 2, cy, W, Hh, 0, [col[0], col[1], col[2], k], 0);
      spr(rd, SHAPES.n_bar, x0, cy, 3, Hh, 0, [1, 1, 1, 0.9], 0); spr(rd, SHAPES.n_bar, x0 + W, cy, 3, Hh, 0, [1, 1, 1, 0.9], 0);
      spr(rd, SHAPES[(P ? P.clef : s.key) === 'bass' ? 'n_bass' : 'n_treble'], x0 + 9, cy, 22, 30, 0, [1, 1, 1, 1], 0);
      for (const n of notes) { const nx = x0 + 24 + n.at / MEASURE * (W - 30), gone = P && P.clef !== 'bass' && P.t >= n.at * SPB; if (gone) continue; const c = NOTE_TIERS[Math.min(4, n.tier)], ny = cy + 3 - ((n.pitch ?? 4) % 7) * 1.6; spr(rd, SHAPES['n_' + gl(n.g)] || SHAPES.n_q, nx, ny - 4, 20, 20, 0, [c[0] * 0.5 + 0.5, c[1] * 0.5 + 0.5, c[2] * 0.5 + 0.5, 1], 0); }
      if (P && P.t < P.lock) { const px = x0 + 24 + P.t / (MEASURE * SPB) * (W - 30); rd.rect(px, cy - Hh / 2 - 2, 1.5, Hh + 4, [1, 1, 1, 0.9]); }
      for (let i = 0; i < s.harmony; i++) spr(rd, SHAPES.mote, x0 + W - 6 - i * 9, cy - Hh / 2 - 9, 9, 9, 0, [1, 0.86, 0.4, 1], 1);
    } },
};

// ===================================================================== plumbing
export const sigOn = (a) => !!a && a.kind === 'hero' && (a.isPlayer || a.inParty) && !!SIG[a.cls] && G.map && G.map.def.kind !== 'town';
function st(a) {
  const D = SIG[a.cls];
  if (!a.sig) a.sig = { n: 0, gap: 0, busy: 0, poll: 0, ...(D.init ? D.init() : {}) };
  if (!a._sigFx || !G.effects.includes(a._sigFx)) {
    const e = { chk: 1 };
    e.upd = (dt) => { if ((e.chk -= dt) <= 0) { e.chk = 1; if (a.remove || !G.actors.includes(a) || !sigOn(a)) { if (a.cls === 'slime_lord') a.scale = 1; e.off = true; return false; } } const s = a.sig; s.gap -= dt; s.poll -= dt; s.busy = Math.max(0, s.busy - dt); if (!a.dead && D.upd) D.upd(a, s, dt); return true; };
    e.draw = (rd) => { if (a.dead || !seen(a) || (a.spawnT > 0)) return; const k0 = rd.addK; rd.addK = 1; try { D.draw(rd, a, a.sig); } finally { rd.addK = k0; } };
    a._sigFx = e; G.effects.push(e);
    // what a calling wears BEHIND its hero (the Dragoon's wings of lances) is drawn in the layer under the actors
    if (D.back) G.effects.push({ back: true, upd: () => !e.off && a._sigFx === e, draw(rd) { if (a.dead || !seen(a) || (a.spawnT > 0)) return; const k0 = rd.addK; rd.addK = 1; try { D.back(rd, a, a.sig); } finally { rd.addK = k0; } } });
  }
  return a.sig;
}
/** A skill was cast (after its kind ran). */
export function sigCast(a, sk, target, rank) { if (!sigOn(a)) return; const s = st(a), D = SIG[a.cls]; if (D.cast) D.cast(a, s, sk, target, rank); }
/** A blow landed (not a DoT tick, not a signature's own hit). src may be a summon: its owner's signature counts it. */
export function sigHit(src, tgt, amt, opts) {
  const a = src && (src.owner || src); if (!sigOn(a) || tgt.kind !== 'mob') return; const s = st(a), D = SIG[a.cls];
  if (D.hit) D.hit(a, s, tgt, opts); if (D.hitSk) D.hitSk(a, s, tgt, opts, a._castSk);
}
export function sigKill(a, tgt) { if (!sigOn(a) || tgt.kind !== 'mob') return; const s = st(a), D = SIG[a.cls]; if (D.kill) D.kill(a, s, tgt); }
export function sigHurt(a, amt) { if (!sigOn(a)) return; const D = SIG[a.cls]; if (D.hurt) D.hurt(a, st(a), amt); }
/** The Rogue spent Combo Points on a finisher. */
export function sigSpend(a, cp) { if (!sigOn(a) || a.cls !== 'rogue') return; SIG.rogue.spend(a, st(a), cp); }
/** Show the gauge from the first frame of a fight (called when a hero casts anything at all). */
export const sigWake = (a) => { if (sigOn(a)) st(a); };
