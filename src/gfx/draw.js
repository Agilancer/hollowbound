// Drawing actors. The art has no animation frames, so every motion is a transform of the
// one image: walk bob and rock, squash and stretch on jumps and landings, a lunge for
// attacks, a lift and lean-back for casts, recoil when hurt, a topple on death.
import { G, clamp } from '../state.js';
import { SHAPES } from './fx.js';
import { light, pixelShapes } from './light.js';
import { heroSprite, slimeFrame, peopleFrame, sheetPose, shownOf } from './sprites.js';
import { drawKatana } from './ninjagear.js';
import { dropTo } from '../game/body.js';
import { rarityColor } from '../game/items.js';
import { drawBeastActor, drawHeroBack, outlineOf } from './beasts3d.js';
import { drawTurretActor } from './machines3d.js';
import { drawRuneWeaponActor } from './runeblade3d.js';
import { drawLancerBanner } from './lancerbanner.js';
import { blingBack, blingFront } from './bling.js';
import { dollTurn, dollCos, PITCH } from './doll.js';

const M = [1, 0, 0, 1, 0, 0], TINT = [1, 1, 1, 1], FL = [1, 1, 1, 0];
const sstep = (t) => t * t * (3 - 2 * t);
const BP = { lift: 0, rot: 0, k: 1, tint: TINT };      // (gfx/lancerbanner.js)
const OT = [1, 1, 1, 1], OF = [0, 0, 0, 1], KAT = {};
const OX = [1, 0.7, 0, -0.7, -1, -0.7, 0, 0.7], OY = [0, 0.7, 1, 0.7, 0, -0.7, -1, -0.7];
const GH_N = 6, GH_EVERY = 0.03, GH_LIFE = 0.2, GT = [1, 1, 1, 1], GF = [1, 1, 1, 0.85];
/** Afterimages while a.ghostUntil is ahead of the clock (dashes, leaps): copies of this frame's transform,
 *  replayed as fading silhouettes in a.ghostCol behind the actor. */
function ghosts(rd, a, r, sp) {
  const now = G.time, live = (a.ghostUntil || 0) > now;
  if (!a._gh) { if (!live) return; a._gh = []; for (let i = 0; i < GH_N; i++) a._gh.push({ m: [0, 0, 0, 0, 0, 0], t: -9, r: null }); a._ghI = 0; a._ghT = -9; }
  if (live && now - a._ghT >= GH_EVERY) { const g = a._gh[a._ghI]; a._ghI = (a._ghI + 1) % GH_N; a._ghT = now; for (let k = 0; k < 6; k++) g.m[k] = M[k]; g.t = now; g.r = r; }
  const c = a.ghostCol || [0.6, 0.8, 1];
  GF[0] = c[0]; GF[1] = c[1]; GF[2] = c[2];
  for (const g of a._gh) { const age = now - g.t; if (age > GH_LIFE || !g.r || age < 0.012) continue; GT[3] = (1 - age / GH_LIFE) * 0.6; rd.affine(g.r, g.m, -sp.ax, -sp.ay, sp.w, sp.h, GT, GF, 0.55); }
}

export function drawShadow(rd, a) {
  const b = a.body; let gy = b.y + b.sy;
  if (!b.plat) { const p = dropTo(G.map.geo, b.x, b.y); if (!p) return; gy = p.y; }
  // a hard two-tone ellipse centred on the walk line, where it runs between the near and the far foot (gfx/light.js pixelShapes)
  const d = Math.min(1, (gy - b.y) / 260), w = Math.max(30, a.w * 1.3) * (1 - d * 0.5), h = Math.max(8, w * 0.24);
  rd.quad(pixelShapes().shadow, b.x - w / 2, gy + 1 - h / 2, w, h, [1, 1, 1, (a.alpha) * (1 - d * 0.6)]);
}

export function drawActor(rd, a, light) {
  if (a.kind === 'summon' && (drawBeastActor(rd, a, light) || drawTurretActor(rd, a, light) || drawRuneWeaponActor(rd, a, light))) return;      // a live 3D model (gfx/beasts3d.js); false = its painted sprite, below
  let sp = a.sprite;
  if (a.kind === 'hero') sp = heroSprite(a);
  if (!sp) return;
  if (sp.g && sp.g.done && sp.ay !== sp.g.ay) sp.ay = sp.g.ay;      // (feet on the ground: the anchor measured from the sprite's own soles, sprites.js)
  let r = sp.r;
  const b = a.body, t = a.animT, moving = Math.abs(b.vx) > 20 && b.plat;
  if (sp.slime) { r = slimeFrame(sp, a.dead ? 'die' : a.hurtT > 0.3 ? 'hurt' : a.lunge > 0.2 ? 'attack' : moving ? 'walk' : 'idle', a.dead ? Math.min(0.55, a.deadT) : t); }
  else if (sp.people) r = peopleFrame(sp, a.dead ? 'dead' : a.emote && a.emoteT > 0 ? a.emote : 'idle');
  else if (sp.sheet) r = sheetPose(sp, a.emote && a.emoteT > 0 ? a.emote : sp.idle[Math.floor(Math.abs(t / 7 + (a.x || 0) * 0.01)) % sp.idle.length]);   // painted poses: what he's saying, else a slow idle cycle
  if (!r || r.layer < 0) return;
  // f = the way it faces (leans, lunges and recoils go by it), art = the way its picture was painted
  const f = b.face < 0 ? -1 : 1, art = sp.faceL ? -1 : 1, hero = a.kind === 'hero', S = a._an || (a._an = { lean: 0, wd: 0 });
  const dtA = clamp(G.time - (S.last ?? G.time), 0, 0.05), phi = dollTurn(S, f, G.time), fc = dollCos(phi), fs = Math.sin(phi);
  // lean (a shear: the feet stay where they stand, the head goes) is in world terms, + = toward +x; rot turns the whole figure about its feet
  let k = sp.k * (a.scale || 1), sx = 1, sy = 1, rot = 0, lift = 0, ox = 0, lean = 0;
  const v01 = Math.min(1.5, Math.abs(b.vx) / 215), run = 11 * Math.min(1.5, v01 + 0.35), hop = a.def && a.def.hop;
  // the body leans into its walk and straightens as it stops, a beat behind the feet
  S.lean += ((moving && !hop ? 0.085 * Math.min(1.3, v01) * Math.sign(b.vx) : 0) - S.lean) * Math.min(1, dtA * 13);
  // the tell: a creature rears back to its peak at 70% of the wind-up and holds there, trembling, till the blow (game/mobplay.js)
  const wu = a.windup > 0 ? (a.windup0 ? Math.min(1, (1 - a.windup / a.windup0) / 0.7) : 1) : 0;
  S.wd += (wu - S.wd) * Math.min(1, dtA * (a.windup > 0 ? 22 : 30));
  if (b.rope) {
    // hand over hand: the pose goes by the height climbed, so it holds still when the climber does
    const ph = a.y * 0.085, cl = Math.sin(ph), pull = Math.abs(cl);
    rot = cl * 0.05 + Math.sin(t * 1.7) * 0.012; lean = cl * 0.055; lift = pull * 3.5;
    sy = 0.985 + pull * 0.05; sx = 0.955 - pull * 0.02;
  }
  else if (b.fly) { lift = Math.sin(t * 3) * 5; sy = 1 + Math.sin(t * 6) * 0.03; sx = 1 - Math.sin(t * 6) * 0.015; rot = clamp(b.vx / 900, -0.1, 0.1); lean = clamp(b.vx / 1400, -0.07, 0.07); }
  else if (!b.plat) {
    // a jump: long and thin on the way up, gathered at the top, long again coming down with the legs leading
    const v = clamp(b.vy / 900, -1, 1), av = Math.abs(v), top = 1 - av, hm = clamp(b.vx / 260, -1, 1);
    sy = 1 + av * 0.115 - top * 0.04; sx = 1 - av * 0.075 + top * 0.035;
    rot = (v < 0 ? 0.075 : -0.05) * hm; lean = (v < 0 ? 0.1 : -0.075) * hm * (0.35 + 0.65 * av);
  }
  else if (moving) {
    if (hop) { const h = Math.abs(Math.sin(t * 7)); lift = h * 10; sy = 1 + (h - 0.5) * 0.24; sx = 1 - (h - 0.5) * 0.18; }
    else { const st = Math.sin(t * run * 2) * 0.045; lift = Math.abs(Math.sin(t * run)) * (hero ? 4.6 : 3); sy = 1 + st; sx = 1 - 0.6 * st; rot = Math.sin(t * run) * 0.035 * f + 0.015 * Math.sign(b.vx); }
  } else { const br = Math.sin(t * 2.1); sy = 1 + 0.014 * br; sx = 1 - 0.007 * br; lean = Math.sin(t * 1.15) * 0.008; }
  if (b.plat) lean += S.lean;
  if (a.squash) { sy *= 1 + a.squash; sx *= 1 - a.squash * 0.7; }
  if (S.wd > 0.01 && a.kind === 'mob') { const w = S.wd; lean -= f * w * 0.13; ox -= f * w * 6; sy *= 1 + w * 0.05; sx *= 1 - w * 0.025; if (w > 0.98) ox += Math.sin(t * 70) * 1.2; }      // rearing back before the blow, the hold at the top
  if (a.recoverT > 0 && a.kind === 'mob') { const r = Math.min(1, a.recoverT * 3); sy *= 1 - 0.07 * r; sx *= 1 + 0.04 * r; lean -= f * 0.05 * r; }      // the slump after it (the opening)
  if (a.sniffK > 0) { const k = a.sniffK; lean += f * 0.2 * k; sy *= 1 - 0.07 * k; ox += f * 4 * k; }      // nose to the ground
  if (a.lunge > 0) {      // the blow: thrown forward from planted feet, then a small settle back past upright
    const L = Math.min(1, a.lunge), st = Math.pow(L, 1.5) * Math.cos((1 - L) * 2.83);
    ox += f * st * 17; lean += f * st * 0.2; rot += f * st * 0.06; sx *= 1 + st * 0.07; sy *= 1 - st * 0.06;
  }
  if (a.castT > 0) { const c = a.castT, up = Math.sin(c * Math.PI); lift += up * 9; lean -= f * c * 0.1; rot -= f * c * 0.04; ox -= f * c * c * 5; sy *= 1 + up * 0.06; sx *= 1 - up * 0.03; }      // the kick of a spell let go: back, up, and down again
  if (a.hurtT > 0) { const h = a.hurtT; rot -= f * h * 0.1; lean -= f * h * 0.16; ox -= f * h * 7; sy *= 1 - h * 0.05; sx *= 1 + h * 0.04; }
  if (a.status.stun > 0) { rot += Math.sin(t * 22) * 0.04; lean += Math.sin(t * 22 + 1) * 0.03; }
  if (a.dodgeT > 0) { const u = Math.sin(Math.min(1, a.dodgeT / 0.3) * Math.PI), d = a.dodgeDir || f; sy *= 1 - u * 0.2; sx *= 1 + u * 0.07; lean += d * u * 0.34; ox += d * u * 5; }      // the roll: low and thrown forward
  if (a.kind === 'mob' || a.restK > 0) {      // creature life (game/mobplay.js): asleep, stone, a bone heap, half under the floor, thrown; a hero resting (folk.js)
    if (a.stoneK > 0) { const k = a.stoneK; sy = 1 + (sy - 1) * (1 - k); sx = 1 + (sx - 1) * (1 - k); lean *= 1 - k; rot *= 1 - k; lift *= 1 - k; }      // a statue does not breathe
    const zz = Math.max(a.sleepK || 0, a.restK || 0);
    if (zz > 0) { const br = Math.sin(t * 1.25), cu = a.kind === 'mob' ? 0.27 : 0.15; sy *= 1 - cu * zz + 0.035 * zz * br; sx *= 1 + cu * 0.45 * zz - 0.012 * zz * br; lean += f * 0.09 * zz; rot -= f * 0.06 * zz; }      // curled low, slow deep breaths
    if (a.downK > 0) { const k = sstep(Math.min(1, a.downK)); rot = rot * (1 - k) - f * (Math.PI / 2) * k + Math.sin(t * 30) * 0.03 * (a.downShake || 0); sx *= 1 - 0.5 * k; sy *= 1 - 0.18 * k; }      // flat on the floor, a low heap
    if (a.burrowK > 0) { const k = Math.min(1, a.burrowK); sy *= Math.max(0.03, 1 - k); sx *= 1 + 0.3 * Math.sin(k * Math.PI); lean *= 1 - k; }      // sinking into (or rising out of) the floor: squashed into its feet
    if (a.tumble) rot += a.tumble;
    if (a.peekK > 0) { ox -= f * a.peekK * 6; lean -= f * a.peekK * 0.12; }      // a flinch back from a feint
  }
  if (a.spin) sx *= Math.cos(a.spin * 9);
  if (a.spawnT > 0) { const u = 1 - a.spawnT / 0.3, q = u - 1; k *= Math.max(0, 1 + 2.4 * q * q * q + 1.4 * q * q); }      // pops in a touch too big, then settles
  if (a.scaleK > 1) { sy *= a.scaleK; sx *= 2 - a.scaleK; }      // (springing up from a heap of bones, a size too tall)
  let alpha = a.alpha;
  if (a.dead) {
    const u = Math.min(1, a.deadT * 2.4); lean *= 1 - u;
    if (hero) { rot = -f * sstep(u) * 1.45; lift = 6 * u; alpha *= a.deadT > 4 ? Math.max(0, 1 - (a.deadT - 4)) : 1; }
    else if (!sp.slime) { rot = -f * sstep(u) * 1.3; sy *= 1 - u * 0.25; alpha *= Math.max(0, 1 - Math.max(0, a.deadT - 0.5) * 1.8); }
    else alpha *= Math.max(0, 1 - Math.max(0, a.deadT - 0.4) * 2.5);
  }
  if (b.plat && !a.dead) lift += fs * fs * 3;          // a card turning on its foot lifts a hair
  lift -= b.sy;                                        // a stair step still being eased out (game/body.js)
  const blink = a.inv > 0 && hero && !a.dead && a.hurtInv && Math.floor(t * 10) % 2 === 0;      // hurt: a white blink at 10 Hz, never see-through
  // scale (the card's turn in its x), the skew of a card seen from above mid-turn, the lean, then the rotation
  const c = Math.cos(rot), s = Math.sin(rot), kx = art * fc * sx * k, ky = sy * k, sk = fs * PITCH * sx * k;
  const a11 = kx - lean * sk, a12 = -lean * ky;
  M[0] = c * a11 - s * sk; M[1] = s * a11 + c * sk; M[2] = c * a12 - s * ky; M[3] = s * a12 + c * ky; M[4] = b.x + ox; M[5] = b.y - lift;
  // a creature laid down (a heap of bones, a death) turns about its feet: lift it so the art lies on the floor, not through it
  const lay = a.kind === 'mob' && !sp.slime ? Math.max(Math.min(1, a.downK || 0), a.dead ? Math.min(1, a.deadT * 2.4) : 0) : 0;
  if (lay > 0) { let lo = 0; const X0 = -sp.ax, X1 = sp.w - sp.ax, Y0 = -sp.ay, Y1 = sp.h - sp.ay; lo = Math.max(M[1] * X0 + M[3] * Y0, M[1] * X1 + M[3] * Y0, M[1] * X0 + M[3] * Y1, M[1] * X1 + M[3] * Y1, 0); M[5] -= lo * 0.72 * lay; }
  if (a.kind === 'mob') a._head = M[5] + Math.min(M[1] * -sp.ax + M[3] * -sp.ay, M[1] * (sp.w - sp.ax) + M[3] * -sp.ay) * 0.92;      // (the drawn top, for the thought over its head)
  const fz = a.status.freeze > 0, dk = (a.dead && a.kind === 'mob' ? 0.55 : 1) * (1 - 0.2 * fs * fs), stn = a.stoneK || 0;      // (a card turning away from the light dims)
  TINT[0] = light[0] * dk * (fz ? 0.6 : 1); TINT[1] = light[1] * dk * (fz ? 0.85 : 1); TINT[2] = light[2] * dk * (fz ? 1.3 : 1); TINT[3] = alpha;
  if (stn > 0) { const g = (TINT[0] + TINT[1] + TINT[2]) / 3; for (let i = 0; i < 3; i++) TINT[i] = TINT[i] * (1 - stn * 0.75) + g * stn * 0.62 * (i === 2 ? 1.06 : 1); }      // stone grey
  if (a.aura) {   // transform buffs and elites wear a soft glow behind them
    const g = a.aura, gs = a.h * 1.7 * (1 + Math.sin(t * 4) * 0.05);
    rd.quad(SHAPES.glow, b.x - gs / 2, b.y - a.h * 0.5 - gs / 2 - lift, gs, gs, [g[0], g[1], g[2], 0.42 * alpha], null, 1);
  }
  let flash = null;
  if (a.flash > 0) { const hero = a.kind === 'hero', fc = hero ? null : a.flashCol;          // heroes flash a brief white, never a colour wash
    FL[0] = fc ? fc[0] : 1; FL[1] = fc ? fc[1] : 1; FL[2] = fc ? fc[2] : 1; FL[3] = hero ? Math.min(0.22, a.flash * 1.1) : a.boss ? Math.min(0.14, a.flash) : Math.min(fc ? 0.5 : 0.8, a.flash * (fc ? 1.1 : 1.9)); flash = FL; }
  if (blink && (!flash || FL[3] < 0.25)) { FL[0] = FL[1] = FL[2] = 1; FL[3] = 0.25; flash = FL; }
  if (!flash && fs * fs > 0.5) { FL[0] = 1; FL[1] = 0.97; FL[2] = 0.9; FL[3] = (fs * fs - 0.5) * 0.5; flash = FL; }      // edge-on: the pale of the card itself
  // outline: the same sprite as a flat silhouette, nudged eight ways behind the real one
  // monsters are outlined only once they matter: hunting you, or close by (grey: far beneath you; gold: elites and bosses)
  const P = G.player, mobOn = a.kind !== 'mob' || a.aggro || a.boss || (P && Math.abs(a.x - P.x) < 560 && Math.abs(a.y - P.y) < 400);
  if (G.settings.outlines && !a.dead && a.kind !== 'npc' && mobOn) {
    // a thin dark ink line with a breath of the side's colour (beasts3d.js outlineOf); the bright colour is a second, faint
    // rim kept for what matters: you, your target, elites and bosses, a duel foe, a monster winding up its blow
    const O = outlineOf(a), x0 = M[4], y0 = M[5], solid = alpha >= 0.99;
    if (O.rim && solid) { OT[3] = O.rimA * 0.55; OF[0] = O.rim[0]; OF[1] = O.rim[1]; OF[2] = O.rim[2];
      for (let i = 0; i < 8; i++) { M[4] = x0 + OX[i] * 2.1; M[5] = y0 + OY[i] * 2.1; rd.affine(r, M, -sp.ax, -sp.ay, sp.w, sp.h, OT, OF, 0); } }
    OT[3] = solid ? 0.9 : alpha * alpha * alpha * 0.45; OF[0] = O.ink[0]; OF[1] = O.ink[1]; OF[2] = O.ink[2];          // (8 stacked copies: a blinking body must not leave a solid silhouette)
    for (let i = 0; i < 8; i++) { M[4] = x0 + OX[i]; M[5] = y0 + OY[i]; rd.affine(r, M, -sp.ax, -sp.ay, sp.w, sp.h, OT, OF, 0); }
    M[4] = x0; M[5] = y0;
  }
  if (a.cls === 'dragon_knight' && a.kind === 'hero') drawHeroBack(rd, a, light, lift);      // her wings, in 3D, behind her
  if (a.cls === 'lancer' && a.kind === 'hero') { BP.lift = lift; BP.rot = rot; BP.k = k / sp.k; BP.tint = TINT; drawLancerBanner(rd, a, BP); }      // his war banner, in cloth, behind him
  if (a._gh || a.ghostUntil > G.time) ghosts(rd, a, r, sp);
  if (a.kind === 'hero') blingBack(rd, a, sp, M, lift);
  rd.affine(r, M, -sp.ax, -sp.ay, sp.w, sp.h, TINT, flash, 0);
  if (a.kind === 'hero') blingFront(rd, a, sp, M, lift);
  if (sp.live) { const KO = KAT; KO.light = light; KO.alpha = alpha; KO.ring = null; KO.rim = null;      // the Ninja's katana, live in 3D in his fist (gfx/ninjagear.js)
    if (G.settings.outlines && !a.dead) { const O = outlineOf(a); KO.ring = O.ink; KO.rim = O.rim; KO.rimA = O.rimA; }
    drawKatana(rd, a, (shownOf(a) || {}).weapon, sp, M, KO); }
  a._top = b.y - lift - a.h * (a.scale > 1 ? 1 : 1) - 6;     // where bars and bubbles sit
}

// Monster plates. A life bar for every monster hurt in the last seconds; a name only for the three that matter most
// (your target, then what hunts you, nearest first), twins standing together under one name ("x2"); elites and bosses
// always. Plates that would cover one another step upward. a._plateTop tells the damage numbers where the plate ends.
let PLT = null; const NAMED = new Map();
function plates() {
  if (PLT === G._tags && G._plates) return; PLT = G._tags; NAMED.clear(); G._plates = [];
  const P = G.player; if (!P) return; const c = [];
  for (const m of G.actors) if (m.kind === 'mob' && !m.dead && !m.boss && !m.elite && m.barT > 0) { m._pk = (m === P.target ? -1e6 : 0) + (m.aggro === P ? 0 : 400) + Math.abs(m.x - P.x) + Math.abs(m.y - P.y) * 2; c.push(m); }
  c.sort((a, b) => a._pk - b._pk);
  for (const m of c) { let twin = null; for (const n of NAMED.keys()) if (n.name === m.name && n.lvl === m.lvl && Math.abs(n.x - m.x) < 170 && Math.abs(n.y - m.y) < 50) { twin = n; break; }
    if (twin) NAMED.set(twin, NAMED.get(twin) + 1); else if (NAMED.size < 3) NAMED.set(m, 1); }
}
const plateHit = (PL, cx, cy, w, h) => PL.some(q => Math.abs(q[0] - cx) < (q[2] + w) / 2 + 3 && Math.abs(q[1] - cy) < (q[3] + h) / 2 + 1);

/** Name tags, guild tags, hp bars and chat bubbles: drawn after all bodies. */
export function drawOverlay(rd, a) {
  const T = G.text, b = a.body;
  if (a.dead && a.kind !== 'hero') return;
  if (a.kind === 'mob' && a.alpha < 0.05) return;      // (under the floor: game/mobplay.js)
  const top = (a._top ?? (b.y - a.h)) - (a.kind === 'mob' ? 8 : 4);
  if (a.glyph && a.glyphT > 0) drawGlyph(rd, a, top);
  if (a.kind === 'mob') {
    const big = a.boss || a.elite;
    if (a.barT > 0 || big) {
      plates(); const PL = G._plates;
      const w = big ? clamp(a.w * 1.1, 44, 150) : clamp(a.w * 0.85, 40, 110), f = clamp(a.hp / a.maxHp, 0, 1), x = b.x - w / 2; let y = top - 8;
      for (let k = 0; k < 4 && plateHit(PL, b.x, y + 2.5, w + 3, 8); k++) y -= 11;
      PL.push([b.x, y + 2.5, w + 3, 8]);
      rd.rect(x - 1.5, y - 1.5, w + 3, 8, [0, 0, 0, 0.75]); rd.rect(x, y, w * f, 5, a.elite ? [1, 0.72, 0.15, 1] : [0.86, 0.14, 0.12, 1]);
      let ptop = y - 2; const n = big ? 1 : NAMED.get(a);
      if (n && (G.settings.names || a.elite) && !(a.boss && G.bossFight)) {
        const e = T.tag('Lv.' + a.lvl + ' ' + a.name + (n > 1 ? '  x' + n : ''), a.elite ? '#ffc04a' : a.lvl > G.player.lvl + 4 ? '#ff7a6a' : '#e8e0d0');
        if (e) { let ty = y - 4 - e.h; for (let k = 0; k < 4 && plateHit(PL, b.x, ty + e.h / 2, e.w, e.h); k++) ty -= e.h + 2; PL.push([b.x, ty + e.h / 2, e.w, e.h]); T.draw(rd, e, b.x, ty, Math.min(1, a.barT + (big ? 1 : 0))); ptop = ty; }
      }
      a._plateTop = ptop; a._plateAt = G.time;
    }
  } else if (a.kind === 'hero') {
    const col = a.isPlayer ? '#ffe9a0' : a.inParty ? '#9fd0ff' : a.team === 2 ? '#ff8a7a' : a.fake && a.fake.bad ? '#e8d0d0' : '#ffffff';
    // strangers' names only close by, guild lines only for you and your party: the street stays readable;
    // in a boss fight only you keep a tag (the party frames name the rest), so tags never tower over the fight
    const P = G.player, dx = P ? Math.abs(b.x - P.x) : 0, mine = a.isPlayer || a.inParty || a.team === 2;
    if (!mine && dx > 420 || G.bossFight && !a.isPlayer) return overlaySay(rd, a, top);
    const under = mine ? [a.title || '', a.guild ? '<' + a.guild + '>' : ''].filter(Boolean).join('  ') : '';      // a title earned by a deed (game/deeds.js), then the guild
    const e = T.tag((a.fake && a.fake.lvl >= 100 ? 'Lv.' + a.fake.lvl + ' ' : '') + a.name, col, under, a.guild ? a.guildColor || '#c9b27a' : '#d9c48f'), na = mine ? 1 : Math.min(1, (420 - dx) / 120);
    let ty = b.y + b.sy + 11; if (e) { const tags = G._tags || (G._tags = []); for (let k = 0; k < 3; k++) { if (tags.some(q => Math.abs(q[0] - b.x) < (q[2] + e.w) / 2 && Math.abs(q[1] - ty) < 20)) ty += 22; else break; } tags.push([b.x, ty, e.w]); }
    T.draw(rd, e, b.x, ty, a.alpha * na);
    if (a.isPlayer) rd.quad(SHAPES.shard, b.x - 5, (a.cls === 'lancer' && a._banner && a._banner.slot && !a.dead ? b.y - 206 : a._top ?? b.y - a.h) - 20 + Math.sin(G.time * 4) * 2, 10, 14, [1, 0.85, 0.3, 0.9]);
    if (!a.isPlayer && (a.inParty || a.barT > 0 || a.team === 2) && !a.dead) {
      const w = 54, f = clamp(a.hp / a.maxHp, 0, 1), x = b.x - w / 2, y = top - 4;
      rd.rect(x - 1.5, y - 1.5, w + 3, 7, [0, 0, 0, 0.7]); rd.rect(x, y, w * f, 4, a.team === 2 ? [0.9, 0.2, 0.15, 1] : [0.25, 0.85, 0.35, 1]);
    }
  } else if (a.kind === 'npc') {
    { const e = T.tag(a.name, '#ffd98a', a.title || '', '#b8a888'); let ty = b.y + 11; if (e) { const tags = G._tags || (G._tags = []); for (let k = 0; k < 3; k++) { if (tags.some(q => Math.abs(q[0] - b.x) < (q[2] + e.w) / 2 && Math.abs(q[1] - ty) < 30)) ty += 34; else break; } tags.push([b.x, ty, e.w]); } T.draw(rd, e, b.x, ty); }
    if (a.mark) { const m = SHAPES[a.mark], bob = Math.sin(G.time * 3.2) * 4; rd.quad(SHAPES.glow, b.x - 30, top - 66 + bob, 60, 60, a.mark === 'book' ? [0.6, 0.6, 0.6, 0.25] : [1, 0.8, 0.2, 0.4], null, 1); rd.quad(m, b.x - 17, top - 62 + bob, 34, 34 * m.h / m.w); }
  } else if (a.kind === 'summon' && a.barT > 0) {
    const w = 40, f = clamp(a.hp / a.maxHp, 0, 1); rd.rect(b.x - w / 2, top - 4, w * f, 3, [0.3, 0.8, 0.9, 0.9]);
  }
  overlaySay(rd, a, top);
}
// what a creature (or a stranger) is thinking, over its head (game/mobplay.js glyph()): '!' it has seen you, '?' it lost you,
// 'z' asleep, '!!' running for its life, '+' a mender at work, '♪'... a glyph pops in a size too big and settles, then fades
const GLYPH = { '!': '#ff4a3a', '!!': '#ff6a3a', '?': '#c8d8ff', 'z': '#b8c8ff', 'Z': '#b8c8ff', '+': '#7dff8a', '...': '#e8e0d0', '<3': '#ff8aa8', '♪': '#ffe27a', 'o7': '#ffe9a0', 'gg': '#ffe9a0' };
function drawGlyph(rd, a, top) {
  if (a.say && a.sayT > 0) return;                                  // (a speech bubble has the space over the head)
  if (a._head != null && a.kind === 'mob') top = a._head;            // (over the head as it is drawn: low when it is curled up asleep)
  const ch = a.glyph, age = (a.glyphD || 1) - a.glyphT, k = Math.min(1, age / 0.16), pop = k < 1 ? 0.5 + k * 0.75 : 1.25 - Math.min(0.25, (age - 0.16) * 2.5);
  const sleepy = ch === 'z' || ch === 'Z', bob = sleepy ? -((age * 26) % 40) : Math.sin(age * 9) * 2, al = Math.min(1, a.glyphT * 4) * (sleepy ? 1 - ((age * 26) % 40) / 48 : 1);
  const e = G.text.word(ch, GLYPH[ch] || '#ffe9a0', ch.length > 1 && ch !== '!!' ? 20 : sleepy ? 26 : 38); if (!e) return;
  G.text.draw(rd, e, a.x + (sleepy ? 14 + Math.sin(age * 3) * 5 : 0), top - e.h * pop - 8 + bob - (a.kind === 'mob' && a.barT > 0 ? 14 : 0), al, pop);
}
// speech bubbles: NPCs, you and your party always; at most two strangers at once, and none crowding you mid-fight
function overlaySay(rd, a, top) {
  if (!a.say || a.boss && G.bossFight) return;            // (a boss's lines are the HUD's subtitle in a fight)
  const T = G.text, b = a.body;
  if (a.kind === 'hero' && a.fake && !a.inParty) { const P = G.player; if ((G._bub || 0) >= 2 || (G._fight && P && Math.abs(b.x - P.x) < 150)) return; G._bub = (G._bub || 0) + 1; }
  const e = T.bubble(a.say, a.sayKind);
  if (e) { const al = Math.min(1, a.sayT * 3); T.draw(rd, e, b.x, top - e.h - (a.kind === 'mob' ? 22 : 8), al, 1); }
}

/** A dropped item or coin pile. */
export function drawDrop(rd, d) {
  const bob = d.landed ? Math.sin(G.time * 3 + d.seed) * 3 : 0, al = d.t < 2 ? d.t / 2 : 1;
  if (d.kind === 'gold') {
    const n = d.amount > 200 ? 3 : d.amount > 40 ? 2 : 1; for (let i = 0; i < n; i++) rd.quad(SHAPES.coin, d.x - 8 + (i - (n - 1) / 2) * 9, d.y - 17 - bob - (i % 2) * 4, 16, 16, [1, 1, 1, al]);
    const tw = Math.sin(G.time * 2.3 + d.seed * 7); if (tw > 0.93) { const k = (tw - 0.93) / 0.07, sz = 18 * k; rd.quad(SHAPES.mote, d.x - 4 - sz / 2, d.y - 24 - bob - sz / 2, sz, sz, [1, 0.95, 0.7, al * k], null, 1); }
    return;
  }
  const c = d.color;
  if (d.rarity >= 2) {
    // the better the find, the louder it calls: a pulsing ring on the ground, a beam of its colour, sparks climbing it
    const t = G.time + d.seed, pu = 0.75 + 0.25 * Math.sin(t * 4), gs = 46 + d.rarity * 8;
    rd.quad(SHAPES.glow, d.x - gs / 2, d.y - 14 - gs / 2 - bob, gs, gs, [c[0], c[1], c[2], 0.5 * al], null, 1);
    if (d.landed) { const rw = (60 + d.rarity * 14) * (0.9 + 0.1 * Math.sin(t * 3)); rd.quad(SHAPES.wave, d.x - rw / 2, d.y - 8, rw, 16, [c[0], c[1], c[2], 0.7 * al * pu], null, 1); }
    if (d.rarity >= 3 && d.landed) {
      const H = d.rarity >= 4 ? 320 : 220, k = Math.min(1, (75 - d.t) * 2);
      rd.quad(SHAPES.pillar, d.x - 22, d.y - H * k, 44, H * k, [c[0], c[1], c[2], 0.28 * al * pu], null, 1);
      rd.quad(SHAPES.pillar, d.x - 6, d.y - H * k, 12, H * k, [Math.min(1, c[0] * 0.5 + 0.5), Math.min(1, c[1] * 0.5 + 0.5), Math.min(1, c[2] * 0.5 + 0.5), 0.6 * al], null, 1);
      for (let i = 0; i < 3; i++) { const u = ((t * 0.45 + i / 3) % 1), sz = 12 * (1 - u); rd.quad(SHAPES.mote, d.x - sz / 2 + Math.sin(t * 3 + i * 2) * 8, d.y - 10 - u * H * 0.8 - sz / 2, sz, sz, [c[0], c[1], c[2], al * (1 - u)], null, 1); }
    }
    light(d.x, d.y - 30, 90 + d.rarity * 30, c, 0.3 * al * pu);
  }
  const m = [Math.cos(d.rot), Math.sin(d.rot), -Math.sin(d.rot), Math.cos(d.rot), d.x, d.y - 14 - bob];
  if (d.icon && d.icon.layer >= 0) rd.affine(d.icon, m, -13, -13, 26, 26, [1, 1, 1, al]);
  else rd.affine(SHAPES.shard, m, -6, -12, 12, 24, [c[0], c[1], c[2], al]);
}
export const hexRgb = (h) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
export const rarityRgb = (r) => hexRgb(rarityColor(r));
