// Spell effects: the monsters and the raid bosses (after Velscour's spellfx_foe.js: the hostile telegraph, elite
// enchantments, the summoning gate, the boss wind-up, the charged eye laser). See spellfx.js for the registry.
// ONE colour language for everything a monster does: kit HOSTILE over a HOSTILE_DARK hairline with a HOSTILE_HOT
// accent: a dark wash, a bright outline with sparks crawling along it, a fill that completes exactly at the damage
// moment, a hot snap. Side view: a floor circle is a strip on the foothold with posts at the ends of its reach.
// Raid mechanics keep every piece of information the plain drawing showed (extents = hitbox, countdowns, the soak
// count; the soak and the font stay gold: they are the two places to stand IN).
import { G, rnd, clamp, S, TAU, pal, PAL, spr, seg, glow, hot, disc, flare, path, mix, mul, WHITE, INK, HOSTILE, HOSTILE_DARK, HOSTILE_HOT,
  fx, sparks, embers, tongues, smoke, debris, shards, motes, dust, groundAt, onPlat, mark, jag, light, flashLight, N, easeOut, easeOut3, easeIn, lerp } from './kit.js';
import { defShape } from './shapes.js';
import { explode, hostileMark, KIND } from './elem.js';

// a breaking wave seen from the side, rolling right: a tall back, a curled lip, foam on the crest (tinted)
defShape('foe_crest', 128, 128, (g) => {
  const body = () => { g.beginPath(); g.moveTo(2, 126); g.quadraticCurveTo(30, 118, 46, 70); g.quadraticCurveTo(60, 18, 96, 12); g.quadraticCurveTo(124, 14, 122, 44); g.quadraticCurveTo(118, 62, 100, 60); g.quadraticCurveTo(108, 44, 94, 40); g.quadraticCurveTo(74, 44, 78, 84); g.quadraticCurveTo(82, 112, 110, 126); g.closePath(); };
  body(); const r = g.createLinearGradient(0, 10, 0, 126); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.45, 'rgba(190,190,190,0.95)'); r.addColorStop(1, 'rgba(90,90,90,0.9)'); g.fillStyle = r; g.fill();
  g.save(); body(); g.clip(); g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.moveTo(78, 84); g.quadraticCurveTo(74, 44, 94, 40); g.quadraticCurveTo(108, 44, 100, 60); g.lineTo(110, 126); g.lineTo(84, 126); g.closePath(); g.fill(); g.restore();
  body(); g.strokeStyle = 'rgba(10,8,14,0.95)'; g.lineWidth = 3; g.lineJoin = 'round'; g.stroke();
  g.strokeStyle = '#fff'; g.lineWidth = 3; g.lineCap = 'round'; g.beginPath(); g.moveTo(50, 62); g.quadraticCurveTo(64, 22, 96, 16); g.quadraticCurveTo(118, 18, 118, 42); g.stroke();
});

const HRAMP = [HOSTILE_HOT, [1, 0.55, 0.16], HOSTILE, [0.5, 0.07, 0.02]];
const GOLD = [1, 0.8, 0.3], GOLD_DEEP = [0.8, 0.5, 0.06], GOLD_HOT = [1, 0.95, 0.72];
const R4 = [0, 0, 0, 0];
/** a flat box (extents that must be exact) */
const box = (rd, x, y, w, h, c, a, add = 1) => { if (w < 0.5 || h < 0.5 || a <= 0.004) return; R4[0] = c[0]; R4[1] = c[1]; R4[2] = c[2]; R4[3] = a > 1 ? 1 : a; rd.rect(x, y, w, h, R4, add); };
/** a chevron pointing along (dx, dy): 1,0 right | -1,0 left | 0,-1 up | 0,1 down */
const chev = (rd, x, y, s, dx, dy, col, a) => spr(rd, S.chev, x, y, s, s, dx > 0 ? -Math.PI / 2 : dx < 0 ? Math.PI / 2 : dy < 0 ? Math.PI : 0, col, a, 1);
/** a post at the end of a reach: a hostile line tapering up from the floor over a dark hairline */
function post(rd, x, gy, h, a, col = HOSTILE) { seg(rd, S.taper, x, gy + 3, x, gy - h, 11, HOSTILE_DARK, 0.85 * a, 0); seg(rd, S.taper, x, gy + 2, x, gy - h, 6, col, a, 1); glow(rd, x, gy - 3, 7, HOSTILE_HOT, 0.8 * a); }
/** THE hostile floor strip: cx +- hw on the floor line gy. A dark wash, the bright line over its hairline, a fill
 *  growing from the middle to reach both ends exactly at u = 1, posts at the ends, sparks crawling along it. */
function strip(rd, cx, gy, hw, u, t, a = 1, posts = 26) {
  const pu = 0.85 + 0.15 * Math.sin(t * 16);
  spr(rd, S.glow, cx, gy - 4, hw * 2.4, 46, 0, HOSTILE_DARK, 0.5 * a, 0);
  box(rd, cx - hw, gy - 5, hw * 2, 8, HOSTILE_DARK, 0.85 * a, 0);
  box(rd, cx - hw, gy - 4, hw * 2, 4, HOSTILE, 0.8 * pu * a, 1);
  spr(rd, S.glow, cx, gy - 8, hw * 2.2 * u, 26 + 30 * u, 0, HOSTILE, (0.22 + 0.3 * u) * a, 1);
  box(rd, cx - hw * u, gy - 4, hw * 2 * u, 3, HOSTILE_HOT, 0.9 * a, 1);
  if (posts) for (const s of [-1, 1]) post(rd, cx + s * hw, gy, posts * (0.7 + 0.5 * u), a);
  for (let i = 0; i < 2; i++) glow(rd, cx + Math.sin(t * 2.3 + i * 3.1) * hw, gy - 3, 6, HOSTILE_HOT, 0.9 * a);
}
/** embers streaming in to (cx, cy) from the edge of a reach R (drawn, not particles: they must converge) */
function gather(rd, cx, cy, R, k, t, n = 9, seed = 0, col = HOSTILE) {
  for (let i = 0; i < n; i++) {
    const ph = (t * (1.3 + (i % 3) * 0.35) + i * 0.37 + seed) % 1, a = i * 2.399 + seed, d = 14 + R * (1 - easeIn(ph)), c = Math.cos(a), s = Math.sin(a) * 0.55, al = Math.sin(ph * Math.PI) * k;
    seg(rd, S.taper, cx + c * d, cy + s * d, cx + c * (d + 30), cy + s * (d + 30), 5, col, 0.8 * al, 1); glow(rd, cx + c * d, cy + s * d, 4.5, HOSTILE_HOT, al);
  }
}
/** two hostile fronts racing left and right along the floor out to a reach, chevrons leading: a slam, a nova, a landing */
function fronts(cx, gy, hw, o = {}) {
  return fx({ life: o.life ?? 0.34, layer: o.layer, paint(rd, e, u) {
    const q = easeOut3(u), a = (1 - u) * (1 - u) * (o.a ?? 1);
    box(rd, cx - hw * q, gy - 5, hw * 2 * q, 7, HOSTILE_DARK, 0.6 * a, 0); box(rd, cx - hw * q, gy - 4, hw * 2 * q, 4, HOSTILE, 0.9 * a, 1);
    spr(rd, S.glow, cx, gy - 6, hw * 2.2 * q, 50, 0, HOSTILE, 0.3 * a, 1);
    for (const s of [-1, 1]) { const x = cx + s * hw * q; for (let i = 0; i < 3; i++) chev(rd, x - s * i * 20, gy - 16, 28 - i * 5, s, 0, i ? HOSTILE : HOSTILE_HOT, a * (1 - i * 0.3)); post(rd, cx + s * hw, gy, 40 * (1 - u), a); }
  } });
}

// ------------------------------------------------------------------ the telegraph of a monster's delayed blast
// Meteors and rains fall into their marks; a rune caster (the one big delayed blast) inscribes a hostile glyph.
function foeTele(o, e, T) {
  if (!T.hostile) return null;
  const ry = o.ry || o.r * 0.7, gp = groundAt(o.x, o.y, 220), gy = gp ? gp.y : null, fit = gp ? onPlat(gp, o.x, o.r) : null, rune = !!o.big && !!o.pillar, D = o.delay || 1;
  const lean = (Math.random() < 0.5 ? -1 : 1) * rnd(110, 240), ty = gy ?? o.y, at = (u) => { const k = u * u; return [o.x + lean * (1 - k), ty - 640 * (1 - k)]; };
  return {
    tick(e2, dt, u) { if (o.pillar && !rune && u > 0.4 && G.frame % 3 === 0) { const [x, y] = at(u); embers(x, y, 1, { r: 6, rise: 30, ramp: HRAMP, life: 0.5 }); } },
    draw(rd, e2, u) {
      const t = D + e2.t;
      hostileMark(rd, o.x, o.y, o.r, ry, u, t, null);
      if (fit) { strip(rd, fit[0], gy, fit[1], u, t, 1, 18); for (const s of [-1, 1]) { const x = fit[0] + s * fit[1] * (1.45 - 0.6 * u); chev(rd, x, gy - 16, 24, -s, 0, HOSTILE_HOT, 0.4 + 0.6 * u); } }
      if (rune && gy != null) {      // the glyph draws itself round the mark, a thread of light gathers over it
        const on = Math.min(1, u * 2.5), R = o.r * 0.92;
        disc(rd, S.glyph, o.x, gy, R, 0.2, -t * 1.2, HOSTILE_DARK, 0.75 * on, 0); disc(rd, S.glyph, o.x, gy - 2, R, 0.2, -t * 1.2, HOSTILE, (0.45 + 0.5 * u) * on, 1); disc(rd, S.ringT, o.x, gy - 2, R * 0.55 * (1.6 - 0.6 * u), 0.2, t * 2, HOSTILE_HOT, 0.6 * u, 1);
        spr(rd, S.soft, o.x, gy - 280, 560, 8 + 26 * u * u, Math.PI / 2, HOSTILE, 0.1 + 0.3 * u * u, 1);
        for (let i = 0; i < 4; i++) { const ph = (t * 0.9 + i / 4) % 1; spr(rd, S['rune' + ((i * 3 + 1) % 8)], o.x + Math.sin(i * 2.4 + t) * R * 0.6, gy - 12 - ph * 90, 18, 18, 0, HOSTILE_HOT, Math.sin(ph * Math.PI) * 0.8 * on, 1); }
      } else if (o.pillar && u > 0.3) {      // what falls: a burning rock on a slant, arriving as the fill completes
        const [x, y] = at(u), [x0, y0] = at(Math.max(0, u - 0.09)), dx = x - x0, dy = y - y0, L = Math.hypot(dx, dy) || 1, k = 150 / L;
        seg(rd, S.taper, x, y, x - dx * k, y - dy * k, 36, HOSTILE_DARK, 0.6, 0); seg(rd, S.taper, x, y, x - dx * k, y - dy * k, 26, HOSTILE, 0.75, 1); seg(rd, S.taper, x, y, x - dx * k * 0.6, y - dy * k * 0.6, 9, HOSTILE_HOT, 0.9, 1);
        spr(rd, S.rock, x, y, 30, 30, t * 7, [1, 0.5, 0.26], 1, 0); glow(rd, x, y, 26, HOSTILE, 0.55); light(x, y, 150, HOSTILE, 0.5);
      }
    } };
}

// ------------------------------------------------------------------ a monster's blast: the element's explosion plus the hostile snap
function spikeUp(x, gy, top, el) {      // stone (or ice) teeth punching up out of the floor, then sinking back
  const cold = KIND(el) === 'cold', pl = pal(el), tilt = rnd(-0.08, 0.08), H = Math.max(50, gy - top);
  fx({ life: 0.6, paint(rd, e, u) {
    const k = u < 0.14 ? easeOut3(u / 0.14) : u > 0.65 ? 1 - easeIn((u - 0.65) / 0.35) : 1, a = Math.min(1, (1 - u) * 5);
    spr(rd, S.glow, x, gy - 4, 70, 22, 0, HOSTILE, 0.5 * a * (1 - u), 1);
    for (const [ox, hk, w] of [[-17, 0.55, 20], [16, 0.68, 22], [0, 1, 30]]) { const h = H * hk * k; if (h < 4) continue; if (cold) spr(rd, S.crystal, x + ox, gy - h * 0.46, w * 1.1, h * 1.05, tilt + ox * 0.012, pl.core, a, 0.25); else spr(rd, S.spike, x + ox, gy - h * 0.5, w, h, tilt + ox * 0.012, [0.56, 0.5, 0.46], a, 0); }
    if (u < 0.3) box(rd, x - 26, gy - 4, 52, 3, HOSTILE_HOT, 1 - u / 0.3, 1);
  } });
  debris(x, gy - 4, 3, { floor: gy, speed: 300, size: 8, col: cold ? [0.7, 0.86, 1] : [0.42, 0.38, 0.34] });
}
function foeBlast(o, e, T) {
  if (!T.hostile) return null;
  const ry = o.ry || o.r * 0.7, gp = groundAt(o.x, o.y, Math.max(90, ry + 40)), gy = gp ? gp.y : null, fit = gp ? onPlat(gp, o.x, o.r) : null;
  explode(o.x, o.y, o.r, o.el, T.W, { ry: o.ry, hostile: true, quiet: o.quiet });
  if (gy == null) return true;
  if (o.delay > 0.05) {      // a telegraphed blow lands: the mark snaps hot, the rune's column or the rock's splash
    fx({ life: 0.2, paint(rd, e2, u) { if (fit) { box(rd, fit[0] - fit[1], gy - 5, fit[1] * 2, 6, HOSTILE_HOT, (1 - u) * 0.9, 1); for (const s of [-1, 1]) post(rd, fit[0] + s * fit[1], gy, 44 * (1 - u), 1 - u, HOSTILE_HOT); } } });
    if (o.big && o.pillar) fx({ life: 0.3, paint(rd, e2, u) { const a = (1 - u) * (1 - u); spr(rd, S.pillar, o.x, gy - 300, 110 * (1 - u * 0.5), 600, 0, HOSTILE, 0.7 * a, 1); spr(rd, S.pillar, o.x, gy - 300, 30 * (1 - u * 0.5), 600, 0, HOSTILE_HOT, a, 1); } });
    else if (o.pillar) { debris(o.x, gy - 6, 4, { floor: gy, speed: 340, size: 9, col: [0.3, 0.16, 0.1] }); tongues(o.x, gy - 4, 3, { r: o.r * 0.4, h: 44, ramp: HRAMP, life: 0.4 }); }
  } else if (o.pillar) spikeUp(o.x, gy, o.y - ry, o.el);                                    // quake, spikes
  else if (fit && !o.quiet) fronts(fit[0], gy, fit[1]);                                     // slam, nova, a pounce's landing
  return true;
}

// ------------------------------------------------------------------ the hollow hostile beam (never the hero's laser)
// Serrated red-orange edges round a dark heart over a dark hairline; the eye and the far end are the bright points.
function hollowBeam(rd, x0, y0, x1, y1, th, fade, t) {
  const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy); if (len < 4) return;
  const ux = dx / len, uy = dy / len, nx = -uy, ny = ux, rot = Math.atan2(dy, dx), hw = th * 0.5 * (1 + 0.07 * Math.sin(t * 38));
  seg(rd, S.soft, x0, y0, x1, y1, th * 3, HOSTILE_DARK, 0.6 * fade, 0);
  seg(rd, S.soft, x0, y0, x1, y1, th * 3.6, HOSTILE, 0.2 * fade, 1);
  seg(rd, S.soft, x0, y0, x1, y1, th * 1.7, [0.045, 0.008, 0.006], 0.95 * fade, 0);      // the dark heart
  const tw = Math.max(24, th * 1.15), n = Math.ceil(len / tw), off = (t * 460) % tw, thh = th * 0.55;
  for (const sd of [-1, 1]) {
    for (let i = 0; i <= n; i++) { const d = i * tw + off - tw * 0.5; if (d < tw * 0.3 || d > len - tw * 0.3) continue; const k = hw + thh * 0.36; spr(rd, S.jaw, x0 + ux * d + nx * sd * k, y0 + uy * d + ny * sd * k, tw, thh, rot + (sd < 0 ? Math.PI : 0), HOSTILE, 0.95 * fade, 1); }
    seg(rd, S.line, x0 + nx * sd * hw, y0 + ny * sd * hw, x1 + nx * sd * hw, y1 + ny * sd * hw, Math.max(3, th * 0.14), HOSTILE_HOT, fade, 1);
  }
  for (let i = 0; i < 3; i++) { const u = (t * 2.2 + i / 3) % 1; spr(rd, S.streak, lerp(x0, x1, u), lerp(y0, y1, u), 90, Math.max(3, th * 0.16), rot, HOSTILE, 0.5 * fade * Math.sin(u * Math.PI), 1); }
  hot(rd, x0, y0, th * 1.1, HOSTILE, fade, HOSTILE_HOT);
  flare(rd, x1, y1, th * 2.4, HOSTILE_HOT, fade, t * 3, 0.7); glow(rd, x1, y1, th * 1.6, HOSTILE, 0.8 * fade);
}
function foeBeam(o, e, T) {
  if (!T.hostile || o.breath) return null;
  return {
    tick(e2, dt, g) { if (G.frame % 2 === 0) sparks(g.x1, g.y1, 1, { col: HOSTILE_HOT, cool: HOSTILE, speed: 340, life: 0.3, dir: Math.atan2(-g.dy, -g.dx), arc: 2.4 }); if (G.frame % 5 === 0) { const u = Math.random(); embers(lerp(g.x0, g.x1, u), lerp(g.y0, g.y1, u) + rnd(-g.th, g.th), 1, { r: 3, rise: 60, ramp: HRAMP, life: 0.5 }); }
      if (!e2.burn && e2.t > 0.2) { e2.burn = true; const gp = groundAt(g.x1, g.y1, 200); if (gp) mark('burn', (g.x0 + g.x1) / 2, gp.y, g.len * 0.9, { el: 'fire', dur: 2.6 }); } },
    draw(rd, e2, g, fade) { hollowBeam(rd, g.x0, g.y0, g.x1, g.y1, g.th * 1.25, fade, e2.t); for (let i = 0; i <= 3; i++) light(lerp(g.x0, g.x1, i / 3), lerp(g.y0, g.y1, i / 3), 170, HOSTILE, 0.5 * fade); },
    touch(e2, t) { sparks(t.x, t.cy, 2, { col: HOSTILE_HOT, cool: HOSTILE, speed: 260, life: 0.3 }); } };
}

// ------------------------------------------------------------------ monsters' own moves (game/brain.js asks fxFoe)
const eyeOf = (m) => [m.x + m.face * m.w * 0.4, m.cy - m.h * 0.15];
const FOE = {
  // A wind-up. A plain blow: a hostile glint at the weapon. A signature move or anything an elite or a boss does:
  // embers stream in from the reach's edge, posts mark the reach, a second pair closes onto them, then the snap.
  windup(m, i) {
    const T = i.t || 0.4, big = m.elite || m.boss, seed = rnd(9);
    if (i.name === 'beam') {      // the eye charges, an aim line and the floor strip fill out to the beam's reach
      const len = i.len || 430, gp = groundAt(m.x + m.face * len * 0.5, m.y - 10, 200);
      fx({ life: T, tick() { return !m.dead; }, paint(rd, e, u) { const [x, y] = eyeOf(m), f = m.face, x1 = x + f * len;
        gather(rd, x, y, 90, 0.5 + 0.5 * u, e.t, 8, seed); hot(rd, x, y, 8 + 16 * u, HOSTILE, 0.5 + 0.5 * u, HOSTILE_HOT);
        seg(rd, S.taper, x, y, x1, y, 7, HOSTILE_DARK, 0.7, 0); seg(rd, S.taper, x, y, x + f * len * u, y, 4, HOSTILE, 0.9, 1);
        if (gp) { const lo = Math.max(gp.x1, Math.min(x, x1)), hi = Math.min(gp.x2, Math.max(x, x1)), w = hi - lo; box(rd, lo, gp.y - 5, w, 8, HOSTILE_DARK, 0.8, 0); box(rd, lo, gp.y - 4, w, 4, HOSTILE, 0.55, 1); box(rd, f > 0 ? lo : hi - w * u, gp.y - 4, w * u, 3, HOSTILE_HOT, 0.9, 1); for (let k = 0; k < 4; k++) { const ph = (e.t * 1.6 + k / 4) % 1; chev(rd, f > 0 ? lo + w * ph : hi - w * ph, gp.y - 15, 20, f, 0, HOSTILE, Math.sin(ph * Math.PI) * (0.4 + 0.5 * u)); } post(rd, f > 0 ? hi : lo, gp.y, 30, 0.5 + 0.5 * u); }
        light(x, y, 120 + 80 * u, HOSTILE, 0.4 * u); } });
      return true;
    }
    if (!big && !i.special) {
      fx({ life: T, tick() { return !m.dead; }, paint(rd, e, u) { const [x, y] = eyeOf(m), k = u * u; glow(rd, x, y, 10 + 12 * u, HOSTILE, 0.45 * u); flare(rd, x, y, 8 + 22 * k, HOSTILE_HOT, 0.2 + 0.7 * k, e.t * 5, 0.6); } });
      return true;
    }
    const R = i.r || m.w * 0.5 + (big ? 170 : 110), ring = big || !!i.r;
    fx({ life: T + 0.24, tick(e) { if (m.dead) return false; if (!e.rel && e.t >= T) { e.rel = true; if (m.status.stun > 0 || m.status.freeze > 0) return false; flashLight(m.x, m.cy, R * 1.5, HOSTILE, 0.7, 0.2); sparks(m.x, m.cy, big ? 8 : 4, { col: HOSTILE_HOT, cool: HOSTILE, speed: 300, life: 0.3, g: 300 }); } },
      paint(rd, e) {
        const gy = m.y;
        if (e.t >= T) { const k = (e.t - T) / 0.24, a = (1 - k) * (1 - k); flare(rd, m.x, m.cy, 20 + 30 * (1 - k), HOSTILE_HOT, a * 0.9, 0.4, 0.6); if (ring) for (const s of [-1, 1]) post(rd, m.x + s * R, gy, 46 * (1 - k), a, HOSTILE_HOT); return; }
        const k = e.t / T, bt = 0.75 + 0.25 * Math.sin(e.t * (10 + 14 * k));
        gather(rd, m.x, m.cy, R, 0.45 + 0.55 * k, e.t, big ? 12 : 7, seed);
        glow(rd, m.x, m.cy, m.h * (0.3 + 0.2 * k), HOSTILE, 0.16 * k * bt);
        if (ring) { for (const s of [-1, 1]) { post(rd, m.x + s * R, gy, 24 + 14 * k, (0.45 + 0.5 * k) * bt); const x = m.x + s * R * (1.5 - 0.5 * easeOut(k)); chev(rd, x, gy - 14, 22, -s, 0, HOSTILE_HOT, 0.3 + 0.6 * k); seg(rd, S.taper, x, gy + 2, x, gy - 22, 5, HOSTILE, 0.3 + 0.5 * k, 1); } light(m.x, m.cy, 140 + 120 * k, HOSTILE, 0.3 * k); }
      } });
    return true;
  },
  // where a signature blow will land: the hostile strip on the floor, as wide as the blow
  mark(m, i) {
    const d = i.d, gp = groundAt(i.x, i.y, 120), gy = gp ? gp.y : i.y + 4, fit = gp ? onPlat(gp, i.x, i.r) : [i.x, i.r]; if (!fit) return false;
    const small = i.r < 50;
    fx({ life: i.t + 0.05, layer: 'mid', tick() { return !!d.danger; }, paint(rd, e) { const u = Math.min(1, e.t / i.t); strip(rd, fit[0], gy, fit[1], u, e.t, 1, small ? 12 : 24); if (!small) for (const s of [-1, 1]) chev(rd, fit[0] + s * fit[1] * (1.4 - 0.55 * u), gy - 15, 22, -s, 0, HOSTILE_HOT, 0.35 + 0.6 * u); } });
    return true;
  },
  // a straight warning along the floor (a thrust, a hook, a charge, a bolt's line): chevrons march the way it goes
  lane(m, i) {
    const d = i.d, lo = i.lo, hi = i.hi, w = hi - lo, f = i.f || 1, y = i.y;
    fx({ life: i.t + 0.05, layer: 'mid', tick() { return !m.dead && d.t < i.t; }, paint(rd, e) {
      const u = Math.min(1, e.t / i.t), pu = 0.85 + 0.15 * Math.sin(e.t * 16);
      spr(rd, S.glow, (lo + hi) / 2, y - 6, w * 1.1, 44, 0, HOSTILE_DARK, 0.45, 0);
      box(rd, lo, y - 4, w, 8, HOSTILE_DARK, 0.85, 0); box(rd, lo, y - 3, w, 4, HOSTILE, 0.75 * pu, 1); box(rd, f > 0 ? lo : hi - w * u, y - 3, w * u, 3, HOSTILE_HOT, 0.9, 1);
      spr(rd, S.glow, f > 0 ? lo + w * u * 0.5 : hi - w * u * 0.5, y - 8, w * u * 1.1, 30, 0, HOSTILE, 0.2 + 0.25 * u, 1);
      const n = Math.max(2, Math.round(w / 110)); for (let k = 0; k < n; k++) { const ph = (e.t * 1.5 + k / n) % 1; chev(rd, f > 0 ? lo + w * ph : hi - w * ph, y - 16, 24, f, 0, k % 2 ? HOSTILE : HOSTILE_HOT, Math.sin(ph * Math.PI) * (0.45 + 0.5 * u)); }
      post(rd, f > 0 ? hi : lo, y, 26 + 16 * u, 0.5 + 0.5 * u);
    } });
    return true;
  },
  // the blow itself: a heavy hostile smear sized to the monster (dark underlay, red-orange body, a hot leading edge)
  swing(m, o) {
    const f = o.flip ? -1 : 1, kind = o.kind || 'swing', heavy = kind !== 'swing' && kind !== 'whirl', w = o.w * (heavy ? 1.12 : 1.05), h = o.h * (kind === 'whirl' ? 0.75 : 1.2), life = (o.dur || 0.18) + 0.06;
    fx({ life, paint(rd, e, u) {
      const x = m.x + (o.ox || 0), y = m.cy + (o.oy || 0), a = 1 - u * u, q = easeOut3(u), rot = f * (-0.42 + 0.55 * q), s = 0.84 + 0.2 * q;
      spr(rd, S.sweep, x, y, w * s * f * 1.05, h * s * 1.05, rot, HOSTILE_DARK, 0.75 * a, 0);
      spr(rd, S.sweep, x, y, w * s * f, h * s, rot, HOSTILE, 0.8 * a, 1);
      spr(rd, S.sweep, x + f * 5, y, w * s * f * 0.9, h * s * 0.9, rot + f * 0.06, HOSTILE_HOT, 0.65 * a * (1 - u), 1);
      if (heavy && u > 0.25) spr(rd, S.sweep, x - f * 10, y, w * s * f * 0.96, h * s * 0.96, rot - f * 0.3, HOSTILE, 0.3 * a, 1);
    } });
    const ex = m.x + (o.ox || 0) + f * w * 0.3;
    sparks(ex, m.y - 10, heavy ? 6 : 3, { col: HOSTILE_HOT, cool: HOSTILE, speed: 280, dir: f > 0 ? -0.6 : Math.PI + 0.6, arc: 1.3, life: 0.25, floor: m.y });
    if (kind !== 'whirl') dust(ex, m.y, heavy ? 4 : 2, f, { speed: 160, size: 22 });
    if (heavy) { flashLight(ex, m.cy, w * 1.2, HOSTILE, 0.6, 0.18); const gp = groundAt(ex, m.y - 10, 60); if (gp && kind !== 'frontal') mark('crack', ex, gp.y, Math.min(160, w * 0.5), { dur: 2.5 }); }
    return true;
  },
  // a pike's thrust (out) or a hook's bite (back): a lance of hostile light down the lane
  thrust(m, o) {
    const f = Math.sign(o.ox) || 1, L = o.w, x0 = m.x + f * m.w * 0.3, x1 = x0 + f * L, hook = o.kind === 'hook', life = (o.dur || 0.2) + 0.06;
    fx({ life, paint(rd, e, u) {
      const y = m.cy + (o.oy || 0), a = 1 - u * u, q = easeOut3(Math.min(1, u * 2.6)), tip = hook ? lerp(x1, x0 + f * 60, q) : lerp(x0, x1, q), tail = hook ? x1 : x0;
      seg(rd, S.taper, tip, y, tail, y, o.h * 1.1, HOSTILE_DARK, 0.7 * a, 0); seg(rd, S.taper, tip, y, tail, y, o.h * 0.8, HOSTILE, 0.85 * a, 1); seg(rd, S.taper, tip, y, lerp(tip, tail, 0.55), y, o.h * 0.26, HOSTILE_HOT, a, 1);
      flare(rd, tip, y, 26, HOSTILE_HOT, a, 0, 0.5); for (let k = 0; k < 3; k++) chev(rd, lerp(tail, tip, 0.3 + k * 0.25), y, 20 + o.h * 0.3, hook ? -f : f, 0, HOSTILE_HOT, a * 0.6);
    } });
    sparks(hook ? x0 + f * 60 : x1, m.cy, 5, { col: HOSTILE_HOT, cool: HOSTILE, speed: 300, dir: f > 0 ? 0 : Math.PI, arc: 1.4, life: 0.25, floor: m.y });
    dust((x0 + x1) / 2, m.y, 3, hook ? -f : f, { speed: 200, size: 20 });
    return true;
  },
  // a blood frenzy: a hot ring bursts off the body, licks at its feet, embers shed while it lasts
  frenzy(m) {
    fx({ life: 0.45, paint(rd, e, u) { const q = 0.3 + 0.7 * easeOut3(u), a = (1 - u) * (1 - u); spr(rd, S.ringT, m.x, m.cy, (m.w + 150) * q + 5, (m.h + 90) * q + 5, 0, HOSTILE_DARK, 0.6 * a, 0); spr(rd, S.shock, m.x, m.cy, (m.w + 150) * q, (m.h + 90) * q, 0, HOSTILE, a, 1); if (u < 0.3) flare(rd, m.x, m.cy, 40, HOSTILE_HOT, 1 - u / 0.3, 0.3, 0.6); } });
    tongues(m.x, m.y - 4, 6, { r: m.w * 0.4, h: 50, ramp: HRAMP, life: 0.5 }); flashLight(m.x, m.cy, 260, HOSTILE, 0.8, 0.3);
    fx({ life: 6, tick(e) { if (m.dead || !m.frenzy) return false; if (G.frame % 5 === 0) embers(m.x, m.cy, 1, { r: m.w * 0.35, flat: 1.2, rise: 110, ramp: HRAMP, life: 0.7 }); if (G.frame % 16 === 0) tongues(m.x, m.y - 4, 1, { r: m.w * 0.35, h: 34, ramp: HRAMP, life: 0.4, front: false }); } });
    return true;
  },
  // a roar: arcs of pressure racing off the mouth both ways, dust flattened along the floor
  roar(m) {
    const R = 280;
    fx({ life: 0.5, paint(rd, e, u) { for (let i = 0; i < 3; i++) { const v = u * 1.25 - i * 0.14; if (v <= 0 || v >= 1) continue; const q = easeOut(v), a = (1 - v) * (1 - v); spr(rd, S.dome, m.x, m.y - 70 * q - 4, R * 2 * q + 6, 140 * q + 6, 0, HOSTILE_DARK, 0.5 * a, 0); spr(rd, S.dome, m.x, m.y - 70 * q - 4, R * 2 * q, 140 * q, 0, i ? HOSTILE : HOSTILE_HOT, a * (i ? 0.7 : 0.9), 1); } } });
    fronts(m.x, m.y, R, { life: 0.45, a: 0.7 }); dust(m.x, m.y, 8, 0, { speed: 380, size: 26 }); flashLight(m.x, m.cy, 300, HOSTILE, 0.6, 0.25);
    return true;
  },
  // a ward: a hostile shell with a fresnel rim for as long as nothing bites, breaking into shards
  ward(m, o) {
    const dur = o.dur || 2.2, w = m.w + 70, h = m.h + 50;
    fx({ life: dur, tick(e) { if (m.dead) return false; if (e.t > dur - 0.03 && !e.broke) { e.broke = true; shards(m.x, m.cy, 8, { col: HOSTILE_HOT, speed: 260, floor: m.y, add: 0.8, size: 9 }); } },
      paint(rd, e, u) { const on = Math.min(1, e.t * 8), a = on * (u > 0.85 ? (1 - u) / 0.15 : 1), pu = 0.8 + 0.2 * Math.sin(e.t * 7), g = 1 + (1 - on) * 0.25;
        spr(rd, S.ringT, m.x, m.cy, w * g + 6, h * g + 6, 0, HOSTILE_DARK, 0.7 * a, 0); spr(rd, S.shell, m.x, m.cy, w * g, h * g, 0, HOSTILE, 0.75 * a * pu, 1);
        for (let i = 0; i < 2; i++) { const q = e.t * 2.2 + i * Math.PI; glow(rd, m.x + Math.cos(q) * w * 0.5, m.cy + Math.sin(q) * h * 0.5, 7, HOSTILE_HOT, 0.9 * a); } light(m.x, m.cy, w * 1.4, HOSTILE, 0.3 * a); } });
    flashLight(m.x, m.cy, 240, HOSTILE, 0.7, 0.25);
    return true;
  },
  // vanish: a slit of hostile light closes on dark smoke (where it left, and where it steps out)
  vanish(m, i) {
    const x = i.x, y = i.y, h = m.h * 1.1;
    smoke(x, y, 7, { r: m.w * 0.3, size: 44, life: 0.8, rise: 50, col: [0.07, 0.04, 0.08], a: 0.75, front: true });
    fx({ life: 0.32, paint(rd, e, u) { const a = 1 - u, wd = 30 * (1 - easeOut(u)) + 3; seg(rd, S.taper, x, y, x, y - h * 0.6, wd * 1.5, INK, 0.9 * a, 0); seg(rd, S.taper, x, y, x, y + h * 0.6, wd * 1.5, INK, 0.9 * a, 0); for (const s of [-1, 1]) { seg(rd, S.taper, x + s * wd * 0.5, y, x, y - h * 0.62, 4, HOSTILE, a, 1); seg(rd, S.taper, x + s * wd * 0.5, y, x, y + h * 0.62, 4, HOSTILE, a, 1); } glow(rd, x, y, 16, HOSTILE_HOT, 0.6 * a); } });
    embers(x, y, 5, { r: m.w * 0.3, flat: 1.2, rise: 90, ramp: HRAMP, life: 0.6 }); flashLight(x, y, 180, HOSTILE, 0.5, 0.2);
    return true;
  },
  // the Summoning Gate: a hostile glyph ring licked with flames under a column of light, dark smoke the thing steps out of
  summon(m, i) {
    const x = i.x ?? m.x, gy = i.y ?? m.y, R = clamp(m.w * 0.6 + 26, 50, 120), seed = rnd(TAU);
    smoke(x, gy - 30, 7, { r: R * 0.5, size: 50, life: 1.1, rise: 60, col: [0.1, 0.03, 0.025], a: 0.7, front: true });
    mark('scorch', x, gy, R * 2, { el: 'fire', dur: 3 }); flashLight(x, gy - 40, 300, HOSTILE, 0.9, 0.4);
    fx({ life: 1.1, layer: 'mid', tick(e) { if (e.t < 0.8 && G.frame % 2 === 0) { const q = rnd(TAU); tongues(x + Math.cos(q) * R, gy - 2 + Math.sin(q) * R * 0.14, 1, { r: 3, h: 34, ramp: HRAMP, life: 0.4, front: Math.sin(q) > 0 }); } },
      paint(rd, e, u) { const t = e.t, a = Math.min(1, t / 0.1) * (1 - clamp((t - 0.8) / 0.3, 0, 1)), on = Math.min(1, t / 0.3);
        disc(rd, S.glyph, x, gy, R, 0.2, seed - t * 1.2, HOSTILE_DARK, 0.85 * a * on, 0); disc(rd, S.glyph, x, gy - 2, R, 0.2, seed - t * 1.2, HOSTILE, 0.9 * a * on, 1); disc(rd, S.ringT, x, gy - 2, R * 0.5, 0.2, t * 2, HOSTILE_HOT, 0.7 * a * on, 1);
        const hh = 300 * easeOut(Math.min(1, t / 0.25)), cw = 60 * (1 - clamp((t - 0.5) / 0.6, 0, 1)); if (cw > 1) { spr(rd, S.pillar, x, gy - hh / 2, cw * 1.8, hh, 0, HOSTILE, 0.45 * a, 1); spr(rd, S.pillar, x, gy - hh / 2, cw * 0.5, hh * 0.95, 0, HOSTILE_HOT, 0.6 * a, 1); }
        box(rd, x - R, gy - 4, R * 2, 3, HOSTILE_HOT, 0.6 * a, 1); light(x, gy - 60, 260, HOSTILE, 0.5 * a); } });
    return true;
  },
  // Elite Enchantments: a shape by element round the feet, the far half here (behind the body), the near half over it
  aura(m, i) {
    if (m.dead || !(m.elite || m.boss) || !i.rd) return false;
    m._auraF = G.frame;
    if (!m._auraFx) m._auraFx = fx({ life: 1e9, sd: rnd(TAU), tick(e, dt) { if (m.dead || m.remove || G.frame - m._auraF > 20) { m._auraFx = null; return false; } auraTick(m, e, dt); }, paint(rd, e) { auraDraw(rd, m, e, true, 1); } });
    auraDraw(i.rd, m, m._auraFx, false, i.alpha ?? 1);
    return !m.boss;      // (a boss keeps its plain glow too: its colour is the encounter's state: exposed, enraged)
  },
};
const footR = (m) => (m.boss ? clamp(m.w * 0.5, 70, 170) : clamp(m.w * 0.55, 36, 110));
function auraTick(m, e, dt) {
  const k = KIND(m.el), rf = footR(m), pl = pal(m.el); e.acc = (e.acc || 0) + dt * (m.boss ? 5 : 8);
  if (k === 'light') { e.hold = (e.hold || 0) - dt; if (e.hold <= 0) { e.hold = rnd(0.05, 0.1); e.arcs = [0, 1].map(() => { const q = rnd(0.15, Math.PI - 0.15), q1 = q + rnd(0.5, 1.1) * (Math.random() < 0.5 ? -1 : 1); return jag(m.x + Math.cos(q) * rf, m.y + Math.sin(q) * rf * 0.16 - 2, m.x + Math.cos(q1) * rf, m.y + Math.abs(Math.sin(q1)) * rf * 0.16 - rnd(2, 30), 0.4, Math.random, 9); }); } }
  while (e.acc > 1) { e.acc--;
    if (k === 'fire') { if (Math.random() < 0.5) embers(m.x, m.y - m.h * 0.5, 1, { r: m.w * 0.3, flat: 1.4, rise: 120, life: 0.8 }); }
    else if (k === 'cold') G.parts.add({ shape: 'rime', x: m.x + rnd(-rf, rf), y: m.y - rnd(0.1, 0.9) * m.h, vx: rnd(-30, 30), vy: rnd(10, 40), life: rnd(0.7, 1.1), size: rnd(8, 13), col: pl.core, a: 0.8, spin: rnd(-3, 3), fin: 0.2, curl: 50 });
    else if (k === 'tox') G.parts.add({ shape: 'bubble', x: m.x + rnd(-rf, rf) * 0.9, y: m.y - 3, vy: -rnd(20, 70), life: rnd(0.6, 1.1), size: 4, size2: rnd(11, 19), col: pl.core, a: 0.85 });
    else if (k === 'dark') G.parts.add({ shape: 'wisp', x: m.x + rnd(-rf, rf) * 0.9, y: m.y - 6, vy: -rnd(40, 100), life: rnd(0.7, 1.1), size: rnd(18, 30), col: pl.body, add: 0.45, a: 0.65, fin: 0.2, curl: 40, front: Math.random() < 0.5 });
    else if (k === 'blood') { if (Math.random() < 0.5) G.parts.add({ shape: 'drop', x: m.x + rnd(-rf, rf), y: m.y - m.h * rnd(0.3, 0.8), vy: rnd(40, 90), g: 500, life: 0.6, size: rnd(5, 8), asp: 1.7, rot: Math.PI / 2, col: pl.body, add: 0.1, floor: m.y, bounce: 0 }); }
    else if (k === 'arc' || k === 'holy') { if (Math.random() < 0.6) motes(m.x, m.y - m.h * 0.5, 1, { r: m.w * 0.4, col: k === 'arc' && Math.random() < 0.5 ? PAL.arcane.cyan : pl.core, rise: 40, life: 0.7, size: 7 }); }
  }
}
function auraDraw(rd, m, e, front, alpha) {
  const k = KIND(m.el), pl = pal(m.el), t = e.t, sd = e.sd, rf = footR(m), gy = m.y, SQ = 0.16, a = Math.min(1, t / 0.3) * alpha * (m.boss ? 0.6 : 1), sc = m.boss ? 1.5 : 1;
  const half = (q) => (Math.sin(q) > 0) === front, px = (q, r = 1) => m.x + Math.cos(q) * rf * r, py = (q, r = 1) => gy + Math.sin(q) * rf * SQ * r;
  if (!front) { spr(rd, S.glow, m.x, gy - 2, rf * 2.8, rf * 0.7, 0, pl.dark, 0.5 * a, 0); spr(rd, S.glow, m.x, gy - 4, rf * 2.6, rf * 0.6, 0, pl.deep, 0.4 * a, 1); spr(rd, S.glow, m.x, m.cy, m.h * 0.9, m.h * 1.1, 0, pl.deep, 0.16 * a, 1); light(m.x, m.cy, m.h * 1.5, pl.body, 0.3 * a * (0.85 + 0.15 * Math.sin(t * 7 + sd))); }
  if (k === 'fire') {            // a crown of licks round its feet over a burning ring
    if (!front) disc(rd, S.ringT, m.x, gy - 2, rf, SQ, 0, pl.body, 0.6 * a, 1);
    for (let i = 0; i < 10; i++) { const q = i * TAU / 10 + t * 0.5 + sd; if (!half(q)) continue; const fl = 0.7 + 0.3 * Math.sin(t * 9 + i * 3.1) * Math.sin(t * 5.3 + i), hh = (34 + (i % 3) * 9) * fl * sc, x = px(q), y = py(q); spr(rd, S['tongue' + (i % 3)], x, y - hh * 0.45, hh * 0.46, hh, Math.sin(t * 6 + i) * 0.08, [1, 0.42, 0.06], 0.85 * a, 1); spr(rd, S['tongue' + ((i + 1) % 3)], x, y - hh * 0.3, hh * 0.27, hh * 0.6, 0, [1, 0.8, 0.4], 0.8 * a, 1); }
  } else if (k === 'cold') {     // a frost star turning on the floor, ice crystals standing round it
    if (!front) { disc(rd, S.rime, m.x, gy + 1, rf * 1.3, SQ, t * 0.25 + sd, [0.02, 0.07, 0.12], 0.6 * a, 0); disc(rd, S.rime, m.x, gy - 1, rf * 1.3, SQ, t * 0.25 + sd, pl.body, 0.8 * a, 1); disc(rd, S.ringT, m.x, gy - 1, rf, SQ, 0, pl.core, 0.5 * a, 1); }
    for (let i = 0; i < 6; i++) { const q = i * TAU / 6 + sd * 2 + 0.4; if (!half(q)) continue; const ch = (26 + (i * 5) % 14) * sc * Math.min(1, t * 2); spr(rd, S.crystal, px(q, 0.95), py(q, 0.95) - ch * 0.42, ch * 0.5, ch, Math.cos(q) * 0.25, pl.core, a, 0.25); }
  } else if (k === 'light') {    // arcs crackling round a blue ring
    if (!front) disc(rd, S.ringT, m.x, gy - 2, rf, SQ, 0, pl.body, 0.7 * a, 1);
    else if (e.arcs) for (const p of e.arcs) { path(rd, p, 8, 3, pl.deep, 0.5 * a, 1, S.soft); path(rd, p, 2.6, 1, pl.body, a, 1); path(rd, p, 1.1, 0.5, WHITE, a, 1); }
  } else if (k === 'tox') {      // a seeping pool with a sheen, bubbles swelling off it
    if (!front) { spr(rd, S.splat, m.x, gy + 2, rf * 2.3, 22, 0, mul(pl.deep, 0.35), 0.9 * a, 0); spr(rd, S.splat, m.x + Math.sin(t * 0.7) * 5, gy + 1, rf * 2, 13, 0, pl.deep, 0.6 * a, 0.5); spr(rd, S.streak, m.x + Math.sin(t * 0.9 + sd) * rf * 0.3, gy - 1, rf, 5, 0, pl.core, 0.5 * a, 1); }
  } else if (k === 'dark') {     // a pool of ink with one teal rim, wisps lifting off it
    if (!front) { spr(rd, S.splat, m.x, gy + 2, rf * 2.4, 24, 0, PAL.shadow.dark, 0.95 * a, 0); spr(rd, S.streak, m.x, gy - 2, rf * 2.3, 5, 0, PAL.shadow.rim, (0.5 + 0.2 * Math.sin(t * 2.6)) * a, 1); }
  } else if (k === 'blood') {    // blood drops circling its chest over a dark red ring
    if (!front) { spr(rd, S.splat, m.x, gy + 2, rf * 2.2, 20, 0, pl.dark, 0.85 * a, 0); disc(rd, S.ringT, m.x, gy - 2, rf, SQ, 0, pl.body, 0.6 * a, 1); }
    const cy = gy - m.h * 0.55, r = rf * 1.05; for (let i = 0; i < 3; i++) { const q = t * 2.2 + i * TAU / 3 + sd; if (!half(q)) continue; const x = m.x + Math.cos(q) * r, y = cy + Math.sin(q) * r * 0.3, tx = -Math.sin(q), ty = Math.cos(q) * 0.3; seg(rd, S.taper, x, y, x - tx * 40, y - ty * 40, 7, pl.body, 0.6 * a, 1); spr(rd, S.drop, x, y, 12, 20, Math.atan2(ty, tx) - Math.PI / 2, pl.core, a, 0.2); }
  } else if (k === 'arc' || k === 'holy') {      // an unstable rune ring (arcane: magenta and cyan), flickering
    if (!front) { const fl = 0.6 + 0.4 * Math.abs(Math.sin(t * 7 + sd) * Math.sin(t * 3.1)); disc(rd, S.glyph, m.x, gy, rf * 1.2, SQ, -t * 0.9, INK, 0.5 * a, 0); disc(rd, S.glyph, m.x, gy - 1, rf * 1.2, SQ, -t * 0.9, pl.body, 0.85 * a * fl, 1); disc(rd, S.ringT, m.x, gy - 1, rf * 0.6, SQ, t, pl.cyan || pl.core, 0.6 * a * fl, 1); }
  } else {                       // phys: dark thorns bristling round its feet, one lit edge each
    for (let i = 0; i < 9; i++) { const q = i * TAU / 9 + sd; if (!half(q)) continue; const th = (30 + (i * 7) % 16) * (0.85 + 0.15 * Math.sin(t * 3 + i)) * sc * Math.min(1, t * 3), x = px(q, 0.92), y = py(q, 0.92), lx = Math.cos(q) * th * 0.3; spr(rd, S.spike, x + lx * 0.5, y - th * 0.47, th * 0.32, th, Math.cos(q) * 0.3, [0.2, 0.13, 0.1], 0.97 * a, 0); seg(rd, S.taper, x - 3, y - 2, x + lx, y - th * 0.96, 2.4, [0.85, 0.47, 0.31], 0.9 * a, 1); }
    if (!front) box(rd, m.x - rf, gy - 3, rf * 2, 2, [0.85, 0.47, 0.31], 0.35 * a, 1);
  }
}

// ------------------------------------------------------------------ raid mechanics (game/raid.js asks fxRaid)
const num = (rd, n, x, y, frac) => G.text.draw(rd, G.text.word(String(n), '#ffffff', 30), x, y, 1, 1 + Math.max(0, frac - 0.8) * 2);
/** a warning band x1..x2 standing H high on the floor line y: wash, floor line over its hairline, posts, a faint top edge */
function frame(rd, x1, x2, y, H, wind, t, thin) {
  const w = x2 - x1, pu = 0.85 + 0.15 * Math.sin(t * 10);
  if (!thin) { box(rd, x1, y - H, w, H, HOSTILE_DARK, 0.2, 0); box(rd, x1, y - H, w, H, HOSTILE, (0.07 + 0.05 * wind) * pu, 1); box(rd, x1, y - H * 0.35, w, H * 0.35, HOSTILE, 0.06 + 0.06 * wind, 1); }
  else box(rd, x1, y - H, w, H, HOSTILE, (0.04 + 0.04 * wind) * pu, 1);
  box(rd, x1, y - 6, w, 9, HOSTILE_DARK, 0.9, 0); box(rd, x1, y - 5, w, 5, HOSTILE, (0.7 + 0.3 * wind) * pu, 1);
  box(rd, x1, y - H, w, 2, HOSTILE, thin ? 0.3 : 0.5, 1);
  for (const x of [x1, x2]) { if (!thin) spr(rd, S.pillar, x, y - H * 0.5, 26, H, 0, HOSTILE, 0.35 * pu, 1); box(rd, x - 2.5, y - H, 5, H, HOSTILE_DARK, 0.7, 0); box(rd, x - 1.5, y - H, 3, H, thin ? HOSTILE : HOSTILE_HOT, thin ? 0.7 : 0.95, 1); }
  for (let i = 0; i < 2; i++) glow(rd, x1 + w * (0.5 + 0.5 * Math.sin(t * 1.9 + i * 3.1)), y - 4, 7, HOSTILE_HOT, 0.9);
}
/** the fill of a band from xa toward xb (its leading edge is the closing edge) */
function fill(rd, xa, xb, y, H, a) { const lo = Math.min(xa, xb), w = Math.abs(xb - xa); box(rd, lo, y - H, w, H, HOSTILE, a, 1); spr(rd, S.pillar, xb, y - H * 0.5, 22, H, 0, HOSTILE_HOT, 0.75, 1); }
function hazard(rd, z, x1, x2, y, t) {
  const st = z.style, w = x2 - x1, cx = (x1 + x2) / 2, c = z.hazCol || z.col || HOSTILE, pu = 0.8 + 0.2 * Math.sin(t * 2.2 + x1 * 0.01);
  if (st === 'grave' || st === 'chasm') {      // the floor is gone: a dark pit with a broken glowing lip
    box(rd, x1, y - 6, w, 60, [0.02, 0.01, 0.02], 0.85, 0); spr(rd, S.glow, cx, y + 26, w * 1.1, 70, 0, c, 0.3 * pu, 1);
    const n = Math.max(2, Math.round(w / 44)), tw = w / n; for (let i = 0; i < n; i++) spr(rd, S.jaw, x1 + (i + 0.5) * tw, y + 3, tw, 18 + (i % 2) * 6, 0, mix(c, [0.3, 0.25, 0.22], 0.6), 0.9, 0);
    if (G.frame % 3 === 0) G.parts.add({ shape: st === 'grave' ? 'wisp' : 'dot', x: x1 + Math.random() * w, y: y - 2, vy: -rnd(40, 120), life: 1.1, size: st === 'grave' ? rnd(16, 26) : rnd(3, 6), col: c, a: 0.7, curl: 40, flick: st === 'grave' ? 0 : 0.5 });
  } else if (st === 'spikes') {
    for (let x = x1 + 12; x < x2 - 4; x += 24) spr(rd, S.spike, x, y - 25 - ((x * 7) % 9), 15, 54 + ((x * 7) % 9) * 2, Math.sin(x) * 0.08, [0.62, 0.62, 0.68], 1, 0);
    box(rd, x1, y - 4, w, 6, [0.24, 0.24, 0.28], 1, 0);
  } else {      // a pool (or any lingering patch): a dark body in its own colour with a sheen, bubbles
    spr(rd, S.splat, cx, y + 1, w * 1.1, 26, 0, mul(c, 0.3), 0.95, 0); spr(rd, S.splat, cx + Math.sin(t * 0.7 + x1) * 5, y, w * 0.96, 15, 0, mul(c, 0.8), 0.6, 0.6);
    spr(rd, S.glow, cx, y - 16, w * 1.05, 46, 0, c, 0.24 * pu, 1); spr(rd, S.streak, cx - w * 0.15 + Math.sin(t * 0.9) * 8, y - 2, w * 0.5, 5, 0, mix(c, WHITE, 0.5), 0.5 * pu, 1);
    if (G.frame % 5 === 0) G.parts.add({ shape: 'bubble', x: x1 + Math.random() * w, y: y - 4, vy: -rnd(15, 50), life: 0.9, size: 4, size2: rnd(10, 18), col: mix(c, WHITE, 0.3), a: 0.8 });
  }
  // every lingering hazard wears the same rim: the hostile line over its hairline with a slow pulse, exact to its edges
  box(rd, x1, y - 6, w, 3, HOSTILE_DARK, 0.85, 0); box(rd, x1, y - 6, w, 2, HOSTILE, 0.6 + 0.3 * pu, 1);
  for (const x of [x1, x2]) post(rd, x, y, 22, 0.7 + 0.3 * pu);
}
function raidZone(rd, z, E, I) {
  const t = G.time, wind = I.wind, m = E.boss, left = z.at - E.t;
  if (z.shape === 'band' || z.shape === 'circle') {
    const circ = z.shape === 'circle', x1 = circ ? z.x - z.r : z.x1, x2 = circ ? z.x + z.r : z.x2, w = x2 - x1, cx = (x1 + x2) / 2, y = circ ? z.y : z.y2, H = Math.min(160, circ ? (z.H || 150) : z.y2 - z.y1);
    if (x2 < G.cam.x - 80 || x1 > G.cam.x + G.cam.viewW + 80) return true;
    if (z.kind === 'beam') {      // the channel's lane at chest height: its edges, a fill running out from the boss, the eye charging
      if (z.fired) return true;      // (the beam itself: 'beam' below)
      const f = m.x < cx ? 1 : -1, xa = f > 0 ? x1 : x2, xb = f > 0 ? x2 : x1, yc = (z.y1 + z.y2) / 2, ex = m.x + f * m.w * 0.4;
      box(rd, x1, z.y1, w, z.y2 - z.y1, HOSTILE_DARK, 0.22, 0); for (const yy of [z.y1, z.y2]) { box(rd, x1, yy - 2.5, w, 5, HOSTILE_DARK, 0.85, 0); box(rd, x1, yy - 1.5, w, 3, HOSTILE, 0.75 + 0.25 * wind, 1); }
      fill(rd, xa, lerp(xa, xb, wind), z.y2, z.y2 - z.y1, 0.12 + 0.12 * wind);
      const n = Math.max(3, Math.round(w / 150)); for (let k = 0; k < n; k++) { const ph = (t * 0.9 + k / n) % 1; chev(rd, lerp(xa, xb, ph), yc, 30, f, 0, HOSTILE_HOT, Math.sin(ph * Math.PI) * (0.4 + 0.5 * wind)); }
      gather(rd, ex, yc, 150, 0.5 + 0.5 * wind, t, 10); hot(rd, ex, yc, 14 + 30 * wind, HOSTILE, 0.5 + 0.5 * wind, HOSTILE_HOT);
      if (left > 0) num(rd, Math.ceil(left), cx, yc - 20, left % 1);
      return true;
    }
    if (z.kind === 'font') {      // the Font of Mercy: friendly gold, a quiet column over a turning ring
      const pu = 0.8 + 0.2 * Math.sin(t * 3);
      spr(rd, S.pillar, z.x, y - 160, 70, 320, 0, GOLD, 0.3 * pu, 1); spr(rd, S.pillar, z.x, y - 150, 18, 300, 0, GOLD_HOT, 0.3 * pu, 1);
      disc(rd, S.glyph, z.x, y - 1, w * 0.5, 0.16, t * 0.4, INK, 0.4, 0); disc(rd, S.glyph, z.x, y - 2, w * 0.5, 0.16, t * 0.4, GOLD, 0.7 * pu, 1);
      box(rd, x1, y - 4, w, 3, GOLD, 0.7, 1); for (const x of [x1, x2]) seg(rd, S.taper, x, y, x, y - 40, 5, GOLD, 0.8, 1);
      if (G.frame % 7 === 0) motes(z.x + rnd(-w, w) * 0.4, y - rnd(0, 120), 1, { r: 2, col: GOLD_HOT, rise: 50, life: 1, size: 8 });
      G.text.draw(rd, G.text.word('Font of Mercy', '#fff2b0', 14), z.x, y - 120);
      return true;
    }
    if (z.kind === 'soak') {      // stand IN it: a gold column, soft walls closing as the cast runs out, a ring turning on the floor
      const pu = 0.85 + 0.15 * Math.sin(t * 10), fw = w * 0.5 * wind;
      box(rd, x1, y - H, w, H, GOLD_DEEP, (0.1 + 0.06 * wind) * pu, 1); box(rd, x1, y - H, fw, H, GOLD, 0.1 + 0.1 * wind, 1); box(rd, x2 - fw, y - H, fw, H, GOLD, 0.1 + 0.1 * wind, 1);
      for (const x of [x1 + fw, x2 - fw]) spr(rd, S.pillar, x, y - H * 0.5, 18, H, 0, GOLD_HOT, 0.5, 1);
      for (const x of [x1, x2]) { spr(rd, S.pillar, x, y - H * 0.5, 34, H, 0, GOLD, 0.5 * pu, 1); box(rd, x - 2.5, y - H, 5, H, [0.2, 0.11, 0], 0.6, 0); box(rd, x - 1.5, y - H, 3, H, GOLD_HOT, 0.95, 1); }
      box(rd, x1, y - H, w, 2, GOLD, 0.6, 1); box(rd, x1, y - 6, w, 9, [0.2, 0.11, 0], 0.8, 0); box(rd, x1, y - 5, w, 5, GOLD, 0.75 + 0.25 * wind, 1);
      disc(rd, S.glyph, cx, y - 1, w * 0.5, 0.14, t * 0.5, INK, 0.4, 0); disc(rd, S.glyph, cx, y - 2, w * 0.5, 0.14, t * 0.5, GOLD, 0.5 + 0.4 * wind, 1);
      for (let k = 0; k < 2; k++) for (const s of [-1, 1]) chev(rd, cx + s * (w * 0.5 + 26 + k * 20 - ((t * 40) % 20)), y - 18, 22, -s, 0, GOLD_HOT, 0.8 - k * 0.3);      // "come in"
      if (!z.fired && left > 0) num(rd, Math.ceil(left), cx, y - Math.min(H, 120) * 0.5 - 20, left % 1);
      const n = E.party().filter(h => I.inZone(z, h)).length, need = z.need; G.text.draw(rd, G.text.word(n >= need ? `SOAKED · ${n} IN` : `${need} NEEDED · ${n} IN`, n >= need ? '#8cff7a' : '#ffb35a', 18), cx, y - H - 40);
      return true;
    }
    if (z.fired) { if (z.dps || z.style) hazard(rd, z, x1, x2, y, t); return true; }
    // a hostile warning: the fill sweeps the way the blow goes and completes at the damage moment
    const thin = z.kind === 'rainmark', a = 0.13 + 0.12 * wind;
    frame(rd, x1, x2, y, H, wind, t, thin);
    if (z.kind === 'frontal') { const f = m.x < cx ? 1 : -1, xa = f > 0 ? x1 : x2, xb = f > 0 ? x2 : x1; fill(rd, xa, lerp(xa, xb, wind), y, H, a); const n = Math.max(2, Math.round(w / 120)); for (let k = 0; k < n; k++) { const ph = (t * 1.1 + k / n) % 1; chev(rd, lerp(xa, xb, ph), y - 20, 30, f, 0, HOSTILE_HOT, Math.sin(ph * Math.PI) * (0.5 + 0.5 * wind)); } }
    else if (z.kind === 'nova') { for (const s of [-1, 1]) { fill(rd, cx, cx + s * w * 0.5 * wind, y, H, a); for (let k = 0; k < 3; k++) { const ph = (t * 1.1 + k / 3) % 1; chev(rd, cx + s * w * 0.5 * ph, y - 20, 30, s, 0, HOSTILE_HOT, Math.sin(ph * Math.PI) * (0.5 + 0.5 * wind)); } } spr(rd, S.dome, cx, y - H * 0.5 * wind - 2, w * wind, H * wind, 0, HOSTILE, 0.5 + 0.4 * wind, 1); }
    else if (z.kind === 'collapse') {      // cracks spread from the middle, the fill sinks from the top, chevrons point down
      box(rd, x1, y - H, w, H * wind, HOSTILE, a, 1); box(rd, x1, y - H + H * wind - 2, w, 3, HOSTILE_HOT, 0.8, 1);
      spr(rd, S.crack, cx, y - 1, w * (0.3 + 0.7 * wind), 26, 0, [0.02, 0.01, 0.01], 0.95, 0); spr(rd, S.crack, cx, y - 2, w * (0.3 + 0.7 * wind), 26, 0, HOSTILE_HOT, 0.5 * wind, 1);
      const n = Math.max(1, Math.round(w / 90)); for (let k = 0; k < n; k++) chev(rd, x1 + (k + 0.5) * w / n, y - 34 - 16 * ((t * 1.6 + k * 0.3) % 1), 28, 0, 1, HOSTILE_HOT, 0.5 + 0.5 * wind);
      if (wind > 0.5 && G.frame % 6 === 0) dust(x1 + Math.random() * w, y, 1, 0, { speed: 50, size: 18, a: 0.4, front: true });
    } else if (!thin) { const fw = w * 0.5 * wind; fill(rd, x1, x1 + fw, y, H, a); fill(rd, x2, x2 - fw, y, H, a); }
    else spr(rd, S.glow, cx, y - 8, w * wind, 30, 0, HOSTILE, 0.35, 1);
    if (left > 0) num(rd, Math.ceil(left), cx, y - Math.min(H, 120) * 0.5 - 20, left % 1);
    return true;
  }
  if (z.shape === 'floor') {      // a flood: the level it WILL reach is drawn from the start, the body rises to it
    const col = I.col, lvl = z.fired ? 1 : wind, fire = z.el === 'fire' || col[0] > col[2], top = mix(col, WHITE, 0.45);
    for (const p of z.plats) { if (p.x2 < G.cam.x - 50 || p.x1 > G.cam.x + G.cam.viewW + 50) continue;
      const H = z.fired ? 64 + Math.sin(t * 2) * 6 : 10 + 50 * lvl, x1 = Math.max(p.x1, G.cam.x - 40), x2 = Math.min(p.x2, G.cam.x + G.cam.viewW + 40), w = x2 - x1;
      box(rd, x1, p.y - H, w, H + 40, [col[0] * 0.5, col[1] * 0.6, col[2] * 0.8], z.fired ? 0.42 : 0.12 + 0.2 * lvl, 0); box(rd, x1, p.y - H * 0.4, w, H * 0.4 + 40, [col[0] * 0.2, col[1] * 0.25, col[2] * 0.35], 0.25 * lvl, 0);
      box(rd, x1, p.y - H - 4, w, 7, mul(col, 0.15), 0.7, 0); box(rd, x1, p.y - H - 3, w, 4, top, 0.75, 1);
      for (let x = Math.floor(x1 / 110) * 110; x < x2; x += 110) spr(rd, S.streak, x + Math.sin(t * 1.3 + x) * 24, p.y - H - 2 + Math.sin(t * 3 + x * 0.05) * 3, 90, 8, 0, top, 0.6, 1);
      if (!z.fired) { box(rd, x1, p.y - 66, w, 5, HOSTILE_DARK, 0.8, 0); box(rd, x1, p.y - 65, w, 3, HOSTILE, 0.6 + 0.4 * wind, 1); for (let x = Math.floor(x1 / 220) * 220 + 110; x < x2; x += 220) chev(rd, x, p.y - 84 - 10 * ((t * 1.5) % 1), 30, 0, -1, HOSTILE_HOT, 0.6 + 0.4 * wind); }
      else if (G.frame % 3 === 0) { const x = x1 + Math.random() * w; if (fire) embers(x, p.y - H, 1, { r: 4, rise: 110, life: 0.8 }); else G.parts.add({ shape: 'bubble', x, y: p.y - rnd(4, H), vy: -rnd(20, 60), life: 0.8, size: 4, size2: rnd(8, 14), col: top, a: 0.7 }); }
    }
    return true;
  }
  if (z.shape === 'wave') {      // a low rolling wall: jump it
    if (z.delay > 0) return true;
    const s = Math.sign(z.vx) || 1, x = z.x, y = z.y, h = z.h, c = z.col || HOSTILE, bob = Math.sin(t * 14) * 3;
    spr(rd, S.glow, x, y - 6, 190, 44, 0, HOSTILE_DARK, 0.6, 0);
    spr(rd, S.foe_crest, x - s * 16, y - h * 0.62 + bob, s * h * 1.5, h * 1.3, 0, mix(c, [0.25, 0.2, 0.18], 0.45), 0.96, 0);
    spr(rd, S.foe_crest, x - s * 16, y - h * 0.62 + bob, s * h * 1.5, h * 1.3, 0, HOSTILE, 0.4, 1);
    box(rd, x - 34, y - 5, 68, 7, HOSTILE_DARK, 0.9, 0); box(rd, x - 34, y - 4, 68, 4, HOSTILE_HOT, 0.9, 1);      // its width on the floor is what hits
    box(rd, x - 34, y - h - 1, 68, 2, HOSTILE, 0.7, 1);      // and this is how high to jump
    for (let k = 0; k < 2; k++) chev(rd, x, y - h - 26 - k * 16 - 8 * ((t * 2) % 1), 30 - k * 6, 0, -1, HOSTILE_HOT, 0.9 - k * 0.35);
    for (let k = 1; k <= 3; k++) seg(rd, S.taper, x - s * (30 + k * 26), y - h * 0.2 * k, x - s * (90 + k * 40), y - h * 0.2 * k, 6, HOSTILE, 0.5, 1);
    if (G.frame % 2 === 0) { dust(x + s * 20, y, 1, s, { speed: 220, size: 22, front: true }); if (Math.random() < 0.5) debris(x, y - 6, 1, { floor: y, speed: 260, size: 8, dir: -Math.PI / 2 + s * 0.5, arc: 0.8 }); }
    return true;
  }
  if (z.shape === 'ring') {      // a pull (or a ring) round the boss: the crush's reach, streaks dragged in along the floor
    const y = m.y, r = z.r, cx = m.x;
    box(rd, cx - r, y - 6, r * 2, 9, HOSTILE_DARK, 0.85, 0); box(rd, cx - r, y - 5, r * 2, 5, HOSTILE, 0.5 + 0.4 * wind, 1);
    for (const s of [-1, 1]) { box(rd, s > 0 ? cx + r * (1 - wind) : cx - r, y - 5, r * wind, 4, HOSTILE_HOT, 0.85, 1); post(rd, cx + s * r, y, 50 + 30 * wind, 0.7 + 0.3 * wind);
      for (let k = 0; k < 5; k++) { const ph = (t * 0.9 + k / 5) % 1, x = cx + s * (r * 1.5 * (1 - ph) + 30); seg(rd, S.taper, x, y - 24 - k * 26, x + s * 110, y - 24 - k * 26, 6, HOSTILE, Math.sin(ph * Math.PI) * 0.7, 1); }
      for (let k = 0; k < 3; k++) { const ph = (t * 1.2 + k / 3) % 1; chev(rd, cx + s * r * (1.1 - ph), y - 18, 26, -s, 0, HOSTILE_HOT, Math.sin(ph * Math.PI) * (0.5 + 0.5 * wind)); } }
    spr(rd, S.dome, cx, y - 60 - 2, r * 2 * (1.25 - 0.25 * wind), 120, 0, HOSTILE, 0.25 + 0.45 * wind, 1);
    spr(rd, S.glow, cx, y - 30, r * 2.2, 110, 0, HOSTILE, 0.08 + 0.14 * wind, 1);
    if (left > 0) num(rd, Math.ceil(left), cx, y - m.h - 70, left % 1);
    return true;
  }
  return false;
}
const RAID = {
  zone: raidZone,
  // the boss gathers itself for a cast: embers stream in from the edge of its reach (never a glow that bleaches it)
  cast(rd, z, E, I) {
    const m = E.boss, c = I.c, u = clamp(c.t / c.dur, 0, 1), R = m.w * 0.5 + 200;
    gather(rd, m.x, m.cy, R, 0.5 + 0.5 * u, G.time, 14, 0, c.kick ? PAL.arcane.body : HOSTILE);
    spr(rd, S.glow, m.x, m.cy, m.w * 1.3, m.h * 1.1, 0, c.kick ? PAL.arcane.deep : HOSTILE, 0.1 + 0.1 * u, 1);
    if (c.kick) { const pl = PAL.arcane, r = m.h * 0.62, pu = 0.7 + 0.3 * Math.sin(G.time * 8); spr(rd, S.glyph, m.x, m.cy, r * 2 + 4, r * 2 + 4, G.time * 1.5, INK, 0.5, 0); spr(rd, S.glyph, m.x, m.cy, r * 2, r * 2, G.time * 1.5, pl.body, 0.7 * pu, 1); spr(rd, S.ringT, m.x, m.cy, r * 2.3 * (1.3 - 0.3 * u), r * 2.3 * (1.3 - 0.3 * u), 0, pl.cyan, 0.6, 1); }      // "break me": a turning sigil over the body
    return true;
  },
  // a marked hero (spread, drop): the hostile strip of the mark's reach under them, two arcs in the mark's own colour
  mark(rd, k, E, I) {
    const h = k.h, r = k.r || 120, u = clamp(k.t / k.dur, 0, 1), col = I.col, pu = I.pulse, t = G.time;
    strip(rd, h.x, h.y, r, u, t, 1, 34);
    for (let i = 0; i < 2; i++) { spr(rd, S.arc, h.x, h.cy, 128, 128, t * 2.4 + i * Math.PI, INK, 0.5, 0); spr(rd, S.arc, h.x, h.cy, 124, 124, t * 2.4 + i * Math.PI, col, 0.8 * pu, 1); }
    for (const s of [-1, 1]) chev(rd, h.x + s * (r + 20 - 10 * ((t * 2) % 1)), h.y - 16, 24, s, 0, HOSTILE_HOT, 0.8);
    return true;
  },
  // the warder's tether: a sagging chain of gold beads to the boss, a gold shell on him while it holds
  tether(rd, z, E, I) {
    const w = I.w, m = E.boss, t = G.time, n = 12, pts = [];
    for (let i = 0; i <= n; i++) { const u = i / n; pts.push(lerp(w.x, m.x, u), lerp(w.cy, m.cy, u) - Math.sin(u * Math.PI) * 60 + Math.sin(u * 9 + t * 5) * 3); }
    path(rd, pts, 9, 9, INK, 0.45, 0, S.soft); path(rd, pts, 12, 12, GOLD_DEEP, 0.5, 1, S.soft); path(rd, pts, 3, 3, GOLD, 0.9, 1);
    for (let i = 0; i < 5; i++) { const u = (t * 0.7 + i / 5) % 1, x = lerp(w.x, m.x, u), y = lerp(w.cy, m.cy, u) - Math.sin(u * Math.PI) * 60; hot(rd, x, y, 11, GOLD, 0.9, GOLD_HOT); }
    const pu = 0.8 + 0.2 * Math.sin(t * 5); spr(rd, S.ringT, m.x, m.cy, m.w * 1.5 + 6, m.h * 1.12 + 6, 0, [0.2, 0.11, 0], 0.6, 0); spr(rd, S.shell, m.x, m.cy, m.w * 1.5, m.h * 1.12, 0, GOLD, 0.7 * pu, 1);
    return true;
  },
  // the boss's channelled beam
  beam(rd, z, E, I) {
    const m = E.boss, f = I.f, xa = m.x + f * m.w * 0.4, xb = f > 0 ? I.x2 : I.x1, fade = Math.min(1, (I.c.t - I.ab.cast) * 10, (I.c.dur - I.c.t) * 6);
    hollowBeam(rd, xa, I.y0, xb, I.y0, 84, Math.max(0, fade), G.time);
    if (G.frame % 2 === 0) sparks(xb, I.y0, 1, { col: HOSTILE_HOT, cool: HOSTILE, speed: 380, life: 0.35, dir: f > 0 ? Math.PI : 0, arc: 2.4 });
    return true;
  },
  // a mechanic goes off: the element's explosion with the hostile snap
  boom(rd, p, E, I) { explode(p.x, p.y, p.r, I.el, { tier: 2, k: 1.28, n: I.big ? 1.3 : 0.7, big: !!I.big, ult: false }, { hostile: true, quiet: !I.big }); return true; },
  pulse(rd, p, E, I) { const u = p.u, q = 0.6 + 0.8 * easeOut(u), a = (1 - u) * (1 - u); spr(rd, S.ringT, p.x, p.y, p.w * q + 6, 40 * (0.6 + u) + 5, 0, INK, 0.5 * a, 0); spr(rd, S.shock, p.x, p.y, p.w * q, 40 * (0.6 + u), 0, I.col, a, 1); return true; },
  // the blows of the mechanics themselves
  nova(rd, p, E, I) { const m = E.boss; fronts(m.x, p.y, p.r, { life: 0.5, layer: 'over' }); fx({ life: 0.45, layer: 'over', paint(rd2, e, u) { const q = easeOut3(u), a = (1 - u) * (1 - u); spr(rd2, S.dome, m.x, p.y - 100 * q - 2, p.r * 2 * q + 8, 200 * q + 8, 0, HOSTILE_DARK, 0.6 * a, 0); spr(rd2, S.dome, m.x, p.y - 100 * q - 2, p.r * 2 * q, 200 * q, 0, HOSTILE_HOT, a, 1); } }); dust(m.x, p.y, 10, 0, { speed: 420, size: 30, front: true }); return true; },
  crush(rd, p, E, I) { const m = E.boss; fx({ life: 0.4, layer: 'over', paint(rd2, e, u) { const q = 1 - easeOut3(u) * 0.8, a = 1 - u; spr(rd2, S.dome, m.x, m.y - 60 * q - 2, p.r * 2.2 * q, 120 * q, 0, HOSTILE_HOT, a, 1); box(rd2, m.x - p.r, m.y - 5, p.r * 2, 6, HOSTILE_HOT, a * 0.9, 1); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) chev(rd2, m.x + s * p.r * q * (1 - i * 0.15), m.y - 18, 30, -s, 0, HOSTILE_HOT, a * (1 - i * 0.3)); } }); explode(m.x, m.y - 40, Math.min(160, p.r * 0.6), I.el || 'shadow', { tier: 2, k: 1.28, n: 1.2, big: true, ult: false }, { hostile: true }); return true; },
  burst(rd, p, E, I) { fronts(p.x, p.y, p.r, { life: 0.4, layer: 'over' }); return true; },
};

export const DEFS = {
  fx: {
    foe_telegraph: { name: 'Hostile Telegraph', cat: 'foe', desc: 'A dark wash, the hostile outline over a dark hairline with sparks crawling along it, a floor strip with posts at the reach and a fill completing at the damage moment; burning rocks fall into their marks, a rune caster inscribes a hostile glyph under a gathering thread of light; the mark snaps hot as it lands.', uses: 'Every monster delayed blast (casters, rain, boss rain), the floor marks of slam / quake / spikes / cleave / sweep / snare / bombs / boulder, the lanes of thrust / hook / ram / bolt.' },
    foe_blow: { name: 'Hostile Blows', cat: 'foe', desc: 'A heavy smear sized to the monster (dark underlay, red-orange body, hot leading edge), a lance of hostile light for thrusts and hooks, floor fronts with chevrons racing out to the reach for slams and landings, stone or ice teeth punching up for quakes and spikes.', uses: 'Monsters\' melee swing, cleave, whirl, sweep, thrust, hook, slam, nova, pounce, quake, spikes; the boss\'s swing and frontal.' },
    foe_eyelaser: { name: 'Charged Eye Laser', cat: 'foe', desc: 'The eye charges on streaming embers while an aim line and the floor strip fill out to the reach, then a hollow beam: serrated red-orange teeth round a dark heart over a dark hairline, the far end the bright point, a burn left under it.', uses: 'Monsters\' beam move; the raid bosses\' channelled beam and its lane.' },
    foe_windup: { name: 'Boss Wind-up', cat: 'foe', desc: 'Embers stream in from the edge of the blow\'s reach, hostile posts mark the reach on the floor, a second pair closes onto them as the blow nears, then the snap; a plain monster\'s blow is a small hostile glint at its weapon.', uses: 'Every monster wind-up (signature moves, elites); the raid bosses\' casts (a turning arcane sigil for a cast that must be broken).' },
    foe_enchant: { name: 'Elite Enchantments', cat: 'foe', desc: 'A shape by element round the feet, the far half behind the body and the near half over it: a crown of flame licks, a frost star with standing crystals, arcs round a ring, a bubbling pool, an ink pool with wisps, circling blood drops, a flickering rune ring, dark thorns with one lit edge; its own light.', uses: 'Elites (a.elite); bosses a quieter, larger version under their state glow.' },
    foe_gate: { name: 'Summoning Gate', cat: 'foe', desc: 'A hostile glyph ring (dark hairline under it) licked with flames under a column of light, dark smoke the monster steps out of, a scorch left behind.', uses: 'Raid bosses\' adds; (fxFoe summon).' },
    foe_moves: { name: 'Monster Moves', cat: 'foe', desc: 'Frenzy: a hot ring bursts off the body, licks and shed embers while it lasts. Roar: arcs of pressure and floor fronts. Ward: a hostile shell with a fresnel rim that breaks into shards. Vanish: a slit of hostile light closing on dark smoke at both ends.', uses: 'Monsters\' frenzy, roar, ward, vanish.' },
    foe_raid: { name: 'Raid Mechanics', cat: 'foe', desc: 'The hostile language on every boss mechanic with all its information kept: bands exact to the hitbox with posts and a fill sweeping the way the blow goes to complete at the damage moment, chevrons, countdowns; a wave with a crest that reads "jump it"; a flood with its final level line; collapse cracks and pits with a broken lip; pools with a rim and a slow pulse; pull streaks; the gold soak column and font; the warder\'s gold tether and shell.', uses: 'soak, spread, drop, frontal, beam, nova, wave, pull, flood, collapse, rain, adds / warder, kick, font.' },
  },
  hooks: {
    tele: foeTele, blast: foeBlast, beam: foeBeam,
    foe: (kind, m, info) => { const h = FOE[kind]; return h ? h(m, info || {}) : false; },
    raid: (kind, rd, z, E, info) => { const h = RAID[kind]; return h ? h(rd, z, E, info || {}) : false; },
  },
};
