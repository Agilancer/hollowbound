// Visual effects: a handful of procedural shapes baked once into the atlas (glow, spark,
// ring, slash arc, smoke, shard, beam, rune circle, bolt) and a pooled particle system
// that tints, spins and scales them. Everything is additive or alpha through the one
// sprite pipeline.
import { G } from '../state.js';
const TAU = Math.PI * 2;
export const SHAPES = {};

export function bakeShapes(atlas) {
  const mk = (w, h, fn) => { const c = new OffscreenCanvas(w, h), g = c.getContext('2d'); fn(g, w, h); return atlas.addCanvas(c, 'keep'); };
  SHAPES.glow = mk(64, 64, (g) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,0.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
  SHAPES.dot = mk(16, 16, (g) => { g.fillStyle = '#fff'; g.beginPath(); g.arc(8, 8, 6, 0, TAU); g.fill(); });
  SHAPES.px = mk(8, 8, (g) => { g.fillStyle = '#fff'; g.fillRect(1, 1, 6, 6); });
  SHAPES.spark = mk(64, 16, (g) => { const r = g.createLinearGradient(0, 0, 64, 0); r.addColorStop(0, 'rgba(255,255,255,0)'); r.addColorStop(0.7, 'rgba(255,255,255,0.9)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.beginPath(); g.ellipse(32, 8, 32, 3.2, 0, 0, TAU); g.fill(); });
  SHAPES.ring = mk(128, 128, (g) => { g.strokeStyle = '#fff'; g.lineWidth = 7; g.shadowColor = '#fff'; g.shadowBlur = 10; g.beginPath(); g.arc(64, 64, 50, 0, TAU); g.stroke(); });
  SHAPES.slash = mk(192, 192, (g) => {            // a crescent sweep, opening to the right
    for (let i = 0; i < 26; i++) { const t = i / 25; g.strokeStyle = `rgba(255,255,255,${0.05 + 0.9 * t * t})`; g.lineWidth = 3 + 16 * t; g.lineCap = 'round'; g.beginPath(); const a0 = -1.25 + t * 1.6; g.arc(70, 96, 78, a0, a0 + 0.42); g.stroke(); }
    g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(52, 96, 70, 0, TAU); g.fill();
  });
  SHAPES.thrust = mk(192, 48, (g) => { const r = g.createLinearGradient(0, 0, 192, 0); r.addColorStop(0, 'rgba(255,255,255,0)'); r.addColorStop(0.75, 'rgba(255,255,255,0.95)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.beginPath(); g.moveTo(0, 24); g.quadraticCurveTo(120, 0, 192, 24); g.quadraticCurveTo(120, 48, 0, 24); g.fill(); });
  SHAPES.smoke = mk(64, 64, (g) => { for (let i = 0; i < 9; i++) { const a = i * 2.4, x = 32 + Math.cos(a) * 11, y = 32 + Math.sin(a) * 11; const r = g.createRadialGradient(x, y, 0, x, y, 19); r.addColorStop(0, 'rgba(255,255,255,0.4)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); } });
  SHAPES.shard = mk(24, 48, (g) => { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(12, 0); g.lineTo(22, 30); g.lineTo(12, 48); g.lineTo(2, 30); g.closePath(); g.fill(); g.fillStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); g.moveTo(12, 0); g.lineTo(12, 48); g.lineTo(2, 30); g.closePath(); g.fill(); });
  SHAPES.bolt = mk(96, 32, (g) => { const r = g.createLinearGradient(0, 0, 96, 0); r.addColorStop(0, 'rgba(255,255,255,0)'); r.addColorStop(0.6, 'rgba(255,255,255,0.7)'); r.addColorStop(1, '#fff'); g.fillStyle = r; g.beginPath(); g.moveTo(0, 16); g.quadraticCurveTo(60, 2, 96, 16); g.quadraticCurveTo(60, 30, 0, 16); g.fill(); const q = g.createRadialGradient(80, 16, 0, 80, 16, 14); q.addColorStop(0, '#fff'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(60, 0, 36, 32); });
  SHAPES.arrow = mk(72, 14, (g) => { g.strokeStyle = '#d8c8a8'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(4, 7); g.lineTo(60, 7); g.stroke(); g.fillStyle = '#f2f2f2'; g.beginPath(); g.moveTo(72, 7); g.lineTo(58, 2); g.lineTo(58, 12); g.fill(); g.fillStyle = '#9a8a70'; g.beginPath(); g.moveTo(0, 1); g.lineTo(12, 7); g.lineTo(0, 13); g.fill(); });
  SHAPES.rune = mk(192, 192, (g) => {
    g.strokeStyle = '#fff'; g.lineWidth = 3; g.translate(96, 96);
    g.beginPath(); g.arc(0, 0, 88, 0, TAU); g.stroke(); g.beginPath(); g.arc(0, 0, 70, 0, TAU); g.stroke();
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; g.save(); g.rotate(a); g.beginPath(); g.moveTo(72, -5); g.lineTo(86, 0); g.lineTo(72, 5); g.stroke(); g.restore(); }
    g.beginPath(); for (let i = 0; i < 7; i++) { const a = i * (TAU * 3 / 7) - Math.PI / 2; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * 68, Math.sin(a) * 68); } g.closePath(); g.stroke();
  });
  SHAPES.star = mk(64, 64, (g) => { g.translate(32, 32); g.fillStyle = '#fff'; for (let k = 0; k < 2; k++) { g.rotate(k * Math.PI / 4); const s = k ? 0.55 : 1; g.beginPath(); g.moveTo(0, -30 * s); g.quadraticCurveTo(2, -2, 30 * s, 0); g.quadraticCurveTo(2, 2, 0, 30 * s); g.quadraticCurveTo(-2, 2, -30 * s, 0); g.quadraticCurveTo(-2, -2, 0, -30 * s); g.fill(); } });
  SHAPES.pillar = mk(64, 256, (g) => { const r = g.createLinearGradient(0, 0, 64, 0); r.addColorStop(0, 'rgba(255,255,255,0)'); r.addColorStop(0.5, 'rgba(255,255,255,0.95)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 256); g.globalCompositeOperation = 'destination-in'; const v = g.createLinearGradient(0, 0, 0, 256); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(0.5, '#000'); v.addColorStop(1, '#000'); g.fillStyle = v; g.fillRect(0, 0, 64, 256); });
  SHAPES.shadow = mk(64, 24, (g) => { const r = g.createRadialGradient(32, 12, 0, 32, 12, 32); r.addColorStop(0, 'rgba(0,0,0,0.55)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.setTransform(1, 0, 0, 0.375, 0, 0); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
  SHAPES.coin = mk(20, 20, (g) => { g.fillStyle = '#b8860b'; g.beginPath(); g.arc(10, 10, 9, 0, TAU); g.fill(); g.fillStyle = '#ffd95a'; g.beginPath(); g.arc(9, 9, 7, 0, TAU); g.fill(); g.fillStyle = '#fff3b0'; g.fillRect(6, 5, 3, 6); });
  SHAPES.skull = mk(40, 44, (g) => { g.fillStyle = '#e8e2d0'; g.beginPath(); g.arc(20, 18, 16, 0, TAU); g.fill(); g.fillRect(11, 26, 18, 14); g.fillStyle = '#18120e'; g.beginPath(); g.arc(13, 18, 5, 0, TAU); g.arc(27, 18, 5, 0, TAU); g.fill(); g.fillRect(18, 25, 4, 6); for (let i = 0; i < 3; i++) g.fillRect(13 + i * 6, 34, 2, 6); });
  SHAPES.arc = mk(128, 128, (g) => {            // two-thirds of a circle, bright head fading to a thin tail
    g.lineCap = 'round'; g.shadowColor = '#fff'; g.shadowBlur = 6;
    for (let i = 0; i < 40; i++) { const u = i / 39, a0 = u * 4.2; g.strokeStyle = `rgba(255,255,255,${0.08 + 0.92 * u * u})`; g.lineWidth = 1.5 + 6 * u; g.beginPath(); g.arc(64, 64, 54, a0, a0 + 0.13); g.stroke(); }
  });
  SHAPES.flame = mk(64, 96, (g) => {            // a tongue of fire, hot at the root
    const gr = g.createRadialGradient(32, 70, 2, 32, 60, 46); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.75)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.beginPath(); g.moveTo(32, 2); g.bezierCurveTo(58, 34, 60, 62, 46, 84); g.bezierCurveTo(40, 96, 24, 96, 18, 84); g.bezierCurveTo(4, 62, 14, 40, 32, 2); g.fill();
  });
  SHAPES.zap = mk(128, 32, (g) => { g.strokeStyle = '#fff'; g.lineJoin = 'miter'; g.shadowColor = '#fff'; g.shadowBlur = 8; g.lineWidth = 4; g.beginPath(); g.moveTo(2, 16); const ys = [6, 24, 10, 27, 5, 20, 12, 16]; ys.forEach((y, i) => g.lineTo(16 + i * 15.5, y)); g.stroke(); g.lineWidth = 1.5; g.beginPath(); g.moveTo(40, 20); g.lineTo(58, 31); g.moveTo(80, 8); g.lineTo(98, 1); g.stroke(); });
  SHAPES.tomb = mk(56, 72, (g) => { g.fillStyle = '#6f6a66'; g.beginPath(); g.roundRect(6, 4, 44, 66, [22, 22, 3, 3]); g.fill(); g.fillStyle = '#8d8781'; g.beginPath(); g.roundRect(9, 7, 34, 60, [17, 17, 2, 2]); g.fill(); g.fillStyle = '#3d3936'; g.fillRect(25, 18, 5, 30); g.fillRect(17, 26, 21, 5); g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(6, 60, 44, 10); });
  // light: a smooth falloff with no hard core, for the light pass (gfx/light.js)
  SHAPES.light = mk(64, 64, (g) => { const im = g.createImageData(64, 64); for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const d = Math.min(1, Math.hypot(x - 31.5, y - 31.5) / 32), v = Math.round(255 * Math.pow(1 - d * d, 2.2)), i = (y * 64 + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = 255; im.data[i + 3] = v; } g.putImageData(im, 0, 0); });
  // a thin shockwave: bright leading edge, soft trailing inside
  SHAPES.wave = mk(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 30, 64, 64, 63); r.addColorStop(0, 'rgba(255,255,255,0)'); r.addColorStop(0.72, 'rgba(255,255,255,0.12)'); r.addColorStop(0.9, 'rgba(255,255,255,0.95)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
  // a wide melee smear: a thick crescent with a hard bright edge and a soft trailing body
  SHAPES.smear = mk(192, 192, (g) => {
    for (let i = 0; i < 40; i++) { const t = i / 39; g.strokeStyle = `rgba(255,255,255,${0.02 + 0.5 * t * t * t})`; g.lineWidth = 2 + 34 * t; g.lineCap = 'butt'; g.beginPath(); g.arc(80, 96, 70, -1.35 + t * 0.15, 1.2 - t * 0.12); g.stroke(); }
    g.strokeStyle = 'rgba(255,255,255,1)'; g.lineWidth = 4; g.beginPath(); g.arc(80, 96, 86, -1.15, 1.05); g.stroke();
    g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(58, 96, 66, 0, TAU); g.fill();
  });
  // a scorch for the ground under blasts: an irregular dark blot, softest at its rim
  SHAPES.scorch = mk(128, 48, (g) => { for (let i = 0; i < 16; i++) { const a = i * 2.39996, d = (i % 5) * 7, x = 64 + Math.cos(a) * d * 1.6, y = 24 + Math.sin(a) * d * 0.45, rr = 22 - (i % 5) * 2.5; const r = g.createRadialGradient(x, y, 0, x, y, rr * 1.7); r.addColorStop(0, 'rgba(255,255,255,0.34)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 48); } });
  // cracks radiating from a point (ground decals of heavy blows)
  SHAPES.crack = mk(128, 40, (g) => { g.strokeStyle = '#fff'; g.lineCap = 'round'; let seed = 7; const rr = () => ((seed = (seed * 16807) % 2147483647) / 2147483647); for (let k = 0; k < 9; k++) { let x = 64, y = 20, a = (k / 9) * TAU + rr() * 0.4; g.lineWidth = 2.4; g.beginPath(); g.moveTo(x, y); for (let s = 0; s < 4; s++) { a += (rr() - 0.5) * 0.9; x += Math.cos(a) * (8 + rr() * 8); y += Math.sin(a) * (2.4 + rr() * 2.4); g.lineTo(x, y); g.lineWidth = Math.max(0.6, g.lineWidth - 0.5); } g.stroke(); } });
  // a tiny four-point glint (motes, sparkles on loot and holy light)
  SHAPES.mote = mk(24, 24, (g) => { g.translate(12, 12); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, -12); g.quadraticCurveTo(1, -1, 12, 0); g.quadraticCurveTo(1, 1, 0, 12); g.quadraticCurveTo(-1, 1, -12, 0); g.quadraticCurveTo(-1, -1, 0, -12); g.fill(); const r = g.createRadialGradient(0, 0, 0, 0, 0, 5); r.addColorStop(0, '#fff'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(-6, -6, 12, 12); });
  // a soft-edged trail ribbon segment (tapers at both ends so segments blend into one stroke)
  SHAPES.ribbon = mk(64, 16, (g) => { const r = g.createLinearGradient(0, 0, 0, 16); r.addColorStop(0, 'rgba(255,255,255,0)'); r.addColorStop(0.5, 'rgba(255,255,255,1)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 16); g.globalCompositeOperation = 'destination-in'; const h = g.createLinearGradient(0, 0, 64, 0); h.addColorStop(0, 'rgba(0,0,0,0.55)'); h.addColorStop(0.15, '#000'); h.addColorStop(0.85, '#000'); h.addColorStop(1, 'rgba(0,0,0,0.55)'); g.fillStyle = h; g.fillRect(0, 0, 64, 16); });
  // a wisp of shadow (curls of dark magic)
  SHAPES.wisp = mk(48, 64, (g) => { g.lineCap = 'round'; for (let i = 0; i < 12; i++) { const t = i / 11; g.strokeStyle = `rgba(255,255,255,${0.15 + 0.6 * (1 - t)})`; g.lineWidth = 9 * (1 - t) + 1; g.beginPath(); const y = 58 - t * 52, x = 24 + Math.sin(t * 5.2) * 12; g.arc(x, y, 2, 0, TAU); g.stroke(); } });
  // quest marks over NPC heads: "!" a quest to take, "?" one to hand in (grey while still in progress)
  const mark = (ch, top, mid, edge) => mk(48, 72, (g) => {
    g.font = '900 68px Georgia, "Times New Roman", serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.shadowColor = top; g.shadowBlur = 10; g.lineWidth = 9; g.strokeStyle = edge; g.strokeText(ch, 24, 38); g.shadowBlur = 0;
    g.lineWidth = 3; g.strokeStyle = '#000'; g.strokeText(ch, 24, 38);
    const gr = g.createLinearGradient(0, 6, 0, 68); gr.addColorStop(0, '#fff'); gr.addColorStop(0.3, top); gr.addColorStop(1, mid); g.fillStyle = gr; g.fillText(ch, 24, 38);
  });
  SHAPES.bulb = mark('!', '#ffe36a', '#d98a08', '#4a2a00');
  SHAPES.done = mark('?', '#ffe36a', '#d98a08', '#4a2a00');
  SHAPES.book = mark('?', '#d9d9d9', '#7c7c7c', '#262626');
}

// Particles live in one dense array (swap-removed when they die), so a quiet screen costs nothing and a busy one
// only what is alive. The budget follows Settings > Quality: when it is full, the oldest-placed slots are reused.
const MAXP = 4000;
/** Particle budget and burst scaling for the current quality setting. */
export const fxQ = () => (G.settings.quality >= 1 ? 1 : 0.45);
export class Particles {
  constructor() { this.pool = []; for (let i = 0; i < MAXP; i++) this.pool.push({ life: 0 }); this.act = []; this.rr = 0; }
  get live() { return this.act.length; }
  get p() { return this.act; }        // (older code and tests read .p)
  get cap() { return G.settings.quality >= 1 ? MAXP : 1500; }
  _take() {
    const A = this.act;
    if (A.length < this.cap && this.pool.length) { const p = this.pool.pop(); A.push(p); return p; }
    this.rr = (this.rr + 1) % A.length; return A[this.rr];
  }
  /** o: {shape,x,y,vx,vy,g,life,size,size2,rot,spin,col:[r,g,b],a,add,drag,orient,floor,front,flick} */
  add(o) {
    const p = this._take();
    p.shape = SHAPES[o.shape || 'glow']; p.x = o.x; p.y = o.y; p.vx = o.vx || 0; p.vy = o.vy || 0; p.g = o.g || 0;
    p.life = p.max = o.life || 0.5; p.s0 = o.size || 10; p.s1 = o.size2 ?? p.s0; p.rot = o.rot || 0; p.spin = o.spin || 0;
    p.r = o.col ? o.col[0] : 1; p.gc = o.col ? o.col[1] : 1; p.b = o.col ? o.col[2] : 1; p.a = o.a ?? 1; p.add = o.add ?? 1; p.drag = o.drag || 0;
    p.orient = !!o.orient; p.asp = o.asp || (p.shape ? p.shape.h / p.shape.w : 1); p.front = o.front !== false; p.floor = o.floor ?? null; p.flick = o.flick || 0;
    return p;
  }
  burst(x, y, n, o) {
    n = Math.max(1, Math.round(n * fxQ()));
    const sz = o.size || 8, sz2 = o.size2, lf = o.life || 0.5, sp = o.spread || 0, dir = o.dir ?? 0, arc = o.arc ?? TAU, spd = o.speed || 120;
    for (let i = 0; i < n; i++) {
      const a = dir + (Math.random() - 0.5) * arc, s = spd * (0.4 + Math.random() * 0.8), k = 0.6 + Math.random() * 0.8, p = this.add(o);
      p.x = x + (Math.random() - 0.5) * sp; p.y = y + (Math.random() - 0.5) * sp; p.vx = Math.cos(a) * s; p.vy = Math.sin(a) * s;
      p.life = p.max = lf * (0.6 + Math.random() * 0.7); p.s0 = sz * k; p.s1 = sz2 ?? p.s0; p.rot = o.orient ? a : Math.random() * TAU;
    }
  }
  update(dt) {
    const A = this.act;
    for (let i = A.length - 1; i >= 0; i--) {
      const p = A[i]; p.life -= dt;
      if (p.life <= 0) { const last = A.pop(); if (last !== p) A[i] = last; this.pool.push(p); continue; }
      p.vy += p.g * dt;
      if (p.drag) { const k = Math.max(0, 1 - p.drag * dt); p.vx *= k; p.vy *= k; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.spin * dt;
      if (p.floor != null && p.y > p.floor) { p.y = p.floor; p.vy *= -0.35; p.vx *= 0.6; p.spin *= 0.5; }
      if (p.orient && (p.vx || p.vy)) p.rot = Math.atan2(p.vy, p.vx);
    }
  }
  clear() { for (const p of this.act) { p.life = 0; this.pool.push(p); } this.act.length = 0; }
  draw(rd, front, x0, x1) {
    const m = M6, tint = T4, A = this.act;
    for (let i = 0; i < A.length; i++) {
      const p = A[i]; if (p.front !== front || !p.shape || p.x < x0 || p.x > x1) continue;
      const t = 1 - p.life / p.max, s = p.s0 + (p.s1 - p.s0) * t;
      let fade = p.a * Math.min(1, (1 - t) * 2.5); if (p.flick) fade *= 1 - p.flick * Math.random();
      const w = s, h = s * p.asp, c = Math.cos(p.rot), sn = Math.sin(p.rot);
      m[0] = c; m[1] = sn; m[2] = -sn; m[3] = c; m[4] = p.x; m[5] = p.y;
      tint[0] = p.r; tint[1] = p.gc; tint[2] = p.b; tint[3] = fade;
      rd.affine(p.shape, m, -w / 2, -h / 2, w, h, tint, null, p.add);
    }
  }
}
const M6 = [0, 0, 0, 0, 0, 0], T4 = [0, 0, 0, 0];
